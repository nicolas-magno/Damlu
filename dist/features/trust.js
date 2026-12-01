import { verifySignedRegistry, checkRegisteredIdentifier, previewTransaction, TRANSACTION_EXAMPLES } from "../trust.js";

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
  if (/^0x[0-9a-f]{40}$/i.test(text)) return { identifier: text.toLowerCase(), scope: "wallet" };
  if (/^[^@<>]+@[a-z\d.-]+$/i.test(text)) return { identifier: text.toLowerCase(), scope: "email" };
  if (/^[a-z\d.-]+$/i.test(text)) return { identifier: text.toLowerCase(), scope: text.includes(".") ? "domain" : "code" };
  return null;
}

export function createTrustPage({ app, $, T, heading, esc, shell }) {
  const state = { value: "", trustResult: "", scope: "", trustRegistry: null, registryStatus: "loading",
    transactionPreview: null, expanded: false, transactionTo: "", transactionData: "" };

  function checkResult() {
    const messages = {
      known: state.scope === "domain"
        ? T("Domínio encontrado no registro de exemplo", "Domain found in the sample registry")
        : T("Identificador encontrado no registro de exemplo", "Identifier found in the sample registry"),
      unknown: T("Canal não reconhecido", "Channel not recognized"),
      invalid: T("Registro de canais indisponível", "Channel registry unavailable"),
      input: T("Informe um link, domínio, e-mail, carteira ou código de remetente válido.", "Enter a valid link, domain, email, wallet or sender code.")
    };
    return state.trustResult ? `<div class="result ${state.trustResult === "known" ? "" : "warn"}" role="status" id="trust-result" tabindex="-1"><strong>${messages[state.trustResult]}</strong>
      <p>${state.trustResult === "known" ? T("A correspondência vale para o endereço registrado. Verifique a mensagem por um canal conhecido antes de responder ou compartilhar dados.", "The match applies to the registered address. Check the message through a known channel before replying or sharing information.") : T("Abra o canal conhecido por conta própria e peça confirmação antes de agir.", "Open the known channel yourself and ask for confirmation before acting.")}</p></div>` : "";
  }

  function transaction() {
    const preview = state.transactionPreview;
    const labels = {
      low:T("Baixo", "Low"), attention:T("Atenção", "Caution"), danger:T("Perigo", "Danger")
    };
    const reasons = {
      unlimited:T("Concede acesso sem limite aos seus tokens.", "Grants unlimited access to your tokens."),
      allowance:T("Permite movimentar tokens até o valor informado.", "Allows token movement up to the stated amount."),
      transfer:T("Move tokens diretamente para o destinatário no cenário simulado.", "Moves tokens directly to the recipient in the simulation."),
      insufficient_balance:T("O valor excede o saldo simulado; a transferência não seria executada.", "The amount exceeds the simulated balance; the transfer would fail."),
      invalid_recipient:T("O endereço de destino é zero; a transferência simulada falharia.", "The destination is the zero address; the simulated transfer would fail.")
    };
    const explanation = reasons[preview?.reason] ?? (preview?.sourceId
      ? T("A ABI identificou a operação. Revise o que ela autoriza antes de assinar.", "The ABI identified the action. Review its permissions before signing.")
      : T("O destino ou a operação não pôde ser reconhecido. Confirme a origem antes de assinar.", "The destination or action could not be recognized. Confirm the source before signing."));
    const exampleLabels = {
      transfer:T("Transferência legítima", "Legitimate transfer"),
      unlimited:T("Aprovação ilimitada", "Unlimited approval"),
      unknown:T("Contrato desconhecido", "Unknown contract")
    };
    const simulation = preview?.simulation;
    const amount = value => esc(value === "Ilimitado" ? T("Ilimitado", "Unlimited") : value);
    const comparison = simulation ? `<table><caption>${T("Simulação local", "Local simulation")}</caption><thead><tr><th scope="col">${T("Item", "Item")}</th><th scope="col">${T("Antes", "Before")}</th><th scope="col">${T("Depois", "After")}</th></tr></thead><tbody><tr><th scope="row">${T("Saldo", "Balance")}</th><td>${amount(simulation.balanceBefore)}</td><td>${amount(simulation.balanceAfter)}</td></tr>${simulation.allowanceBefore !== null ? `<tr><th scope="row">${T("Permissão", "Allowance")}</th><td>${amount(simulation.allowanceBefore)}</td><td>${amount(simulation.allowanceAfter)}</td></tr>` : ""}</tbody></table>` : "";
    return `<details class="surface protection-section" ${state.expanded ? "open" : ""}><summary>${T("Inspeção técnica de transação", "Technical transaction inspection")}</summary>
      <p>${T("O exemplo começa com 100 tokens fictícios e permissão zero. A análise não consulta sua carteira.", "The example starts with 100 fictional tokens and zero allowance. The analysis does not read your wallet.")}</p>
      <div>${Object.entries(exampleLabels).map(([id,label]) => `<button type="button" class="btn outline" data-action="trust-example" data-example="${id}">${label}</button>`).join(" ")}</div>
      <form id="trust-transaction">
        <div class="field"><label for="tx-to">${T("Endereço do contrato de destino", "Destination contract address")}</label><input id="tx-to" name="to" value="${esc(state.transactionTo)}" spellcheck="false" required></div>
        <div class="field"><label for="tx-data">${T("Dados da transação em hexadecimal", "Transaction data in hexadecimal")}</label><textarea id="tx-data" name="data" spellcheck="false" required>${esc(state.transactionData)}</textarea></div>
        <button class="btn outline" type="submit">${T("Analisar transação", "Analyze transaction")}</button>
      </form>
      ${preview ? `<div class="result ${preview.risk === "danger" ? "warn" : ""}" id="trust-preview" role="status" tabindex="-1"><span class="pill">${labels[preview.risk]}</span><p>${explanation}</p>${preview.recipient ? `<p>${T("Destinatário", "Recipient")} <code>${esc(preview.recipient)}</code></p>` : ""}${preview.amount != null ? `<p>${preview.displayAmount != null ? T("Quantidade em tokens", "Token amount") : T("Quantidade bruta", "Raw amount")} <code>${amount(preview.displayAmount ?? preview.amount)}</code></p>` : ""}${comparison}</div>` : ""}</details>`;
  }

  function render() {
    return `${heading(T("PLANEJAR E PROTEGER", "PLAN AND PROTECT"), T("Central de confiança", "Trust center"), T("Confira um canal ou remetente antes de clicar, responder ou enviar dados.", "Check a channel or sender before clicking, replying, or sharing information."), "alerta")}
      <div class="split"><section class="surface"><h2>${T("Conferir um canal", "Check a channel")}</h2>
      <p>${T("Experimente o domínio fictício demo.damlu.local ou o código demo-001.", "Try the fictional domain demo.damlu.local or the code demo-001.")}</p>
      <form id="trust-channel"><div class="field"><label for="trust-input">${T("Link, domínio, e-mail, carteira ou código do remetente", "Link, domain, email, wallet or sender code")}</label>
      <input id="trust-input" name="channel" spellcheck="false" autocomplete="off" value="${esc(state.value)}" maxlength="2048" required></div>
      <button class="btn" type="submit">${T("Verificar canal", "Check channel")}</button></form>
      ${state.registryStatus === "loading" ? `<p role="status">${T("Carregando registro de exemplo…", "Loading sample registry…")}</p>` : ""}
      ${state.registryStatus === "ready" ? `<p>${T("Assinatura verificada", "Verified signature")} <strong>Ed25519</strong> · ${esc(state.trustRegistry.payload.version)} · ${T("Válido até", "Valid until")} <time datetime="${esc(state.trustRegistry.payload.expiresAt)}">${new Intl.DateTimeFormat(app.lang === "en" ? "en" : "pt-BR", {dateStyle:"long", timeZone:"UTC"}).format(new Date(state.trustRegistry.payload.expiresAt))}</time></p>` : ""}
      ${checkResult()}
      </section><section class="surface"><h2>${T("Recebi uma mensagem suspeita", "I received a suspicious message")}</h2>
      <ol><li>${T("Interrompa o contato e guarde uma cópia da mensagem, ocultando códigos e chaves.", "Stop the contact and save a copy of the message with codes and keys hidden.")}</li>
      <li>${T("Abra o canal oficial pelo endereço que você já conhece e confirme o pedido.", "Open the official channel using the address you already know and confirm the request.")}</li>
      <li>${T("Se já compartilhou dados ou assinou uma transação, procure suporte pelo canal oficial e acompanhe sua carteira.", "If you already shared information or signed a transaction, contact support through its official channel and monitor your wallet.")}</li></ol>
      <a href="#compliance" data-page="compliance">${T("Abrir Central de ajuda", "Open the Help center")}</a></section></div>${transaction()}<section class="surface protection-section">
      <h2>${T("Primeiros 30 minutos de um incidente", "First 30 minutes of an incident")}</h2>
      <ol>
      <li><strong>0–5 min</strong> ${T("Acione o responsável de plantão. Abra um protocolo, registre horário e escopo e preserve evidências sem expor credenciais.", "Page the on-call lead. Open a case, record time and scope, and preserve evidence without exposing credentials.")}</li>
      <li><strong>5–15 min</strong> ${T("Restrinja o fluxo afetado com aprovação do responsável. Preserve logs, hashes e registros de transações em acesso restrito.", "Restrict the affected workflow with approval from the lead. Preserve logs, hashes and transaction records in a restricted location.")}</li>
      <li><strong>15–30 min</strong> ${T("Encaminhe o caso para Segurança e Compliance. Confirme o alcance, registre decisões e publique instruções nos canais verificados.", "Escalate to Security and Compliance. Confirm scope, record decisions and publish instructions through verified channels.")}</li>
      </ol></section>`;
  }

  let previewRequest = 0;
  function onInput({ target }) {
    if (target.id === "trust-input") state.value = target.value;
    if (target.id === "tx-to") state.transactionTo = target.value;
    if (target.id === "tx-data") state.transactionData = target.value;
    if (target.form?.id === "trust-transaction") {
      state.expanded = true;
      previewRequest++;
      state.transactionPreview = null;
      $("#trust-preview")?.remove();
      window.__damluPreview = null;
    }
  }

  async function onSubmit(event) {
    if (event.target.id === "trust-channel") {
      event.preventDefault();
      state.value = event.target.elements.channel.value;
      const channel = identifyChannel(state.value);
      state.scope = channel?.scope ?? "";
      state.trustResult = !channel ? "input" : state.registryStatus === "ready" ? checkRegisteredIdentifier(state.trustRegistry, channel.identifier).status : "invalid";
      shell();
      $("#trust-result")?.focus();
    }
    if (event.target.id === "trust-transaction") {
      event.preventDefault();
      state.expanded = true;
      state.transactionTo = event.target.elements.to.value;
      state.transactionData = event.target.elements.data.value;
      await analyzeTransaction();
    }
  }

  function onClick(control) {
    if (control.dataset.action !== "trust-example") return;
    const example = TRANSACTION_EXAMPLES[control.dataset.example];
    if (!Object.hasOwn(TRANSACTION_EXAMPLES, control.dataset.example)) return;
    state.expanded = true;
    state.transactionTo = example.to;
    state.transactionData = example.data;
    return analyzeTransaction();
  }

  async function analyzeTransaction() {
    const request = ++previewRequest;
    const tx = {to:state.transactionTo.trim(), data:state.transactionData.trim()};
    let preview = previewTransaction(tx);
    try {
      const res = await fetch("/api/fixtures/decode", {method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify(tx), signal:AbortSignal.timeout(2000)});
      if (res.ok) {
        const decoded = await res.json();
        if (decoded.sourceId) preview = preview.simulation ? {...decoded, ...preview} : decoded;
      }
    } catch {}
    if (request !== previewRequest) return;
    state.transactionPreview = preview;
    window.__damluPreview = preview.sourceId ? tx : null;
    shell();
    $("#trust-preview")?.focus();
  }

  async function init() {
    try {
      const response = await fetch("./fixtures/registro-assinado.json");
      if (!response.ok) throw new Error("Registry unavailable");
      const registry = await response.json();
      if (!await verifySignedRegistry(registry)) throw new Error("Registry invalid");
      state.trustRegistry = registry;
      state.registryStatus = "ready";
    } catch {
      state.registryStatus = "unavailable";
    }
    if (app.page === "trust") shell();
  }

  function resetSession() {
    previewRequest++;
    window.__damluPreview = null;
    Object.assign(state, { value: "", trustResult: "", scope: "", transactionPreview: null, expanded: false, transactionTo: "", transactionData: "" });
  }

  return { render, onInput, onClick, onSubmit, init, resetSession };
}
