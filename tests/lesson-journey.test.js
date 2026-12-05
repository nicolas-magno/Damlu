import test from 'node:test';
import assert from 'node:assert/strict';
import { createLearningTrail, lessonPhase, lessonMetrics, lessonQuestion } from '../dist/learning-trail.js';
import { createLessonJourney, nextJourneyPractice, cleanJourney, quizPosition } from '../dist/lesson-journey.js';
import { placementQuestions } from '../dist/learning-levels.js';
import { courseLessons } from '../dist/learning-courses.js';
import { learningContext } from '../dist/learning-context.js';

function learner() {
  const data = new Map(), storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  const open = () => createLearningTrail({ account: 'journey', storage });
  const trail = open(); trail.setAudience('adult');
  placementQuestions.adult.forEach((q, i) => trail.recordPlacement(i, i < 3 ? q.correct : (q.correct + 1) % 4));
  return { trail, open, data };
}
const result = { answer: 'Participação com risco de perda.', assessmentAnswer: 'Participação com risco de perda.',
  result: { criteria: [true, true], summary: 'Você separou participação de rendimento.', feedback: ['Participação.', 'Risco.'] } };

test('lesson orders vary, contain both formats and preserve order on reload, including a practical first step', () => {
  const orders = new Set();
  for (let seed = 1; seed <= 30; seed++) {
    let value = seed;
    const random = () => { value = (value * 1664525 + 1013904223) >>> 0; return value / 2 ** 32; };
    const journey = createLessonJourney('cota', random);
    assert.deepEqual(new Set(journey.items.map(item => item.kind)), new Set(['explanation', 'calculation']));
    assert.deepEqual(cleanJourney(journey, 'cota').items.map(item => item.before), journey.items.map(item => item.before));
    orders.add(journey.items.map(item => `${item.kind}:${item.before}`).join(','));
  }
  assert.ok(orders.size > 8);
  const { trail, open } = learner();
  trail.startJourney('cota', () => .99);
  assert.equal(nextJourneyPractice(trail.lesson('cota')).before, 0);
  assert.deepEqual(open().lesson('cota').journey, trail.lesson('cota').journey);
  assert.equal(trail.record('cota', 'pre', { score: 100, missing: [] }), false, 'A pending practical cannot be skipped by submitting a quiz');
  assert.equal(trail.startJourney('risk'), false, 'A locked lesson cannot be started');
});

test('a practical draft and assessed answer resume without losing text or accepting an unassessed continuation', () => {
  const { trail, open } = learner(); trail.startJourney('cota', () => .99);
  const task = nextJourneyPractice(trail.lesson('cota'));
  assert.equal(trail.advanceJourney('cota', task.id), false);
  assert.equal(trail.saveJourneyActivity('cota', task.id, { answer: 'Ainda escrevendo...' }), true);
  assert.equal(open().lesson('cota').journey.items[0].draft.answer, 'Ainda escrevendo...');
  assert.equal(trail.saveJourneyActivity('cota', task.id, result), true);
  const resumed = open();
  assert.equal(resumed.lesson('cota').journey.items[0].draft.result.summary, result.result.summary);
  assert.equal(resumed.advanceJourney('cota', 'wrong-task'), false);
  resumed.saveJourneyActivity('cota', task.id, { ...result, answer: 'Edited after assessment' });
  assert.equal(resumed.advanceJourney('cota', task.id), false);
  resumed.saveJourneyActivity('cota', task.id, result);
  assert.equal(resumed.advanceJourney('cota', task.id), true);
  assert.equal(resumed.advanceJourney('cota', task.id), false, 'Continuation is idempotent');
});

test('completion and XP wait for every scheduled practical; existing finished lessons are preserved', () => {
  const { trail, open } = learner();
  trail.startJourney('cota', () => 0);
  for (let guard = 0; guard < 14 && lessonPhase(trail.lesson('cota')) !== 'summary'; guard++) {
    const record = trail.lesson('cota'), task = nextJourneyPractice(record);
    if (task) {
      trail.saveJourneyActivity('cota', task.id, task.kind === 'calculation'
        ? { prediction: '197', numericFeedback: { correct: true, answer: '197' } } : result);
      trail.advanceJourney('cota', task.id); continue;
    }
    const phase = lessonPhase(record);
    trail.record('cota', phase, phase === 'practice' ? true : { score: 100, missing: [] }, record.practice.indexOf(null));
  }
  assert.equal(lessonMetrics(trail.lesson('cota')).completed, true);
  assert.equal(open().lesson('cota').journey.items.every(item => item.done), true);
  assert.equal(trail.select('risk'), true);
  assert.equal(trail.startJourney('cota'), false, 'Finished records do not gain new requirements');
});

test('all quiz questions and selected answers are reconstructed for both audiences and all levels', () => {
  let checked = 0;
  for (const audience of ['adult', 'teen']) for (const level of ['beginner', 'intermediate', 'advanced']) {
    for (const topic of courseLessons(audience, level)) for (const [phase, index] of [['pre'], ['post'], ['practice', 0], ['practice', 1], ['challenge'], ['review', 0], ['review', 1]]) {
      const question = lessonQuestion(topic, index, phase, audience, level);
      for (const locale of ['pt', 'en']) {
        const raw = { kind: 'quiz', topic, audience, level, phase, index, choice: question.correct, submitted: false };
        const draft = learningContext(raw, locale);
        assert.equal(draft.question, question[locale]); assert.equal(draft.answer, question.options[locale][question.correct]);
        assert.equal(draft.stage, 'draft'); assert.equal(Object.hasOwn(draft, 'expected'), false);
        const assessed = learningContext({ ...raw, submitted: true }, locale);
        assert.equal(assessed.correct, true); assert.equal(assessed.expected, question.options[locale][question.correct]); checked++;
      }
    }
  }
  assert.equal(checked, 462);
  assert.throws(() => learningContext({ kind: 'quiz', topic: 'cota', audience: 'adult', level: 'intermediate', phase: 'practice', index: 8 }));
});

test('every lesson at every level finishes its mixed sequence without losing the audience or level', () => {
  for (const audience of ['adult', 'teen']) for (const [level, correct] of [['beginner', 0], ['intermediate', 3], ['advanced', 5]]) {
    const data = new Map(), storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
    const open = () => createLearningTrail({ account: audience + level, storage });
    let trail = open(); trail.setAudience(audience);
    placementQuestions[audience].forEach((q, i) => trail.recordPlacement(i, i < correct ? q.correct : (q.correct + 1) % 4));
    for (const id of courseLessons(audience, level)) {
      assert.equal(trail.startJourney(id, () => .99), true);
      trail = open(); assert.equal(trail.lesson(id).level, level);
      let practices = 0;
      for (let guard = 0; guard < 16 && lessonPhase(trail.lesson(id)) !== 'summary'; guard++) {
        const record = trail.lesson(id), task = nextJourneyPractice(record);
        if (task) {
          trail.saveJourneyActivity(id, task.id, task.kind === 'calculation' ? { prediction: '0', numericFeedback: { correct: false, answer: '0' } } : result);
          assert.equal(trail.advanceJourney(id, task.id), true); practices++; continue;
        }
        const phase = lessonPhase(record);
        assert.equal(trail.record(id, phase, phase === 'practice' ? true : { score: 100, missing: [] }, record.practice.indexOf(null)), true);
      }
      assert.equal(practices, 2); assert.equal(lessonMetrics(trail.lesson(id)).completed, true, audience + level + id);
    }
  }
});
