import test from 'node:test';
import assert from 'node:assert/strict';
import { explainScenario, fixtureReturns, quantRequest } from '../dist/quant.js';
import { localService } from '../server/local-services.mjs';

test('risco explica o cálculo real do exemplo fixo sem mostrar identificadores técnicos', () => {
  const result = localService('/quant/portfolio-optimize', { initialBRL: 10200 });
  const pt = explainScenario('portfolio-optimize', result);
  assert.equal(pt.metrics[0][1], '41%');
  assert.match(pt.metrics[1][1], /1\.785,67/);
  assert.match(pt.metrics[1][0], /5% piores cenários/);
  assert.match(pt.explanation, /exemplo fixo de R\$ 10\.200/);
  assert.match(pt.limit, /não é uma indicação de quanto converter/);
  assert.doesNotMatch(JSON.stringify(pt), /node-|cvar-grid-v1/);
  const en = explainScenario('portfolio-optimize', result, true);
  assert.match(en.metrics[1][1], /1,785\.67/);
  assert.match(en.limit, /does not change your account or quote/);
});

test('série explica os resultados calculados com a mesma amostra fictícia reproduzível', () => {
  const result = localService('/quant/regime-hurst', { returns: fixtureReturns(0, 252) });
  const pt = explainScenario('regime-hurst', result);
  assert.equal(pt.metrics[0][1], 'Reversão à média');
  assert.equal(pt.metrics[1][1], '0,4516 → 0,4951');
  assert.match(pt.explanation, /próximos de 0,5 não mostram um padrão forte/);
  assert.match(pt.limit, /não prevê a próxima cotação/);
  const en = explainScenario('regime-hurst', result, true);
  assert.equal(en.metrics[1][1], '0.4516 → 0.4951');
  assert.match(en.limit, /does not predict the next rate/);
});

test('série sem estimativa mostra indeterminado e dados inválidos não fabricam resultados', () => {
  const result = { windows: [{ regime: 'indeterminate', hurstExponent: null }] };
  assert.equal(explainScenario('regime-hurst', result).metrics[1][1], '— → —');
  assert.throws(() => explainScenario('regime-hurst', { windows: [] }));
  assert.throws(() => explainScenario('regime-hurst', { windows: [{ regime: '<script>' }] }));
  assert.throws(() => explainScenario('portfolio-optimize', { usdWeight: .41 }));
});

test('uma resposta sem procedência fictícia é recusada em vez de exibir métricas', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ usdWeight: .41, cvar95: 1785.67 }));
  await assert.rejects(quantRequest('portfolio-optimize', { initialBRL: 10200 }), /Missing provenance/);
});
