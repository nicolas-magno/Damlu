import {createServer} from 'node:http';
import {readFile,appendFile} from 'node:fs/promises';
import {resolve,relative,extname} from 'node:path';
import {randomBytes} from 'node:crypto';
import {createRateLimiter, classifyRequest, createIncidentTriage} from './security.mjs';
import {answerPolicy} from '../dist/prototype.js';
import {PaymentService, SESSION_MAX_AGE_SECONDS} from './payment-service.mjs';

import {decodeFixture, statementFixture} from './assistant-tools.mjs';

const root=resolve(import.meta.dirname,'..');
const dist=resolve(root,'dist');
const envText=await readFile(resolve(root,'.env'),'utf8').catch(()=> '');
const env=Object.fromEntries(envText.split(/\r?\n/).map(line=>line.match(/^([A-Z][A-Z0-9_]*)=(.*)$/)).filter(Boolean).map(match=>[match[1],match[2].trim()]));
let webhookSecret=process.env.PIX_WEBHOOK_SECRET||env.PIX_WEBHOOK_SECRET;
if(!webhookSecret){webhookSecret=randomBytes(32).toString('hex');await appendFile(resolve(root,'.env'),`\nPIX_WEBHOOK_SECRET=${webhookSecret}\n`)}
const service=new PaymentService({file:process.env.DAMLU_DATA_FILE||resolve(root,'data/payments.json'),webhookSecret});
const port=Number(process.env.PORT||4173);
const assistantPort=Number(process.env.DAMLU_ASSISTANT_PORT||8174);
const publicOrigin=process.env.DAMLU_PUBLIC_ORIGIN||env.DAMLU_PUBLIC_ORIGIN;
if(publicOrigin){
  const url=new URL(publicOrigin);
  if(url.protocol!=='https:'||url.origin!==publicOrigin)throw new Error('DAMLU_PUBLIC_ORIGIN deve ser uma origem HTTPS sem barra final.');
}
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.webp':'image/webp','.glb':'model/gltf-binary','.wasm':'application/wasm','.md':'text/markdown; charset=utf-8'};
function send(res,status,data,headers={}){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...headers});res.end(JSON.stringify(data))}
async function body(req,limit=40_000){let text='';for await(const chunk of req){text+=chunk;if(text.length>limit)throw Object.assign(new Error('Corpo muito grande.'),{status:413})}return text}
function parseJson(raw){try{return raw?JSON.parse(raw):{}}catch{throw Object.assign(new Error('JSON inválido.'),{status:400})}}
const cookieToken=req=>req.headers.cookie?.split(';').map(x=>x.trim()).find(x=>x.startsWith('damlu_demo='))?.slice(11)||'';
async function requireSession(req){const session=await service.session(cookieToken(req));if(!session)throw Object.assign(new Error('Entre na demonstração.'),{status:401});return session}
function sameOrigin(req){if(!req.headers.origin)return;const expected=publicOrigin||`http://${req.headers.host}`;if(req.headers.origin!==expected)throw Object.assign(new Error('Origem não permitida.'),{status:403})}
const log = record => console.log(JSON.stringify(record));
const triage = createIncidentTriage({emit:log});
function positiveIntegerSetting(name, fallback) {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isSafeInteger(value) || value < 1) throw new Error(`${name} deve ser um inteiro positivo.`);
  return value;
}
const requestLimit = createRateLimiter({
  limit:positiveIntegerSetting('DAMLU_API_RATE_LIMIT',90),
  windowMs:positiveIntegerSetting('DAMLU_API_RATE_WINDOW_MS',60_000)
});
const staticLimit = createRateLimiter({limit:240});
const loginLimit = createRateLimiter({limit:8});
const assistantLimit = createRateLimiter({limit:24});
function rateLimited(res, retryAfter, reason) {
  log({event:'request_blocked', status:429, reason});
  triage({status:429});
  return send(res,429,{status:'rate_limited', claims:[], sources:[], abstention:'Aguarde antes de tentar novamente.'},{'Retry-After':String(retryAfter)});
}

function policyFallback(input) {
  if (input?.screen !== 'compliance' || typeof input.question !== 'string' ||
      !input.question.trim() || input.question.length > 500) return null;
  const fallback = answerPolicy(input.question, input.locale);
  const dated = input.asOf !== undefined || /\b\d{4}-\d{2}-\d{2}\b/.test(input.question);
  const answer = dated && fallback.kind !== 'injection_attempt'
    ? {kind:'insufficient', text:input.locale === 'en' ? 'Historical evidence is unavailable.' : 'A evidência com a vigência solicitada está indisponível.'}
    : fallback;
  const status = answer.kind === 'answer' ? 'ok' : answer.kind === 'injection_attempt' ? answer.kind : 'insufficient_evidence';
  const sources = answer.sources ?? [];
  log({event:'assistant_response', service:'js_fallback', status, sources});
  triage({status});
  return {status, sources, claims: status === 'ok' ? [answer.text] : [],
    abstention: status === 'ok' ? '' : answer.text};
}

