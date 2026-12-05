import { coachTopics } from "../learning-coach-content.js";
import { skillProgress, nextSkill } from "../learning-skills.js";
import { numericTopics, learningCalculation, gradePrediction } from "../learning-calculations.js";
import { renderLearningLab } from "./learning-lab-view.js";
import { learningContext, learningContextPrompt } from "../learning-context.js";

export function createLearningLab({ app, trail, $, T, esc, shell, stopVoice }) {
  let state = null, generation = 0, scenario = 0;
  const seen = new Set();
  const statuses = () => ({ unseen: T("Ainda sem evidência", "No evidence yet"), developing: T("Em desenvolvimento", "Developing"),
    review: T("Reforçar", "Needs practice"), demonstrated: T("Demonstrada sem ajuda", "Demonstrated independently"), retained: T("Retida após revisão", "Retained after review") });
  function redraw(target) {
    shell(); $(target)?.focus({ preventScroll: true });
    if (target === "#learning-lab-title") { window.scrollTo({ top: 0, behavior: "instant" }); $("#investor-main")?.scrollTo({ top: 0 }); }
    if (target === "#learning-lab-feedback") $(target)?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }
  function clear() { generation++; state = null; stopVoice(); }
  function open(topic, fromLesson = false) {
    if (!Object.hasOwn(coachTopics, topic) || !trail.get().placement) return;
    clear();
    state = { topic, variant: 0, fromLesson, mode: numericTopics.includes(topic) ? "numbers" : "explain", helped: false, exampleVisible: false,
      values: { amount: topic === "budget" ? 100 : 10200, expense: 70, quote: 500, change: 10, waive: false },
      prediction: "", answer: "", assessmentAnswer: "", appeal: "", result: null, numericFeedback: null, loading: false, error: "" };
    redraw("#learning-lab-title");
  }
  function record(kind, exercise, criteria, assisted) {
    trail.recordPractice({ id: crypto.randomUUID(), topic: state.topic, kind, exercise, criteria, assisted, at: new Date().toISOString() });
  }
  async function requestAssessment(input) {
    const response = await fetch("/api/learning/assess", { method: "POST", credentials: "same-origin",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify(input), signal: AbortSignal.timeout(30000) });
    const result = await response.json();
    if (!response.ok || !["deepseek", "groq"].includes(result.source)) throw Error(response.status === 401
      ? T("Entre novamente na conta para avaliar sua resposta.", "Sign in again to assess your answer.")
      : T("A Lina não conseguiu avaliar agora. Sua resposta continua na tela; tente novamente.", "Lina could not assess this now. Your answer stays on screen; try again."));
    return result;
  }
  async function assess() {
    if (!state || state.loading) return;
    const answer = state.answer;
    if (!answer.trim()) { state.error = T("Primeiro envie sua explicação.", "First provide your explanation."); redraw(); return; }
    const current = state, turn = ++generation, assisted = state.helped || Boolean(state.result);
    const input = { topic: state.topic, variant: state.variant, locale: app.lang, answer, ...(state.appeal ? { appeal: state.appeal } : {}) };
    state.loading = true; state.error = ""; redraw();
    try {
      const result = await requestAssessment(input);
      if (turn !== generation || state !== current) return;
      state.result = result; state.assessmentAnswer = answer;
      record("explanation", `${state.topic}-explanation-v1-${state.variant}`, [...result.criteria, null], assisted);
    } catch (error) {
      if (turn === generation) state.error = error.name === "TimeoutError" ? T("A avaliação demorou. Sua explicação foi mantida; tente novamente.", "Assessment timed out. Your explanation was kept; try again.")
        : error.name === "TypeError" ? T("Sem conexão para avaliar. Sua explicação foi mantida; tente novamente.", "No connection for assessment. Your explanation was kept; try again.") : error.message;
    } finally { if (turn === generation) { state.loading = false; redraw("#learning-lab-feedback"); } }
  }
  function checkNumber() {
    if (!state || state.mode !== "numbers" || state.loading) return;
    const prediction = Number(state.prediction);
    if (!state.prediction.trim() || !Number.isFinite(prediction)) {
      state.error = T("Escreva sua previsão antes de conferir.", "Enter your prediction before checking."); redraw(); return;
    }
    const calculation = learningCalculation(state.topic, state.values);
    const correct = gradePrediction(state.topic, prediction, calculation.answer);
    const assisted = state.helped || seen.has(calculation.key);
    record("calculation", calculation.key, [null, null, correct], assisted);
    seen.add(calculation.key); state.numericFeedback = { correct, answer: state.prediction }; state.error = "";
    void commentNumber();
  }
  async function commentNumber() {
    if (!state?.numericFeedback || state.loading) return;
    const current = state, feedback = state.numericFeedback, turn = ++generation;
    state.loading = true; feedback.error = "";
    redraw("#learning-lab-feedback");
    try {
      const result = await requestAssessment({ kind: "calculation", topic: state.topic, variant: state.variant,
        locale: app.lang, values: { ...state.values }, answer: feedback.answer });
      if (turn === generation && state === current) feedback.summary = result.summary;
    } catch {
      if (turn === generation) feedback.error = T("O cálculo foi conferido, mas a Lina não conseguiu comentar sua previsão agora.", "The calculation was checked, but Lina could not comment on your prediction right now.");
    } finally { if (turn === generation) { state.loading = false; redraw("#learning-lab-feedback"); } }
  }
  function onClick(el) {
    const action = el.dataset.action;
    if (action === "open-learning-lab") { open(el.dataset.topic, Boolean(el.closest(".learn-session"))); return true; }
    if (!state || !action?.startsWith("lab-")) return false;
    if (action === "lab-close") { const fromLesson = state.fromLesson; clear(); redraw(fromLesson ? "#education-lesson-title" : "#learn-map-title"); }
    if (action === "lab-mode" && ["numbers", "explain"].includes(el.dataset.mode)) {
      generation++; stopVoice();
      state.mode = el.dataset.mode; state.result = null; state.numericFeedback = null; state.loading = false; state.error = ""; redraw("#learning-lab-title");
    }
    if (action === "lab-help") { state.helped = true; state.exampleVisible = true; redraw(); }
    if (action === "lab-next-explanation" && !state.loading) {
      state.variant = 1 - state.variant; state.answer = state.appeal = ""; state.result = null; state.helped = false; state.exampleVisible = false; state.error = ""; redraw("#learning-lab-title");
    }
    if (action === "lab-check-number") checkNumber();
    if (action === "lab-next-number") {
      generation++; state.loading = false;
      scenario++;
      state.values = { ...state.values, amount: state.topic === "budget" ? 100 + 25 * (scenario % 8) : 2000 + 1300 * (scenario % 10),
        expense: 70 + 35 * (scenario % 7), quote: [450, 500, 550, 600][scenario % 4], change: [10, -5, 20, -10][scenario % 4] };
      state.prediction = ""; state.numericFeedback = null; state.helped = false; state.exampleVisible = false; state.error = ""; redraw();
    }
    if (action === "lab-assess-text") void assess();
    if (action === "lab-retry-number") void commentNumber();
    return true;
  }
  function onInput(event) {
    if (!state) return;
    const fields = { "learning-prediction": "prediction", "learning-explanation": "answer", "learning-appeal": "appeal" };
    if (fields[event.target.id]) {
      const wasStale = state.result && state.answer !== state.assessmentAnswer;
      state[fields[event.target.id]] = event.target.value;
      if (event.target.id === "learning-prediction" && state.numericFeedback) {
        generation++; state.loading = false; state.numericFeedback = null; redraw();
      } else if (state.result && wasStale !== (state.answer !== state.assessmentAnswer)) redraw();
    }
  }
  function onChange(event) {
    if (!state || !event.target.dataset.labValue) return false;
    const name = event.target.dataset.labValue;
    const next = { ...state.values, [name]: name === "waive" ? event.target.checked : Number(event.target.value) };
    try { learningCalculation(state.topic, next); generation++; state.loading = false; state.values = next; state.numericFeedback = null; state.prediction = ""; state.error = ""; }
    catch { state.error = T("Confira os limites indicados nos campos.", "Check the limits shown on the fields."); }
    redraw(); return true;
  }
  function recommendation() {
    const next = nextSkill(trail.get());
    if (!next) return "";
    const title = T(...next.label);
    return `<section class="learn-adaptive" aria-labelledby="learning-next-skill"><div><h2 id="learning-next-skill">${T("Seu próximo treino", "Your next practice")}</h2>
      <p><strong>${esc(title)}</strong> · ${statuses()[next.status]}</p><p>${next.status === "review" ? T("Retome este ponto com um exemplo antes de tentar de novo sem ajuda.", "Revisit this point with an example before trying independently.") : T("Aplique o conceito em uma situação diferente. Concluir uma lição é um passo; demonstrar compreensão é outro.", "Apply the concept in a different situation. Completing a lesson and demonstrating understanding are separate steps.")}</p></div>
      <button class="btn outline" data-action="open-learning-lab" data-topic="${next.id}">${T("Praticar este ponto", "Practice this skill")}</button></section>`;
  }
  function skills() {
    return `<section class="learn-skill-progress"><h2>${T("Habilidades e evidências", "Skills and evidence")}</h2><p>${T("Duas situações diferentes, respondidas sem ajuda, demonstram a habilidade. A revisão após um intervalo verifica retenção. Conversar não altera XP.", "Two different independently answered situations demonstrate a skill. Delayed review checks retention. Conversation does not change XP.")}</p>
      <ul>${skillProgress(trail.get()).map(skill => `<li><div><strong>${esc(T(...coachTopics[skill.id].title))} · ${esc(T(...skill.label))}</strong><span>${statuses()[skill.status]}</span><small>${T(`${skill.independent} exemplos sem ajuda`, `${skill.independent} independent examples`)}</small></div>
        <button class="learn-text-button" data-action="open-learning-lab" data-topic="${skill.id}">${T("Praticar", "Practice")}</button></li>`).join("")}</ul></section>`;
  }
  function contextData() {
    if (!state) return undefined;
    const feedback = state.mode === "numbers" ? state.numericFeedback : state.result;
    return { topic: state.topic, kind: state.mode === "numbers" ? "calculation" : "explanation", variant: state.variant,
      ...(state.mode === "numbers" ? { values: { ...state.values } } : {}),
      answer: state.mode === "numbers" ? state.prediction : state.answer,
      ...(feedback ? { assessment: { answer: state.mode === "numbers" ? feedback.answer : state.assessmentAnswer,
        summary: feedback.summary ?? "", feedback: feedback.feedback ?? [] } } : {}) };
  }
  return { active: () => Boolean(state), clear, open, onClick, onInput, onChange, recommendation, skills, contextData,
    contextKey: () => state ? `${state.topic}:${state.mode}:${state.variant}:${generation}` : "",
    hasFeedback: () => Boolean(state?.result || state?.numericFeedback),
    hasIncorrectAnswer: () => state?.mode === "numbers" ? state.numericFeedback?.correct === false : Boolean(state?.result?.criteria.some(correct => !correct)),
    label: () => state ? T(...coachTopics[state.topic].title) : "",
    markHelp() { if (state) state.helped = true; },
    context: (lang = app.lang) => state ? learningContextPrompt(learningContext(contextData(), lang), lang) : "",
    render: () => state ? renderLearningLab(state, { T, esc, lang: app.lang }) : "" };
}
