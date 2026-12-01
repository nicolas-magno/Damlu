import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { maskKycValue, adultDate } from '../dist/features/onboarding.js';
import { createSelectiveCredential, verifySelectiveCredential, classifyDocument, searchVault } from '../dist/features/onboarding-demo.js';
import { evaluateJurisdictions, approveGuardian, revokeSuccession, successionAmounts } from '../dist/prototype.js';

const rules = JSON.parse(readFileSync(new URL('../dist/fixtures/regras-jurisdicoes.json', import.meta.url)));

test('ISO date is normalized and a malformed early year cannot pass', () => {
  assert.equal(maskKycValue('dob', '2012-05-10'), '10/05/2012');
  assert.equal(adultDate('2012-05-10', new Date('2026-12-01')), false);
  assert.equal(adultDate('10/05/0510', new Date('2026-12-01')), false);
  assert.equal(adultDate('1990-05-10', new Date('2026-12-01')), true);
});

test('guardians each approve once and quorum needs two distinct people', () => {
  const first = approveGuardian([], 'g1');
  assert.equal(first.quorum, false);
  assert.deepEqual(approveGuardian(first.approvals, 'g1').approvals, ['g1']);
  assert.equal(approveGuardian(first.approvals, 'g2').quorum, true);
});

test('holder revocation clears the succession decision', () => {
  const revoked = revokeSuccession({ status: 'review', decision: ['port', 'port'] });
  assert.equal(revoked.status, 'revoked');
  assert.equal(revoked.decision, null);
  assert.throws(() => revokeSuccession({}, 'Guardian'));
});

test('multi-jurisdiction opinion blocks direct receipt and reports missing evidence', () => {
  const base = { holderCountry: 'BR', structureCountry: 'KY', beneficiaries: [{ pais: 'DE' }] };
  const result = evaluateJurisdictions(base, rules);
  assert.equal(result.status, 'Negado');
  assert.deepEqual(result.countries, ['BR', 'KY', 'DE']);
  assert.equal(evaluateJurisdictions({ ...base, beneficiaries: [{ pais: 'XX' }] }, rules).status, 'Pendente de Documentos');
  const custom = structuredClone(rules);
  custom.countries.XX = { directReceipt: true, documents: [], reason: 'Review' };
  assert.equal(evaluateJurisdictions({ holderCountry: 'XX', beneficiaries: [{ pais: 'XX' }] }, custom).status, 'Aprovado');
});

test('financial comparison deducts two percent and OCR search needs confirmation', () => {
  assert.deepEqual(successionAmounts([{ quantity: 10, price: 10, currency: 'USD' }]), {
    shares: 10, usd: 100, brl: 500, penaltyUSD: 2, penaltyBRL: 10, redemptionUSD: 98, redemptionBRL: 490
  });
  assert.equal(classifyDocument('comprovante-renda.pdf'), 'Comprovante de Renda');
  const document = { kind: 'Comprovante de Renda', fields: { renda: 'R$ 5.000' }, confirmed: false };
  assert.match(searchVault('qual a renda?', [document]), /Nenhum/);
  document.confirmed = true;
  assert.match(searchVault('qual a renda?', [document]), /5.000/);
});

test('selective presentation omits CPF and birth date and verifies disclosure digests', async () => {
  const credential = await createSelectiveCredential({ adult: true, residentBR: true });
  assert.doesNotMatch(JSON.stringify(credential), /cpf|nascimento|birth/i);
  assert.equal((await verifySelectiveCredential(credential)).valid, true);
  credential.disclosures[0].disclosure += 'x';
  assert.equal((await verifySelectiveCredential(credential)).valid, false);
});
