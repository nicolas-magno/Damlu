import {createHash,createHmac,randomBytes,randomUUID,randomInt,timingSafeEqual,webcrypto} from 'node:crypto';
import {mkdir,readFile,rename,writeFile} from 'node:fs/promises';
import {dirname} from 'node:path';
import {configuredSepoliaSettlement} from './sepolia-payment.mjs';
import {simulate} from '../dist/domain.js';
import {pixIssuancePayload, pixRedemptionDays} from '../dist/pix-journey.js';

const sha=value=>createHash('sha256').update(value).digest('hex');
const fresh=()=>({challenges:{},sessions:{},accounts:{},orders:{},orderKeys:{},events:{},chainOps:{},redemptionIntents:{},redemptions:{},audit:[]});
const httpError=(status,message)=>Object.assign(new Error(message),{status});
const nowIso=()=>new Date().toISOString();
const isSafeEventId=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(value)&&!['__proto__','constructor','prototype'].includes(value);
const log=(db,type,ref,detail={})=>db.audit.push({at:nowIso(),type,ref,...detail});

export class JsonStore {
  constructor(path){this.path=path;this.queue=Promise.resolve()}
  async read(){try{return {...fresh(),...JSON.parse(await readFile(this.path,'utf8'))}}catch(error){if(error.code==='ENOENT')return fresh();throw error}}
  async transact(fn){
    const run=async()=>{
      const db=await this.read();const result=await fn(db);
      await mkdir(dirname(this.path),{recursive:true});
      const temp=`${this.path}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`;
      await writeFile(temp,JSON.stringify(db,null,2),{mode:0o600});await rename(temp,this.path);
      return result;
    };
    const pending=this.queue.then(run,run);this.queue=pending.catch(()=>{});return pending;
  }
}

export const SESSION_MAX_AGE_SECONDS = 24 * 60 * 60;

