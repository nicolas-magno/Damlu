import { evmAddress, verifyShares } from '../sepolia-client.js';
import { projectTokenEvents, describeTokenEvents, narrateTokenEvent, tokenEventNeedsVerification } from "../prototype.js";

export function createTokenPage({ app, $, T, image, heading, esc, shell, investor, linaHelp, fmtMoney = value => value }) {
  const state = {
    wallet: "alpha",
    tokenData: null,
    selectedId: null
  };

  const stages = [
    ["Emissão", "Issuance", "O contrato cria cotas após a confirmação da operação.", "The contract creates shares after operation confirmation."],
    ["Custódia", "Custody", "O endereço da carteira mantém o saldo consultado na rede.", "The wallet address holds the balance shown on-chain."],
    ["Transferência ou bloqueio", "Transfer or block", "Só carteiras aprovadas podem transferir. Uma operação rejeitada não muda o saldo.", "Only approved wallets can transfer. A rejected operation leaves the balance unchanged."],
    ["Resgate", "Redemption", "As cotas resgatadas saem do saldo e são queimadas.", "Redeemed shares leave the balance and are burned."]
  ];
  let stage = 0;
  let address = "";
  let lookup;
  let request = 0;

  const ownership = [
    "A titularidade registra a quem a cota pertence, a custódia indica onde ela é mantida e o lastro exige comprovação separada.",
    "Ownership records who owns the share, custody indicates where it is held, and reserves require separate evidence."
  ];

  function eventEvidence({ source, network, balanceBefore, balanceAfter, explorerUrl }) {
    return `<p class="source token-event-source">${T("Fonte", "Source")} · ${esc(source)} · ${T("Rede", "Network")} · ${esc(network)}</p>
      <p>${balanceBefore == null || balanceAfter == null ? T("Saldo antes e depois indisponível.", "Before and after balances unavailable.")
        : `${T("Saldo antes → depois", "Balance before → after")} · ${esc(balanceBefore)} → ${esc(balanceAfter)}`}</p>
      ${explorerUrl ? `<a href="${esc(explorerUrl)}" target="_blank" rel="noopener noreferrer">${T("Ver transação no Etherscan", "View transaction on Etherscan")} ↗</a>`
        : `<span class="tiny">${T("Sem link público para este evento.", "No public link for this event.")}</span>`}`;
  }

  function renderVerifier() {
    const descriptions = {
      issue: T("Emissão", "Issuance"), transfer: T("Transferência", "Transfer"), redeem: T("Resgate", "Redemption"),
      blocked: T("Carteira bloqueada", "Wallet blocked"), approved: T("Carteira aprovada", "Wallet approved")
    };
    return `<section class="surface invest-stack protection-section" aria-labelledby="token-verifier-title">
      <header><h2 id="token-verifier-title">${T("Verifique sua cota", "Verify your share")}</h2>
        <p>${T("Explore o ciclo da cota e consulte os registros de uma carteira na rede de teste Sepolia.", "Explore the share lifecycle and look up a wallet on the Sepolia test network.")}</p></header>
      <div class="token-verifier-grid">
        <div class="review-card invest-stack">
          <h3>${T("Ciclo da cota", "Share lifecycle")}</h3>
          <div class="token-stages" role="group" aria-label="${T("Etapas da cota", "Share stages")}">
            ${stages.map(([pt, en], index) => `<button type="button" class="btn outline" data-action="token-stage" data-stage="${index}" aria-pressed="${index === stage}">${T(pt, en)}</button>`).join("")}
          </div>
          <p role="status">${T(...stages[stage].slice(2))}</p>
        </div>
        <form id="token-sepolia-lookup" class="review-card invest-stack" aria-labelledby="token-lookup-title">
          <h3 id="token-lookup-title">${T("Consultar carteira", "Look up a wallet")}</h3>
          <label class="field" for="token-sepolia-address"><span>${T("Endereço da carteira em Sepolia", "Sepolia wallet address")}</span>
            <input id="token-sepolia-address" name="wallet" value="${esc(address)}" placeholder="0x…" maxlength="42" autocomplete="off" spellcheck="false" required></label>
          <button type="submit" class="btn" ${lookup?.pending ? "disabled" : ""}>${T("Consultar saldo e eventos", "Look up balance and events")}</button>
          <small class="muted">${T("Fonte: contrato de cotas em Sepolia, consultado via RPC público.", "Source: the Sepolia shares contract, queried via public RPC.")}</small>
          <div id="token-lookup-status" role="status">${esc(lookup?.message)}</div>
        </form>
      </div>
      ${lookup?.data ? `<dl class="invest-facts">
        <div><dt>balanceOf</dt><dd>${esc(lookup.data.balance)}</dd></div>
        <div><dt>${T("Soma dos eventos", "Event sum")}</dt><dd>${esc(lookup.data.indexedBalance)}</dd></div>
        <div><dt>${T("Reconciliação", "Reconciliation")} · ${T("bloco", "block")} ${lookup.data.block}</dt>
          <dd>${lookup.data.matches ? T("Saldos conferem", "Balances match") : T("Divergência encontrada", "Discrepancy found")}</dd></div>
        </dl><ul class="line-list">${lookup.data.events.map(event => `<li><div><strong>${descriptions[event.type]} · ${T("bloco", "block")} ${event.block}${event.amount !== "0" ? " · " + esc(event.amount) : ""}</strong>
        ${eventEvidence(event)}</div></li>`).join("")}</ul>
        ${lookup.data.events.length ? "" : `<p>${T("Nenhum evento para este endereço.", "No events for this address.")}</p>`}` : ""}
      ${linaHelp?.({ id: "token", question: T("O que minha cota comprova?", "What does my share record prove?"),
        answer: T(...ownership), href: lookup?.data?.contract
          ? "https://sepolia.etherscan.io/address/" + lookup.data.contract : "./fixtures/eventos-cotas-ficticios.json" }) ?? ""}
    </section>`;
  }

  async function onSubmit(event) {
    if (event.target.id !== "token-sepolia-lookup") return;
    event.preventDefault();
    address = event.target.elements.wallet.value.trim();
    const current = ++request;
    if (!evmAddress.test(address)) {
      lookup = { message: T("Informe um endereço 0x com 40 dígitos hexadecimais.", "Enter a 0x address with 40 hexadecimal digits.") };
      shell();
      return;
    }
    lookup = { pending: true, message: T("Consultando Sepolia…", "Reading Sepolia…") };
    shell();
    try {
      const data = await verifyShares(address);
      if (current === request) lookup = { data };
    } catch (error) {
      if (current === request) lookup = { message: ["NOT_DEPLOYED", "NO_RPC"].includes(error.message)
        ? T("Configure o contrato de cotas e o RPC público de Sepolia para consultar a rede.", "Configure the shares contract and public Sepolia RPC to query the network.")
        : T("A leitura de Sepolia está indisponível. Tente novamente.", "Sepolia reads are unavailable. Try again.") };
    }
    if (current === request && app.page === "token") shell();
  }

  function renderExamples() {
    const all = state.tokenData?.wallets || {};
    const events = all[state.wallet] || [];
    const final = events.filter(e => e.type !== "blocked").sort((a, b) => a.date.localeCompare(b.date));
    const snapshots = new Map();
    let projected = { balance: 0, pending: 0 };
    try {
      projected = projectTokenEvents(final, (id, before, after) => snapshots.set(id, { before, after }));
    } catch {
      projected = { balance: 0, pending: 0, error: true };
    }
    const timeline = describeTokenEvents(events, app.lang);
    const selected = events.find(event => event.id === state.selectedId);
    let confirmed = 0;
    const entries = timeline.map((event, index) => {
      const verify = tokenEventNeedsVerification(event, timeline[index - 1]);
      const snapshot = snapshots.get(event.id);
      const balanceBefore = snapshot?.before ?? confirmed;
      confirmed = snapshot?.after ?? confirmed;
      return `<li><small>${esc(event.date)} · ${esc(event.id)}</small>
        <button class="btn light" data-action="token-narrate" data-event="${esc(event.id)}" aria-pressed="${event.id === state.selectedId}">${esc(event.text)}</button>
        ${verify ? `<span class="pill bridge-verify">${T("⚠ Verificar", "⚠ Verify")}</span>` : ""}
        <span class="pill ${event.final ? "" : "orange"}">${event.final ? T("Confirmado no cenário", "Confirmed in scenario") : T("Pendente", "Pending")}</span>
        ${eventEvidence({ source: T("Fixture fictícia local", "Local fictional fixture"), network: T("Simulação local", "Local simulation"),
          balanceBefore: projected.error ? null : balanceBefore, balanceAfter: projected.error ? null : confirmed })}</li>`;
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
          <a href="./fixtures/eventos-cotas-ficticios.json">${T("Abrir fonte local", "Open local source")}</a>
        </div>
        <div class="button-row"><button class="btn outline" data-action="token-evidence" ${selected ? "" : "disabled"}>${T("Ver evidência técnica", "View technical evidence")}</button></div>
        <dialog class="bridge-dialog" id="token-evidence" aria-labelledby="token-evidence-title">
          <h2 id="token-evidence-title">${T("Evidência técnica", "Technical evidence")}</h2>
          <pre>${selected ? esc(JSON.stringify(selected, null, 2)) : ""}</pre>
          <form method="dialog"><button class="btn outline">${T("Fechar", "Close")}</button></form>
        </dialog>
        ${linaHelp?.({ id: "token-local", question: T("Por que o saldo não mudou?", "Why did the balance stay the same?"),
          answer: T("A transferência bloqueada e o evento pendente mantêm o saldo confirmado. Confira o histórico da carteira fictícia.",
            "The blocked transfer and pending event leave the confirmed balance unchanged. Check the fictional wallet history."),
          href: "./fixtures/eventos-cotas-ficticios.json" }) ?? ""}
        <div class="callout" style="margin-top:18px">${T("Uma transferência bloqueada aparece na linha do tempo, mas não diminui o saldo. Eventos pendentes também não alteram o saldo confirmado.", "A blocked transfer appears in the timeline but does not reduce balance. Pending events do not change confirmed balance.")}</div>
      </div></div>`;
  }

  let receiptId = "";
  const shareMovements = portfolio => portfolio.movements.filter(move => ["buy", "sell", "issuance", "redemption"].includes(move.kind));

  function renderSandbox() {
    return `<details class="surface protection-section" ${state.selectedId ? "open" : ""}><summary>${T("Explorar registros fictícios de custódia", "Explore fictional custody records")}</summary>${renderExamples()}</details>`;
  }

  function render() {
    if (!investor) return renderExamples();
    const portfolio = investor.get();
    const privateMode = portfolio.prefs.private;
    const positions = portfolio.positions;
    const activity = shareMovements(portfolio);
    const selected = activity.find(move => move.id === receiptId);
    const amount = (value, currency) => esc(fmtMoney(value, currency));
    const units = value => privateMode ? "••••" : esc(new Intl.NumberFormat(app.lang === "en" ? "en-US" : "pt-BR").format(value));
    const pending = portfolio.orders.filter(order => ["issuance", "buy", "sell", "redemption", "market"].includes(order.kind) && ["pending", "processing", "review", "open"].includes(order.status));
    const lockedPositions = positions.filter(position => position.quantity > (position.availableQuantity ?? position.quantity));
    return `${heading(T("CARTEIRA", "WALLET"), T("Minhas posições e custódia", "My holdings and custody"), T("Veja as cotas confirmadas, o que aguarda liquidação e os comprovantes da conta simulada.", "Review confirmed shares, activity awaiting settlement, and receipts from your simulated account."), "bracos-cruzados")}
      <section class="surface"><h2>${T("Posições confirmadas", "Confirmed holdings")}</h2>
      ${positions.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th scope="col">${T("Ativo", "Asset")}</th><th scope="col">${T("Cotas confirmadas", "Confirmed shares")}</th><th scope="col">${T("Disponíveis no mercado", "Available on the market")}</th><th scope="col">${T("Valor da posição", "Holding value")}</th></tr></thead>
      <tbody>${positions.map(position => `<tr><th scope="row">${esc(position.name)}</th><td>${units(position.quantity)}</td><td>${units(position.availableQuantity ?? position.quantity)}</td><td>${amount(position.quantity * position.price, position.currency)}</td></tr>`).join("")}</tbody></table></div>` :
        `<p>${T("As cotas adquiridas aparecem aqui após a confirmação.", "Purchased shares appear here after confirmation.")}</p><a class="btn outline" href="#assets" data-page="assets">${T("Explorar ativos", "Explore assets")}</a>`}
      ${lockedPositions.length ? `<p class="tiny">${T("Cotas emitidas pelo Pix seguem as regras de carência e resgate do fluxo de emissão.", "Shares issued through Pix follow the issuance flow’s lockup and redemption rules.")}</p>` : ""}</section>
      <div class="grid two protection-section">
        <section class="surface"><h2>${T("Em liquidação", "Awaiting settlement")}</h2>${pending.length ? `<ul class="line-list">${pending.map(order => `<li><span>${esc(app.lang === "en" ? order.labelEn ?? order.label : order.label)}</span><b>${amount(order.amount, order.currency)}</b></li>`).join("")}</ul>` : `<p>${T("Nenhuma movimentação de cotas pendente.", "No pending share activity.")}</p>`}</section>
        <section class="surface"><h2>${T("Comprovantes", "Receipts")}</h2>
        <p>${T("O registro local comprova a movimentação nesta conta simulada.", "The local record confirms movement in this simulated account.")}</p>
        ${activity.length ? `<ul class="line-list">${activity.map(move => `<li><span><strong>${esc(app.lang === "en" ? move.labelEn ?? move.label : move.label)}</strong><br><time datetime="${esc(move.at)}">${esc(new Date(move.at).toLocaleString(app.lang === "en" ? "en-US" : "pt-BR"))}</time></span><button class="btn outline" data-action="token-account-receipt" data-receipt="${esc(move.id)}">${T("Ver comprovante técnico", "View technical receipt")}</button></li>`).join("")}</ul>` : `<p>${T("Nenhum comprovante disponível.", "No receipts available.")}</p>`}
        </section>
      </div>
      ${renderVerifier()}
      <dialog class="bridge-dialog" id="token-account-evidence" aria-labelledby="token-account-evidence-title">
        <h2 id="token-account-evidence-title">${T("Comprovante técnico", "Technical receipt")}</h2>
        <p>${T("Registro da conta simulada neste dispositivo.", "Record from the simulated account on this device.")}</p>
        ${selected ? `<pre>${esc(JSON.stringify(privateMode ? { id: selected.id, kind: selected.kind, at: selected.at } : selected, null, 2))}</pre>` : ""}
        <form method="dialog"><button class="btn outline">${T("Fechar", "Close")}</button></form></dialog>`;
  }

  function onChange(e) {
    if (e.target.id === "wallet") {
      state.wallet = e.target.value;
      state.selectedId = null;
      shell();
    }
  }

  function onClick(el) {
    if (el.dataset.action === "token-stage") {
      stage = Number(el.dataset.stage);
      shell();
      $(`[data-stage="${stage}"]`)?.focus();
    }
    if (el.dataset.action === "token-account-receipt") {
      receiptId = el.dataset.receipt;
      shell();
      $("#token-account-evidence")?.showModal();
    }
    if (el.dataset.action === "token-narrate") {
      state.selectedId = el.dataset.event;
      shell();
      document.querySelector('[data-action="token-narrate"][aria-pressed="true"]')?.focus();
    }
    if (el.dataset.action === "token-evidence") $("#token-evidence")?.showModal();
  }

  function afterRender() {
    if (investor && app.page !== "sandbox") return;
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
      if (app.page === "token" || app.page === "sandbox") shell();
    }).catch(() => {
    });
  }
  return { render, renderSandbox, onClick, onChange, onSubmit, loadEvents, afterRender,
    contextData: () => ({ events: investor ? shareMovements(investor.get()).length : state.tokenData?.wallets?.[state.wallet]?.length ?? 0 }) };
}
