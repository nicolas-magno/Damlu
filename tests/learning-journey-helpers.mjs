import assert from 'node:assert/strict';
import { learningCalculation } from '../dist/learning-calculations.js';
import { learningContext } from '../dist/learning-context.js';
import { coachExercise, coachText } from '../dist/learning-coach-content.js';

export async function mockLearningAssessments(page) {
  await page.route('**/api/learning/assess', route => {
    const input = route.request().postDataJSON();
    return route.fulfill({ status: 200, json: input.kind === 'calculation'
      ? { correct: Number(input.answer) === learningCalculation(input.topic, input.values).answer,
        expected: learningCalculation(input.topic, input.values).answer, summary: `Sua previsão ${input.answer} foi comparada com os valores da atividade.`, source: 'deepseek' }
      : { criteria: [true, true], feedback: ['Você explicou o primeiro ponto.', 'Você explicou o segundo ponto.'], summary: `Você explicou: ${input.answer}`, source: 'deepseek' } });
  });
  await page.route('**/api/chat', route => {
    const turn = route.request().postDataJSON();
    if (turn.practice?.kind !== 'quiz') return route.fallback();
    const quiz = learningContext(turn.practice, turn.locale);
    return route.fulfill({ status: 200, json: { reply: quiz.stage === 'assessed'
      ? `Você marcou “${quiz.answer}”. A alternativa correta é “${quiz.expected}”.`
      : 'Separe quantas partes a pessoa tem do que pode acontecer com o valor dessas partes.', source: 'deepseek' } });
  });
}

export async function currentLessonSnapshot(page) {
  return page.evaluate(() => {
    const profile = document.querySelector('.learn-session')?.dataset.audience;
    const values = Object.entries(localStorage).filter(([key]) => /^damlu-learning-v2:[^:]+/.test(key) && !key.endsWith(':sync'));
    const state = values.map(([, value]) => JSON.parse(value)).find(state => state.audience === profile);
    const course = state?.courses[profile];
    return course ? { topic: course.selected, audience: profile, record: course.lessons[course.selected] } : null;
  });
}

export async function finishPracticalStep(page) {
  const { topic, record } = await currentLessonSnapshot(page);
  const task = record.journey.items.find(item => !item.done);
  if (await page.locator('#learning-prediction').count()) {
    const values = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-lab-value]')].map(field =>
      [field.dataset.labValue, field.type === 'checkbox' ? field.checked : Number(field.value)])));
    await page.locator('#learning-prediction').fill(String(learningCalculation(topic, values).answer));
    await page.locator('[data-action="lab-check-number"]').click();
  } else {
    const locale = await page.evaluate(() => document.documentElement.lang.startsWith('en') ? 'en' : 'pt');
    await page.locator('#learning-explanation').fill(coachText(coachExercise(topic, task.variant).example, locale));
    await page.locator('[data-action="lab-assess-text"]').click();
  }
  await page.locator('[data-action="lab-continue"]:enabled').waitFor();
  await page.locator('[data-action="lab-continue"]').click();
}

export async function finishPracticalSteps(page) {
  for (let i = 0; i < 3 && await page.locator('.learn-embedded-practice').count(); i++) await finishPracticalStep(page);
  assert.equal(await page.locator('.learn-embedded-practice').count(), 0);
}
