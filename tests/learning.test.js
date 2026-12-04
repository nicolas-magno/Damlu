import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateConcept} from '../dist/learning.js';
import { courseStats, createLearningTrail, gradeLessonChoice, lessonMetrics, lessonPhase, lessonQuestion } from '../dist/learning-trail.js';
import { courseLessons, courseSections } from '../dist/learning-courses.js';
import { placementQuestions, placementResult } from '../dist/learning-levels.js';
import { reviewStats } from '../dist/learning-practice.js';
import { courseStories } from '../dist/learning-stories.js';

function place(trail, audience, correct = 3) {
  trail.setAudience(audience);
  placementQuestions[audience].forEach((question, index) => trail.recordPlacement(index, index < correct ? question.correct : question.options.pt.length - 1));
}

function finishLesson(trail, id) {
  const result = { score: 100, missing: [] };
  assert.equal(trail.record(id, 'pre', result), true);
  assert.equal(trail.record(id, 'learn'), true);
  assert.equal(trail.record(id, 'post', result), true);
  assert.equal(trail.record(id, 'practice', true, 0), true);
  assert.equal(trail.record(id, 'practice', true, 1), true);
  assert.equal(trail.record(id, 'challenge', result), true);
}

test('revisão espaçada retoma depois de recarregar e mede retenção em respostas com intervalo', () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  let date = new Date(2026, 11, 1, 12);
  const open = () => createLearningTrail({ storage, account: 'review-demo', now: () => date });
  let trail = open();
  place(trail, 'adult');
  assert.equal(trail.startReview('quiz'), false);
  finishLesson(trail, 'cota');
  assert.equal(trail.reviewPlan().due, 0);
  assert.equal(trail.reviewPlan().queue[0].due, '2026-12-04');
  date = new Date(2026, 11, 9, 12);
  assert.equal(trail.reviewPlan().due, 2);
  assert.equal(trail.startReview('quiz'), true);
  assert.equal(trail.finishReview(), null);
  assert.equal(trail.recordReview(0, true), true);
  trail = open();
  assert.equal(trail.startReview('cards'), true);
  assert.equal(trail.get().study.session.mode, 'quiz');
  assert.equal(trail.recordReview(0, false), false);
  assert.equal(trail.recordReview(1, false), true);
  assert.equal(trail.finishReview(), 8);
  assert.equal(trail.finishReview(), null);
  const { study, lessons } = trail.get();
  assert.deepEqual(reviewStats(study, date), { week: 1, todayReviewed: true, retentionTotal: 2, retained: 1 });
  assert.deepEqual(courseStats(lessons, date, study.reviewDays), { xp: 22, streak: 1 });
  assert.equal(study.cards['cota:0'].due, '2026-12-16');
  assert.equal(study.cards['cota:1'].due, '2026-12-10');
  date = new Date(2026, 11, 10, 12);
  assert.equal(trail.startReview('cards'), true);
  assert.deepEqual(trail.get().study.session.items, ['cota:1']);
  assert.equal(trail.recordReview(0, false), true);
  assert.equal(trail.get().study.cards['cota:1'].misses, 2);
  assert.equal(trail.finishReview(), 8);
  assert.equal(trail.startReview('quiz'), true);
  assert.equal(trail.recordReview(0, false), true);
  assert.equal(trail.recordReview(1, true), true);
  assert.equal(trail.get().study.cards['cota:1'].misses, 2);
  assert.equal(trail.finishReview(), 0);
  date = new Date(2026, 11, 11, 12);
  assert.equal(trail.startReview('quiz'), true);
  assert.equal(trail.recordReview(0, true), true);
  assert.equal(trail.finishReview(), 8);
  assert.equal(trail.get().study.cards['cota:1'].misses, 0);
  assert.equal(reviewStats(trail.get().study, date).week, 3);
  assert.equal(courseStats(trail.get().lessons, date, trail.get().study.reviewDays).streak, 3);
  date = new Date(2026, 11, 14, 12);
  assert.equal(reviewStats(trail.get().study, date).week, 0);
  place(trail, 'teen');
  assert.equal(trail.reviewPlan().queue.length, 0);
  assert.deepEqual(trail.get().study.reviewDays, []);
});

