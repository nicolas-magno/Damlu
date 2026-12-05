import { cleanPractice } from "./learning-skills.js";

export const reviewXp = 8;
export const weeklyReviewGoal = 3;
export const notebookLimit = 600;
const spacing = [1, 3, 7, 14, 30];

export function localDay(date) {
  const pad = value => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function dayNumber(day) {
  return Date.parse(`${day}T00:00:00Z`) / 86400000;
}

export function validDay(day) {
  return typeof day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(dayNumber(day)) && shiftDay(day, 0) === day;
}

export function shiftDay(day, amount) {
  return new Date((dayNumber(day) + amount) * 86400000).toISOString().slice(0, 10);
}

export function emptyStudy() {
  return { cards: {}, reviewDays: [], session: null, stories: {}, notes: {}, practice: [] };
}

export function splitReviewKey(key) {
  const [id, index] = key.split(":");
  return { id, index: Number(index) };
}

export function cleanStudy(raw, lessonIds, completed, storyIds) {
  const result = emptyStudy();
  result.practice = cleanPractice(raw?.practice, lessonIds);
  const keys = completed.flatMap(id => [`${id}:0`, `${id}:1`]);
  const notes = raw?.notes;
  for (const id of lessonIds) {
    const note = notes?.[id];
    if (!note || typeof note !== "object") continue;
    const text = typeof note.text === "string" ? note.text.trim().slice(0, notebookLimit) : "";
    const tips = Array.isArray(note.tips) ? note.tips.filter(tip => typeof tip === "string" && tip.trim()).slice(0, 8).map(tip => tip.slice(0, notebookLimit)) : [];
    if (text || tips.length) result.notes[id] = { text, tips };
  }
  for (const key of keys) {
    const card = raw?.cards?.[key];
    if (!card || !validDay(card.due)) continue;
    result.cards[key] = {
      due: card.due, lastSeen: validDay(card.lastSeen) ? card.lastSeen : null,
      lastMiss: validDay(card.lastMiss) ? card.lastMiss : null,
      misses: Number.isInteger(card.misses) ? Math.max(0, Math.min(card.misses, 99)) : 0,
      tier: Number.isInteger(card.tier) && card.tier >= 0 && card.tier < spacing.length ? card.tier : 0,
      attempts: Number.isSafeInteger(card.attempts) && card.attempts >= 0 ? card.attempts : 0,
      retention: typeof card.retention === "boolean" ? card.retention : null
    };
  }
  for (const id of storyIds) {
    if (!Array.isArray(raw?.stories?.[id])) continue;
    const choices = [];
    for (const choice of raw.stories[id].slice(0, 3)) {
      if (![0, 1].includes(choice)) break;
      choices.push(choice);
    }
    if (choices.length) result.stories[id] = choices;
  }
  if (Array.isArray(raw?.reviewDays)) result.reviewDays = [...new Set(raw.reviewDays.filter(validDay))];
  const session = raw?.session;
  if (["quiz", "cards"].includes(session?.mode) && Array.isArray(session.items) && Array.isArray(session.answers) &&
      session.items.length > 0 && session.items.length <= 5 && session.items.every(key => keys.includes(key)) &&
      new Set(session.items).size === session.items.length && session.answers.length <= session.items.length &&
      session.answers.every(answer => typeof answer === "boolean")) {
    result.session = { mode: session.mode, items: [...session.items], answers: [...session.answers] };
  }
  return result;
}

export function initialCard(record, index, today) {
  const studied = record.completedOn;
  const weak = record.practice[index] === false || record.post?.missing.includes(index) || record.challenge?.missing.includes(index);
  const tier = weak ? 0 : 1;
  return {
    due: studied ? shiftDay(studied, spacing[tier]) : today, lastSeen: studied ?? null,
    lastMiss: weak ? studied ?? null : null, misses: weak ? 1 : 0, tier, attempts: 0, retention: null
  };
}

export function studyQueue(completed, study, today) {
  const items = Object.entries(completed).flatMap(([id, record]) => [0, 1].map(index => {
    const key = `${id}:${index}`;
    return { key, ...(study.cards[key] ?? initialCard(record, index, today)) };
  }));
  return items.sort((a, b) => a.due.localeCompare(b.due) || b.misses - a.misses);
}

export function nextReviewItems(queue, today) {
  const due = queue.filter(item => item.due <= today);
  return (due.length ? due : queue).slice(0, 5).map(item => item.key);
}

export function updateCard(previous, correct, mode, today) {
  const due = previous.due <= today;
  const tier = correct ? Math.min(previous.tier + 1, spacing.length - 1) : 0;
  const delayed = previous.lastSeen && dayNumber(today) - dayNumber(previous.lastSeen) >= 7;
  const retention = mode === "quiz" && delayed ? correct : previous.retention;
  return {
    ...previous, tier: due || !correct ? tier : previous.tier,
    due: due || !correct ? shiftDay(today, spacing[tier]) : previous.due,
    lastSeen: today, lastMiss: correct ? null : today,
    misses: correct ? 0 : previous.misses + (previous.lastMiss === today ? 0 : 1),
    attempts: previous.attempts + 1, retention
  };
}

export function reviewStats(study, now = new Date()) {
  const today = localDay(now);
  const monday = shiftDay(today, -((now.getDay() + 6) % 7));
  const retention = Object.values(study.cards).filter(card => typeof card.retention === "boolean");
  return {
    week: study.reviewDays.filter(day => day >= monday && day <= today).length,
    todayReviewed: study.reviewDays.includes(today),
    retentionTotal: retention.length, retained: retention.filter(card => card.retention).length
  };
}
