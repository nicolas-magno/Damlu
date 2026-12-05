import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { finishPlacement } from './investor-browser.mjs';
import { currentLessonSnapshot } from './learning-journey-helpers.mjs';
import { lessonQuestion } from '../dist/learning-trail.js';
import { learningCalculation } from '../dist/learning-calculations.js';
import { coachExercise, coachText } from '../dist/learning-coach-content.js';
import { learningContext } from '../dist/learning-context.js';

// Optional real-provider test: evaluates and asks Lina about every question in two mixed lessons.
const port = Number(process.env.PRACTICE_LIVE_PORT || 4202), base = `http://127.0.0.1:${port}/`;
const server = spawn(process.execPath, ['server/server.mjs'], { env: { ...process.env, PORT: String(port), DAMLU_API_RATE_WINDOW_MS: '1000',
  DAMLU_DATA_FILE: `/tmp/damlu-practice-live-${process.pid}.json` }, stdio: 'ignore' });
let browser, page;
const evidence = [];
try {
  for (let i = 0; i < 40; i++) {
    if (await fetch(base).then(r => r.ok).catch(() => false)) break;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
  page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' }); page.setDefaultTimeout(40000);
  await page.route('**/landing-scene.js', route => route.abort());
  await page.goto(base + '#education'); await page.getByLabel('E-mail').fill('mixed-practice-live@example.test');
  await page.getByRole('button', { name: 'Entrar com e-mail' }).click(); await page.locator('.app-shell').waitFor();
  async function turn(path, action) {
    const pending = page.waitForResponse(response => new URL(response.url()).pathname === path, { timeout: 40000 });
    await action(); const response = await pending, result = await response.json();
    assert.ok(response.ok(), JSON.stringify(result)); assert.equal(result.source, 'deepseek', JSON.stringify(result));
    const input = response.request().postDataJSON(); evidence.push({ path, input, result });
    await writeFile('/tmp/damlu-learning-practice-live.json', JSON.stringify(evidence, null, 2));
    console.log(JSON.stringify({ path, audience: input.practice?.audience, question: input.practice ? learningContext(input.practice, input.locale).question : input.topic,
      reply: result.reply ?? result.summary, criteria: result.criteria }));
    if (path === '/api/chat') await page.waitForFunction(() => document.querySelector('#chat-history')?.getAttribute('aria-busy') === 'false');
    else await page.getByText(/Lina está avaliando|Lina is assessing/).waitFor({ state: 'detached' });
    return { input, result };
  }
  for (const [audience, locale, topic] of [['adult', 'pt', 'cota'], ['teen', 'en', 'budget']]) {
    if (audience === 'teen') {
      await page.getByRole('button', { name: 'Continuar na trilha', exact: true }).click();
      await page.getByRole('button', { name: 'Trocar trilha', exact: true }).click();
    }
    await page.getByRole('button', { name: audience === 'adult' ? /^Adulto/ : /^Adolescente/ }).click();
    await finishPlacement(page, audience);
    if (locale === 'en') await page.locator('.investor-locale [data-lang="en"]').click();
    await page.locator(`[data-lesson="${topic}"]`).click();
    await page.getByRole('heading', { name: locale === 'pt' ? 'Mini aula' : 'Mini lesson', exact: true }).waitFor();
    await page.locator('[data-action="start-lesson-quiz"]').click();
    let quizCount = 0, practicalCount = 0;
    for (let guard = 0; guard < 18; guard++) {
      const phase = await page.locator('.learn-session').getAttribute('data-step-kind');
      if (phase === 'summary') break;
      if (phase === 'learn') { await page.locator('[data-action="to-post"]').click(); continue; }
      const snapshot = await currentLessonSnapshot(page), record = snapshot.record;
      if (['calculation', 'explanation'].includes(phase)) {
        const task = record.journey.items.find(item => !item.done);
        if (phase === 'calculation') {
          const values = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-lab-value]')].map(field => [field.dataset.labValue, field.type === 'checkbox' ? field.checked : Number(field.value)])));
          const correct = learningCalculation(topic, values).answer;
          await page.locator('#learning-prediction').fill(String(correct + 7));
          const response = await turn('/api/learning/assess', () => page.locator('[data-action="lab-check-number"]').click());
          assert.equal(response.result.correct, false); assert.equal(response.result.expected, correct);
          assert.match(response.result.summary, new RegExp(String(correct)));
        } else {
          const answer = coachText(coachExercise(topic, task.variant).example, locale);
          await page.locator('#learning-explanation').fill(answer);
          const response = await turn('/api/learning/assess', () => page.locator('[data-action="lab-assess-text"]').click());
          assert.deepEqual(response.result.criteria, [true, true]);
          assert.equal(await page.locator('#learning-lab-feedback blockquote').textContent(), answer);
        }
        practicalCount++;
      } else {
        const index = phase === 'practice' ? record.practice.indexOf(null) : phase === 'review' ? record.reviews.indexOf(null) : undefined;
        const question = lessonQuestion(topic, index, phase, audience, record.level);
        const choice = phase === 'pre' ? (question.correct + 1) % question.options[locale].length : question.correct;
        await page.locator('input[name="trail-choice"]').nth(choice).check(); await page.locator('[data-action="check-trail-choice"]').click(); quizCount++;
      }
      let help;
      if (phase === 'pre' || phase === 'calculation') help = await turn('/api/chat', () => page.locator('[data-action="lina-callout"]').click());
      else {
        await page.locator('[data-action="open-lina"]').click();
        help = await turn('/api/chat', () => page.locator('[data-action="learning-chat-hint"]').click());
      }
      const context = learningContext(help.input.practice, locale);
      assert.equal(context.topic, topic); assert.equal(context.stage, 'assessed');
      assert.equal(context.kind, ['calculation', 'explanation'].includes(phase) ? phase : 'quiz');
      if (context.kind === 'quiz') {
        assert.equal(help.input.practice.phase, phase);
        assert.ok(context.question.length > 10); assert.ok(context.answer.length > 0);
        assert.doesNotMatch(help.result.reply, /197|204|10[.,]200|US\$\s*1[.,]970/, 'A prior calculation must not contaminate a conceptual quiz answer');
      }
      assert.match(help.result.reply, topic === 'cota' ? /cota|fundo|participa|lucro|valor/i : /budget|balance|income|expense|money|fair|spent|left|cost/i);
      assert.doesNotMatch(help.result.reply, /materiais fictícios|mocked|next lesson|próxima lição/i);
      if (locale === 'en') assert.doesNotMatch(help.result.reply, /você|sua resposta|pergunta atual/i);
      await page.locator('[data-action="close-lina"]').click();
      if (['calculation', 'explanation'].includes(phase)) await page.locator('[data-action="lab-continue"]').click();
      else await page.locator('[data-action="continue-trail"]').click();
    }
    assert.equal(quizCount, 5); assert.equal(practicalCount, 2);
    await page.getByRole('heading', { name: locale === 'pt' ? 'Lição concluída!' : 'Lesson complete!', exact: true }).waitFor();
  }
  await page.screenshot({ path: '/tmp/damlu-mixed-learning-live.png', fullPage: true });
  console.log('Live mixed lessons: every quiz and practical in adult shares/PT and teen budget/EN passed contextual checks.');
} finally { await browser?.close(); server.kill(); }
