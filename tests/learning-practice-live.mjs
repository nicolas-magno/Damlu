import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { finishPlacement } from './investor-browser.mjs';

// Optional real-provider browser test. Uses an isolated account and synthetic answers.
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
  await page.goto(base + '#education'); await page.getByLabel('E-mail').fill('practice-context-live@example.test');
  await page.getByRole('button', { name: 'Entrar com e-mail' }).click(); await page.locator('.app-shell').waitFor();
  await page.getByRole('button', { name: /^Adulto/ }).click(); await finishPlacement(page, 'adult');
  await page.getByRole('button', { name: 'Praticar este ponto', exact: true }).click();
  const button = name => page.getByRole('button', { name, exact: true });
  async function turn(path, action) {
    const pending = page.waitForResponse(response => new URL(response.url()).pathname === path, { timeout: 40000 });
    await action(); const response = await pending, result = await response.json();
    assert.ok(response.ok(), JSON.stringify(result)); assert.equal(result.source, 'deepseek', JSON.stringify(result));
    const input = response.request().postDataJSON(); evidence.push({ path, input, result });
    await writeFile('/tmp/damlu-learning-practice-live.json', JSON.stringify(evidence, null, 2));
    console.log(JSON.stringify({ path, reply: result.reply ?? result.summary, criteria: result.criteria }));
    if (path === '/api/chat') await page.waitForFunction(() => document.querySelector('#chat-history')?.getAttribute('aria-busy') === 'false');
    else await page.getByText('Lina está avaliando seu raciocínio…').waitFor({ state: 'detached' });
    return { input, result };
  }
  async function message(question) {
    return turn('/api/chat', async () => { await page.locator('#chat-input').fill(question); await page.locator('[data-action="send-chat"]').click(); });
  }
  await page.locator('#learning-prediction').fill('204');
  const number = await turn('/api/learning/assess', () => button('Conferir cálculo').click());
  assert.equal(number.result.correct, false); assert.equal(number.result.expected, 197);
  assert.match(number.result.summary, /204/); assert.match(number.result.summary, /197/);
  const help = await turn('/api/chat', () => button('Quer entender por que errou?').click());
  assert.equal(help.input.practice.answer, '204'); assert.equal(help.input.practice.assessment.answer, '204');
  assert.match(help.result.reply, /197|204/); assert.doesNotMatch(help.result.reply, /próxima lição|Ana tem 2/);
  const general = await message('Quero conhecer Adangu. O que posso fazer na aplicação?');
  assert.match(general.result.reply, /Pix|investir/i);
  await page.locator('[data-action="close-lina"]').click();
  await button('Explicar com minhas palavras').click();
  const wrong = 'Ela recebe 2% de lucro garantido todo mês e nunca perde dinheiro.';
  await page.locator('#learning-explanation').fill(wrong);
  const bad = await turn('/api/learning/assess', () => button('Avaliar minha explicação').click());
  assert.deepEqual(bad.result.criteria, [false, false]);
  assert.match(bad.result.summary, /particip|fundo/i); assert.match(bad.result.summary, /lucro|garant|rendimento|pagamento fixo|perda|para baixo/i);
  assert.equal(await page.locator('#learning-lab-feedback blockquote').textContent(), wrong);
  const explain = await turn('/api/chat', () => button('Quer entender por que errou?').click());
  assert.equal(explain.input.practice.answer, wrong); assert.equal(explain.input.practice.assessment.answer, wrong);
  assert.match(explain.result.reply, /particip|risco|perda|cair/i);
  await page.locator('[data-action="close-lina"]').click();
  const revised = 'Ela possui 2 de 100 cotas, então tem 2% da participação. O valor pode cair; não existe lucro garantido.';
  await page.locator('#learning-explanation').fill(revised);
  await page.getByText('Você alterou sua explicação. Avalie novamente para receber um novo comentário.', { exact: true }).waitFor();
  await page.locator('[data-action="open-lina"]').click();
  const draft = await message('Eu mudei minha explicação. Agora ela está coerente?');
  assert.equal(draft.input.practice.answer, revised); assert.equal(draft.input.practice.assessment.answer, wrong);
  assert.match(draft.result.reply, /2\s*%|dois por cento/i);
  assert.match(draft.result.reply, /particip/i);
  assert.doesNotMatch(draft.result.reply, /(?:colar|cole|enviar|envie).*(?:texto|explicaç)|não consigo.*(?:ver|avaliar)/i);
  await page.locator('[data-action="close-lina"]').click();
  const good = await turn('/api/learning/assess', () => button('Reavaliar minha explicação').click());
  assert.deepEqual(good.result.criteria, [true, true]); assert.equal(await page.locator('#learning-lab-feedback blockquote').textContent(), revised);
  await page.screenshot({ path: '/tmp/damlu-lina-personal-feedback-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#learning-lab-feedback').scrollIntoViewIfNeeded();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await page.screenshot({ path: '/tmp/damlu-lina-personal-feedback-mobile.png', fullPage: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await button('Outra situação').click();
  await page.locator('#learning-explanation').fill('Bruno tem 15% das cotas, mas isso é participação, não promessa de lucro. O valor pode cair.');
  const alternate = await turn('/api/learning/assess', () => button('Avaliar minha explicação').click());
  assert.equal(alternate.input.variant, 1); assert.deepEqual(alternate.result.criteria, [true, true]);
  // Open a fresh English activity and verify which question the assistant sees.
  await page.getByRole('button', { name: 'Voltar à trilha', exact: true }).click();
  await page.locator('.investor-locale [data-lang="en"]').click();
  await page.getByRole('button', { name: 'Practice this skill', exact: true }).click();
  await page.getByRole('button', { name: 'Explain in my own words', exact: true }).click();
  await page.locator('[data-action="open-lina"]').click();
  const english = await message('Which question am I working on here?');
  assert.equal(english.input.locale, 'en');
  assert.match(english.result.reply, /Ana|100|two|2/);
  assert.doesNotMatch(english.result.reply, /pergunta atual|rascunho|sua resposta|você/i);
  await page.screenshot({ path: '/tmp/damlu-learning-practice-live.png', fullPage: true });
  console.log('Live practice: numerical assessment, contextual callout, topic change, incorrect explanation, revised draft, reassessment, alternate question and English passed.');
} finally { await browser?.close(); server.kill(); }
