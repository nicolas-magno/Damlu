import {createServer} from 'node:http';
import {readFile,appendFile} from 'node:fs/promises';
import {resolve,relative,extname} from 'node:path';
import {randomBytes,randomUUID,timingSafeEqual} from 'node:crypto';
import {PaymentService} from './payment-service.mjs';
import {SuccessionService} from './succession-service.mjs';
import {complianceSessionToken, openComplianceDemo, complianceReviewInput} from './compliance-reviews.mjs';
import {localService} from './local-services.mjs';
import {LearningService} from './learning-service.mjs';
import {assessLearning} from './learning-assessment.mjs';

import {decodeFixture, statementFixture} from './assistant-tools.mjs';
import {answerLinaChat,resolveDeepSeekApiKey} from './lina-chat.mjs';
import {createHttpSecurity} from './http-security.mjs';
import {assistantForwardHeaders, requestAudit} from './compliance-observability.mjs';
import {createIncidentModel, createIncidentMonitor, resolveGroqApiKey, sampleIncident} from './incident-monitor.mjs';
import {checkAssistantTurn, httpError, object, parseJson, readBody as body, requireJson, reviewInput} from './http-json.mjs';

const root=resolve(import.meta.dirname,'..');
const dist=resolve(root,'dist');
const envText=await readFile(resolve(root,'.env'),'utf8').catch(()=> '');
const env=Object.fromEntries(envText.split(/\r?\n/).map(line=>line.match(/^([A-Z][A-Z0-9_]*)=(.*)$/)).filter(Boolean).map(match=>[match[1],match[2].trim()]));
let webhookSecret=process.env.PIX_WEBHOOK_SECRET||env.PIX_WEBHOOK_SECRET;
if(!webhookSecret){webhookSecret=randomBytes(32).toString('hex');await appendFile(resolve(root,'.env'),`\nPIX_WEBHOOK_SECRET=${webhookSecret}\n`)}
const service=new PaymentService({file:process.env.DAMLU_DATA_FILE||resolve(root,'data/payments.json'),webhookSecret});
const learning = new LearningService(service.store);
const port=Number(process.env.PORT||4173);
const assistantPort=positiveSetting('DAMLU_ASSISTANT_PORT',8174);
const publicOrigin=process.env.DAMLU_PUBLIC_ORIGIN||env.DAMLU_PUBLIC_ORIGIN;
if(publicOrigin){
  const url=new URL(publicOrigin);
  if(url.protocol!=='https:'||url.origin!==publicOrigin)throw new Error('DAMLU_PUBLIC_ORIGIN deve ser uma origem HTTPS sem barra final.');
}
const succession = new SuccessionService({
  payments: service,
  allowDemoClock: !publicOrigin && process.env.DAMLU_SUCCESSION_DEMO_CLOCK === '1'
});
const chatKey = resolveDeepSeekApiKey(process.env,env);
const chatGroqKey = resolveGroqApiKey(process.env,env);
const incidentKey = process.env.DAMLU_INCIDENT_OPERATOR_KEY ?? env.DAMLU_INCIDENT_OPERATOR_KEY ?? '';
if (incidentKey && !/^[!-~]{24,120}$/.test(incidentKey)) throw Error('Chave de operador inválida.');
const modelRequested = (process.env.DAMLU_INCIDENT_MODEL ?? env.DAMLU_INCIDENT_MODEL) === 'groq';
const incidentMonitor = createIncidentMonitor({modelRequested,
  analyze:modelRequested ? createIncidentModel(resolveGroqApiKey(process.env,env)) : null});
function positiveSetting(name,fallback){
  const value=Number(process.env[name]??fallback);
  if(!Number.isSafeInteger(value)||value<1)throw new Error(`${name} deve ser inteiro positivo.`);
  return value;
}
const security=createHttpSecurity({trustedProxy:process.env.DAMLU_TRUSTED_PROXY_IP,emit:incidentMonitor.record,
  apiLimit:positiveSetting('DAMLU_API_RATE_LIMIT',90),windowMs:positiveSetting('DAMLU_API_RATE_WINDOW_MS',60_000)});