const handler=async(req,res)=>{
  try{
    const url=new URL(req.url,`http://${req.headers.host||'127.0.0.1'}`);const path=url.pathname;
    const quant = ['/quant/diversification-mc','/quant/portfolio-optimize','/quant/regime-hurst','/quant/market-stability'].includes(path);
    const assistant = path === '/v1/assistant/turn';
    const probe = classifyRequest(path, (path.startsWith('/api/') || assistant) ? [...url.searchParams.values()].join(' ') : '');
    if (probe) return rateLimited(res,60,probe);
    const ip = req.socket.remoteAddress ?? 'unknown';
    if ((path.startsWith('/api/') && path !== '/api/health') || assistant || quant) {
      const login = req.method === 'POST' && ['/api/auth/start','/api/auth/verify'].includes(path);
      const globalRetry = requestLimit(ip);
      if (globalRetry) return rateLimited(res,globalRetry,'request_limit');
      const routeRetry = login ? loginLimit(ip) : assistant ? assistantLimit(ip) : 0;
      if (routeRetry) return rateLimited(res,routeRetry,login ? 'brute_force' : 'assistant_limit');
    } else if (path !== '/api/health') {
      const retry = staticLimit(ip);
      if (retry) return rateLimited(res,retry,'static_limit');
    }
    if (req.method === 'POST' && (quant || path === '/v1/assistant/turn')) {
      sameOrigin(req);
      const raw = await body(req,quant ? 100_000 : 40_000);
      try {
        const response = await fetch((quant ? 'http://127.0.0.1:8175' : 'http://127.0.0.1:' + assistantPort) + path, {method:'POST', headers:{'content-type':'application/json'}, body:raw, signal:AbortSignal.timeout(quant ? 30000 : 8000)});
        if (response.status === 429) return rateLimited(res, Number(response.headers.get('retry-after')) || 60, 'upstream_limit');
        if (response.status < 500) return send(res,response.status,response.ok ? await response.json() : {status:'unavailable'});
      } catch {}
      if (assistant) {
        const fallback = policyFallback(parseJson(raw));
        if (fallback) return send(res,200,fallback);
      }
      return send(res,503,{status:'unavailable'});
    }
    if (req.method === 'POST' && ['/api/fixtures/statement','/api/fixtures/decode'].includes(path)) {
      sameOrigin(req);
      const input = parseJson(await body(req));
      const result = path.endsWith('/decode') ? decodeFixture(input) : statementFixture(input);
      return send(res,result ? 200 : 422,result);
    }
    if(path.startsWith('/api/')){
      if(req.method!=='GET')sameOrigin(req);
      if(req.method==='GET'&&path==='/api/health')return send(res,200,{ok:true,mode:'fictional-local'});
      if(req.method==='POST'&&path==='/api/auth/start'){const result=await service.startLogin(parseJson(await body(req)).email);return send(res,200,result)}
      if(req.method==='POST'&&path==='/api/auth/verify'){
        const input=parseJson(await body(req));const result=await service.verifyLogin(input.challengeId,input.code,input.publicKey);
        const secure=publicOrigin?'; Secure':'';
        return send(res,200,{profile:result.profile},{'Set-Cookie':`damlu_demo=${result.token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_MAX_AGE_SECONDS}${secure}`});
      }
      if(req.method==='POST'&&path==='/api/auth/logout'){
        await service.logout(cookieToken(req));
        const secure=publicOrigin?'; Secure':'';
        return send(res,200,{ok:true},{'Set-Cookie':'damlu_demo=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0'+secure});
      }
      if(req.method==='GET'&&path==='/api/session'){
        const session=await requireSession(req);return send(res,200,{profile:{email:session.email,walletId:session.walletId}});
      }
      if(req.method==='GET'&&path==='/api/orders'){const session=await requireSession(req);return send(res,200,{orders:await service.listOrders(session)})}
      if(req.method==='POST'&&path==='/api/orders'){
        const session=await requireSession(req);const input=parseJson(await body(req));const order=await service.createOrder(session,input.amountBRL,req.headers['idempotency-key'],{kind:input.kind});return send(res,201,{order});
      }
      const match=path.match(/^\/api\/orders\/([0-9a-f-]+)(?:\/(demo-confirm|reconcile))?$/);
      if(match){const session=await requireSession(req);const [,id,action]=match;
        if(req.method==='GET'&&!action)return send(res,200,{order:await service.getOrder(session,id)});
        if(req.method==='POST'&&action==='demo-confirm'){const input=parseJson(await body(req));const order=await service.confirmDemoPayment(session,id,input.scenario||'confirmed',input.consent);return send(res,200,{order})}
        if(req.method==='POST'&&action==='reconcile')return send(res,200,{order:await service.reconcile(session,id)});
      }
      if(req.method==='POST'&&path==='/api/webhooks/pix'){
        const raw=await body(req);const result=await service.receiveWebhook(raw,req.headers['x-demo-timestamp'],req.headers['x-demo-signature']);return send(res,200,{orderId:result.order.id,status:result.order.status,duplicate:result.duplicate});
      }
      if(req.method==='GET'&&path==='/api/redemptions'){
        const session=await requireSession(req);
        return send(res,200,{redemptions:await service.listRedemptions(session)});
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
  }catch(error){const status=error.status||500;if(status>=500)console.error(error);send(res,status,{code:status===500?'INTERNAL_ERROR':'REQUEST_ERROR',message:status===500?'Falha interna.':error.message,...error.remainingDays ? {remainingDays:error.remainingDays} : {}})}
};
const server = createServer(handler);
server.listen(port,'127.0.0.1',()=>console.log(`Damlu local: http://127.0.0.1:${server.address().port}/`));
