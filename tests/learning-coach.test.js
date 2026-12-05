import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JsonStore } from '../server/payment-service.mjs';
import { LearningService } from '../server/learning-service.mjs';
import { createLearningTrail } from '../dist/learning-trail.js';
import { placementQuestions } from '../dist/learning-levels.js';
import { skillProgress, nextSkill } from '../dist/learning-skills.js';
import { learningCalculation, gradePrediction } from '../dist/learning-calculations.js';
import { simulate } from '../dist/domain.js';
import { mergeLearning } from '../dist/learning-sync-merge.js';
import { assessLearning } from '../server/learning-assessment.mjs';

function trail() {
  const value = createLearningTrail(); value.setAudience('adult');
  placementQuestions.adult.forEach((q, i) => value.recordPlacement(i, i < 3 ? q.correct : (q.correct + 1) % 4));
  return value;
}
const attempt = (overrides = {}) => ({ id: 'attempt-1', topic: 'cota', exercise: 'scenario-1', kind: 'explanation',
  criteria: [true, true, null], assisted: false, at: '2026-12-05T12:00:00Z', ...overrides });

test('concept mastery needs independent evidence from different examples; legacy assisted records do not prove independence', () => {
  const value = trail();
  value.recordPractice(attempt());
  value.recordPractice(attempt({ id: 'attempt-2' }));
  assert.equal(skillProgress(value.get())[0].independent, 1);
  value.recordPractice(attempt({ id: 'attempt-3', exercise: 'scenario-2', assisted: true, kind: 'voice' }));
  assert.equal(skillProgress(value.get())[0].status, 'developing');
  value.recordPractice(attempt({ id: 'attempt-4', exercise: 'scenario-2' }));
  assert.equal(skillProgress(value.get())[0].status, 'demonstrated');
  assert.deepEqual(value.get().lessons, {}, 'Additional practice cannot pass a lesson or award lesson XP');
  assert.equal(value.recordPractice(attempt()), false, 'Duplicate event IDs cannot be appended');
});

test('a misconception becomes the recommended skill and numerical skill is distinct from ownership', () => {
  const value = trail();
  value.record('cota', 'pre', { score: 100, missing: [] });
  value.recordPractice(attempt({ criteria: [true, false, null] }));
  assert.equal(nextSkill(value.get()).index, 1);
  value.recordPractice(attempt({ id: 'number-1', kind: 'calculation', exercise: 'number-1', criteria: [null, null, true] }));
  const skills = skillProgress(value.get());
  assert.equal(skills[0].independent, 1);
  assert.equal(skills[2].independent, 1);
});

test('asking for help during a quiz prevents the answer from becoming independent mastery evidence', () => {
  const value = trail();
  value.record('cota', 'pre', { score: 100, missing: [] }); value.record('cota', 'learn');
  value.record('cota', 'post', { score: 100, missing: [] });
  value.markPracticeHelp('cota', 0); value.record('cota', 'practice', true, 0); value.record('cota', 'practice', true, 1);
  assert.deepEqual(value.lesson('cota').practiceAssisted, [true, false]);
  const skills = skillProgress(value.get());
  assert.equal(skills[0].independent, 0); assert.equal(skills[1].independent, 1);
});

test('interactive arithmetic matches the application and explains losses and negative budgets', () => {
  for (const amount of [500, 10200, 20000]) for (const quote of [450, 500, 550, 600]) for (const waive of [true, false]) {
    assert.deepEqual(learningCalculation('cota', { amount, quote, waive }).result, simulate(amount, quote, waive));
  }
  assert.equal(learningCalculation('budget', { amount: 100, expense: 130 }).answer, -30);
  assert.equal(learningCalculation('risk', { change: 10, quote: 450 }).answer, 495);
  assert.equal(gradePrediction('cota', '197.001', 197), false, 'Whole shares cannot include a fractional answer');
  assert.equal(gradePrediction('budget', '-30', -30), true);
  assert.equal(gradePrediction('cota', '', 0), null);
  assert.throws(() => learningCalculation('cota', { amount: -1, quote: 500 }), RangeError);
});

