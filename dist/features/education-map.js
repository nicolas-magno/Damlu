import { courseLessons, courseSections, learningCourses } from "../learning-courses.js";
import { courseStats, lessonMetrics, nextCourseLesson } from "../learning-trail.js";
import { linaTrailName } from "../education-copy.js";
import { levelNames, placementQuestions } from "../learning-levels.js";
import { reviewStats, splitReviewKey } from "../learning-practice.js";
import { storyForUnit } from "../learning-stories.js";
import { lessonExercises } from "../learning-exercises.js";
import { reviewMission } from "./education-study.js";
import { sessionAction, sessionFooter } from "./education-session.js";

export function renderAudienceChoice({ T, image, chosen }) {
  return `<section class="learn-welcome" aria-labelledby="learn-welcome-title">
    <div class="learn-welcome-copy"><h1 id="learn-welcome-title" tabindex="-1">${T("Escolha sua trilha", "Choose your path")}</h1>
      <p>${T("Aprenda sobre dinheiro com a Lina, uma etapa de cada vez.", "Learn about money with Lina, one step at a time.")}</p></div>
    <img class="learn-welcome-lina" src="${image("ola")}" alt="Lina" width="184" height="208">
    <div class="learn-audience-list">${Object.entries(learningCourses).map(([id, course]) => `<button type="button" class="learn-audience" data-action="choose-learning-audience" data-audience="${id}">
      <span class="learn-audience-icon" aria-hidden="true">${id === "adult" ? "◇" : "✦"}</span><span><strong>${T(...course.label)}</strong><small>${T(...course.description)}</small></span><span class="learn-arrow" aria-hidden="true">→</span>
    </button>`).join("")}</div>
    ${chosen ? `<button type="button" class="learn-text-button" data-action="back-learning-map">${T("Voltar à minha trilha", "Back to my path")}</button>` : ""}
  </section>`;
}

