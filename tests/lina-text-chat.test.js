import test from 'node:test';
import assert from 'node:assert/strict';
import { linaAreaForQuestion, linaTourLocale, localLinaAnswer, resolveLinaReply } from '../dist/groq-chat.js';
import { createEducationPage } from '../dist/features/education.js';
import { answerLinaChat, resolveDeepSeekApiKey } from '../server/lina-chat.mjs';

const shareQuestion = 'oque é cotas?';
const profitQuestion = 'E se eu tiver 2 de 100, isso quer dizer que ganhei 2% de lucro?';

test('offline text chat answers different topics and varies consecutive replies', () => {
  const questions = ['O que é uma cota?', 'Como funciona a carteira?', 'E a insolvência da emissora?', 'O que é Sepolia?', 'Como funciona a sucessão?'];
  const answers = questions.map(question => localLinaAnswer(question, 'home', 'pt'));
  assert.equal(new Set(answers).size, questions.length);
  assert.match(answers[0], /(?:parte de um investimento coletivo|fração de participação)/);
  assert.match(answers[2], /insolvente/);
  const repeated = localLinaAnswer('O que é uma cota?', 'home', 'pt', [{ role: 'assistant', content: answers[0] }]);
  assert.notEqual(repeated, answers[0]);
  const followup = localLinaAnswer('E isso?', 'home', 'pt', [{ role: 'user', content: 'O que é Sepolia?' }]);
  assert.match(followup, /Sepolia/);
});

