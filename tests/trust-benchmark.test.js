import assert from 'node:assert/strict';
import test from 'node:test';
import {previewTransaction, TRANSACTION_EXAMPLES} from '../dist/trust.js';

test('benchmark de classificação e simulação pré-assinatura', () => {
  const outcomes = [
    ['transfer', 'low', '10', '90'],
    ['unlimited', 'danger', 'Ilimitado', '100'],
    ['unknown', 'danger', null, null],
    ['limited', 'attention', '10', '100']
  ];
  const results = outcomes.map(([scenario, expected, amount, balance]) => {
    const preview = previewTransaction(TRANSACTION_EXAMPLES[scenario]);
    assert.equal(preview.displayAmount, amount, scenario);
    assert.equal(preview.simulation?.balanceAfter ?? null, balance, scenario);
    return {scenario, expected, received: preview.risk};
  });
  const errors = results.filter(result => result.expected !== result.received);
  const legitimate = results.filter(result => result.expected === 'low');
  const falsePositives = legitimate.filter(result => result.received !== 'low');
  console.table([{'Taxa de acerto': (100 * (results.length - errors.length) / results.length) + '%',
    Erros: errors.length, 'Taxa de falsos positivos': (100 * falsePositives.length / legitimate.length) + '%'}]);
  assert.deepEqual(errors, []);
});