export function renderLearningMap({ T, image, courseState, lessonRecord, lessonTitle, plan }) {
  const { audience, lessons, placement, study } = courseState;
  const course = learningCourses[audience];
  const sections = courseSections(audience, placement.level);
  const next = nextCourseLesson(audience, lessons, placement.level);
  const { xp, streak } = courseStats(lessons, new Date(), study.reviewDays);
  const units = sections.flatMap((section, sectionIndex) => section.units.map((unit, unitIndex) => ({
    unit, section, sectionIndex, unitIndex
  })));
  const activeIndex = next ? units.findIndex(({ unit }) => unit.lessons.includes(next)) : units.length - 1;
  const current = units[activeIndex];
  const sectionName = (index, unit) => T(`Seção ${index + 1} · Unidade ${unit + 1}`, `Section ${index + 1} · Unit ${unit + 1}`);
  const sectionMenu = `<details class="learn-section-index"><summary aria-label="${T("Seções", "Sections")}">${T("Seções", "Sections")} <span aria-hidden="true">⌄</span></summary>
    <ol>${sections.map((section, index) => `<li><button type="button" data-action="jump-learning-section" data-section="${index + 1}">
      <small>${T(`Seção ${index + 1}`, `Section ${index + 1}`)}</small><strong>${T(...section.title)}</strong></button></li>`).join("")}</ol></details>`;
  const unitMarkup = (entry, isCurrent, showSection) => {
    const { unit, section, sectionIndex, unitIndex } = entry;
    const finished = unit.lessons.filter(id => lessonMetrics(lessonRecord(id)).completed).length;
    const available = isCurrent || unit.lessons.some(id => lessons[id]);
    const story = storyForUnit(audience, unit);
    const storyUnlocked = finished === unit.lessons.length;
    const storyProgress = study.stories[story.id]?.length ?? 0;
    const nodes = unit.lessons.map(id => {
      const lesson = lessonRecord(id);
      const stats = lessonMetrics(lesson);
      const status = stats.remaining.length && stats.completed ? "review" : stats.completed ? "done" : id === next || lesson.pre ? "next" : "locked";
      const labels = {
        review: T("Revisar", "Review"), done: T("Concluída", "Complete"),
        next: lesson.pre ? T("Retomar", "Resume") : T("Começar", "Start"), locked: T("Bloqueada", "Locked")
      };
      const icons = { next: "▶", done: "✓", review: "↻", locked: "·" };
      return `<li data-key="node:${id}"><button type="button" class="learn-node" data-lesson="${id}" data-status="${status}"
        ${id === next ? 'aria-current="step"' : ""} ${status === "locked" ? "disabled" : ""}>
        <span class="learn-node-tile" aria-hidden="true">${icons[status]}</span>
        <span class="learn-node-info"><strong>${lessonTitle(id)}</strong><small>${labels[status]}${id === next ? '<span aria-hidden="true"> →</span>' : ""}</small></span>
      </button></li>`;
    });
    const storyDone = storyProgress === story.scenes.length;
    const headline = showSection ? `<h2 id="learn-section-${sectionIndex + 1}" class="${isCurrent ? "sr-only" : "learn-section-caption"}" tabindex="-1">${T(...section.title)}</h2>` : "";
    return `<article class="learn-unit ${isCurrent ? "is-current" : ""}" data-key="unit:${sectionIndex}:${unitIndex}" data-available="${available}">
      ${headline}<header class="learn-unit-head">
        <div><span>${sectionName(sectionIndex, unitIndex)}</span><h3>${T(...unit.title)}</h3></div>
        ${isCurrent ? sectionMenu : `<span class="learn-unit-count" aria-label="${T(`${finished} de ${unit.lessons.length} lições concluídas`, `${finished} of ${unit.lessons.length} lessons complete`)}">${finished}/${unit.lessons.length}</span>`}
      </header>
      <div class="learn-unit-body">
        <ol class="learn-steps">${nodes.join("")}<li class="learn-story-node"><button type="button" class="learn-node" data-action="open-learning-story" data-story="${story.id}" data-status="${storyUnlocked ? storyDone ? "done" : "story" : "locked"}" ${storyUnlocked ? "" : "disabled"}>
          <span class="learn-node-tile" aria-hidden="true">${storyDone ? "✓" : "▤"}</span>
          <span class="learn-node-info"><strong>${T(...story.title)}</strong><small>${T("História", "Story")} · ${storyUnlocked ? `${storyProgress}/${story.scenes.length}` : T("Bloqueada", "Locked")}</small></span></button></li></ol>
        <div class="learn-mascot"><div class="learn-mascot-orbit" aria-hidden="true"></div><img src="${image(finished === unit.lessons.length ? "comemorando" : unit.pose)}" alt="" width="160" height="176"></div>
      </div>
    </article>`;
  };
  const previous = units.slice(0, activeIndex);
  const upcoming = units.slice(activeIndex + 1);
  const reviewLabel = study.session ? T("Retomar revisão", "Resume review") : plan.due
    ? T(`Revisar ${plan.due} ${plan.due === 1 ? "ponto" : "pontos"}`, `Review ${plan.due} ${plan.due === 1 ? "point" : "points"}`)
    : T("Abrir revisão", "Open review");
  return `<div class="learn-map learn-path" data-audience="${audience}">
    <header class="learn-map-head">
      <div><h1 id="learn-map-title" tabindex="-1">${T(...linaTrailName)}</h1><p>${T(...course.label)} · ${T(...levelNames[placement.level])}</p></div>
      <div class="learn-hud" aria-label="${T("Seu progresso", "Your progress")}">
        <span class="learn-xp"><span aria-hidden="true">✦</span> <b>${xp} XP</b></span>
        <span class="learn-streak"><span aria-hidden="true">↗</span> <b>${streak === 1 ? T("1 dia seguido", "1 day in a row") : T(`${streak} dias seguidos`, `${streak} days in a row`)}</b></span>
      </div>
    </header>
    ${unitMarkup(current, true, true)}
    <div class="learn-map-actions">
      ${plan.queue.length ? `<button type="button" class="learn-text-button learn-review-link" data-action="open-learning-review"><span aria-hidden="true">↻</span> ${reviewLabel}</button>` : ""}
      <button type="button" class="learn-text-button" data-action="open-learning-focus">${T("Modo foco", "Focus mode")}</button>
      <button type="button" class="learn-text-button" data-action="change-learning-audience">${T("Trocar trilha", "Change path")}</button>
    </div>
    ${previous.length ? `<details class="learn-previous" id="learn-previous"><summary>${T("Unidades anteriores", "Previous units")}</summary>
      ${previous.map(entry => unitMarkup(entry, false, entry.unitIndex === 0 && entry.sectionIndex !== current.sectionIndex)).join("")}</details>` : ""}
    ${upcoming.map(entry => unitMarkup(entry, false, entry.unitIndex === 0)).join("")}
  </div>`;
}