const proxyKey=process.env.DAMLU_ASSISTANT_PROXY_KEY ?? env.DAMLU_ASSISTANT_PROXY_KEY;
if (publicOrigin && (!proxyKey || proxyKey.length < 24)) throw Error('Configure DAMLU_ASSISTANT_PROXY_KEY (mínimo 24 caracteres) para a origem pública.');
if (process.env.DAMLU_INCIDENT_DEMO_SAMPLE === '1' && !publicOrigin && incidentKey) sampleIncident(incidentMonitor.record);
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.webp':'image/webp','.glb':'model/gltf-binary','.wasm':'application/wasm','.md':'text/markdown; charset=utf-8'};
function sendJson(res,status,data,headers={}){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...headers});res.end(JSON.stringify(data))}
const cookieToken=req=>req.headers.cookie?.split(';').map(x=>x.trim()).find(x=>x.startsWith('damlu_demo='))?.slice(11)||'';
async function requireSession(req){const session=await service.session(cookieToken(req));if(!session||!(Date.parse(session.createdAt)>Date.now()-86400000))throw Object.assign(new Error('Entre na demonstração.'),{status:401});return session}
async function reviewSession(req) {
  const token = complianceSessionToken(req);
  if (!token) return requireSession(req);
  const session = await service.session(token);
  if (!session?.demoGroup) throw Object.assign(new Error('Entre na demonstração.'),{status:401});
  return session;
}
function sameOrigin(req){if(!req.headers.origin)return;const expected=publicOrigin||`http://${req.headers.host}`;if(req.headers.origin!==expected)throw Object.assign(new Error('Origem não permitida.'),{status:403})}
function requireOperator(req) {
  const supplied = Buffer.from(req.headers.authorization ?? '');
  const expected = Buffer.from('Bearer ' + incidentKey);
  if (!incidentKey || supplied.length !== expected.length || !timingSafeEqual(supplied,expected))
    throw httpError(403,'Acesso de operador recusado.');
}

async function forwardAssistant({raw,input,gate,audit,send,res,path,actor}) {
  let fallbackReason='upstream_error';
  try {
    audit.use('python');
    const response = await fetch(`http://127.0.0.1:${assistantPort}`+path,{
      method:'POST',headers:assistantForwardHeaders({...gate,proxyKey,actor}),body:raw,signal:AbortSignal.timeout(8000)
    });
    if (response.status === 429) {
      const retry = response.headers.get('retry-after');
      return send(res,429,{status:'rate_limited',claims:[],sources:[],abstention:'Aguarde antes de tentar novamente.'},
        {'Retry-After':retry && /^\d{1,5}$/.test(retry) ? retry : '60'});
    }
    if (response.ok) {
      const result = await response.json();
      if (!object(result) || typeof result.status !== 'string') throw Error('Invalid assistant response');
      return send(res,response.status,result);
    }
    if (response.status >= 400 && response.status < 500) return send(res,response.status,{status:'invalid_input'});
  } catch (error) {
    fallbackReason = error?.name === 'TimeoutError' ? 'upstream_timeout'
      : error instanceof TypeError ? 'upstream_transport' : 'upstream_response';
  }
  audit.use('local',fallbackReason);
  const fallback = localService(path,input);
  return send(res,fallback ? 200 : 422,fallback ?? {status:'invalid_input'});
}