test('histórias exigem a unidade concluída e caderno separa os dados por trilha', () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  const open = () => createLearningTrail({ storage, account: 'story-demo' });
  let trail = open();
  place(trail, 'adult');
  const story = courseStories('adult', 'intermediate')[0];
  assert.equal(story.scenes.length, 3);
  assert.equal(trail.chooseStory(story.id, 0, 0), false);
  finishLesson(trail, story.lessons[0]);
  assert.equal(trail.chooseStory(story.id, 0, 0), false);
  finishLesson(trail, story.lessons[1]);
  assert.equal(trail.chooseStory(story.id, 0, 0), true);
  trail = open();
  assert.equal(trail.chooseStory(story.id, 0, 1), false);
  assert.equal(trail.chooseStory(story.id, 1, 1), true);
  assert.equal(trail.chooseStory(story.id, 2, 0), true);
  assert.equal(trail.chooseStory(story.id, 3, 0), false);
  assert.deepEqual(trail.get().study.stories[story.id], [0, 1, 0]);
  assert.equal(trail.saveNote('risk', ' Rever câmbio. '), true);
  assert.equal(trail.saveTip('risk', 'A cotação altera o valor em reais.'), true);
  assert.equal(trail.saveTip('risk', 'A cotação altera o valor em reais.'), true);
  place(trail, 'teen');
  assert.deepEqual(trail.get().study.notes, {});
  assert.equal(trail.saveNote('risk', 'Minha nota da escola.'), true);
  trail = open();
  trail.setAudience('adult');
  assert.deepEqual(trail.get().study.notes.risk, { text: 'Rever câmbio.', tips: ['A cotação altera o valor em reais.'] });
  assert.equal(trail.removeTip('risk', 'A cotação altera o valor em reais.'), true);
  assert.equal(trail.saveNote('risk', ''), true);
  assert.equal(trail.get().study.notes.risk, undefined);
});

test('avalia representação e limite da cota',()=>{
  assert.equal(evaluateConcept('cota','Uma parte do fundo, mas não garante lucro.','pt').score,100);
  assert.equal(evaluateConcept('cota','A cota garante lucro certo.','pt').status,'review');
  assert.equal(evaluateConcept('cota','não sei','pt').status,'insufficient');
});

test('identifica risco e diversificação sem promessa',()=>{
  assert.equal(evaluateConcept('risk','O ativo e o câmbio podem cair; diversificar reduz concentração, mas não garante lucro.','pt').status,'understood');
  assert.equal(evaluateConcept('risk','Diversificar garante que nunca perderei.','pt').status,'review');
});

test('avalia inglês com os mesmos limites',()=>{
  assert.equal(evaluateConcept('cota','A share is part of a fund but it does not guarantee a return.','en').status,'understood');
});

import { quizBank, quizProgress } from '../dist/learning.js';

test('domínio exige dois acertos distintos em cada conceito', () => {
  const answers = {};
  for (const [id, questions] of Object.entries(quizBank)) {
    assert.equal(questions.length, 2);
    for (const q of questions) {
      assert.equal(q.options.pt.length, 4);
      assert.equal(q.options.en.length, 4);
    }
    answers[id] = [questions[0].correct];
  }
  assert.deepEqual(quizProgress(answers), { quizScore: 5, mastered: 0, quizCompleted: false });
  for (const [id, questions] of Object.entries(quizBank)) answers[id][1] = questions[1].correct;
  assert.deepEqual(quizProgress(answers), { quizScore: 10, mastered: 5, quizCompleted: true });
});

import { projectDiversification } from '../dist/learning.js';

test('projeção desconta inflação e alterna câmbio por dez anos', () => {
  assert.deepEqual(projectDiversification(100, 0), { real: 100, dollar: 100, mixed: 100 });
  const result = projectDiversification();
  assert.ok(Math.abs(result.real - 1000 / 1.06 ** 10) < 1e-8);
  assert.ok(Math.abs(result.dollar - result.real * 1.03 ** 10 * (1.15 * .85) ** 5) < 1e-8);
  assert.ok(Math.abs(result.mixed - (result.real + result.dollar) / 2) < 1e-8);
  assert.throws(() => projectDiversification(-1), RangeError);
});

test('o diagnóstico identifica o ponto a reforçar pela alternativa escolhida', () => {
  const pre = lessonQuestion('cota', undefined, 'pre', 'adult');
  assert.deepEqual(gradeLessonChoice(pre, 0), { score: 50, missing: [1], choice: 0 });
  assert.deepEqual(gradeLessonChoice(pre, 2), { score: 50, missing: [0], choice: 2 });
  assert.deepEqual(gradeLessonChoice(pre, 1), { score: 100, missing: [], choice: 1 });
  assert.deepEqual(gradeLessonChoice(pre, 3), { score: 0, missing: [0, 1], choice: 3 });
  assert.equal(gradeLessonChoice(pre, 4), null);
});

