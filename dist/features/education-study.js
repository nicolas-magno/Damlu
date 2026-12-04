import { courseLessons } from "../learning-courses.js";
import { notebookLimit, reviewXp, weeklyReviewGoal } from "../learning-practice.js";
import { sessionAction, sessionFeedback, sessionFooter } from "./education-session.js";

function back(T, action = "back-learning-map") {
  return `<button type="button" class="learn-text-button learn-lesson-back" data-action="${action}"><span aria-hidden="true">←</span> ${action === "open-learning-review" ? T("Revisão", "Review") : T("Trilha", "Path")}</button>`;
}

export function reviewMission(T, week) {
  const current = Math.min(week, weeklyReviewGoal);
  return `<section class="learn-review-mission"><h2>${T("Missão semanal", "Weekly mission")}</h2>
    <p>${current === weeklyReviewGoal ? T("Você revisou em três dias nesta semana!", "You reviewed on three different days this week!") : T("Revise em três dias diferentes nesta semana.", "Review on three different days this week.")}</p>
    <div><progress max="${weeklyReviewGoal}" value="${current}" aria-label="${T("Dias de revisão nesta semana", "Review days this week")}"></progress>
    <strong>${current}/${weeklyReviewGoal}</strong></div></section>`;
}

export function renderReviewHome({ T, image, plan, stats, session }) {
  const available = plan.queue.length > 0;
  return `<div class="learn-lesson-screen">${back(T)}<section class="surface trail-lesson learn-study-card">
    <header class="trail-title"><div><h1 id="learn-study-title" tabindex="-1">${T("Revisar hoje", "Review today")}</h1>
      <p>${plan.due ? T(`${plan.due} ${plan.due === 1 ? "ponto para revisar hoje" : "pontos para revisar hoje"}`, `${plan.due} ${plan.due === 1 ? "point due for review" : "points due for review"}`)
        : available ? T("As revisões programadas estão em dia. Você pode fazer um treino extra.", "You're up to date with scheduled reviews. You can do extra practice.")
          : T("Conclua uma lição para liberar a primeira revisão.", "Complete a lesson to unlock your first review.")}</p></div>
      <img src="${image("prancheta")}" alt="" width="72" height="84"></header>
    ${session ? `<div class="button-row"><button type="button" class="btn" data-action="start-learning-review" data-mode="${session.mode}">${T("Retomar revisão", "Resume review")}</button></div>` : available ? `<div class="learn-review-modes">
      <button type="button" class="learn-audience" data-action="start-learning-review" data-mode="quiz"><span class="learn-audience-icon" aria-hidden="true">✓</span><span><strong>${T("Perguntas", "Questions")}</strong><small>${T("Escolha uma alternativa por vez.", "Choose one answer at a time.")}</small></span></button>
      <button type="button" class="learn-audience" data-action="start-learning-review" data-mode="cards"><span class="learn-audience-icon" aria-hidden="true">◇</span><span><strong>${T("Cartões", "Flashcards")}</strong><small>${T("Tente lembrar e vire para conferir.", "Try to remember, then flip to check.")}</small></span></button></div>` : ""}
    ${reviewMission(T, stats.week)}
    <p class="trail-note">${stats.todayReviewed ? T("O XP da revisão de hoje já foi conquistado.", "You've already earned today's review XP.") : T(`A primeira revisão concluída do dia rende ${reviewXp} XP e conta para a sequência.`, `Your first finished review each day earns ${reviewXp} XP and counts toward your streak.`)}</p>
  </section></div>`;
}

function choices({ T, esc, lang, question, feedback }) {
  return `<fieldset class="trail-question"><legend><span id="learn-study-question" tabindex="-1">${esc(question[lang])}</span></legend>
    <div class="trail-options">${question.options[lang].map((option, index) => {
      const selected = feedback?.choice === index;
      const marker = feedback && index === question.correct ? "correct" : selected ? "incorrect" : "";
      return `<label class="trail-option ${marker}"><input type="radio" name="study-choice" value="${index}" ${selected ? "checked" : ""} ${feedback ? "disabled" : ""}>
        <span>${esc(option)}</span>${marker ? `<small class="trail-option-mark">${marker === "correct" ? T("Correta", "Correct") : T("Sua resposta", "Your answer")}</small>` : ""}</label>`;
    }).join("")}</div></fieldset>`;
}

function verify(T, action) {
  return sessionFooter(sessionAction(action, T("Verificar resposta", "Check answer"), { disabled: true }));
}

