import assert from 'node:assert/strict';
import {randomBytes, webcrypto} from 'node:crypto';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {PaymentService} from '../server/payment-service.mjs';
import {startLocalServer} from './server-fixture.mjs';

test('HTTP local preserva sessão, isolamento, autenticação de webhook e resposta após HTTP 429', {timeout:10000}, async t => {
  const {base,file,webhookSecret,logs,containsLogText} = await startLocalServer(t);
  const call = (path, input, headers = {}) => fetch(new URL(path,base), {
    method:input ? 'POST' : 'GET',
    headers:{...(input ? {'Content-Type':'application/json'} : {}), ...headers},
    body:input ? JSON.stringify(input) : undefined,
    signal:AbortSignal.timeout(2000)
  });
  const question = 'Compare meu checklist individual com a Política KYC §3.1.';
  const turn = {screen:'compliance',question};
  const evidence = {documentId:'politica-kyc', version:'1.0', item:'3.1'};
  const result = await (await call('/v1/assistant/turn', turn)).json();
  assert.deepEqual(result.sources, [evidence]);
  const historical = await (await call('/v1/assistant/turn', {...turn, asOf:'2020-01-01'})).json();
  assert.equal(historical.status, 'insufficient_evidence');
  assert.deepEqual(historical.sources, []);
  assert.ok(logs().some(log => log.event === 'assistant_response' && log.mode === 'local' && log.sources[0]?.item === '3.1'));
  assert.equal(containsLogText(question),false);

  const keys = await webcrypto.subtle.generateKey({name:'ECDSA', namedCurve:'P-256'}, false, ['sign','verify']);
  const publicKey = await webcrypto.subtle.exportKey('jwk', keys.publicKey);
  async function login(email) {
    const start = await call('/api/auth/start', {email});
    const {challengeId, demoCode} = await start.json();
    const response = await call('/api/auth/verify', {challengeId, code:demoCode, publicKey});
    assert.equal(response.status, 200);
    const cookie = response.headers.get('set-cookie');
    assert.match(cookie, /HttpOnly; SameSite=Strict; Path=\/; Max-Age=86400/);
    return {Cookie:cookie.split(';')[0]};
  }
  const owner = await login('a@example.test');
  const other = await login('b@example.test');
  const first = await call('/api/orders', {amountBRL:200}, {...owner,'Idempotency-Key':'lab-order'});
  const second = await call('/api/orders', {amountBRL:300}, {...other,'Idempotency-Key':'lab-order'});
  assert.equal(first.status, 201);
  assert.equal(second.status, 201);
  const {order} = await first.json();
  const {order:otherOrder} = await second.json();
  assert.notEqual(order.id, otherOrder.id);
  for (const [ownOrder, foreignOrder, session] of [[order,otherOrder,owner],[otherOrder,order,other]]) {
    const visible = await call('/api/orders/' + ownOrder.id, null, session);
    assert.equal(visible.status,200);
    assert.equal((await visible.json()).order.id,ownOrder.id);
    assert.equal((await call('/api/orders/' + foreignOrder.id, null, session)).status,404);
    const list = await (await call('/api/orders',null,session)).json();
    assert.deepEqual(list.orders.map(item => item.id),[ownOrder.id]);
  }
  assert.equal((await call('/api/orders/' + order.id)).status, 401);

  const event = {eventId:'lab-pix', txid:order.txid, amountCents:order.amountCents, currency:'BRL', status:'confirmed'};
  const timestamp = String(Date.now());
  const signature = new PaymentService({file, webhookSecret}).signWebhook(JSON.stringify(event), timestamp);
  const timestampHeader = {'x-demo-timestamp':timestamp};
  const wrongKey = randomBytes(32).toString('hex');
  const wrongSignature = new PaymentService({file,webhookSecret:wrongKey}).signWebhook(JSON.stringify(event),timestamp);
  for (const sent of [timestampHeader, {...timestampHeader,'x-demo-signature':'invalida'},
    {...timestampHeader,'x-demo-signature':wrongSignature}]) {
    assert.equal((await call('/api/webhooks/pix',event,sent)).status,401);
  }
  const pending = await (await call('/api/orders/' + order.id,null,owner)).json();
  assert.equal(pending.order.status,'PENDING');
  assert.equal((await call('/api/webhooks/pix',event,{...timestampHeader,'x-demo-signature':signature})).status,200);
  for (const secret of [webhookSecret,wrongKey,signature,wrongSignature]) assert.equal(containsLogText(secret),false);
  assert.equal((await call('/api/session',null,{Cookie:'damlu_demo=' + 'A'.repeat(43)})).status,401);
  await call('/api/auth/logout', {}, owner);
  assert.equal((await call('/api/session', null, owner)).status, 401);

  let limited;
  for (let i = 0; i < 12; i++) {
    const response = await call('/api/auth/verify', {});
    if (response.status === 429) { limited = response; break; }
    assert.equal(response.status, 422);
  }
  assert.ok(limited);
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get('retry-after')) > 0);
  assert.equal((await limited.json()).code, 'RATE_LIMITED');
  assert.equal((await call('/api/health')).status, 200);
  assert.equal((await call('/api/session', null, other)).status, 200);
});

test('sessão expira no servidor após 24 horas com relógio simulado', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'damlu-session-'));
  t.after(() => rm(directory, {recursive:true, force:true}));
  let now = Date.now();
  const service = new PaymentService({file:join(directory,'payments.json'),
    webhookSecret:randomBytes(32).toString('hex'), clock:() => now});
  const keys = await webcrypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify']);
  const start = await service.startLogin('session@example.test');
  const publicKey = await webcrypto.subtle.exportKey('jwk',keys.publicKey);
  const {token} = await service.verifyLogin(start.challengeId,start.demoCode,publicKey);
  now += 86_400_000 - 1;
  assert.ok(await service.session(token));
  now++;
  assert.equal(await service.session(token), null);
});

test('serviço de pagamentos exige segredo definido e com tamanho mínimo', () => {
  for (const webhookSecret of [undefined,'curto']) {
    assert.throws(() => new PaymentService({webhookSecret}), /PIX_WEBHOOK_SECRET must have at least 24 characters/);
  }
});
