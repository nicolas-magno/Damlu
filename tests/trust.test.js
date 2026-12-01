import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {verifySignedRegistry, checkRegisteredIdentifier, previewTransaction} from '../dist/trust.js';

const registry=JSON.parse(readFileSync(new URL('../dist/fixtures/registro-assinado.json',import.meta.url),'utf8'));
test('registro demonstra assinatura verificável e impede alteração',async()=>{
  assert.equal(await verifySignedRegistry(registry),true);
  assert.equal(checkRegisteredIdentifier(registry,'demo.damlu.local').status,'known');
  assert.equal(checkRegisteredIdentifier(registry,'demo.damlu.local.evil.test').status,'unknown');
  const tampered=structuredClone(registry);tampered.payload.identifiers.push('evil.test');
  assert.equal(await verifySignedRegistry(tampered),false);
});

test('prévia classifica aprovação ilimitada e endereço desconhecido',()=>{
  const spender='0000000000000000000000002222222222222222222222222222222222222222';
  const unlimited='f'.repeat(64);
  const preview=previewTransaction({to:'0x1111111111111111111111111111111111111111',data:'0x095ea7b3'+spender+unlimited});
  assert.equal(preview.functionName,'approve');
  assert.equal(preview.risk,'danger');
  assert.equal(preview.recipient,'0x2222222222222222222222222222222222222222');
  assert.equal(previewTransaction({to:'0x9999999999999999999999999999999999999999',data:'0x'}).risk,'danger');
});

test('registro rejeita chave substituída, prazo inválido e expiração',async()=>{
  const {generateKeyPairSync,sign}=await import('node:crypto');
  const {privateKey,publicKey}=generateKeyPairSync('ed25519');
  const replacement={...registry,publicKey:publicKey.export({format:'jwk'}),
    signature:sign(null,Buffer.from(JSON.stringify(registry.payload)),privateKey).toString('base64url')};
  assert.equal(await verifySignedRegistry(replacement),false);
  for (const expiresAt of ['invalid','2026-01-01T00:00:00Z']) {
    assert.equal(await verifySignedRegistry({...registry,payload:{...registry.payload,expiresAt}}),false);
  }
});
