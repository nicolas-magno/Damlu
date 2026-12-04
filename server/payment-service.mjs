import {createHash,createHmac,randomBytes,randomUUID,randomInt,timingSafeEqual,webcrypto} from 'node:crypto';
import {mkdir,readFile,rename,writeFile} from 'node:fs/promises';
import {dirname} from 'node:path';
import {SEPOLIA, configuredSepoliaSettlement, sepoliaAdapterStatus} from './sepolia-payment.mjs';
import {answerStatement, makeStatements, simulate} from '../dist/domain.js';
import {pixIssuancePayload, pixRedemptionDays} from '../dist/pix-journey.js';

const sha=value=>createHash('sha256').update(value).digest('hex');
const fresh=()=>({challenges:{},sessions:{},accounts:{},orders:{},orderKeys:{},events:{},chainOps:{},redemptionIntents:{},redemptions:{},reviews:{},reviewKeys:{},succession:{},nextRetrySeq:0,audit:[]});
const httpError=(status,message,extra={})=>Object.assign(new Error(message),{status,...extra});
const nowIso=()=>new Date().toISOString();
const isSafeEventId=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(value)&&!['__proto__','constructor','prototype'].includes(value);
const log=(db,type,ref,detail={})=>db.audit.push({at:nowIso(),type,ref,...detail});

const DEFAULT_ROLE_DIRECTORY = Object.freeze({
  'assessor-a@damlu.example': { role: 'advisor', actorId: 'advisor-a', portfolioIds: ['ana', 'bruno'], reviewDomains: [] },
  'assessor.a@damlu.example': { role: 'advisor', actorId: 'advisor-a', portfolioIds: ['ana', 'bruno'], reviewDomains: [] },
  'advisor-a@damlu.example': { role: 'advisor', actorId: 'advisor-a', portfolioIds: ['ana', 'bruno'], reviewDomains: [] },
  'assessor-b@damlu.example': { role: 'advisor', actorId: 'advisor-b', portfolioIds: ['clara'], reviewDomains: [] },
  'assessor.b@damlu.example': { role: 'advisor', actorId: 'advisor-b', portfolioIds: ['clara'], reviewDomains: [] },
  'advisor-b@damlu.example': { role: 'advisor', actorId: 'advisor-b', portfolioIds: ['clara'], reviewDomains: [] },
  'gestor@damlu.example': { role: 'manager', actorId: 'manager', portfolioIds: ['ana', 'bruno', 'clara'], reviewDomains: [] },
  'manager@damlu.example': { role: 'manager', actorId: 'manager', portfolioIds: ['ana', 'bruno', 'clara'], reviewDomains: [] },
  'analista@damlu.example': { role: 'analyst', actorId: 'analyst-1', portfolioIds: [], reviewDomains: ['onboarding', 'succession'] },
  'analyst@damlu.example': { role: 'analyst', actorId: 'analyst-1', portfolioIds: [], reviewDomains: ['onboarding', 'succession'] },
  'revisor@damlu.example': { role: 'analyst', actorId: 'reviewer-1', portfolioIds: [], reviewDomains: ['onboarding', 'succession'] },
  'compliance@damlu.example': { role: 'compliance', actorId: 'compliance-1', portfolioIds: [], reviewDomains: ['onboarding', 'succession', 'compliance'] },
  'revisor-compliance@damlu.example': { role: 'compliance', actorId: 'compliance-1', portfolioIds: [], reviewDomains: ['onboarding', 'succession', 'compliance'] }
});

const REVIEW_DOMAIN_ALIASES = Object.freeze({
  onboarding: 'onboarding',
  cadastro: 'onboarding',
  succession: 'succession',
  sucessao: 'succession',
  compliance: 'compliance'
});

const DEFAULT_RULE_VERSIONS = Object.freeze({
  onboarding: 'politica-kyc@1.0',
  succession: 'sucessao-regras@1.0',
  compliance: 'regulamento-v2@2.0'
});

const DECISION_ALIASES = Object.freeze({
  APPROVED: 'APPROVED',
  approved: 'APPROVED',
  aprovada: 'APPROVED',
  aprovado: 'APPROVED',
  REJECTED: 'REJECTED',
  rejected: 'REJECTED',
  rejeitada: 'REJECTED',
  rejeitado: 'REJECTED',
  NEEDS_DOCUMENTS: 'NEEDS_DOCUMENTS',
  needs_documents: 'NEEDS_DOCUMENTS',
  documentos_pendentes: 'NEEDS_DOCUMENTS'
});

const PENDING_MINT_STATES = new Set(['PAYMENT_CONFIRMED', 'REQUIRES_REVIEW', 'MINT_PENDING', 'SUBMITTED', 'CONFIRMED']);

function sanitizeReviewSummary(summary) {
  if (!summary || typeof summary !== 'object' || Array.isArray(summary)) return {};
  const allowed = {};
  for (const [key, value] of Object.entries(summary)) {
    if (!/^[A-Za-z0-9_]{1,40}$/.test(key)) continue;
    if (['cpf', 'documentNumber', 'password', 'secret', 'token', 'privateKey'].includes(key)) continue;
    if (typeof value === 'string') allowed[key] = value.slice(0, key === "question" || key === "pending" ? 500 : 200);
    else if (typeof value === 'number' || typeof value === 'boolean') allowed[key] = value;
    else if (Array.isArray(value) && value.length <= 12 && value.every(item => typeof item === 'string')) {
      allowed[key] = value.map(item => item.slice(0, 80));
    }
  }
  return allowed;
}

