import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {webcrypto} from 'node:crypto';
import {PaymentService} from '../server/payment-service.mjs';
import {pixIssuancePayload} from "../dist/pix-journey.js";

async function setup(t, overrides = {}){
  const dir=await mkdtemp(join(tmpdir(),'damlu-payment-'));t.after(()=>rm(dir,{recursive:true,force:true}));
  let time=Date.parse('2026-11-27T12:00:00Z');
  const options={file:join(dir,'db.json'),webhookSecret:'test-secret-at-least-24-characters',clock:()=>time,...overrides};
  const service=new PaymentService(options);
  const keys=await webcrypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify']);
  const publicKey=await webcrypto.subtle.exportKey('jwk',keys.publicKey);
  const challenge=await service.startLogin('Ana.Exemplo@example.test');
  const login=await service.verifyLogin(challenge.challengeId,challenge.demoCode,publicKey);
  const session=await service.session(login.token);
  time+=7000;
  const order=await service.createOrder(session,10200,'create-1');
  return {service,session,order,keys,options,advance:ms=>time+=ms};
}
function eventFor(order,id='event-1',status='confirmed',amountCents=order.amountCents){return JSON.stringify({eventId:id,txid:order.txid,amountCents,currency:'BRL',status})}

 test('webhook concorrente e repetido em reinício emite uma cota lógica e um recibo',async t=>{
  const {service,session,order,options}=await setup(t);
  assert.equal(order.shares,197);
  const raw=eventFor(order),timestamp=String(options.clock()),signature=service.signWebhook(raw,timestamp);
  const [a,b]=await Promise.all([service.receiveWebhook(raw,timestamp,signature),service.receiveWebhook(raw,timestamp,signature)]);
  assert.equal([a.duplicate,b.duplicate].filter(Boolean).length,1);
  assert.equal((await service.getOrder(session,order.id)).status,'RECEIPT_READY');
  const restarted=new PaymentService(options);
  const repeat=await restarted.receiveWebhook(raw,timestamp,signature);
  assert.equal(repeat.duplicate,true);
  const db=JSON.parse(await readFile(options.file,'utf8'));
  assert.equal(Object.keys(db.chainOps).length,1);
  assert.equal(db.orders[order.id].receipt.shares,197);
  assert.equal(db.orders[order.id].receipt.network,'SIMULATED_LOCAL');
  assert.ok(db.orders[order.id].receipt.elapsedSeconds>=7);
 });

test('webhook falso, valor divergente e cobrança vencida não geram cota',async t=>{
  const {service,session,order,options,advance}=await setup(t);
  let raw=eventFor(order);const timestamp=String(options.clock());
  await assert.rejects(service.receiveWebhook(raw,timestamp,'0'.repeat(64)),{status:401});
  raw=eventFor(order,'wrong','confirmed',order.amountCents+1);
  await assert.rejects(service.receiveWebhook(raw,timestamp,service.signWebhook(raw,timestamp)),{status:422});
  assert.equal((await service.getOrder(session,order.id)).status,'PENDING');
  advance(6*60_000);raw=eventFor(order,'late');
  const later=String(options.clock());await assert.rejects(service.receiveWebhook(raw,later,service.signWebhook(raw,later)),{status:422});
  assert.equal((await service.getOrder(session,order.id)).receipt,null);
});

test('rede indisponível retém caso; reconciliação emite uma vez',async t=>{
  const {service,session,order,options}=await setup(t);
  const raw=eventFor(order),timestamp=String(options.clock());
  await service.receiveWebhook(raw,timestamp,service.signWebhook(raw,timestamp),{networkAvailable:false});
  const pending=await service.getOrder(session,order.id);
  assert.equal(pending.status,'REQUIRES_REVIEW');assert.equal(pending.receipt,null);
  const final=await service.reconcile(session,order.id);
  assert.equal(final.status,'RECEIPT_READY');
  assert.equal((await service.reconcile(session,order.id)).receipt.id,final.receipt.id);
});

