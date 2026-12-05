import { FEE_SCHEDULE, simulate } from "../domain.js";

const limitBRL = 100_000_000;
const scenarios = [
  { id: "A", quote: 500, waiveFee: false },
  { id: "B", quote: 550, waiveFee: false },
  { id: "C", quote: 500, waiveFee: true }
];

function parseBRL(value, locale) {
  const compact = value.replace(/^R\$\s*/i, "").trim();
  if (locale === "pt" && /^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(compact)) {
    return Number(compact.replaceAll(".", "").replace(",", "."));
  }
  if (locale === "en" && /^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(compact)) {
    return Number(compact.replaceAll(",", ""));
  }
  return /^\d+([.,]\d{1,2})?$/.test(compact) ? Number(compact.replace(",", ".")) : NaN;
}

function tryQuote(brl, { quote, waiveFee }) {
  if (!Number.isFinite(brl) || brl < .01 || brl > limitBRL) return null;
  // The fixed fee is the only remaining condition that can reject this input.
  try { return simulate(brl, quote, waiveFee); }
  catch (error) {
    if (error instanceof RangeError) return null;
    throw error;
  }
}

export function minimumBRLForShares(shares, scenario = scenarios[0]) {
  if (!Number.isSafeInteger(shares) || shares < 1 || tryQuote(limitBRL, scenario).shares < shares) return null;
  let low = 1;
  let high = limitBRL * 100;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if ((tryQuote(middle / 100, scenario)?.shares ?? 0) >= shares) high = middle;
    else low = middle + 1;
  }
  return tryQuote(low / 100, scenario);
}