function orderProtocol(order) {
  const origin = order.receipt?.modeLabel || (order.settlementNetwork === 'SEPOLIA' ? 'Sepolia Testnet' : 'Demonstração local');
  if (order.status === 'PENDING') {
    return {
      status: 'payment_pending',
      uiMessage: 'Aguardando pagamento Pix.',
      reason: 'Cobrança Pix criada e aguardando confirmação do pagamento.',
      nextAction: 'Conclua o pagamento Pix com a referência gerada antes do vencimento.',
      origin
    };
  }
  if (['PAYMENT_CONFIRMED', 'MINT_PENDING', 'SUBMITTED', 'CONFIRMED', 'REQUIRES_REVIEW'].includes(order.status)) {
    return {
      status: 'confirmation_pending',
      uiMessage: 'Recebemos o Pix; conferindo a emissão',
      reason: order.reviewReason || 'Pagamento Pix recebido; conferindo contrato, rede, evento e confirmações.',
      nextAction: 'Consulte o pedido e execute a reconciliação (/api/orders/' + order.id + '/reconcile) mantendo a mesma ordem.',
      origin
    };
  }
  if (order.status === 'RECEIPT_READY') {
    return {
      status: 'ready',
      uiMessage: order.kind === 'deposit' ? 'Depósito Pix creditado.' : 'Emissão concluída e recibo pronto.',
      reason: 'Pagamento e emissão reconciliados com recibo disponível.',
      nextAction: 'Consulte o comprovante ou confira a posição na sua carteira.',
      origin
    };
  }
  return {
    status: 'rejected',
    uiMessage: 'Cobrança Pix rejeitada.',
    reason: 'A cobrança foi rejeitada antes da emissão.',
    nextAction: 'Inicie uma nova cobrança Pix caso deseje continuar.',
    origin
  };
}

function withOrderProtocol(order) {
  if (!order) return order;
  const origin = order.receipt?.modeLabel || (order.settlementNetwork === 'SEPOLIA' ? 'Sepolia Testnet' : 'Demonstração local');
  return { ...order, origin, protocol: orderProtocol(order) };
}

function reviewProtocol(record) {
  if (record.status === 'PENDING_REVIEW') {
    return {
      status: 'confirmation_pending',
      reason: 'Caso persistido e aguardando decisão humana autorizada.',
      nextAction: `Um revisor autorizado para ${record.domain} pode consultar e decidir o caso ${record.id}.`
    };
  }
  if (record.status === 'NEEDS_DOCUMENTS') {
    return {
      status: 'needs_documents',
      reason: record.history?.at(-1)?.reason || 'Documentação complementar solicitada pelo revisor.',
      nextAction: 'Envie as evidências atualizadas para nova análise humana.'
    };
  }
  return {
    status: record.status === 'APPROVED' ? 'approved' : 'rejected',
    reason: record.history?.at(-1)?.reason || `Decisão ${record.status} registrada.`,
    nextAction: 'Consulte o histórico auditável do caso ou inicie um novo ciclo se aplicável.'
  };
}