test('resgate exige assinatura do titular e não executa duas vezes',async t=>{
  const {service,session,order,keys}=await setup(t);
  await service.demoEvent(session,order.id,'confirmed');
  const intent=await service.prepareRedemption(session,order.id,20);
  await assert.rejects(service.confirmRedemption(session,intent.id,'bad-signature'),{status:401});
  const signed=await webcrypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},keys.privateKey,Buffer.from(intent.payload));
  const signature=Buffer.from(signed).toString('base64url');
  const first=await service.confirmRedemption(session,intent.id,signature);
  const repeat=await service.confirmRedemption(session,intent.id,signature);
  assert.equal(first.transactionId,repeat.transactionId);
  await assert.rejects(service.prepareRedemption(session,order.id,200),{status:422});
});

test('evento fora de ordem e duplicação por novo eventId preservam emissão',async t=>{
  const {service,session,order,options}=await setup(t);
  await service.demoEvent(session,order.id,'confirmed');
  const first=(await service.getOrder(session,order.id)).receipt;
  const pending=eventFor(order,'late-pending','pending');const timestamp=String(options.clock());
  await service.receiveWebhook(pending,timestamp,service.signWebhook(pending,timestamp));
  const another=eventFor(order,'another-confirmation');
  await service.receiveWebhook(another,timestamp,service.signWebhook(another,timestamp));
  const after=(await service.getOrder(session,order.id)).receipt;
  assert.equal(after.id,first.id);assert.equal(after.transactionId,first.transactionId);
  assert.equal((await service.listOrders(session)).length,1);
});

test('pagamento atrasado e rejeitado não recebem recibo',async t=>{
  const {service,session,order}=await setup(t);
  await assert.rejects(service.demoEvent(session,order.id,'expired'),{status:422});
  assert.equal((await service.getOrder(session,order.id)).status,'PENDING');
  await service.demoEvent(session,order.id,'rejected');
  assert.equal((await service.getOrder(session,order.id)).status,'REJECTED');
  assert.equal((await service.getOrder(session,order.id)).receipt,null);
  await assert.rejects(service.demoEvent(session,order.id,'confirmed'),{status:409});
});

test('browser issuance checks signed consent and duplicate confirmation keeps the receipt', async t => {
  const {service,session,order,keys,advance}=await setup(t);
  await assert.rejects(service.confirmDemoPayment(session,order.id,'confirmed'),{status:422});
  await assert.rejects(service.confirmDemoPayment(session,order.id,'duplicate'),{status:409});
  const data = Buffer.from(pixIssuancePayload(order));
  const signed = await webcrypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},keys.privateKey,data);
  const signature = Buffer.from(signed).toString('base64url');
  advance(52100);
  const result = await service.confirmDemoPayment(session,order.id,'confirmed',signature);
  assert.equal(result.receipt.elapsedMilliseconds, 59100);
  const duplicate = await service.confirmDemoPayment(session,order.id,'duplicate');
  assert.equal(duplicate.receipt.id, result.receipt.id);
  await assert.rejects(service.prepareRedemption(session,order.id,1,{applyLockup:true}),{remainingDays:30});
  advance(30 * 86_400_000);
  const intent = await service.prepareRedemption(session,order.id,1,{applyLockup:true});
  assert.equal(intent.shares, 1);
});

test('cash Pix posts a receipt once without minting shares', async t => {
  const {service,session,keys,options}=await setup(t);
  const order=await service.createOrder(session,500,'cash-1',{kind:'deposit'});
  assert.equal(order.kind,'deposit');
  assert.equal(order.shares,0);
  await assert.rejects(service.createOrder(session,500,'cash-1'),{status:409});
  const payload=Buffer.from(pixIssuancePayload(order));
  assert.equal(JSON.parse(payload).action,'DEMO_DEPOSIT');
  const signed=await webcrypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},keys.privateKey,payload);
  const consent=Buffer.from(signed).toString('base64url');
  const result=await service.confirmDemoPayment(session,order.id,'confirmed',consent);
  assert.equal(result.receipt.kind,'deposit');
  assert.equal(result.receipt.amountCents,50000);
  assert.equal(result.receipt.shares,0);
  assert.equal((await service.confirmDemoPayment(session,order.id,'duplicate')).receipt.id,result.receipt.id);
  const db=JSON.parse(await readFile(options.file,'utf8'));
  assert.equal(db.chainOps[order.id],undefined);
  assert.deepEqual(await service.listRedemptions(session),[]);
});

