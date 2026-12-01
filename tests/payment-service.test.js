import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {createServer} from 'node:net';
import {spawn} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {webcrypto} from 'node:crypto';
import {Interface, Wallet, id} from 'ethers';
import {PaymentService} from '../server/payment-service.mjs';
import {reconcileSepoliaEvidence, sepoliaAdapterStatus} from '../server/sepolia-payment.mjs';
import {orderedJournalEntries, transactionJournal} from '../scripts/sepolia-journal.mjs';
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

async function loginAs(service, email) {
  const keys = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
  const publicKey = await webcrypto.subtle.exportKey('jwk', keys.publicKey);
  const challenge = await service.startLogin(email);
  const login = await service.verifyLogin(challenge.challengeId, challenge.demoCode, publicKey);
  const session = await service.session(login.token);
  return { keys, login, session };
}

test('assessor deriva papel da sessão, filtra carteira antes de serializar e recusa fora da carteira', async t => {
  const { service, session: investorSession } = await setup(t);
  const advisorA = await loginAs(service, 'assessor-a@damlu.example');
  assert.equal(advisorA.session.role, 'advisor');

  const portfolio = await service.getAdvisorPortfolio(advisorA.session, { question: 'Quanto a carteira pagou de taxas?' });
  assert.equal(portfolio.role, 'advisor');
  assert.deepEqual(portfolio.scope, ['ana', 'bruno']);
  assert.deepEqual(portfolio.investors.map(i => i.investorId), ['ana', 'bruno']);
  assert.doesNotMatch(JSON.stringify(portfolio), /clara/i);

  await assert.rejects(
    service.getAdvisorPortfolio(advisorA.session, { investorId: 'clara' }),
    err => err.status === 403 && err.code === 'AUTHORIZATION_DENIED' && Boolean(err.reason) && Boolean(err.nextAction)
  );
  await assert.rejects(
    service.getAdvisorPortfolio(advisorA.session, { question: 'Qual o saldo de clara?' }),
    err => err.status === 403 && err.code === 'AUTHORIZATION_DENIED'
  );
  await assert.rejects(
    service.getAdvisorPortfolio(investorSession),
    err => err.status === 403 && err.code === 'AUTHORIZATION_DENIED' && Boolean(err.reason) && Boolean(err.nextAction)
  );
});