function formatReviewCase(record) {
  return {
    id: record.id,
    caseId: record.caseId,
    domain: record.domain,
    ownerWalletId: record.ownerWalletId,
    status: record.status,
    version: record.version,
    ruleVersion: record.ruleVersion,
    subjectId: record.subjectId ?? null,
    summary: record.summary ?? {},
    decision: record.decision ?? null,
    decidedBy: record.decidedBy ?? null,
    decidedAt: record.decidedAt ?? null,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    history: (record.history || []).map(entry => ({
      caseId: entry.caseId,
      actor: entry.actor,
      actorRole: entry.actorRole,
      at: entry.at,
      decision: entry.decision,
      ruleVersion: entry.ruleVersion,
      previousState: entry.previousState,
      nextState: entry.nextState,
      reason: entry.reason
    })),
    protocol: reviewProtocol(record)
  };
}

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
  constructor({file,webhookSecret,clock=()=>Date.now(), settlement=configuredSepoliaSettlement, roleDirectory={}, minConfirmations=2}){
    if(!webhookSecret||webhookSecret.length<24)throw new Error('PIX_WEBHOOK_SECRET must have at least 24 characters');
    this.store=new JsonStore(file);this.secret=webhookSecret;this.clock=clock;this.settlement=settlement;
    this.minConfirmations=minConfirmations;
    this.roleDirectory={...DEFAULT_ROLE_DIRECTORY,...Object.fromEntries(
      Object.entries(roleDirectory).map(([k,v])=>[String(k).trim().toLowerCase(),v])
    )};
  }
  deriveRole(email){
    const normalized=String(email||'').trim().toLowerCase();
    const entry=this.roleDirectory[normalized];
    if(entry){
      return {
        role:entry.role,
        actorId:entry.actorId||normalized,
        portfolioIds:[...(entry.portfolioIds||[])],
        reviewDomains:[...(entry.reviewDomains||[])]
      };
    }
    return {role:'investor',actorId:normalized,portfolioIds:[],reviewDomains:[]};
  }
  async startComplianceDemo(group, profile) {
    if (!['investor','reviewer'].includes(profile)) throw httpError(422, 'Perfil fictício inválido.');
    const token = randomBytes(32).toString('base64url');
    const walletId = 'policy:' + sha(group + ':' + profile).slice(0,24);
    const session = {walletId, demoGroup:group, demoProfile:profile, createdAt:new Date(this.clock()).toISOString()};
    await this.store.transact(db => { db.sessions[sha(token)] = session; });
    return {token, profile:{walletId, demoProfile:profile, ...this.reviewActor(session)}};
  }
  reviewActor(session) {
    if (!session.demoGroup) return this.deriveRole(session.email);
    const reviewer = session.demoProfile === 'reviewer';
    return {role:reviewer ? 'compliance' : 'investor', reviewDomains:reviewer ? ['compliance'] : []};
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
      const derived = this.deriveRole(challenge.email);
      db.sessions[sha(token)]={email:challenge.email,walletId,publicKey,journeyStartedAt:new Date(challenge.startedAt).toISOString(),createdAt:new Date(this.clock()).toISOString()};
      log(db,'demo_login',walletId,{role:derived.role});
      return {token,profile:{
        email:challenge.email,
        walletId,
        role:derived.role,
        ...(derived.portfolioIds.length?{portfolioIds:derived.portfolioIds}:{}),
        ...(derived.reviewDomains.length?{reviewDomains:derived.reviewDomains}:{})
      }};
    });
  }
  async session(token){
    if(typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
    const db=await this.store.read();
    const session=db.sessions[sha(token)];
    const expiresAt=Date.parse(session?.createdAt)+SESSION_MAX_AGE_SECONDS*1000;
    if(!(this.clock()<expiresAt)) return null;
    return {...session,...this.reviewActor(session)};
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
    const order = await this.store.transact(db=>{
      const prior=db.orderKeys[key];
      if(prior){if(prior.bodyHash!==bodyHash)throw httpError(409,'Chave de idempotência usada para outro valor.',{code:'IDEMPOTENCY_CONFLICT',protocolStatus:'conflict',reason:'A mesma Idempotency-Key foi usada para outro valor ou modalidade.',nextAction:'Gere uma nova Idempotency-Key para criar outro pedido.'});return db.orders[prior.orderId]}
      const id=randomUUID();const createdAt=new Date(this.clock()).toISOString();
      const sameJourney = Object.values(db.orders).some(item =>
        item.walletId === session.walletId && item.journeyStartedAt === session.journeyStartedAt);
      const created={id,journeyStartedAt:!sameJourney && session.journeyStartedAt || createdAt,txid:'DEMO-'+id.slice(0,8).toUpperCase(),walletId:session.walletId,kind,amountCents,currency:'BRL',simulation:calculation,shares:calculation?.shares ?? 0,status:'PENDING',createdAt,expiresAt:new Date(this.clock()+5*60_000).toISOString(),paymentId:null,transactionId:null,receipt:null,timeline:[{at:createdAt,state:'PENDING'}]};
      db.orders[id]=created;db.orderKeys[key]={bodyHash,orderId:id};log(db,'order_created',id,{walletId:session.walletId});return created;
    });
    return withOrderProtocol(order);
  }
  async listOrders(session){if(!session)throw httpError(401,'Entre na demonstração.');const db=await this.store.read();return Object.values(db.orders).filter(order=>order.walletId===session.walletId).sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).map(withOrderProtocol)}
  async listRedemptions(session) {
    if (!session) throw httpError(401, 'Entre na demonstração.');
    const db = await this.store.read();
    const settled = Object.values(db.redemptions).filter(item => db.orders[item.orderId]?.walletId === session.walletId)
      .sort((a,b) => a.settledAt.localeCompare(b.settledAt))
      .map(item => ({
        ...item,
        origin: item.origin || (item.network === 'SEPOLIA' ? 'Sepolia Testnet' : 'Demonstração local'),
        protocol: {
          status: 'ready',
          reason: 'Resgate conciliado e liquidado no cenário.',
          nextAction: 'Consulte o extrato ou saldo atualizado.'
        }
      }));
    const pending = Object.values(db.redemptionIntents)
      .filter(item => item.walletId === session.walletId && item.status === 'REDEMPTION_PENDING')
      .map(item => ({
        ...item,
        origin: db.orders[item.orderId]?.receipt?.network === 'SEPOLIA' ? 'Sepolia Testnet' : 'Demonstração local',
        protocol: {
          status: 'confirmation_pending',
          reason: item.pendingReason || 'Resgate autorizado aguardando confirmação final.',
          nextAction: 'Repita a confirmação com a mesma autorização assinada para concluir a conciliação.'
        }
      }));
    return [...settled, ...pending];
  }
  async getRedemption(session, id) {
    if (!session) throw httpError(401, 'Entre na demonstração.');
    const db = await this.store.read();
    const settled = db.redemptions[id];
    if (settled && db.orders[settled.orderId]?.walletId === session.walletId) {
      return {
        ...settled,
        origin: settled.origin || (settled.network === 'SEPOLIA' ? 'Sepolia Testnet' : 'Demonstração local'),
        protocol: { status: 'ready', reason: 'Resgate liquidado.', nextAction: 'Consulte seu saldo atualizado.' }
      };
    }
    const intent = db.redemptionIntents[id];
    if (!intent || intent.walletId !== session.walletId) throw httpError(404, 'Resgate não encontrado.');
    return {
      ...intent,
      origin: db.orders[intent.orderId]?.receipt?.network === 'SEPOLIA' ? 'Sepolia Testnet' : 'Demonstração local',
      protocol: {
        status: intent.status === 'REDEMPTION_PENDING' ? 'confirmation_pending' : 'signature_required',
        reason: intent.pendingReason || (intent.status === 'REDEMPTION_PENDING' ? 'Resgate aguardando confirmação na rede.' : 'Aguardando assinatura do titular.'),
        nextAction: 'Envie ou reenvie a confirmação com a mesma autorização assinada.'
      }
    };
  }
  async getOrder(session,id){const db=await this.store.read();const order=db.orders[id];if(!session||!order||order.walletId!==session.walletId)throw httpError(404,'Ordem não encontrada.');return withOrderProtocol(order)}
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
      if(order.status==='REJECTED')throw httpError(409,'Cobrança rejeitada não pode ser confirmada.',{code:'ORDER_REJECTED',protocolStatus:'conflict',reason:'Cobrança já foi rejeitada e não aceita confirmação.',nextAction:'Crie uma nova ordem Pix.'});
      if(order.status==='PENDING'){
        order.paymentId=event.eventId;
        this.transition(db,order,'PAYMENT_CONFIRMED');
      }
      if (order.kind !== 'deposit' && networkAvailable && !order.settlementNetwork) await this.selectSettlement(order);
      return {order,duplicate:false};
    });
    if (event.status !== 'confirmed' || recorded.order.status === 'RECEIPT_READY') {
      return { order: withOrderProtocol(recorded.order), duplicate: recorded.duplicate };
    }
    const order = await this.store.transact(async db => {
      const current = db.orders[recorded.order.id];
      await this.mint(db, current, networkAvailable);
      return current;
    });
    return { order: withOrderProtocol(order), duplicate:recorded.duplicate };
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
  reconcileSepoliaOp(order, op, expectedEventName) {
    if (!op || typeof op !== 'object') throw new Error('Evidência Sepolia ausente.');
    if (op.network !== 'SEPOLIA') throw new Error('Rede da liquidação diverge da Sepolia.');
    if (op.chainId !== undefined && BigInt(op.chainId) !== SEPOLIA) throw new Error('ChainId diverge da Sepolia.');
    if (!/^0x[0-9a-f]{64}$/i.test(op.txHash || '') || op.transactionId !== op.txHash) {
      throw new Error('Recibo Sepolia inválido.');
    }
    if (op.receiptStatus !== undefined && op.receiptStatus !== 1) throw new Error('Recibo Sepolia sem sucesso.');
    if (op.contractAddress && order.settlementContract && op.contractAddress.toLowerCase() !== order.settlementContract.toLowerCase()) {
      throw new Error('Contrato Sepolia diverge da ordem.');
    }
    if (op.eventVerified === false || (op.eventName && expectedEventName && op.eventName !== expectedEventName)) {
      throw new Error('Evento da liquidação diverge da operação.');
    }
    if (!Number.isFinite(Number(op.confirmations)) || Number(op.confirmations) < this.minConfirmations) {
      throw new Error('Confirmações mínimas na Sepolia pendentes.');
    }
  }
  transition(db,order,status){order.status=status;order.timeline.push({at:nowIso(),state:status});log(db,'order_state',order.id,{state:status})}
  async mint(db,order,networkAvailable=true){
    if(order.status==='RECEIPT_READY')return;
    if(!PENDING_MINT_STATES.has(order.status))return;
    if (order.kind !== 'deposit') {
      order.retrySequence ??= ++db.nextRetrySeq;
    }
    if(!db.chainOps[order.id]&&!networkAvailable){
      order.reviewReason = 'Rede indisponível no momento da emissão; aguardando reconciliação.';
      this.transition(db,order,'REQUIRES_REVIEW');
      return;
    }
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
        const op = settlement
          ? await settlement.settle({ walletId:order.walletId, operation:order.id, quantity:order.shares })
          : { transactionId, walletId:order.walletId, shares:order.shares, confirmedAt:new Date(this.clock()).toISOString() };
        if (settlement) this.reconcileSepoliaOp(order, op, 'SharesIssued');
        db.chainOps[order.id] = op;
      } catch (error) {
        order.settlementNetwork ??= 'SEPOLIA';
        order.reviewReason = error?.message || 'Timeout ou confirmação pendente na emissão.';
        this.transition(db,order,'REQUIRES_REVIEW');
        return;
      }
      this.transition(db,order,'SUBMITTED');
    }
    if (order.settlementNetwork === 'SEPOLIA') {
      try {
        this.reconcileSepoliaOp(order, db.chainOps[order.id], 'SharesIssued');
      } catch (error) {
        order.reviewReason = error?.message || 'Reconciliação Sepolia pendente.';
        this.transition(db,order,'REQUIRES_REVIEW');
        return;
      }
    }
    delete order.reviewReason;
    if(order.status!=='CONFIRMED')this.transition(db,order,'CONFIRMED');
    this.makeReceipt(db, order, db.chainOps[order.id]);
  }
  makeReceipt(db, order, op) {
    order.transactionId = op.transactionId;
    const elapsedMilliseconds = Math.max(0, this.clock() - Date.parse(order.journeyStartedAt || order.createdAt));
    const network = op.network ?? 'SIMULATED_LOCAL';
    const isSepolia = network === 'SEPOLIA';
    order.receipt={
      id:'REC-'+order.id.slice(0,8).toUpperCase(),
      paymentId:order.paymentId,
      kind:order.kind ?? 'issuance',
      amountCents:order.amountCents,
      currency:'BRL',
      shares:order.shares,
      network,
      origin: op.origin ?? (isSepolia ? 'sepolia:etherscan' : 'local-demo:payment-service'),
      modeLabel: op.modeLabel ?? (isSepolia ? 'Sepolia Testnet' : 'Demonstração local'),
      transactionId:op.transactionId,
      ...(op.txHash ? {txHash:op.txHash,explorerUrl:op.explorerUrl,walletAddress:op.walletAddress,confirmations:op.confirmations} : {}),
      walletId:order.walletId,
      confirmedAt:op.confirmedAt,
      elapsedMilliseconds,
      elapsedSeconds:Math.round(elapsedMilliseconds / 1000)
    };
    this.transition(db,order,'RECEIPT_READY');
  }
  async reconcile(session,id){
    if(!session)throw httpError(401,'Entre na demonstração.');
    const order = await this.store.transact(async db => {
      const order = db.orders[id];
      if (!order || order.walletId !== session.walletId) throw httpError(404,'Ordem não encontrada.');
      if (!order.settlementNetwork && order.kind !== 'deposit' && PENDING_MINT_STATES.has(order.status)) {
        await this.selectSettlement(order);
      }
      return order;
    });
    const updated = await this.store.transact(async db => {
      const current = db.orders[order.id];
      await this.mint(db,current,true);
      return current;
    });
    return withOrderProtocol(updated);
  }
  async reconcilePending(session){
    if(!session)throw httpError(401,'Entre na demonstração.');
    const db=await this.store.read();
    const pending=Object.values(db.orders)
      .filter(order=>order.walletId===session.walletId && PENDING_MINT_STATES.has(order.status))
      .sort((a,b)=>(a.retrySequence??Number.MAX_SAFE_INTEGER)-(b.retrySequence??Number.MAX_SAFE_INTEGER) || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
    const orders=[];
    for(const item of pending){
      orders.push(await this.reconcile(session,item.id));
    }
    return {orders, retryOrder:orders.map(order=>order.id)};
  }
  async confirmDemoPayment(session, id, scenario, consent) {
    const order = await this.getOrder(session, id);
    const scenarios = ['confirmed', 'network_unavailable', 'wrong_amount', 'invalid_signature', 'expired', 'rejected', 'duplicate'];
    if (!scenarios.includes(scenario)) throw httpError(422, 'Cenário Pix fictício inválido.');
    if (scenario === 'duplicate' && !order.receipt) throw httpError(409, 'Confirme a cobrança antes de repetir o webhook.',{code:'CONFIRMATION_REQUIRED',protocolStatus:'conflict',reason:'Ainda não existe recibo confirmado para repetir.',nextAction:'Confirme a cobrança antes de testar duplicação.'});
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
          this.reconcileSepoliaOp(order, onChain, 'RedemptionProcessed');
        } catch (error) {
          item.pendingReason = error?.message || 'Resgate Sepolia aguarda confirmação.';
          return { id:intentId, status:item.status };
        }
      }
      const redemption={
        id:intentId,
        orderId:item.orderId,
        shares:item.shares,
        status:'SETTLED',
        network:'SIMULATED_LOCAL',
        origin:'local-demo:payment-service',
        modeLabel:'Demonstração local',
        transactionId:'SIM-R-'+sha(item.payload).slice(0,32),
        payoutStatus:'SIMULATED_AFTER_CONFIRMATION',
        settledAt:nowIso(),
        ...onChain
      };
      current.redemptions[intentId]=redemption;item.status='SETTLED';delete item.pendingReason;log(current,'redemption_settled',intentId,{orderId:item.orderId});return redemption;
    });
    if (result.status === 'REDEMPTION_PENDING') {
      throw httpError(502, 'Resgate Sepolia aguarda confirmação. Repita com a mesma autorização.', {
        code: 'CONFIRMATION_PENDING',
        protocolStatus: 'confirmation_pending',
        reason: 'Recebemos o pedido de resgate, mas a confirmação Sepolia ainda está pendente.',
        nextAction: 'Consulte GET /api/redemptions/' + intentId + ' e repita a confirmação com a mesma autorização.'
      });
    }
    return result;
  }
  async getAdvisorPortfolio(session, { investorId, question, period } = {}) {
    if (!session) throw httpError(401, 'Entre na demonstração.');
    const derived = this.deriveRole(session.email);
    if (!['advisor', 'manager'].includes(derived.role)) {
      await this.store.transact(db => { log(db, 'advisor_denied', session.walletId, { role: derived.role, reasonCode: 'ROLE_FORBIDDEN' }); });
      throw httpError(403, 'Acesso restrito a assessores e gestores autorizados.', {
        code: 'AUTHORIZATION_DENIED',
        protocolStatus: 'authorization_denied',
        reason: 'O papel derivado da sessão (' + derived.role + ') não possui acesso à carteira de assessoria.',
        nextAction: 'Entre com uma sessão de assessor ou gestor autorizada ou consulte apenas seus próprios extratos.'
      });
    }
    if (period !== undefined && period !== '' && !/^20\d{2}(?:-(0[1-9]|1[0-2]))?$/.test(String(period))) {
      throw httpError(422, 'Período inválido. Use AAAA ou AAAA-MM.');
    }
    const statements = makeStatements();
    const allIds = Object.keys(statements);
    const allowedIds = derived.portfolioIds.filter(id => Object.hasOwn(statements, id));
    const allowedSet = new Set(allowedIds);
    const requestedId = investorId ? String(investorId).trim().toLowerCase() : null;
    const normalizedQuestion = String(question || '').toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
    const questionWords = normalizedQuestion.match(/[a-z]+/g) ?? [];
    const namedInQuestion = allIds.filter(id => questionWords.includes(id));

    if ((requestedId && !allowedSet.has(requestedId)) || namedInQuestion.some(id => !allowedSet.has(id))) {
      await this.store.transact(db => {
        log(db, 'advisor_denied', session.walletId, { role: derived.role, actorId: derived.actorId, reasonCode: 'OUT_OF_PORTFOLIO' });
      });
      throw httpError(403, 'Cliente fora da carteira autorizada.', {
        code: 'AUTHORIZATION_DENIED',
        protocolStatus: 'authorization_denied',
        reason: 'O assessor autenticado não está vinculado ao investidor solicitado.',
        nextAction: 'Filtre a consulta para um investidor da sua carteira (' + allowedIds.join(', ') + ') ou solicite vínculo ao gestor.'
      });
    }

    const targetIds = requestedId ? [requestedId] : (namedInQuestion.length ? namedInQuestion : allowedIds);
    // Filter portfolio records strictly BEFORE serialization.
    const investors = targetIds.map(id => {
      const rows = statements[id].filter(row => !period || row.period.startsWith(String(period)));
      const latest = rows.at(-1) ?? null;
      return {
        investorId: id,
        investor: statements[id][0]?.investor ?? id,
        latestPeriod: latest?.period ?? null,
        closingCents: latest?.closingCents ?? 0,
        closingUSDCents: latest?.closingUSDCents ?? 0,
        sharesClosing: latest?.sharesClosing ?? 0,
        statements: rows
      };
    });
    const totalClosingCents = investors.reduce((sum, item) => sum + item.closingCents, 0);
    const totalClosingUSDCents = investors.reduce((sum, item) => sum + item.closingUSDCents, 0);
    const answer = question ? targetIds.map(id => {
      const res = answerStatement(statements[id], question, 'pt');
      return { investorId: id, investor: statements[id][0]?.investor ?? id, ...res };
    }) : null;

    await this.store.transact(db => {
      log(db, 'advisor_portfolio_read', session.walletId, { role: derived.role, scope: targetIds });
    });

    return {
      role: derived.role,
      actorId: derived.actorId,
      allowedPortfolioIds: allowedIds,
      scope: targetIds,
      totalClosingCents,
      totalClosingUSDCents,
      investors,
      ...(answer ? { answer } : {}),
      origin: 'Demonstração local',
      protocol: {
        status: 'ok',
        reason: 'Dados filtrados no servidor conforme papel e carteira da sessão.',
        nextAction: 'Consulte detalhes por período ou investidor vinculado.'
      }
    };
  }
  async createReviewCase(session, { domain, subjectId = null, summary = {}, ruleVersion, idempotencyKey, linkedSuccession } = {}, transaction) {
    if (!session) throw httpError(401, 'Entre na demonstração.');
    const normalizedDomain = REVIEW_DOMAIN_ALIASES[String(domain || '').trim().toLowerCase()];
    if (!normalizedDomain) throw httpError(422, 'Domínio de revisão inválido. Use onboarding, succession ou compliance.');
    const derived = this.reviewActor(session);
    if (session.demoGroup && (normalizedDomain !== 'compliance' || session.demoProfile !== 'investor'))
      throw httpError(403, 'Use o perfil investidor para enviar uma consulta de compliance.');
    const effectiveRuleVersion = ruleVersion ? String(ruleVersion).slice(0, 64) : DEFAULT_RULE_VERSIONS[normalizedDomain];
    const cleanSummary = sanitizeReviewSummary(summary);
    const cleanSubject = subjectId ? String(subjectId).trim().slice(0, 100) : null;
    const bodyHash = sha(JSON.stringify({ domain: normalizedDomain, subjectId: cleanSubject, linkedSuccession: transaction ? linkedSuccession : undefined, summary: cleanSummary, ruleVersion: effectiveRuleVersion }));

    const record = await (transaction ?? (fn => this.store.transact(fn)))(db => {
      if (idempotencyKey) {
        const key = `${session.walletId}:review:${normalizedDomain}:${idempotencyKey}`;
        const prior = db.reviewKeys[key];
        if (prior) {
          if (prior.bodyHash !== bodyHash) {
            throw httpError(409, 'Chave de idempotência usada para outro caso.', {
              code: 'REVIEW_CONFLICT',
              protocolStatus: 'conflict',
              reason: 'A mesma Idempotency-Key foi enviada com conteúdo diferente.',
              nextAction: 'Use uma nova Idempotency-Key ou consulte o caso existente.'
            });
          }
          return db.reviews[prior.caseId];
        }
      }
      const id = randomUUID();
      const at = new Date(this.clock()).toISOString();
      const created = {
        id,
        caseId: id,
        domain: normalizedDomain,
        ownerWalletId: session.walletId,
        ...(session.demoGroup ? {demoGroup:session.demoGroup} : {}),
        status: 'PENDING_REVIEW',
        version: 1,
        ruleVersion: effectiveRuleVersion,
        subjectId: cleanSubject,
        ...(transaction && linkedSuccession ? { linkedSuccession } : {}),
        summary: cleanSummary,
        decision: null,
        decidedBy: null,
        decidedAt: null,
        createdAt: at,
        updatedAt: at,
        history: [{
          caseId: id,
          actor: session.walletId,
          actorRole: derived.role,
          at,
          decision: 'SUBMITTED',
          ruleVersion: effectiveRuleVersion,
          previousState: null,
          nextState: 'PENDING_REVIEW',
          reason: 'Caso enviado para revisão humana persistente.'
        }]
      };
      db.reviews[id] = created;
      if (idempotencyKey) {
        db.reviewKeys[`${session.walletId}:review:${normalizedDomain}:${idempotencyKey}`] = { bodyHash, caseId: id };
      }
      log(db, 'review_created', id, { domain: normalizedDomain, actor: session.walletId, ruleVersion: effectiveRuleVersion });
      return created;
    });
    return formatReviewCase(record);
  }
  canReadReview(derived, session, record) {
    if (record.linkedSuccession) return false;
    if (record.demoGroup !== session.demoGroup) return false;
    if (record.ownerWalletId === session.walletId) return true;
    if (derived.reviewDomains.includes(record.domain)) return true;
    if (derived.role === 'manager') return true;
    return false;
  }
  async listReviewCases(session, { domain } = {}) {
    if (!session) throw httpError(401, 'Entre na demonstração.');
    const derived = this.reviewActor(session);
    const normalizedDomain = domain ? REVIEW_DOMAIN_ALIASES[String(domain).trim().toLowerCase()] : null;
    if (domain && !normalizedDomain) throw httpError(422, 'Domínio de revisão inválido.');
    const db = await this.store.read();
    return Object.values(db.reviews)
      .filter(record => (!normalizedDomain || record.domain === normalizedDomain) && this.canReadReview(derived, session, record))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(formatReviewCase);
  }
  async getReviewCase(session, id) {
    if (!session) throw httpError(401, 'Entre na demonstração.');
    const derived = this.reviewActor(session);
    const db = await this.store.read();
    const record = db.reviews[id];
    if (!record) throw httpError(404, 'Caso de revisão não encontrado.');
    if (!this.canReadReview(derived, session, record)) {
      throw httpError(403, 'Sem permissão para consultar este caso.', {
        code: 'AUTHORIZATION_DENIED',
        protocolStatus: 'authorization_denied',
        reason: 'O papel derivado da sessão (' + derived.role + ') não possui autorização para este caso.',
        nextAction: 'Consulte apenas seus próprios casos ou entre com um revisor autorizado.'
      });
    }
    return formatReviewCase(record);
  }
  async decideReviewCase(session, id, { decision, expectedVersion, reason, idempotencyKey } = {}, transaction) {
    if (!session) throw httpError(401, 'Entre na demonstração.');
    const normalizedDecision = DECISION_ALIASES[String(decision || '').trim()];
    if (!normalizedDecision) throw httpError(422, 'Decisão inválida. Use APPROVED, REJECTED ou NEEDS_DOCUMENTS.');
    const derived = this.reviewActor(session);
    return (transaction ?? (fn => this.store.transact(fn)))(db => {
      const record = db.reviews[id];
      if (!record) throw httpError(404, 'Caso de revisão não encontrado.');
      if (record.linkedSuccession && !transaction) throw httpError(404, 'Caso de revisão não encontrado.');
      if (record.demoGroup !== session.demoGroup || !derived.reviewDomains.includes(record.domain)) {
        log(db, 'review_denied', id, { actor: session.walletId, role: derived.role, domain: record.domain });
        throw httpError(403, 'Papel da sessão não autorizado para decidir este domínio.', {
          code: 'AUTHORIZATION_DENIED',
          protocolStatus: 'authorization_denied',
          reason: `O papel ${derived.role} não tem permissão para decidir casos de ${record.domain}.`,
          nextAction: `Encaminhe para um revisor autorizado de ${record.domain}.`
        });
      }
      if (record.ownerWalletId === session.walletId) {
        log(db, 'review_self_denied', id, { actor: session.walletId, domain: record.domain });
        throw httpError(403, 'Auto-aprovação não permitida.', {
          code: 'AUTHORIZATION_DENIED',
          protocolStatus: 'authorization_denied',
          reason: 'O solicitante do caso não pode aprovar ou rejeitar a própria revisão.',
          nextAction: 'Aguarde decisão de outro revisor autorizado independente.'
        });
      }
      const cleanReason = typeof reason === 'string' && reason.trim()
        ? reason.trim().slice(0, 300)
        : `Decisão ${normalizedDecision} registrada por revisor autorizado.`;
      if (idempotencyKey) {
        const ikey = `${session.walletId}:decide:${id}:${idempotencyKey}`;
        const bhash = sha(JSON.stringify({ decision: normalizedDecision, expectedVersion: expectedVersion ?? null, reason: cleanReason }));
        const prior = db.reviewKeys[ikey];
        if (prior) {
          if (prior.bodyHash !== bhash) {
            throw httpError(409, 'Chave de idempotência usada para outra decisão.', {
              code: 'REVIEW_CONFLICT',
              protocolStatus: 'conflict',
              reason: 'A mesma Idempotency-Key foi reutilizada com decisão divergente.',
              nextAction: 'Consulte o caso atual antes de registrar nova ação.',
              currentState: record.status,
              version: record.version
            });
          }
          return { review: formatReviewCase(record), duplicate: true };
        }
      }
      if (expectedVersion !== undefined && record.version !== expectedVersion) {
        throw httpError(409, 'Conflito de versão na revisão.', {
          code: 'REVIEW_CONFLICT',
          protocolStatus: 'conflict',
          reason: `O caso já avançou para a versão ${record.version} (estado ${record.status}).`,
          nextAction: 'Consulte GET /api/reviews/' + id + ' para obter a versão e decisão atuais.',
          currentState: record.status,
          version: record.version
        });
      }
      if (record.status !== 'PENDING_REVIEW') {
        throw httpError(409, 'Caso já decidido.', {
          code: 'REVIEW_CONFLICT',
          protocolStatus: 'conflict',
          reason: `Decisão concorrente bloqueada: o caso já está em ${record.status}.`,
          nextAction: 'Consulte o histórico do caso para verificar ator, horário e decisão.',
          currentState: record.status,
          version: record.version
        });
      }
      const previousState = record.status;
      const at = new Date(this.clock()).toISOString();
      record.status = normalizedDecision;
      record.version += 1;
      record.decision = normalizedDecision;
      record.decidedBy = session.walletId;
      record.decidedAt = at;
      record.updatedAt = at;
      record.history.push({
        caseId: record.caseId,
        actor: session.walletId,
        actorRole: derived.role,
        at,
        decision: normalizedDecision,
        ruleVersion: record.ruleVersion,
        previousState,
        nextState: normalizedDecision,
        reason: cleanReason
      });
      if (idempotencyKey) {
        const ikey = `${session.walletId}:decide:${id}:${idempotencyKey}`;
        const bhash = sha(JSON.stringify({ decision: normalizedDecision, expectedVersion: expectedVersion ?? null, reason: cleanReason }));
        db.reviewKeys[ikey] = { bodyHash: bhash, caseId: id };
      }
      log(db, 'review_decided', record.id, {
        domain: record.domain,
        actor: session.walletId,
        decision: normalizedDecision,
        ruleVersion: record.ruleVersion,
        previousState
      });
      return { review: formatReviewCase(record), duplicate: false };
    });
  }
  async chainStatus() {
    if (this.settlement !== configuredSepoliaSettlement) {
      try {
        const custom = await this.settlement();
        if (custom?.contractAddress) {
          return {
            configured: true,
            state: 'Sepolia configurada',
            status: 'sepolia_ready',
            network: 'SEPOLIA',
            chainId: Number(SEPOLIA),
            contractAddress: custom.contractAddress,
            origin: 'sepolia:configured-adapter',
            reason: 'Adaptador Sepolia ativo para reconciliação.',
            nextAction: 'Consulte ou reconcilie ordens usando o adaptador configurado.'
          };
        }
      } catch (error) {
        return {
          configured: false,
          state: 'Demonstração local',
          status: 'local_demo',
          network: 'SIMULATED_LOCAL',
          chainId: Number(SEPOLIA),
          origin: 'local-demo:sepolia-adapter',
          reason: error?.message || 'Adaptador Sepolia indisponível.',
          nextAction: 'Verifique a configuração RPC/contrato ou opere em demonstração local.'
        };
      }
    }
    return sepoliaAdapterStatus();
  }
}
