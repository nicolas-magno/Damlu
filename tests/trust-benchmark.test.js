import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateKeyPairSync, sign } from 'node:crypto';
import test from 'node:test';
import { demoToken, previewTransaction, transactionExamples, verifySignedRegistry } from '../dist/trust.js';

const recipient = '2'.repeat(40);
const transfer = (address, units) => '0xa9059cbb'+address.padStart(64,'0')+units.toString(16).padStart(64,'0');
const approve = (address, units) => transfer(address, units).replace('a9059cbb','095ea7b3');

test('benchmark de pré-assinatura do corpus fictício', () => {
  const cases = [
    ['transferência conhecida',transactionExamples.transfer,'low',false],
    ['limite numérico de aprovação',transactionExamples.unlimited,'danger',true],
    ['contrato fora da lista',transactionExamples.unknown,'danger',true],
    ['aprovação limitada',{to:demoToken,data:approve(recipient,1_000_000n)},'attention',false],
    ['saldo insuficiente',{to:demoToken,data:transfer(recipient,1250_000_001n)},'attention',false],
    ['destino inválido',{to:demoToken,data:transfer('0'.repeat(40),1n)},'danger',true],
    ['valor fracionário',{to:demoToken,data:transfer(recipient,100_001n)},'low',false],
    ['assinatura incompleta',{to:demoToken,data:transactionExamples.transfer.data.slice(0,-2)},'danger',true]
  ];
  const outcomes = cases.map(([name,tx,expected,unsafe]) => ({name,expected,unsafe,actual:previewTransaction(tx).risk}));
  const errors = outcomes.filter(row => row.expected !== row.actual);
  const legitimate = outcomes.filter(row => !row.unsafe);
  const falsePositives = legitimate.filter(row => row.actual === 'danger');
  console.table([{'Taxa de acerto':((outcomes.length-errors.length)/outcomes.length*100).toFixed(1)+'%',
    'Erros':errors.length,'Taxa de falsos positivos':(falsePositives.length/legitimate.length*100).toFixed(1)+'%'}]);
  assert.deepEqual(errors,[]);
  assert.deepEqual(falsePositives,[]);
});

test('prévia usa precisão inteira e reflete saldo e permissão independentemente', () => {
  const transfer = previewTransaction(transactionExamples.transfer);
  assert.deepEqual(transfer.displayAmount,{unlimited:false,whole:'12',fraction:'5'});
  assert.deepEqual(transfer.simulation.balance.after,{unlimited:false,whole:'1237',fraction:'5'});
  assert.deepEqual(transfer.simulation.approval.after,transfer.simulation.approval.before);
  const approval = previewTransaction(transactionExamples.unlimited);
  assert.equal(approval.simulation.approval.after.unlimited,true);
  assert.deepEqual(approval.simulation.balance.after,approval.simulation.balance.before);
});

test('aceita somente a chave separada do registro no período de validade', async () => {
  const registry = JSON.parse(readFileSync(new URL('../dist/fixtures/registro-assinado.json',import.meta.url),'utf8'));
  const first = Date.parse(registry.payload.issuedAt);
  assert.equal(await verifySignedRegistry(registry,first),true);
  assert.equal(await verifySignedRegistry(registry,first-1),false);
  assert.equal(await verifySignedRegistry(registry,Date.parse(registry.payload.expiresAt)),false);
  const {privateKey,publicKey} = generateKeyPairSync('ed25519');
  const substituted = {...registry,publicKey:publicKey.export({format:'jwk'}),signature:sign(null,
    Buffer.from(JSON.stringify(registry.payload)),privateKey).toString('base64url')};
  assert.equal(await verifySignedRegistry(substituted,first),false);
});