function advance(T, action, correct, title, detail = "", extra = "") {
  const message = sessionFeedback("learn-study-feedback", correct, title, detail);
  return sessionFooter(sessionAction(action, T("Continuar", "Continue")) + extra, message, correct ? "correct" : "retry");
}

function studyHeader(T, { action, count, label, current, total }) {
  return `<header class="learn-session-header">${back(T, action)}<div><div class="trail-lesson-top">${count}</div>
    <progress class="trail-progress" value="${current}" max="${total}" aria-label="${label}"></progress></div></header>`;
}

export function renderReviewSession({ T, lang, esc, session, card, question, feedback, revealed, remedy, label, repeated }) {
  const current = feedback?.index ?? session.answers.length;
  const total = session.items.length;
  const flashcards = session.mode === "cards";
  const next = "advance-learning-review";
  let exercise;
  if (current === total) {
    exercise = sessionFooter(sessionAction(next, T("Ver meu resultado", "See my result")));
  } else if (remedy) {
    const response = remedy.feedback;
    const footer = response ? advance(T, next, response.correct,
      response.correct ? T("Muito bem!", "Well done!") : T("Vale rever este ponto", "This point is worth revisiting"),
      `<p>${T(...card.answer)}</p>`) : verify(T, "grade-learning-remedy");
    exercise = `<div data-key="review-remedy:${current}"><h2>${T("Outro cenário", "Another scenario")}</h2>
      ${choices({ T, esc, lang, question: remedy.question, feedback: response })}${footer}</div>`;
  } else {
    const check = flashcards ? `<div class="learn-memory-card"><h2 id="learn-study-question" tabindex="-1">${T(...card.prompt)}</h2>
      ${revealed ? `<p id="learn-card-answer" tabindex="-1">${T(...card.answer)}</p>` : ""}</div>`
      : choices({ T, esc, lang, question, feedback });
    let footer;
    if (feedback) {
      const title = feedback.correct ? T("Muito bem!", "Well done!") : repeated
        ? T("Vamos simplificar", "Let's make it simpler") : T("Vale rever este ponto", "This point is worth revisiting");
      const detail = feedback.correct || flashcards && !repeated ? "" : `<p>${T(...card.answer)}</p>`;
      const retry = !feedback.correct && repeated ? sessionAction("start-learning-remedy", T("Testar com outro exemplo", "Try another example"), { outline: true }) : "";
      footer = advance(T, next, feedback.correct, title, detail, retry);
    } else if (!flashcards) footer = verify(T, "grade-learning-review");
    else if (!revealed) footer = sessionFooter(sessionAction("flip-learning-card", T("Virar cartão", "Flip card")));
    else footer = sessionFooter(sessionAction("grade-learning-card", T("Lembrei", "I remembered"), { answer: true }) +
      sessionAction("grade-learning-card", T("Preciso revisar", "I need more practice"), { outline: true, answer: false }));
    exercise = `<div data-key="review-item:${current}">${check}${footer}</div>`;
  }
  const header = studyHeader(T, { action: "open-learning-review", count: T(`${Math.min(current + 1, total)} de ${total}`, `${Math.min(current + 1, total)} of ${total}`),
    label: T("Progresso da revisão", "Review progress"), current: session.answers.length, total });
  return `<div class="learn-lesson-screen learn-session"><section class="trail-lesson learn-study-card">${header}
    <h1 id="learn-study-title" class="learn-session-topic" tabindex="-1">${flashcards ? T("Cartões", "Flashcards") : T("Revisão", "Review")}</h1>
    ${label ? `<p class="learn-session-label">${esc(label)}</p>` : ""}
    <div class="trail-step">${exercise}</div></section></div>`;
}

