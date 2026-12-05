import { numericTopics, learningCalculation } from "./learning-calculations.js";
import { localDay } from "./learning-practice.js";

const slots = [0, 2, 3, 4, 5, 6];
export function createLessonJourney(topic, random = Math.random) {
  const positions = [...slots];
  for (let i = positions.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(random() * (i + 1)));
    [positions[i], positions[j]] = [positions[j], positions[i]];
  }
  const activities = ["explanation", numericTopics.includes(topic) ? "calculation" : "explanation"];
  return { version: 1, items: activities.map((kind, index) => ({ id: `application-${index}`, kind,
    variant: kind === "explanation" ? index : 0, before: positions[index], done: false, draft: { helped: false, exampleVisible: false } })).sort((a, b) => a.before - b.before) };
}

export function quizPosition(record) {
  if (!record.pre) return 0;
  if (!record.explained) return 1;
  if (!record.post) return 2;
  const index = record.practice.indexOf(null);
  if (index >= 0) return 3 + index;
  if (record.practice.every(Boolean) && !record.challenge) return 5;
  return 6;
}

export function nextJourneyPractice(record) {
  return record.journey?.items.find(item => !item.done && item.before <= quizPosition(record));
}

export function cleanJourney(raw, topic) {
  if (raw?.version !== 1 || !Array.isArray(raw.items) || raw.items.length !== 2 || new Set(raw.items.map(item => item?.id)).size !== 2 ||
      new Set(raw.items.map(item => item?.before)).size !== 2 || raw.items.some(item => !item || !["application-0", "application-1"].includes(item.id) ||
        !slots.includes(item.before) || item.kind !== (item.id === "application-1" && numericTopics.includes(topic) ? "calculation" : "explanation") ||
        item.variant !== (item.id === "application-1" && !numericTopics.includes(topic) ? 1 : 0))) return undefined;
  return { version: 1, items: raw.items.map(item => ({ id: item.id, before: item.before, variant: item.variant, kind: item.kind,
    done: item.done === true, draft: cleanJourneyDraft(item.draft, topic, item.kind) })).sort((a, b) => a.before - b.before) };
}

export function cleanJourneyDraft(raw, topic, kind) {
  const draft = {};
  for (const [key, max] of [["answer", 1200], ["prediction", 40], ["appeal", 400], ["assessmentAnswer", 1200]])
    if (typeof raw?.[key] === "string") draft[key] = raw[key].slice(0, max);
  draft.helped = raw?.helped === true; draft.exampleVisible = raw?.exampleVisible === true;
  if (kind === "calculation" && raw?.values) {
    try { learningCalculation(topic, raw.values); draft.values = Object.fromEntries(["amount", "quote", "waive", "expense", "change"].filter(key => Object.hasOwn(raw.values, key)).map(key => [key, raw.values[key]])); } catch { /* Use activity defaults. */ }
  }
  const result = raw?.result;
  if (kind === "explanation" && Array.isArray(result?.criteria) && result.criteria.length === 2 && result.criteria.every(value => typeof value === "boolean") &&
      typeof result.summary === "string" && Array.isArray(result.feedback) && result.feedback.length === 2 && result.feedback.every(value => typeof value === "string"))
    draft.result = { criteria: result.criteria, summary: result.summary.slice(0, 1000), feedback: result.feedback.map(text => text.slice(0, 500)) };
  const numeric = raw?.numericFeedback;
  if (kind === "calculation" && typeof numeric?.correct === "boolean" && typeof numeric.answer === "string")
    draft.numericFeedback = { correct: numeric.correct, answer: numeric.answer.slice(0, 40), ...(typeof numeric.summary === "string" ? { summary: numeric.summary.slice(0, 1000) } : {}) };
  return draft;
}

export function createJourneyActions({ update, freshLesson, now, lessonPhase, courseLessons, placementResult }) {
  const changeLesson = (id, change) => {
    let changed = false;
    update(current => {
      const audience = current.audience, course = current.courses[audience];
      const level = course && placementResult(audience, course.placement)?.level;
      if (!level || !courseLessons(audience, level).includes(id)) return current;
      const prior = course.lessons[id] ?? freshLesson(), next = change(prior, course, audience, level);
      if (next === prior) return current;
      changed = true;
      return { ...current, courses: { ...current.courses, [audience]: { ...course, lessons: { ...course.lessons, [id]: next } } } };
    });
    return changed;
  };
  return {
    startJourney: (id, random) => changeLesson(id, (prior, course, audience, level) => {
      if (prior.journey || lessonPhase(prior) === "summary" || !prior.pre && courseLessons(audience, level).find(topic => !course.lessons[topic] || lessonPhase(course.lessons[topic]) !== "summary") !== id) return prior;
      return { ...prior, level: prior.level ?? level, journey: createLessonJourney(id, random) };
    }),
    saveJourneyActivity: (id, task, draft) => changeLesson(id, prior => {
      const active = nextJourneyPractice(prior);
      if (!active || active.id !== task) return prior;
      return { ...prior, journey: { ...prior.journey, items: prior.journey.items.map(item => item.id === task ? { ...item, draft: cleanJourneyDraft(draft, id, item.kind) } : item) } };
    }),
    advanceJourney: (id, task) => changeLesson(id, prior => {
      const active = nextJourneyPractice(prior);
      if (!active || active.id !== task || !(active.kind === "calculation" ? active.draft.numericFeedback : active.draft.result && active.draft.assessmentAnswer === active.draft.answer)) return prior;
      const next = { ...prior, journey: { ...prior.journey, items: prior.journey.items.map(item => item.id === task ? { ...item, done: true } : item) } };
      if (lessonPhase(next) === "summary") next.completedOn = localDay(now());
      return next;
    })
  };
}
