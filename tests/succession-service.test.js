import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { PaymentService } from '../server/payment-service.mjs';
import { SuccessionService, successionPolicy } from '../server/succession-service.mjs';

const DAY = 86_400_000;
const actor = name => ({ email: name + '@damlu.example', walletId: 'wallet:' + name });
const owner = actor('titular-silva');
const ana = actor('herdeira-ana');
const pedro = actor('herdeiro-pedro');
const structure = actor('estrutura-cartorio');
const reviewer = actor('revisor');
const guardian = number => actor('guardiao-' + number);
const evidence = ['death', 'identity', 'biometric', 'BR:inventario', 'KY:registro-estrutura'];
const pedroEvidence = [...evidence, 'US:probate', 'US:identificacao-fiscal'];

async function setup(t, policy = successionPolicy) {
  const dir = await mkdtemp(join(tmpdir(), 'damlu-succession-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  let now = Date.UTC(2026, 0, 1);
  const options = { file: join(dir, 'demo.json'), webhookSecret: 'fictional-test-webhook-secret', clock: () => now };
  const restart = () => new SuccessionService({ payments: new PaymentService(options), policy });
  const service = restart();
  const view = async (who, family = 'silva') => (await service.overview(who)).scenarios.find(row => row.id === family);
  const act = async (who, action, input = {}, family = 'silva') =>
    service.act(who, family, action, { caseId: (await view(who, family))?.case?.id, ...input }, randomUUID());
  return { service, restart, act, view, advance: ms => { now += ms; } };
}

async function publish({ act, view }, holder = owner, family = 'silva') {
  const row = await view(holder, family);
  await act(holder, 'save', { version: row.plan.version, instructions: 'Instruções da família', beneficiaries: row.plan.beneficiaries }, family);
  return act(holder, 'publish', { version: 1 }, family);
}

async function submit(context, who, documents, family = 'silva') {
  const { act, view } = context;
  let row = await view(who, family);
  await act(who, 'claim', { protocol: row.notice.protocol, version: row.case.version }, family);
  row = await view(who, family);
  await act(who, 'evidence', { documents, version: row.case.version }, family);
}

async function confirmQuorum(context, who, documents, family = 'silva') {
  const { act, view } = context;
  await submit(context, who, documents, family);
  const row = await view(reviewer, family);
  const claimId = (await view(who, family)).case.claims[0].id;
  await act(reviewer, 'verify', { claimId, version: row.case.version }, family);
  const first = await view(guardian(1), family);
  await Promise.all([act(guardian(1), 'vote', { claimId, version: first.case.version }, family),
    act(guardian(2), 'vote', { claimId, version: first.case.version }, family)]);
  const voted = await view(reviewer, family);
  assert.equal(voted.case.claims.find(claim => claim.id === claimId).voteCount, 2);
  return { claimId, version: voted.case.version };
}

async function ready(context, who, documents, family = 'silva') {
  const command = await confirmQuorum(context, who, documents, family);
  await context.act(reviewer, 'review', { ...command, decision: 'APPROVED', reason: 'Revisão fictícia concluída' }, family);
  return command.claimId;
}

test('D06 persists invitation, isolated claims, review and both proportional exits exactly once', async t => {
  const context = await setup(t);
  const { act, service, view, restart, advance } = context;
  await publish(context);
  assert.deepEqual((await service.overview(actor('outra-pessoa'))).scenarios, []);
  await assert.rejects(act(ana, 'report', { version: 2 }), { status: 403 });
  await act(structure, 'report', { version: 2 });
  const beforeClaim = await view(ana);
  assert.equal(beforeClaim.case.claims.length, 0);
  assert.ok(beforeClaim.notice.protocol);
  await assert.rejects(act(ana, 'claim', { version: 1, protocol: (await view(pedro)).notice.protocol }), { status: 403 });
  const anaId = await ready(context, ana, evidence);
  const pedroId = await ready(context, pedro, pedroEvidence);
  assert.equal((await view(ana)).case.claims.length, 1);
  assert.equal((await view(ana)).case.claims[0].id, anaId);
  await act(structure, 'report', { version: 2 });
  const restarted = await restart().overview(reviewer);
  assert.equal(restarted.scenarios.find(row => row.id === 'silva').case.claims.filter(claim => claim.reviewStatus === 'APPROVED').length, 2);
  advance(30 * DAY - 1);
  const current = await view(ana);
  await assert.rejects(service.act(ana, 'silva', 'execute', { caseId: current.case.id, version: current.case.version, choice: 'port' }, 'before-limit'), { status: 409 });
  advance(1);
  const input = { caseId: current.case.id, version: current.case.version, choice: 'port' };
  const results = await Promise.all([service.act(ana, 'silva', 'execute', input, 'same-claim'),
    service.act(ana, 'silva', 'execute', input, 'same-claim')]);
  assert.deepEqual(results.map(result => result.receipt), [results[0].receipt, results[0].receipt]);
  assert.equal(results[0].receipt.cents, 60_000);
  const redemption = await act(pedro, 'execute', { version: (await view(pedro)).case.version, choice: 'redeem' });
  assert.equal(redemption.receipt.claimId, pedroId);
  assert.equal(redemption.receipt.cents, 39_200);
  assert.equal(redemption.receipt.penaltyCents, 800);
  assert.equal(redemption.receipt.currency, 'EUR');
  assert.equal((await view(owner)).case.ledger.length, 2);
  assert.equal((await view(owner)).case.remainingUnits, 0);
});

test('D06 blocks direct receipt and minors, invalidates votes after changes and handles disputes and revocation', async t => {
  const context = await setup(t);
  const { act, view, advance } = context;
  for (const [family, holder, heir, documents, opinion] of [
    ['santos', actor('titular-santos'), actor('herdeiro-miguel'), ['death', 'identity', 'biometric', 'KY:registro-estrutura', 'PT:habilitacao'], 'REPRESENTATION_REQUIRED'],
    ['alemao', actor('titular-alemao'), actor('herdeiro-erik'), ['death', 'identity', 'biometric', 'BR:inventario', 'KY:registro-estrutura', 'DE:certidao'], 'REJECTED']
  ]) {
    await publish(context, holder, family);
    await act(structure, 'report', { version: 2 }, family);
    const command = await confirmQuorum(context, heir, documents, family);
    await assert.rejects(act(reviewer, 'review', { ...command, decision: 'APPROVED', reason: 'Tentativa dentro da demo' }, family),
      { status: 409, message: 'O parecer atual impede aprovação direta.' });
    const { case: current } = await view(heir, family);
    assert.equal(current.claims[0].opinion.status, opinion);
    await assert.rejects(act(heir, 'execute', { version: current.version, choice: 'redeem' }, family), { status: 409 });
    assert.equal((await view(holder, family)).case.ledger.length, 0);
  }
  const joao = actor('herdeiro-joao');
  await ready(context, joao, ['death', 'identity', 'biometric', 'KY:registro-estrutura', 'PT:habilitacao'], 'santos');
  advance(30 * DAY);
  await act(joao, 'execute', { version: (await view(joao, 'santos')).case.version, choice: 'port' }, 'santos');
  assert.equal((await view(actor('titular-santos'), 'santos')).case.ledger[0].claimId, 'joao');

  await publish(context);
  await act(structure, 'report', { version: 2 });
  const claimId = await ready(context, ana, evidence);
  const open = (await view(ana)).case;
  await act(ana, 'dispute', { version: open.version });
  advance(30 * DAY);
  const disputed = (await view(ana)).case;
  await assert.rejects(act(ana, 'execute', { version: disputed.version, choice: 'port' }), { status: 409 });
  await act(reviewer, 'resolve', { version: disputed.version, reason: 'Contestação analisada na demo' });
  const resolved = (await view(ana)).case;
  await assert.rejects(act(ana, 'execute', { version: resolved.version, choice: 'port' }), { status: 409 });
  await act(guardian(1), 'replace', { version: resolved.version, guardian: 'guardiao-3' });
  await act(guardian(2), 'replace', { version: (await view(guardian(2))).case.version, guardian: 'guardiao-3' });
  assert.equal((await view(reviewer)).case.claims.find(claim => claim.id === claimId).voteCount, 0);
  const audit = (await view(ana)).case.history;
  assert.equal(audit.find(event => event.action === 'review').detail.reason, 'Revisão fictícia concluída');
  assert.equal(audit.find(event => event.action === 'evidence').detail.opinion.status, 'APPROVED');
  assert.ok(audit.find(event => event.action === 'evidence').detail.opinion.findings.some(finding => finding.country === 'KY'));
  await assert.rejects(act(guardian(3), 'vote', { version: (await view(reviewer)).case.version, claimId }), { status: 403 });
  await act(owner, 'revoke', { version: (await view(owner)).case.version });
  assert.equal((await view(owner)).case.status, 'revoked');
  assert.equal((await view(owner)).case.ledger.length, 0);
});

test('D06 versions policy by case, blocks stale commands and keeps the revoked audit on reopening', async t => {
  const context = await setup(t);
  const { service, act, view } = context;
  const plan = (await view(owner)).plan;
  const beneficiaries = plan.beneficiaries.map(person => person.id === 'ana' ? { ...person, country: 'AR' } : person);
  await act(owner, 'save', { version: 0, instructions: '', beneficiaries });
  await act(owner, 'publish', { version: 1 });
  await act(structure, 'report', { version: 2 });
  await submit(context, ana, evidence);
  const original = (await view(ana)).case;
  assert.equal(original.claims[0].opinion.status, 'NEEDS_DOCUMENTS');
  assert.equal(original.claims[0].opinion.findings.find(finding => finding.country === 'AR').unknown, true);

  const policy = structuredClone(successionPolicy);
  policy.version++;
  policy.countries.AR = { directReceipt: true, documents: ['protocolo-ar'], reason: 'Revisão fictícia argentina.' };
  const next = new SuccessionService({ payments: service.payments, policy });
  const get = async actor => (await next.overview(actor)).scenarios.find(row => row.id === 'silva');
  assert.equal((await get(ana)).case.ruleVersion, successionPolicy.version);
  await act(owner, 'revoke', { version: original.version });
  await next.act(owner, 'silva', 'publish', { version: 2 }, 'new-plan');
  await next.act(structure, 'silva', 'report', { version: 3 }, 'new-report');
  const invitation = await get(ana);
  assert.notEqual(invitation.case.id, original.id);
  assert.equal(invitation.past[0].status, 'revoked');
  await assert.rejects(next.act(ana, 'silva', 'claim', {
    caseId: original.id, version: invitation.case.version, protocol: invitation.notice.protocol
  }, 'old-case'), { status: 409 });
  await next.act(ana, 'silva', 'claim', {
    caseId: invitation.case.id, version: invitation.case.version, protocol: invitation.notice.protocol
  }, 'new-claim');
  const reopened = await get(ana);
  assert.equal(reopened.case.ruleVersion, policy.version);
  assert.ok(reopened.case.claims[0].opinion.required.includes('AR:protocolo-ar'));
});

test('D06 rejects duplicate votes and standalone review decisions and serializes revocation before execution', async t => {
  const context = await setup(t);
  const { service, act, view, advance } = context;
  await publish(context);
  await act(structure, 'report', { version: 2 });
  const claimId = await ready(context, ana, evidence);
  const row = await view(reviewer);
  const reviewId = row.case.claims.find(claim => claim.id === claimId).reviewId;
  assert.ok(reviewId);
  await assert.rejects(service.payments.decideReviewCase(reviewer, reviewId, { decision: 'APPROVED' }), { status: 404 });
  await act(guardian(1), 'vote', { claimId, version: row.case.version });
  assert.equal((await view(ana)).case.claims[0].voteCount, 2);
  await assert.rejects(act(ana, 'review', { claimId, version: row.case.version, decision: 'APPROVED' }), { status: 403 });
  advance(30 * DAY);
  const command = { caseId: row.case.id, version: row.case.version };
  const results = await Promise.allSettled([
    service.act(owner, 'silva', 'revoke', command, 'race-revoke'),
    service.act(ana, 'silva', 'execute', { ...command, choice: 'port' }, 'race-execute')
  ]);
  assert.deepEqual(results.map(result => result.status), ['fulfilled', 'rejected']);
  assert.equal(results[1].reason.status, 409);
  assert.equal((await view(owner)).case.ledger.length, 0);
});


test('D06 lets the holder revoke publication before notification', async t => {
  const context = await setup(t);
  const { act, view } = context;
  await publish(context);
  await act(owner, 'unpublish', { version: 2 });
  assert.equal((await view(owner)).plan.history.at(-1).event, 'unpublish');
  await assert.rejects(act(structure, 'report', { version: 3 }), { status: 409 });
  assert.equal((await view(ana)).notice, undefined);
});

test('D06 records the contact channel and acknowledgement without exposing it to guardians or another heir', async t => {
  const context = await setup(t);
  const { act, view } = context;
  await publish(context);
  await act(structure, 'report', { version: 2 });
  const version = (await view(structure)).case.version;
  await assert.rejects(act(guardian(1), 'notify', { claimId: 'ana', channel: 'email', version }), { status: 403 });
  await act(structure, 'notify', { claimId: 'ana', channel: 'email', version });
  const invitation = await view(ana);
  assert.equal(invitation.notice.channel, 'email');
  await act(ana, 'claim', { protocol: invitation.notice.protocol, version: invitation.case.version, awareness: 'unaware' });
  const structureView = (await view(structure)).case;
  assert.ok(structureView.claims[0].contact.acknowledgedAt);
  assert.equal(structureView.claims[0].contact.awareness, 'unaware');
  assert.equal(structureView.history.at(-1).detail.channel, 'email');
  assert.equal((await view(guardian(1))).case.claims[0].contact, undefined);
  assert.equal((await view(pedro)).case.claims.length, 0);
  assert.equal((await view(ana)).case.remainingUnits, undefined);
  assert.equal((await view(ana)).case.ledger.length, 0);
});

test('D06 revocation with a stale view still closes the same case after a concurrent vote', async t => {
  const context = await setup(t);
  const { service, act, view } = context;
  await publish(context);
  await act(structure, 'report', { version: 2 });
  await submit(context, ana, evidence);
  const reviewerView = (await view(reviewer)).case;
  await act(reviewer, 'verify', { claimId: 'ana', version: reviewerView.version });
  const shared = (await view(owner)).case;
  await Promise.all([
    service.act(guardian(1), 'silva', 'vote', { claimId: 'ana', caseId: shared.id, version: shared.version }, 'race-vote'),
    service.act(owner, 'silva', 'revoke', { caseId: shared.id, version: shared.version }, 'race-owner')
  ]);
  const closed = (await view(owner)).case;
  assert.equal(closed.status, 'revoked');
  assert.deepEqual(closed.history.slice(-2).map(event => event.action), ['vote', 'revoke']);
  assert.equal(closed.ledger.length, 0);
  await assert.rejects(act(guardian(2), 'vote', { claimId: 'ana', version: closed.version }), { status: 409 });
  await assert.rejects(act(ana, 'execute', { version: closed.version, choice: 'port' }), { status: 409 });
});