export function createShareSimulator({ app, $, T, esc, fmtMoney, investor, shell }) {
  const ui = { amount: "10200", scenario: 0, step: 0, shares: "", ceiling: "" };
  const money = (value, currency = "BRL") => fmtMoney(value, currency);
  const usd = value => money(value, "USD");
  const count = value => new Intl.NumberFormat(T("pt-BR", "en-US")).format(value);
  const percent = value => new Intl.NumberFormat(T("pt-BR", "en-US"), {
    style: "percent", maximumFractionDigits: 2
  }).format(value / 100);

  function openAmount(value) {
    if (value === null) return;
    const brl = /^\d+(\.\d{1,2})?$/.test(value) ? Number(value) : NaN;
    ui.amount = Number.isFinite(brl) && brl >= .01 && brl <= limitBRL ? String(brl) : "10200";
    ui.scenario = ui.step = 0;
  }

  function steps(q) {
    const cotasUSD = q.shares * q.sharePriceUSD;
    return [
      [T("Valor bruto", "Gross amount"), money(0), money(q.inputBRL), 0, q.inputBRL / q.quoteBRL,
        T("Esse é o valor que você separou para começar.", "This is the amount you set aside to start.")],
      ["IOF", money(q.inputBRL), money(q.afterIofBRL), q.inputBRL / q.quoteBRL, q.afterIofBRL / q.quoteBRL,
        T(`O imposto simulado de ${percent(FEE_SCHEDULE.iofBps / 100)} desconta ${money(q.iofBRL)} antes da conversão.`, `The simulated ${percent(FEE_SCHEDULE.iofBps / 100)} tax deducts ${money(q.iofBRL)} before conversion.`)],
      [T("Câmbio + spread", "FX + spread"), money(q.afterIofBRL), usd(q.usdBeforeFee), q.afterIofBRL / q.quoteBRL, q.usdBeforeFee,
        T(`O spread de ${percent(FEE_SCHEDULE.spreadBps / 100)} leva a cotação de ${money(q.quoteBRL)} a ${money(q.effectiveQuoteBRL)} por dólar.`, `The ${percent(FEE_SCHEDULE.spreadBps / 100)} spread takes the exchange rate from ${money(q.quoteBRL)} to ${money(q.effectiveQuoteBRL)} per dollar.`)],
      [T("Tarifa fixa", "Fixed fee"), usd(q.usdBeforeFee), usd(q.usdForShares), q.usdBeforeFee, q.usdForShares,
        T(`A tarifa deste cenário desconta ${usd(q.feeUSD)} do saldo em dólares.`, `This scenario deducts a ${usd(q.feeUSD)} fee from the dollar balance.`)],
      [T("Divisão por cota", "Division by share price"), usd(q.usdForShares),
        T(`${count(q.usdForShares / q.sharePriceUSD)} cotas teóricas`, `${count(q.usdForShares / q.sharePriceUSD)} theoretical shares`),
        q.usdForShares, q.usdForShares,
        T(`Divido o saldo líquido pelo preço unitário de ${usd(q.sharePriceUSD)}.`, `I divide the net balance by the ${usd(q.sharePriceUSD)} share price.`)],
      [T("Cotas inteiras + saldo", "Whole shares + remainder"), usd(q.usdForShares),
        T(`${count(q.shares)} cotas + ${usd(q.residualUSD)}`, `${count(q.shares)} shares + ${usd(q.residualUSD)}`),
        q.usdForShares, cotasUSD,
        T(`As cotas inteiras usam ${usd(cotasUSD)} e sobram ${usd(q.residualUSD)} em saldo.`, `Whole shares use ${usd(cotasUSD)}, leaving ${usd(q.residualUSD)} as cash.`)]
    ];
  }

  function waterfall(q, lines) {
    const scale = value => 130 * value / (q.inputBRL / q.quoteBRL);
    const y = value => 148 - scale(value);
    const bars = lines.map(([, , , before, after], index) => {
      const x = 12 + 52 * index;
      const top = y(Math.max(before, after));
      const end = y(after);
      const height = Math.max(2, Math.abs(scale(after - before)));
      return `<g data-action="share-chart-step" data-key="chart-${index}" data-share-step="${index}">
        <rect class="share-chart-hit" x="${x - 8}" width="48" height="176"/>
        <rect class="share-bar${index === ui.step ? " active" : ""}" x="${x}" y="${top}" width="30" height="${height}" rx="2"/>
        ${index < lines.length - 1 ? `<path d="M${x + 30} ${end}h22" />` : ""}
        <text x="${x + 15}" y="167" text-anchor="middle">${index + 1}</text></g>`;
    }).join("");
    return `<section class="surface share-flow"><h2>${T("Do real à cota, etapa por etapa", "From reais to shares, step by step")}</h2>
      <p class="muted">${T("Valores em USD e percentuais sobre o aporte à cotação comercial.", "USD amounts and percentages of the deposit at the commercial rate.")}</p>
      <svg viewBox="0 0 320 176" aria-hidden="true">${bars}</svg>
      <div class="share-steps" role="group" aria-label="${T("Etapas do gráfico", "Chart steps")}">${lines.map(([label, , , , after], index) =>
        `<button type="button" class="tab ${index === ui.step ? "active" : ""}" aria-controls="share-step-value" aria-pressed="${index === ui.step}" data-share-step="${index}">${index + 1}. ${label}<br><small>${usd(after)} · ${percent(after / (q.inputBRL / q.quoteBRL) * 100)}</small></button>`).join("")}</div>
      <p id="share-step-value" role="status"><b>${lines[ui.step][0]}</b> · ${lines[ui.step][1]} → ${lines[ui.step][2]}</p></section>`;
  }

  function checklist() {
    const { kyc } = investor.get();
    const reviewed = kyc.status === "review";
    const rejected = kyc.status === "rejected";
    const complete = ["verified", "approved"].includes(kyc.status);
    const checks = [
      [complete || reviewed || rejected, T("Enviar cadastro e documentos para análise", "Submit registration and documents for review")],
      [complete || reviewed || rejected || kyc.draft?.address, T("Confirmar a residência", "Confirm residence")],
      [complete || reviewed || rejected || kyc.draft?.terms, T("Declarar a origem dos recursos e aceitar os termos", "Declare source of funds and accept terms")],
      [complete, rejected ? T("Corrigir cadastro e reenviar", "Correct and resubmit the application") : T("Aguardar revisão humana após o envio", "Wait for human review after submission")]
    ];
    return `<section class="surface share-kyc"><h2>${T("Checklist de pendências KYC", "KYC checklist")}</h2>
      <ul class="list-check">${checks.map(([done, label]) => `<li class="${done ? "" : "pending"}">${label} <small>· ${done ? T("Concluído", "Complete") : T("Pendente", "Pending")}</small></li>`).join("")}</ul>
      <button type="button" class="btn outline" data-page="onboarding">${T("Abrir cadastro", "Open registration")}</button></section>`;
  }

  const totalCost = q => 100 * (q.inputBRL - q.usdForShares * q.quoteBRL) / q.inputBRL;

  function receipt(q, lines) {
    const cost = totalCost(q);
    const url = new URL(location.href);
    url.hash = "simulation?brl=" + q.inputBRL + (ui.scenario ? "&cenario=" + scenarios[ui.scenario].id : "");
    return `<section class="surface share-receipt" aria-labelledby="share-receipt-title">
      <h2 id="share-receipt-title">${T("Recibo da simulação", "Simulation receipt")}</h2>
      <p>${T("Cenário", "Scenario")} ${scenarios[ui.scenario].id} · <strong class="transaction-total">${T(`${count(q.shares)} cotas`, `${count(q.shares)} shares`)}</strong> ·
        ${T("Custo total", "Total cost")} <strong>${percent(cost)}</strong> · ${T("Sobra", "Remainder")} <strong>${usd(q.residualUSD)}</strong></p>
      <ol class="share-receipt-lines">${lines.map(([label, before, after, , , narration]) => `<li><b>${label}</b><span>${before} → ${after}</span><small>Lina · ${narration}</small></li>`).join("")}</ol>
      <p><small>${T("IOF, spread e tarifa em relação ao valor bruto, pela cotação comercial.", "Tax, spread and fee relative to gross amount at the commercial rate.")}</small></p>
      <label class="field" for="share-url"><span>${T("Link para compartilhar este recibo", "Share this receipt")}</span>
        <input id="share-url" readonly value="${esc(url.href)}"></label>
      <button type="button" class="btn outline" data-action="share-copy">${T("Copiar link", "Copy link")}</button>
      <span id="share-copy-status" role="status"></span>
    </section>`;
  }

  function renderOptions(q) {
    const cost = q ? totalCost(q) : NaN;
    const ceiling = ui.ceiling.trim() ? parseBRL(ui.ceiling, app.lang) : NaN;
    const inverse = minimumBRLForShares(Number(ui.shares), scenarios[ui.scenario]);
    return `<details class="surface share-inverse" id="share-details">
      <summary>${T("Teto de custo e simulador inverso", "Cost ceiling and reverse simulator")}
        <span id="share-ceiling-status" role="status">${ui.ceiling && !(ceiling >= 0 && ceiling <= 100) ? T("Informe um teto entre 0% e 100%.", "Enter a ceiling between 0% and 100%.") : cost > ceiling ?
        T(`Cuidado: custo de ${percent(cost)} acima do teto de ${percent(ceiling)}.`, `Warning: ${percent(cost)} cost exceeds your ${percent(ceiling)} ceiling.`) : ""}</span>
      </summary>
      <label class="field" for="share-ceiling"><span>${T("Teto de custo total (%)", "Total cost ceiling (%)")}</span>
        <input id="share-ceiling" type="text" inputmode="decimal" autocomplete="off" placeholder="${T("Opcional", "Optional")}" value="${esc(ui.ceiling)}"></label>
      <label class="field" for="share-shares"><span>${T("Quantas cotas inteiras você quer?", "How many whole shares do you want?")}</span>
        <input id="share-shares" type="number" min="1" step="1" value="${esc(ui.shares)}"></label>
      <p role="status">${inverse ? T(`${money(inverse.inputBRL)} necessários · ${usd(inverse.usdForShares)} líquidos · ${usd(inverse.residualUSD)} de saldo residual.`,
        `${money(inverse.inputBRL)} required · ${usd(inverse.usdForShares)} net · ${usd(inverse.residualUSD)} remainder.`) : ui.shares ? T("Informe uma quantidade inteira dentro do limite da simulação.", "Enter a whole share count within the simulation limit.") : ""}</p>
    </details>`;
  }

  function render() {
    const brl = parseBRL(ui.amount, app.lang);
    const quotes = scenarios.map(scenario => tryQuote(brl, scenario));
    const q = quotes[ui.scenario];
    const hidden = investor.get().prefs.private;
    const lines = q && !hidden ? steps(q) : null;
    return `<div class="share-simulator">
      <section class="surface share-input">
        ${hidden ? `<p>${T("Mostre os valores no cabeçalho para usar o simulador.", "Show amounts in the header to use the simulator.")}</p>` : `
        <label class="field" for="share-amount"><span>${T("Quero investir (R$)", "I want to invest (BRL)")}</span>
          <input id="share-amount" type="text" inputmode="decimal" autocomplete="off" value="${esc(ui.amount)}"></label>`}
      </section>
      ${hidden ? "" : `<section class="surface share-comparison"><h2>${T("Compare os cenários", "Compare scenarios")}</h2>
        <div class="share-scenarios" role="group" aria-label="${T("Cenários de câmbio", "FX scenarios")}">${scenarios.map(({ id, quote }, index) =>
          `<button type="button" data-share-scenario="${index}" aria-pressed="${index === ui.scenario}"><b>${T("Cenário", "Scenario")} ${id}</b>
            <span>${money(quote / 100)} / USD</span>
            <span>${index === 2 ? T("Sem tarifa fixa", "No fixed fee") : T(`${usd(FEE_SCHEDULE.structureFeeUSDCents / 100)} de tarifa fixa`, `${usd(FEE_SCHEDULE.structureFeeUSDCents / 100)} fixed fee`)}</span>
            <strong>${quotes[index] ? T(`${count(quotes[index].shares)} cotas`, `${count(quotes[index].shares)} shares`) : "—"}</strong></button>`).join("")}</div>
      </section>
      ${renderOptions(q)}
      ${lines ? waterfall(q, lines) + receipt(q, lines) : `<p class="result warn" role="status">${T("Informe um valor em reais que cubra a tarifa do cenário, até R$ 100 milhões.", "Enter an amount in reais that covers this scenario’s fee, up to BRL 100 million.")}</p>`}`}
      ${checklist()}
    </div>`;
  }

  function onInput({ target }) {
    const fields = { "share-amount": "amount", "share-ceiling": "ceiling", "share-shares": "shares" };
    const field = fields[target.id];
    if (!field) return;
    ui[field] = target.value;
    shell();
  }

  async function onClick(element) {
    const { shareScenario, shareStep, action } = element.dataset;
    if (shareScenario !== undefined) ui.scenario = Number(shareScenario);
    else if (shareStep !== undefined) ui.step = Number(shareStep);
    else if (action === "share-copy") {
      const input = $("#share-url");
      try {
        await navigator.clipboard.writeText(input.value);
        const status = $("#share-copy-status");
        if (status) status.textContent = T("Link copiado.", "Link copied.");
      } catch {
        if (!input.isConnected) return;
        input.focus();
        input.select();
        $("#share-copy-status").textContent = T("Link selecionado para copiar.", "Link selected for copying.");
      }
      return;
    } else return;
    shell();
  }

  function contextData() {
    const q = tryQuote(parseBRL(ui.amount, app.lang), scenarios[ui.scenario]);
    return q ? { amount: q.inputBRL, shares: q.shares } : {};
  }

  return { render, openAmount, onInput, onClick, contextData, openScenario(value) {
    const index = scenarios.findIndex(scenario => scenario.id === value);
    if (index >= 0) ui.scenario = index;
  } };
}