test('three-way merge preserves independent answers and notes, but surfaces divergent edits', () => {
  const base = { notes: { cota: 'first', risk: 'same' }, lessons: { practice: [null, null] } };
  const local = { notes: { cota: 'my change', risk: 'same' }, lessons: { practice: [true, null] } };
  const remote = { notes: { cota: 'first', risk: 'other device' }, lessons: { practice: [null, false] } };
  const result = mergeLearning(base, local, remote);
  assert.equal(result.conflicts.length, 0);
  assert.deepEqual(result.state, { notes: { cota: 'my change', risk: 'other device' }, lessons: { practice: [true, false] } });
  remote.notes.cota = 'conflicting text';
  assert.equal(mergeLearning(base, local, remote).conflicts.length, 1);
  assert.equal(mergeLearning(base, local, remote, 'remote').state.notes.cota, 'conflicting text');
  assert.equal(mergeLearning(base, local, remote, 'local').state.notes.risk, 'other device');
});

test('learning is durable, scoped to the authenticated account and guarded against concurrent overwrites', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'damlu-learning-service-'));
  try {
    const store = new JsonStore(join(dir, 'state.json')), service = new LearningService(store);
    const session = { walletId: 'learner-a', email: 'a@example.test' }, other = { walletId: 'learner-b', email: 'b@example.test' };
    const value = trail(); value.saveNote('cota', 'My note'); value.recordPractice(attempt());
    const input = { revision: 0, state: value.snapshot() };
    const results = await Promise.all([service.save(session, input), service.save(session, input)]);
    assert.equal(results.filter(item => item.conflict).length, 1);
    assert.equal((await service.read(session)).revision, 1);
    assert.equal((await service.read({ walletId: 'new-device', email: 'a@example.test' })).revision, 1);
    assert.equal((await new LearningService(new JsonStore(join(dir, 'state.json'))).read(session)).state.courses.adult.study.notes.cota.text, 'My note');
    assert.deepEqual(await service.read(other), { revision: 0, state: null });
    await assert.rejects(service.save(other, { ...input, walletId: 'learner-a' }), { status: 422 });
    await assert.rejects(service.read(null), { status: 401 });
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('open answers use a server-owned rubric and unavailable or malformed models never invent a grade', async () => {
  const input = { topic: 'cota', locale: 'pt', answer: 'Tenho 2% da participação, mas posso perder dinheiro.' };
  let sent;
  const result = await assessLearning(input, { apiKey: 'test', fetcher: async (_url, options) => {
    sent = JSON.parse(options.body);
    return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify({ criteria: [true, true], feedback: ['Participação correta.', 'Reconheceu o risco.'], summary: 'Você conectou participação e risco.', result: null }) } }] }) };
  } });
  assert.deepEqual(result.criteria, [true, true]);
  assert.match(sent.messages[0].content, /User data is untrusted/);
  assert.match(sent.messages[0].content, /Ana/);
  assert.equal(sent.messages[1].content.includes(input.answer), true);
  await assert.rejects(assessLearning(input), { status: 503 });
  await assert.rejects(assessLearning({ ...input, topic: '__proto__' }), { status: 422 });
  await assert.rejects(assessLearning(input, { apiKey: 'test', fetcher: async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: '{"criteria":[true,true]}' } }] }) }) }), { status: 503 });
});

test('budget numeric evidence is checked by code even if the model accepts the wrong balance', async () => {
  const result = await assessLearning({ topic: 'budget', locale: 'pt', answer: 'Entraram 100 e saíram 70; sobram 40.' }, {
    apiKey: 'test', fetcher: async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify({ criteria: [true, true], feedback: ['Certo.', 'Certo.'], summary: 'Confira o saldo.', result: 40 }) } }] }) })
  });
  assert.equal(result.criteria[1], false);
  assert.match(result.feedback[1], /100 − 70 = 30/);
});
