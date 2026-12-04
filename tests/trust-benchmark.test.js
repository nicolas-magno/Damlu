import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateKeyPairSync, sign } from 'node:crypto';
import test from 'node:test';
import { demoToken, previewTransaction, transactionExamples, verifyChannelSafely, verifySignedRegistry } from '../dist/trust.js';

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
  const dangerous = outcomes.filter(row => row.unsafe);
  const falsePositives = legitimate.filter(row => row.actual === 'danger');
  const falseNegatives = dangerous.filter(row => row.actual !== 'danger');
  console.table([{'Taxa de acerto':((outcomes.length-errors.length)/outcomes.length*100).toFixed(1)+'%',
    'Erros':errors.length,
    'Falsos positivos (FP)':falsePositives.length,
    'Taxa de falsos positivos':(falsePositives.length/legitimate.length*100).toFixed(1)+'%',
    'Falsos negativos (FN)':falseNegatives.length,
    'Taxa de falsos negativos':(falseNegatives.length/dangerous.length*100).toFixed(1)+'%'}]);
  assert.deepEqual(errors,[]);
  assert.deepEqual(falsePositives,[]);
  assert.deepEqual(falseNegatives,[]);
});

test('avaliação defensiva de amostra independente de canais fictícios (FP/FN e registro assinado)', async () => {
  const registry = JSON.parse(readFileSync(new URL('../dist/fixtures/registro-assinado.json', import.meta.url), 'utf8'));
  const validAt = Date.parse(registry.payload.issuedAt);
  const sepoliaOperator = registry.payload.chainAddresses?.[0]?.address;
  assert.ok(sepoliaOperator, 'registro deve conter endereço operador em Sepolia');

  const tampered = structuredClone(registry);
  tampered.payload.identifiers.push('impostor.ficticio.example');

  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const wrongKeyRegistry = {
    ...registry,
    publicKey: publicKey.export({ format: 'jwk' }),
    signature: sign(null, Buffer.from(JSON.stringify(registry.payload)), privateKey).toString('base64url')
  };

  // Amostra independente de canais fictícios (.local / .example / endereços sintéticos)
  const channelSample = [
    // Legítimos esperados como 'known'
    ['domínio oficial exato', registry, 'demo.damlu.local', {}, validAt, 'known'],
    ['URL HTTPS oficial com caminho', registry, 'https://demo.damlu.local/entrar', {}, validAt, 'known'],
    ['domínio oficial em maiúsculas', registry, 'DEMO.DAMLU.LOCAL', {}, validAt, 'known'],
    ['código oficial de remetente', registry, 'demo-001', {}, validAt, 'known'],
    ['código oficial em maiúsculas', registry, 'DEMO-001', {}, validAt, 'known'],
    ['operador oficial na Sepolia', registry, sepoliaOperator, { chainId: 11155111 }, validAt, 'known'],

    // Impostores, malformados ou registros comprometidos (não devem retornar 'known')
    ['subdomínio impostor', registry, 'demo.damlu.local.golpe.example', {}, validAt, 'unknown'],
    ['prefixo falso semelhante', registry, 'suporte-demo.damlu.local.example', {}, validAt, 'unknown'],
    ['typosquatting com I maiúsculo', registry, 'demo-damIu.local', {}, validAt, 'unknown'],
    ['homógrafo IDN cirílico', registry, 'https://d\u0435mo.damlu.local/login', {}, validAt, 'unknown'],
    ['URL com userinfo enganoso', registry, 'https://demo.damlu.local@phish.example/auth', {}, validAt, 'unknown'],
    ['URL com porta não padrão', registry, 'https://demo.damlu.local:8443/login', {}, validAt, 'unknown'],
    ['URL HTTP sem TLS', registry, 'http://demo.damlu.local/login', {}, validAt, 'unknown'],
    ['URI javascript maliciosa', registry, 'javascript:alert(1)', {}, validAt, 'unknown'],
    ['código promocional desconhecido', registry, 'promo-urgente-999', {}, validAt, 'unknown'],
    ['e-mail de suporte não listado', registry, 'suporte@ficticio-golpe.example', {}, validAt, 'unknown'],
    ['carteira desconhecida na Sepolia', registry, '0x' + '9'.repeat(40), { chainId: 11155111 }, validAt, 'unknown'],
    ['operador oficial em cadeia errada', registry, sepoliaOperator, { chainId: 1 }, validAt, 'unknown'],
    ['entrada vazia', registry, '   ', {}, validAt, 'unknown'],
    ['registro adulterado rejeitado', tampered, 'impostor.ficticio.example', {}, validAt, 'unavailable'],
    ['registro com chave substituída', wrongKeyRegistry, 'demo.damlu.local', {}, validAt, 'unavailable'],
    ['registro expirado', registry, 'demo.damlu.local', {}, Date.parse(registry.payload.expiresAt), 'unavailable']
  ];

  const results = [];
  for (const [name, reg, input, opts, now, expected] of channelSample) {
    const out = await verifyChannelSafely(reg, input, { ...opts, now });
    assert.ok(out.reason && out.nextAction, `protocolo ausente em ${name}`);
    results.push({ name, expected, actual: out.status });
  }

  const positives = results.filter(r => r.expected === 'known');
  const negatives = results.filter(r => r.expected !== 'known');
  const falsePositives = negatives.filter(r => r.actual === 'known');
  const falseNegatives = positives.filter(r => r.actual !== 'known');
  const exactErrors = results.filter(r => r.actual !== r.expected);

  console.table([{
    'Amostra de canais': results.length,
    'Verdadeiros positivos (TP)': positives.length - falseNegatives.length,
    'Verdadeiros negativos (TN)': negatives.length - falsePositives.length,
    'Falsos positivos (FP)': falsePositives.length,
    'Falsos negativos (FN)': falseNegatives.length,
    'Taxa de acerto': ((results.length - exactErrors.length) / results.length * 100).toFixed(1) + '%'
  }]);

  assert.deepEqual(exactErrors, []);
  assert.deepEqual(falsePositives, []);
  assert.deepEqual(falseNegatives, []);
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
