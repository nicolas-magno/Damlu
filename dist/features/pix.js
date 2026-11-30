import { localDemoWallet } from "../demo-wallet.js";
import { pixTimer, pixRedemptionDays, pixIssuancePayload, pixProgress } from "../pix-journey.js";
import { simulate } from "../domain.js";

const deposit = order => order.kind === "deposit";
const validAmount = value => Number.isFinite(Number(value)) && Number(value) >= 100 && Number(value) <= 100_000;
const moneyValue = raw => Number(String(raw).trim().replace(",", "."));

export function createPixPage({ app, $, T, fmtMoney, heading, esc, shell, investor, toast }) {
  const state = {
    session: true, historyReady: false, amount: "1000", history: [], redemptions: [],
    order: null, error: "", notice: "", busy: false, loading: true, redemptionIntent: null, redeemShares: "1",
    sandbox: false, issueShares: false, createToken: null, modal: null, redemptionRetry: null
  };

  function render() {
    const { order, loading, busy, notice, error } = state;
    const receipt = order?.receipt;
    return `${heading(T("INVESTIR", "INVEST"), T("Depositar com Pix", "Deposit via Pix"),
      T("Adicione reais fictícios à sua Conta Global para converter e investir.", "Add fictional reais to your Global Account to exchange and invest."), "cofrinho")}
    <div class="invest-stack pix-invest-page" aria-busy="${busy || loading}">
      ${error ? `<div class="result warn" role="alert">${esc(error)}</div>` : ""}
      ${notice ? `<div class="result" role="status">${esc(notice)}</div>` : ""}
      ${loading ? `<section class="surface" role="status"><h2>${T("Consultando sua conta", "Checking your account")}</h2><span class="invest-loading"></span></section>` :
        `<div class="invest-layout">
          <section class="surface invest-stack">${!state.session ? expiredSession() : !state.historyReady ? reconnect() : order ? renderCharge(order) : depositForm()}</section>
          <aside class="surface invest-stack">${renderTracker(order)}${history()}</aside>
        </div>`}
      ${busy && !loading ? `<p class="muted" role="status">${T("Processando…", "Processing…")}</p>` : ""}
      ${receipt ? renderReceipt(order) : ""}
      ${receipt && !deposit(order) ? renderRedemption(order) : ""}
      ${investor.get().prefs.sandbox && state.session && state.historyReady ? renderSandbox(order) : ""}
      ${state.modal && order ? renderDialog(order) : ""}
    </div>`;
  }

  function expiredSession() {
    return `<h2>${T("Sessão encerrada", "Session expired")}</h2>
      <a class="btn" href="#login">${T("Entrar novamente", "Sign in again")}</a>`;
  }

  function reconnect() {
    return `<h2>${T("Pix temporariamente indisponível", "Pix temporarily unavailable")}</h2>
      <button class="btn outline" data-action="pix-reload">${T("Tentar novamente", "Retry")}</button>`;
  }

  function depositForm() {
    const issue = state.issueShares && investor.get().prefs.sandbox;
    return `<h2>${issue ? T("Emissão direta de cotas", "Direct share issuance") : T("Novo depósito", "New deposit")}</h2>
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
    const credit = !order || deposit(order);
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
      <p class="invest-preview">${fmtMoney(order.amountCents / 100, "BRL")}</p></div>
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
      ${order.status === "REQUIRES_REVIEW" ? `<button class="btn" data-action="pix-reconcile" ${state.busy ? "disabled" : ""}>${T("Retomar processamento", "Retry processing")}</button>` : ""}
      ${order.status === "RECEIPT_READY" || order.status === "REJECTED" || expired ? `<button class="btn outline" data-action="pix-new-order" ${state.busy ? "disabled" : ""}>${T("Novo depósito", "New deposit")}</button>` : ""}`;
  }

  function renderReceipt(order) {
    const { receipt } = order;
    const amount = receipt.amountCents / 100;
    const confirmation = new Date(receipt.confirmedAt).toLocaleString(T("pt-BR", "en-US"), { dateStyle: "medium", timeStyle: "short" });
    return `<section class="surface invest-stack"><h2>${T("Comprovante Pix", "Pix receipt")}</h2>
      <dl class="invest-facts">
        <div><dt>${deposit(order) ? T("Valor creditado", "Amount credited") : T("Valor pago", "Amount paid")}</dt><dd>${fmtMoney(amount, "BRL")}</dd></div>
        <div><dt>${T("Destino", "Destination")}</dt><dd>${deposit(order) ? T("Conta Global em BRL", "BRL Global Account")
          : `${showShares(receipt.shares)} ${T("cotas Damlu Treasury USD", "Damlu Treasury USD shares")}`}</dd></div>
        <div><dt>${T("Data", "Date")}</dt><dd>${confirmation}</dd></div>
        <div><dt>${T("Identificador do comprovante", "Receipt reference")}</dt><dd>${esc(receipt.id)}</dd></div>
      </dl>
      ${deposit(order) ? `<button class="btn" data-page="simulation">${T("Converter câmbio", "Exchange currencies")} →</button>` : `<button class="btn outline" data-page="token">${T("Ir à carteira", "Go to portfolio")} →</button>`}
    </section>`;
  }

  function showShares(shares) { return investor.get().prefs.private ? "••••" : shares; }

  function orderRedemptions(order) { return state.redemptions.filter(item => item.orderId === order.id && item.status === "SETTLED"); }

  function redeemable(order) {
    return Math.max(0, order.receipt.shares - orderRedemptions(order).reduce((total, item) => total + item.shares, 0));
  }

  function renderRedemption(order) {
    const days = pixRedemptionDays(order.receipt.confirmedAt);
    const remaining = redeemable(order);
    const retry = state.redemptionRetry?.orderId === order.id;
    return `<section class="surface invest-stack"><h2>${T("Resgatar cotas emitidas via Pix", "Redeem shares issued via Pix")}</h2>
      <p>${T("Cotas deste comprovante ainda na carteira", "Shares from this receipt still in your portfolio")} · <b>${showShares(remaining)}</b></p>
      ${days > 0 ? `<p class="callout" role="status">${T("Carência de 30 dias. Disponível para resgate em", "30-day lockup. Available to redeem in")} ${days} ${days === 1 ? T("dia.", "day.") : T("dias.", "days.")}</p>` : ""}
      ${retry ? `<button class="btn outline" data-action="pix-retry-redemption" ${state.busy ? "disabled" : ""}>${T("Verificar resgate pendente", "Check pending redemption")}</button>` : ""}
      ${!days && remaining && !retry ? `<div class="field"><label for="pix-redeem-shares">${T("Cotas a resgatar", "Shares to redeem")}</label>
      <input id="pix-redeem-shares" type="number" min="1" max="${investor.get().prefs.private ? "" : remaining}" step="1" value="${investor.get().prefs.private ? "" : esc(state.redeemShares)}"></div>
      <button class="btn outline" data-action="pix-prepare-redemption" ${state.busy || investor.get().prefs.private ? "disabled" : ""}>${T("Revisar resgate", "Review redemption")}</button>` : ""}
      ${orderRedemptions(order).length ? `<p class="result" role="status">${T("Resgate liquidado. Confira o crédito na Conta Global.", "Redemption settled. View the credit in your Global Account.")}</p>` : ""}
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
        <dd><b>${fmtMoney(total, currency)}</b></dd></div>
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
    const response = await fetch(path, { method, credentials: "same-origin", signal: AbortSignal.timeout(10_000),
      headers: { ...(data ? { "Content-Type": "application/json" } : {}), ...headers }, body: data ? JSON.stringify(data) : undefined });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(result.message), { status: response.status, remainingDays: result.remainingDays });
    return result;
  }

  function renderIfOpen() { if (app.page === "pix") shell(); }

  function keepOrder(order, active = true) {
    if (!order) return;
    state.history = [order, ...state.history.filter(item => item.id !== order.id)]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    investor.syncPix(order);
    if (active) state.order = order;
  }

  function keepRedemption(redemption) {
    const order = state.history.find(item => item.id === redemption.orderId);
    if (!order) return;
    investor.syncRedemption(redemption, order);
    state.redemptions = [redemption, ...state.redemptions.filter(item => item.id !== redemption.id)];
  }

  async function loadHistory() {
    const [{ orders }, { redemptions }] = await Promise.all([api("/api/orders"), api("/api/redemptions")]);
    [...orders].reverse().forEach(order => keepOrder(order, false));
    redemptions.forEach(keepRedemption);
    state.order = state.history[0] ?? null;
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
      if (Number.isFinite(error.remainingDays)) {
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
    }
  }

  function confirmPayment(scenario, sign = false) {
    const order = state.order;
    run(async () => {
      const consent = sign ? await (await localDemoWallet()).sign(pixIssuancePayload(order)) : undefined;
      const { order: updated } = await api(`/api/orders/${order.id}/demo-confirm`, { method: "POST", data: { scenario, consent } });
      keepOrder(updated);
      if (scenario === "duplicate") state.notice = T("O comprovante continua o mesmo.", "The receipt stayed the same.");
    }, { diagnostic: scenario !== "confirmed" });
  }

  async function completeRedemption(attempt) {
    try {
      const { redemption } = await api("/api/redemptions/confirm", { method: "POST",
        data: { intentId: attempt.intentId, signature: attempt.signature } });
      keepRedemption(redemption);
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
      state.order = state.history.find(order => order.id === pixOrder) ?? state.order;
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
          const signature = await (await localDemoWallet()).sign(intent.payload);
          await completeRedemption({ orderId: intent.orderId, intentId: intent.id, signature });
        });
        break;
      }
      case "pix-new-order":
        state.order = null;
        state.error = "";
        state.notice = "";
        state.issueShares = false;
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
          return;
        }
        const kind = state.issueShares && investor.get().prefs.sandbox ? "issuance" : "deposit";
        const key = `${amountBRL}:${kind}`;
        if (state.createToken?.key !== key) state.createToken = { key, uuid: crypto.randomUUID() };
        run(async () => {
          const { order } = await api("/api/orders", { method: "POST", data: { amountBRL, ...(kind === "deposit" ? { kind } : {}) },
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
          const { order } = await api(`/api/orders/${state.order.id}/reconcile`, { method: "POST" });
          keepOrder(order);
        });
        break;
      case "pix-retry-redemption":
        if (state.redemptionRetry?.orderId === state.order?.id) run(() => completeRedemption(state.redemptionRetry));
        break;
      case "pix-prepare-redemption": {
        const shares = Number(state.redeemShares);
        const order = state.order;
        if (!order?.receipt || deposit(order) || !Number.isInteger(shares) || shares < 1 || shares > redeemable(order)) {
          state.error = T("Informe uma quantidade de cotas disponível neste comprovante.", "Enter a number of shares available in this receipt.");
          shell();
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

  const onLeave = () => { state.modal = null; state.intent = null; };
  return { render, onLeave, onClick, init, afterRender, onInput, onChange };
}
