import { coachExercise, coachText } from "../learning-coach-content.js";
import { numericTopics, learningCalculation } from "../learning-calculations.js";
import { practiceQuestion } from "../learning-context.js";

const linaHeading = T => `<div class="learn-lina-feedback-heading"><img src="./assets/lina-rosto.webp" alt="" width="40" height="40"><h2>${T("A Lina comenta", "Lina's feedback")}</h2></div>`;

function calculations(state, { T, esc, lang }) {
  const { values, topic, numericFeedback } = state;
  const money = (value, currency = "BRL") => new Intl.NumberFormat(lang === "en" ? "en-US" : "pt-BR", { style: "currency", currency }).format(value);
  const number = (name, label, min, max) => `<label class="field">${label}<input type="number" id="lab-${name}" data-lab-value="${name}" min="${min}" max="${max}" step="${name === "change" ? "1" : ".01"}" value="${values[name]}"></label>`;
  const fx = `<label class="field">${T("Reais por dólar", "Reais per dollar")}<select id="lab-quote" data-lab-value="quote">${[450, 500, 550, 600].map(value => `<option value="${value}" ${value === values.quote ? "selected" : ""}>${money(value / 100)}</option>`).join("")}</select></label>`;
  const controls = topic === "cota" ? number("amount", T("Aporte em reais", "Contribution in reais"), 500, 20000) + fx +
    `<label class="check"><input type="checkbox" id="lab-waive" data-lab-value="waive" ${values.waive ? "checked" : ""}>${T("Comparar sem tarifa fixa", "Compare without the fixed fee")}</label>`
    : topic === "budget" ? number("amount", T("Entradas", "Income"), 10, 1000) + number("expense", T("Despesas", "Expenses"), 0, 1500)
      : number("change", T("Variação do ativo em dólares (%)", "Asset change in dollars (%)"), -30, 30) + fx;
  const question = practiceQuestion(topic, "calculation", lang);
  let explanation = "";
  if (numericFeedback) {
    const calculation = learningCalculation(topic, values), q = calculation.result;
    explanation = topic === "cota" ? T(`IOF: ${money(q.iofBRL)}. Câmbio com spread: ${money(q.effectiveQuoteBRL)} por dólar. Após a tarifa de ${money(q.feeUSD, "USD")}, restam ${money(q.usdForShares, "USD")}. Dividindo por ${money(q.sharePriceUSD, "USD")}: ${q.shares} cotas e ${money(q.residualUSD, "USD")} em saldo.`,
      `IOF: ${money(q.iofBRL)}. Rate with spread: ${money(q.effectiveQuoteBRL)} per dollar. After the ${money(q.feeUSD, "USD")} fee, ${money(q.usdForShares, "USD")} remains. Dividing by ${money(q.sharePriceUSD, "USD")}: ${q.shares} shares and ${money(q.residualUSD, "USD")} cash.`)
      : topic === "budget" ? `${money(values.amount)} − ${money(values.expense)} = ${money(calculation.answer)}.`
        : `${money(100, "USD")} × (1 + ${values.change}/100) = ${money(calculation.dollars, "USD")}; × ${money(values.quote / 100)} = ${money(calculation.answer)}. ${T("O resultado combina ativo e câmbio.", "The result combines asset and FX changes.")}`;
  }
  return `<p>${T("Mude os valores, faça uma previsão e depois confira a conta.", "Change the values, predict the result, then check the calculation.")}</p>
    ${topic === "cota" ? `<p class="trail-note">${T("IOF de 1%, spread de 2%, tarifa de US$ 10 e cota de US$ 10, conforme o cenário do simulador.", "1% IOF, 2% spread, $10 fee and $10 share price, matching the simulator scenario.")}</p>` : ""}
    <div class="learn-lab-inputs">${controls}</div><label class="field">${question}<input id="learning-prediction" type="number" step="${topic === "cota" ? "1" : ".01"}" value="${esc(state.prediction)}"></label>
    <div class="button-row"><button class="btn" data-action="lab-check-number" ${state.loading ? "disabled" : ""}>${T("Conferir cálculo", "Check calculation")}</button><button class="btn outline" data-action="lab-next-number">${T("Outro cenário", "Another scenario")}</button></div>
    ${numericFeedback ? `<div class="trail-feedback ${numericFeedback.correct ? "correct" : "needs-work"}" role="status" aria-busy="${state.loading}" tabindex="-1" id="learning-lab-feedback">${linaHeading(T)}<strong>${numericFeedback.correct ? T("Sua previsão confere.", "Your prediction matches.") : T("Vamos conferir a conta.", "Let's check the calculation.")}</strong>
      ${numericFeedback.summary ? `<p class="learn-lina-comment">${esc(numericFeedback.summary)}</p>` : ""}
      ${numericFeedback.error ? `<p role="alert">${esc(numericFeedback.error)}</p><button class="learn-text-button" data-action="lab-retry-number">${T("Pedir comentário da Lina", "Ask Lina for feedback")}</button>` : ""}
      <details><summary>${T("Ver a conta, etapa por etapa", "See the calculation, step by step")}</summary><p>${explanation}</p></details></div>` : ""}`;
}

