import test from 'node:test';
import assert from 'node:assert/strict';
import { localLinaAnswer, resolveLinaReply } from '../dist/groq-chat.js';
import { createEducationPage } from '../dist/features/education.js';
import { answerLinaChat, resolveGroqApiKey } from '../server/lina-chat.mjs';

test('offline text chat answers different topics and varies consecutive replies', () => {
  const questions = ['O que é uma cota?', 'Como funciona a carteira?', 'E a insolvência da emissora?', 'O que é Sepolia?', 'Como funciona a sucessão?'];
  const answers = questions.map(question => localLinaAnswer(question, 'home', 'pt'));
  assert.equal(new Set(answers).size, questions.length);
  assert.match(answers[0], /participação/);
  assert.match(answers[2], /insolvente/);
  const repeated = localLinaAnswer('O que é uma cota?', 'home', 'pt', [{ role: 'assistant', content: answers[0] }]);
  assert.notEqual(repeated, answers[0]);
  const followup = localLinaAnswer('E isso?', 'home', 'pt', [{ role: 'user', content: 'O que é Sepolia?' }]);
  assert.match(followup, /Sepolia/);
});

test('unknown questions no longer fall into a fixed generic answer', () => {
  const first = localLinaAnswer('Como funciona o protocolo Zeta?', 'home', 'pt');
  const second = localLinaAnswer('O que significa o símbolo Ômega?', 'home', 'pt');
  assert.notEqual(first, second);
  assert.doesNotMatch(first, /Posso apresentar toda a Damlu/);
  assert.match(first, /protocolo Zeta/);
  const previous = [{ role: 'assistant', content: 'Resposta genérica' }];
  assert.notEqual(resolveLinaReply('O que é Sepolia?', 'home', 'pt', previous, 'Resposta genérica'), 'Resposta genérica');
});

test('server chat accepts conversation history and falls back when Groq is absent', async () => {
  assert.equal(resolveGroqApiKey({}, { GROQ_API: 'test-key' }), 'test-key');
  assert.equal(resolveGroqApiKey({ GROQ_API_KEY: 'preferred' }, { GROQ_API: 'test-key' }), 'preferred');
  const input = { screen: 'home', locale: 'pt', question: 'O que é Sepolia?', history: [
    { role: 'user', content: 'O que é uma cota?' }, { role: 'assistant', content: 'Uma cota é participação.' },
    { role: 'user', content: 'O que é Sepolia?' }
  ] };
  const offline = await answerLinaChat(input);
  assert.equal(offline.source, 'local');
  assert.match(offline.reply, /Sepolia/);
  let sent;
  const online = await answerLinaChat(input, { apiKey: 'test-key', fetcher: async (_url, options) => {
    sent = JSON.parse(options.body);
    return { ok: true, json: async () => ({ choices: [{ message: { content: 'Sepolia é uma rede de teste.' } }] }) };
  } });
  assert.equal(online.source, 'groq');
  assert.equal(sent.messages.at(-1).content, input.question);
  assert.ok(sent.messages.some(message => message.content === 'O que é uma cota?'));
  assert.equal(sent.messages.filter(message => message.content === input.question).length, 1);
  const repeated = await answerLinaChat(input, { apiKey: 'test-key', fetcher: async () => ({
    ok: true, json: async () => ({ choices: [{ message: { content: 'Uma cota é participação.' } }] })
  }) });
  assert.deepEqual(repeated, offline);
});

