import { quizBank } from "./learning.js";
import { learningAssessments } from "./learning-assessments.js";
import { lessonExercises } from "./learning-exercises.js";
import { courseAudiences, courseLessons } from "./learning-courses.js";
import { advancedChecks, beginnerChecks, levelNames, placementQuestions, placementResult } from "./learning-levels.js";
import { cleanStudy, emptyStudy, localDay, nextReviewItems, notebookLimit, reviewXp, studyQueue, updateCard, validDay } from "./learning-practice.js";
import { courseStories } from "./learning-stories.js";
import { cleanPractice } from "./learning-skills.js";
import { cleanJourney, createJourneyActions, nextJourneyPractice } from "./lesson-journey.js";

export function lessonQuestion(id, index, phase, audience, level = "intermediate") {
  const base = learningAssessments[id][audience];
  const assessments = {
    beginner: { pre: beginnerChecks[audience][id], post: base.pre, challenge: base.post },
    intermediate: base,
    advanced: { pre: base.post, post: base.challenge, challenge: advancedChecks[audience][id] }
  };
  const assessment = assessments[level][phase];
  if (phase === "pre") return {
    ...assessment,
    options: { pt: [...assessment.options.pt, "Ainda não sei"], en: [...assessment.options.en, "I don't know yet"] },
    missing: [...assessment.missing, [0, 1]]
  };
  if (assessment) return assessment;
  const point = lessonExercises[id].points[index];
  const practice = audience === "teen" ? point.school : quizBank[id][index];
  const review = audience === "teen" ? point.schoolReview : point.review;
  return (phase === "review") !== (level === "advanced") ? review : practice;
}

export function gradeLessonChoice(question, choice) {
  if (!Number.isInteger(choice) || choice < 0 || choice >= question.options.pt.length) return null;
  if (!question.missing) return choice === question.correct;
  const missing = question.missing[choice];
  return { score: 100 - 50 * missing.length, missing, choice };
}

const blankLesson = () => ({
  pre: null, explained: false, post: null, practice: [null, null], practiceAssisted: [null, null], challenge: null, reviews: [null, null]
});

export function reviewPoints(record) {
  return [...new Set([
    ...record.practice.flatMap((correct, index) => correct === false ? [index] : []),
    ...(record.challenge?.missing ?? [])
  ])];
}

export function lessonPhase(record) {
  if (!record.pre) return "pre";
  if (!record.explained) return "learn";
  if (!record.post) return "post";
  if (record.practice.includes(null)) return "practice";
  if (!record.challenge && record.practice.every(Boolean)) return "challenge";
  if (reviewPoints(record).some(index => record.reviews[index] === null)) return "review";
  return record.journey?.items.some(item => !item.done) ? "application" : "summary";
}

export function lessonMetrics(record) {
  const targeted = reviewPoints(record);
  const remaining = targeted.filter(index => record.reviews[index] !== true);
  return {
    firstCorrect: record.practice.filter(correct => correct === true).length,
    firstTotal: record.practice.filter(correct => correct !== null).length,
    reviewTotal: targeted.length,
    recovered: targeted.length - remaining.length,
    remaining,
    completed: lessonPhase(record) === "summary"
  };
}

function cleanAssessment(value) {
  if (![0, 33, 50, 67, 100].includes(value?.score) || !Array.isArray(value.missing)) return null;
  const result = { score: value.score, missing: [0, 1].filter(index => value.missing.includes(index)) };
  if ([0, 1, 2, 3].includes(value.choice)) result.choice = value.choice;
  return result;
}

function cleanAnswers(values) {
  return [0, 1].map(index => typeof values?.[index] === "boolean" ? values[index] : null);
}

export function nextCourseLesson(audience, records, level) {
  return courseLessons(audience, level).find(id => !lessonMetrics(records[id] ?? blankLesson()).completed);
}

export function earnedLessonXp(record) {
  const metrics = lessonMetrics(record);
  return metrics.completed ? 10 + 2 * metrics.firstCorrect : 0;
}