function explanation(state, { T, esc }) {
  return `<p>${T("Use suas palavras. A Lina avalia o raciocínio, mesmo que você escreva de outro jeito.", "Use your own words. Lina assesses your reasoning, even when you phrase it differently.")}</p>
    <div class="field"><label for="learning-explanation">${T("Sua explicação", "Your explanation")}</label><textarea id="learning-explanation" rows="5" maxlength="1200" ${state.loading ? "disabled" : ""}>${esc(state.answer)}</textarea></div>
    ${state.result ? `<div class="field"><label for="learning-appeal">${T("Quer explicar por que discorda da correção?", "Want to explain why you disagree with the feedback?")}</label><textarea id="learning-appeal" rows="2" maxlength="400" ${state.loading ? "disabled" : ""}>${esc(state.appeal)}</textarea></div>` : ""}
    <div class="button-row"><button class="btn" data-action="lab-assess-text" ${state.loading ? "disabled" : ""}>${state.result ? T("Reavaliar minha explicação", "Reassess my explanation") : T("Avaliar minha explicação", "Assess my explanation")}</button>
    <button class="btn outline" data-action="lab-next-explanation" ${state.loading ? "disabled" : ""}>${T("Outra situação", "Another situation")}</button></div>`;
}

export function renderLearningLab(state, { T, esc, lang }) {
  const topic = coachExercise(state.topic, state.variant);
  const modes = [...(numericTopics.includes(state.topic) ? [["numbers", T("Explorar e calcular", "Explore and calculate")]] : []),
    ["explain", T("Explicar com minhas palavras", "Explain in my own words")]];
  return `<div class="learn-lesson-screen learn-lab"><button class="learn-text-button" data-action="lab-close"><span aria-hidden="true">←</span> ${state.fromLesson ? T("Voltar à lição", "Back to lesson") : T("Voltar à trilha", "Back to path")}</button>
    <section class="surface trail-lesson"><h1 id="learning-lab-title" tabindex="-1">${T(...topic.title)}</h1>
      <div class="learn-lab-modes" role="group" aria-label="${T("Como praticar", "How to practice")}">${modes.map(([id, name]) => `<button class="tab" aria-pressed="${state.mode === id}" data-action="lab-mode" data-mode="${id}">${name}</button>`).join("")}</div>
      ${state.mode === "numbers" ? calculations(state, { T, esc, lang }) : `<h2>${T(...topic.question)}</h2>${explanation(state, { T, esc })}`}
      ${state.loading ? `<p role="status">${T("Lina está avaliando seu raciocínio…", "Lina is assessing your reasoning…")}</p>` : ""}
      ${state.error ? `<p role="alert">${esc(state.error)}</p>` : ""}
      ${state.result ? `<section class="trail-feedback" role="status" tabindex="-1" id="learning-lab-feedback">${linaHeading(T)}
        ${state.answer !== state.assessmentAnswer ? `<p>${T("Você alterou sua explicação. Avalie novamente para receber um novo comentário.", "You changed your explanation. Assess it again for new feedback.")}</p>` : ""}
        <p class="trail-note">${T("A resposta que avaliei", "The answer I assessed")}</p><blockquote>${esc(state.assessmentAnswer)}</blockquote><p class="learn-lina-comment">${esc(state.result.summary)}</p>
        <details><summary>${T("Ver os critérios da avaliação", "See the assessment criteria")}</summary><ul>${state.result.criteria.map((correct, index) => `<li><strong>${correct ? T("Demonstrou", "Demonstrated") : T("Para reforçar", "To strengthen")}: ${esc(coachText(topic.criteria[index], lang))}</strong><p>${esc(state.result.feedback[index])}</p></li>`).join("")}</ul></details>
        <p>${T("Esse retorno não altera o resultado do quiz nem concede XP.", "This feedback does not change the quiz result or award XP.")}</p></section>` : ""}
      <details class="learn-lab-rubric"><summary>${T("O que a Lina vai observar", "What Lina will look for")}</summary><ul>${topic.criteria.map(pair => `<li>${esc(T(...pair))}</li>`).join("")}</ul></details>
      <button class="learn-text-button" data-action="lab-help">${T("Ver um exemplo resolvido", "See a worked example")}</button>
      ${state.exampleVisible ? `<p class="learn-memory-card">${esc(T(...topic.example))}</p>` : ""}
      ${state.helped ? `<p class="trail-note">${T("Treino com ajuda. Tente um novo exemplo depois para demonstrar compreensão sem apoio.", "Assisted practice. Try a new example later to demonstrate understanding without support.")}</p>` : ""}
    </section></div>`;
}