test('the first Lina prompt gives a practical route through the application', () => {
  const answer = localLinaAnswer('Por onde começo na Damlu?', 'home', 'pt');
  for (const section of ['Portfólio', 'Investir', 'Carteira', 'Extrato', 'Planejar e proteger', 'Aprender']) {
    assert.match(answer, new RegExp(section));
  }
  assert.doesNotMatch(answer, /Não consigo confirmar/);
  assert.match(localLinaAnswer('Where should I start in Damlu?', 'home', 'en'), /Portfolio.*Invest.*Wallet.*Statement/s);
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

test('informal share definitions work locally and do not turn personal balances into definitions', async () => {
  for (const question of ['oque é cotas?', 'O que são as cotas?', 'Me explica cotas na Damlu', 'Explique o que é uma cota.']) {
    const local = localLinaAnswer(question, 'home', 'pt');
    assert.match(local, /(?:parte de um investimento coletivo|fração de participação)/);
    assert.match(local, /100 cotas/);
    let calls = 0;
    const response = await answerLinaChat({ screen: 'home', locale: 'pt', question }, {
      apiKey: 'test-key', fetcher: async () => { calls++; throw Error('Unexpected call'); }
    });
    assert.deepEqual(response, { reply: local, source: 'local' });
    assert.equal(calls, 1);
  }
  assert.match(localLinaAnswer('What are shares?', 'home', 'en'), /(?:part of a pooled investment|fraction of a fund)/);
  assert.match(localLinaAnswer('Quantas cotas eu tenho no meu saldo?', 'home', 'pt'), /Não consigo confirmar esse valor/);
  assert.match(localLinaAnswer('Como uma cota se relaciona com um token digital?', 'home', 'pt'), /token digital pode representar/);
  assert.equal(linaTourLocale('Me explica cotas na Damlu'), null);
  assert.equal(linaAreaForQuestion('Explique cotas'), undefined);
  assert.equal(linaAreaForQuestion('Abrir cotas')?.[0], 'token');
});

test('a share example answers the follow-up about profit and preserves consultations in Documents and help', async () => {
  const definition = await answerLinaChat({ screen: 'home', question: shareQuestion });
  const history = [{ role: 'user', content: shareQuestion }, { role: 'assistant', content: definition.reply },
    { role: 'user', content: profitQuestion }];
  const turn = { screen: 'home', question: profitQuestion, history };
  const answer = await answerLinaChat(turn);
  assert.equal(answer.source, 'local');
  assert.equal(answer.policy, undefined);
  assert.match(answer.reply, /^Não\..*2% de participação.*10%/);
  assert.equal(answer.reply, localLinaAnswer(profitQuestion, 'home', 'pt', history));
  assert.ok((await answerLinaChat({ ...turn, history: [] })).policy);
  assert.ok((await answerLinaChat({ ...turn, screen: 'compliance' })).policy);
  assert.match((await answerLinaChat({ screen: 'home', question:
    'Se eu tiver 3 cotas de 200, isso significa que ganhei 2% de lucro?' })).reply, /1,5% de participação/);
});

test('server chat uses DeepSeek Pro with recent history and falls back when unavailable', async () => {
  assert.equal(resolveDeepSeekApiKey({}, { DEEPSEEK_KEY: '', DEEPSEEK_API: 'test-key' }), 'test-key');
  assert.equal(resolveDeepSeekApiKey({}, { DEEPSEEK_KEY: '"test-key"' }), 'test-key');
  assert.equal(resolveDeepSeekApiKey({ DEEPSEEK_KEY: 'preferred' }, { DEEPSEEK_API: 'test-key' }), 'preferred');
  assert.equal(resolveDeepSeekApiKey({ DEEPSEEK_KEY: '' }, { DEEPSEEK_API: 'test-key' }), '');
  const input = { screen: 'home', locale: 'pt', question: 'O que é Sepolia?', history: [
    { role: 'user', content: 'O que é uma cota?' }, { role: 'assistant', content: 'Uma cota é participação.' },
    { role: 'user', content: 'O que é Sepolia?' }
  ] };
  const offline = await answerLinaChat(input);
  assert.equal(offline.source, 'local');
  assert.match(offline.reply, /Sepolia/);
  let sent;
  const online = await answerLinaChat(input, { apiKey: 'test-key', fetcher: async (url, options) => {
    assert.equal(url, 'https://api.deepseek.com/chat/completions');
    assert.equal(options.headers.Authorization, 'Bearer test-key');
    sent = JSON.parse(options.body);
    return { ok: true, json: async () => ({ choices: [{ message: { content: 'Sepolia é uma rede de teste.' } }] }) };
  } });
  assert.equal(online.source, 'deepseek');
  assert.equal(sent.model, 'deepseek-v4-pro');
  assert.equal(sent.max_tokens, 2048);
  assert.equal(sent.reasoning_effort, 'low');
  assert.deepEqual(sent.thinking, { type: 'enabled' });
  assert.match(sent.messages[0].content, /(?:parte de um investimento coletivo|fração de participação)/);
  assert.equal(sent.messages.at(-1).content, input.question);
  assert.ok(sent.messages.some(message => message.content === 'O que é uma cota?'));
  assert.equal(sent.messages.filter(message => message.content === input.question).length, 1);
  const repeated = await answerLinaChat(input, { apiKey: 'test-key', fetcher: async () => ({
    ok: true, json: async () => ({ choices: [{ message: { content: 'Uma cota é participação.' } }] })
  }) });
  assert.deepEqual(repeated, offline);
  const noBalance = await answerLinaChat(input, { apiKey: 'test-key', fetcher: async () => ({ ok: false, status: 402 }) });
  assert.deepEqual(noBalance, offline);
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
    resolveRequest({ ok: true, json: async () => ({ reply: 'Sepolia é uma rede de teste.', source: 'deepseek' }) });
    await new Promise(resolve => setTimeout(resolve, 600));
    assert.equal(input.value, '');
    assert.doesNotMatch(page.renderWidget(null, 'Investir'), /class="source">|Guia local da demonstração/);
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
  const input = { value: shareQuestion, focus() {} };
  globalThis.document = { addEventListener() {} };
  globalThis.window = { __lina: null };
  globalThis.fetch = async () => { calls++; throw new Error('offline'); };
  try {
    const page = createEducationPage({ app: { lang: 'pt', page: 'home' }, $: selector => selector === '#chat-input' ? input : null,
      T: pt => pt, fmt: value => String(value), image: () => '', heading: () => '', esc: value => String(value),
      toast() {}, shell() {}, paintWidget() {} });
    await page.onClick({ dataset: { action: 'send-chat' } });
    await new Promise(resolve => setTimeout(resolve, 600));
    input.value = profitQuestion;
    await page.onClick({ dataset: { action: 'send-chat' } });
    await new Promise(resolve => setTimeout(resolve, 600));
    assert.equal(calls, 2);
    const widget = page.renderWidget(null, 'Portfólio');
    assert.doesNotMatch(widget, /chat-loading|A consulta às fontes está indisponível/);
    assert.match(widget, /2% de participação/);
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