test('revisão persistente para cadastro, sucessão e compliance: retoma após reinício e garante efeito único em concorrência', async t => {
  const { service, options, advance } = await setup(t);
  const ana = await loginAs(service, 'ana.ficticia@example.test');
  const bruno = await loginAs(service, 'bruno.ficticio@example.test');
  const analyst = await loginAs(service, 'analista@damlu.example');
  const compliance = await loginAs(service, 'compliance@damlu.example');
  const advisorA = await loginAs(service, 'assessor-a@damlu.example');

  const kycCase = await service.createReviewCase(ana.session, {
    domain: 'onboarding',
    subjectId: 'kyc-ana-01',
    summary: { checklist: ['form', 'address', 'funds'], cpf: 'nao-deve-persistir' }
  });
  assert.equal(kycCase.summary.cpf, undefined);
  assert.equal(kycCase.status, 'PENDING_REVIEW');
  assert.equal(kycCase.ruleVersion, 'politica-kyc@1.0');

  const successionCase = await service.createReviewCase(bruno.session, {
    domain: 'succession',
    subjectId: 'suc-bruno-01',
    summary: { quorum: '2-de-3', jurisdiction: 'BR' }
  });
  const complianceCase = await service.createReviewCase(ana.session, {
    domain: 'compliance',
    subjectId: 'comp-ana-01',
    summary: { topic: 'carencia-resgate' }
  });

  // Assessor e próprio titular não podem decidir revisão.
  await assert.rejects(
    service.decideReviewCase(advisorA.session, kycCase.id, { decision: 'APPROVED' }),
    err => err.status === 403 && err.code === 'AUTHORIZATION_DENIED' && Boolean(err.reason) && Boolean(err.nextAction)
  );
  await assert.rejects(
    service.decideReviewCase(analyst.session, complianceCase.id, { decision: 'APPROVED' }),
    err => err.status === 403 && err.code === 'AUTHORIZATION_DENIED'
  );

  // Reinício do serviço com retomada pelas duas identidades sintéticas e revisores autorizados.
  advance(5000);
  const restarted = new PaymentService(options);
  const analystAfterRestart = await restarted.session(analyst.login.token);
  const complianceAfterRestart = await restarted.session(compliance.login.token);
  const anaAfterRestart = await restarted.session(ana.login.token);

  // Titular não vê casos do outro titular; filtro antes da serialização.
  const anaVisible = await restarted.listReviewCases(anaAfterRestart);
  assert.deepEqual(anaVisible.map(c => c.id).sort(), [kycCase.id, complianceCase.id].sort());

  // Decisão concorrente tem efeito único (1 sucesso, 1 conflito 409).
  const outcomes = await Promise.allSettled([
    restarted.decideReviewCase(analystAfterRestart, kycCase.id, { decision: 'APPROVED', expectedVersion: 1, reason: 'Documentação conferida.' }),
    restarted.decideReviewCase(complianceAfterRestart, kycCase.id, { decision: 'REJECTED', expectedVersion: 1, reason: 'Concorrente.' })
  ]);
  const fulfilled = outcomes.filter(item => item.status === 'fulfilled');
  const rejected = outcomes.filter(item => item.status === 'rejected');
  assert.equal(fulfilled.length, 1);
  assert.equal(rejected.length, 1);
  assert.equal(rejected[0].reason.status, 409);
  assert.equal(rejected[0].reason.code, 'REVIEW_CONFLICT');
  assert.ok(rejected[0].reason.reason && rejected[0].reason.nextAction);

  const decidedKyc = await restarted.getReviewCase(anaAfterRestart, kycCase.id);
  assert.equal(decidedKyc.history.length, 2);
  const lastEntry = decidedKyc.history.at(-1);
  assert.equal(lastEntry.caseId, kycCase.id);
  assert.ok(lastEntry.actor);
  assert.ok(lastEntry.at);
  assert.equal(lastEntry.ruleVersion, 'politica-kyc@1.0');
  assert.equal(lastEntry.previousState, 'PENDING_REVIEW');
  assert.equal(lastEntry.decision, decidedKyc.decision);

  const decidedSuccession = await restarted.decideReviewCase(analystAfterRestart, successionCase.id, { decision: 'APPROVED', expectedVersion: 1 });
  assert.equal(decidedSuccession.review.status, 'APPROVED');
  const decidedCompliance = await restarted.decideReviewCase(complianceAfterRestart, complianceCase.id, { decision: 'REJECTED', expectedVersion: 1 });
  assert.equal(decidedCompliance.review.status, 'REJECTED');
  assert.equal(decidedCompliance.review.history.at(-1).ruleVersion, 'regulamento-v2@2.0');
});

