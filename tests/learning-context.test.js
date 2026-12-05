import test from 'node:test';
import assert from 'node:assert/strict';
import { learningContext, learningContextPrompt } from '../dist/learning-context.js';
import { answerLinaChat } from '../server/lina-chat.mjs';
import { assessLearning } from '../server/learning-assessment.mjs';

const practice = { kind: 'calculation', topic: 'cota', variant: 0, values: { amount: 10200, quote: 500, waive: false }, answer: '204' };
const completion = value => ({ ok: true, json: async () => ({ choices: [{ message: { content: typeof value === 'string' ? value : JSON.stringify(value) } }] }) });

test('practice context uses the numerical question, actual draft and server-recomputed result', () => {
  const context = learningContext({ ...practice, expected: 204, question: 'Incorrect client question' }, 'pt');
  assert.match(context.question, /Quantas cotas inteiras/);
  assert.doesNotMatch(context.question, /Ana|100 cotas/);
  assert.equal(context.answer, '204'); assert.equal(context.calculation.answer, 197); assert.equal(context.correct, false);
  assert.equal(context.stage, 'draft'); assert.equal(context.parameters.rateBRLPerUSD, 5);
  assert.match(learningContextPrompt(context, 'pt'), /10200/);
  assert.throws(() => learningContext({ ...practice, topic: '__proto__' }));
  assert.throws(() => learningContext({ ...practice, values: { ...practice.values, waive: 'yes' } }));
});

test('the full explanation and the previously assessed answer remain distinguishable', () => {
  const answer = 'Nova explicação: ' + 'participação não garante lucro. '.repeat(30);
  const context = learningContext({ kind: 'explanation', topic: 'cota', variant: 1, answer,
    assessment: { answer: 'Tenho lucro garantido.', summary: 'A participação não é garantia de retorno.', feedback: ['Revise o risco.'] } });
  assert.equal(context.answer, answer);
  assert.equal(context.assessment.answer, 'Tenho lucro garantido.');
  assert.equal(context.stage, 'edited-after-assessment');
  assert.match(context.question, /3 de 20/);
  assert.throws(() => learningContext({ kind: 'explanation', topic: 'cota', answer: 'x'.repeat(1201) }));
});

test('contextual help reaches the actual model and cannot silently fall back to a generic lesson', async () => {
  let calls = 0;
  const reply = 'Você previu **204 cotas** para R$ 10.200. Vamos conferir os custos que reduzem o saldo antes de dividir pelo preço da cota.';
  const result = await answerLinaChat({ screen: 'education', question: 'Por que minha resposta estava errada?', practice }, {
    apiKey: 'test-secret', fetcher: async (_url, options) => {
      calls++; const { messages } = JSON.parse(options.body);
      assert.equal(messages.at(-2).role, 'system');
      assert.match(messages.at(-2).content, /"answer":"204"/);
      assert.match(messages.at(-2).content, /"shares":197/);
      assert.doesNotMatch(JSON.stringify(messages), /test-secret/);
      return completion(reply);
    }
  });
  assert.equal(calls, 1); assert.equal(result.source, 'deepseek'); assert.equal(result.reply, reply.replaceAll('**', ''));
  await assert.rejects(answerLinaChat({ screen: 'education', question: 'Me dê uma dica nesta etapa.', practice }), { status: 503 });
  await assert.rejects(answerLinaChat({ screen: 'home', question: 'Dica?', practice }), { status: 422 });
});

test('Lina comments on the actual numerical response while code owns correctness', async () => {
  const result = await assessLearning({ ...practice, locale: 'pt' }, { apiKey: 'test', fetcher: async (_url, options) => {
    const { messages } = JSON.parse(options.body);
    const context = JSON.parse(messages[1].content);
    assert.equal(context.answer, '204'); assert.equal(context.calculation.answer, 197);
    assert.match(messages[0].content, /You are Lina/);
    return completion({ summary: 'Você estimou **204 cotas**, mas o saldo após os custos compra *197*. Confira o IOF antes de converter.', correct: true, expected: 204 });
  } });
  assert.equal(result.correct, false); assert.equal(result.expected, 197); assert.match(result.summary, /Você estimou 204 cotas, mas o saldo após os custos compra 197/);
  await assert.rejects(assessLearning({ ...practice, locale: 'pt' }), { status: 503 });
  await assert.rejects(assessLearning({ ...practice, locale: 'pt', answer: '' }), { status: 422 });
});
