import test from 'node:test';
import assert from 'node:assert/strict';
import { linaPageQuestion } from '../dist/features/lina-callout.js';
import { buildLinaAppPrompt, linaAreas, localLinaAnswer, resolveLinaReply } from '../dist/groq-chat.js';
import { answerLinaChat } from '../server/lina-chat.mjs';
import { createEducationPage } from '../dist/features/education.js';
import { createLearningTrail, lessonQuestion } from '../dist/learning-trail.js';
import { placementQuestions } from '../dist/learning-levels.js';

const pages = {
  home: [/Portfólio.*Investir.*Carteira.*Extrato/s, /Portfolio.*Invest.*Wallet.*Statement/s],
  pix: [/Pix.*cobrança.*saldo/s, /Pix.*charge.*balance/s],
  simulation: [/câmbio.*custos.*cotas/s, /exchange.*costs.*shares/s],
  assets: [/ativos.*moeda.*preço.*riscos/s, /assets.*currency.*price.*risks/s],
  token: [/cotas.*posição.*histórico/s, /shares.*hold.*history/s],
  market: [/Mercado secundário.*ofertas.*penalidade/s, /secondary market.*offers.*penalty/s],
  statement: [/Extrato.*aportes.*resgates.*câmbio.*taxas/s, /Statement.*deposits.*redemptions.*exchange.*fees/s],
  advisor: [/painel.*carteiras.*cliente.*período/s, /dashboard.*portfolios.*client.*period/s],
  onboarding: [/Cadastro.*obrigatório.*CEP/s, /Verification.*required.*postal code/s],
  succession: [/Cartório digital.*beneficiários.*contesta/s, /Digital registry.*beneficiaries.*contestation/s],
  trust: [/Segurança.*link.*permissões/s, /Security.*link.*permissions/s],
  education: [/trilha.*mini aula.*perguntas.*caderno/s, /path.*mini lesson.*questions.*notes/s],
  compliance: [/Documentos e ajuda.*versão.*vigência/s, /Documents and help.*version.*effective date/s],
  sandbox: [/Laboratório.*cadastro.*Pix.*segurança/s, /Scenario lab.*verification.*Pix.*security/s]
};

const artificial = /materiais fictícios|fictional materials|ficcionais|fictional|fictíci[oa]s?|mock(?:ed)?|demonstração|\bdemo\b|\bsimulad[oa]s?\b/i;

test('every suggested Lina question has a screen-specific answer in Portuguese and English', async () => {
  for (const [page, patterns] of Object.entries(pages)) {
    for (const [index, lang] of ['pt', 'en'].entries()) {
      const question = linaPageQuestion(page, (pt, en) => lang === 'pt' ? pt : en);
      const local = localLinaAnswer(question, page, lang);
      assert.match(local, patterns[index], `${page}/${lang}`);
      assert.doesNotMatch(local, artificial, `${page}/${lang}`);
      const server = await answerLinaChat({ screen: page, locale: lang, question });
      assert.equal(server.reply, local, `${page}/${lang}`);
    }
  }
});

test('free-form questions use the relevant screen and unrelated questions ask for context', () => {
  const cases = [
    ['simulation', 'Como o simulador calcula uma cota?', /câmbio.*custos.*cotas/s],
    ['trust', 'Como posso verificar um link?', /Segurança.*link.*permissões/s],
    ['advisor', 'Quais clientes vejo no painel do assessor?', /carteiras permitidas/],
    ['education', 'Como funciona uma atividade na trilha?', /mini aula.*perguntas/s],
    ['sandbox', 'Qual cenário posso testar?', /Laboratório.*Pix/s],
    ['home', 'Onde fica o extrato?', /Extrato e impostos/],
    ['home', 'O céu está quadrado?', /contexto.*céu está quadrado/s],
    ['home', 'Qual é a previsão do tempo em Marte?', /contexto.*previsão do tempo em Marte/s],
    ['assets', 'Quanto vou ganhar amanhã?', /Não consigo confirmar esse valor/]
  ];
  for (const [page, question, expected] of cases) {
    const reply = localLinaAnswer(question, page, 'pt');
    assert.match(reply, expected, `${page}: ${question}`);
    assert.doesNotMatch(reply, artificial, `${page}: ${question}`);
  }
});

