import test from 'node:test';
import assert from 'node:assert/strict';
import {Interface} from 'ethers';
import {decodeFixture,statementFixture} from '../server/assistant-tools.mjs';
import {fixtureReturns} from '../dist/quant.js';
import {makeStatements} from '../dist/domain.js';

test('decoder reports full ABI parameters and rejects trailing bytes and unknown deployments', () => {
  const to = '0x'+'3'.repeat(40);
  const iface = new Interface(['function setMintPaused(uint8 asset,bool paused)']);
  const data = iface.encodeFunctionData('setMintPaused',[2,true]);
  assert.deepEqual(decodeFixture({to,data}).args.map(a=>a.value),['2','true']);
  assert.equal(decodeFixture({to,data:data+'00'}).risk,'danger');
  assert.equal(decodeFixture({to:'0x'+'5'.repeat(40),data}).sourceId,null);
});
test('tool preserves dated fixture amounts and row identifiers', () => {
  const r = statementFixture({profile:'bruno',period:'2025-12',question:'saldo',locale:'pt'});
  assert.equal(r.currency,'BRL');
  assert.equal(r.valueCents,makeStatements().bruno[0].closingCents);
  assert.ok(r.sources.every(id => id.startsWith('bruno-2025-12-')));
  assert.equal(statementFixture({profile:'customer',period:'2025-12',question:'saldo'}),null);
});
test('synthetic FX series is reproducible and shared across windows', () => {
  assert.deepEqual(fixtureReturns(1,84),fixtureReturns(1).slice(0,84));
  assert.notDeepEqual(fixtureReturns(0),fixtureReturns(1));
});
test('multi-currency token approval identifies spender and unlimited amount', () => {
  const to = '0x'+'3'.repeat(40);
  const spender = '0x'+'4'.repeat(40);
  const iface = new Interface(['function approve(uint8 asset,address spender,uint256 amount)']);
  const result = decodeFixture({to,data:iface.encodeFunctionData('approve',[2,spender,2n**256n-1n])});
  assert.equal(result.risk,'danger');
  assert.equal(result.recipient,spender);
  assert.equal(result.amount,(2n**256n-1n).toString());
});
test('statement declines mismatched request periods and preserves a requested USD balance', () => {
  const input = {profile:'ana',period:'2026-11',locale:'pt'};
  assert.equal(statementFixture({...input,question:'saldo em 2030'}),null);
  assert.equal(statementFixture({...input,question:'saldo em USD'}).valueCents,makeStatements().ana.at(-1).closingUSDCents);
});

test('education falls back to its synchronous demo if Julia is offline', async t => {
  const {loadDiversificationProjection,projectDiversification} = await import('../dist/learning.js');
  t.mock.method(globalThis,'fetch',async () => { throw new Error('offline'); });
  assert.deepEqual(await loadDiversificationProjection(900,5),projectDiversification(900,5));
});
