import { projectTokenEvents, describeTokenEvents, narrateTokenEvent, tokenEventNeedsVerification } from "../prototype.js";

export function createTokenPage({ app, $, T, image, heading, esc, shell }) {
  const state = {
    wallet: "alpha",
    tokenData: null,
    selectedId: null
  };

  function render() {
    const all = state.tokenData?.wallets || {};
    const events = all[state.wallet] || [];
    const final = events.filter((e) => e.type !== "blocked");
    let projected = { balance: 0, pending: 0 };
    try {
      projected = projectTokenEvents(final);
    } catch {
      projected = { balance: 0, pending: 0, error: true };
    }
    const timeline = describeTokenEvents(events, app.lang);
    const selected = events.find(event => event.id === state.selectedId);
    const entries = timeline.map((event, index) => {
      const verify = tokenEventNeedsVerification(event, timeline[index - 1]);
      return `<li><small>${esc(event.date)} · ${esc(event.id)}</small>
        <button class="btn light" data-action="token-narrate" data-event="${esc(event.id)}" aria-pressed="${event.id === state.selectedId}">${esc(event.text)}</button>
        ${verify ? `<span class="pill bridge-verify">${T("⚠ Verificar", "⚠ Verify")}</span>` : ""}
        <span class="pill ${event.final ? "" : "orange"}">${event.final ? T("Confirmado na fixture", "Confirmed in fixture") : T("Pendente", "Pending")}</span></li>`;
    }).join("");
    return `${heading(T("COTAS E REGISTROS", "SHARES AND RECORDS"), T("A história da sua cota.", "Your share, explained."),
      T("Veja eventos traduzidos para linguagem simples e confira quando uma informação ainda não foi confirmada.",
        "See events in plain language and know when a detail is not yet confirmed."), "bracos-cruzados")}
      <div class="split"><div class="surface">
        <div class="field"><label for="wallet">${T("Carteira de exemplo", "Example wallet")}</label>
        <select id="wallet">
          <option value="alpha" ${state.wallet === "alpha" ? "selected" : ""}>${T("Carteira A · movimentações", "Wallet A · activity")}</option>
          <option value="beta" ${state.wallet === "beta" ? "selected" : ""}>${T("Carteira B · recebimento", "Wallet B · receiving")}</option>
          <option value="empty" ${state.wallet === "empty" ? "selected" : ""}>${T("Carteira C · sem eventos", "Wallet C · no events")}</option>
        </select></div>
        <div class="metric-grid" style="grid-template-columns:1fr 1fr">
          <div class="metric"><span>${T("SALDO CONFIRMADO", "CONFIRMED BALANCE")}</span><strong>${projected.balance}</strong><span>${T("cotas no histórico local", "shares in local history")}</span></div>
          <div class="metric"><span>${T("PENDENTE", "PENDING")}</span><strong>${projected.pending}</strong><span>${T("evento não finalizado", "unfinalized event")}</span></div>
        </div>
        <div class="section-heading"><h2>${T("Linha do tempo", "Timeline")}</h2></div>
        ${entries ? `<ol class="timeline">${entries}</ol>` : `<div class="result warn">${T("Nenhum evento encontrado para esta carteira. Não é possível confirmar um saldo.", "No events found for this wallet. A balance cannot be confirmed.")}</div>`}
      </div><div class="surface">
        <div class="lina-panel"><img src="${image("explicando")}" alt="Lina"><div><b>${T("O que o registro comprova", "What the record proves")}</b>
        <p class="tiny">${T("O evento mostra o movimento da cota. Direitos, pagamento e lastro exigem outras fontes.", "An event shows share movement. Rights, payment and reserves require other sources.")}</p></div></div>
        <div class="result warn"><strong>${T("Origem dos registros", "Record source")}</strong>
          <p>${T("Esta linha do tempo usa eventos sintéticos locais. Em produção, os eventos viriam do contrato publicado em Sepolia.", "This timeline uses local synthetic events. In production, the events would come from the contract published on Sepolia.")}</p>
          <a href="https://sepolia.etherscan.io/" target="_blank" rel="noopener">Sepolia Etherscan</a> · ${T("Explorador sem conexão com esta demo", "Explorer is not connected to this demo")}
        </div>
        <div class="button-row"><button class="btn outline" data-action="token-evidence" ${selected ? "" : "disabled"}>${T("Ver evidência técnica", "View technical evidence")}</button></div>
        <dialog class="bridge-dialog" id="token-evidence" aria-labelledby="token-evidence-title">
          <h2 id="token-evidence-title">${T("Evidência técnica", "Technical evidence")}</h2>
          <pre>${selected ? esc(JSON.stringify(selected, null, 2)) : ""}</pre>
          <form method="dialog"><button class="btn outline">${T("Fechar", "Close")}</button></form>
        </dialog>
        <div class="callout" style="margin-top:18px">${T("Uma transferência bloqueada aparece na linha do tempo, mas não diminui o saldo. Eventos pendentes também não alteram o saldo confirmado.", "A blocked transfer appears in the timeline but does not reduce balance. Pending events do not change confirmed balance.")}</div>
      </div></div>`;
  }

  function onChange(e) {
    if (e.target.id === "wallet") {
      state.wallet = e.target.value;
      state.selectedId = null;
      shell();
    }
  }

  function onClick(el) {
    if (el.dataset.action === "token-narrate") {
      state.selectedId = el.dataset.event;
      shell();
      document.querySelector('[data-action="token-narrate"][aria-pressed="true"]')?.focus();
    }
    if (el.dataset.action === "token-evidence") $("#token-evidence").showModal();
  }

  function afterRender() {
    const events = state.tokenData?.wallets?.[state.wallet] ?? [];
    const ordered = [...events].sort((a, b) => a.date.localeCompare(b.date));
    const index = ordered.findIndex(event => event.id === state.selectedId);
    const event = ordered[index];
    if (event) {
      const warning = tokenEventNeedsVerification(event, ordered[index - 1]);
      const pose = warning ? "alerta" : { mint: "comemorando", burn: "cofrinho" }[event.type] ?? "explicando";
      const pt = warning ? " Detectei uma inconsistência na linha do tempo. Recomendo conferir a evidência técnica." : "";
      const en = warning ? " I found a discrepancy in the timeline. I recommend checking the technical evidence." : "";
      const pending = !event.final && event.type !== "blocked";
      window.__lina?.say(pose,
        (pending ? "Evento pendente. " : "") + narrateTokenEvent(event, "pt") + pt,
        (pending ? "Pending event. " : "") + narrateTokenEvent(event, "en") + en);
    } else if (ordered.some((item, i) => tokenEventNeedsVerification(item, ordered[i - 1]))) {
      window.__lina?.say("alerta",
        "Detectei uma inconsistência na linha do tempo. Recomendo conferir a evidência técnica.",
        "I found a discrepancy in the timeline. I recommend checking the technical evidence.");
    }
  }

  function loadEvents() {
    fetch("./fixtures/eventos-cotas-ficticios.json").then((r) => r.ok ? r.json() : null).then((data) => {
      state.tokenData = data;
      if (app.page === "token") shell();
    }).catch(() => {
    });
  }
  return { render, onClick, onChange, loadEvents, afterRender, contextData: () => ({ events: state.tokenData?.wallets?.[state.wallet]?.length ?? 0 }) };
}
