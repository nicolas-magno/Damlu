import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { finishPlacement } from './investor-browser.mjs';

// Opt-in paid Vapi integration test. Never uses the user's microphone.
// VOICE_SPEECH_FIXTURE optionally supplies a synthesized English question WAV:
// "What is a share? Please explain in English."
const port = Number(process.env.VOICE_LIVE_PORT || 4199);
const base = `http://127.0.0.1:${port}/`;
const screens = new Set((process.env.VOICE_LIVE_SCREENS || 'home,simulation,education').split(','));
const server = spawn(process.execPath, ['server/server.mjs'], {
  env: { ...process.env, PORT: String(port), DAMLU_DATA_FILE: `/tmp/damlu-voice-${process.pid}.json` }, stdio: 'ignore'
});
let browser;
const results = [];
try {
  for (let i = 0; i < 40; i++) {
    if (await fetch(base).then(r => r.ok).catch(() => false)) break;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ permissions: ['microphone'], viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.setDefaultTimeout(40000);
  await page.route('**/landing-scene.js', route => route.abort());
  await page.route('**/vapi-sdk-live.js', route => route.fulfill({ contentType: 'text/javascript', body: readFileSync(new URL('../dist/vapi-sdk.js', import.meta.url), 'utf8') }));
  await page.route('**/vapi-sdk.js', route => route.fulfill({ contentType: 'text/javascript', body: `import Vapi from './vapi-sdk-live.js';
    export default class extends Vapi { constructor(...args) { super(...args); window.voiceTestClient = this;
      this.on('message', m => {
        if (['transcript','model-output','speech-update','conversation-update'].includes(m.type)) window.voiceTestLastMessageAt = Date.now();
        if (m.type === 'transcript' && m.transcriptType === 'final') window.voiceTestMessages.push({role:m.role,text:m.transcript});
        if (m.type === 'conversation-update') window.voiceTestConversation = m.messagesOpenAIFormatted;
        if (m.type === 'speech-update' && m.role === 'assistant') window.voiceTestEvents.push('assistant-' + m.status);
      });
      for (const type of ['call-start','call-end','speech-start','speech-end']) this.on(type, () => window.voiceTestEvents.push(type));
    }}
  ` }));
  await page.addInitScript(() => {
    window.voiceTestMessages = []; window.voiceTestEvents = [];
    navigator.mediaDevices.getUserMedia = async () => {
      if (!window.voiceTestInput) {
        const audio = new AudioContext(), source = audio.createOscillator(), gain = audio.createGain(), dest = audio.createMediaStreamDestination();
        gain.gain.value = 0; source.connect(gain); gain.connect(dest); source.start(); await audio.resume();
        window.voiceTestInput = { audio, dest };
      }
      return window.voiceTestInput.dest.stream.clone();
    };
  });
  await page.goto(base + '#home');
  await page.getByLabel('E-mail').fill('voice-live-test@example.test');
  await page.getByRole('button', { name: 'Entrar com e-mail' }).click();
  await page.locator('.app-shell').waitFor();

  async function startCall() {
    if (!await page.locator('#lina-chat-panel').isVisible()) await page.locator('[data-action="open-lina"]').click();
    await page.evaluate(() => { window.voiceTestEvents = []; window.voiceTestMessages = []; });
    const before = await page.locator('#chat-history').textContent();
    await page.locator('[data-action="lina-voice"]').click();
    await page.waitForFunction(() => window.voiceTestEvents.includes('call-start') || Boolean(document.querySelector('.lina-voice-controls [role="alert"]')?.textContent), {}, { timeout: 45000 });
    assert.ok(await page.evaluate(() => window.voiceTestEvents.includes('call-start')), await page.locator('.lina-voice-controls').textContent());
    await page.waitForFunction(() => window.voiceTestEvents.includes('assistant-stopped'), {}, { timeout: 45000 });
    await page.waitForFunction(() => Date.now() - window.voiceTestLastMessageAt > 3500, {}, { timeout: 60000 });
    return before;
  }
  async function ask(question, checks, speech = false) {
    const offset = await page.evaluate(() => ({ count: window.voiceTestMessages.length, end: window.voiceTestEvents.filter(e => e === 'assistant-stopped').length }));
    if (speech) {
      const bytes = [...readFileSync(process.env.VOICE_SPEECH_FIXTURE)];
      await page.evaluate(async data => {
        const { audio, dest } = window.voiceTestInput, source = audio.createBufferSource();
        source.buffer = await audio.decodeAudioData(new Uint8Array(data).buffer); source.connect(dest);
        await new Promise(resolve => { source.onended = resolve; source.start(); });
      }, bytes);
    } else await page.evaluate(text => window.voiceTestClient.send({ type: 'add-message', message: { role: 'user', content: text }, triggerResponseEnabled: true }), question);
    await page.waitForFunction(n => window.voiceTestEvents.filter(e => e === 'assistant-stopped').length > n, offset.end, { timeout: 60000 });
    await page.waitForFunction(() => Date.now() - window.voiceTestLastMessageAt > 3500, {}, { timeout: 60000 });
    const messages = await page.evaluate(n => window.voiceTestMessages.slice(n), offset.count);
    const fullReply = await page.evaluate(() => window.voiceTestConversation?.filter(m => m.role === 'assistant').at(-1)?.content);
    const reply = typeof fullReply === 'string' ? fullReply : messages.filter(m => m.role === 'assistant').map(m => m.text).join(' ');
    const recognized = messages.filter(m => m.role === 'user').map(m => m.text).join(' ');
    const result = { screen: await page.evaluate(() => location.hash), question, input: speech ? 'synthetic-audio' : 'call-message', recognized, reply };
    results.push(result); console.log(JSON.stringify(result));
    for (const check of checks) assert.match(reply, check);
    assert.doesNotMatch(reply, /materiais fictícios|acervo fictício|mocado|mocked|guia local da demonstração/i);
    if (speech) assert.match(recognized, /share/i, 'The synthesized question must pass through actual speech recognition');
  }
  async function endCall(before) {
    assert.equal(await page.locator('#chat-history').textContent(), before, 'Voice must never write to text history');
    await page.locator('[data-action="lina-voice"]').click();
    await page.waitForFunction(() => window.voiceTestEvents.includes('call-end'), {}, { timeout: 15000 });
  }

  let before;
  if (screens.has('home')) {
    before = await startCall();
    await ask('Quero conhecer a Damlu. O que posso fazer no aplicativo?', [/investir|Pix/i, /carteira|cotas|extrato|aprender/i]);
    await ask('Como faço um depósito por Pix?', [/Pix/i, /investir/i, /QR|c[oó]digo/i]);
    await ask('O que é uma cota?', [/fra[cç][aã]o|parte|participa[cç][aã]o/i, /cair|perda|vari|risco/i]);
    if (process.env.VOICE_SPEECH_FIXTURE) await ask('What is a share? Please explain in English.', [/fund|ownership|portion|fraction/i], true);
    await endCall(before);
  }

  if (screens.has('simulation')) {
    await page.goto(base + '#simulation');
    await page.locator('#investor-screen h1').first().waitFor();
    before = await startCall();
    await ask('Nesta tela, como meu dinheiro em reais vira cotas? Explique a ordem dos custos.', [/IOF|imposto sobre opera[cç][oõ]es financeiras/i, /spread/i, /tarifa/i, /USD|d[oó]lar/i]);
    await endCall(before);
  }

  if (screens.has('education')) {
    await page.goto(base + '#education');
    await page.getByRole('button', { name: /^Adulto/ }).click();
    await finishPlacement(page, 'adult');
    await page.locator('[data-lesson="cota"]').click();
    await page.getByRole('button', { name: 'Começar quiz', exact: true }).click();
    await page.getByRole('radio', { name: 'Uma parte do fundo com lucro garantido', exact: true }).check();
    await page.locator('[data-action="check-trail-choice"]').click();
    before = await startCall();
    await ask('Por que minha resposta nesta pergunta está errada? Me ensine.', [/garant/i, /cair|perda|vari/i, /cota|fundo/i]);
    await endCall(before);
  }
  if (screens.has('mission')) {
    assert.ok(process.env.VOICE_SPEECH_FIXTURE, 'Supply a synthesized explanation WAV for the optional voice mission test');
    await page.goto(base + '#education');
    if (await page.getByRole('button', { name: /^Adulto/ }).count()) {
      await page.getByRole('button', { name: /^Adulto/ }).click(); await finishPlacement(page, 'adult');
    }
    await page.locator('.investor-locale [data-lang="en"]').click();
    await page.getByRole('button', { name: 'Practice this skill', exact: true }).click();
    await page.getByRole('button', { name: 'Voice mission', exact: true }).click();
    const historyBefore = await page.locator('#chat-history').textContent();
    await page.locator('[data-action="lab-voice"]').click();
    await page.waitForFunction(() => window.voiceTestEvents.includes('call-start'), {}, { timeout: 45000 });
    await page.waitForFunction(() => window.voiceTestEvents.includes('assistant-stopped'), {}, { timeout: 45000 });
    await page.waitForFunction(() => Date.now() - window.voiceTestLastMessageAt > 3500, {}, { timeout: 60000 });
    await ask('Explain share ownership and the possibility of loss.', [], true);
    await page.locator('[data-action="lab-voice"]').click();
    await page.waitForFunction(() => window.voiceTestEvents.includes('call-end'), {}, { timeout: 15000 });
    assert.equal(await page.locator('#chat-history').textContent(), historyBefore);
    const response = page.waitForResponse(r => r.url().endsWith('/api/learning/assess'), { timeout: 35000 });
    await page.getByRole('button', { name: 'Get feedback', exact: true }).click();
    const result = await (await response).json();
    assert.deepEqual(result.criteria, [true, true], JSON.stringify(result));
    assert.equal(result.source, 'deepseek');
    await page.locator('#learning-lab-feedback').waitFor();
    console.log(JSON.stringify({ missionAssessment: result }));
    results.push({ missionAssessment: result });
    const snapshot = await (await page.request.get(base + 'api/learning')).json();
    assert.doesNotMatch(JSON.stringify(snapshot), /If I own two out of one hundred/i);
  }
  console.log('Live voice: selected screen answers and text-chat isolation passed: ' + [...screens].join(', '));
} finally {
  if (browser) for (const page of browser.contexts().flatMap(c => c.pages())) await page.evaluate(() => window.voiceTestClient?.stop()).catch(() => {});
  writeFileSync('/tmp/damlu-voice-live-results.json', JSON.stringify(results, null, 2));
  await browser?.close(); server.kill();
}