const handler=async(req,res)=>{
  const requestId=randomUUID();
  let audit;
  let send=sendJson;
  try{
    const url=new URL(req.url,`http://${req.headers.host||'127.0.0.1'}`);const path=url.pathname;
    const assistant = path === '/v1/assistant/turn';
    const chat = path === '/api/chat';
    if (assistant || chat) {
      audit=requestAudit(res,requestId,assistant ? 'assistant.turn' : 'lina.chat',incidentMonitor.record);
      send=(target,status,data,headers)=>{audit.capture(data); return sendJson(target,status,data,headers);};
    }
    res.setHeader('X-Request-Id',requestId);
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options','DENY');
    const gate = security.inspect(req,url,requestId);
    audit?.setClient(gate.client);
    if (gate.retryAfter) return send(res,429,assistant
      ? {status:'rate_limited',claims:[],sources:[],abstention:'Aguarde antes de tentar novamente.'}
      : {code:'RATE_LIMITED',message:'Aguarde antes de tentar novamente.'},{'Retry-After':String(gate.retryAfter)});
    res.once('finish',()=>security.record(gate,res.statusCode));
    if (assistant || chat) {
      if (req.method !== 'POST') return send(res,405,{status:'invalid_input'},{Allow:'POST'});
      sameOrigin(req);
      requireJson(req);
      const raw=await body(req, chat ? 10_000 : 40_000);
      const input=parseJson(raw);
      if (assistant) {
        checkAssistantTurn(input);
        const opensLegacyCase = input.requestReview || ['onboarding','succession'].includes(input.screen);
        const actor = opensLegacyCase ? (await requireSession(req)).email : undefined;
        if (opensLegacyCase && !proxyKey) throw httpError(503,'Transporte da revisão indisponível.');
        return await forwardAssistant({raw,input,gate,audit,send,res,path,actor});
      }
      const result=await answerLinaChat(input,{apiKey:chatKey,groqKey:chatGroqKey,
        onProviderFailure:metadata=>console.warn('Lina provider unavailable',JSON.stringify(metadata))});
      audit.use(result.source);
      audit.capture(result.policy ?? {status:'ok'});
      return sendJson(res,200,result);
    }
    const quant = ['/quant/diversification-mc','/quant/portfolio-optimize','/quant/regime-hurst','/quant/market-stability'].includes(path);
    if(req.method==='POST' && quant) {
      sameOrigin(req);
      const raw=await body(req,100_000);
      const input=parseJson(raw);
      try {
        const response=await fetch('http://127.0.0.1:8175'+path,{method:'POST',headers:{'content-type':'application/json'},body:raw,signal:AbortSignal.timeout(30000)});
        if(response.ok) return send(res,response.status,await response.json());
        if(response.status>=400 && response.status<500) return send(res,response.status,{status:'invalid_input'});
      } catch { /* Use deterministic quantitative fallback. */ }
      const fallback=localService(path,input);
      return send(res,fallback ? 200 : 422,fallback ?? {status:'invalid_input'});
    }
    if (req.method === 'POST' && ['/api/fixtures/statement','/api/fixtures/decode'].includes(path)) {
      sameOrigin(req);
      const input = parseJson(await body(req));
      const result = path.endsWith('/decode') ? decodeFixture(input) : statementFixture(input);
      return send(res,result ? 200 : 422,result);
    }
    if(path.startsWith('/api/')){
      if(req.method!=='GET')sameOrigin(req);
      if (path === '/api/learning/assess' && req.method === 'POST') {
        await requireSession(req);
        requireJson(req);
        const result = await assessLearning(parseJson(await body(req,7000)),{apiKey:chatKey,groqKey:chatGroqKey});
        return send(res,200,result);
      }
      if (path === '/api/learning' && ['GET','PUT'].includes(req.method)) {
        const session = await requireSession(req);
        if (req.method === 'GET') return send(res,200,await learning.read(session));
        requireJson(req);
        const result = await learning.save(session,parseJson(await body(req,512_000)));
        return send(res,result.conflict ? 409 : 200,result);
      }
      if(req.method==='POST'&&path==='/api/auth/incident-operator'){
        requireOperator(req);
        return send(res,200,{authorized:true});
      }
      if(req.method==='GET'&&path==='/api/incidents'){
        requireOperator(req);
        return send(res,200,{alerts:incidentMonitor.list()});
      }
      if(req.method==='GET'&&path==='/api/health')return send(res,200,{ok:true,mode:'fictional-local',modeLabel:'Demonstração local',origin:'local-demo:core-server'});
      if(req.method==='GET'&&path==='/api/chain/status')return send(res,200,await service.chainStatus());
      if(req.method==='POST'&&path==='/api/auth/start'){const result=await service.startLogin(parseJson(await body(req)).email);return send(res,200,result)}
      if(req.method==='POST'&&path==='/api/auth/verify'){
        const input=parseJson(await body(req));const result=await service.verifyLogin(input.challengeId,input.code,input.publicKey);
        const secure=publicOrigin?'; Secure':'';
        return send(res,200,{profile:result.profile},{'Set-Cookie':`damlu_demo=${result.token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400${secure}`});
      }
      if(req.method==='POST'&&path==='/api/auth/logout'){
        await service.logout(cookieToken(req));
        const secure=publicOrigin?'; Secure':'';
        return send(res,200,{ok:true},{'Set-Cookie':'damlu_demo=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0'+secure});
      }
      if(req.method==='GET'&&path==='/api/session'){
        const session=await requireSession(req);
        return send(res,200,{profile:{
          email:session.email,
          walletId:session.walletId,
          role:session.role,
          ...(session.portfolioIds?.length?{portfolioIds:session.portfolioIds}:{}),
          ...(session.reviewDomains?.length?{reviewDomains:session.reviewDomains}:{})
        }});
      }
      if(req.method==='GET'&&path==='/api/advisor/portfolio'){
        const session=await requireSession(req);
        return send(res,200,await service.getAdvisorPortfolio(session,{
          investorId:url.searchParams.get('investorId')||undefined,
          period:url.searchParams.get('period')||undefined
        }));
      }
      if(req.method==='POST'&&path==='/api/advisor/query'){
        const session=await requireSession(req);
        const input=parseJson(await body(req));
        return send(res,200,await service.getAdvisorPortfolio(session,{
          investorId:input.investorId,
          question:input.question,
          period:input.period
        }));
      }
      if (req.method === 'GET' && path === '/api/succession') {
        return send(res, 200, await succession.overview(await requireSession(req)));
      }
      const successionMatch = path.match(/^\/api\/succession\/([a-z]+)\/([a-z]+)$/);
      if (req.method === 'POST' && successionMatch) {
        const session = await requireSession(req);
        const [, family, action] = successionMatch;
        const result = await succession.act(session, family, action, parseJson(await body(req, 12_000)), req.headers['idempotency-key']);
        return send(res, 200, { scenario: result });
      }
      if(req.method==='POST'&&path==='/api/auth/compliance-demo'){
        requireJson(req);
        const input = parseJson(await body(req,2000));
        if (!object(input) || Object.keys(input).length !== 1 || !Object.hasOwn(input,'profile'))
          throw httpError(422,'Perfil fictício inválido.');
        const {identity,cookies} = await openComplianceDemo(req,service,input.profile,Boolean(publicOrigin));
        return send(res,200,{profile:identity},{'Set-Cookie':cookies});
      }
      if(req.method==='GET'&&path==='/api/reviews/session'){
        const session = await reviewSession(req);
        return send(res,200,{profile:{walletId:session.walletId,role:session.role,
          demoProfile:session.demoProfile,reviewDomains:session.reviewDomains}});
      }
      if(req.method==='GET'&&path==='/api/reviews'){
        const session=await reviewSession(req);
        return send(res,200,{reviews:await service.listReviewCases(session,{domain:url.searchParams.get('domain')||undefined})});
      }
      if(req.method==='POST'&&path==='/api/reviews'){
        const session=await reviewSession(req);
        requireJson(req);
        const input=complianceReviewInput(reviewInput(req,parseJson(await body(req,12_000))));
        const review=await service.createReviewCase(session,{...input,idempotencyKey:req.headers['idempotency-key']});
        return send(res,201,{review});
      }
      const reviewMatch=path.match(/^\/api\/reviews\/([0-9a-f-]+)(?:\/(decide))?$/);
      if(reviewMatch){
        const session=await reviewSession(req);const [,id,action]=reviewMatch;
        if(req.method==='GET'&&!action)return send(res,200,{review:await service.getReviewCase(session,id)});
        if(req.method==='POST'&&action==='decide'){
          requireJson(req);
          const input=reviewInput(req,parseJson(await body(req,8000)),true);
          const result=await service.decideReviewCase(session,id,{...input,idempotencyKey:req.headers['idempotency-key']});
          return send(res,200,result);
        }
      }
      if(req.method==='GET'&&path==='/api/orders'){const session=await requireSession(req);return send(res,200,{orders:await service.listOrders(session)})}
      if(req.method==='POST'&&path==='/api/orders'){
        const session=await requireSession(req);const input=parseJson(await body(req));const order=await service.createOrder(session,input.amountBRL,req.headers['idempotency-key'],{kind:input.kind});return send(res,201,{order});
      }
      if(req.method==='POST'&&path==='/api/orders/reconcile-pending'){
        const session=await requireSession(req);
        return send(res,200,await service.reconcilePending(session));
      }
      const match=path.match(/^\/api\/orders\/([0-9a-f-]+)(?:\/(demo-confirm|reconcile))?$/);
      if(match){const session=await requireSession(req);const [,id,action]=match;
        if(req.method==='GET'&&!action)return send(res,200,{order:await service.getOrder(session,id)});
        if(req.method==='POST'&&action==='demo-confirm'){const input=parseJson(await body(req));const order=await service.confirmDemoPayment(session,id,input.scenario||'confirmed',input.consent);return send(res,200,{order})}
        if(req.method==='POST'&&action==='reconcile')return send(res,200,{order:await service.reconcile(session,id)});
      }
      if(req.method==='POST'&&path==='/api/webhooks/pix'){
        const raw=await body(req);const result=await service.receiveWebhook(raw,req.headers['x-demo-timestamp'],req.headers['x-demo-signature']);
        return send(res,200,{orderId:result.order.id,status:result.order.status,duplicate:result.duplicate,origin:result.order.origin,protocol:result.order.protocol});
      }
      if(req.method==='GET'&&path==='/api/redemptions'){
        const session=await requireSession(req);
        return send(res,200,{redemptions:await service.listRedemptions(session)});
      }
      const redemptionMatch=path.match(/^\/api\/redemptions\/([0-9a-f-]+)$/);
      if(redemptionMatch&&req.method==='GET'){
        const session=await requireSession(req);
        return send(res,200,{redemption:await service.getRedemption(session,redemptionMatch[1])});
      }
      if(req.method==='POST'&&path==='/api/redemptions/prepare'){
        const session=await requireSession(req);const input=parseJson(await body(req));const intent=await service.prepareRedemption(session,input.orderId,input.shares,{applyLockup:true});return send(res,201,{intent});
      }
      if(req.method==='POST'&&path==='/api/redemptions/confirm'){
        const session=await requireSession(req);const input=parseJson(await body(req));const redemption=await service.confirmRedemption(session,input.intentId,input.signature);return send(res,200,{redemption});
      }
      return send(res,404,{code:'NOT_FOUND',message:'Rota não encontrada.'});
    }
    if(req.method!=='GET'&&req.method!=='HEAD')return send(res,405,{code:'METHOD_NOT_ALLOWED',message:'Método não permitido.'});
    const file=resolve(dist,'.'+(path==='/'?'/index.html':decodeURIComponent(path)));
    if(relative(dist,file).startsWith('..')||!file.startsWith(dist))return send(res,403,{code:'FORBIDDEN',message:'Acesso negado.'});
    let content;try{content=await readFile(file)}catch{return send(res,404,{code:'NOT_FOUND',message:'Arquivo não encontrado.'})}
    res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream','Cache-Control':file.endsWith('index.html')?'no-cache':'public, max-age=60'});
    res.end(req.method==='HEAD'?undefined:content);
  }catch(error){
    const status=error.status||500;
    if(status>=500 && !audit)console.error(JSON.stringify({event:'http_error',requestId,status}));
    send(res,status,{
      code:error.code||(status===500?'INTERNAL_ERROR':'REQUEST_ERROR'),
      message:status===500?'Falha interna.':error.message,
      ...(error.protocolStatus?{status:error.protocolStatus}:{}),
      ...(error.reason?{reason:error.reason}:{}),
      ...(error.nextAction?{nextAction:error.nextAction,recovery:error.nextAction}:{}),
      ...(error.currentState?{currentState:error.currentState}:{}),
      ...(error.version!==undefined?{version:error.version}:{}),
      ...(error.remainingDays?{remainingDays:error.remainingDays}:{})
    });
  }
};
const server=createServer(handler);
server.listen(port,'127.0.0.1',()=>console.log(`Damlu local: http://127.0.0.1:${server.address().port}/`));