test('reconciliação Sepolia valida recibo, contrato, rede, evento e confirmações; fallback retorna Demonstração local e retry mantém ordem', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'damlu-journal-'));
  t.after(() => rm(dir, { recursive: true, force: true }));

  // 1. Ausência de RPC/contrato retorna Demonstração local com origem identificável
  const localStatus = await sepoliaAdapterStatus({
    env: name => ({ TESTNET_CHAIN_ID: '11155111' }[name])
  });
  assert.equal(localStatus.state, 'Demonstração local');
  assert.equal(localStatus.configured, false);
  assert.match(localStatus.origin, /^local-demo:/);

  // 2. Reconciliação estrita de recibo, contrato, rede, evento e confirmações
  const contractAddress = '0x' + 'a'.repeat(40);
  const wallet = '0x' + 'b'.repeat(40);
  const operationId = id('pix:op-1');
  const iface = new Interface(['event SharesIssued(bytes32 indexed operationId, address indexed wallet, uint256 quantity)']);
  const encoded = iface.encodeEventLog(iface.getEvent('SharesIssued'), [operationId, wallet, 5n]);
  const validReceipt = {
    hash: '0x' + 'c'.repeat(64),
    to: contractAddress,
    status: 1,
    logs: [{ address: contractAddress, topics: encoded.topics, data: encoded.data }]
  };
  const okEvidence = await reconcileSepoliaEvidence({
    receipt: validReceipt,
    networkChainId: 11155111n,
    expectedContract: contractAddress,
    iface,
    eventName: 'SharesIssued',
    operationId,
    wallet,
    quantity: 5n,
    confirmations: 2
  });
  assert.equal(okEvidence.reconciled, true);
  await assert.rejects(reconcileSepoliaEvidence({
    receipt: validReceipt, networkChainId: 1n, expectedContract: contractAddress, iface,
    eventName: 'SharesIssued', operationId, wallet, quantity: 5n, confirmations: 2
  }), /Sepolia/);
  await assert.rejects(reconcileSepoliaEvidence({
    receipt: validReceipt, networkChainId: 11155111n, expectedContract: contractAddress, iface,
    eventName: 'SharesIssued', operationId, wallet, quantity: 5n, confirmations: 1
  }), /confirmações/);
  await assert.rejects(reconcileSepoliaEvidence({
    receipt: { ...validReceipt, to: wallet }, networkChainId: 11155111n, expectedContract: contractAddress, iface,
    eventName: 'SharesIssued', operationId, wallet, quantity: 5n, confirmations: 2
  }), /Contrato/);

  // 3. Diário Sepolia preserva ordem e mesma transação assinada no retry após timeout
  const walletSigner = Wallet.createRandom();
  const signer = {
    populateTransaction: async tx => tx,
    signTransaction: tx => walletSigner.signTransaction(tx)
  };
  const journalPath = join(dir, 'journal.json');
  const seen = new Map();
  let failStep = true;
  const mockProvider = {
    getNetwork: async () => ({ chainId: 11155111n }),
    getTransactionReceipt: async hash => seen.get(hash)?.receipt ?? null,
    getTransaction: async hash => seen.get(hash)?.tx ?? null,
    broadcastTransaction: async raw => {
      const { Transaction } = await import('ethers');
      const parsed = Transaction.from(raw);
      seen.set(parsed.hash, { tx: parsed, receipt: null });
      return { hash: parsed.hash };
    },
    waitForTransaction: async (hash, confirmations) => {
      if (failStep) throw new Error('timeout');
      return { hash, status: 1, blockNumber: 42, confirmations: async () => confirmations };
    }
  };
  const j1 = await transactionJournal(journalPath, mockProvider);
  await assert.rejects(
    j1('step-1', signer, async () => ({ to: contractAddress, nonce: 0, gasLimit: 21000n, maxFeePerGas: 10n, maxPriorityFeePerGas: 1n, chainId: 11155111n }), { confirmations: 2, timeoutMs: 100 }),
    err => err.code === 'CONFIRMATION_PENDING'
  );
  failStep = false;
  const j2 = await transactionJournal(journalPath, mockProvider);
  const receipt1 = await j2('step-1', signer, async () => { throw new Error('não deve assinar de novo'); }, { confirmations: 2, timeoutMs: 100 });
  assert.equal(receipt1.status, 1);
  const receipt2 = await j2('step-2', signer, async () => ({ to: contractAddress, nonce: 1, gasLimit: 21000n, maxFeePerGas: 10n, maxPriorityFeePerGas: 1n, chainId: 11155111n }), { confirmations: 2, timeoutMs: 100 });
  assert.equal(receipt2.status, 1);
  const entries = await orderedJournalEntries(journalPath);
  assert.deepEqual(entries.map(e => e.name), ['step-1', 'step-2']);

  // 4. PaymentService: timeout deixa estado consultável com mensagem da interface e retry mantém a mesma ordem
  let blockMint = true;
  const settlement = async () => ({
    contractAddress,
    async settle({ operation }) {
      if (blockMint) throw new Error('timeout RPC');
      const txHash = '0x' + 'd'.repeat(64);
      return {
        network: 'SEPOLIA',
        chainId: 11155111,
        contractAddress,
        receiptStatus: 1,
        eventName: 'SharesIssued',
        eventVerified: true,
        txHash,
        transactionId: txHash,
        walletAddress: wallet,
        confirmations: 2,
        explorerUrl: 'https://sepolia.etherscan.io/tx/' + txHash,
        confirmedAt: '2026-12-01T12:00:00Z',
        operation
      };
    }
  });
  const { service, session, order: o1, options, advance } = await setup(t, { settlement });
  advance(1000);
  const o2 = await service.createOrder(session, 10200, 'create-2');
  await service.demoEvent(session, o1.id, 'confirmed');
  await service.demoEvent(session, o2.id, 'confirmed');

  const queryTimeout = await service.getOrder(session, o1.id);
  assert.equal(queryTimeout.status, 'REQUIRES_REVIEW');
  assert.equal(queryTimeout.protocol.uiMessage, 'Recebemos o Pix; conferindo a emissão');
  assert.ok(queryTimeout.protocol.reason && queryTimeout.protocol.nextAction);

  // Retry falho mantém a mesma ordem e reinício preserva retrySequence
  const restarted = new PaymentService({ ...options, settlement });
  const stillPending = await restarted.reconcilePending(session);
  assert.deepEqual(stillPending.retryOrder, [o1.id, o2.id]);
  assert.equal(stillPending.orders[0].status, 'REQUIRES_REVIEW');

  blockMint = false;
  const completed = await restarted.reconcilePending(session);
  assert.deepEqual(completed.retryOrder, [o1.id, o2.id]);
  assert.equal(completed.orders[0].status, 'RECEIPT_READY');
  assert.equal(completed.orders[1].status, 'RECEIPT_READY');
});

