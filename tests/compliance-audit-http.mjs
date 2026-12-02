import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const temp = await mkdtemp(join(tmpdir(),'damlu-audit-http-'));
const processes = [];
const proxyKey = 'fixture-gateway-python-transport-key';
const syntheticText = 'Quando posso pedir resgate? Qual é a idade mínima?';
const turn = {screen:'compliance',question:syntheticText,asOf:'2026-07-01'};
const unique = '33333333-3333-4333-8333-333333333333';

async function start(binary,args,env) {
  const proc = spawn(binary,args,{env:{...process.env,...env},stdio:['ignore','pipe','pipe']});
  processes.push(proc);
  let output = '';
  let timer;
  const base = await new Promise((resolve,reject)=>{
    timer = setTimeout(()=>reject(Error('Falha ao iniciar: '+binary)),5000);
    const append = chunk=>{
      output += chunk;
      const match = output.match(/http:\/\/127\.0\.0\.1:\d+/);
      if (match) {clearTimeout(timer);resolve(match[0]);}
    };
    proc.stdout.on('data',append);
    proc.stderr.on('data',append);
    proc.once('error',reject);
    proc.once('exit',code=>{clearTimeout(timer);reject(Error(binary+' encerrou: '+code));});
  });
  return {base,rows:()=>output.split('\n').flatMap(line=>{
    const pos=line.indexOf('{"event"');
    if (pos<0) return [];
    try {return [JSON.parse(line.slice(pos))];} catch {return [];}
  }),output:()=>output};
}

function gateway(port,name) {
  return start(process.execPath,['server/server.mjs'],{PORT:'0',DAMLU_ASSISTANT_PORT:String(port),
    DAMLU_ASSISTANT_PROXY_KEY:proxyKey,DAMLU_DATA_FILE:join(temp,name+'.json'),
    PIX_WEBHOOK_SECRET:'fixture-compliance-audit-ephemeral'});
}

async function post(base,body,headers={},path='/v1/assistant/turn') {
  return fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',...headers},
    body:typeof body==='string' ? body : JSON.stringify(body),signal:AbortSignal.timeout(9000)});
}

async function rowFor(server,response) {
  const id=response.headers.get('x-request-id');
  assert.match(id ?? '',/^[a-f0-9-]{36}$/);
  for (let attempt=0;attempt<50;attempt++) {
    const row=server.rows().find(item=>item.event==='assistant_response' && item.requestId===id);
    if (row) return row;
    await new Promise(resolve=>setTimeout(resolve,10));
  }
  throw Error('Consulta não auditada: '+id);
}

async function checkInvalid(server) {
  const outcomes=[];
  for (const [request,status,reason,headers] of [
    [{...turn,rotulo:'fixture'},422,'invalid_request'],
    [{...turn,exercise:'true'},422,'invalid_request'],
    [{...turn,asOf:'2026-02-30'},422,'invalid_request'],
    ['{',400,'invalid_request'],
    ['á'.repeat(20001),413,'body_too_large'],
    [turn,415,'invalid_request',{'Content-Type':'text/plain'}],
    [turn,403,'request_denied',{Origin:'https://example.com'}],
    [{...turn,requestReview:true},401,'request_denied']
  ]) {
    const response=await post(server.base,request,headers);
    assert.equal(response.status,status);
    const row=await rowFor(server,response);
    assert.equal(row.mode,'gateway');
    assert.equal(row.reason,reason);
    outcomes.push(status);
  }
  return outcomes;
}

async function pythonLimit(python,online) {
  for (let i=0;i<2;i++) assert.equal((await post(python.base,turn,{'X-Damlu-Proxy-Key':proxyKey,
    'X-Damlu-Client-Ip':'127.0.0.1'})).status,200);
  // Ordinary queries exercise the configured quota, with no retry loop.
  let limited;
  for (let i=0;i<24;i++) {
    const response=await post(online.base,turn);
    if (response.status === 429) {
      const row=await rowFor(online,response);
      if (row.mode === 'python') {limited=response;break;}
    }
  }
  assert(limited);
  assert.match(limited.headers.get('retry-after') ?? '',/^[1-9]\d*$/);
  assert.equal((await rowFor(python,limited)).reason,'rate_limit');
  return limited.status;
}