test('logout invalidates the session and account switching isolates wallet orders', async t => {
  const {service,session,order,keys}=await setup(t);
  const publicKey=await webcrypto.subtle.exportKey('jwk',keys.publicKey);
  async function login(email) {
    const challenge=await service.startLogin(email);
    return service.verifyLogin(challenge.challengeId,challenge.demoCode,publicKey);
  }
  const other=await login('outra@example.test');
  assert.notEqual(other.profile.walletId,session.walletId);
  assert.deepEqual(await service.listOrders(await service.session(other.token)),[]);
  const own=await login(session.email);
  assert.equal((await service.listOrders(await service.session(own.token)))[0].id,order.id);
  await service.logout(own.token);
  assert.equal(await service.session(own.token),null);
});

test('Sepolia settlement never credits as local after a restart or a changed contract', async t => {
  const txHash = "0x" + "1".repeat(64);
  const contractAddress = "0x" + "2".repeat(40);
  const walletAddress = "0x" + "3".repeat(40);
  let calls = 0;
  let redeemCalls = 0;
  let network = true;
  const settlement = async () => network ? { contractAddress, async settle(op) {
    if (!op.redeem && ++calls === 1 || op.redeem && ++redeemCalls === 1) throw new Error('waiting for inclusion');
    return { network: 'SEPOLIA', txHash, transactionId: txHash, walletAddress, confirmations: 2,
      explorerUrl: 'https://sepolia.etherscan.io/tx/' + txHash, confirmedAt: '2026-11-27T12:00:10Z' };
  }} : null;
  const { service, session, order, options, keys, advance } = await setup(t, { settlement });
  const first = await service.demoEvent(session, order.id, 'confirmed');
  assert.equal(first.status, 'REQUIRES_REVIEW');
  assert.equal(first.receipt, null);
  network = false;
  const restarted = new PaymentService(options);
  assert.equal((await restarted.reconcile(session, order.id)).receipt, null);
  const changed = new PaymentService({ ...options, settlement: async () => ({ contractAddress: walletAddress }) });
  assert.equal((await changed.reconcile(session, order.id)).receipt, null);
  network = true;
  const final = await restarted.reconcile(session, order.id);
  assert.equal(final.receipt.explorerUrl, 'https://sepolia.etherscan.io/tx/' + txHash);
  assert.equal(final.receipt.walletAddress, walletAddress);

  const intent = await restarted.prepareRedemption(session, order.id, 20);
  const sign = async item => Buffer.from(await webcrypto.subtle.sign({ name:'ECDSA', hash:'SHA-256' },
    keys.privateKey, Buffer.from(item.payload))).toString('base64url');
  const signature = await sign(intent);
  await assert.rejects(restarted.confirmRedemption(session, intent.id, signature), { status: 502 });
  assert.equal((await restarted.listRedemptions(session))[0].status, 'REDEMPTION_PENDING');
  const competing = await restarted.prepareRedemption(session, order.id, order.shares);
  await assert.rejects(restarted.confirmRedemption(session, competing.id, await sign(competing)), { status: 422 });
  advance(6 * 60_000);
  const redemption = await restarted.confirmRedemption(session, intent.id, signature);
  assert.equal(redemption.network, 'SEPOLIA');
  assert.equal((await restarted.confirmRedemption(session, intent.id, signature)).transactionId, txHash);
  assert.equal(redeemCalls, 2);
});