test('a trilha preserva a primeira tentativa e retoma uma revisão após recarregar', () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  const open = account => createLearningTrail({ storage, account });
  const primary = open('school-demo');
  const id = 'budget';
  place(primary, 'teen');
  const otherTab = open('school-demo');
  primary.select(id);
  assert.equal(primary.record(id, 'pre', { score: 50, missing: [1], choice: 1, answer: 'texto de estudo' }), true);
  primary.record(id, 'learn');
  primary.record(id, 'post', { score: 100, missing: [] });
  assert.equal(primary.record(id, 'practice', true, 0), true);
  assert.equal(otherTab.record(id, 'practice', false, 0), false);
  assert.equal(otherTab.record(id, 'practice', false, 1), true);

  const resumed = open('school-demo');
  assert.equal(resumed.get().audience, 'teen');
  assert.equal(resumed.get().selected, id);
  assert.equal(lessonPhase(resumed.lesson(id)), 'review');
  assert.deepEqual(resumed.lesson(id).pre, { score: 50, missing: [1], choice: 1 });
  assert.equal(resumed.record(id, 'review', false, 1), true);
  assert.deepEqual(lessonMetrics(resumed.lesson(id)), {
    firstCorrect: 1, firstTotal: 2, reviewTotal: 1, recovered: 0, remaining: [1], completed: true
  });
  assert.equal(resumed.record(id, 'review', true, 1), true);
  assert.equal(resumed.record(id, 'review', false, 1), false);
  assert.deepEqual(lessonMetrics(open('school-demo').lesson(id)), {
    firstCorrect: 1, firstTotal: 2, reviewTotal: 1, recovered: 1, remaining: [], completed: true
  });
  assert.doesNotMatch([...data.values()][0], /texto de estudo/);
  assert.equal(lessonPhase(open('another-account').lesson(id)), 'pre');
});

test('dois acertos liberam um desafio que pode acrescentar revisão', () => {
  const trail = createLearningTrail();
  place(trail, 'adult');
  const id = 'cota';
  trail.record(id, 'pre', { score: 0, missing: [0, 1] });
  trail.record(id, 'learn');
  trail.record(id, 'post', { score: 100, missing: [] });
  trail.record(id, 'practice', true, 0);
  trail.record(id, 'practice', true, 1);
  assert.equal(lessonPhase(trail.lesson(id)), 'challenge');
  trail.record(id, 'challenge', { score: 67, missing: [1] });
  assert.equal(lessonPhase(trail.lesson(id)), 'review');
  assert.deepEqual(lessonMetrics(trail.lesson(id)).remaining, [1]);
  assert.equal(trail.record(id, 'review', true, 0), false);
  trail.record(id, 'review', true, 1);
  assert.equal(lessonPhase(trail.lesson(id)), 'summary');
});

test('cada pergunta de revisão usa outro cenário nos perfis previstos', () => {
  for (const audience of ['adult', 'teen']) {
    for (const id of courseLessons(audience)) {
      for (const index of [0, 1]) {
        const practice = lessonQuestion(id, index, 'practice', audience);
        const review = lessonQuestion(id, index, 'review', audience);
        for (const lang of ['pt', 'en']) {
          assert.notEqual(review[lang], practice[lang]);
          assert.ok(practice.options[lang][practice.correct]);
          assert.ok(review.options[lang][review.correct]);
        }
      }
    }
  }
});

test('a escolha inicial abre um percurso, com desbloqueios, XP e sequência próprios', () => {
  let time = new Date(2026, 6, 8, 15);
  const trail = createLearningTrail({ now: () => time });
  const finish = id => {
    assert.equal(trail.record(id, 'pre', { score: 33, missing: [1] }), true);
    trail.record(id, 'learn');
    trail.record(id, 'post', { score: 100, missing: [] });
    trail.record(id, 'practice', true, 0);
    trail.record(id, 'practice', true, 1);
    trail.record(id, 'challenge', { score: 100, missing: [] });
  };
  assert.equal(trail.get().audience, null);
  assert.equal(trail.select('cota'), false);
  place(trail, 'adult');
  assert.equal(trail.select('budget'), false);
  assert.equal(trail.select('risk'), false);
  assert.equal(trail.record('risk', 'pre', { score: 0, missing: [0,1] }), false);
  finish('cota');
  assert.equal(trail.select('risk'), true);
  assert.deepEqual(courseStats(trail.get().lessons, time), { xp: 14, streak: 1 });
  time = new Date(2026, 6, 9, 15);
  finish('risk');
  assert.deepEqual(courseStats(trail.get().lessons, time), { xp: 28, streak: 2 });
  assert.deepEqual(courseStats(trail.get().lessons, new Date(2026, 6, 10, 15)), { xp: 28, streak: 2 });
  assert.deepEqual(courseStats(trail.get().lessons, new Date(2026, 6, 11, 15)), { xp: 28, streak: 0 });
  assert.equal(trail.record('risk', 'challenge', { score: 100, missing: [] }), false);
  place(trail, 'teen');
  assert.equal(trail.get().selected, 'budget');
  assert.equal(lessonPhase(trail.lesson('cota')), 'pre');
  assert.deepEqual(courseStats(trail.get().lessons, time), { xp: 0, streak: 0 });
  trail.setAudience('adult');
  assert.equal(lessonPhase(trail.lesson('cota')), 'summary');
  assert.deepEqual(courseStats(trail.get().lessons, time), { xp: 28, streak: 2 });
});