export function renderPlacement({ T, lang, image, courseState, result }) {
  const { audience, placement, placementCount } = courseState;
  const questions = placementQuestions[audience];
  const total = questions.length;
  const content = result ? `<h1 id="learn-placement-title" tabindex="-1">${T(...levelNames[placement.level])}</h1>
      <p>${T(`Você acertou ${placement.correct} de ${total}.`, `You got ${placement.correct} out of ${total} right.`)}</p>
      <p>${T("A Lina organizou as unidades e as perguntas para o seu nível.", "Lina organized the units and questions for your level.")}</p>
      <div class="button-row"><button type="button" class="btn" data-action="back-learning-map">${T("Começar minha trilha", "Start my path")}</button></div>`
    : `<h1 id="learn-placement-title" tabindex="-1">${T("Teste de nível", "Placement test")}</h1>
      <p>${T("Escolha uma alternativa por pergunta. A Lina usa o resultado para ajustar sua trilha.", "Choose one answer per question. Lina uses the result to adjust your path.")}</p>
      <div class="placement-step" data-key="placement:${audience}:${placementCount}">
        <div class="trail-lesson-top"><span>${T(`Pergunta ${placementCount + 1} de ${total}`, `Question ${placementCount + 1} of ${total}`)}</span></div>
        <progress class="trail-progress" max="${total}" value="${placementCount}" aria-label="${T("Progresso do teste", "Test progress")}"></progress>
        <fieldset class="trail-question"><legend><span id="learn-placement-question" tabindex="-1">${questions[placementCount][lang]}</span></legend>
          <div class="trail-options">${questions[placementCount].options[lang].map((option, index) => `<label class="trail-option"><input type="radio" name="placement-choice" value="${index}"><span>${option}</span></label>`).join("")}</div></fieldset>
        ${sessionFooter(sessionAction("record-learning-placement", placementCount + 1 === total ? T("Ver meu nível", "See my level") : T("Continuar", "Continue"), { disabled: true }))}
      </div>`;
  return `<div class="learn-lesson-screen learn-placement${result ? "" : " learn-session"}">
    <button type="button" class="learn-text-button learn-lesson-back" data-action="change-learning-audience"><span aria-hidden="true">←</span> ${T("Trocar trilha", "Change path")}</button>
    <section class="${result ? "surface " : ""}trail-lesson" aria-labelledby="learn-placement-title">
      <div class="learn-placement-head"><div>${content}</div><img src="${image(result ? "comemorando" : "prancheta")}" alt="" width="92" height="106"></div>
    </section>
  </div>`;
}

