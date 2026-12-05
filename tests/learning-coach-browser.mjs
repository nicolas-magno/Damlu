import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { finishPlacement } from './investor-browser.mjs';
import { learningCalculation } from '../dist/learning-calculations.js';

const port = Number(process.env.COACH_BROWSER_PORT || 4201), base = `http://127.0.0.1:${port}/`;
const server = spawn(process.execPath, ['server/server.mjs'], { env: { ...process.env, PORT: String(port),
  DAMLU_API_RATE_WINDOW_MS: '1000', DAMLU_DATA_FILE: `/tmp/damlu-coach-browser-${process.pid}.json` }, stdio: 'ignore' });
let browser, page;
const errors = [], assessmentInputs = [], chatInputs = [];
try {
  for (let i = 0; i < 40; i++) {
    if (await fetch(base).then(r => r.ok).catch(() => false)) break;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
  let failAssessment = true, delayNextCalculation = false, releaseCalculation;
  async function login(email) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
    const tab = await context.newPage(); tab.setDefaultTimeout(25000);
    tab.on('pageerror', error => { if (!/landing-scene\.js/.test(error.message)) errors.push(error.message); });
    await tab.route('**/landing-scene.js', route => route.abort());
    await tab.route('**/api/chat', route => {
      const input = route.request().postDataJSON(); chatInputs.push(input);
      assert.ok(input.practice, 'Practical help must carry structured activity context');
      return route.fulfill({ status: 200, json: { reply: `Estou olhando sua prática de ${input.practice.topic}. Sua resposta na tela é: ${input.practice.answer || 'ainda não enviada'}.`, source: 'deepseek' } });
    });
    await tab.route('**/api/learning/assess', route => {
      const input = route.request().postDataJSON(); assessmentInputs.push(input);
      if (input.kind === 'calculation') {
        const fulfill = () => route.fulfill({ status: 200, json: { correct: Number(input.answer) === learningCalculation(input.topic, input.values).answer,
          summary: `Você previu ${input.answer} cotas. Vamos relacionar sua previsão ao aporte de ${input.values.amount} reais e aos custos da conversão.`, source: 'deepseek' } });
        if (delayNextCalculation) { delayNextCalculation = false; return new Promise(resolve => { releaseCalculation = async () => { await fulfill(); resolve(); }; }); }
        return fulfill();
      }
      if (failAssessment) { failAssessment = false; return route.fulfill({ status: 503, json: { message: 'A avaliação está indisponível. Tente novamente.' } }); }
      return route.fulfill({ status: 200, json: { criteria: [true, true], feedback: ['Reconheceu a participação.', 'Reconheceu que pode perder.'], summary: 'Você relacionou participação e risco.', rubricVersion: 1, source: 'deepseek' } });
    });
    await tab.goto(base + '#education'); await tab.getByLabel('E-mail').fill(email);
    await tab.getByRole('button', { name: 'Entrar com e-mail' }).click(); await tab.locator('.app-shell').waitFor();
    return tab;
  }
  const saved = tab => tab.locator('.learn-sync[data-phase="saved"]').waitFor();
  const snapshot = async tab => (await (await tab.request.get(base + 'api/learning')).json()).state;
  const practice = state => state.courses.adult.study.practice;
  const button = name => page.getByRole('button', { name, exact: true });
  page = await login('coach-browser@example.test');
  await page.getByRole('button', { name: /^Adulto/ }).click(); await finishPlacement(page, 'adult');
  await saved(page);
  const before = await snapshot(page);
  await button('Praticar este ponto').click();
  await page.getByRole('heading', { name: 'Participação e resultado', exact: true }).waitFor();
  await page.locator('#learning-prediction').fill('42');
  await page.locator('[data-action="lina-callout"]').click();
  await page.getByRole('log').getByText(/Sua resposta na tela é: 42/).waitFor();
  assert.equal(chatInputs.at(-1).practice.kind, 'calculation');
  assert.equal(chatInputs.at(-1).practice.values.amount, 10200);
  await page.locator('[data-action="close-lina"]').click();
  await page.locator('#learning-prediction').fill('1'); await button('Conferir cálculo').click();
  await page.locator('#learning-lab-feedback').getByText('Vamos conferir a conta.', { exact: true }).waitFor();
  await page.locator('#learning-lab-feedback').getByText(/Você previu 1 cotas/).waitFor();
  assert.equal(assessmentInputs.at(-1).kind, 'calculation');
  await page.getByRole('button', { name: 'Quer entender por que errou?', exact: true }).click();
  await page.getByRole('log').getByText(/Sua resposta na tela é: 1\./).waitFor();
  assert.equal(chatInputs.at(-1).practice.assessment.answer, '1');
  await page.locator('[data-action="close-lina"]').click();
  for (let i = 0; i < 2; i++) {
    await button('Outro cenário').click();
    const values = await page.evaluate(() => ({ amount: Number(document.querySelector('#lab-amount').value), quote: Number(document.querySelector('#lab-quote').value), waive: false }));
    const expected = learningCalculation('cota', values).answer;
    await page.locator('#learning-prediction').fill(String(expected)); await button('Conferir cálculo').click();
    await page.locator('#learning-lab-feedback').getByText('Sua previsão confere.', { exact: true }).waitFor();
  }
  delayNextCalculation = true;
  const lateRequest = page.waitForRequest(request => request.url().endsWith('/api/learning/assess'));
  await button('Conferir cálculo').click(); await lateRequest;
  await button('Outro cenário').click();
  const lateResponse = page.waitForResponse(response => response.url().endsWith('/api/learning/assess'));
  await releaseCalculation(); await lateResponse;
  assert.equal(await page.locator('#learning-lab-feedback').count(), 0, 'A late model response must not overwrite the next scenario');
  await button('Explicar com minhas palavras').click();
  const fullDraft = 'Minha explicação: ' + 'Uma participação pode perder valor. '.repeat(25) + 'FIM DA EXPLICAÇÃO';
  await page.getByLabel('Sua explicação', { exact: true }).fill(fullDraft);
  await page.locator('[data-action="open-lina"]').click();
  const draftResponse = page.waitForResponse(response => response.url().endsWith('/api/chat') && response.request().postDataJSON().practice?.answer === fullDraft);
  await page.locator('[data-action="learning-chat-hint"]').click();
  await draftResponse;
  await page.waitForFunction(() => document.querySelector('#chat-history')?.getAttribute('aria-busy') === 'false');
  assert.match(await page.getByRole('log').textContent(), /FIM DA EXPLICAÇÃO/);
  assert.equal(chatInputs.at(-1).practice.answer, fullDraft, 'The complete answer must reach the model, not a 500-character excerpt');
  assert.equal(await page.locator('.learn-lab .learn-memory-card').count(), 0, 'Asking Lina for a hint must not automatically reveal the worked example');
  assert.match(chatInputs.at(-1).visibleText, /Ana/);
  await page.locator('[data-action="close-lina"]').click();
  const answer = 'Tenho duas partes de cem, ou 2% da participação. O valor pode cair e não há lucro garantido.';
  await page.getByLabel('Sua explicação', { exact: true }).fill(answer); await button('Avaliar minha explicação').click();
  await page.getByRole('alert').getByText(/Lina não conseguiu avaliar/).waitFor();
  assert.equal(await page.getByLabel('Sua explicação', { exact: true }).inputValue(), answer);
  await button('Avaliar minha explicação').click(); await page.locator('#learning-lab-feedback').waitFor();
  assert.equal(await page.locator('#learning-lab-feedback blockquote').textContent(), answer);
  await page.locator('#learning-appeal').fill('Expliquei que participar não garante rendimento.');
  await button('Reavaliar minha explicação').click();
  await page.getByText('Lina está avaliando seu raciocínio…').waitFor({ state: 'detached' });
  assert.ok(assessmentInputs.at(-1).appeal);
  await button('Outra situação').click();
  await page.getByRole('heading', { name: /^Bruno tem 3 de 20 cotas/ }).waitFor();
  await page.getByLabel('Sua explicação', { exact: true }).fill('Ele possui 15% das cotas, mas isso não garante 15% de lucro: o valor pode cair.');
  await button('Avaliar minha explicação').click(); await page.locator('#learning-lab-feedback').waitFor();
  assert.equal(assessmentInputs.at(-1).variant, 1);
  await button('Outra situação').click();
  assert.deepEqual(await page.locator('.learn-lab-modes button').allTextContents(), ['Explorar e calcular', 'Explicar com minhas palavras']);
  assert.equal(await page.locator('[data-mode="voice"], [data-action="lab-voice"]').count(), 0);
  await button('Voltar à trilha').click(); await button('Meu progresso').click();
  await page.locator('.learn-skill-progress').getByText('Demonstrada sem ajuda', { exact: true }).first().waitFor();
  await saved(page);
  const after = await snapshot(page);
  assert.deepEqual(after.courses.adult.lessons, before.courses.adult.lessons, 'Practice does not alter the lesson or award lesson XP');
  assert.equal(practice(after).some(item => item.kind === 'voice'), false);
  await button('Anotações salvas').click(); await page.getByLabel('Conceito', { exact: true }).selectOption('cota');
  await page.getByLabel('Minha anotação', { exact: true }).fill('Aprendi a separar participação de lucro.');
  await button('Salvar anotação').click(); await saved(page);

  const second = await login('coach-browser@example.test');
  await second.getByRole('heading', { name: 'Trilha da Lina' }).waitFor();
  const profileA = await (await page.request.get(base + 'api/session')).json();
  const profileB = await (await second.request.get(base + 'api/session')).json();
  assert.notEqual(profileA.profile.walletId, profileB.profile.walletId, 'These are different device credentials');
  await second.getByRole('button', { name: 'Anotações salvas', exact: true }).click();
  await second.getByLabel('Conceito', { exact: true }).selectOption('cota');
  assert.equal(await second.getByLabel('Minha anotação', { exact: true }).inputValue(), 'Aprendi a separar participação de lucro.');
  assert.deepEqual(practice(await snapshot(second)), practice(after));

  await second.context().setOffline(true);
  await second.getByLabel('Minha anotação', { exact: true }).fill('Texto do segundo dispositivo.');
  await second.getByRole('button', { name: 'Salvar anotação', exact: true }).click();
  await second.locator('.learn-sync[data-phase="offline"]').waitFor();
  await page.getByLabel('Minha anotação', { exact: true }).fill('Texto do primeiro dispositivo.');
  await button('Salvar anotação').click(); await saved(page);
  await second.context().setOffline(false);
  await second.locator('.learn-sync[data-phase="conflict"]').waitFor();
  await second.getByRole('button', { name: 'Manter alteração deste dispositivo', exact: true }).click(); await saved(second);
  assert.equal((await snapshot(second)).courses.adult.study.notes.cota.text, 'Texto do segundo dispositivo.');

  const other = await login('different-learner@example.test');
  await other.getByRole('heading', { name: 'Escolha sua trilha' }).waitFor();
  assert.equal(await snapshot(other), null);
  assert.equal((await other.request.put(base + 'api/learning', { data: { revision: 0, state: after, walletId: profileA.profile.walletId } })).status(), 422);
  const anonymous = await browser.newContext();
  assert.equal((await anonymous.request.get(base + 'api/learning')).status(), 401);
  assert.equal((await anonymous.request.post(base + 'api/learning/assess', { data: { topic: 'cota', locale: 'pt', answer: 'test' } })).status(), 401);
  await page.getByRole('button', { name: 'Trilha', exact: true }).click();
  await page.screenshot({ path: '/tmp/damlu-adaptive-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 }); await button('Praticar este ponto').click();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  const safeArea = await page.locator('#investor-main').boundingBox(), companion = await page.locator('#lina-widget').boundingBox();
  assert.ok(safeArea.y + safeArea.height <= companion.y, 'The Lina dock has its own space below the activity viewport');
  await page.screenshot({ path: '/tmp/damlu-adaptive-mobile.png', fullPage: true });
  await page.locator('[data-action="lab-close"]').click();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.locator('.investor-locale [data-lang="en"]').click();
  await page.getByRole('button', { name: 'Practice this skill', exact: true }).click();
  await page.getByRole('button', { name: 'Explain in my own words', exact: true }).waitFor();
  assert.deepEqual(await page.locator('.learn-lab-modes button').allTextContents(), ['Explore and calculate', 'Explain in my own words']);
  await page.getByRole('button', { name: 'Back to path', exact: true }).click();
  await page.locator('[data-lesson="cota"]').click();
  await page.getByText('Apply this lesson', { exact: true }).click();
  await page.getByRole('button', { name: 'Open lesson practice', exact: true }).click();
  await page.getByRole('button', { name: 'Back to lesson', exact: true }).click();
  await page.getByRole('heading', { name: 'Mini lesson', exact: true }).waitFor();
  assert.deepEqual(errors, []);
  console.log('Adaptive learning browser: arithmetic, explanation/retry/appeal, text-only learning modes, skill evidence, cross-device identity, conflict resolution, account isolation and mobile/English passed.');
} catch (error) {
  if (page) { console.error(page.url(), await page.locator('body').innerText()); await page.screenshot({ path: '/tmp/damlu-adaptive-failure.png', fullPage: true }); }
  throw error;
} finally { await browser?.close(); server.kill(); }
