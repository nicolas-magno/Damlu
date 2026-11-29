import { simulate, FEE_SCHEDULE } from "../domain.js";
import { mountLinaGuide } from "../lina-guide.js";

export function createSimulationPage({ app, $, T, fmt, nfmt, heading, esc, toast, shell }) {
  const state = {
    amount: 10200,
    scenario: "500",
    sim: null,
    chat: []
  };
  let linaGuide = null;
  let fxGuideOpen = false;

  function receiptRows(s) {
    return [
      ["input", T("Aporte", "Contribution"), fmt(s.inputBRL), T("Eu começo pelo valor fictício em reais.", "I start with the fictional amount in BRL.")],
      ["iof", "IOF (1%)", fmt(s.iofBRL), T("O IOF é um imposto federal sobre operações financeiras. Nesta simulação fictícia, usamos 1% como exemplo didático.", "IOF is a Brazilian financial transactions tax. I use 1% as a fictional example.")],
      ["after", T("Saldo após IOF", "After IOF"), fmt(s.afterIofBRL), T("Eu desconto o IOF antes de converter o saldo.", "I subtract IOF before converting the balance.")],
      ["base", T("Cotação base", "Base quote"), fmt(s.quoteBRL) + "/USD", T("Eu uso a cotação fictícia do cenário antes do spread.", "I use the fictional scenario rate before the spread.")],
      ["spread", T("Spread (2%) · câmbio efetivo", "Spread (2%) · effective FX"), fmt(s.effectiveQuoteBRL) + "/USD", T("O spread é a diferença entre a cotação de tela e a cotação efetiva. Ele remunera a corretora de câmbio.", "The spread is the difference between the displayed and effective rates. It compensates the FX broker.")],
      ["converted", T("Dólares convertidos", "Converted dollars"), fmt(s.usdBeforeFee, "USD"), T("Eu divido os reais após IOF pela cotação efetiva.", "I divide BRL after IOF by the effective rate.")],
      ["fee", T("Taxa fixa", "Fixed fee"), fmt(s.feeUSD, "USD"), T("Essa tarifa cobre custos operacionais da estrutura. Ela é descontada em dólar antes de calcular as cotas.", "This fee covers operating costs. I deduct it in USD before calculating shares.")],
      ["available", T("Disponível para cotas", "Available for shares"), fmt(s.usdForShares, "USD"), T("Eu uso o valor em dólares depois da tarifa.", "I use the dollar amount left after the fee.")],
      ["price", T("Preço por cota", "Share price"), fmt(s.sharePriceUSD, "USD"), T("Eu uso o preço fixo da cota neste cenário.", "I use the fixed share price in this scenario.")],
      ["shares", T("Cotas inteiras", "Whole shares"), nfmt(s.shares), T("Eu arredondo a quantidade de cotas para baixo.", "I round the number of shares down.")],
      ["residual", T("Arredondamento · residual", "Rounding · residual"), fmt(s.residualUSD, "USD"), T("As cotas são inteiras. O saldo residual fica registrado como pendente ou é devolvido conforme o regulamento.", "Shares are whole units. The remaining balance is recorded as pending or returned under the rules.")]
    ];
  }

  function explain(key) {
    const row = receiptRows(state.sim).find(([id]) => id === key);
    if (row) window.__lina.say("explicando", row[3], row[3]);
    if (key === "spread") linaGuide?.activate();
  }

  function receipt(s) {
    return receiptRows(s).map(([id, label, value]) => `<li ${id === "base" ? 'id="fx-base-row"' : id === "spread" ? 'id="fx-effective-row"' : ""}>
      <span>${label} <button type="button" class="fx-explain-button" data-explain="${id}" aria-label="${T("Explicar", "Explain")} ${label}">?</button></span>
      <span>${value}</span>${id === "spread" ? '<div id="fx-guide-dock" hidden></div>' : ""}</li>`).join("");
  }

  function render() {
    let s = state.sim;
    let comparisons = [];
    try {
      comparisons = [simulate(state.amount, 500), simulate(state.amount, 550), simulate(state.amount, 500, true)];
    } catch {
    }
    return `${heading(T("SIMULADOR", "SIMULATOR"), T("Cada etapa. Sem letras miúdas.", "Every step. No fine print."), T("Informe um valor fictício em reais e acompanhe câmbio, IOF, spread, tarifa e cotas.", "Enter a fictional BRL amount and see FX, IOF, spread, fee and shares."), "cofrinho")}<div class="split"><div class="surface"><div class="eyebrow">${T("SEU APORTE FICTÍCIO", "YOUR FICTIONAL CONTRIBUTION")}</div><div class="field"><label for="amount">${T("Quanto quero investir? R$", "How much do I want to invest? BRL")}</label><input id="amount" type="number" min="1" max="100000000" step="0.01" value="${esc(state.amount)}" inputmode="decimal"></div><details><summary>${T("⚙ Ver detalhes do cenário", "⚙ View scenario details")}</summary><div class="field"><label for="quote">${T("Cenário de câmbio fictício", "Fictional FX scenario")}</label><select id="quote"><option value="500" ${state.scenario === "500" ? "selected" : ""}>A · R$ 5,00 / USD</option><option value="550" ${state.scenario === "550" ? "selected" : ""}>B · R$ 5,50 / USD</option><option value="no-fee" ${state.scenario === "no-fee" ? "selected" : ""}>${T("Sem taxa fixa (simulação)", "No fixed fee (simulation)")} · R$ 5,00 / USD</option></select></div></details><button class="btn" data-action="simulate">${T("Calcular caminho do dinheiro", "Calculate money path")} ↗</button>${s ? `<div class="flow-steps"><div class="flow-step"><b>${fmt(s.inputBRL)}</b><small>${T("Aporte", "Contribution")}</small></div><div class="flow-step"><b>${fmt(s.afterIofBRL)}</b><small>${T("Após IOF", "After IOF")}</small></div><div class="flow-step"><b>${fmt(s.usdBeforeFee, "USD")}</b><small>${T("Após câmbio", "After FX")}</small></div><div class="flow-step"><b>${nfmt(s.shares)} ${T("cotas", "shares")}</b><small>${T("Resultado", "Result")}</small></div></div><h3>${T("Seu recibo explicado", "Your explained receipt")}</h3><ul class="line-list">${receipt(s)}</ul><div class="result"><strong>${nfmt(s.shares)} ${T("cotas fictícias", "fictional shares")}</strong><div class="tiny">${T("Versão dos parâmetros", "Parameter version")}: ${s.feeScheduleVersion} · ${T("Cálculo reproduzível", "Reproducible calculation")}</div><button class="btn outline" data-action="share-receipt">${T("Compartilhar recibo", "Share receipt")}</button></div>` : ""}</div><div><div class="surface"><h3>${T("Parâmetros da demonstração", "Demo parameters")}</h3><ul class="line-list"><li><span>IOF</span><span>1% BRL</span></li><li><span>Spread</span><span>2% ${T("sobre a cotação", "on quote")}</span></li><li><span>${T("Tarifa fixa", "Fixed fee")}</span><span>${state.scenario === "no-fee" ? "US$ 0" : "US$ 10"}</span></li><li><span>${T("Preço da cota", "Share price")}</span><span>US$ 10</span></li></ul><p class="tiny">${T("IOF arredondado ao centavo; USD truncado ao centavo; cotas inteiras; residual em USD. Nenhuma cotação real é consultada.", "IOF rounded to cents; USD truncated to cents; whole shares; USD residual. No live exchange rate is used.")}</p><p><a href="./fixtures/tabela-cambio-custos.md" target="_blank" rel="noopener">${T("Tabela e memória de cálculo", "Rates and calculation method")}</a> · <a href="./fixtures/kyc-ficticio.md" target="_blank" rel="noopener">${T("Documentos e checklist KYC", "KYC documents and checklist")}</a></p>${comparisons.length ? `<h3>${T("Compare os cenários", "Compare scenarios")}</h3><div class="grid two">${comparisons.map((c, i) => `<div class="metric"><span>${T("Cenário", "Scenario")} ${["A", "B", T("Sem taxa fixa (simulação)", "No fixed fee (simulation)")][i]} · ${fmt(c.quoteBRL)}/USD</span><strong>${c.shares} ${T("cotas", "shares")}</strong><span>${fmt(c.usdBeforeFee, "USD")} ${T("convertidos", "converted")}</span></div>`).join("")}</div>` : ""}</div><div class="surface" style="margin-top:16px"><div class="lina-panel"><div id="lina-guide-home"></div><div><b>${T("Pergunte à Lina", "Ask Lina")}</b><p class="tiny">${T("Ela explica o recibo. Perguntas sobre extrato estão na área Extrato.", "She explains the receipt. Statement questions are in the Statement area.")}</p></div></div><div class="chat">${state.chat.map((m) => `<div class="bubble ${m.role === "me" ? "me" : ""}">${esc(m.text)}</div>`).join("")}</div><form class="chat-form" id="receipt-chat"><input name="question" placeholder="${T("Ex.: Por que recebi menos cotas?", "E.g. Why did I get fewer shares?")}" aria-label="${T("Pergunta sobre recibo", "Receipt question")}"><button class="btn" type="submit">→</button></form></div></div></div>`;
  }

  function askReceipt(q) {
    const lower = q.toLowerCase();
    const s = state.sim;
    if (!s) return T("Calcule uma simulação primeiro para eu explicar o recibo.", "Run a simulation first so I can explain the receipt.");
    if (/iof/.test(lower)) return T(`O IOF fictício de 1% foi ${fmt(s.iofBRL)} sobre o aporte.`, `The fictional 1% IOF was ${fmt(s.iofBRL)} on the contribution.`);
    if (/spread|câmbio|cambio|exchange|d[oó]lar|dollar/.test(lower)) return T(`A cotação de ${fmt(s.quoteBRL)} recebeu spread fictício de 2%, chegando a ${fmt(s.effectiveQuoteBRL)} por dólar.`, `The ${fmt(s.quoteBRL)} quote has a fictional 2% spread, resulting in ${fmt(s.effectiveQuoteBRL)} per dollar.`);
    if (/taxa|fee|cost|custo/.test(lower)) return T(`Além do IOF, a tarifa fictícia da estrutura foi ${fmt(s.feeUSD, "USD")}.`, `Besides IOF, the fictional structure fee was ${fmt(s.feeUSD, "USD")}.`);
    if (/cota|share|less|menos/.test(lower)) return T(`Depois dos custos, ${fmt(s.usdForShares, "USD")} compram ${s.shares} cotas inteiras a ${fmt(s.sharePriceUSD, "USD")}. Residual: ${fmt(s.residualUSD, "USD")}.`, `After costs, ${fmt(s.usdForShares, "USD")} buys ${s.shares} whole shares at ${fmt(s.sharePriceUSD, "USD")}. Residual: ${fmt(s.residualUSD, "USD")}.`);
    return T("Posso explicar IOF, spread, taxa e quantidade de cotas deste recibo.", "I can explain IOF, spread, fees and share quantity in this receipt.");
  }

  function onClick(el) {
    const action = el.dataset.action;
    if (el.dataset.explain) { explain(el.dataset.explain); return; }
    if (action === "share-receipt") {
      const text = [T("RECIBO FICTÍCIO", "FICTIONAL RECEIPT") + " · " + state.sim.feeScheduleVersion,
        ...receiptRows(state.sim).map(([, label, value]) => label + ": " + value)].join("\n");
      if (!navigator.clipboard) toast(T("Cópia indisponível.", "Copy unavailable."));
      else navigator.clipboard.writeText(text).then(() => toast(T("Recibo copiado.", "Receipt copied.")), () => toast(T("Cópia indisponível.", "Copy unavailable.")));
      return;
    }
    if (action === "simulate") {
      try {
        state.amount = Number($("#amount").value);
        const scenario = $("#quote").value;
        state.sim = simulate(state.amount, scenario === "550" ? 550 : 500, scenario === "no-fee");
        state.scenario = scenario;
        fxGuideOpen = false;
        shell();
      } catch {
        toast(T("Informe um aporte válido acima da tarifa fixa.", "Enter a valid contribution above the fixed fee."));
      }
      return;
    }
  }

  function onSubmit(e) {
    if (e.target.id === "receipt-chat") {
      e.preventDefault();
      const q = e.target.elements.question.value.trim();
      if (!q) return;
      const explainFx = /spread|câmbio|cambio|exchange|d[oó]lar|dollar|fx/i.test(q) && !!state.sim;
      state.chat.push({ role: "me", text: q }, { role: "lina", text: askReceipt(q) });
      shell();
      if (explainFx) explain("spread");
    }
  }
  function beforeRender() {
    linaGuide?.dispose();
    linaGuide = null;
    if (app.page !== "simulation") fxGuideOpen = false;
  }
  function afterRender() {
    if (!state.sim) return;
    linaGuide = mountLinaGuide({
      result: state.sim,
      spreadBps: FEE_SCHEDULE.spreadBps,
      lang: app.lang,
      format: fmt,
      active: fxGuideOpen,
      onActiveChange: value => { fxGuideOpen = value; }
    });
  }
  function contextData() {
    const result = state.sim;
    return result ? { amount: result.inputBRL, shares: result.shares } : {};
  }

  return { render, onClick, onSubmit, beforeRender, afterRender, contextData };
}