test('HTTP end-to-end: assessor recusado, revisor retoma caso, duplicação e timeout consultável', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'damlu-http-'));
  const port = await new Promise((resolve, reject) => {
    const socket = createServer();
    socket.once('error', reject);
    socket.listen(0, '127.0.0.1', () => {
      const { port } = socket.address();
      socket.close(err => err ? reject(err) : resolve(port));
    });
  });
  const secret = 'http-e2e-webhook-secret-at-least-24';
  const dbFile = join(dir, 'payments.json');
  const child = spawn(process.execPath, ['server/server.mjs'], {
    env: { ...process.env, PORT: String(port), DAMLU_DATA_FILE: dbFile, PIX_WEBHOOK_SECRET: secret, TESTNET_PIX_ENABLED: 'false' },
    stdio: ['ignore', 'pipe', 'inherit']
  });
  t.after(async () => {
    child.kill();
    await rm(dir, { recursive: true, force: true });
  });
  const base = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('server failed to start')), 5000);
    child.once('exit', code => { clearTimeout(timer); reject(new Error('server exit ' + code)); });
    child.stdout.on('data', chunk => {
      const url = String(chunk).match(/http:\/\/127\.0\.0\.1:[1-9]\d*/)?.[0];
      if (url) { clearTimeout(timer); resolve(url); }
    });
  });

  const keys = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
  const publicKey = await webcrypto.subtle.exportKey('jwk', keys.publicKey);
  async function login(email) {
    const s = await (await fetch(base + '/api/auth/start', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) })).json();
    const res = await fetch(base + '/api/auth/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ challengeId: s.challengeId, code: s.demoCode, publicKey }) });
    return res.headers.get('set-cookie').split(';')[0];
  }

  const chain = await (await fetch(base + '/api/chain/status')).json();
  assert.equal(chain.state, 'Demonstração local');
  assert.match(chain.origin, /^local-demo:/);

  const advisorCookie = await login('assessor-a@damlu.example');
  const denied = await fetch(base + '/api/advisor/portfolio?investorId=clara', { headers: { Cookie: advisorCookie } });
  assert.equal(denied.status, 403);
  const deniedBody = await denied.json();
  assert.equal(deniedBody.code, 'AUTHORIZATION_DENIED');
  assert.ok(deniedBody.reason && deniedBody.nextAction);

  const anaCookie = await login('ana.http@example.test');
  const analystCookie = await login('analista@damlu.example');
  const createdReview = await fetch(base + '/api/reviews', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: anaCookie },
    body: JSON.stringify({ domain: 'onboarding', subjectId: 'kyc-http-1', summary: { step: 3 } })
  });
  assert.equal(createdReview.status, 201);
  const { review } = await createdReview.json();

  const resumed = await fetch(base + `/api/reviews/${review.id}/decide`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: analystCookie },
    body: JSON.stringify({ decision: 'APPROVED', expectedVersion: 1 })
  });
  assert.equal(resumed.status, 200);
  assert.equal((await resumed.json()).review.status, 'APPROVED');

  const conflict = await fetch(base + `/api/reviews/${review.id}/decide`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: analystCookie },
    body: JSON.stringify({ decision: 'REJECTED', expectedVersion: 1 })
  });
  assert.equal(conflict.status, 409);

  // Ordem Pix com duplicação e estado local identificável
  const orderRes = await fetch(base + '/api/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: anaCookie, 'Idempotency-Key': 'http-ord-1' },
    body: JSON.stringify({ amountBRL: 10200 })
  });
  const { order } = await orderRes.json();
  const payload = Buffer.from(pixIssuancePayload(order));
  const consent = Buffer.from(await webcrypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, keys.privateKey, payload)).toString('base64url');
  const confirmed = await (await fetch(base + `/api/orders/${order.id}/demo-confirm`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: anaCookie },
    body: JSON.stringify({ scenario: 'confirmed', consent })
  })).json();
  assert.equal(confirmed.order.receipt.modeLabel, 'Demonstração local');
  const dup = await (await fetch(base + `/api/orders/${order.id}/demo-confirm`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: anaCookie },
    body: JSON.stringify({ scenario: 'duplicate' })
  })).json();
  assert.equal(dup.order.receipt.id, confirmed.order.receipt.id);
});
