import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLinaAppPrompt } from '../dist/groq-chat.js';

test('Lina receives typed contextual values for token, simulation and market', () => {
  const withContext = (page, data, lang = 'pt') => buildLinaAppPrompt(lang, page, '', [], { screen: page, data });
  assert.match(withContext('token', { events: 5 }), /Eventos carregados: 5/);
  assert.match(withContext('simulation', { amount: 10200, shares: 197 }), /R\$.*10\.200,00.*197 cotas/);
  assert.match(withContext('market', { lastOperation: { pt: 'Oferta bloqueada', en: 'Offer blocked' } }, 'en'), /Last operation: Offer blocked/);
  assert.doesNotMatch(buildLinaAppPrompt('pt', 'pix', '', [], { screen: 'token', data: { events: 42 } }), /Eventos carregados: 42/);
});

test('sensitive account screens omit visible text from the chat prompt', () => {
  for (const page of ['pix', 'onboarding', 'statement']) {
    assert.doesNotMatch(buildLinaAppPrompt('pt', page, 'ana@example.test'), /ana@example.test/);
  }
});

test('offline Lina routes a question without inventing rates or financial outcomes', async () => {
  const {localLinaAnswer, linaTourLocale, linaAreaForQuestion, linaAreas}=await import('../dist/groq-chat.js');
  assert.match(localLinaAnswer('Onde faço um depósito?', 'home','pt'), /Investir.*Depositar/);
  assert.match(localLinaAnswer('How do I redeem?', 'assets','en'), /Explore assets/);
  assert.match(localLinaAnswer('Qual o valor exato do imposto em 2032?', 'home','pt'), /Dados fictícios|consultar uma pessoa|Extrato/);
  assert.equal(linaTourLocale('Lina, me explique tudo sobre a aplicação'), 'pt');
  assert.equal(linaTourLocale('Lina, tell me everything about the app'), 'en');
  assert.match(localLinaAnswer('Lina, me explique tudo sobre a aplicação', 'home', 'pt'), /Portfólio.*Investir.*Pix.*Carteira.*Extrato/i);
  assert.match(localLinaAnswer('Lina, tell me everything about the app', 'home', 'en'), /Portfolio.*Invest.*Pix.*Wallet.*Statement/i);
  assert.match(localLinaAnswer('Qual investimento você recomenda comprar?', 'assets', 'pt'), /Não posso recomendar um investimento/i);
  assert.match(localLinaAnswer('Should I share my private key?', 'trust', 'en'), /Never share passwords/i);
  assert.equal(linaAreas.length, 14);
  assert.equal(linaAreaForQuestion('Quero entender o Câmbio')?.[0], 'simulation');
  assert.equal(linaAreaForQuestion('Tell me about Succession')?.[0], 'succession');
});
