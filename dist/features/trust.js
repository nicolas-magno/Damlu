import { verifySignedRegistry, checkRegisteredIdentifier, previewTransaction } from "../trust.js";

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
      input: T("Informe um link, domínio, e-mail ou código de remetente válido.", "Enter a valid link, domain, email or sender code.")
    };
    return state.trustResult ? `<div class="result ${state.trustResult === "known" ? "" : "warn"}" role="status" id="trust-result" tabindex="-1"><strong>${messages[state.trustResult]}</strong>
      <p>${state.trustResult === "known" ? T("A correspondência vale para o endereço registrado. Verifique a mensagem por um canal conhecido antes de responder ou compartilhar dados.", "The match applies to the registered address. Check the message through a known channel before replying or sharing information.") : T("Abra o canal conhecido por conta própria e peça confirmação antes de agir.", "Open the known channel yourself and ask for confirmation before acting.")}</p></div>` : "";
  }

  function transaction() {
    const preview = state.transactionPreview;
    const explanation = preview?.functionName === "approve"
      ? preview.risk === "danger" ? T("Concede acesso sem limite aos seus tokens.", "Grants unlimited access to your tokens.") : T("Permite ao destinatário movimentar tokens até o valor informado.", "Lets the recipient move tokens up to the stated amount.")
      : preview?.functionName === "transfer" ? T("Move tokens diretamente para o destinatário.", "Moves tokens directly to the recipient.")
        : preview?.sourceId ? esc(preview.functionName + " · " + preview.risk + " · " + preview.args.map(a => a.name + "=" + a.value).join(", ")) : T("O destino ou a operação não pôde ser reconhecido. Confirme a origem antes de assinar.", "The destination or action could not be recognized. Confirm the source before signing.");
    return `<details class="surface protection-section" ${state.expanded ? "open" : ""}><summary>${T("Inspeção técnica de transação", "Technical transaction inspection")}</summary>
      <p>${T("A análise usa um contrato fictício e funciona localmente.", "Analysis uses a fictional contract and runs locally.")}</p>
      <form id="trust-transaction">
        <div class="field"><label for="tx-to">${T("Endereço do contrato de destino", "Destination contract address")}</label><input id="tx-to" name="to" value="${esc(state.transactionTo)}" spellcheck="false" required></div>
        <div class="field"><label for="tx-data">${T("Dados da transação em hexadecimal", "Transaction data in hexadecimal")}</label><textarea id="tx-data" name="data" spellcheck="false" required>${esc(state.transactionData)}</textarea></div>
        <button class="btn outline" type="submit">${T("Analisar transação", "Analyze transaction")}</button>
      </form>
      ${preview ? `<div class="result ${preview.risk === "danger" ? "warn" : ""}" id="trust-preview" role="status" tabindex="-1"><p>${explanation}</p>${preview.recipient ? `<p>${T("Destinatário", "Recipient")} <code>${esc(preview.recipient)}</code></p>` : ""}${preview.amount !== null ? `<p>${T("Quantidade em unidades do contrato", "Amount in contract units")} <code>${esc(preview.amount)}</code></p>` : ""}</div>` : ""}</details>`;
  }

  function render() {
    return `${heading(T("PLANEJAR E PROTEGER", "PLAN AND PROTECT"), T("Central de confiança", "Trust center"), T("Confira um canal ou remetente antes de clicar, responder ou enviar dados.", "Check a channel or sender before clicking, replying, or sharing information."), "alerta")}
      <div class="split"><section class="surface"><h2>${T("Conferir um canal", "Check a channel")}</h2>
      <p>${T("Experimente o domínio fictício demo.damlu.local ou o código demo-001.", "Try the fictional domain demo.damlu.local or the code demo-001.")}</p>
      <form id="trust-channel"><div class="field"><label for="trust-input">${T("Link, domínio, e-mail ou código do remetente", "Link, domain, email or sender code")}</label>
      <input id="trust-input" name="channel" spellcheck="false" autocomplete="off" value="${esc(state.value)}" maxlength="2048" required></div>
      <button class="btn" type="submit">${T("Verificar canal", "Check channel")}</button></form>
      ${state.registryStatus === "loading" ? `<p role="status">${T("Carregando registro de exemplo…", "Loading sample registry…")}</p>` : ""}
      ${checkResult()}
      </section><section class="surface"><h2>${T("Recebi uma mensagem suspeita", "I received a suspicious message")}</h2>
      <ol><li>${T("Interrompa o contato e guarde uma cópia da mensagem, ocultando códigos e chaves.", "Stop the contact and save a copy of the message with codes and keys hidden.")}</li>
      <li>${T("Abra o canal oficial pelo endereço que você já conhece e confirme o pedido.", "Open the official channel using the address you already know and confirm the request.")}</li>
      <li>${T("Se já compartilhou dados ou assinou uma transação, procure suporte pelo canal oficial e acompanhe sua carteira.", "If you already shared information or signed a transaction, contact support through its official channel and monitor your wallet.")}</li></ol>
      <a href="#compliance" data-page="compliance">${T("Abrir Central de ajuda", "Open the Help center")}</a></section></div>${transaction()}`;
  }

  function onInput({ target }) {
    if (target.id === "trust-input") state.value = target.value;
    if (target.id === "tx-to") state.transactionTo = target.value;
    if (target.id === "tx-data") state.transactionData = target.value;
    if (target.form?.id === "trust-transaction") {
      state.expanded = true;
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
      const tx = {to:state.transactionTo.trim(), data:state.transactionData.trim()};
      try {
        const res = await fetch("/api/fixtures/decode", {method:"POST", headers:{"Content-Type":"application/json"},
          body:JSON.stringify(tx), signal:AbortSignal.timeout(2000)});
        if (!res.ok) throw Error();
        state.transactionPreview = await res.json();
      } catch { state.transactionPreview = previewTransaction(tx); }
      window.__damluPreview = state.transactionPreview.sourceId ? tx : null;
      shell();
      $("#trust-preview")?.focus();
    }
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
    window.__damluPreview = null;
    Object.assign(state, { value: "", trustResult: "", scope: "", transactionPreview: null, expanded: false, transactionTo: "", transactionData: "" });
  }

  return { render, onInput, onSubmit, init, resetSession };
}
