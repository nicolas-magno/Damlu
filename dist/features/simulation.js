import { FEE_SCHEDULE } from "../domain.js";
import { createShareSimulator } from "./share-simulator.js";

const currencies = ["BRL", "USD", "EUR"];
const maximum = 100_000_000;
const fixedFeeCents = 100;
const lockMs = 30_000;
const spread = FEE_SCHEDULE.spreadBps / 10000;
const iofRate = FEE_SCHEDULE.iofBps / 10000;
const asNumber = value => Number(String(value ?? "").trim().replace(",", "."));

export function quoteConversion({ from, to, amount, rate, side = "debit" }) {
  if (!currencies.includes(from) || !currencies.includes(to) || from === to ||
      !Number.isFinite(rate) || rate <= 0 || !Number.isFinite(amount) || amount < 0.01 || amount > maximum) return null;

  const commercial = rate;
  const afterSpread = commercial * (1 - spread);
  const applyIof = from === "BRL" || to === "BRL";
  const tax = debitCents => applyIof ? Math.round(debitCents * iofRate) : 0;
  const proceeds = debitCents => Math.floor((debitCents - tax(debitCents) - fixedFeeCents) * afterSpread + 1e-8);
  const inputCents = Math.round(amount * 100);
  let debitCents = inputCents;

  if (side === "credit") {
    let low = fixedFeeCents + 1;
    let high = maximum * 100;
    if (proceeds(high) < inputCents) return null;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if (proceeds(middle) >= inputCents) high = middle;
      else low = middle + 1;
    }
    debitCents = low;
  }

  const creditCents = proceeds(debitCents);
  if (creditCents < 1) return null;
  return { from, to, debit: debitCents / 100, credit: creditCents / 100, commercial,
    effective: creditCents / debitCents, target: side === "credit" ? inputCents / 100 : null, iof: tax(debitCents) / 100, fee: fixedFeeCents / 100, applyIof };
}