export function courseStats(records, now = new Date(), reviewDays = []) {
  const completed = Object.values(records).filter(record => lessonMetrics(record).completed);
  const days = new Set([...completed.map(record => record.completedOn).filter(Boolean), ...reviewDays]);
  const cursor = new Date(now);
  if (!days.has(localDay(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (days.has(localDay(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return { xp: completed.reduce((sum, record) => sum + earnedLessonXp(record), reviewDays.length * reviewXp), streak };
}

function reviewPlan(course, today) {
  const completed = Object.fromEntries(Object.entries(course.lessons).filter(([, record]) => lessonMetrics(record).completed));
  return studyQueue(completed, course.study, today);
}

export function createLearningTrail({ storage, account, now = () => new Date() } = {}) {
  const suffix = account ? encodeURIComponent(account) : null;
  const key = suffix ? `damlu-learning-v2:${suffix}` : null;
  const initial = { audience: null, courses: {} };
  const freshCourse = audience => ({ selected: courseLessons(audience)[0], lessons: {}, placement: [], study: emptyStudy() });
  let unavailable = false;

  function cleanCourse(raw, audience) {
    const questions = placementQuestions[audience];
    const placement = [];
    for (const [index, choice] of (Array.isArray(raw?.placement) ? raw.placement.slice(0, questions.length) : []).entries()) {
      if (!Number.isInteger(choice) || !Object.hasOwn(questions[index].options.pt, choice)) break;
      placement.push(choice);
    }
    const level = placementResult(audience, placement)?.level;
    const order = courseLessons(audience, level);
    const lessons = {};
    for (const id of order) {
      const record = raw?.lessons?.[id];
      const pre = cleanAssessment(record?.pre);
      const journey = cleanJourney(record?.journey, id);
      if (!pre && !journey) continue;
      const explained = Boolean(pre) && record.explained === true;
      const post = explained ? cleanAssessment(record.post) : null;
      const practice = post ? cleanAnswers(record.practice) : [null, null];
      lessons[id] = {
        pre, explained, post, practice, practiceAssisted: cleanAnswers(record.practiceAssisted), level: Object.hasOwn(levelNames, record.level) ? record.level : level ?? "intermediate",
        challenge: practice.every(Boolean) ? cleanAssessment(record.challenge) : null,
        reviews: practice.includes(null) ? [null, null] : cleanAnswers(record.reviews)
      };
      if (journey) lessons[id].journey = journey;
      if (lessonPhase(lessons[id]) === "summary" && validDay(record.completedOn)) {
        lessons[id].completedOn = record.completedOn;
      }
    }
    const completed = order.filter(id => lessons[id] && lessonMetrics(lessons[id]).completed);
    const stories = courseStories(audience, level).filter(story => story.lessons.every(id => completed.includes(id)));
    const study = cleanStudy(raw?.study, order, completed, stories.map(story => story.id));
    return { selected: order.includes(raw?.selected) ? raw.selected : order[0], lessons, placement, study };
  }

  function load() {
    if (!key || !storage || unavailable) return null;
    try {
      const raw = JSON.parse(storage.getItem(key) ?? storage.getItem(`damlu-learning-v1:${suffix}`) ?? "null");
      if (raw?.version === 1) {
        const audience = raw.audience === "teen" ? "teen" : "adult";
        return { audience: null, courses: { [audience]: cleanCourse(raw, audience) } };
      }
      if (raw?.version !== 2) return null;
      return {
        audience: courseAudiences.includes(raw.audience) ? raw.audience : null,
        courses: Object.fromEntries(courseAudiences.map(audience => [audience, cleanCourse(raw.courses?.[audience], audience)]))
      };
    } catch {
      return null;
    }
  }

  let state = load() ?? initial;
  function update(change) {
    const current = load() ?? state;
    state = change(current);
    if (state === current || !key || !storage) return;
    try {
      storage.setItem(key, JSON.stringify({ version: 2, ...state }));
      unavailable = false;
    } catch {
      unavailable = true;
    }
  }

  function record(id, phase, value, index) {
    const audience = state.audience;
    if (!audience) return false;
    let recorded = false;
    update(current => {
      const course = current.courses[audience] ?? freshCourse(audience);
      const level = placementResult(audience, course.placement)?.level;
      if (!level || !courseLessons(audience, level).includes(id)) return current;
      const prior = course.lessons[id] ?? blankLesson();
      if (nextJourneyPractice(prior)) return current;
      if (!prior.pre && id !== nextCourseLesson(audience, course.lessons, level)) return current;
      const stage = lessonPhase(prior);
      const retry = phase === "review" && stage === "summary";
      if (stage !== phase && !retry) return current;

      let next;
      if (phase === "pre" || phase === "post" || phase === "challenge") {
        const assessment = cleanAssessment(value);
        if (!assessment) return current;
        next = { ...prior, [phase]: assessment, level: prior.level ?? level };
      } else if (phase === "learn") {
        next = { ...prior, explained: true };
      } else if (phase === "practice" || phase === "review") {
        if (![0, 1].includes(index) || typeof value !== "boolean") return current;
        const answers = [...(phase === "practice" ? prior.practice : prior.reviews)];
        if (phase === "practice" && index !== answers.indexOf(null)) return current;
        if (phase === "review" && (!reviewPoints(prior).includes(index) || answers[index] === true)) return current;
        answers[index] = value;
        next = { ...prior, [phase === "practice" ? "practice" : "reviews"]: answers };
        if (phase === "practice") next.practiceAssisted = [0, 1].map(point => point === index ? prior.practiceAssisted?.[index] === true : prior.practiceAssisted?.[point] ?? null);
      } else return current;

      if (stage !== "summary" && lessonPhase(next) === "summary") next.completedOn = localDay(now());
      recorded = true;
      return { audience, courses: { ...current.courses, [audience]: { ...course, lessons: { ...course.lessons, [id]: next } } } };
    });
    return recorded;
  }

  function updateStudy(change) {
    const audience = state.audience;
    if (!audience) return null;
    let updated = null;
    update(current => {
      const course = current.courses[audience];
      const level = course && placementResult(audience, course.placement)?.level;
      if (!level) return current;
      updated = change(course, level, localDay(now()), audience);
      if (!updated || updated === course.study) return current;
      return { audience, courses: { ...current.courses, [audience]: { ...course, study: updated } } };
    });
    return updated;
  }

  return {
    ...createJourneyActions({ update, freshLesson: blankLesson, now, lessonPhase, courseLessons, placementResult }),
    snapshot: () => structuredClone({ version: 2, ...state }),
    reload() { state = load() ?? state; },
    get() {
      const audience = state.audience;
      const course = state.courses[audience] ?? freshCourse("adult");
      const placement = audience ? placementResult(audience, course.placement) : null;
      return { audience, selected: course.selected, lessons: course.lessons, placement, placementCount: course.placement.length, study: course.study };
    },
    lesson: id => state.courses[state.audience]?.lessons[id] ?? blankLesson(),
    markPracticeHelp(id, index) {
      update(current => {
        const audience = current.audience, course = current.courses[audience], prior = course?.lessons[id];
        if (!prior || lessonPhase(prior) !== "practice" || prior.practice.indexOf(null) !== index || prior.practiceAssisted?.[index] === true) return current;
        const practiceAssisted = [0, 1].map(point => point === index ? true : prior.practiceAssisted?.[point] ?? null);
        return { ...current, courses: { ...current.courses, [audience]: { ...course, lessons: { ...course.lessons, [id]: { ...prior, practiceAssisted } } } } };
      });
    },
    select(selected) {
      const audience = state.audience;
      if (!audience) return false;
      let opened = false;
      update(current => {
        const course = current.courses[audience] ?? freshCourse(audience);
        const level = placementResult(audience, course.placement)?.level;
        if (!level || !courseLessons(audience, level).includes(selected)) return current;
        if (!course.lessons[selected]?.pre && nextCourseLesson(audience, course.lessons, level) !== selected) return current;
        opened = true;
        return { audience, courses: { ...current.courses, [audience]: { ...course, selected } } };
      });
      return opened;
    },
    setAudience(audience) {
      if (!courseAudiences.includes(audience)) return;
      update(current => ({ audience, courses: { ...current.courses, [audience]: current.courses[audience] ?? freshCourse(audience) } }));
    },
    recordPlacement(index, choice) {
      const audience = state.audience;
      if (!audience) return false;
      const question = placementQuestions[audience][index];
      if (!question || !Number.isInteger(choice) || !Object.hasOwn(question.options.pt, choice)) return false;
      let recorded = false;
      update(current => {
        const course = current.courses[audience] ?? freshCourse(audience);
        if (index !== course.placement.length) return current;
        const placement = [...course.placement, choice];
        const level = placementResult(audience, placement)?.level;
        const selected = level ? nextCourseLesson(audience, course.lessons, level) ?? course.selected : course.selected;
        recorded = true;
        return { audience, courses: { ...current.courses, [audience]: { ...course, selected, placement } } };
      });
      return recorded;
    },
    reviewPlan() {
      const today = localDay(now());
      const course = state.courses[state.audience];
      const queue = course ? reviewPlan(course, today) : [];
      const due = queue.filter(card => card.due <= today);
      const items = nextReviewItems(queue, today);
      const recommended = (due.length ? due : queue).find(card => items.includes(card.key) && card.misses >= 2) ?? due[0];
      return { today, queue, due: due.length, recommended };
    },
    startReview(mode) {
      if (!["quiz", "cards"].includes(mode)) return false;
      return Boolean(updateStudy((course, _level, today) => {
        if (course.study.session) return course.study;
        const items = nextReviewItems(reviewPlan(course, today), today);
        if (!items.length) return null;
        return { ...course.study, session: { mode, items, answers: [] } };
      }));
    },
    recordReview(index, correct) {
      if (typeof correct !== "boolean") return false;
      return Boolean(updateStudy((course, _level, today) => {
        const { study } = course;
        const session = study.session;
        if (!session || index !== session.answers.length || index >= session.items.length) return null;
        const key = session.items[index];
        const card = reviewPlan(course, today).find(item => item.key === key);
        if (!card) return null;
        const { key: _key, ...schedule } = card;
        return { ...study, cards: { ...study.cards, [key]: updateCard(schedule, correct, session.mode, today) },
          session: { ...session, answers: [...session.answers, correct] } };
      }));
    },
    finishReview() {
      let earned = 0;
      const updated = updateStudy(({ study }, _level, today) => {
        if (!study.session || study.session.answers.length !== study.session.items.length) return null;
        const alreadyRecorded = study.reviewDays.includes(today);
        earned = alreadyRecorded ? 0 : reviewXp;
        return { ...study, reviewDays: alreadyRecorded ? study.reviewDays : [...study.reviewDays, today], session: null };
      });
      return updated ? earned : null;
    },
    chooseStory(id, index, option) {
      return Boolean(updateStudy((course, level, _today, audience) => {
        const story = courseStories(audience, level).find(item => item.id === id);
        if (!story || !story.lessons.every(lesson => course.lessons[lesson] && lessonMetrics(course.lessons[lesson]).completed)) return null;
        const choices = course.study.stories[id] ?? [];
        if (index !== choices.length || !Number.isInteger(option) || !story.scenes[index]?.choices[option]) return null;
        return { ...course.study, stories: { ...course.study.stories, [id]: [...choices, option] } };
      }));
    },
    saveNote(id, value) {
      if (typeof value !== "string") return false;
      return Boolean(updateStudy(({ study }, level, _today, audience) => {
        if (!courseLessons(audience, level).includes(id)) return null;
        const current = study.notes[id] ?? { tips: [] };
        const notes = { ...study.notes };
        const text = value.trim().slice(0, notebookLimit);
        if (text || current.tips.length) notes[id] = { ...current, text };
        else delete notes[id];
        return { ...study, notes };
      }));
    },
    recordPractice(attempt) {
      return Boolean(updateStudy(({ study }, level, _today, audience) => {
        const cleaned = cleanPractice([attempt], courseLessons(audience, level));
        if (!cleaned.length || study.practice.some(item => item.id === attempt.id)) return null;
        return { ...study, practice: [...study.practice, cleaned[0]].slice(-80) };
      }));
    },
    saveTip(id, value) {
      if (typeof value !== "string" || !value.trim()) return false;
      return Boolean(updateStudy(({ study }, level, _today, audience) => {
        if (!courseLessons(audience, level).includes(id)) return null;
        const current = study.notes[id] ?? { text: "", tips: [] };
        const tip = value.trim().slice(0, notebookLimit);
        if (current.tips.includes(tip)) return study;
        if (current.tips.length === 8) return null;
        return { ...study, notes: { ...study.notes, [id]: { ...current, tips: [...current.tips, tip] } } };
      }));
    },
    removeTip(id, tip) {
      return Boolean(updateStudy(({ study }) => {
        const current = study.notes[id];
        if (!current?.tips.includes(tip)) return null;
        const tips = current.tips.filter(saved => saved !== tip);
        const notes = { ...study.notes };
        if (current.text || tips.length) notes[id] = { ...current, tips };
        else delete notes[id];
        return { ...study, notes };
      }));
    },
    storageUnavailable: () => unavailable,
    record
  };
}
