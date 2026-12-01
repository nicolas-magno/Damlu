import { verifySignedRegistry, checkRegisteredIdentifier, previewTransaction, transactionExamples } from "../trust.js";

export function identifyChannel(value) {
  const text = value.trim();
  if (!text || text.length > 2048 || /\s/.test(text)) return null;
  if (/^https?:\/\//i.test(text)) {
    try {
      const url = new URL(text);
      if (url.username || url.password || url.port) return null;
      return { identifier: url.hostname, scope: "domain" };
    } catch { return null; }
  }
  if (/^0x[0-9a-f]{40}$/i.test(text)) return { identifier:text.toLowerCase(), scope:"wallet" };
  if (/^[^@<>]+@[a-z\d.-]+$/i.test(text)) return { identifier: text.toLowerCase(), scope: "email" };
  if (/^[a-z\d.-]+$/i.test(text)) return { identifier: text.toLowerCase(), scope: text.includes(".") ? "domain" : "code" };
  return null;
}

export function createTrustPage({ app, $, T, heading, esc, shell, linaHelp }) {
  const state = { value: "", trustResult: "", identifier: "", trustRegistry: null, registryStatus: "loading",
    transactionPreview: null, expanded: false, transactionTo: "", transactionData: "" };

  function checkResult() {
    const decisions = {
      known: ["✓", T("Canal conhecido", "Known channel"),
        T("O endereço consta no registro. Confirme qualquer pedido pelo canal que você já conhece.", "The address is in the registry. Confirm any request through your known channel.")],
      unknown: ["?", T("Canal não reconhecido", "Unknown channel"),
        T("Pause antes de clicar, responder ou assinar. Abra um canal conhecido e confirme o pedido.", "Pause before clicking, replying or signing. Open a known channel and confirm the request.")],
      invalid: ["!", T("Assinatura inválida ou registro fora da vigência", "Invalid signature or registry outside its validity period"),
        T("Suspenda a verificação e procure suporte por um canal conhecido.", "Pause verification and contact support through a known channel.")],
      unavailable: ["!", T("Registro de canais indisponível", "Channel registry unavailable"),
        T("Tente novamente ou procure suporte por um canal conhecido.", "Try again or contact support through a known channel.")],
      loading: ["…", T("Verificação em andamento", "Verification in progress"),
        T("Aguarde o carregamento do registro e consulte novamente.", "Wait for the registry to load, then check again.")],
      input: ["!", T("Formato inválido", "Invalid format"),
        T("Informe um link, domínio, e-mail, carteira ou código de remetente válido.", "Enter a valid link, domain, email, wallet or sender code.")]
    };
    const choice = decisions[state.trustResult];
    if (!choice) return "";
    const [icon, title, action] = choice;
    return `<div class="result ${state.trustResult === "known" ? "" : "warn"}" role="status" id="trust-result" tabindex="-1">
      <strong><span aria-hidden="true">${icon}</span> ${title}</strong>
      <p>${action}</p>
      ${state.trustResult === "unavailable" ? `<button class="btn outline action-recovery" data-action="trust-retry">${T("Recarregar registro", "Reload registry")}</button>` : ""}
      ${state.identifier ? `<p>${T("Origem consultada", "Origin checked")} <code>${esc(state.identifier)}</code></p>` : ""}
      <p class="source">${T("Fonte", "Source")} · <a href="./fixtures/registro-assinado.json" target="_blank" rel="noopener noreferrer">${T("Registro assinado fictício", "Fictional signed registry")}</a>
      ${state.trustResult !== "invalid" && state.registryStatus === "ready" ? " · " + esc(state.trustRegistry.payload.version) : ""}</p>
    </div>`;
  }

  function transaction() {
    const preview = state.transactionPreview;
    const explanations = {
      "unlimited approval": T("Concede ao destinatário permissão sem limite para movimentar seus tokens.", "Grants the recipient unlimited permission to move your tokens."),
      "token allowance": T("O destinatário poderá movimentar tokens até o valor autorizado.", "The recipient can move tokens up to the approved amount."),
      "insufficient balance": T("O saldo fictício é insuficiente. A prévia mantém os valores.", "The fictional balance is insufficient. The preview keeps the values unchanged."),
      "unrecognized recipient": T("O destinatário é diferente do endereço de exemplo. Confira a carteira.", "The recipient differs from the example address. Verify the wallet."),
      "token transfer": T("O contrato e o destinatário correspondem ao exemplo de transferência.", "The contract and recipient match the transfer example.")
    };
    const explanation = explanations[preview?.reason] ?? (preview?.sourceId ? T("Confira a função e os argumentos decodificados antes de autorizar.", "Check the decoded function and arguments before authorizing.") : T("O destino ou a operação não foi reconhecido. Confira a origem antes de assinar.", "The destination or action was not recognized. Verify the source before signing."));
    const risk = { low:T("Baixo","Low"), attention:T("Atenção","Caution"), danger:T("Perigo","Danger") };
    const units = value => value.unlimited ? T("Ilimitado", "Unlimited") :
      new Intl.NumberFormat(T("pt-BR", "en-US")).format(BigInt(value.whole)) + (value.fraction ? T(",", ".") + value.fraction : "") + " DMO";
    const simulation = preview?.simulation;
    const permission = preview?.functionName === "approve" && preview.displayAmount
      ? T("Delegar movimentação", "Delegate spending") + " · " + units(preview.displayAmount)
      : preview?.functionName === "transfer" && preview.displayAmount ? T("Transferir", "Transfer") + " · " + units(preview.displayAmount)
        : T("Permissão não identificada. Não assine.", "Permission unidentified. Do not sign.");
    return `<details class="surface protection-section" ${state.expanded ? "open" : ""}><summary>${T("Inspeção técnica de transação", "Technical transaction inspection")}</summary>
      <p>${T("A análise usa um contrato fictício e funciona localmente.", "Analysis uses a fictional contract and runs locally.")}</p>
      <div class="button-row">
        <button type="button" class="btn outline" data-action="trust-example" data-example="transfer">${T("Transferência legítima", "Legitimate transfer")}</button>
        <button type="button" class="btn outline" data-action="trust-example" data-example="unlimited">${T("Aprovação ilimitada suspeita", "Suspicious unlimited approval")}</button>
        <button type="button" class="btn outline" data-action="trust-example" data-example="unknown">${T("Contrato desconhecido", "Unknown contract")}</button>
      </div>
      <form id="trust-transaction">
        <div class="field"><label for="tx-to">${T("Endereço do contrato de destino", "Destination contract address")}</label><input id="tx-to" name="to" value="${esc(state.transactionTo)}" spellcheck="false" required></div>
        <div class="field"><label for="tx-data">${T("Dados da transação em hexadecimal", "Transaction data in hexadecimal")}</label><textarea id="tx-data" name="data" spellcheck="false" required>${esc(state.transactionData)}</textarea></div>
        <button class="btn outline" type="submit">${T("Analisar transação", "Analyze transaction")}</button>
      </form>
      ${preview ? `<div class="result ${preview.risk !== "low" ? "warn" : ""}" id="trust-preview" role="status" tabindex="-1">
        <strong>${preview.risk === "low" ? T("Confira o destino antes de assinar", "Check the recipient before signing")
          : T("Pause antes de assinar", "Pause before signing")}</strong>
        <p class="pill">${risk[preview.risk]}</p>
        <p><b>${T("Permissão solicitada", "Requested permission")}</b> · ${esc(permission)}</p>
        <p class="source">${T("Origem da análise", "Analysis source")} · ${preview.sourceId ? T("ABI do contrato fictício", "Fictional contract ABI") : T("Origem do contrato não reconhecida", "Unrecognized contract origin")} · <code>${esc(state.transactionTo)}</code></p>
        <p>${explanation}</p>
        ${preview.recipient ? `<p>${T("Destinatário", "Recipient")} <code>${esc(preview.recipient)}</code></p>` : ""}
        ${preview.args?.length ? `<p><code>${esc(preview.functionName)}</code> · ${esc(preview.args.map(arg => arg.name+"="+arg.value).join(", "))}</p>` : ""}
        ${preview.displayAmount ? `<p>${T("Quantidade", "Amount")} <strong>${esc(units(preview.displayAmount))}</strong></p>` : ""}
        ${simulation ? `<table class="data-table"><caption>${T("Simulação com saldo e permissões fictícios", "Simulated balance and permissions")}</caption>
          <thead><tr><th scope="col">${T("Efeito", "Effect")}</th><th scope="col">${T("Antes", "Before")}</th><th scope="col">${T("Depois", "After")}</th></tr></thead>
          <tbody>${[["balance",T("Saldo","Balance")],["approval",T("Permissão do destinatário","Recipient allowance")]].map(([key,label]) =>
            `<tr><th scope="row">${label}</th><td>${esc(units(simulation[key].before))}</td><td>${esc(units(simulation[key].after))}</td></tr>`).join("")}</tbody></table>` :
            `<p>${T("Simulação indisponível para essa operação.", "Simulation is unavailable for this operation.")}</p>`}
      </div>` : ""}</details>`;
  }

  function render() {
    return `${heading(T("PLANEJAR E PROTEGER", "PLAN AND PROTECT"), T("Central de confiança", "Trust center"), T("Confira um canal ou remetente antes de clicar, responder ou enviar dados.", "Check a channel or sender before clicking, replying, or sharing information."), "alerta")}
      <div class="split"><section class="surface"><h2>${T("Conferir um canal", "Check a channel")}</h2>
      <p>${T("Experimente o domínio fictício demo.damlu.local ou o código demo-001.", "Try the fictional domain demo.damlu.local or the code demo-001.")}</p>
      <form id="trust-channel"><div class="field"><label for="trust-input">${T("Link, domínio, e-mail, carteira ou código do remetente", "Link, domain, email, wallet or sender code")}</label>
      <input id="trust-input" name="channel" spellcheck="false" autocomplete="off" value="${esc(state.value)}" maxlength="2048" required></div>
      <button class="btn" type="submit">${T("Verificar canal", "Check channel")}</button></form>
      ${state.registryStatus === "loading" ? `<p role="status">${T("Carregando registro de exemplo…", "Loading sample registry…")}</p>` : ""}
      ${state.registryStatus === "ready" ? registryMetadata() : ""}
      ${checkResult()}
      ${linaHelp?.({ id: "trust", question: T("Posso confiar neste pedido?", "Can I trust this request?"),
        answer: T("Compare a origem com o registro assinado. Se o canal for desconhecido ou a assinatura falhar, pause. Leia a permissão antes de assinar.",
          "Compare the origin with the signed registry. If the channel is unknown or the signature fails, pause. Read the permission before signing."),
        href: "./fixtures/registro-assinado.json" }) ?? ""}
      </section><section class="surface"><h2>${T("Recebi uma mensagem suspeita", "I received a suspicious message")}</h2>
      <ol><li>${T("Interrompa o contato e guarde uma cópia da mensagem, ocultando códigos e chaves.", "Stop the contact and save a copy of the message with codes and keys hidden.")}</li>
      <li>${T("Abra o canal oficial pelo endereço que você já conhece e confirme o pedido.", "Open the official channel using the address you already know and confirm the request.")}</li>
      <li>${T("Se já compartilhou dados ou assinou uma transação, procure suporte pelo canal oficial e acompanhe sua carteira.", "If you already shared information or signed a transaction, contact support through its official channel and monitor your wallet.")}</li></ol>
      <a href="#compliance" data-page="compliance">${T("Abrir Central de ajuda", "Open the Help center")}</a></section></div>${transaction()}${incidentPlaybook()}`;
  }

  function registryMetadata() {
    const {algorithm,payload} = state.trustRegistry;
    const date = value => new Intl.DateTimeFormat(T("pt-BR","en-US"), {dateStyle:"medium", timeStyle:"short", timeZone:"UTC"}).format(new Date(value));
    return `<p><strong>${T("Assinatura verificada", "Signature verified")}</strong> · ${esc(algorithm)} · ${esc(payload.version)}</p>
      <p class="source">${T("Validade (UTC)", "Validity (UTC)")} · ${esc(date(payload.issuedAt))} – ${esc(date(payload.expiresAt))}</p>
      ${payload.chainAddresses?.length ? `<ul class="line-list">${payload.chainAddresses.map(entry => `<li><span>${esc({
        operator:T("Carteira operadora", "Operator wallet"), shares:T("Contrato de cotas","Shares contract"),
        market:T("Contrato de mercado","Market contract"), oracle:T("Oráculo","Oracle") }[entry.role] || entry.role)} · Sepolia</span> <code>${esc(entry.address)}</code></li>`).join("")}</ul>` : ""}`;
  }

  function incidentPlaybook() {
    return `<section class="surface protection-section"><h2>${T("Primeiros 30 minutos de um incidente", "First 30 minutes of an incident")}</h2>
      <ol class="line-list">
        <li><b>0–5 min</b> · ${T("Suporte registra horário e canal, preserva evidências sem chaves ou códigos e aciona a equipe responsável.", "Support records the time and channel, preserves evidence without keys or codes, and alerts the response team.")}</li>
        <li><b>5–15 min</b> · ${T("Segurança confirma o alcance, isola o canal afetado, revisa permissões e preserva os registros da investigação.", "Security verifies scope, isolates the affected channel, reviews permissions, and preserves investigation records.")}</li>
        <li><b>15–30 min</b> · ${T("A liderança do incidente confirma as medidas, comunica pelo canal verificado e agenda a próxima atualização.", "The incident lead confirms containment, communicates through a verified channel, and schedules the next update.")}</li>
      </ol></section>`;
  }

  let analysisId = 0;
  async function analyze(tx) {
    const id = ++analysisId;
    state.expanded = true;
    state.transactionTo = tx.to;
    state.transactionData = tx.data;
    state.transactionPreview = previewTransaction(tx);
    window.__damluPreview = state.transactionPreview.sourceId ? tx : null;
    shell();
    $("#trust-preview")?.focus();
    if (!/^0x(?:2{40}|3{40})$/i.test(tx.to)) return;
    try {
      const response = await fetch("/api/fixtures/decode", {method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify(tx), signal:AbortSignal.timeout(2000)});
      if (!response.ok) return;
      const technical = await response.json();
      if (id !== analysisId || app.page !== "trust" || !technical.sourceId) return;
      state.transactionPreview = technical;
      window.__damluPreview = tx;
      shell();
      $("#trust-preview")?.focus();
    } catch {}
  }

  async function onClick(element) {
    if (element.dataset.action === "trust-retry" && state.registryStatus === "unavailable") {
      state.registryStatus = state.trustResult = "loading";
      shell();
      $("#trust-result")?.focus();
      await init();
      return;
    }
    if (element.dataset.action === "trust-example" && Object.hasOwn(transactionExamples, element.dataset.example)) {
      analyze(transactionExamples[element.dataset.example]);
    }
  }

  function onInput({ target }) {
    if (target.id === "trust-input") state.value = target.value;
    if (target.id === "tx-to") state.transactionTo = target.value;
    if (target.id === "tx-data") state.transactionData = target.value;
    if (target.form?.id === "trust-transaction") {
      analysisId++;
      state.expanded = true;
      window.__damluPreview = null;
      if (state.transactionPreview) {
        state.transactionPreview = null;
        shell();
      }
    }
  }

  async function onSubmit(event) {
    if (event.target.id === "trust-channel") {
      event.preventDefault();
      state.value = event.target.elements.channel.value;
      const channel = identifyChannel(state.value);
      state.identifier = channel?.identifier ?? "";
      state.trustResult = !channel ? "input" : state.registryStatus !== "ready" ? state.registryStatus
        : Date.now() >= Date.parse(state.trustRegistry.payload.expiresAt) ? "invalid"
          : checkRegisteredIdentifier(state.trustRegistry, channel.identifier).status;
      shell();
      $("#trust-result")?.focus();
    }
    if (event.target.id === "trust-transaction") {
      event.preventDefault();
      analyze({to:event.target.elements.to.value.trim(), data:event.target.elements.data.value.trim()});
    }
  }

  async function init() {
    try {
      const response = await fetch("./fixtures/registro-assinado.json");
      if (!response.ok) throw new Error("Registry unavailable");
      const registry = await response.json();
      if (await verifySignedRegistry(registry)) {
        state.trustRegistry = registry;
        state.registryStatus = "ready";
      } else {
        state.registryStatus = "invalid";
      }
    } catch {
      state.registryStatus = "unavailable";
    }
    if (state.trustResult === "loading") {
      state.trustResult = state.registryStatus === "ready"
        ? checkRegisteredIdentifier(state.trustRegistry, state.identifier).status : state.registryStatus;
    }
    if (app.page === "trust") shell();
  }

  function resetSession() {
    analysisId++;
    window.__damluPreview = null;
    Object.assign(state, { value: "", trustResult: "", identifier: "", transactionPreview: null, expanded: false, transactionTo: "", transactionData: "" });
  }

  return { render, onInput, onClick, onSubmit, init, resetSession };
}
