import { localDemoWallet } from "../demo-wallet.js";
import { linaPanel } from "../lina-presence.js";
import { pixTimer, pixRedemptionDays, pixIssuancePayload } from "../pix-journey.js";

const guides = {
  login: ["ola", "Entre com um e-mail inventado. Nenhum e-mail real é enviado.", "Enter an invented email address. No real email is sent."],
  charge: ["cofrinho", "Sua cobrança Pix fictícia foi criada. Em produção, você escanearia o QR code no seu app de banco.", "Your fictional Pix charge is ready. In production, you would scan the QR code in your banking app."],
  confirm: ["explicando", "O webhook confirma o pagamento de forma segura. A idempotência garante que o mesmo pagamento nunca emite cotas duas vezes.", "The webhook securely confirms payment. Idempotency ensures the same payment never issues shares twice."],
  authorization: ["alerta", "Confira a operação antes de confirmar a assinatura demonstrativa.", "Review the operation before confirming the demo signature."],
  reconcile: ["pensando", "O pagamento fictício foi confirmado. A emissão ficou pendente porque a rede simulada está indisponível. Reconcilie a cobrança para concluir.", "The fictional payment was confirmed. Issuance is pending because the simulated network is unavailable. Reconcile the charge to finish."],
  failure: ["pensando", "O serviço local não respondeu. Tente novamente — a operação não foi duplicada.", "The local service did not respond. Try again. The operation was not duplicated."],
  duplicate: ["explicando", "Esta cobrança já foi confirmada. Nenhuma cota adicional foi emitida.", "This charge has already been confirmed. No additional shares were issued."]
};

