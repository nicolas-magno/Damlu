import { authorizeDemoWallet, createGuardianCodes, demoWalletSettings, enrollDemoPasskey, recoverDemoWallet,
  setWalletDailyLimit, simulatedPaymaster, verifyBridgeReceipt } from "../demo-wallet.js";
import { txHash } from "../sepolia-client.js";
import { pixTimer, pixRedemptionDays, pixIssuancePayload, pixProgress } from "../pix-journey.js";
import { simulate } from "../domain.js";

const deposit = order => order.kind === "deposit";
const validAmount = value => Number.isFinite(Number(value)) && Number(value) >= 100 && Number(value) <= 100_000;
const moneyValue = raw => Number(String(raw).trim().replace(",", "."));

export function createPixPage({ app, $, T, fmtMoney, heading, esc, shell, investor, toast, linaFeedback }) {
  const state = {
    session: true, historyReady: false, amount: "1000", history: [], redemptions: [],
    order: null, error: "", notice: "", busy: false, loading: true, redemptionIntent: null, redeemShares: "1",
    sandbox: false, issueShares: true, createToken: null, modal: null, redemptionRetry: null
  };

  let timer;
  let walletId = null;
  let guardianCodes = [];
  const pendingRedemptions = new Map();

  function renderWalletSettings() {
    if (!walletId) return "";
    const settings = demoWalletSettings(walletId);
    return `<details class="surface invest-stack" ${state.walletOpen ? "open" : ""} id="pix-wallet-settings">
      <summary>${T("Carteira e autorizações", "Wallet and authorizations")}</summary>
      <p>${settings.passkey ? "Passkey WebAuthn" : T("Credencial P-256 deste navegador", "This browser's P-256 credential")} ·
      ${simulatedPaymaster.covered ? T("Gás patrocinado no cenário", "Sponsored gas in the scenario") : ""}</p>
      <div class="button-row"><label>${T("Limite diário em BRL (UTC)", "Daily BRL limit (UTC)")} <input id="pix-daily-limit" type="number" min="100" max="100000" step="0.01" value="${settings.limitCents / 100}"></label>
        <button class="btn outline" data-action="pix-limit" ${state.busy ? "disabled" : ""}>${T("Salvar limite", "Save limit")}</button>
        ${settings.passkeyAvailable && !settings.passkey ? `<button class="btn outline" data-action="pix-passkey" ${state.busy ? "disabled" : ""}>${T("Ativar passkey", "Enable passkey")}</button>` : ""}
      </div>
      ${!settings.passkeyAvailable && location.hostname === "127.0.0.1" ? `<p>${T("Abra a Damlu em localhost para ativar uma passkey neste computador.", "Open Damlu on localhost to enable a passkey on this computer.")}</p>` : ""}
      ${settings.guardians ? `<p>${T("Use dois códigos de guardiões para recuperar o acesso neste navegador.", "Use two guardian codes to recover access in this browser.")}</p>
        <label>${T("Primeiro código", "First code")} <input id="pix-guardian-first" autocomplete="off"></label>
        <label>${T("Segundo código", "Second code")} <input id="pix-guardian-second" autocomplete="off"></label>
        <button class="btn outline" data-action="pix-recover" ${state.busy ? "disabled" : ""}>${T("Recuperar carteira", "Recover wallet")}</button>`
        : `<button class="btn outline" data-action="pix-guardians" ${state.busy ? "disabled" : ""}>${T("Gerar códigos para 3 guardiões", "Generate codes for 3 guardians")}</button>`}
      ${guardianCodes.length ? `<p>${T("Entregue um código diferente a cada guardião.", "Give each guardian a different code.")}</p>
        <ol>${guardianCodes.map(code => `<li><code>${esc(code)}</code></li>`).join("")}</ol>
        <button class="btn outline" data-action="pix-hide-guardians">${T("Ocultar códigos", "Hide codes")}</button>` : ""}
    </details>`;
  }

  function updateTimer() {
    const output = $("#pix-live-time");
    if (!output) return;
    const order = state.order;
    const elapsed = order?.receipt?.elapsedMilliseconds ??
      (order ? (order.status === "REJECTED" ? Date.parse(order.timeline.at(-1).at) : Math.min(Date.now(), order.status === "PENDING" ? Date.parse(order.expiresAt) : Infinity)) -
        Date.parse(order.journeyStartedAt || order.createdAt) : 0);
    output.textContent = pixTimer(Number.isFinite(elapsed) ? elapsed : 0).text;
  }

  function render() {
    const { order, loading, busy, notice, error } = state;
    const receipt = order && verifyBridgeReceipt(order) ? order.receipt : null;
    return `${heading(T("INVESTIR", "INVEST"), T("Depositar com Pix", "Deposit via Pix"),
      T("Emita cotas de teste ou deposite reais fictícios na Conta Global.", "Issue test shares or deposit fictional reais in your Global Account."), "cofrinho")}
    <div class="invest-stack pix-invest-page">
      ${!loading && (order ? !deposit(order) : state.issueShares) ? `<p>${T("Tempo da jornada", "Journey time")} · <output id="pix-live-time">00:00</output></p>` : ""}
      <div class="action-blocked${error ? " result warn" : ""}" id="pix-error" role="alert">${esc(error)}</div>
      <div id="pix-status" role="status">${loading ? T("Consultando sua conta…", "Checking your account…") : busy ? T("Processando…", "Processing…") : esc(notice)}</div>
      <div class="invest-stack" aria-busy="${busy || loading}">
      ${loading ? `<section class="surface" aria-hidden="true"><span class="invest-loading"></span></section>` :
        `<div class="invest-layout">
          <section class="surface invest-stack">${!state.session ? expiredSession() : !state.historyReady ? reconnect() : order ? renderCharge(order) : depositForm()}</section>
          <aside class="surface invest-stack">${renderTracker(order)}${history()}</aside>
        </div>`}
      ${!loading && state.session && state.historyReady ? renderWalletSettings() : ""}
      ${busy && !loading ? `<p class="muted" role="status">${T("Processando…", "Processing…")}</p>` : ""}
      ${order ? renderReceipt(order, receipt) : ""}
      ${receipt && !deposit(order) ? renderRedemption(order) : ""}
      ${investor.get().prefs.sandbox && state.session && state.historyReady ? renderSandbox(order) : ""}
      ${state.modal && order ? renderDialog(order) : ""}
      </div>
    </div>`;
  }

  function expiredSession() {
    return `<h2>${T("Sessão encerrada", "Session expired")}</h2>
      <a class="btn" href="#login">${T("Entrar novamente", "Sign in again")}</a>`;
  }

  function reconnect() {
    return `<h2>${T("Pix temporariamente indisponível", "Pix temporarily unavailable")}</h2>
      <button class="btn outline action-recovery" data-action="pix-reload">${T("Tentar novamente", "Retry")}</button>`;
  }

  function depositForm() {
    const issue = state.issueShares;
    return `<h2>${issue ? T("Pix → Cota em 60s", "Pix → Share in 60s") : T("Novo depósito", "New deposit")}</h2>
      <div class="button-row" aria-label="${T("Modalidade do Pix", "Pix mode")}">
        <button class="btn outline" data-action="pix-mode-issuance" aria-pressed="${issue}">${T("Pix → Cota", "Pix → Share")}</button>
        <button class="btn outline" data-action="pix-mode-deposit" aria-pressed="${!issue}">${T("Depósito em BRL", "BRL deposit")}</button>
      </div>
      <label class="field" for="pix-amount"><span>${T("Valor em reais", "Amount in reais")}</span>
        <input id="pix-amount" type="text" inputmode="decimal" autocomplete="off" value="${investor.get().prefs.private ? "" : esc(state.amount)}"></label>
      <p class="muted">${fmtMoney(100, "BRL")}–${fmtMoney(100000, "BRL")} · ${issue
        ? T("A cobrança fixa câmbio e taxas para a emissão simulada.", "The charge locks the rate and fees for fictional share issuance.")
        : T("O valor integral é creditado em BRL. Você poderá converter depois.", "We credit the full amount in BRL. You can exchange it afterward.")}</p>
      <button class="btn" data-action="pix-create-order" ${state.busy ? "disabled" : ""}>${T("Gerar Pix de demonstração", "Generate demo Pix")}</button>`;
  }

  function history() {
    if (!state.history.length) return "";
    return `<details class="invest-explain pix-history" open><summary>${T("Histórico Pix", "Pix history")}</summary>
      <ul class="line-list">${state.history.map(order => `<li><span>${deposit(order) ? T("Depósito", "Deposit") : T("Emissão de cotas", "Share issuance")}<br>
      <small class="muted">${fmtMoney(order.amountCents / 100, "BRL")} · ${new Date(order.createdAt).toLocaleDateString(T("pt-BR", "en-US"))}</small></span>
      <button class="btn outline" data-pix-order="${esc(order.id)}" aria-label="${T("Abrir cobrança", "Open charge")} ${esc(order.txid)}" ${state.busy || order.id === state.order?.id ? "disabled" : ""}>${T("Abrir", "Open")}</button></li>`).join("")}</ul>
    </details>`;
  }

  function statusName(order) {
    return {
      PENDING: T("Aguardando pagamento", "Awaiting payment"),
      REQUIRES_REVIEW: T("Precisamos concluir o processamento", "Processing requires a retry"),
      REJECTED: T("Cobrança rejeitada", "Charge rejected"),
      RECEIPT_READY: deposit(order) ? T("Depósito creditado", "Deposit credited") : T("Cotas recebidas", "Shares received")
    }[order.status] ?? T("Processando pagamento", "Processing payment");
  }

  function renderTracker(order) {
    const credit = order ? deposit(order) : !state.issueShares;
    const labels = [
      T("Pix iniciado", "Pix started"), T("Pagamento confirmado", "Payment confirmed"),
      credit ? T("Crédito processado", "Credit processed") : T("Câmbio liquidado", "Exchange settled"),
      credit ? T("Creditado na Conta Global", "Credited to Global Account") : T("Cotas na carteira", "Shares in portfolio")
    ];
    const current = pixProgress(order?.status);
    const stepStates = ["PENDING", "PAYMENT_CONFIRMED", credit ? "FUNDS_CREDITED" : "CONFIRMED", "RECEIPT_READY"];
    const timeFor = index => {
      const entry = order?.timeline?.find(item => item.state === stepStates[index]);
      return entry ? ` · ${new Date(entry.at).toLocaleTimeString(T("pt-BR", "en-US"))}` : "";
    };
    return `<div><h2>${T("Acompanhe seu Pix", "Track your Pix")}</h2>
      <ol class="invest-tracker" aria-label="${T("Etapas da operação", "Operation steps")}">${labels.map((label, index) => `<li data-state="${index <= current ? "done" : "pending"}" ${index === current ? 'aria-current="step"' : ""}>
      <span class="invest-step" aria-hidden="true">${index <= current ? "✓" : "·"}</span><div><b>${label}</b>
      <small>${index <= current ? T("Concluído", "Complete") + timeFor(index) : T("Aguardando", "Pending")}</small></div></li>`).join("")}</ol>
      ${order?.status === "REQUIRES_REVIEW" ? `<p class="callout">${T("Recebemos o pagamento. Retome o processamento desta cobrança para concluir.", "We received the payment. Retry this charge to complete processing.")}</p>` : ""}
    </div>`;
  }

  function isExpired(order) { return order.status === "PENDING" && Date.parse(order.expiresAt) <= Date.now(); }

  function renderCharge(order) {
    const hideAmounts = investor.get().prefs.private;
    const expired = isExpired(order);
    const pending = order.status === "PENDING" && !expired;
    return `<div><span class="invest-asset-type">${T("Pix de demonstração", "Demo Pix")}</span>
      <h2 aria-live="polite">${expired ? T("Cobrança vencida", "Charge expired") : statusName(order)}</h2>
      <p class="invest-preview transaction-total">${fmtMoney(order.amountCents / 100, "BRL")}</p></div>
      ${pending ? `<div class="pix-scan">
        <div><img src="./assets/pix-demo.png" width="165" height="165" alt="${T("QR Code ilustrativo da Damlu", "Illustrative Damlu QR code")}">
        <strong>DEMO</strong></div>
        <p>${T("QR ilustrativo. Copie a referência fictícia para identificar a cobrança. Use o botão abaixo para concluir a simulação.", "Illustrative QR code. Copy the fictional reference to identify this charge. Use the button below to complete the simulation.")}</p></div>
        <div class="field"><label for="pix-reference">Pix Copia e Cola · DEMO</label>
        <input id="pix-reference" readonly value="${esc(order.txid)}"></div>
        <div class="button-row"><button class="btn outline" data-action="pix-copy">${T("Copiar referência", "Copy reference")}</button>
        <button class="btn" data-pix-scenario="confirmed" ${state.busy || hideAmounts ? "disabled" : ""}>${T("Simular pagamento", "Simulate payment")}</button></div>
        ${hideAmounts ? `<p class="muted">${T("Mostre os valores no cabeçalho para revisar o pagamento.", "Show amounts in the header to review the payment.")}</p>` : ""}
        <small class="muted">${T("Válido até", "Valid until")} ${new Date(order.expiresAt).toLocaleTimeString(T("pt-BR", "en-US"), { hour: "2-digit", minute: "2-digit" })}</small>` : ""}
      ${order.status === "REQUIRES_REVIEW" ? `<button class="btn action-recovery" data-action="pix-reconcile" ${state.busy ? "disabled" : ""}>${T("Retomar processamento", "Retry processing")}</button>` : ""}
      ${order.status === "RECEIPT_READY" || order.status === "REJECTED" || expired ? `<button class="btn outline" data-action="pix-new-order" ${state.busy ? "disabled" : ""}>${T("Novo Pix", "New Pix")}</button>` : ""}`;
  }

  function renderReceipt(order, receipt) {
    const credit = deposit(order);
    const dateTime = new Intl.DateTimeFormat(T("pt-BR", "en-US"), { dateStyle: "short", timeStyle: "medium" });
    const events = {
      PENDING: [T("Cobrança gerada", "Charge created"), "Damlu"],
      PAYMENT_CONFIRMED: [T("Pix recebido", "Pix received"), T("Evento Pix simulado", "Simulated Pix event")],
      REJECTED: [T("Pix recusado", "Pix rejected"), T("Evento Pix simulado", "Simulated Pix event")],
      MINT_PENDING: [T("Emissão pendente", "Issuance pending"), "Damlu"],
      SUBMITTED: [T("Emissão enviada", "Issuance submitted"), "Damlu"],
      FUNDS_POSTING: [T("Crédito em processamento", "Credit processing"), "Damlu"],
      FUNDS_CREDITED: [T("Depósito creditado", "Deposit credited"), T("Conta Global", "Global Account")],
      CONFIRMED: [T("Cota confirmada", "Share confirmed"), receipt?.network === "SEPOLIA" ? "Sepolia" : T("Ponte Damlu", "Damlu bridge")],
      REQUIRES_REVIEW: [credit ? T("Crédito pendente", "Credit pending") : T("Emissão pendente", "Issuance pending"), T("Processamento Damlu", "Damlu processing")],
      RECEIPT_READY: [T("Comprovante emitido", "Receipt issued"), "Damlu"]
    };
    const next = receipt ? (credit ? T("Converter câmbio", "Exchange currencies") : T("Ir à carteira", "Go to portfolio")) :
      order.status === "REQUIRES_REVIEW" ? T("Retomar processamento", "Retry processing") :
        order.status === "REJECTED" || isExpired(order) ? T("Gerar um novo Pix de demonstração", "Generate a new demo Pix") :
          order.status === "PENDING" ? T("Simular o pagamento da cobrança", "Simulate payment for this charge") :
            T("Consultar novamente para acompanhar a confirmação", "Check again for confirmation");
    return `<section class="surface invest-stack" id="pix-receipt">
      <h2>${T("Comprovante Pix", "Pix receipt")}</h2>
      <p>${T("Número da ordem", "Order number")} · <strong id="pix-receipt-order">${esc(order.txid)}</strong> ·
        ${fmtMoney(order.amountCents / 100, "BRL")}</p>
      <ol class="invest-tracker" id="pix-receipt-events">${order.timeline.map(({ at, state: status }) => {
        const [label, origin] = Object.hasOwn(events, status) ? events[status] : [status, "Damlu"];
        return `<li><div><b>${esc(label)}</b><small><time datetime="${esc(at)}">${dateTime.format(new Date(at))}</time> · ${origin}</small></div></li>`;
      }).join("")}</ol>
      <p><b>${T("Próxima ação", "Next action")}</b> · ${next}</p>
      <button type="button" class="btn outline" data-action="pix-refresh-order" ${state.busy ? "disabled" : ""}>${T("Consultar esta ordem", "Check this order")}</button>
      ${receipt ? renderSettlement(order, receipt) : ""}
    </section>`;
  }

  function renderSettlement(order, receipt) {
    const amount = receipt.amountCents / 100;
    const confirmation = new Date(receipt.confirmedAt).toLocaleString(T("pt-BR", "en-US"), { dateStyle: "medium", timeStyle: "short" });
    return `<dl class="invest-facts">
        <div><dt>${deposit(order) ? T("Valor creditado", "Amount credited") : T("Valor pago", "Amount paid")}</dt><dd class="transaction-total">${fmtMoney(amount, "BRL")}</dd></div>
        <div><dt>${T("Destino", "Destination")}</dt><dd>${deposit(order) ? T("Conta Global em BRL", "BRL Global Account")
          : `${showShares(receipt.shares)} ${T("cotas Damlu Treasury USD", "Damlu Treasury USD shares")}`}</dd></div>
        <div><dt>${T("Data", "Date")}</dt><dd>${confirmation}</dd></div>
        <div><dt>${T("Identificador do comprovante", "Receipt reference")}</dt><dd>${esc(receipt.id)}</dd></div>
        <div><dt>${T("Registro da ponte", "Bridge record")}</dt><dd>${receipt.network === "SEPOLIA"
          ? `<a href="${esc(receipt.explorerUrl)}" target="_blank" rel="noopener noreferrer">Sepolia · Etherscan ↗</a>`
          : T("Confirmação no cenário local", "Confirmation in the local scenario")}</dd></div>
      </dl>
      ${deposit(order) ? `<button class="btn" data-page="simulation">${T("Converter câmbio", "Exchange currencies")} →</button>` : `<button class="btn outline" data-page="token">${T("Ir à carteira", "Go to portfolio")} →</button>`}`;
  }

  function showShares(shares) { return investor.get().prefs.private ? "••••" : shares; }

  function orderRedemptions(order) { return state.redemptions.filter(item => item.orderId === order.id && item.status === "SETTLED"); }

  function redeemable(order) {
    return Math.max(0, order.receipt.shares - orderRedemptions(order).reduce((total, item) => total + item.shares, 0));
  }

  function renderRedemption(order) {
    const days = pixRedemptionDays(order.receipt.confirmedAt);
    const remaining = redeemable(order);
    const retry = state.redemptionRetry?.orderId === order.id || pendingRedemptions.has(order.id);
    return `<section class="surface invest-stack"><h2>${T("Resgatar cotas emitidas via Pix", "Redeem shares issued via Pix")}</h2>
      <p>${T("Cotas deste comprovante ainda na carteira", "Shares from this receipt still in your portfolio")} · <b>${showShares(remaining)}</b></p>
      ${days > 0 ? `<p class="callout" role="status">${T("Carência de 30 dias. Disponível para resgate em", "30-day lockup. Available to redeem in")} ${days} ${days === 1 ? T("dia.", "day.") : T("dias.", "days.")}</p>` : ""}
      ${retry ? `<button class="btn outline" data-action="pix-retry-redemption" ${state.busy ? "disabled" : ""}>${T("Verificar resgate pendente", "Check pending redemption")}</button>` : ""}
      ${!days && remaining && !retry ? `<div class="field"><label for="pix-redeem-shares">${T("Cotas a resgatar", "Shares to redeem")}</label>
      <input id="pix-redeem-shares" type="number" min="1" max="${investor.get().prefs.private ? "" : remaining}" step="1" value="${investor.get().prefs.private ? "" : esc(state.redeemShares)}"></div>
      <button class="btn outline" data-action="pix-prepare-redemption" ${state.busy || investor.get().prefs.private ? "disabled" : ""}>${T("Revisar resgate", "Review redemption")}</button>` : ""}
      ${orderRedemptions(order).length ? `<p class="result" role="status">${T("Resgate liquidado. Confira o crédito na Conta Global.", "Redemption settled. View the credit in your Global Account.")}</p>` : ""}
    ${orderRedemptions(order).filter(item => txHash.test(item.txHash)).map(item => `<p><a href="https://sepolia.etherscan.io/tx/${item.txHash}" target="_blank" rel="noopener noreferrer">${T("Resgate em Sepolia", "Sepolia redemption")} ↗</a></p>`).join("")}
    </section>`;
  }

  function renderSandbox(order) {
    const pending = order?.status === "PENDING";
    return `<details class="surface invest-sandbox" ${state.sandbox ? "open" : ""}>
      <summary>${T("Laboratório · Simular cenários Pix", "Lab · Simulate Pix scenarios")}</summary>
      ${order ? `<p class="source">${esc(order.txid)} · ${esc(order.status)}</p>
        ${pending ? `<div class="button-row">${[
          ["network_unavailable", T("Rede indisponível", "Network unavailable")],
          ["wrong_amount", T("Valor divergente", "Wrong amount")], ["invalid_signature", T("Assinatura inválida", "Invalid signature")],
          ["expired", T("Pagamento atrasado", "Late payment")], ["rejected", T("Pagamento rejeitado", "Rejected payment")]
        ].map(([key, label]) => `<button class="btn outline" data-pix-scenario="${key}" ${state.busy ? "disabled" : ""}>${label}</button>`).join("")}</div>` : ""}
        ${order.receipt ? `<div class="button-row"><button class="btn outline" data-pix-scenario="duplicate" ${state.busy ? "disabled" : ""}>${T("Repetir confirmação", "Repeat confirmation")}</button>
        <a class="btn outline" href="/api/orders/${esc(order.id)}" target="_blank" rel="noopener">${T("Registro técnico", "Technical record")}</a></div>` : ""}
        <p class="muted">${T("Tempo da jornada", "Journey time")} · ${pixTimer(order.receipt?.elapsedMilliseconds ?? 0).text}</p>`
        : `<label class="invest-checkbox"><input id="pix-issue-shares" type="checkbox" ${state.issueShares ? "checked" : ""}>
          ${T("Emitir cotas diretamente em vez de creditar reais", "Issue shares directly instead of crediting reais")}</label>`}
    </details>`;
  }

  function renderDialog(order) {
    const redemption = state.modal === "redemption";
    const credit = deposit(order);
    const amount = order.amountCents / 100;
    const conversion = credit || redemption ? null : order.simulation ?? simulate(amount, 500);
    const redeemTotal = (order.simulation?.sharePriceUSD ?? 10) * (state.redemptionIntent?.shares ?? 0);
    const currency = redemption ? "USD" : "BRL";
    const total = redemption ? redeemTotal : amount;
    return `<dialog class="bridge-dialog invest-dialog" id="pix-authorization" aria-labelledby="pix-authorization-title">
      <h2 id="pix-authorization-title">${redemption ? T("Revise seu resgate", "Review your redemption") : T("Revise seu Pix", "Review your Pix")}</h2>
      <dl class="invest-facts">
        <div><dt>${redemption ? T("Quanto recebo?", "How much do I receive?") : T("Quanto pago?", "How much do I pay?")}</dt>
        <dd><b class="transaction-total">${fmtMoney(total, currency)}</b></dd></div>
        <div><dt>${T("O que é movimentado?", "What is being moved?")}</dt><dd>${credit ? T("Reais para a Conta Global", "Reais into your Global Account")
          : `${showShares(redemption ? state.redemptionIntent.shares : order.shares)} ${T("cotas Damlu Treasury USD", "Damlu Treasury USD shares")}`}</dd></div>
        <div><dt>${T("Quando liquida?", "When does it settle?")}</dt><dd>${T("Após confirmar a operação na demonstração.", "After you confirm the operation in the demo.")}</dd></div>
        <div><dt>${T("Quais são as taxas e restrições?", "What are the fees and restrictions?")}</dt><dd>${conversion ?
          `IOF ${fmtMoney(conversion.iofBRL, "BRL")} · Spread 2% · ${T("Tarifa", "Fee")} ${fmtMoney(conversion.feeUSD, "USD")}. ${T("Carência de 30 dias.", "30-day lockup.")}`
          : T("Sem tarifa nesta operação simulada e sem movimentação de dinheiro real.", "This demo operation charges no fee and moves no real money.")}</dd></div>
      </dl>
      <div class="button-row"><button class="btn outline" data-action="pix-cancel" autofocus>${T("Voltar", "Back")}</button>
      <button class="btn" data-action="pix-authorize" ${investor.get().prefs.private ? "disabled" : ""}>${redemption ? T("Resgatar", "Redeem") : T("Confirmar Pix", "Confirm Pix")} ${fmtMoney(total, currency)}</button></div>
    </dialog>`;
  }

  async function api(path, { method = "GET", data, headers = {} } = {}) {
    const response = await fetch(path, { method, credentials: "same-origin", signal: AbortSignal.timeout(method === "POST" ? 95_000 : 10_000),
      headers: { ...(data ? { "Content-Type": "application/json" } : {}), ...headers }, body: data ? JSON.stringify(data) : undefined });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(result.message), { status: response.status, remainingDays: result.remainingDays });
    return result;
  }

  function renderIfOpen() { if (app.page === "pix") shell(); }

  const orderSelectionKey = () => `damlu-pix-order:${walletId}`;

  function selectOrder(order) {
    state.order = order;
    if (!walletId) return;
    try {
      if (order) sessionStorage.setItem(orderSelectionKey(), order.id);
      else sessionStorage.removeItem(orderSelectionKey());
    } catch {}
  }

  function rememberedOrder() {
    try { return sessionStorage.getItem(orderSelectionKey()); }
    catch { return null; }
  }

  function keepOrder(order, active = true) {
    if (!order) return;
    state.history = [order, ...state.history.filter(item => item.id !== order.id)]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    if (!order.receipt || verifyBridgeReceipt(order)) investor.syncPix(order);
    if (active) selectOrder(order);
  }

  function keepRedemption(redemption) {
    const order = state.history.find(item => item.id === redemption.orderId);
    if (!order) return;
    investor.syncRedemption(redemption, order);
    state.redemptions = [redemption, ...state.redemptions.filter(item => item.id !== redemption.id)];
  }

  async function loadHistory() {
    const [{ orders }, { redemptions }, { profile }] = await Promise.all([api("/api/orders"), api("/api/redemptions"), api("/api/session")]);
    walletId = profile.walletId;
    state.history = [];
    state.redemptions = [];
    [...orders].reverse().forEach(order => keepOrder(order, false));
    pendingRedemptions.clear();
    redemptions.forEach(item => {
      if (item.status === "REDEMPTION_PENDING") pendingRedemptions.set(item.orderId, item);
      else keepRedemption(item);
    });
    const remembered = rememberedOrder();
    selectOrder(state.history.find(order => order.id === remembered) ?? state.history[0] ?? null);
    state.historyReady = true;
  }

  async function init() {
    state.loading = true;
    state.error = "";
    renderIfOpen();
    try {
      await loadHistory();
    } catch (error) {
      if (error.status === 401) {
        state.session = false;
      } else {
        state.error = T("O serviço Pix local está indisponível. Verifique a conexão e tente novamente.", "The local Pix service is unavailable. Check the connection and try again.");
      }
    } finally {
      state.loading = false;
      renderIfOpen();
    }
  }

  function connectionFailed(error) {
    return error instanceof TypeError || error.name === "TimeoutError" || error.status >= 500;
  }

  async function run(action, { diagnostic = false } = {}) {
    if (state.busy) return;
    state.busy = true;
    state.error = "";
    state.notice = "";
    renderIfOpen();
    try {
      await action();
    } catch (error) {
      if (error.message === "DAILY_LIMIT") {
        state.error = T("Esta autorização ultrapassa o limite diário da carteira.", "This authorization exceeds the daily wallet limit.");
      } else if (error.message === "GUARDIAN_QUORUM") {
        state.error = T("Informe dois códigos válidos de guardiões diferentes.", "Enter valid codes from two different guardians.");
      } else if (error.message === "INVALID_LIMIT") {
        state.error = T("Informe um limite entre R$ 100 e R$ 100.000.", "Enter a limit between BRL 100 and BRL 100,000.");
      } else if (Number.isFinite(error.remainingDays)) {
        state.error = `${T("O resgate estará disponível em", "Redemption will be available in")} ${error.remainingDays} ${T("dia(s).", "day(s).")}`;
      } else if (error.status === 401 && !diagnostic) {
        state.session = false;
        state.order = null;
        state.history = [];
        state.error = T("Entre novamente para continuar com o Pix.", "Sign in again to continue using Pix.");
      } else if (connectionFailed(error) || error.status === 404) {
        state.error = T("Não conseguimos falar com o serviço Pix. Confira a conexão e repita a ação.", "We could not reach the Pix service. Check the connection and retry.");
      } else if (diagnostic && error.message) {
        state.error = error.message;
      } else {
        state.error = T("A operação não foi confirmada. Revise os dados e tente novamente. Para usar a credencial local, abra a Damlu em HTTPS ou localhost.", "The operation was not confirmed. Review the details and retry. Open Damlu via HTTPS or localhost to use the local credential.");
      }
    } finally {
      state.busy = false;
      renderIfOpen();
      if (state.error && app.page === "pix") linaFeedback?.("error", state.error);
    }
  }

  function celebrateReceipt(order, previous) {
    if (app.page !== "pix" || previous.receipt || order.status !== "RECEIPT_READY" || !verifyBridgeReceipt(order)) return;
    if (deposit(order)) {
      linaFeedback?.("success", "Depósito simulado confirmado. O comprovante mostra o crédito em reais.",
        "Simulated deposit confirmed. The receipt shows the credit in reais.");
    } else {
      linaFeedback?.("success", "Pix simulado confirmado. Você pode conferir as cotas no comprovante.",
        "Simulated Pix confirmed. You can review the shares on the receipt.");
    }
  }

  function confirmPayment(scenario, sign = false) {
    const order = state.order;
    run(async () => {
      const consent = sign ? await authorizeDemoWallet(order.walletId, pixIssuancePayload(order),
        { operationId: order.id, amountCents: order.amountCents }) : undefined;
      const { order: updated } = await api(`/api/orders/${order.id}/demo-confirm`, { method: "POST", data: { scenario, consent } });
      keepOrder(updated);
      celebrateReceipt(updated, order);
      if (app.page === "pix" && ["REJECTED", "REQUIRES_REVIEW"].includes(updated.status)) {
        linaFeedback?.("error", "Vamos conferir o status da cobrança e o que falta para concluir o Pix simulado.",
          "Let's review the charge status and what's needed to complete the simulated Pix.");
      }
      if (scenario === "duplicate") state.notice = T("O comprovante continua o mesmo.", "The receipt stayed the same.");
    }, { diagnostic: scenario !== "confirmed" });
  }

  async function completeRedemption(attempt) {
    try {
      const { redemption } = await api("/api/redemptions/confirm", { method: "POST",
        data: { intentId: attempt.intentId, signature: attempt.signature } });
      keepRedemption(redemption);
      pendingRedemptions.delete(attempt.orderId);
      state.redemptionRetry = null;
      state.redemptionIntent = null;
    } catch (error) {
      state.redemptionRetry = connectionFailed(error) ? attempt : null;
      throw error;
    }
  }

  function cancelAuthorization() {
    const trigger = state.modal === "redemption" ? '[data-action="pix-prepare-redemption"]' : `[data-pix-scenario="${state.modal}"]`;
    state.modal = null;
    state.redemptionIntent = null;
    shell();
    $(trigger)?.focus();
  }

  function onClick(el) {
    const { action, pixScenario, pixOrder } = el.dataset;
    if (state.busy || state.loading) return;
    if (pixOrder) {
      selectOrder(state.history.find(order => order.id === pixOrder) ?? state.order);
      state.notice = "";
      state.error = "";
      shell();
      return;
    }
    if (pixScenario && state.order) {
      if (pixScenario !== "confirmed" && !investor.get().prefs.sandbox) return;
      state.sandbox = pixScenario !== "confirmed";
      if (["confirmed", "network_unavailable"].includes(pixScenario) && !state.order.receipt) {
        if (isExpired(state.order)) { shell(); return; }
        state.modal = pixScenario;
        shell();
      } else confirmPayment(pixScenario);
      return;
    }
    switch (action) {
      case "pix-hide-guardians":
        guardianCodes = [];
        shell();
        break;
      case "pix-limit": {
        const limit = Math.round(moneyValue($("#pix-daily-limit")?.value) * 100);
        run(() => setWalletDailyLimit(walletId, limit));
        break;
      }
      case "pix-passkey":
        run(() => enrollDemoPasskey(walletId));
        break;
      case "pix-guardians":
        run(async () => { guardianCodes = await createGuardianCodes(walletId); });
        break;
      case "pix-recover": {
        const approvals = [$("#pix-guardian-first").value, $("#pix-guardian-second").value];
        run(async () => {
          await recoverDemoWallet(walletId, approvals);
          guardianCodes = [];
          state.notice = T("Carteira recuperada. Você já pode cadastrar outra passkey.", "Wallet recovered. You can now enroll another passkey.");
        });
        break;
      }
      case "pix-mode-deposit":
      case "pix-mode-issuance":
        state.issueShares = action === "pix-mode-issuance";
        shell();
        break;
      case "pix-cancel":
        cancelAuthorization();
        break;
      case "pix-authorize": {
        if (investor.get().prefs.private) return;
        const scenario = state.modal;
        state.modal = null;
        if (!scenario) return;
        if (scenario !== "redemption") { confirmPayment(scenario, true); return; }
        run(async () => {
          const intent = state.redemptionIntent;
          const signature = await authorizeDemoWallet(intent.walletId, intent.payload);
          await completeRedemption({ orderId: intent.orderId, intentId: intent.id, signature });
        });
        break;
      }
      case "pix-refresh-order": {
        if (!state.order) return;
        const id = state.order.id;
        run(async () => {
          const { order } = await api(`/api/orders/${encodeURIComponent(id)}`);
          keepOrder(order);
          state.notice = T("Ordem atualizada.", "Order updated.");
        });
        break;
      }
      case "pix-new-order":
        selectOrder(null);
        state.error = "";
        state.notice = "";
        state.issueShares = true;
        state.redeemShares = "1";
        shell();
        $("#pix-amount")?.focus();
        break;
      case "pix-reload":
        init();
        break;
      case "pix-create-order": {
        const amountBRL = moneyValue(state.amount);
        if (!validAmount(amountBRL)) {
          state.error = T("Informe um valor dentro do intervalo do depósito.", "Enter an amount within the deposit range.");
          shell();
          linaFeedback?.("error", state.error);
          return;
        }
        const kind = state.issueShares ? "issuance" : "deposit";
        const key = `${amountBRL}:${kind}`;
        if (state.createToken?.key !== key) state.createToken = { key, uuid: crypto.randomUUID() };
        run(async () => {
          const { order } = await api("/api/orders", { method: "POST", data: { amountBRL, kind },
            headers: { "Idempotency-Key": state.createToken.uuid } });
          state.createToken = null;
          keepOrder(order);
        });
        break;
      }
      case "pix-copy": {
        const fallback = () => {
          const reference = $("#pix-reference");
          if (!reference) return;
          reference.focus();
          reference.select();
          toast(T("Referência selecionada para copiar.", "Reference selected for copying."));
        };
        if (navigator.clipboard) {
          navigator.clipboard.writeText(state.order.txid).then(() => toast(T("Referência copiada.", "Reference copied.")), fallback);
        } else fallback();
        break;
      }
      case "pix-reconcile":
        run(async () => {
          const previous = state.order;
          const { order } = await api(`/api/orders/${previous.id}/reconcile`, { method: "POST" });
          keepOrder(order);
          celebrateReceipt(order, previous);
        });
        break;
      case "pix-retry-redemption": {
        const pending = pendingRedemptions.get(state.order?.id);
        if (state.redemptionRetry?.orderId === state.order?.id) run(() => completeRedemption(state.redemptionRetry));
        else if (pending) run(async () => {
          const signature = await authorizeDemoWallet(walletId, pending.payload);
          await completeRedemption({ orderId: pending.orderId, intentId: pending.id, signature });
        });
        break;
      }
      case "pix-prepare-redemption": {
        const shares = Number(state.redeemShares);
        const order = state.order;
        if (!order?.receipt || deposit(order) || !Number.isInteger(shares) || shares < 1 || shares > redeemable(order)) {
          state.error = T("Informe uma quantidade de cotas disponível neste comprovante.", "Enter a number of shares available in this receipt.");
          shell();
          linaFeedback?.("error", state.error);
          return;
        }
        run(async () => {
          const { intent } = await api("/api/redemptions/prepare", { method: "POST", data: { orderId: order.id, shares } });
          state.redemptionIntent = intent;
          state.modal = "redemption";
        });
        break;
      }
    }
  }

  function onInput(event) {
    const key = { "pix-amount": "amount", "pix-redeem-shares": "redeemShares" }[event.target.id];
    if (key) state[key] = event.target.value;
  }

  function onChange(event) {
    if (event.target.id !== "pix-issue-shares") return;
    state.issueShares = event.target.checked;
    state.sandbox = true;
    shell();
  }

  function afterRender() {
    const settings = $("#pix-wallet-settings");
    if (settings) settings.ontoggle = () => { state.walletOpen = settings.open; };
    updateTimer();
    timer ??= setInterval(updateTimer, 250);
    const drawer = $(".invest-sandbox");
    if (drawer) drawer.ontoggle = () => { state.sandbox = drawer.open; };
    const dialog = $("#pix-authorization");
    if (dialog && !dialog.open) {
      dialog.addEventListener("cancel", event => {
        event.preventDefault();
        cancelAuthorization();
      });
      dialog.showModal();
    }
  }

  const onLeave = () => { state.modal = null; state.intent = null; guardianCodes = []; clearInterval(timer); timer = undefined; };
  return { render, onLeave, onClick, init, afterRender, onInput, onChange };
}
