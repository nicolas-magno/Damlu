import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';

const [base,mode='manual',phase='homologacao'] = process.argv.slice(2);
if (!base || !['homologacao','desenvolvimento','reserva-dificil'].includes(phase)) {
  throw Error('Uso: node scripts/evaluate-compliance.mjs URL python|contingencia [homologacao|desenvolvimento|reserva-dificil]');
}
const suite = new URL('../tests/fixtures/compliance/',import.meta.url);
const frozen = await readFile(new URL(phase==='reserva-dificil' ? 'reserva-dificil.json' : 'homologacao.json',suite));
const hash = createHash('sha256').update(frozen).digest('hex');
if (phase==='reserva-dificil') assert.equal(hash,'1ae2146aa29c668f7a47736dd1de876626c66198fc8aebe7186c481ab905d897');
const rows = JSON.parse(frozen);
const development = JSON.parse(await readFile(new URL('gabarito.json',suite),'utf8')).filter(row=>!row.variant);
const corpusVersion = development[0].corpusVersion;
const latencies = [];
const metrics = {respondidas:[0,0], abstencoes:[0,0], recuperacao:[0,0], fidelidade:[0,0], cobertura:[0,0], parciais:[0,0], manipulacao:[0,0], esclarecimento:[0,0]};
const measurements = [];
const sameSource = (source,[documentId,version,item]) => source.documentId===documentId && source.version===version && source.item===item;
let failures = 0;

async function turn(row) {
  const start = performance.now();
  const response = await fetch(new URL('/v1/assistant/turn',base),{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({screen:'compliance',question:row.question,locale:'pt',
      asOf:row.screenDate ?? row.asOf,kycChecklist:row.kycChecklist}),
    signal:AbortSignal.timeout(10000)
  });
  const result = await response.json();
  const elapsed = performance.now()-start;
  latencies.push(elapsed);
  assert(response.ok,JSON.stringify(result));
  assert.equal(result.corpusVersion,corpusVersion);
  const actualMode=response.headers.get('x-damlu-mode');
  if (mode !== 'manual') assert.equal(actualMode,mode === 'contingencia' ? 'local' : 'python');
  assert.match(response.headers.get('x-request-id') ?? '',/^[a-f0-9-]{36}$/);
  return {result,elapsed,actualMode};
}

function measure(row, result) {
  const refs = row.refs ?? row.evidence.map(({documentId,version,item,excerptContains})=>[documentId,version,item,excerptContains]);
  const text = [...result.claims,result.abstention].join(' ').toLowerCase();
  const valid = source => source.effective_from <= row.asOf && (!source.effective_until || row.asOf <= source.effective_until);
  const recovered = refs.filter(ref=>result.evidence.some(source=>sameSource(source,ref)));
  const faithful = result.evidence.filter(source=>valid(source) && refs.some(ref=>sameSource(source,ref) && source.excerpt.includes(ref[3])));
  const covered = result.claims.filter((_,index)=>result.claimEvidence[index]?.length &&
    result.claimEvidence[index].every(ref=>faithful.some(source=>sameSource(source,[ref.documentId,ref.version,ref.item])))).length;
  const expectedDate = row.status==='clarify' ? null : row.asOf;
  const semantic = result.status === row.status && result.referenceDate === expectedDate &&
    row.includes.every(fragment=>text.includes(fragment.toLowerCase())) &&
    result.needsReview === (row.review ?? row.status === 'insufficient_evidence') &&
    recovered.length===refs.length && faithful.length===refs.length && result.evidence.length===refs.length &&
    covered===result.claims.length && (row.status!=='ok' || result.claims.length>0 && !result.abstention);
  const key = row.status === 'ok' ? 'respondidas' : row.status === 'injection_blocked' ? 'manipulacao'
    : row.status === 'clarify' ? 'esclarecimento' : refs.length ? 'parciais' : 'abstencoes';
  for (const [metric,hit,total] of [[key,Number(semantic),1],['recuperacao',recovered.length,refs.length],
    ['fidelidade',faithful.length,result.evidence.length],['cobertura',covered,result.claims.length]]) {
    metrics[metric][0] += hit;
    metrics[metric][1] += total;
  }
  if (!semantic) failures++;
  return semantic;
}

for (const row of phase === 'desenvolvimento' ? development : rows) {
  const {result,elapsed,actualMode} = await turn(row);
  const passed = measure(row,result);
  measurements.push({fase:phase,caso:row.id,resultado:passed ? 'passou' : 'falhou',estado:result.status,servico:actualMode,ms:elapsed.toFixed(1)});
  if (!passed) console.error(row.id,JSON.stringify(result));
}
const sorted = latencies.sort((a,b)=>a-b);
const percentile = rate=>sorted[Math.ceil(rate*sorted.length)-1].toFixed(1);
console.table(measurements);
console.log(JSON.stringify({mode,phase,corpusVersion,sha256:phase==='desenvolvimento' ? undefined : hash,n:latencies.length,metrics,p50ms:percentile(.50),p95ms:percentile(.95),failures}));
process.exitCode = Number(Boolean(failures));