export function renderReviewResult({ T, image, result }) {
  return `<div class="learn-lesson-screen">${back(T)}<section class="surface trail-lesson learn-study-card">
    <header class="trail-title"><div><h1 id="learn-study-title" tabindex="-1">${T("Revisão concluída", "Review complete")}</h1>
      <p>${T(`${result.correct} de ${result.total} ${result.mode === "cards" ? "cartões lembrados" : "respostas certas"}`, `${result.correct} out of ${result.total} ${result.mode === "cards" ? "cards remembered" : "correct answers"}`)}</p></div>
      <img src="${image("comemorando")}" alt="" width="72" height="84"></header>
    <p>${result.earned ? T(`Você ganhou ${result.earned} XP. A revisão de hoje entrou na sua sequência.`, `You earned ${result.earned} XP. Today's review counts toward your streak.`) : T("Seu treino foi registrado. O XP de revisão de hoje já foi ganho.", "Your practice is recorded. Today's review XP was already earned.")}</p>
    <div class="button-row"><button type="button" class="btn" data-action="open-learning-progress">${T("Ver meu progresso", "See my progress")}</button></div>
  </section></div>`;
}

export function renderStory({ T, esc, lang, image, story, answers, feedback }) {
  const current = feedback?.step ?? answers.length;
  const total = story.scenes.length;
  const scene = story.scenes[current];
  let exercise;
  if (scene) {
    const question = { pt: scene.prompt[0], en: scene.prompt[1], correct: scene.correct,
      options: { pt: scene.choices.map(choice => choice.text[0]), en: scene.choices.map(choice => choice.text[1]) } };
    const footer = feedback ? advance(T, "advance-learning-story", feedback.correct, T("Lina explica a consequência", "Lina explains the outcome"),
      `<p>${T(...scene.choices[feedback.choice].feedback)}</p>`) : verify(T, "grade-learning-story");
    exercise = `<div data-key="story:${story.id}:${current}">${choices({ T, esc, lang, question, feedback })}${footer}</div>`;
  } else {
    const correct = answers.filter((answer, index) => answer === story.scenes[index].correct).length;
    exercise = `<div class="learn-lesson-outcome"><img src="${image("comemorando")}" alt="" width="115" height="132"><div>
      <h2 id="learn-study-question" tabindex="-1">${T("História concluída", "Story complete")}</h2>
      <p>${T(`${correct} de ${total} decisões acertadas.`, `${correct} out of ${total} decisions correct.`)}</p></div></div>
      ${sessionFooter(sessionAction("back-learning-map", T("Voltar à trilha", "Back to the path")))}`;
  }
  const header = studyHeader(T, { count: T(`Decisão ${Math.min(current + 1, total)} de ${total}`, `Decision ${Math.min(current + 1, total)} of ${total}`),
    label: T("Progresso da história", "Story progress"), current: answers.length, total });
  return `<div class="learn-lesson-screen learn-session"><section class="trail-lesson learn-study-card">${header}
    <h1 id="learn-study-title" class="learn-session-topic" tabindex="-1">${T(...story.title)}</h1>
    <div class="trail-step">${exercise}</div></section></div>`;
}

export function renderNotebook({ T, esc, courseState, lessonTitle, current }) {
  const { audience, placement, study } = courseState;
  const note = study.notes[current];
  const ids = courseLessons(audience, placement.level);
  return `<section class="surface learn-map learn-notebook"><h1 id="learn-study-title" tabindex="-1">${T("Caderno", "Notebook")}</h1>
    <div class="field"><label for="learning-note-topic">${T("Conceito", "Concept")}</label><select id="learning-note-topic">
    ${ids.map(id => `<option value="${id}" ${id === current ? "selected" : ""}>${esc(lessonTitle(id))}</option>`).join("")}</select></div>
    <div class="field" data-key="note:${current}"><label for="learning-note-text">${T("Minha anotação", "My note")}</label>
      <textarea id="learning-note-text" maxlength="${notebookLimit}">${esc(note?.text ?? "")}</textarea></div>
    <button type="button" class="btn" data-action="save-learning-note">${T("Salvar anotação", "Save note")}</button>
    <h2>${T("Dicas da Lina", "Lina's tips")}</h2>
    ${note?.tips.length ? `<ul>${note.tips.map((tip, index) => `<li><p>${esc(tip)}</p><button type="button" class="learn-text-button" data-action="remove-learning-tip" data-tip="${index}">${T("Remover dica", "Remove tip")}</button></li>`).join("")}</ul>`
      : `<p>${T("Ao pedir ajuda sobre um conceito, você pode guardar a dica que receber aqui.", "Ask for help with a concept, then save the tip here.")}</p>`}
  </section>`;
}

export function renderFocusOptions(T) {
  return `<div class="learn-lesson-screen">${back(T)}<section class="surface trail-lesson learn-study-card">
    <h1 id="learn-study-title" tabindex="-1">${T("Modo foco", "Focus mode")}</h1>
    <p>${T("Escolha quanto tempo quer estudar. A Damlu recolhe os menus durante a sessão.", "Choose how long to study. Damlu hides its menus during your session.")}</p>
    <div class="button-row">${[5, 10].map(minutes => `<button type="button" class="btn" data-action="start-learning-focus" data-minutes="${minutes}">${minutes} min</button>`).join("")}</div>
  </section></div>`;
}
