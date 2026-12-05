import { lessonQuestion } from "./learning-trail.js";
import { courseLessons } from "./learning-courses.js";

export function quizContext(raw, locale) {
  const { topic, audience, level, phase, index } = raw;
  if (!["adult", "teen"].includes(audience) || !["beginner", "intermediate", "advanced"].includes(level) ||
      !courseLessons(audience, level).includes(topic) || !["pre", "post", "practice", "review", "challenge"].includes(phase) ||
      ["practice", "review"].includes(phase) && ![0, 1].includes(index)) throw new TypeError("Invalid quiz context");
  const exercise = lessonQuestion(topic, index, phase, audience, level);
  const choice = raw.choice ?? null;
  if (choice !== null && (!Number.isInteger(choice) || !Object.hasOwn(exercise.options.pt, choice))) throw new TypeError("Invalid quiz answer");
  const submitted = raw.submitted === true && choice !== null;
  return { kind: "quiz", topic, audience, level, phase, ...(index === undefined ? {} : { index }),
    question: exercise[locale], options: exercise.options[locale], choice,
    answer: choice === null ? "" : exercise.options[locale][choice], stage: submitted ? "assessed" : "draft",
    ...(submitted ? { correct: choice === exercise.correct, expected: exercise.options[locale][exercise.correct] } : {}) };
}