test('Lina grounding names product areas without demo language in area descriptions', () => {
  for (const area of linaAreas) {
    assert.doesNotMatch(area[3], artificial, area[0]);
    assert.doesNotMatch(area[4], artificial, area[0]);
  }
  const prompt = buildLinaAppPrompt('pt', 'education', 'Pergunta da atividade: o que é uma cota?');
  assert.match(prompt, /conteúdo visível.*dados estruturados/s);
  assert.match(prompt, /Pergunta da atividade/);
  assert.match(prompt, /não chame repetidamente/);
  const natural = resolveLinaReply('Como posso verificar um link?', 'trust', 'pt', [],
    'Não consigo confirmar com os materiais fictícios da Damlu.');
  assert.match(natural, /Segurança.*link.*permissões/s);
  assert.doesNotMatch(natural, artificial);
});

test('Lina answers explicit real-money questions honestly and paraphrases document requirements', async () => {
  const reality = await answerLinaChat({ screen: 'home', locale: 'pt', question: 'A Damlu é uma simulação?' });
  assert.match(reality.reply, /não movimentam dinheiro real/);
  assert.doesNotMatch(reality.reply, artificial);
  assert.match(localLinaAnswer('Qual meu saldo real?', 'home', 'pt'), /Não consigo confirmar esse valor/);
  const documents = await answerLinaChat({ screen: 'compliance', locale: 'pt', question: 'Quais documentos preciso para o cadastro?' });
  assert.match(documents.reply, /ficha cadastral.*comprovante de endereço.*origem dos recursos/s);
  assert.doesNotMatch(documents.reply, artificial);
  assert.ok(documents.policy?.evidence?.length);
});

test('learning chat teaches the active question and explains a wrong answer', async () => {
  const savedDocument = globalThis.document;
  const savedWindow = globalThis.window;
  const savedFetch = globalThis.fetch;
  const records = new Map();
  const storage = { getItem: key => records.get(key), setItem: (key, value) => records.set(key, value) };
  const trail = createLearningTrail({ account: 'lina-learning-context', storage });
  trail.setAudience('adult');
  placementQuestions.adult.forEach((question, index) => trail.recordPlacement(index, question.correct));
  const lesson = trail.get().selected;
  const question = lessonQuestion(lesson, undefined, 'pre', 'adult', trail.get().placement.level);
  const wrong = question.correct === 0 ? 1 : 0;
  trail.startJourney(lesson, () => 0);
  const input = { value: '', focus() {} };
  globalThis.document = { addEventListener() {} };
  globalThis.window = { scrollTo() {}, __lina: null };
  const requests = [];
  globalThis.fetch = async (_url, options) => {
    const turn = JSON.parse(options.body); requests.push(turn);
    return { ok: true, json: async () => ({ source: 'deepseek', reply: turn.practice.submitted
      ? `Você marcou ${question.options.pt[wrong]}. A alternativa correta é ${question.options.pt[question.correct]}.`
      : 'Nesta pergunta, pense em participação e risco.' }) };
  };
  try {
    const page = createEducationPage({ app: { lang: 'pt', page: 'education' }, learningAccount: 'lina-learning-context',
      learningStorage: storage, $: selector => selector === '#chat-input' ? input
        : selector === 'input[name="trail-choice"]:checked' ? { value: String(wrong) } : null,
      T: pt => pt, image: () => '', esc: String, toast() {}, shell() {}, paintWidget() {} });
    await page.onClick({ dataset: { lesson } });
    await page.onClick({ dataset: { action: 'start-lesson-quiz' } });
    await page.onClick({ dataset: { action: 'open-lina' } });
    await page.onClick({ dataset: { action: 'learning-chat-hint' } });
    await new Promise(resolve => setTimeout(resolve, 600));
    assert.match(page.renderWidget(null, 'Aprender'), /Nesta pergunta.*pense em/s);
    await page.onClick({ dataset: { action: 'check-trail-choice' } });
    await page.onClick({ dataset: { action: 'learning-chat-hint' } });
    await new Promise(resolve => setTimeout(resolve, 600));
    assert.equal(requests.length, 2);
    assert.equal(requests[0].practice.kind, 'quiz');
    assert.equal(requests[1].practice.choice, wrong);
    const chat = page.renderWidget(null, 'Aprender');
    assert.match(chat, /Você marcou.*A alternativa correta é/s);
    assert.match(chat, new RegExp(question.options.pt[question.correct].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    assert.doesNotMatch(chat, artificial);
  } finally {
    globalThis.document = savedDocument;
    globalThis.window = savedWindow;
    globalThis.fetch = savedFetch;
  }
});