test('o progresso anterior fica na trilha selecionada antes da atualização', () => {
  const old = { version: 1, audience: 'teen', selected: 'record', lessons: {
    record: { pre: { score: 33, missing: [1] }, explained: false }
  } };
  const data = new Map([['damlu-learning-v1:demo', JSON.stringify(old)]]);
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  const first = createLearningTrail({ storage, account: 'demo' });
  assert.equal(first.get().audience, null);
  place(first, 'adult');
  assert.equal(lessonPhase(first.lesson('record')), 'pre');
  const refreshed = createLearningTrail({ storage, account: 'demo' });
  place(refreshed, 'teen');
  assert.equal(refreshed.select('record'), true);
  assert.equal(lessonPhase(refreshed.lesson('record')), 'learn');
  assert.equal(refreshed.lesson('record').level, 'intermediate');
  assert.equal(refreshed.select('budget'), true);
});

test('nivelamento incompleto retoma no próximo item e cada público tem seu próprio nível', () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  const open = () => createLearningTrail({ storage, account: 'placement' });
  const first = open();
  first.setAudience('adult');
  assert.equal(first.select('cota'), false);
  assert.equal(first.recordPlacement(1, 0), false);
  assert.equal(first.recordPlacement(0, placementQuestions.adult[0].correct), true);
  const resumed = open();
  assert.equal(resumed.get().placementCount, 1);
  assert.equal(resumed.get().placement, null);
  place(resumed, 'adult', 5);
  assert.deepEqual(resumed.get().placement, { level: 'advanced', correct: 5, total: 5 });
  assert.equal(resumed.get().selected, 'risk');
  assert.equal(resumed.select('cota'), false);
  assert.equal(resumed.recordPlacement(0, 0), false);
  place(resumed, 'teen', 0);
  assert.equal(resumed.get().placement.level, 'beginner');
  assert.equal(resumed.get().selected, 'budget');
  const reloaded = open();
  reloaded.setAudience('adult');
  assert.equal(reloaded.get().placement.level, 'advanced');
});

test('a dificuldade muda a organização e o enunciado das avaliações nas duas trilhas', () => {
  for (const audience of ['adult', 'teen']) {
    const questions = placementQuestions[audience];
    assert.equal(placementResult(audience, questions.map(item => item.correct)).level, 'advanced');
    assert.equal(placementResult(audience, questions.map((item, index) => index < 4 ? item.correct : 3)).level, 'intermediate');
    assert.equal(placementResult(audience, questions.map((item, index) => index < 2 ? item.correct : 3)).level, 'beginner');
    assert.notDeepEqual(courseSections(audience, 'advanced'), courseSections(audience, 'beginner'));
    for (const lesson of courseLessons(audience)) {
      for (const phase of ['pre', 'post', 'challenge']) {
        const versions = ['beginner', 'intermediate', 'advanced'].map(level => lessonQuestion(lesson, undefined, phase, audience, level));
        assert.equal(new Set(versions.map(item => item.pt)).size, 3);
        assert.equal(new Set(versions.map(item => item.en)).size, 3);
        for (const question of versions) assert.equal(gradeLessonChoice(question, question.correct).score, 100);
      }
    }
  }
});

test('o desafio de orçamento distingue saldo incorreto de confundir entradas e saídas', () => {
  const question = lessonQuestion('budget', undefined, 'challenge', 'teen');
  assert.match(question.options.pt[question.correct], /R\$ 25/);
  assert.match(question.options.en[question.correct], /\$25/);
  assert.deepEqual(gradeLessonChoice(question, 0), { score: 50, missing: [1], choice: 0 });
  assert.deepEqual(gradeLessonChoice(question, 2), { score: 0, missing: [0, 1], choice: 2 });
});

test('todas as lições têm diagnóstico, avaliação e desafio com alternativas bilíngues', () => {
  for (const audience of ['adult', 'teen']) {
    for (const id of courseLessons(audience)) {
      const phases = ['pre', 'post', 'challenge'];
      const checks = phases.map(phase => lessonQuestion(id, undefined, phase, audience));
      for (const lang of ['pt', 'en']) {
        assert.equal(new Set(checks.map(question => question[lang])).size, phases.length);
        for (const question of checks) {
          assert.equal(question.options[lang].length, question.missing.length);
          assert.equal(new Set(question.options[lang]).size, question.options[lang].length);
          assert.deepEqual(question.missing.flatMap((points, index) => points.length ? [] : [index]), [question.correct]);
        }
      }
    }
  }
});