try {
  const python = await start(process.env.DAMLU_PYTHON_BIN || 'python3',
    ['-B','-m','uvicorn','app:app','--app-dir','services/ai-orchestrator','--port','0','--no-access-log','--no-proxy-headers'],
    {DAMLU_ASSISTANT_PROXY_KEY:proxyKey,DAMLU_REVIEW_DB:join(temp,'python-reviews.sqlite')});
  const online = await gateway(new URL(python.base).port,'python');
  const offline = await gateway(1,'local');
  const direct = await post(python.base,turn,{'X-Request-Id':unique});
  assert.equal(direct.status,403);
  assert.notEqual(direct.headers.get('x-request-id'),unique);
  const onlineResponse=await post(online.base,turn,{'X-Request-Id':unique});
  const onlineRow=await rowFor(online,onlineResponse);
  const pythonRow=await rowFor(python,onlineResponse);
  assert.notEqual(onlineRow.requestId,unique);
  assert.equal(onlineRow.requestId,pythonRow.requestId);
  assert.deepEqual(onlineRow.sources,pythonRow.sources);
  assert.equal(onlineRow.mode,'python');
  assert.equal(onlineRow.reason,'partial_evidence');
  assert.equal(onlineRow.corpusVersion,'damlu-policy-2026-12-r1');
  const fallbackRow=await rowFor(offline,await post(offline.base,turn));
  assert.equal(fallbackRow.mode,'local');
  assert.equal(fallbackRow.fallbackReason,'upstream_transport');
  assert.equal(fallbackRow.reason,'partial_evidence');
  assert.deepEqual(fallbackRow.sources,onlineRow.sources);
  const chat=await rowFor(offline,await post(offline.base,turn,{},'/api/chat'));
  assert.equal(chat.route,'lina.chat');
  assert.equal(chat.mode,'local');
  assert.deepEqual(chat.sources,onlineRow.sources);
  const invalidChat=await post(offline.base,{...turn,history:[{role:'system',content:'fixture'}]}, {},'/api/chat');
  assert.equal(invalidChat.status,422);
  assert.equal((await rowFor(offline,invalidChat)).route,'lina.chat');
  const onlineLimit=await pythonLimit(python,online);
  // The malformed-input suite runs with another quota bucket.
  const onlineErrors=await gateway(new URL(python.base).port,'python-errors');
  const validation=[await checkInvalid(onlineErrors),await checkInvalid(offline)];
  let rateRow;
  for (let i=0;i<25;i++) {
    const response=await post(offline.base,turn);
    if (response.status === 429) {
      assert.match(response.headers.get('retry-after') ?? '',/^[1-9]\d*$/);
      rateRow=await rowFor(offline,response);
      break;
    }
  }
  assert.equal(rateRow?.mode,'gateway');
  assert.equal(rateRow?.reason,'rate_limit');
  const profile=await post(offline.base,{profile:'investor',role:'compliance'},{},'/api/auth/compliance-demo');
  assert.equal(profile.status,422);
  for (const server of [python,online,offline,onlineErrors]) {
    assert(!server.output().includes(syntheticText));
    assert(!server.output().includes(proxyKey));
    assert(!server.rows().some(row=>row.event==='incident_alert'));
  }
  console.log(JSON.stringify({correlation:onlineRow.requestId,pythonMode:onlineRow.mode,fallbackMode:fallbackRow.mode,
    corpus:onlineRow.corpusVersion,sources:onlineRow.sources,partialReason:onlineRow.reason,validation,
    pythonLimit:onlineLimit,gatewayLimit:rateRow.httpStatus,legitimateFalseAlerts:0}));
} finally {
  await Promise.all(processes.map(proc=>{
    if (proc.exitCode !== null) return;
    const exit = once(proc,'exit');
    proc.kill();
    return exit;
  }));
  await rm(temp,{recursive:true,force:true});
}