export function renderLearningProgress({ T, image, courseState, lessonRecord, lessonTitle, plan }) {
  const { audience, placement, lessons, study } = courseState;
  const ids = courseLessons(audience, placement.level);
  const rows = ids.map(id => {
    const record = lessonRecord(id);
    return { id, record, ...lessonMetrics(record) };
  });
  const completed = rows.filter(row => row.completed).length;
  const total = rows.reduce((total, row) => total + row.firstTotal, 0);
  const correct = rows.reduce((total, row) => total + row.firstCorrect, 0);
  const reviewed = rows.reduce((total, row) => total + row.reviewTotal, 0);
  const recovered = rows.reduce((total, row) => total + row.recovered, 0);
  const { xp, streak } = courseStats(lessons, new Date(), study.reviewDays);
  const memory = reviewStats(study);
  const point = plan.recommended && splitReviewKey(plan.recommended.key);
  const nextReview = point && T(...lessonExercises[point.id].points[point.index].label);
  const next = nextCourseLesson(audience, lessons, placement.level);
  const remaining = rows.flatMap(row => row.remaining.map(index => ({ id: row.id, index })));
  const suggestions = [point, ...remaining].filter(Boolean).filter((item, index, all) =>
    all.findIndex(other => other.id === item.id && other.index === item.index) === index);
  return `<section class="learn-map learn-progress-page" aria-labelledby="learn-progress-title">
    <header class="learn-map-head"><div><h1 id="learn-progress-title" tabindex="-1">${T("Meu progresso", "My progress")}</h1>
      <p>${T(...learningCourses[audience].label)} · ${T(...levelNames[placement.level])}</p></div>
      <div class="learn-hud"><span class="learn-xp"><b>${xp} XP</b></span><span class="learn-streak"><b>${T(`${streak} ${streak === 1 ? "dia seguido" : "dias seguidos"}`, `${streak} ${streak === 1 ? "day" : "days"} in a row`)}</b></span></div></header>
    <section class="learn-review-banner learn-coach" aria-labelledby="learn-recommended-review"><img src="${image("prancheta")}" alt="" width="48" height="60"><div>
      <h2 id="learn-recommended-review">${nextReview ? T("A Lina recomenda revisar", "Lina recommends reviewing") : T("Seu próximo passo", "Your next step")}</h2>
      <p>${nextReview || (next ? lessonTitle(next) : T("Você concluiu todas as lições.", "You finished all the lessons."))}</p></div>
      ${nextReview || !next ? `<button type="button" class="btn" data-action="open-learning-review">${T("Abrir revisão", "Open review")}</button>`
        : `<button type="button" class="btn" data-lesson="${next}">${T("Continuar trilha", "Continue path")}</button>`}</section>
    ${reviewMission(T, memory.week)}
    <section class="learn-reinforce"><h2>${T("Conceitos para reforçar", "Concepts to reinforce")}</h2>
      ${suggestions.length ? `<ul>${suggestions.map(({ id, index }) => `<li>${T(...lessonExercises[id].points[index].label)}</li>`).join("")}</ul>`
        : `<p>${T("Os pontos para revisar aparecem aqui após os exercícios.", "Topics to review appear here after exercises.")}</p>`}</section>
    <details class="learn-result-details" id="learn-progress-details"><summary>${T("Ver detalhes", "See details")}</summary>
    <dl class="trail-metrics learn-progress-metrics">
      <div><dt>${T("Lições concluídas", "Lessons completed")}</dt><dd>${completed}/${rows.length}</dd></div>
      <div><dt>${T("Acertos de primeira", "First-try accuracy")}</dt><dd>${total ? `${Math.round(100 * correct / total)}%` : "—"}</dd></div>
      <div><dt>${T("Pontos recuperados", "Points recovered")}</dt><dd>${reviewed ? `${recovered}/${reviewed}` : "—"}</dd></div>
      <div><dt>${T("Teste de nível", "Placement test")}</dt><dd>${placement.correct}/${placement.total}</dd></div>
      <div><dt>${T("Lembrança após 7 dias", "Recall after 7 days")}</dt><dd>${memory.retentionTotal ? `${memory.retained}/${memory.retentionTotal}` : "—"}</dd>
        <small>${T("Acertos de primeira em pontos revistos após pelo menos sete dias.", "First-try correct points reviewed after at least seven days.")}</small></div>
    </dl>
    <section class="surface learn-progress-table" aria-labelledby="learn-metrics-title"><h2 id="learn-metrics-title">${T("Resultados por lição", "Results by lesson")}</h2>
      <div class="table-wrap" tabindex="0" role="region" aria-label="${T("Tabela de resultados", "Results table")}"><table class="data-table"><thead><tr><th scope="col">${T("Lição", "Lesson")}</th><th scope="col">${T("Antes", "Before")}</th><th scope="col">${T("Depois", "After")}</th><th scope="col">${T("Acertos de primeira", "First-try correct")}</th><th scope="col">${T("Recuperados", "Recovered")}</th></tr></thead><tbody>
        ${rows.map(row => `<tr><th scope="row">${row.record.pre ? `<button type="button" class="learn-text-button" data-lesson="${row.id}">${lessonTitle(row.id)}</button>` : lessonTitle(row.id)}</th>
          <td>${row.record.pre ? `${row.record.pre.score}%` : "—"}</td><td>${row.record.post ? `${row.record.post.score}%` : "—"}</td>
          <td>${row.firstTotal ? `${row.firstCorrect}/${row.firstTotal}` : "—"}</td><td>${row.reviewTotal ? `${row.recovered}/${row.reviewTotal}` : "—"}</td></tr>`).join("")}
        </tbody></table></div>
    </section></details>
  </section>`;
}