export function createPixPage({ app, $, T, fmt, heading, esc, shell }) {
  const state = {
    pixProfile: null,
    pixChallenge: null,
    pixEmail: "ana@example.test",
    pixAmount: 10200,
    pixOrder: null,
    pixNotice: "",
    pixError: "",
    pixBusy: false,
    pixIntent: null,
    pixRedemption: null,
    pixRedeemShares: 1,
    startedAt: null,
    elapsedMs: null,
    modal: null,
    guide: null,
    remainingDays: null
  };

  const elapsed = () => state.elapsedMs ?? (state.startedAt === null ? 0 : Date.now() - state.startedAt);
  const fictional = () => T("SIMULAÇÃO FICTÍCIA", "FICTIONAL SIMULATION");

  function browserElapsed(orderId, elapsedMs) {
    try {
      const key = "damlu-pix-elapsed:" + orderId;
      if (elapsedMs !== undefined) {
        sessionStorage.setItem(key, String(elapsedMs));
        return null;
      }
      const stored = sessionStorage.getItem(key);
      return stored === null ? null : Number(stored);
    } catch {
      return null;
    }
  }

  function syncOrder(order, restored = false) {
    state.pixOrder = order;
    if (!order) return;
    state.startedAt ??= Date.parse(order.journeyStartedAt ?? order.createdAt);
    const receipt = order.receipt;
    if (!receipt || state.elapsedMs !== null) return;
    if (restored) {
      const stored = browserElapsed(order.id);
      state.elapsedMs = Number.isFinite(stored) ? stored : receipt.elapsedMilliseconds ?? receipt.elapsedSeconds * 1000;
    } else {
      state.elapsedMs = Math.max(0, Date.now() - state.startedAt);
      browserElapsed(order.id, state.elapsedMs);
    }
  }

  function render() {
    const order = state.pixOrder;
    const receipt = order?.receipt;
    const statusLabels = { PENDING: T("Aguardando Pix fictício", "Awaiting fictional Pix"), PAYMENT_CONFIRMED: T("Pix confirmado", "Pix confirmed"), MINT_PENDING: T("Preparando cotas", "Preparing shares"), SUBMITTED: T("Emissão enviada", "Issuance submitted"), CONFIRMED: T("Cotas confirmadas", "Shares confirmed"), RECEIPT_READY: T("Cotas recebidas", "Shares received"), REQUIRES_REVIEW: T("Confirmação pendente de revisão", "Confirmation needs review"), REJECTED: T("Pagamento rejeitado", "Payment rejected") };
    const steps = ["PENDING", "PAYMENT_CONFIRMED", "MINT_PENDING", "SUBMITTED", "CONFIRMED", "RECEIPT_READY"];
    const statusIndex = steps.indexOf(order?.status);
    const clock = pixTimer(elapsed());
    const receiptTime = clock.text;
    const modal = state.modal;
    const redemption = modal === "redemption";
    const authText = redemption
      ? T("Você está autorizando: resgate de " + state.pixIntent?.shares + " cotas fictícias. Esta assinatura é demonstrativa e não tem efeito financeiro real.",
        "You are authorizing redemption of " + state.pixIntent?.shares + " fictional shares. This demo signature has no real financial effect.")
      : T("Você está autorizando: emissão de " + order?.shares + " cotas fictícias no valor de " + fmt((order?.amountCents ?? 0) / 100) + " (simulação). Esta assinatura é demonstrativa e não tem efeito financeiro real.",
        "You are authorizing issuance of " + order?.shares + " fictional shares for " + fmt((order?.amountCents ?? 0) / 100) + " (simulation). This demo signature has no real financial effect.");
    const dialog = modal ? `<dialog class="bridge-dialog" id="pix-authorization" aria-labelledby="pix-authorization-title">
      <h2 id="pix-authorization-title">${T("Revise a autorização", "Review authorization")}</h2>${linaPanel}
      <p class="eyebrow">${fictional()}</p><p>${esc(authText)}</p>
      <div class="button-row"><button class="btn outline" data-action="pix-cancel" autofocus>${T("Cancelar", "Cancel")}</button>
      <button class="btn" data-action="pix-authorize">${T("Confirmar", "Confirm")}</button></div></dialog>` : "";
    return `${heading(T("PIX À COTA", "PIX TO SHARE"), T("Do aporte às suas cotas.", "From contribution to shares."), T("Uma jornada funcional de demonstração com cobrança Pix fictícia, confirmação autenticada e recibo verificável dentro do serviço local.", "A functional demo journey with a fictional Pix charge, authenticated confirmation and a receipt verifiable in the local service."), "cofrinho")}<div class="surface"><div class="pix-journey-header"><span class="eyebrow">${fictional()}</span><time id="pix-elapsed" class="pill pix-timer" data-tone="${clock.tone}" aria-label="${T("Tempo da jornada", "Journey time")}">⏱ ${clock.text}</time></div><div class="flow-steps">${[T("Entrar", "Sign in"), T("Criar cobrança", "Create charge"), T("Confirmar Pix", "Confirm Pix"), T("Receber cotas", "Receive shares")].map((label, i) => `<div class="flow-step"><b>${i + 1}. ${label}</b><small>${i === 0 && state.pixProfile || i === 1 && order || i === 2 && order && statusIndex >= 1 || i === 3 && receipt ? "✓" : T("Pendente", "Pending")}</small></div>`).join("")}</div>${state.pixError ? `<div class="result warn" role="alert">${esc(state.pixError)}</div>` : ""}${state.pixNotice ? `<div class="result" role="status">${esc(state.pixNotice)}</div>` : ""}${state.pixBusy ? `<div class="pill orange" role="status">${T("Processando…", "Processing…")}</div>` : ""}</div>
    ${!state.pixProfile ? `<div class="split" style="margin-top:18px"><div class="surface"><h2>${T("Entre para começar", "Sign in to begin")}</h2><p>${T("Use um e-mail inventado. O código de acesso é exibido aqui somente nesta demonstração; nenhum e-mail real é enviado.", "Use an invented email. The access code appears here only in this demo; no real email is sent.")}</p><div class="field"><label for="pix-email">E-mail ${T("fictício", "fictional")}</label><input id="pix-email" type="email" value="${esc(state.pixEmail)}" placeholder="ana@example.test"></div><button class="btn" data-action="pix-login-start" ${state.pixBusy ? "disabled" : ""}>${T("Gerar código de acesso", "Generate access code")}</button>${state.pixChallenge ? `<div class="result"><b>${T("Código da demonstração", "Demo code")}: ${esc(state.pixChallenge.demoCode)}</b><p class="tiny">${T("Não use este fluxo como autenticação de produção.", "Do not use this flow as production authentication.")}</p></div><div class="field"><label for="pix-code">${T("Código de seis dígitos", "Six-digit code")}</label><input id="pix-code" inputmode="numeric" value="${esc(state.pixChallenge.demoCode)}"></div><button class="btn outline" data-action="pix-login-verify" ${state.pixBusy ? "disabled" : ""}>${T("Entrar", "Sign in")}</button>` : ""}</div><div class="surface"><h3>${T("Controle no seu dispositivo", "Control on your device")}</h3><p>${T("Ao entrar, o navegador cria uma credencial de assinatura não exportável e guarda apenas no dispositivo. Nenhuma frase de recuperação aparece. O serviço recebe só a chave pública.", "On sign in, the browser creates a non-extractable signing credential and keeps it on this device. No recovery phrase is shown. The service receives only the public key.")}</p><div class="callout">${T("Esta credencial é demonstrativa e não é uma carteira EVM de testnet.", "This is a demo credential, not an EVM testnet wallet.")}</div></div></div>` : `<div class="split" style="margin-top:18px"><div class="surface"><div class="eyebrow">${T("CONTA DE DEMONSTRAÇÃO", "DEMO ACCOUNT")}</div><h2>${esc(state.pixProfile.email)}</h2><p class="source">${esc(state.pixProfile.walletId)}</p><p class="tiny">${T("Sua credencial de assinatura fica no navegador. Em caso de perda do dispositivo, esta demo exige novo acesso; a recuperação real requer desenho de custódia e revisão humana.", "Your signing credential stays in this browser. If the device is lost, this demo requires a new login; real recovery needs custody design and human review.")}</p></div><div class="surface"><h3>${T("Seu aporte fictício", "Your fictional contribution")}</h3><div class="field"><label for="pix-amount">${T("Valor do aporte simulado (R$)", "Simulated contribution amount (BRL)")}</label><input id="pix-amount" type="number" min="100" max="100000" step="0.01" value="${state.pixAmount}"></div><p class="tiny">${T("A cotação e as taxas são congeladas quando a cobrança é criada. Nenhum Pix real é solicitado.", "The exchange rate and fees are frozen when the charge is created. No real Pix is requested.")}</p><button class="btn" data-action="pix-create-order" ${state.pixBusy || order ? "disabled" : ""}>${T("Criar cobrança fictícia", "Create fictional charge")}</button></div></div>`}
    ${order ? `<div class="split" style="margin-top:18px"><div class="surface"><div class="eyebrow">${T("COBRANÇA · SIMULAÇÃO FICTÍCIA", "CHARGE · FICTIONAL SIMULATION")}</div><h2>${statusLabels[order.status] || esc(order.status)}</h2><ul class="line-list"><li><span>TxID</span><span class="source">${esc(order.txid)}</span></li><li><span>${T("Valor", "Amount")}</span><b>${fmt(order.amountCents / 100)}</b></li><li><span>${T("Cotas previstas", "Expected shares")}</span><b>${order.shares}</b></li><li><span>${T("Vence em", "Expires at")}</span><span>${new Date(order.expiresAt).toLocaleTimeString(app.lang === "pt" ? "pt-BR" : "en-US")}</span></li></ul><div class="callout">${T("QR apenas ilustrativo: DEMO · sem chave Pix, conta ou instrução de pagamento.", "Illustrative QR only: DEMO · no Pix key, account or payment instruction.")}</div>${order.status === "PENDING" ? `<div class="button-row"><button class="btn" data-pix-scenario="confirmed" ${state.pixBusy ? "disabled" : ""}>${T("Simular confirmação Pix", "Simulate Pix confirmation")}</button><button class="btn outline" data-pix-scenario="network_unavailable" ${state.pixBusy ? "disabled" : ""}>${T("Simular rede indisponível", "Simulate network outage")}</button></div><details><summary>${T("Testar erros de pagamento", "Test payment failures")}</summary><div class="button-row"><button class="btn light" data-pix-scenario="wrong_amount">${T("Valor divergente", "Wrong amount")}</button><button class="btn light" data-pix-scenario="invalid_signature">${T("Assinatura falsa", "Invalid signature")}</button><button class="btn light" data-pix-scenario="expired">${T("Pagamento atrasado", "Late payment")}</button><button class="btn light" data-pix-scenario="rejected">${T("Pagamento rejeitado", "Rejected payment")}</button></div></details>` : ""}${order.status === "REQUIRES_REVIEW" ? `<div class="result warn">${T("O pagamento foi confirmado, mas a emissão não foi concluída. Reconcilie sem duplicar a operação.", "Payment was confirmed, but issuance did not complete. Reconcile without duplicating the operation.")}</div><button class="btn" data-action="pix-reconcile">${T("Reconciliar emissão", "Reconcile issuance")}</button>` : ""}${receipt ? `<button class="btn light" data-pix-scenario="duplicate">${T("Repetir webhook para testar idempotência", "Repeat webhook to test idempotency")}</button>` : ""}</div><div class="surface"><h3>${T("Etapas registradas", "Recorded steps")}</h3><ol class="timeline">${order.timeline.map((item) => `<li><small>${new Date(item.at).toLocaleTimeString(app.lang === "pt" ? "pt-BR" : "en-US")}</small><b>${statusLabels[item.state] || esc(item.state)}</b></li>`).join("")}</ol><p class="tiny">${T("O sucesso só aparece depois da confirmação da emissão. Um webhook repetido mantém o mesmo recibo.", "Success appears only after issuance confirmation. A repeated webhook keeps the same receipt.")}</p></div></div>` : ""}
    ${receipt ? `<div class="surface" style="margin-top:18px"><div class="eyebrow">${T("RECIBO FINAL · SIMULAÇÃO FICTÍCIA", "FINAL RECEIPT · FICTIONAL SIMULATION")}</div><h2>${T("Suas cotas chegaram.", "Your shares arrived.")}</h2><div class="grid three"><div class="metric"><span>${T("PAGO", "PAID")}</span><strong>${fmt(receipt.amountCents / 100)}</strong></div><div class="metric"><span>${T("COTAS", "SHARES")}</span><strong>${receipt.shares}</strong></div><div class="metric"><span>${T("TEMPO", "TIME")}</span><strong>${receiptTime}</strong></div></div><ul class="line-list"><li><span>${T("Recibo", "Receipt")}</span><span class="source">${esc(receipt.id)}</span></li><li><span>${T("Pagamento fictício", "Fictional payment")}</span><span class="source">${esc(receipt.paymentId)}</span></li><li><span>${T("Registro da emissão", "Issuance record")}</span><span class="source">${esc(receipt.transactionId)}</span></li><li><span>${T("Ambiente", "Environment")}</span><span>${T("Simulação local; ainda sem testnet", "Local simulation; no testnet yet")}</span></li></ul><a class="pill" href="/api/orders/${order.id}" target="_blank" rel="noopener">${T("Conferir registro original", "Inspect source record")}</a><div class="result ${!clock.met ? "warn" : ""}">${clock.met ? T("Meta de 60 segundos cumprida nesta execução local.", "60-second goal met in this local run.") : T("Esta execução levou 60 segundos ou mais.", "This run took 60 seconds or longer.")}</div></div>` : ""}
    ${order && ["RECEIPT_READY", "REJECTED"].includes(order.status) ? `<div class="surface" style="margin-top:18px"><button class="btn outline" data-action="pix-new-order">${T("Fazer outra simulação", "Start another simulation")}</button></div>` : ""}
    ${receipt ? `<div class="surface" style="margin-top:18px"><h3>${T("Quando quiser resgatar", "When you want to redeem")}</h3><p>${T("Antes de assinar, confira o que será autorizado. A assinatura usa a credencial guardada neste navegador. Nenhum pagamento real é feito.", "Before signing, review what will be authorized. The signature uses the credential stored in this browser. No real payment is made.")}</p><div class="field"><label for="pix-redeem-shares">${T("Cotas a resgatar", "Shares to redeem")}</label><input id="pix-redeem-shares" type="number" min="1" max="${receipt.shares}" value="${state.pixRedeemShares}"></div><button class="btn outline" data-action="pix-prepare-redemption" ${state.pixBusy ? "disabled" : ""}>${T("Preparar autorização", "Prepare authorization")}</button>${state.pixRedemption ? `<div class="result"><b>${T("Resgate fictício registrado", "Fictional redemption recorded")}</b><p class="source">${esc(state.pixRedemption.transactionId)}</p><p>${T("Pagamento de saída simulado somente após confirmação da operação.", "Exit payment simulated only after operation confirmation.")}</p></div>` : ""}</div>` : ""}${dialog}`;
  }
  async function pixApi(path, { method = "GET", data, headers = {} } = {}) {
    const response = await fetch(path, { method, credentials: "same-origin", headers: { ...data ? { "Content-Type": "application/json" } : {}, ...headers }, body: data ? JSON.stringify(data) : void 0 });
    let result;
    try {
      result = await response.json();
    } catch {
      result = {};
    }
    if (!response.ok) throw Object.assign(new Error(result.message || T("Falha na operação fictícia.", "Demo operation failed.")), { remainingDays: result.remainingDays, status: response.status });
    return result;
  }
  async function runPix(action, { webhook = false } = {}) {
    if (state.pixBusy) return;
    state.pixBusy = true;
    state.pixError = "";
    state.pixNotice = "";
    if (app.page === "pix") shell();
    try {
      await action();
    } catch (error) {
      if (Number.isFinite(error.remainingDays)) {
        state.remainingDays = error.remainingDays;
        state.guide = "lockup";
      } else {
        state.pixError = String(error.message || error);
        if (webhook && (error instanceof TypeError || error.status >= 500)) state.guide = "failure";
      }
    } finally {
      state.pixBusy = false;
      if (app.page === "pix") shell();
    }
  }
  async function loadPixSession() {
    try {
      const result = await pixApi("/api/session");
      if (state.startedAt !== null) return;
      state.pixProfile = result.profile;
      const orders = await pixApi("/api/orders");
      if (state.startedAt !== null) return;
      const order = orders.orders[0] ?? null;
      syncOrder(order, true);
      if (app.page === "pix") shell();
    } catch {
    }
  }

  function confirmPayment(scenario, signed = false) {
    const order = state.pixOrder;
    if (!order) return;
    state.guide = "confirm";
    const duplicate = Boolean(order.receipt);
    runPix(async () => {
      const consent = signed ? await (await localDemoWallet()).sign(pixIssuancePayload(order)) : undefined;
      const result = await pixApi("/api/orders/" + order.id + "/demo-confirm", { method: "POST", data: { scenario, consent } });
      syncOrder(result.order);
      if (duplicate || scenario === "duplicate") {
        state.guide = "duplicate";
        state.pixNotice = T(guides.duplicate[1], guides.duplicate[2]);
      } else if (result.order.status === "REQUIRES_REVIEW") {
        state.guide = "reconcile";
      } else if (result.order.receipt) {
        state.guide = null;
      }
    }, { webhook: true });
  }

  function onClick(el) {
    if (state.pixBusy) return;
    const action = el.dataset.action;
    if (el.dataset.pixScenario) {
      const scenario = el.dataset.pixScenario;
      if (["confirmed", "network_unavailable"].includes(scenario) && !state.pixOrder?.receipt) {
        state.modal = scenario;
        shell();
      } else {
        confirmPayment(scenario);
      }
      return;
    }
    if (action === "pix-cancel") {
      cancelAuthorization();
      return;
    }
    if (action === "pix-authorize" && state.modal) {
      const mode = state.modal;
      state.modal = null;
      if (mode === "redemption") {
        const intent = state.pixIntent;
        runPix(async () => {
          const wallet = await localDemoWallet();
          const signature = await wallet.sign(intent.payload);
          const result = await pixApi("/api/redemptions/confirm", { method: "POST", data: { intentId: intent.id, signature } });
          state.pixRedemption = result.redemption;
          state.pixIntent = null;
        });
      } else {
        confirmPayment(mode, true);
      }
      return;
    }
    if (action === "pix-new-order") {
      state.pixOrder = null;
      state.startedAt = null;
      state.elapsedMs = null;
      state.guide = null;
      state.pixIntent = null;
      state.pixRedemption = null;
      state.pixError = "";
      state.pixNotice = "";
      shell();
      return;
    }
    if (action === "pix-login-start") {
      const email = $("#pix-email")?.value.trim();
      state.pixEmail = email;
      state.startedAt ??= Date.now();
      runPix(async () => {
        state.pixChallenge = await pixApi("/api/auth/start", { method: "POST", data: { email } });
      });
      return;
    }
    if (action === "pix-login-verify") {
      const code = $("#pix-code")?.value.trim();
      runPix(async () => {
        const wallet = await localDemoWallet();
        const result = await pixApi("/api/auth/verify", { method: "POST", data: { challengeId: state.pixChallenge.challengeId, code, publicKey: wallet.publicKey } });
        state.pixProfile = result.profile;
        state.pixChallenge = null;
      });
      return;
    }
    if (action === "pix-create-order") {
      const amountBRL = Number($("#pix-amount")?.value);
      state.pixAmount = amountBRL;
      state.startedAt ??= Date.now();
      runPix(async () => {
        const result = await pixApi("/api/orders", { method: "POST", data: { amountBRL }, headers: { "Idempotency-Key": crypto.randomUUID() } });
        syncOrder(result.order);
        state.guide = null;
      });
      return;
    }
    if (action === "pix-reconcile") {
      const id = state.pixOrder?.id;
      runPix(async () => {
        const result = await pixApi(`/api/orders/${id}/reconcile`, { method: "POST" });
        syncOrder(result.order);
        state.guide = null;
      });
      return;
    }
    if (action === "pix-prepare-redemption") {
      const shares = Number($("#pix-redeem-shares")?.value);
      state.pixRedeemShares = shares;
      const days = pixRedemptionDays(state.pixOrder?.receipt?.confirmedAt);
      if (days > 0) {
        state.remainingDays = days;
        state.guide = "lockup";
        state.pixError = "";
        state.pixNotice = "";
        shell();
        return;
      }
      state.guide = null;
      runPix(async () => {
        const result = await pixApi("/api/redemptions/prepare", { method: "POST", data: { orderId: state.pixOrder.id, shares } });
        state.pixIntent = result.intent;
        state.modal = "redemption";
      });
      return;
    }
  }

  function cancelAuthorization() {
    const redemption = state.modal === "redemption";
    const scenario = state.modal;
    state.modal = null;
    state.pixIntent = null;
    shell();
    const button = redemption ? '[data-action="pix-prepare-redemption"]' : '[data-pix-scenario="' + scenario + '"]';
    document.querySelector(button)?.focus();
  }

  function afterRender() {
    const modal = $("#pix-authorization");
    if (modal) {
      modal.addEventListener("cancel", event => {
        event.preventDefault();
        cancelAuthorization();
      });
      modal.showModal();
      window.__lina?.say(...guides.authorization);
      return;
    }
    if (state.guide === "lockup") {
      const days = state.remainingDays;
      window.__lina?.say("alerta", "O regulamento fictício exige 30 dias de carência. Faltam " + days + (days === 1 ? " dia." : " dias."),
        "The fictional rules require a 30-day lockup. " + days + (days === 1 ? " day remains." : " days remain."));
    } else if (state.guide) {
      window.__lina?.say(...guides[state.guide]);
    } else if (state.pixOrder?.receipt) {
      const met = pixTimer(elapsed()).met;
      window.__lina?.say(met ? "comemorando" : "pensando",
        (met ? "Excelente! Menos de 1 minuto do Pix à sua cota. " : "A meta era completar em menos de 60 segundos. Em produção, isso dependeria da rede e da testnet. ") + "Suas cotas estão registradas! Guarde o recibo para conferir a qualquer momento.",
        (met ? "Excellent! Less than one minute from Pix to your shares. " : "This run missed the goal. In production, timing would depend on the network and testnet. ") + "Your shares are registered! Save the receipt so you can check it anytime.");
    } else if (state.pixOrder?.status === "REQUIRES_REVIEW") {
      window.__lina?.say(...guides.reconcile);
    } else if (state.pixOrder) {
      window.__lina?.say(...guides.charge);
    } else if (!state.pixProfile) {
      window.__lina?.say(...guides.login);
    }
  }

  function init() {
    setInterval(() => {
      const node = document.getElementById("pix-elapsed");
      if (!node || state.elapsedMs !== null) return;
      const clock = pixTimer(elapsed());
      node.textContent = "⏱ " + clock.text;
      node.dataset.tone = clock.tone;
    }, 1000);
    loadPixSession();
  }
  return { render, onClick, init, afterRender };
}