test('sending clears both state and DOM before reply, sends history, and removes Listen', async () => {
  const savedDocument = globalThis.document;
  const savedWindow = globalThis.window;
  const savedFetch = globalThis.fetch;
  let resolveRequest;
  let payload;
  const input = { value: 'O que é Sepolia?', focus() { this.focused = true; } };
  globalThis.document = { addEventListener() {} };
  globalThis.window = { __lina: null };
  globalThis.fetch = (_url, options) => {
    payload = JSON.parse(options.body);
    return new Promise(resolve => { resolveRequest = resolve; });
  };
  try {
    const page = createEducationPage({ app: { lang: 'pt', page: 'home' }, $: selector => selector === '#chat-input' ? input : null,
      T: (pt) => pt, fmt: value => String(value), image: () => '', heading: () => '', esc: value => String(value),
      toast() {}, shell() {}, paintWidget() {} });
    await page.onClick({ dataset: { action: 'open-lina' } });
    await page.onClick({ dataset: { action: 'send-chat' } });
    assert.equal(input.value, '');
    assert.equal(input.focused, true);
    assert.match(page.renderWidget(null, 'Portfólio'), /data-animation="thinking"/);
    assert.match(page.renderWidget(null, 'Portfólio'), /<textarea[^>]*id="chat-input"[^>]*><\/textarea>/);
    assert.doesNotMatch(page.renderWidget(null, 'Portfólio'), /speak-chat|🔊 Ouvir/);
    assert.equal(payload.question, 'O que é Sepolia?');
    assert.equal(payload.history.at(-1).content, 'O que é Sepolia?');
    resolveRequest({ ok: true, json: async () => ({ claims: ['Sepolia é uma rede de teste.'], sources: [] }) });
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(input.value, '');
    assert.match(page.renderWidget(null, 'Portfólio'), /data-animation="speaking"/);
    await page.onClick({ dataset: { action: 'close-lina' } });
    assert.match(page.renderWidget(null, 'Portfólio'), /data-animation="idle"/);
  } finally {
    globalThis.document = savedDocument;
    globalThis.window = savedWindow;
    globalThis.fetch = savedFetch;
  }
});

test('the panel explains when a help control has focus and keeps validation feedback visible', () => {
  const savedDocument = globalThis.document;
  globalThis.document = { addEventListener() {} };
  try {
    const page = createEducationPage({ app: { lang: 'pt', page: 'pix' }, T: pt => pt,
      image: () => '', esc: String });
    assert.match(page.renderWidget(null, 'Investir', true), /data-animation="explaining"/);
    const hint = { pose: 'alerta', message: 'Confira o valor.', reveal: true };
    const widget = page.renderWidget(hint, 'Investir', true);
    assert.match(widget, /data-animation="listening"/);
    assert.match(widget, /id="lina-speech-bubble" class="lina-speech-bubble"\s*>/);
  } finally {
    globalThis.document = savedDocument;
  }
});

test('a failed backend request releases the chat for the next message', async () => {
  const savedDocument = globalThis.document;
  const savedWindow = globalThis.window;
  const savedFetch = globalThis.fetch;
  let calls = 0;
  const input = { value: 'Primeira pergunta', focus() {} };
  globalThis.document = { addEventListener() {} };
  globalThis.window = { __lina: null };
  globalThis.fetch = async () => { calls++; throw new Error('offline'); };
  try {
    const page = createEducationPage({ app: { lang: 'pt', page: 'home' }, $: selector => selector === '#chat-input' ? input : null,
      T: pt => pt, fmt: value => String(value), image: () => '', heading: () => '', esc: value => String(value),
      toast() {}, shell() {}, paintWidget() {} });
    await page.onClick({ dataset: { action: 'send-chat' } });
    await new Promise(resolve => setTimeout(resolve, 0));
    input.value = 'Segunda pergunta';
    await page.onClick({ dataset: { action: 'send-chat' } });
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(calls, 2);
    assert.doesNotMatch(page.renderWidget(null, 'Portfólio'), /chat-loading/);
  } finally {
    globalThis.document = savedDocument;
    globalThis.window = savedWindow;
    globalThis.fetch = savedFetch;
  }
});

test('the curriculum answers plural share definitions even with an unrelated provider', async () => {
  for (const question of ['O que é cotas?', 'O que são cotas?', 'O que é uma cota?']) {
    const input = { screen: 'home', locale: 'pt', question };
    const result = await answerLinaChat(input, { apiKey: 'fixture', fetcher() { assert.fail('Known definitions stay local'); } });
    assert.match(result.reply, /fração de participação/);
    assert.match(result.reply, /100 cotas/);
    assert.match(resolveLinaReply(question, 'home', 'pt', [], 'Não sei.'), /fração de participação/);
  }
  assert.match(localLinaAnswer('What are shares?', 'home', 'en'), /fraction of a fund/);
});

test('an operational question about buying shares gets steps instead of a definition', async () => {
  const question = 'Como comprar cotas?';
  const result = await answerLinaChat({ screen: 'home', locale: 'pt', question });
  assert.match(result.reply, /Investir → Explorar ativos/);
  assert.match(result.reply, /revise o total e as tarifas/);
  assert.doesNotMatch(result.reply, /Uma cota representa/);
});
