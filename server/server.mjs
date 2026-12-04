import {createServer} from 'node:http';
import {readFile,appendFile} from 'node:fs/promises';
import {resolve,relative,extname} from 'node:path';
import {randomBytes} from 'node:crypto';
import {PaymentService} from './payment-service.mjs';
import {SuccessionService} from './succession-service.mjs';
import {complianceSessionToken, openComplianceDemo, complianceReviewInput} from './compliance-reviews.mjs';
import {localService} from './local-services.mjs';

import {decodeFixture, statementFixture} from './assistant-tools.mjs';
import {answerLinaChat,resolveGroqApiKey} from './lina-chat.mjs';
import {createHttpSecurity} from './http-security.mjs';
import {createAssistantProxy, createSecurityLogger} from './compliance-observability.mjs';

const root=resolve(import.meta.dirname,'..');
const dist=resolve(root,'dist');
const envText=await readFile(resolve(root,'.env'),'utf8').catch(()=> '');
const env=Object.fromEntries(envText.split(/\r?\n/).map(line=>line.match(/^([A-Z][A-Z0-9_]*)=(.*)$/)).filter(Boolean).map(match=>[match[1],match[2].trim()]));
let webhookSecret=process.env.PIX_WEBHOOK_SECRET||env.PIX_WEBHOOK_SECRET;
if(!webhookSecret){webhookSecret=randomBytes(32).toString('hex');await appendFile(resolve(root,'.env'),`\nPIX_WEBHOOK_SECRET=${webhookSecret}\n`)}
const service=new PaymentService({file:process.env.DAMLU_DATA_FILE||resolve(root,'data/payments.json'),webhookSecret});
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
const logSecurity=createSecurityLogger();
function positiveSetting(name,fallback){
  const value=Number(process.env[name]??fallback);
  if(!Number.isSafeInteger(value)||value<1)throw new Error(`${name} deve ser inteiro positivo.`);
  return value;
}
const security=createHttpSecurity({trustedProxy:process.env.DAMLU_TRUSTED_PROXY_IP,emit:logSecurity,
  apiLimit:positiveSetting('DAMLU_API_RATE_LIMIT',90),windowMs:positiveSetting('DAMLU_API_RATE_WINDOW_MS',60_000)});
const proxyKey=process.env.DAMLU_ASSISTANT_PROXY_KEY;
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.webp':'image/webp','.glb':'model/gltf-binary','.wasm':'application/wasm','.md':'text/markdown; charset=utf-8'};
function sendJson(res,status,data,headers={}){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...headers});res.end(JSON.stringify(data))}
async function body(req,limit=40_000){let text='';for await(const chunk of req){text+=chunk;if(text.length>limit)throw Object.assign(new Error('Corpo muito grande.'),{status:413})}return text}
function parseJson(raw){try{return raw?JSON.parse(raw):{}}catch{throw Object.assign(new Error('JSON inválido.'),{status:400})}}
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
const handler=async(req,res)=>{
  let send = sendJson;
  try{
    const url=new URL(req.url,`http://${req.headers.host||'127.0.0.1'}`);const path=url.pathname;
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options','DENY');
    const gate = security.inspect(req,url);
    if (gate.retryAfter) return send(res,429,path==='/v1/assistant/turn'
      ? {status:'rate_limited',claims:[],sources:[],abstention:'Aguarde antes de tentar novamente.'}
      : {code:'RATE_LIMITED',message:'Aguarde antes de tentar novamente.'},{'Retry-After':String(gate.retryAfter)});
    res.once('finish',()=>security.record(gate,res.statusCode));
    const assistant = req.method === 'POST' && path === '/v1/assistant/turn'
      ? createAssistantProxy({ ...gate, proxyKey, emit:logSecurity }) : null;
    if (assistant) send = assistant.wrap(sendJson);
    const fetch = assistant?.fetch ?? globalThis.fetch;
    const quant = ['/quant/diversification-mc','/quant/portfolio-optimize','/quant/regime-hurst','/quant/market-stability'].includes(path);
    if (req.method === 'POST' && path === '/api/chat') {
      sameOrigin(req);
      const input = parseJson(await body(req, 10_000));
      return send(res, 200, await answerLinaChat(input, { apiKey: resolveGroqApiKey(process.env, env) }));
    }
    if (req.method === 'POST' && (quant || path === '/v1/assistant/turn')) {
      sameOrigin(req);
      const raw = await body(req,quant ? 100_000 : 40_000);
      const input = parseJson(raw);
      try {
        const response = await fetch((quant ? 'http://127.0.0.1:8175' : `http://127.0.0.1:${assistantPort}`) + path, {method:'POST', headers:{'content-type':'application/json'}, body:raw, signal:AbortSignal.timeout(quant ? 30000 : 8000)});
        if (response.status===429 && path==='/v1/assistant/turn') return send(res,429,
          {status:'rate_limited',claims:[],sources:[],abstention:'Aguarde antes de tentar novamente.'},
          {'Retry-After':response.headers.get('retry-after')||'60'});
        if (response.ok) return send(res, response.status, await response.json());
        if (response.status >= 400 && response.status < 500) return send(res, response.status, {status:'invalid_input'});
      } catch {
        // The deterministic Node implementation is always available.
      }
      const fallback = localService(path, input);
      return send(res, fallback ? 200 : 422, fallback ?? {status:'invalid_input'});
    }
    if (req.method === 'POST' && ['/api/fixtures/statement','/api/fixtures/decode'].includes(path)) {
      sameOrigin(req);
      const input = parseJson(await body(req));
      const result = path.endsWith('/decode') ? decodeFixture(input) : statementFixture(input);
      return send(res,result ? 200 : 422,result);
    }
    if(path.startsWith('/api/')){
      if(req.method!=='GET')sameOrigin(req);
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
        const input = parseJson(await body(req));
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
        const input=complianceReviewInput(parseJson(await body(req)));
        const review=await service.createReviewCase(session,{...input,idempotencyKey:req.headers['idempotency-key']});
        return send(res,201,{review});
      }
      const reviewMatch=path.match(/^\/api\/reviews\/([0-9a-f-]+)(?:\/(decide))?$/);
      if(reviewMatch){
        const session=await reviewSession(req);const [,id,action]=reviewMatch;
        if(req.method==='GET'&&!action)return send(res,200,{review:await service.getReviewCase(session,id)});
        if(req.method==='POST'&&action==='decide'){
          const input=parseJson(await body(req));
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
    if(status>=500)console.error(error);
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
