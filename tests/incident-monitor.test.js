import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {assistantAudit} from '../server/compliance-observability.mjs';
import {createIncidentMonitor,sampleIncident,validateIncidentAnalysis} from '../server/incident-monitor.mjs';
import {createHttpSecurity,sqlSignal} from '../server/http-security.mjs';
import {GROQ_MODEL} from '../dist/groq-chat.js';

const client='1'.repeat(16);
const seenAt=Date.now();

test('abstenções legítimas e uso normal acima da quota não viram incidentes',()=>{
  const log=[];
  const monitor=createIncidentMonitor({write:row=>log.push(row)});
  for (const status of ['ok','insufficient_evidence','insufficient_evidence','insufficient_evidence','clarify'])
    monitor.record(assistantAudit({status},200,client,'local',seenAt));
  const gate=createHttpSecurity({emit:monitor.record});
  const req={method:'POST',headers:{},socket:{remoteAddress:'127.0.0.1'}};
  const url=new URL('http://localhost/v1/assistant/turn');
  for (let i=0;i<27;i++) gate.inspect(req,url);
  assert.equal(log.filter(row=>row.category==='rate_limit').length,3);
  assert.equal(monitor.list().length,0);
});

test('cinco recusas de autenticação geram um alerta e evidência única',()=>{
  const monitor=createIncidentMonitor({write:()=>{}});
  const gate=createHttpSecurity({emit:monitor.record});
  const url=new URL('http://localhost/api/auth/verify');
  const req={method:'POST',headers:{},socket:{remoteAddress:'127.0.0.1'}};
  for (const status of [200,401,401,401,401,401,401]) gate.record(gate.inspect(req,url),status);
  const [alert,...duplicates]=monitor.list();
  assert.equal(alert.category,'brute_force');
  assert.equal(alert.evidence.length,5);
  assert.equal(new Set(alert.evidenceIds).size,5);
  assert.deepEqual(duplicates,[]);
});

test('agrupa bloqueios documentais e ignora reentrega do evento original',()=>{
  const monitor=createIncidentMonitor({write:()=>{}});
  const row=assistantAudit({status:'injection_blocked'},200,client,'local',seenAt);
  monitor.record(row);
  monitor.record(row);
  assert.equal(monitor.list().length,0);
  monitor.record({...row,id:randomUUID()});
  assert.equal(monitor.list()[0].category,'instruction_override');
});

test('sinal SQL isolado é um indicador de entrada e sinal benigno passa',()=>{
  assert.equal(sqlSignal('nome-da-tabela'),false);
  assert.equal(sqlSignal('UNION SELECT'),true);
  const monitor=createIncidentMonitor({write:()=>{}});
  const gate=createHttpSecurity({emit:monitor.record});
  const request={headers:{},socket:{remoteAddress:'127.0.0.1'}};
  const label=encodeURIComponent('UNION SELECT');
  const decision=gate.inspect(request,new URL('http://localhost/'+label));
  assert(decision.retryAfter>0);
  assert.equal(monitor.list()[0].category,'sql_pattern');
  assert(!JSON.stringify(monitor.list()).includes(label));
});

test('formato, tamanho e referências da triagem são verificados',()=>{
  const ids=['one','two'];
  const valid={summary:'Dois eventos.',investigation:'Confira a rota.',action:'Valide o limite.',evidenceIds:ids};
  assert.deepEqual(validateIncidentAnalysis(valid,ids),valid);
  assert.equal(validateIncidentAnalysis({...valid,evidenceIds:['one','unknown']},ids),null);
  assert.equal(validateIncidentAnalysis({...valid,evidenceIds:['one','one']},ids),null);
  assert.equal(validateIncidentAnalysis({...valid,summary:'<b>marcação</b>'},ids),null);
  assert.equal(validateIncidentAnalysis({...valid,investigation:'Verifique o IP de origem.'},ids),null);
  assert.equal(validateIncidentAnalysis({...valid,action:'x'.repeat(501)},ids),null);
});

test('modelo recebe só metadados e falha preserva alerta por regras',async()=>{
  const results=[];
  const monitor=createIncidentMonitor({write:()=>{},analyze:async input=>{
    results.push(input);
    return {model:GROQ_MODEL,analysis:{summary:'Falhas de autenticação.',investigation:'Confira auth.verify.',
      action:'Confira a taxa de falhas.',evidenceIds:input.evidence.map(row=>row.id)}};
  }});
  sampleIncident(monitor.record);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(monitor.list()[0].status,'model');
  assert.deepEqual(Object.keys(results[0].evidence[0]).sort(),['at','category','httpStatus','id','requestId','route','status']);
  assert(!JSON.stringify(results).includes(client));
  const degraded=createIncidentMonitor({write:()=>{},analyze:async()=>{throw Error('provider unavailable');}});
  sampleIncident(degraded.record);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(degraded.list()[0].status,'degraded');
  assert.equal(degraded.list()[0].evidence.length,5);
});
