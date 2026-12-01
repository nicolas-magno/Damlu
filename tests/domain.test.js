import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { minimumBRLForShares } from '../dist/features/share-simulator.js';
import { FEE_SCHEDULE, simulate, makeStatements, answerStatement } from '../dist/domain.js';

test('D02 reproduz os cenários A e B do catálogo', () => {
  assert.equal(simulate(10200, 500).shares, 197);
  assert.equal(simulate(10200, 550).shares, 179);
  assert.equal(simulate(10200, 500).iofBRL, 102);
  assert.equal(simulate(10200, 500).usdBeforeFee, 1980);
});

test('D02 rejeita valores inválidos', () => {
  for (const amount of [0, -1, Number.NaN, 100000001]) assert.throws(() => simulate(amount, 500));
});

test('D02 o simulador inverso encontra o primeiro centavo que compra a quantidade pedida', () => {
  for (const [quote, waiveFee] of [[500, false], [550, false], [500, true]]) {
    for (const units of [1, 179, 197, 198, 1000]) {
      const result = minimumBRLForShares(units, { quote, waiveFee });
      assert.equal(result.shares, units);
      assert.equal(simulate(result.inputBRL, quote, waiveFee).usdForShares, result.usdForShares);
      const oneCentLess = (Math.round(result.inputBRL * 100) - 1) / 100;
      assert.equal(simulate(oneCentLess, quote, waiveFee).shares, units - 1);
    }
  }
  for (const invalid of [0, -1, 1.5, NaN, 1e9]) assert.equal(minimumBRLForShares(invalid), null);
});

test('D02 a planilha de conferência reproduz o cálculo dos três cenários', () => {
  const rows = readFileSync(new URL('../dist/fixtures/planilha-conferencia-d02.csv', import.meta.url), 'utf8').trim().split('\n').slice(1);
  const cases = [['A', 500, false, 197], ['B', 550, false, 179], ['C', 500, true, 198]];
  assert.equal(rows.length, cases.length);
  for (const [index, [id, quote, waiveFee, units]] of cases.entries()) {
    const q = simulate(10200, quote, waiveFee);
    const [scenario, ...values] = rows[index].split(',');
    assert.equal(scenario, id);
    assert.deepEqual(values.map(Number), [
      q.inputBRL, FEE_SCHEDULE.iofBps, q.iofBRL, q.afterIofBRL, q.quoteBRL,
      FEE_SCHEDULE.spreadBps, q.effectiveQuoteBRL, q.usdBeforeFee, q.feeUSD, q.usdForShares,
      q.sharePriceUSD, units, units * q.sharePriceUSD, q.residualUSD
    ]);
  }
});

test('D03 fecha os 36 meses e preserva fontes', () => {
  const all = makeStatements();
  assert.equal(Object.keys(all).length, 3);
  for (const rows of Object.values(all)) {
    assert.equal(rows.length, 12);
    for (let i = 1; i < rows.length; i++) assert.equal(rows[i].openingCents, rows[i-1].closingCents, `continuity at ${rows[i].period}`);
    for (const row of rows) {
      assert.equal(row.closingCents, row.openingCents + row.assetCents + row.fxCents + row.contributionCents - row.withdrawalCents - row.feeCents);
      assert.ok(row.sources.length >= 5);
    }
  }
});

test('D03 responde rendimento e taxas com fonte e se abstém fora do corpus', () => {
  const rows = makeStatements().ana;
  const fees = answerStatement(rows, 'quanto paguei de taxa', 'pt');
  assert.match(fees.text, /taxas/i);
  assert.ok(fees.sources.length > 0);
  assert.equal(answerStatement(rows, 'qual será meu rendimento em 2030?', 'pt').kind, 'insufficient');
});
