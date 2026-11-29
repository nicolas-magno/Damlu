import { makeStatements, answerStatement } from "../domain.js";

export function createStatementPage({ app, T, fmt, image, heading, esc, shell }) {
  const state = {
    investor: "ana",
    period: "2026-11",
    question: "",
    advisor: false,
    answer: null
  };
  const statements = makeStatements();

  const selectedRow = (id = state.investor) => statements[id].find(r => r.period === state.period);
  const locale = () => app.lang === "pt" ? "pt-BR" : "en-US";
  const month = period => new Intl.DateTimeFormat(locale(), { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(period + "-01T00:00:00Z"));
  const percent = value => new Intl.NumberFormat(locale(), { style: "percent", maximumFractionDigits: 2 }).format(value);

  function narrative(row) {
    const delta = row.closingCents - row.openingCents;
    const change = percent(Math.abs(delta) / row.openingCents);
    const asset = percent(row.assetCents / row.openingCents), fx = percent(row.fxCents / row.openingCents);
    const first = delta < 0 ? T(`Em ${month(row.period)}, seu patrimônio caiu ${change}.`, `In ${month(row.period)}, your balance fell ${change}.`) :
      T(`Em ${month(row.period)}, seu patrimônio cresceu ${change}.`, `In ${month(row.period)}, your balance grew ${change}.`);
    const effects = delta < 0 && row.fxCents < 0 ?
      T(`O câmbio desfavorável respondeu por ${percent(row.fxCents / delta)} da queda líquida.`, `Adverse FX accounted for ${percent(row.fxCents / delta)} of the net decline.`) :
      T(`Sobre o saldo inicial, o efeito do ativo foi ${asset} e o do câmbio foi ${fx}.`, `Relative to the opening balance, the asset effect was ${asset} and FX contributed ${fx}.`);
    return [first, effects, T(`As taxas somaram ${fmt(row.feeCents / 100)}.`, `Fees totaled ${fmt(row.feeCents / 100)}.`)].join(" ");
  }

  function narrate() {
    window.speechSynthesis?.cancel();
    const message = narrative(selectedRow());
    window.__lina.say("comparando", message, message);
  }

  function advisorPanel() {
    const risks = { ana: T("Conservador", "Conservative"), bruno: T("Moderado", "Moderate"), clara: T("Arrojado", "Aggressive") };
    return `<button class="btn outline" data-action="advisor" aria-expanded="${state.advisor}">${T("Visão do assessor", "Advisor view")}</button>
      ${state.advisor ? `<div class="surface table-wrap"><table class="data-table"><caption>${T("SIMULAÇÃO", "SIMULATION")} · ${month(state.period)}</caption><thead><tr>
      ${[T("Pessoa", "Person"), T("Patrimônio total", "Closing balance"), T("Variação do mês", "Monthly change"), T("Perfil de risco", "Risk profile")].map(label => `<th>${label}</th>`).join("")}</tr></thead>
      <tbody>${Object.keys(statements).map(id => { const r = selectedRow(id); return `<tr><th>${r.investor}</th><td>${fmt(r.closingCents / 100)}</td><td>${fmt((r.closingCents - r.openingCents) / 100)}</td><td>${risks[id]}</td></tr>`; }).join("")}</tbody></table></div>` : ""}`;
  }

  function chart(rows) {
    const parts = [["assetCents", T("Ativo", "Asset")], ["fxCents", T("Câmbio", "FX")], ["feeCents", T("Taxas", "Fees")], ["contributionCents", T("Aportes", "Contributions")]];
    const peak = Math.max(...rows.map(r => parts.reduce((sum, [key]) => sum + Math.abs(r[key]), 0)));
    return `<section class="surface"><h3>${T("Componentes do mês em valores absolutos", "Monthly components by absolute value")}</h3>
      <p>${parts.map(([key,label]) => `<span class="chart-key"><i class="part-${key}"></i>${label}</span>`).join("")}</p>
      <div class="monthly-chart">${rows.map(r => {
        const label = month(r.period) + " · " + parts.map(([key,name]) => name + " " + fmt((key === "feeCents" ? -1 : 1) * r[key] / 100)).join(", ");
        return `<button data-period="${r.period}" aria-pressed="${r.period === state.period}" title="${label}" aria-label="${label}"><span class="bar-stack">${parts.map(([key]) => `<i class="part-${key}" style="height:${100 * Math.abs(r[key]) / peak}%"></i>`).join("")}</span>${r.period.slice(5)}</button>`;
      }).join("")}</div></section>`;
  }

  function render() {
    const rows = statements[state.investor], row = rows.find((r) => r.period === state.period) || rows.at(-1), delta = row.closingCents - row.openingCents;
    const part = [["Ativo", "Asset", row.assetCents, row.sources[1]], ["Câmbio", "FX", row.fxCents, row.sources[2]], ["Aportes", "Contributions", row.contributionCents, row.sources[3]], ["Resgates", "Withdrawals", -row.withdrawalCents, row.sources[4]], ["Taxas", "Fees", -row.feeCents, row.sources[5]]];
    return `${heading(T("EXTRATO", "STATEMENT"), T("Seu dinheiro, em palavras claras.", "Your money, in plain words."), T("Dados fictícios: quanto tenho, o que mudou e por quê. Cada número tem uma origem.", "Fictional data: what I have, what changed, and why. Every number has a source."), "prancheta")}${advisorPanel()}<div class="surface"><div class="grid two"><div class="field"><label for="investor">${T("Perfil fictício", "Fictional profile")}</label><select id="investor">${Object.keys(statements).map((id) => `<option value="${id}" ${id === state.investor ? "selected" : ""}>${statements[id][0].investor}</option>`).join("")}</select></div><div class="field"><label for="period">${T("Mês", "Month")}</label><select id="period">${rows.map((r) => `<option value="${r.period}" ${r.period === state.period ? "selected" : ""}>${r.period}</option>`).join("")}</select></div></div></div>${chart(rows)}<div class="surface"><p>${narrative(row)}</p><button class="btn outline" data-action="listen-month" ${window.speechSynthesis ? "" : "disabled"}>${T("🔊 Ouvir", "🔊 Listen")}</button></div><div class="metric-grid" style="margin:16px 0"><div class="metric"><span>${T("QUANTO TENHO", "WHAT I HAVE")}</span><strong>${fmt(row.closingCents / 100)}</strong><span>${fmt(row.closingUSDCents / 100, "USD")}</span></div><div class="metric"><span>${T("O QUE MUDOU", "WHAT CHANGED")}</span><strong style="color:${delta < 0 ? "#a65447" : "#38725d"}">${delta >= 0 ? "+" : ""}${fmt(delta / 100)}</strong><span>${T("vs. início do mês", "vs. start of month")}</span></div><div class="metric"><span>${T("COTAS", "SHARES")}</span><strong>${row.sharesClosing}</strong><span>${T("fictícias", "fictional")}</span></div><div class="metric"><span>${T("TAXAS DO MÊS", "MONTHLY FEES")}</span><strong>${fmt(row.feeCents / 100)}</strong><span>${row.sources[5]}</span></div></div><div class="split"><div class="surface"><div class="eyebrow">${T("POR QUE MUDOU", "WHY IT CHANGED")}</div><h3>${T("A conta fecha, linha por linha.", "The numbers reconcile, line by line.")}</h3><ul class="line-list"><li><span>${T("Saldo inicial", "Opening balance")}</span><span>${fmt(row.openingCents / 100)}</span></li>${part.map(([pt, en, value, source]) => `<li><span>${T(pt, en)} <button class="source-link" type="button" data-source="${source}">${source}</button></span><span style="color:${value < 0 ? "#a65447" : "inherit"}">${value === 0 ? fmt(0) : value > 0 ? "+" + fmt(value / 100) : fmt(value / 100)}</span></li>`).join("")}<li><b>${T("Saldo final", "Closing balance")}</b><b>${fmt(row.closingCents / 100)}</b></li></ul><div class="result"><strong>${delta >= 0 ? T("Mês positivo", "Positive month") : T("Mês negativo", "Negative month")}</strong><p style="margin:4px 0 0">${T("Aportes e resgates alteram o saldo; não são rendimento. Ativo, câmbio e taxas explicam a variação descontados os fluxos.", "Contributions and withdrawals change the balance; they are not returns. Asset, FX and fees explain the cash-flow-adjusted change.")}</p></div></div><div class="surface"><div class="lina-panel"><img src="${image("comparando")}" alt="Lina"><div><b>${T("Pergunte ao extrato", "Ask the statement")}</b><p class="tiny">${T("Respostas calculadas dos dados. Se faltar informação, eu digo.", "Answers calculated from data. If information is missing, I say so.")}</p></div></div><form class="chat-form" id="statement-chat"><input name="question" placeholder="${T("Quanto rendeu este ano?", "How much did I earn this year?")}" aria-label="${T("Pergunta ao extrato", "Question about statement")}" value="${esc(state.question)}"><button class="btn" type="submit">→</button></form><div class="badge-list" style="margin-top:10px"><button class="tab" data-ask="${T("Quanto rendeu este ano?", "How much did I earn this year?")}">${T("Rendimento anual", "Annual performance")}</button><button class="tab" data-ask="${T("Quanto paguei de taxa?", "How much did I pay in fees?")}">${T("Taxas", "Fees")}</button></div>${state.answer ? `<div class="result ${state.answer.kind === "insufficient" ? "warn" : ""}" role="status"><p>${esc(state.answer.text)}</p>${state.answer.sources.length ? `<details><summary>${T("Ver linhas de origem", "See source lines")} (${state.answer.sources.length})</summary><div class="source" style="max-height:115px;overflow:auto">${esc(state.answer.sources.join(" · "))}</div></details>` : ""}</div>` : ""}</div></div><div class="section-heading"><h2>${T("12 meses, três perfis", "12 months, three profiles")}</h2></div><div class="surface table-wrap"><table class="data-table"><thead><tr><th>${T("Mês", "Month")}</th><th>${T("Inicial", "Opening")}</th><th>${T("Ativo", "Asset")}</th><th>${T("Câmbio", "FX")}</th><th>${T("Taxas", "Fees")}</th><th>${T("Final", "Closing")}</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${r.period}</td><td>${fmt(r.openingCents / 100)}</td><td>${fmt(r.assetCents / 100)}</td><td>${fmt(r.fxCents / 100)}</td><td>${fmt(r.feeCents / 100)}</td><td><b>${fmt(r.closingCents / 100)}</b></td></tr>`).join("")}</tbody></table></div><div class="section-heading"><h2>${T("Origem dos números deste mês", "Source lines for this month")}</h2></div><div class="surface table-wrap"><table class="data-table"><thead><tr><th>ID</th><th>${T("Cálculo", "Calculation")}</th><th>${T("Valor BRL", "BRL value")}</th></tr></thead><tbody>${[[row.sources[0], T("Saldo inicial", "Opening balance"), row.openingCents], [row.sources[1], T("Efeito do ativo", "Asset effect"), row.assetCents], [row.sources[2], T("Efeito do câmbio", "FX effect"), row.fxCents], [row.sources[3], T("Aporte", "Contribution"), row.contributionCents], [row.sources[4], T("Resgate", "Withdrawal"), -row.withdrawalCents], [row.sources[5], T("Taxa", "Fee"), -row.feeCents]].map(([id, label, cents]) => `<tr id="src-${id}"><td class="source">${id}</td><td>${label}</td><td>${fmt(cents / 100)}</td></tr>`).join("")}</tbody></table></div>`;
  }

  function onClick(el) {
    if (el.dataset.action === "advisor") { state.advisor = !state.advisor; shell(); return; }
    if (el.dataset.period) { state.period = el.dataset.period; state.answer = null; shell(); narrate(); return; }
    if (el.dataset.action === "listen-month" && window.speechSynthesis) {
      window.speechSynthesis.cancel();
      const speech = new SpeechSynthesisUtterance(narrative(selectedRow()));
      speech.lang = locale();
      window.speechSynthesis.speak(speech);
      return;
    }
    if (el.dataset.source) {
      document.getElementById("src-" + el.dataset.source)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    if (el.dataset.ask) {
      state.question = el.dataset.ask;
      state.answer = answerStatement(statements[state.investor], state.question, app.lang);
      shell();
      return;
    }
  }

  function onChange(e) {
    if (e.target.id === "investor") {
      state.investor = e.target.value;
      state.answer = null;
      shell();
      narrate();
    }
    if (e.target.id === "period") {
      state.period = e.target.value;
      state.answer = null;
      shell();
      narrate();
    }
  }

  function onSubmit(e) {
    if (e.target.id === "statement-chat") {
      e.preventDefault();
      state.question = e.target.elements.question.value.trim();
      if (!state.question) return;
      state.answer = answerStatement(statements[state.investor], state.question, app.lang);
      shell();
    }
  }

  function latestStatement() {
    return statements[state.investor].at(-1);
  }
  return { render, onEnter: narrate, onClick, onChange, onSubmit, latestStatement };
}