export class PaymentService {
  constructor({file,webhookSecret,clock=()=>Date.now(), settlement=configuredSepoliaSettlement}){
    if(!webhookSecret||webhookSecret.length<24)throw new Error('PIX_WEBHOOK_SECRET must have at least 24 characters');
    this.store=new JsonStore(file);this.secret=webhookSecret;this.clock=clock;this.settlement=settlement;
  }
  async startLogin(email){
    const value=String(email||'').trim().toLowerCase();
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)||value.length>180)throw httpError(422,'Informe um e-mail fictício válido.');
    const challengeId=randomUUID(),code=String(randomInt(100000,1000000));
    await this.store.transact(db=>{db.challenges[challengeId]={email:value,codeHash:sha(code),expiresAt:this.clock()+5*60_000,startedAt:this.clock(),used:false};return null});
    return {challengeId,demoCode:code,expiresInSeconds:300};
  }
  async verifyLogin(challengeId,code,publicKey){
    if(publicKey?.kty!=='EC'||publicKey?.crv!=='P-256'||!publicKey.x||!publicKey.y)throw httpError(422,'Credencial local inválida.');
    try{await webcrypto.subtle.importKey('jwk',publicKey,{name:'ECDSA',namedCurve:'P-256'},false,['verify'])}catch{throw httpError(422,'Credencial local inválida.')} 
    return this.store.transact(db=>{
      const challenge=db.challenges[challengeId];
      if(!challenge||challenge.used||challenge.expiresAt<this.clock()||sha(String(code||''))!==challenge.codeHash)throw httpError(401,'Código fictício inválido ou vencido.');
      challenge.used=true;
      const token=randomBytes(32).toString('base64url');
      const credential = sha(JSON.stringify({x:publicKey.x,y:publicKey.y}));
      const accountKey = sha(JSON.stringify([credential, challenge.email]));
      const oldWalletId = 'demo:' + credential.slice(0,24);
      const oldEmails = new Set(Object.values(db.sessions)
        .filter(session => session.walletId === oldWalletId).map(session => session.email));
      const legacyWallet = oldEmails.size === 1 && oldEmails.has(challenge.email) ? oldWalletId : null;
      const walletId = db.accounts[accountKey] ?? legacyWallet ?? 'demo:' + accountKey.slice(0,24);
      db.accounts[accountKey] = walletId;
      db.sessions[sha(token)]={email:challenge.email,walletId,publicKey,journeyStartedAt:new Date(challenge.startedAt).toISOString(),createdAt:new Date(this.clock()).toISOString()};
      log(db,'demo_login',walletId);
      return {token,profile:{email:challenge.email,walletId}};
    });
  }
  async session(token){
    if(typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
    const db=await this.store.read();
    const session=db.sessions[sha(token)];
    const expiresAt=Date.parse(session?.createdAt)+SESSION_MAX_AGE_SECONDS*1000;
    return this.clock()<expiresAt ? session : null;
  }
  async logout(token) {
    if (!token) return;
    await this.store.transact(db => {
      const key = sha(token);
      const session = db.sessions[key];
      if (!session) return;
      const {x,y} = session.publicKey;
      const credential = sha(JSON.stringify({x,y}));
      if (session.walletId === 'demo:' + credential.slice(0,24) &&
          !Object.values(db.sessions).some(other => other.walletId === session.walletId && other.email !== session.email)) {
        const accountKey = sha(JSON.stringify([credential, session.email]));
        db.accounts[accountKey] ??= session.walletId;
      }
      delete db.sessions[key];
    });
  }
  async createOrder(session,amountBRL,idempotencyKey,{kind = 'issuance'} = {}){

    if(!session)throw httpError(401,'Entre na demonstração.');
    if(!idempotencyKey||String(idempotencyKey).length>120)throw httpError(400,'Idempotency-Key obrigatório.');
    const amount=Number(amountBRL);
    if(!Number.isFinite(amount)||amount<100||amount>100000)throw httpError(422,'Aporte fictício deve ficar entre R$ 100 e R$ 100.000.');
    if (!['issuance', 'deposit'].includes(kind)) throw httpError(422, 'Tipo de Pix inválido.');
    let calculation = null;
    if (kind === 'issuance') {
      try { calculation = simulate(amount,500); } catch { throw httpError(422, 'Valor insuficiente para a simulação.'); }
      if (calculation.shares < 1) throw httpError(422, 'O valor não compra uma cota inteira.');
    }
    const amountCents = Math.round(amount * 100);
    const key = session.walletId + ':' + idempotencyKey;
    const bodyHash = sha(kind === 'deposit' ? 'deposit:' + amountCents : String(amountCents));
    return this.store.transact(db=>{
      const prior=db.orderKeys[key];
      if(prior){if(prior.bodyHash!==bodyHash)throw httpError(409,'Chave de idempotência usada para outro valor.');return db.orders[prior.orderId]}
      const id=randomUUID();const createdAt=new Date(this.clock()).toISOString();
      const sameJourney = Object.values(db.orders).some(item =>
        item.walletId === session.walletId && item.journeyStartedAt === session.journeyStartedAt);
      const order={id,journeyStartedAt:!sameJourney && session.journeyStartedAt || createdAt,txid:'DEMO-'+id.slice(0,8).toUpperCase(),walletId:session.walletId,kind,amountCents,currency:'BRL',simulation:calculation,shares:calculation?.shares ?? 0,status:'PENDING',createdAt,expiresAt:new Date(this.clock()+5*60_000).toISOString(),paymentId:null,transactionId:null,receipt:null,timeline:[{at:createdAt,state:'PENDING'}]};
      db.orders[id]=order;db.orderKeys[key]={bodyHash,orderId:id};log(db,'order_created',id,{walletId:session.walletId});return order;
    });
  }
  async listOrders(session){if(!session)throw httpError(401,'Entre na demonstração.');const db=await this.store.read();return Object.values(db.orders).filter(order=>order.walletId===session.walletId).sort((a,b)=>b.createdAt.localeCompare(a.createdAt))}
  async listRedemptions(session) {
    if (!session) throw httpError(401, 'Entre na demonstração.');
    const db = await this.store.read();
    const settled = Object.values(db.redemptions).filter(item => db.orders[item.orderId]?.walletId === session.walletId)
      .sort((a,b) => a.settledAt.localeCompare(b.settledAt));
    const pending = Object.values(db.redemptionIntents).filter(item => item.walletId === session.walletId && item.status === 'REDEMPTION_PENDING');
    return [...settled, ...pending];
  }
  async getOrder(session,id){const db=await this.store.read();const order=db.orders[id];if(!session||!order||order.walletId!==session.walletId)throw httpError(404,'Ordem não encontrada.');return order}
  signWebhook(raw,timestamp){return createHmac('sha256',this.secret).update(`${timestamp}.`).update(raw).digest('hex')}
  async receiveWebhook(raw,timestamp,signature,{networkAvailable=true}={}){
    if(!/^\d{13}$/.test(String(timestamp))||Math.abs(this.clock()-Number(timestamp))>300_000)throw httpError(401,'Webhook com horário inválido.');
    const expected=this.signWebhook(raw,timestamp);const supplied=String(signature||'');
    if(!/^[a-f0-9]{64}$/i.test(supplied)||!timingSafeEqual(Buffer.from(expected,'hex'),Buffer.from(supplied,'hex')))throw httpError(401,'Assinatura do webhook inválida.');
    let event;try{event=JSON.parse(raw)}catch{throw httpError(400,'JSON inválido.')} 
    if(!event||!isSafeEventId(event.eventId)||!/^DEMO-[A-F0-9]{8}$/.test(event.txid)||!['confirmed','rejected','pending'].includes(event.status)||!Number.isInteger(event.amountCents)||event.currency!=='BRL')throw httpError(422,'Evento Pix fictício inválido.');
    const recorded = await this.store.transact(async db=>{
      const order=Object.values(db.orders).find(item=>item.txid===event.txid);
      if(!order)throw httpError(404,'Cobrança não encontrada.');
      if(db.events[event.eventId])return {order,duplicate:true};
      if(order.amountCents!==event.amountCents)throw httpError(422,'Valor do webhook diverge da cobrança.');
      if(order.status==='PENDING'&&(this.clock()>Date.parse(order.expiresAt)||event.occurredAt&&Date.parse(event.occurredAt)>Date.parse(order.expiresAt)))throw httpError(422,'Cobrança vencida.');
      db.events[event.eventId]={orderId:order.id,receivedAt:nowIso()};
      if(event.status==='pending')return {order,duplicate:false};
      if(event.status==='rejected'){
        if(order.status==='PENDING')this.transition(db,order,'REJECTED');
        return {order,duplicate:false};
      }
      if(order.status==='REJECTED')throw httpError(409,'Cobrança rejeitada não pode ser confirmada.');
      if(order.status==='PENDING'){
        order.paymentId=event.eventId;
        this.transition(db,order,'PAYMENT_CONFIRMED');
      }
      if (order.kind !== 'deposit' && networkAvailable && !order.settlementNetwork) await this.selectSettlement(order);
      return {order,duplicate:false};
    });
    if (event.status !== 'confirmed' || recorded.order.status === 'RECEIPT_READY') return recorded;
    const order = await this.store.transact(async db => {
      const current = db.orders[recorded.order.id];
      await this.mint(db, current, networkAvailable);
      return current;
    });
    return { order, duplicate:recorded.duplicate };
  }
  async selectSettlement(order) {
    try {
      const settlement = await this.settlement();
      order.settlementNetwork = settlement ? 'SEPOLIA' : 'SIMULATED_LOCAL';
      order.settlementContract = settlement?.contractAddress ?? null;
    } catch {
      order.settlementNetwork = 'SEPOLIA';
    }
  }
  async requireSepolia(order) {
    const settlement = await this.settlement();
    if (!settlement || order.settlementContract && order.settlementContract !== settlement.contractAddress) {
      throw new Error('Contrato Pix Sepolia indisponível ou alterado.');
    }
    return settlement;
  }
  transition(db,order,status){order.status=status;order.timeline.push({at:nowIso(),state:status});log(db,'order_state',order.id,{state:status})}
  async mint(db,order,networkAvailable=true){
    if(order.status==='RECEIPT_READY')return;
    if(!['PAYMENT_CONFIRMED','REQUIRES_REVIEW','MINT_PENDING','SUBMITTED','CONFIRMED'].includes(order.status))return;
    if(!db.chainOps[order.id]&&!networkAvailable){this.transition(db,order,'REQUIRES_REVIEW');return}
    if (order.kind === 'deposit') {
      this.transition(db,order,'FUNDS_POSTING');
      this.transition(db,order,'FUNDS_CREDITED');
      this.makeReceipt(db, order, {
        transactionId: 'CASH-' + sha(order.id).slice(0,24), confirmedAt: new Date(this.clock()).toISOString()
      });
      return;
    }
    if(order.status==='PAYMENT_CONFIRMED'||order.status==='REQUIRES_REVIEW')this.transition(db,order,'MINT_PENDING');
    if(!db.chainOps[order.id]){
      try {
        const settlement = order.settlementNetwork === 'SEPOLIA' ? await this.requireSepolia(order) : null;
        const transactionId = 'SIM-' + sha(`${order.id}:${order.walletId}:${order.shares}`).slice(0,32);
        db.chainOps[order.id] = settlement
          ? await settlement.settle({ walletId:order.walletId, operation:order.id, quantity:order.shares })
          : { transactionId, walletId:order.walletId, shares:order.shares, confirmedAt:new Date(this.clock()).toISOString() };
      } catch {
        order.settlementNetwork ??= 'SEPOLIA';
        this.transition(db,order,'REQUIRES_REVIEW');
        return;
      }
      this.transition(db,order,'SUBMITTED');
    }
    if(order.status!=='CONFIRMED')this.transition(db,order,'CONFIRMED');
    this.makeReceipt(db, order, db.chainOps[order.id]);
  }
  makeReceipt(db, order, op) {
    order.transactionId = op.transactionId;
    const elapsedMilliseconds = Math.max(0, this.clock() - Date.parse(order.journeyStartedAt || order.createdAt));
    order.receipt={id:'REC-'+order.id.slice(0,8).toUpperCase(),paymentId:order.paymentId,kind:order.kind ?? 'issuance',amountCents:order.amountCents,currency:'BRL',shares:order.shares,network:op.network ?? 'SIMULATED_LOCAL',transactionId:op.transactionId,...(op.txHash ? {txHash:op.txHash,explorerUrl:op.explorerUrl,walletAddress:op.walletAddress,confirmations:op.confirmations} : {}),walletId:order.walletId,confirmedAt:op.confirmedAt,elapsedMilliseconds,elapsedSeconds:Math.round(elapsedMilliseconds / 1000)};
    this.transition(db,order,'RECEIPT_READY');
  }
  async reconcile(session,id){
    if(!session)throw httpError(401,'Entre na demonstração.');
    const order = await this.store.transact(async db => {
      const order = db.orders[id];
      if (!order || order.walletId !== session.walletId) throw httpError(404,'Ordem não encontrada.');
      if (!order.settlementNetwork && order.kind !== 'deposit' && ['PAYMENT_CONFIRMED','REQUIRES_REVIEW','MINT_PENDING','SUBMITTED','CONFIRMED'].includes(order.status)) {
        await this.selectSettlement(order);
      }
      return order;
    });
    return this.store.transact(async db => {
      const current = db.orders[order.id];
      await this.mint(db,current,true);
      return current;
    });
  }
  async confirmDemoPayment(session, id, scenario, consent) {
    const order = await this.getOrder(session, id);
    const scenarios = ['confirmed', 'network_unavailable', 'wrong_amount', 'invalid_signature', 'expired', 'rejected', 'duplicate'];
    if (!scenarios.includes(scenario)) throw httpError(422, 'Cenário Pix fictício inválido.');
    if (scenario === 'duplicate' && !order.receipt) throw httpError(409, 'Confirme a cobrança antes de repetir o webhook.');
    if (order.status === 'PENDING' && ['confirmed', 'network_unavailable'].includes(scenario)) {
      const key = await webcrypto.subtle.importKey('jwk', session.publicKey, {name:'ECDSA', namedCurve:'P-256'}, false, ['verify']);
      const signature = typeof consent === 'string' ? Buffer.from(consent, 'base64url') : Buffer.alloc(0);
      const valid = signature.length === 64 && await webcrypto.subtle.verify(
        {name:'ECDSA', hash:'SHA-256'}, key, signature, Buffer.from(pixIssuancePayload(order)));
      if (!valid) throw httpError(422, 'Confirme a autorização da emissão fictícia.');
    }
    const effectiveScenario = order.receipt && scenario === 'confirmed' ? 'duplicate' : scenario;
    return this.demoEvent(session, id, effectiveScenario);
  }
  async demoEvent(session,id,scenario='confirmed'){
    const order=await this.getOrder(session,id);
    const timestamp=String(this.clock());
    const event={eventId:scenario==='duplicate'&&order.paymentId?order.paymentId:'EVT-'+randomUUID(),txid:order.txid,amountCents:scenario==='wrong_amount'?order.amountCents+1:order.amountCents,currency:'BRL',status:scenario==='rejected'?'rejected':'confirmed',...(scenario==='expired'?{occurredAt:new Date(Date.parse(order.expiresAt)+1000).toISOString()}:{})};
    const raw=JSON.stringify(event);const signature=scenario==='invalid_signature'?'0'.repeat(64):this.signWebhook(raw,timestamp);
    const result=await this.receiveWebhook(raw,timestamp,signature,{networkAvailable:scenario!=='network_unavailable'});
    if(scenario==='duplicate')await this.receiveWebhook(raw,timestamp,signature);
    return result.order;
  }
  async prepareRedemption(session,orderId,shares,{ applyLockup = false } = {}){
    if(!session)throw httpError(401,'Entre na demonstração.');
    const quantity=Number(shares);if(!Number.isInteger(quantity)||quantity<1)throw httpError(422,'Quantidade inválida.');
    return this.store.transact(db=>{
      const order=db.orders[orderId];if(!order||order.walletId!==session.walletId||(order.status!=='RECEIPT_READY'||order.kind==='deposit'))throw httpError(422,'Cotas confirmadas não encontradas.');
      const remainingDays = pixRedemptionDays(order.receipt.confirmedAt, this.clock());
      if (applyLockup && remainingDays > 0) {
        throw Object.assign(httpError(422, 'Carência fictícia de 30 dias.'), {remainingDays});
      }
      const redeemed=Object.values(db.redemptions).filter(r=>r.orderId===orderId&&r.status==='SETTLED').reduce((sum,r)=>sum+r.shares,0);
      if(quantity>order.shares-redeemed)throw httpError(422,'Saldo de cotas insuficiente.');
      const id=randomUUID(),nonce=randomUUID(),expiresAt=new Date(this.clock()+5*60_000).toISOString();
      const payload=JSON.stringify({action:'DEMO_REDEEM',orderId,shares:quantity,walletId:session.walletId,nonce,expiresAt});
      const intent={id,orderId,shares:quantity,walletId:session.walletId,payload,expiresAt,status:'SIGNATURE_REQUIRED'};
      db.redemptionIntents[id]=intent;log(db,'redemption_prepared',id,{orderId});return intent;
    });
  }
  async confirmRedemption(session,intentId,signatureBase64){
    if(!session)throw httpError(401,'Entre na demonstração.');
    const db=await this.store.read();const intent=db.redemptionIntents[intentId];
    if(!intent||intent.walletId!==session.walletId)throw httpError(404,'Intenção não encontrada.');
    let signature;try{signature=Buffer.from(signatureBase64,'base64url')}catch{throw httpError(422,'Assinatura inválida.')} 
    const key=await webcrypto.subtle.importKey('jwk',session.publicKey,{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
    const valid=await webcrypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,signature,Buffer.from(intent.payload));
    if(!valid)throw httpError(401,'Assinatura do titular inválida.');
    const prepared = await this.store.transact(current=>{
      const item=current.redemptionIntents[intentId];
      if(item.status==='SETTLED')return current.redemptions[intentId];
      if(item.status!=='REDEMPTION_PENDING' && Date.parse(item.expiresAt)<this.clock())throw httpError(422,'Autorização vencida.');
      const order=current.orders[item.orderId];
      const redeemed=Object.values(current.redemptions).filter(r=>r.orderId===item.orderId&&r.status==='SETTLED').reduce((sum,r)=>sum+r.shares,0);
      const reserved = Object.values(current.redemptionIntents).filter(r => r.id !== intentId && r.orderId === item.orderId && r.status === 'REDEMPTION_PENDING').reduce((sum, r) => sum + r.shares, 0);
      if(item.shares>order.shares-redeemed-reserved)throw httpError(422,'Saldo de cotas insuficiente.');
      item.status = 'REDEMPTION_PENDING';
      return item;
    });
    if (prepared.status === 'SETTLED') return prepared;
    const result = await this.store.transact(async current => {
      const item = current.redemptionIntents[intentId];
      if (item.status === 'SETTLED') return current.redemptions[intentId];
      const order = current.orders[item.orderId];
      let onChain = null;
      if (order.receipt.network === 'SEPOLIA') {
        try {
          const settlement = await this.requireSepolia(order);
          onChain = await settlement.settle({ walletId:session.walletId, operation:intentId, quantity:item.shares, redeem:true });
        } catch {
          return { id:intentId, status:item.status };
        }
      }
      const redemption={id:intentId,orderId:item.orderId,shares:item.shares,status:'SETTLED',network:'SIMULATED_LOCAL',transactionId:'SIM-R-'+sha(item.payload).slice(0,32),payoutStatus:'SIMULATED_AFTER_CONFIRMATION',settledAt:nowIso(),...onChain};
      current.redemptions[intentId]=redemption;item.status='SETTLED';log(current,'redemption_settled',intentId,{orderId:item.orderId});return redemption;
    });
    if (result.status === 'REDEMPTION_PENDING') throw httpError(502, 'Resgate Sepolia aguarda confirmação. Repita com a mesma autorização.');
    return result;
  }
}