export function createSimulationPage(context) {
  const { $, T, heading, esc, shell, fmtMoney, investor, linaFeedback } = context;
  const shares = createShareSimulator(context);
  let converter = false;
  const state = { from: "BRL", to: "USD", amount: "500", side: "debit",
    target: "", scheduleOpen: false, lock: null, notice: "", error: "", done: null };
  let timeout;

  function quote(to = state.to) {
    return quoteConversion({ ...state, to, amount: asNumber(state.amount),
      rate: investor.convertValue(1, state.from, to) });
  }

  function rate(value) {
    return new Intl.NumberFormat(T("pt-BR", "en-US"), { minimumFractionDigits: 2, maximumFractionDigits: 5 }).format(value);
  }

  function options(current, excluded) {
    return currencies.filter(code => code !== excluded)
      .map(code => `<option value="${code}" ${code === current ? "selected" : ""}>${code}</option>`).join("");
  }

  function costs(q) {
    if (!q) return `<p class="muted">${T("Informe um valor suficiente para cobrir os custos da conversão.", "Enter an amount that covers the conversion costs.")}</p>`;
    return `<ul class="line-list invest-costs">
      <li><span>${T("Cotação comercial", "Commercial rate")}</span><b>${rate(q.commercial)} ${q.to}/${q.from}</b></li>
      <li><span><details class="invest-explain"><summary>Spread <span aria-hidden="true">ⓘ</span></summary><p>${T("Diferença aplicada à cotação comercial para a conversão.", "Difference applied to the commercial rate for your conversion.")}</p></details></span><b>2%</b></li>
      <li><span><details class="invest-explain"><summary>IOF <span aria-hidden="true">ⓘ</span></summary><p>${T("Imposto sobre operações financeiras. Na simulação, o IOF de 1% incide quando o real faz parte da conversão.", "Financial transactions tax. In this demo, a 1% tax applies whenever BRL is part of the conversion.")}</p></details></span><b>${q.applyIof ? "1% · " : ""}${fmtMoney(q.iof, q.from)}</b></li>
      <li><span>${T("Tarifa fixa", "Fixed fee")}</span><b>${fmtMoney(q.fee, q.from)}</b></li>
      <li><span>${T("Câmbio efetivo com custos", "Effective rate with all costs")}</span><b>${rate(q.effective)} ${q.to}/${q.from}</b></li>
    </ul>`;
  }

  function alternatives(q) {
    return currencies.filter(code => code !== state.from).map(code => {
      const comparison = q && quoteConversion({ from: state.from, to: code, amount: q.debit, rate: investor.convertValue(1, state.from, code) });
      return `<div><span>${code}</span><strong>${comparison ? fmtMoney(comparison.credit, code) : "–"}</strong></div>`;
    }).join("");
  }

  function render() {
    const tabs = `<div class="statement-tablist" role="group" aria-label="${T("Ferramenta de simulação", "Simulation tool")}">
      <button type="button" aria-pressed="${!converter}" data-page="simulation">${T("Simulador de Cotas", "Share simulator")}</button>
      <button type="button" aria-pressed="${converter}" data-page="simulation" data-key="simulation-converter" data-selection="cambio">${T("Conversor Conta Global", "Global Account converter")}</button></div>`;
    const title = converter
      ? heading(T("INVESTIR", "INVEST"), T("Converter câmbio", "Exchange currencies"),
        T("Mova seu saldo da Conta Global entre reais, dólares e euros com cotação de demonstração.", "Move your Global Account balance between reais, dollars and euros at a demo rate."))
      : heading(T("INVESTIR", "INVEST"), T("Simulador de Cotas", "Share simulator"),
        T("Quanto vira em dólar? Confira os custos e quantas cotas cabem no valor informado.", "How much becomes dollars? Review costs and see how many shares your amount buys."));
    return title + tabs + (converter ? renderConverter() : shares.render());
  }

  function renderConverter() {
    const q = state.lock?.quote ?? quote();
    const balance = investor.get().balances[state.from] ?? 0;
    const lock = state.lock;
    const { mode, private: hideAmounts } = investor.get().prefs;
    return `<div class="invest-layout">
      <section class="surface invest-stack" aria-labelledby="fx-title">
        <div><h2 id="fx-title">${T("Conversor", "Currency converter")}</h2><p class="muted">${T("Saldo disponível", "Available balance")} <b id="fx-balance">${fmtMoney(balance, state.from)}</b></p></div>
        <div class="invest-amount"><div class="field"><label for="fx-debit">${T("Você envia", "You send")}</label>
          <input id="fx-debit" type="text" inputmode="decimal" autocomplete="off" ${lock ? "readonly" : ""} value="${esc(sideValue("debit", q))}"></div>
          <div class="field"><label for="fx-from">${T("Moeda de envio", "Sending currency")}</label>
          <select id="fx-from" ${lock ? "disabled" : ""}>${options(state.from)}</select></div></div>
        <button class="btn outline invest-swap" aria-label="${T("Inverter as moedas", "Swap currencies")}" data-action="fx-swap" ${lock ? "disabled" : ""}>⇅ <span>${T("Inverter", "Swap")}</span></button>
        <div class="invest-amount"><div class="field"><label for="fx-credit">${T("Você recebe", "You receive")}</label>
          <input id="fx-credit" type="text" inputmode="decimal" autocomplete="off" aria-describedby="fx-preview" ${lock ? "readonly" : ""} value="${esc(sideValue("credit", q))}"></div>
          <div class="field"><label for="fx-to">${T("Moeda de destino", "Receiving currency")}</label>
          <select id="fx-to" ${lock ? "disabled" : ""}>${options(state.to)}</select></div></div>
        <p id="fx-preview" class="invest-preview transaction-total" role="status">${preview(q)}</p>
        ${hideAmounts ? `<p class="muted">${T("Mostre os valores no cabeçalho para revisar a conversão.", "Show amounts in the header to review the exchange.")}</p>` : ""}
        ${lock ? `<div class="invest-review">
          <h3>${T("Revise sua conversão", "Review your exchange")}</h3>
          <p>${T("A conversão simulada liquida na hora. A cotação fica reservada por", "The demo exchange settles immediately. Your rate is reserved for")} <b id="fx-countdown">${secondsRemaining()} s</b>.</p>
          <div class="button-row"><button class="btn outline" data-action="fx-unlock">${T("Voltar", "Back")}</button>
          <button class="btn" data-action="fx-confirm" ${hideAmounts ? "disabled" : ""}>${T("Converter", "Exchange")} ${fmtMoney(q.debit, q.from)}</button></div>
          </div>` : `<div class="button-row"><button id="fx-lock" class="btn" data-action="fx-lock" ${q && !hideAmounts ? "" : "disabled"}>${T("Travar cotação por 30 s", "Lock rate for 30 seconds")}</button>
          <button class="btn outline" data-action="fx-schedule-toggle" aria-expanded="${state.scheduleOpen}" ${hideAmounts ? "disabled" : ""}>${T("Definir cotação-alvo", "Set a target rate")}</button></div>`}
        ${state.scheduleOpen && !lock && !hideAmounts ? renderSchedule() : ""}
        ${state.error ? `<p role="alert" class="result warn action-blocked">${esc(state.error)}</p>` : ""}
        ${state.notice ? `<p role="status" class="result">${esc(state.notice)}</p>` : ""}
        ${state.done ? `<section class="invest-review"><h3>${T("Conversão concluída", "Exchange complete")}</h3>
          <p>${T("Debitamos", "We debited")} ${fmtMoney(state.done.debit, state.done.from)} ${T("e creditamos", "and credited")} ${fmtMoney(state.done.credit, state.done.to)}.</p>
          <button class="btn" data-page="assets">${T("Explorar ativos", "Explore assets")} →</button></section>` : ""}
      </section>
      <aside class="surface invest-stack" aria-labelledby="fx-cost-title">
        <div><h2 id="fx-cost-title">${T("Cotação e custos", "Rate and costs")}</h2>
          <p class="muted">${T("Taxas e cotações fixas da demonstração.", "Fixed rates and fees for the demo.")}</p></div>
        <div id="fx-costs">${costs(q)}</div>
        <h3>${T("Mesmo envio em outras moedas", "Same amount sent to other currencies")}</h3>
        <div id="fx-alternatives" class="invest-alternatives">${alternatives(q)}</div>
        ${mode === "pro" ? `<p class="muted">${T("O crédito é calculado após IOF, tarifa e spread, e arredondado para baixo ao centavo.", "We calculate the credit after IOF, fees and spread, and round it down to the nearest cent.")}</p>` : ""}
      </aside>
    </div>
    <details class="surface fx-learning">
      <summary>${T("Entender risco e comportamento cambial", "Understand risk and currency behaviour")}</summary>
      <p class="muted">${T("Exemplos educativos com dados fictícios fixos. Eles não usam seu saldo, o valor informado nem as moedas selecionadas no conversor.", "Educational examples with fixed fictional data. They do not use your balance, entered amount or the currencies selected in the converter.")}</p>
      <div class="fx-learning-grid">
        <damlu-scenario data-model="portfolio-optimize" data-presentation="explained">
          <h3>${T("O que acontece nos piores cenários?", "What happens in the worst scenarios?")}</h3>
          <p>${T("Compare combinações fictícias de reais e dólares para um exemplo de R$ 10.200.", "Compare fictional combinations of reais and dollars for a BRL 10,200 example.")}</p>
          <button type="button" class="btn outline">${T("Comparar risco de cauda", "Compare tail risk")}</button>
          <output class="quant-result" aria-live="polite" hidden></output>
        </damlu-scenario>
        <damlu-scenario data-model="regime-hurst" data-seed="0" data-days="252" data-presentation="explained">
          <h3>${T("Como analisar uma série cambial?", "How can a currency series be analysed?")}</h3>
          <p>${T("Observe o padrão estatístico de 252 retornos diários simulados. A série é a mesma a cada cálculo.", "Observe the statistical pattern of 252 simulated daily returns. Each calculation uses the same series.")}</p>
          <button type="button" class="btn outline">${T("Analisar série cambial fictícia", "Analyse fictional currency series")}</button>
          <output class="quant-result" aria-live="polite" hidden></output>
        </damlu-scenario>
      </div>
    </details>`;
  }

  function renderSchedule() {
    return `<section class="invest-review" aria-labelledby="fx-target-title">
      <h3 id="fx-target-title">${T("Conversão programada", "Scheduled exchange")}</h3>
      <p>${T("Registre uma meta para a cotação comercial. Na demonstração, a solicitação fica pendente porque a cotação é fixa.", "Set a target for the commercial rate. In the demo the request stays pending because the rate is fixed.")}</p>
      <div class="field"><label for="fx-target">${T("Cotação-alvo", "Target rate")} (${state.to}/${state.from})</label>
      <input id="fx-target" type="text" inputmode="decimal" autocomplete="off" value="${esc(state.target)}"></div>
      <button id="fx-schedule" class="btn" data-action="fx-schedule" ${quote() && asNumber(state.target) > 0 ? "" : "disabled"}>${T("Registrar conversão programada", "Record scheduled exchange")}</button>
    </section>`;
  }

  function sideValue(side, q) {
    if (investor.get().prefs.private) return "";
    return side === state.side && !state.lock ? state.amount : q ? String(q[side].toFixed(2)).replace(".", T(",", ".")) : "";
  }

  function preview(q) {
    if (!q) return "–";
    const quoteLabel = T("Estimativa", "Estimate") + " · " + fmtMoney(q.debit, q.from) + " → " + fmtMoney(q.credit, q.to);
    return q.target && q.credit > q.target
      ? quoteLabel + " · " + T("O crédito arredondado supera o valor solicitado.", "Rounding makes the credit higher than the requested amount.")
      : quoteLabel;
  }

  function refresh(side) {
    const currentQuote = quote();
    const other = side === "debit" ? "credit" : "debit";
    $(`#fx-${other}`).value = sideValue(other, currentQuote);
    $("#fx-preview").textContent = preview(currentQuote);
    const open = [...$("#fx-costs").querySelectorAll("details")].map(el => el.open);
    $("#fx-costs").innerHTML = costs(currentQuote);
    $("#fx-costs").querySelectorAll("details").forEach((el, index) => { el.open = !!open[index]; });
    $("#fx-alternatives").innerHTML = alternatives(currentQuote);
    $("#fx-lock").disabled = !currentQuote || investor.get().prefs.private;
    refreshSchedule();
  }

  function refreshSchedule() {
    const button = $("#fx-schedule");
    if (button) button.disabled = !quote() || !Number.isFinite(asNumber(state.target)) || asNumber(state.target) <= 0;
  }

  function onInput(event) {
    const { id, value } = event.target;
    if (id === "fx-target") { state.target = value; refreshSchedule(); return; }
    if ((id !== "fx-debit" && id !== "fx-credit") || state.lock) return;
    state.side = id === "fx-debit" ? "debit" : "credit";
    state.amount = value;
    state.error = "";
    state.notice = "";
    refresh(state.side);
  }

  function onChange(event) {
    const { id, value } = event.target;
    if ((id !== "fx-from" && id !== "fx-to") || !currencies.includes(value) || state.lock) return;
    preserveSendingAmount();
    const side = id === "fx-from" ? "from" : "to";
    const other = side === "from" ? "to" : "from";
    if (state[other] === value) state[other] = state[side];
    state[side] = value;
    resetMessage();
    state.target = "";
    shell();
  }

  function preserveSendingAmount() {
    // Currency changes keep the number shown in "You send", even when the
    // last edit was a target credit. Fees only affect the new quote's result.
    if (state.side === "credit") {
      const currentQuote = quote();
      state.amount = currentQuote ? currentQuote.debit.toFixed(2).replace(".", T(",", ".")) : "";
    }
    state.side = "debit";
  }

  function secondsRemaining() { return Math.max(0, Math.ceil((state.lock.expiresAt - Date.now()) / 1000)); }

  function tick() {
    clearTimeout(timeout);
    if (!state.lock) return;
    const remaining = secondsRemaining();
    if (remaining <= 0) {
      state.lock = null;
      state.error = T("A cotação expirou. Trave uma nova cotação para continuar.", "Your rate expired. Lock a new quote to continue.");
      if ($("#fx-title")) {
        shell();
        linaFeedback?.("error", state.error);
      }
      return;
    }
    const countdown = $("#fx-countdown");
    if (countdown) countdown.textContent = `${remaining} s`;
    timeout = setTimeout(tick, 250);
  }

  function resetMessage() {
    state.error = "";
    state.notice = "";
    state.done = null;
  }

  function onClick(el) {
    const action = el.dataset.action;
    if (!action?.startsWith("fx-")) return;
    if (investor.get().prefs.private && ["fx-lock", "fx-schedule", "fx-confirm"].includes(action)) return;
    resetMessage();
    switch (action) {
      case "fx-swap": {
        if (state.lock) return;
        preserveSendingAmount();
        [state.from, state.to] = [state.to, state.from];
        state.target = "";
        break;
      }
      case "fx-lock": {
        const currentQuote = quote();
        if (!currentQuote || state.lock) return;
        if (currentQuote.debit > (investor.get().balances[currentQuote.from] ?? 0)) {
          state.error = T("O saldo é insuficiente. Deposite ou reduza o valor enviado.", "Your balance is too low. Add funds or send a smaller amount.");
        } else {
          state.lock = { quote: currentQuote, expiresAt: Date.now() + lockMs };
          tick();
        }
        break;
      }
      case "fx-unlock":
        state.lock = null;
        clearTimeout(timeout);
        break;
      case "fx-confirm": {
        if (!state.lock) return;
        if (!secondsRemaining()) { tick(); return; }
        const locked = state.lock.quote;
        state.lock = null;
        clearTimeout(timeout);
        const result = investor.exchange({ ...locked, label: `${T("Conversão", "Exchange")} ${locked.from} → ${locked.to}` });
        if (result.ok) state.done = locked;
        else state.error = T("A conversão ficou pendente de confirmação. Confira o saldo da moeda de envio e tente novamente.", "Your exchange could not be confirmed. Check your sending currency balance and try again.");
        break;
      }
      case "fx-schedule-toggle":
        state.scheduleOpen = !state.scheduleOpen;
        break;
      case "fx-schedule": {
        const currentQuote = quote();
        const target = asNumber(state.target);
        if (!currentQuote || !Number.isFinite(target) || target <= 0) return;
        const { from, to, debit: amount } = currentQuote;
        const result = investor.scheduleConversion({ from, to, amount, target });
        if (result.ok) {
          state.scheduleOpen = false;
          state.notice = T("Cotação-alvo registrada. A ordem aparece como programada.", "Target rate recorded. The order appears as scheduled.");
        } else state.error = T("Revise o valor e a cotação-alvo e tente novamente.", "Review the amount and target rate and try again.");
        break;
      }
      default: return;
    }
    shell();
    if (state.done) linaFeedback?.("success", "Câmbio simulado concluído. Você pode conferir os novos saldos na Conta Global.",
      "Simulated exchange completed. You can review your new balances in the Global Account.");
    else if (state.error) linaFeedback?.("error", state.error);
    if (action === "fx-lock" && state.lock) $(`[data-action="fx-confirm"]`)?.focus();
  }

  return {
    render,
    openRoute({ selection, brl, scenario }) {
      converter = selection === "cambio";
      shares.openAmount(brl);
      shares.openScenario(scenario);
    },
    onInput(event) { (converter ? onInput : shares.onInput)(event); },
    onChange,
    onClick(element) { (converter ? onClick : shares.onClick)(element); },
    contextData() {
      if (!converter) return shares.contextData();
      const current = state.lock?.quote ?? quote();
      return current && !investor.get().prefs.private ? { from: current.from, to: current.to, amount: current.debit } : {};
    }
  };
}
