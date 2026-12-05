import { courseLessons } from "../learning-courses.js";
import { lessonExercises } from "../learning-exercises.js";
import { memoryCards } from "../learning-review-content.js";
import { notebookLimit, reviewStats, splitReviewKey } from "../learning-practice.js";
import { courseStories } from "../learning-stories.js";
import { lessonMetrics, lessonQuestion, nextCourseLesson } from "../learning-trail.js";
import { renderFocusOptions, renderNotebook, renderReviewHome, renderReviewResult, renderReviewSession, renderStory } from "./education-study.js";

export function createStudyFlow({ app, trail, $, T, image, esc, toast, shell, lessonTitle, goToLesson }) {
  let view = null;
  let reviewFeedback = null;
  let revealed = false;
  let remedy = null;
  let result = null;
  let storyId = null;
  let storyFeedback = null;
  let noteTopic = null;
  let deadline = 0;
  let countdown = null;

  function setView(next, target = "#learn-study-title") {
    view = next;
    shell();
    if (!["#learn-study-feedback", "#learn-card-answer"].includes(target)) window.scrollTo({ top: 0, behavior: "instant" });
    $(target)?.focus({ preventScroll: true });
  }

  function clearReviewUI() {
    reviewFeedback = null;
    remedy = null;
    revealed = false;
  }

  function clearView() {
    view = null;
    clearReviewUI();
    storyFeedback = null;
    storyId = null;
    result = null;
  }

  function story() {
    const { audience, placement } = trail.get();
    return placement && courseStories(audience, placement.level).find(story => story.id === storyId);
  }

  function reviewItem() {
    const { audience, placement, study: { session } } = trail.get();
    if (!session) return null;
    const position = reviewFeedback?.index ?? session.answers.length;
    const key = session.items[position];
    if (!key) return null;
    const { id, index } = splitReviewKey(key);
    const schedule = trail.reviewPlan().queue.find(item => item.key === key);
    const level = trail.lesson(id).level ?? placement.level;
    const card = memoryCards[audience][id][index];
    const practice = lessonQuestion(id, index, "practice", audience, level);
    const review = lessonQuestion(id, index, "review", audience, level);
    const scenario = (id.length + index + schedule.attempts) % 2 ? card.question : {
      ...card.question, correct: 0, options: { pt: [...card.question.options.pt].reverse(), en: [...card.question.options.en].reverse() }
    };
    const question = reviewFeedback?.question ?? (schedule.misses >= 2 ? scenario : [review, scenario, practice][schedule.attempts % 3]);
    const alternate = [scenario, review, practice].find(candidate => candidate.pt !== question.pt);
    return { id, index, position, schedule, card, question, alternate };
  }

  function render() {
    const courseState = trail.get();
    const shared = { T, image, esc, lang: app.lang };
    if (view === "review-menu") return renderReviewHome({ ...shared, plan: trail.reviewPlan(), stats: reviewStats(courseState.study), session: courseState.study.session });
    if (view === "review-result") return renderReviewResult({ ...shared, result });
    if (view === "review-session") {
      const item = reviewItem();
      if (!courseState.study.session) return renderReviewHome({ ...shared, plan: trail.reviewPlan(), stats: reviewStats(courseState.study) });
      return renderReviewSession({ ...shared, session: courseState.study.session, card: item?.card, question: item?.question,
        label: item ? T(...lessonExercises[item.id].points[item.index].label) : "", feedback: reviewFeedback,
        revealed, remedy, repeated: item?.schedule.misses >= 2 });
    }
    if (view === "story") return renderStory({ ...shared, story: story(), answers: courseState.study.stories[storyId] ?? [], feedback: storyFeedback });
    if (view === "notebook") return renderNotebook({ ...shared, courseState, lessonTitle, current: noteTopic });
    if (view === "focus-menu") return renderFocusOptions(T);
    return "";
  }

  function readChoice() {
    const selected = $('input[name="study-choice"]:checked');
    if (selected) return Number(selected.value);
    toast(T("Selecione uma opção primeiro.", "Select an option first."));
    $('input[name="study-choice"]')?.focus();
    return null;
  }

  function startReview(mode) {
    if (!trail.startReview(mode)) return;
    clearReviewUI();
    setView("review-session");
  }

  function markReview(item, correct, choice) {
    if (!item || reviewFeedback || !trail.recordReview(item.position, correct)) return;
    reviewFeedback = { index: item.position, question: item.question, correct, choice };
    setView("review-session", "#learn-study-feedback");
  }

  function advanceReview() {
    const { study: { session } } = trail.get();
    if (!session) return;
    clearReviewUI();
    if (session.answers.length !== session.items.length) {
      setView("review-session", "#learn-study-question");
      return;
    }
    const earned = trail.finishReview();
    if (earned === null) return;
    result = { mode: session.mode, correct: session.answers.filter(Boolean).length, total: session.items.length, earned };
    setView("review-result");
  }

  function focusText() {
    const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  }

  function stopFocus() {
    deadline = 0;
    clearInterval(countdown);
    countdown = null;
  }

  function tickFocus() {
    if (Date.now() >= deadline) {
      stopFocus();
      shell();
      toast(T("Sessão de foco concluída.", "Focus session complete."));
      return;
    }
    const timer = $("#learn-focus-clock");
    if (timer) timer.textContent = focusText();
  }

  function startFocus(minutes) {
    if (![5, 10].includes(minutes)) return;
    const { audience, placement, lessons, study } = trail.get();
    if (!placement) return;
    const plan = trail.reviewPlan();
    const next = nextCourseLesson(audience, lessons, placement.level);
    if (!next && !plan.queue.length) return;
    stopFocus();
    deadline = Date.now() + minutes * 60000;
    countdown = setInterval(tickFocus, 1000);
    if (study.session || plan.due || !next) startReview("quiz");
    else goToLesson(next);
  }

  function lessonNotebook(id) {
    const text = trail.get().study.notes[id]?.text ?? "";
    return `<details class="learn-inline-notebook" data-key="lesson-note:${esc(id)}">
      <summary>${T("Caderno da lição", "Lesson notebook")}</summary>
      <label class="field" for="learning-inline-note">${T("Minha anotação", "My note")}
        <textarea id="learning-inline-note" maxlength="${notebookLimit}" rows="4">${esc(text)}</textarea></label>
      <button type="button" class="btn outline" data-action="save-inline-learning-note" data-lesson-id="${esc(id)}">${T("Salvar anotação", "Save note")}</button>
      <p class="learn-note-status" role="status"></p>
    </details>`;
  }

  function onClick(el) {
    switch (el.dataset.action) {
      case "open-learning-review":
        stopFocus();
        clearReviewUI();
        setView("review-menu");
        return true;
      case "start-learning-review": startReview(el.dataset.mode); return true;
      case "flip-learning-card":
        if (view !== "review-session") return true;
        revealed = true;
        setView("review-session", "#learn-card-answer");
        return true;
      case "grade-learning-card":
        if (view === "review-session" && revealed) markReview(reviewItem(), el.dataset.correct === "true");
        return true;
      case "grade-learning-review": {
        const item = view === "review-session" ? reviewItem() : null;
        if (!item) return true;
        const choice = readChoice();
        if (choice !== null) markReview(item, choice === item.question.correct, choice);
        return true;
      }
      case "start-learning-remedy": {
        const item = reviewItem();
        if (reviewFeedback && !reviewFeedback.correct && item?.alternate) {
          remedy = { question: item.alternate, feedback: null };
          setView("review-session", "#learn-study-question");
        }
        return true;
      }
      case "grade-learning-remedy": {
        if (!remedy || remedy.feedback) return true;
        const choice = readChoice();
        if (choice !== null) {
          remedy.feedback = { choice, correct: choice === remedy.question.correct };
          setView("review-session", "#learn-study-feedback");
        }
        return true;
      }
      case "advance-learning-review": advanceReview(); return true;
      case "open-learning-story": {
        const { lessons } = trail.get();
        storyId = el.dataset.story;
        const selected = story();
        if (selected?.lessons.every(id => lessons[id] && lessonMetrics(lessons[id]).completed)) {
          storyFeedback = null;
          setView("story");
        }
        return true;
      }
      case "grade-learning-story": {
        const selected = view === "story" && story();
        if (!selected || storyFeedback) return true;
        const index = trail.get().study.stories[storyId]?.length ?? 0;
        const option = readChoice();
        if (option !== null && trail.chooseStory(storyId, index, option)) {
          storyFeedback = { step: index, choice: option, correct: option === selected.scenes[index].correct };
          setView("story", "#learn-study-feedback");
        }
        return true;
      }
      case "advance-learning-story":
        if (view === "story") {
          storyFeedback = null;
          setView("story", "#learn-study-question");
        }
        return true;
      case "open-learning-notebook":
        noteTopic = trail.get().selected;
        setView("notebook");
        return true;
      case "save-inline-learning-note": {
        const field = $("#learning-inline-note");
        const status = el.closest(".learn-inline-notebook")?.querySelector('[role="status"]');
        if (field && el.dataset.lessonId === trail.get().selected) {
          trail.saveNote(el.dataset.lessonId, field.value);
          if (status) status.textContent = trail.storageUnavailable()
            ? T("Anotação guardada nesta sessão.", "Note saved for this session.")
            : T("Anotação salva.", "Note saved.");
        }
        return true;
      }
      case "save-learning-note":
        if (view === "notebook" && trail.saveNote(noteTopic, $("#learning-note-text")?.value)) {
          shell();
          toast(T("Anotação salva.", "Note saved."));
        }
        return true;
      case "remove-learning-tip": {
        const tip = trail.get().study.notes[noteTopic]?.tips[Number(el.dataset.tip)];
        if (tip && trail.removeTip(noteTopic, tip)) {
          shell();
          $("#learning-note-topic")?.focus();
        }
        return true;
      }
      case "open-learning-focus": setView("focus-menu"); return true;
      case "start-learning-focus": startFocus(Number(el.dataset.minutes)); return true;
      case "stop-learning-focus":
        stopFocus();
        shell();
        ($("#learn-study-title") ?? $("#education-lesson-title"))?.focus();
        return true;
      default: return false;
    }
  }

  function onChange(event) {
    if (event.target.id !== "learning-note-topic") return;
    const { audience, placement } = trail.get();
    if (!placement || !courseLessons(audience, placement.level).includes(event.target.value)) return;
    noteTopic = event.target.value;
    shell();
  }

  function help(lang) {
    const say = (pt, en) => lang === "en" ? en : pt;
    if (view === "review-menu") return { text: say("Escolha Perguntas para treinar com alternativas ou Cartões para tentar lembrar antes de virar.", "Choose Questions to practice with choices or Flashcards to try remembering before you flip.") };
    if (view === "review-session") {
      const item = reviewItem();
      if (!item) return { text: say("Você respondeu aos itens desta revisão. Escolha Ver meu resultado.", "You've answered all items in this review. Choose See my result.") };
      const label = say(...lessonExercises[item.id].points[item.index].label);
      const session = trail.get().study.session;
      return { id: item.id, text: revealed || reviewFeedback ? say(...item.card.answer) : session.mode === "cards"
        ? say(`Tente lembrar este ponto sobre ${label.toLowerCase()}. Depois vire o cartão para conferir.`, `Try recalling this point about ${label.toLowerCase()}, then flip the card to check.`)
        : say(`A pergunta revisa ${label.toLowerCase()}. Leia o cenário e escolha a alternativa que descreve o que acontece.`, `This question revisits ${label.toLowerCase()}. Read the scenario and choose the option that describes what happens.`) };
    }
    if (view === "story") {
      const selected = story();
      return { id: selected.id, text: storyFeedback ? say(...selected.scenes[storyFeedback.step].choices[storyFeedback.choice].feedback)
        : say("Leia o que aconteceu na história e escolha uma decisão. Em seguida, eu mostro a consequência.", "Read what happened in the story and choose a decision. Then I'll show what follows.") };
    }
    if (view === "notebook") return { text: say("Escolha um conceito para ver suas anotações e as dicas que você guardou.", "Choose a concept to see your notes and saved tips.") };
    if (view === "focus-menu") return { text: say("Escolha 5 ou 10 minutos. Os menus somem enquanto você estuda e voltam quando a sessão termina.", "Choose 5 or 10 minutes. Menus hide while you study and return when the session ends.") };
    if (view === "review-result") return { text: say("Este é o resultado da sua revisão. Em Meu progresso, você pode consultar os pontos que lembrou após um intervalo.", "This is your review result. In My progress, you can see what you recalled after a delay.") };
    return null;
  }

  return {
    view: () => view, clearView, stopFocus, focusActive: () => deadline > 0, render, lessonNotebook, onClick, onChange, help,
    hasFeedback: () => Boolean(reviewFeedback || storyFeedback || remedy?.feedback),
    hasIncorrectAnswer: () => view === "story" ? storyFeedback?.correct === false
      : view === "review-session" && (remedy ? remedy.feedback?.correct === false : reviewFeedback?.correct === false),
    focusBar: () => !deadline ? "" : `<div class="learn-focus-bar"><b>${T("Modo foco", "Focus mode")}</b><span role="timer" id="learn-focus-clock">${focusText()}</span>
      <button type="button" class="learn-text-button" data-action="stop-learning-focus">${T("Encerrar foco", "End focus")}</button></div>`,
    label: () => ({ "review-menu": T("Revisar hoje", "Review today"), "review-session": T("Revisão", "Review"),
      "review-result": T("Resultado da revisão", "Review result"), story: T("História", "Story"), notebook: T("Caderno", "Notebook"), "focus-menu": T("Modo foco", "Focus mode") })[view]
  };
}
