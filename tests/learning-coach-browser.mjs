import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { finishPlacement } from './investor-browser.mjs';
import { currentLessonSnapshot } from './learning-journey-helpers.mjs';
import { lessonQuestion } from '../dist/learning-trail.js';
import { coachExercise, coachText } from '../dist/learning-coach-content.js';
import { learningContext } from '../dist/learning-context.js';
import { learningCalculation } from '../dist/learning-calculations.js';

const port = Number(process.env.COACH_BROWSER_PORT || 4201), base = `http://127.0.0.1:${port}/`;
const server = spawn(process.execPath, ['server/server.mjs'], { env: { ...process.env, PORT: String(port), DAMLU_API_RATE_WINDOW_MS: '1000',
  DAMLU_DATA_FILE: `/tmp/damlu-mixed-browser-${process.pid}.json` }, stdio: 'ignore' });
let browser, page, failedAssessment = false;
const errors = [], requests = [], sequence = [];
try {
  for (let i = 0; i < 40; i++) {
    if (await fetch(base).then(r => r.ok).catch(() => false)) break;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
  async function login(email) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
    const tab = await context.newPage(); tab.setDefaultTimeout(25000);
    tab.on('pageerror', error => { if (!/landing-scene\.js/.test(error.message)) errors.push(error.message); });
    await tab.route('**/landing-scene.js', route => route.abort());
    await tab.route('**/api/chat', route => {
      const input = route.request().postDataJSON(), activity = learningContext(input.practice, input.locale); requests.push(input);
      return route.fulfill({ status: 200, json: { reply: `Estou olhando a questão: ${activity.question} Sua resposta: ${activity.answer || 'ainda não enviada'}.`, source: 'deepseek' } });
    });
    await tab.route('**/api/learning/assess', route => {
      const input = route.request().postDataJSON(); requests.push(input);
      if (input.kind === 'calculation') return route.fulfill({ status: 200, json: { correct: Number(input.answer) === learningCalculation(input.topic, input.values).answer,
        summary: `Você previu ${input.answer}; vamos conferir os números desta atividade.`, source: 'deepseek' } });
      if (!failedAssessment) { failedAssessment = true; return route.fulfill({ status: 503, json: { message: 'Unavailable' } }); }
      return route.fulfill({ status: 200, json: { criteria: [true, true], feedback: ['Você explicou a primeira ideia.', 'Você explicou a segunda ideia.'],
        summary: `Sua explicação foi: ${input.answer}`, source: 'deepseek' } });
    });
    await tab.goto(base + '#education'); await tab.getByLabel('E-mail').fill(email);
    await tab.getByRole('button', { name: 'Entrar com e-mail' }).click(); await tab.locator('.app-shell').waitFor();
    return tab;
  }
  const saved = tab => tab.locator('.learn-sync[data-phase="saved"]').waitFor();
  const snapshot = async tab => (await (await tab.request.get(base + 'api/learning')).json()).state;
  page = await login('mixed-journey@example.test');
  await page.getByRole('button', { name: /^Adulto/ }).click(); await finishPlacement(page, 'adult');
  assert.equal(await page.locator('[data-action="open-learning-lab"]').count(), 0);
  await page.getByRole('button', { name: 'Meu progresso', exact: true }).click();
  assert.equal(await page.getByRole('button', { name: 'Praticar', exact: true }).count(), 0);
  await page.getByRole('button', { name: 'Trilha', exact: true }).click(); await page.locator('[data-lesson="cota"]').click();
  await page.getByRole('heading', { name: 'Mini aula', exact: true }).waitFor();
  assert.equal(await page.locator('.learn-lab, [data-action="check-trail-choice"], .learn-lesson-practice').count(), 0);
  await page.getByRole('button', { name: 'Começar tarefa', exact: true }).click();
  const originalPlan = (await currentLessonSnapshot(page)).record.journey.items.map(({ id, kind, before }) => ({ id, kind, before }));
  let practiced = 0, quizzes = 0, testedDraft = false;
  for (let step = 0; step < 18; step++) {
    const kind = await page.locator('.learn-session').getAttribute('data-step-kind'); sequence.push(kind);
    if (kind === 'summary') break;
    if (kind === 'learn') { await page.locator('[data-action="to-post"]').click(); continue; }
    if (['calculation', 'explanation'].includes(kind)) {
      const current = await currentLessonSnapshot(page), task = current.record.journey.items.find(item => !item.done);
      await page.setViewportSize({ width: 390, height: 844 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      const activityViewport = await page.locator('#investor-main').boundingBox(), linaDock = await page.locator('#lina-widget').boundingBox();
      assert.ok(activityViewport.y + activityViewport.height <= linaDock.y, 'The integrated practice must reserve the Lina dock space immediately');
      await page.screenshot({ path: `/tmp/damlu-mixed-${kind}-mobile.png`, fullPage: true });
      await page.setViewportSize({ width: 1440, height: 1000 });
      await page.screenshot({ path: `/tmp/damlu-mixed-${kind}-desktop.png`, fullPage: true });
      assert.equal(await page.locator('.learn-lab-modes, [data-action="lab-close"], [data-action="lab-mode"]').count(), 0);
      assert.equal(await page.locator('[data-action="lab-continue"]').isDisabled(), true);
      if (kind === 'calculation') {
        const values = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-lab-value]')].map(field => [field.dataset.labValue, field.type === 'checkbox' ? field.checked : Number(field.value)])));
        await page.locator('#learning-prediction').fill(String(learningCalculation(current.topic, values).answer));
      } else {
        await page.locator('#learning-explanation').fill(coachText(coachExercise(current.topic, task.variant).example, 'pt'));
      }
      if (!testedDraft) {
        const field = kind === 'calculation' ? '#learning-prediction' : '#learning-explanation', draft = await page.locator(field).inputValue();
        await saved(page); await page.reload();
        await page.locator(`[data-lesson="${current.topic}"]`).click();
        await page.locator('.learn-embedded-practice').waitFor(); assert.equal(await page.locator(field).inputValue(), draft);
        assert.deepEqual((await currentLessonSnapshot(page)).record.journey.items.map(({ id, kind, before }) => ({ id, kind, before })), originalPlan);
        testedDraft = true;
      }
      await page.locator(`[data-action="${kind === 'calculation' ? 'lab-check-number' : 'lab-assess-text'}"]`).click();
      if (kind === 'explanation' && !await page.locator('[data-action="lab-continue"]').isEnabled()) {
        await page.waitForFunction(() => !document.querySelector('[data-action="lab-assess-text"]')?.disabled);
        if (await page.getByRole('alert').count()) await page.locator('[data-action="lab-assess-text"]').click();
      }
      await page.locator('[data-action="lab-continue"]:enabled').waitFor();
      await page.setViewportSize({ width: 390, height: 844 });
      await page.locator('[data-action="lab-continue"]').scrollIntoViewIfNeeded();
      const nextBounds = await page.locator('[data-action="lab-continue"]').boundingBox(), dockBounds = await page.locator('#lina-widget').boundingBox();
      assert.ok(nextBounds.y >= 0 && nextBounds.y + nextBounds.height <= dockBounds.y, 'Continue must be visible above Lina in a mobile practical');
      await page.screenshot({ path: `/tmp/damlu-mixed-${kind}-feedback-mobile.png`, fullPage: true });
      await page.setViewportSize({ width: 1440, height: 1000 });
      await page.locator('[data-action="open-lina"]').click();
      const response = page.waitForResponse(r => r.url().endsWith('/api/chat'));
      await page.locator('[data-action="learning-chat-hint"]').click(); await response;
      await page.waitForFunction(() => document.querySelector('#chat-history').getAttribute('aria-busy') === 'false');
      assert.equal(requests.at(-1).practice.kind, kind);
      assert.equal(requests.at(-1).history.length, 1, 'A new practical must not inherit another question\'s model history');
      assert.equal(requests.at(-1).practice.assessment.answer, kind === 'calculation' ? await page.locator('#learning-prediction').inputValue() : await page.locator('#learning-explanation').inputValue());
      await page.locator('[data-action="close-lina"]').click();
      await saved(page); const taskBeforeReload = task.id; await page.reload();
      await page.locator(`[data-lesson="${current.topic}"]`).click();
      await page.locator('.learn-embedded-practice').waitFor();
      assert.equal((await currentLessonSnapshot(page)).record.journey.items.find(item => !item.done).id, taskBeforeReload);
      await page.locator('[data-action="lab-continue"]:enabled').click(); practiced++; continue;
    }
    const current = await currentLessonSnapshot(page), index = kind === 'practice' ? current.record.practice.indexOf(null) : kind === 'review' ? current.record.reviews.indexOf(null) : undefined;
    const question = lessonQuestion(current.topic, index, kind, current.audience, 'intermediate');
    await page.locator('input[name="trail-choice"]').nth(question.correct).check(); await page.locator('[data-action="check-trail-choice"]').click();
    await page.locator('[data-action="open-lina"]').click(); const response = page.waitForResponse(r => r.url().endsWith('/api/chat'));
    await page.locator('[data-action="learning-chat-hint"]').click(); await response;
    await page.waitForFunction(() => document.querySelector('#chat-history').getAttribute('aria-busy') === 'false');
    const sent = requests.at(-1).practice; assert.equal(sent.kind, 'quiz'); assert.equal(sent.phase, kind); assert.equal(sent.choice, question.correct); assert.equal(sent.submitted, true);
    assert.equal(requests.at(-1).history.length, 1, 'A new quiz must not inherit the prior question\'s model history');
    await page.locator('[data-action="close-lina"]').click(); await page.locator('[data-action="continue-trail"]').click(); quizzes++;
  }
  assert.equal(practiced, 2); assert.equal(quizzes, 5); await page.getByRole('heading', { name: 'Lição concluída!', exact: true }).waitFor();
  assert.ok(sequence.includes('calculation') && sequence.includes('explanation'));
  assert.equal((await currentLessonSnapshot(page)).record.journey.items.every(item => item.done), true);
  await page.getByRole('button', { name: 'Continuar na trilha', exact: true }).click();
  await saved(page);
  const second = await login('mixed-journey@example.test'); await second.getByRole('heading', { name: 'Trilha da Lina' }).waitFor();
  assert.deepEqual((await snapshot(second)).courses.adult.lessons.cota.journey, (await snapshot(page)).courses.adult.lessons.cota.journey);
  await second.locator('[data-lesson="cota"]').click(); await second.getByRole('heading', { name: 'Lição concluída!', exact: true }).waitFor();
  await page.locator('[data-lesson="risk"]').click(); await page.getByRole('button', { name: 'Começar tarefa', exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await page.screenshot({ path: '/tmp/damlu-mixed-task-mobile.png', fullPage: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({ path: '/tmp/damlu-mixed-task-desktop.png', fullPage: true });
  assert.deepEqual(errors, []);
  console.log('Mixed task: mini lesson, varied quiz/practice sequence, drafts and feedback after reload, completion gates, Lina context at every step, cross-device resume and mobile passed. Sequence: ' + sequence.join(', '));
} catch (error) {
  if (page) { console.error(page.url(), await page.locator('body').innerText()); await page.screenshot({ path: '/tmp/damlu-mixed-task-failure.png', fullPage: true }); }
  throw error;
} finally { await browser?.close(); server.kill(); }
