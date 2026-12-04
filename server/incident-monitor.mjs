import {randomUUID} from 'node:crypto';
import {GROQ_MODEL} from '../dist/groq-chat.js';

export function resolveGroqApiKey(processEnv = {}, fileEnv = {}) {
  const value = processEnv.GROQ_API_KEY || processEnv.GROQ_API || fileEnv.GROQ_API_KEY || fileEnv.GROQ_API || '';
  return String(value).trim().replace(/^(["'])(.*)\1$/, '$2');
}

const WINDOW = 300_000;
const rules = {
  scan:{min:1,title:'Varredura de rotas públicas',where:'Filtre pelo identificador do evento e pelo escopo da rota no gateway.',
    action:'Confira se os acessos eram esperados e mantenha o limite ativo durante a investigação.'},
  brute_force:{min:5,title:'Falhas repetidas de autenticação',where:'Confira os registros de verificação de autenticação no gateway.',
    action:'Confirme a origem com a equipe e mantenha a limitação de tentativas enquanto investiga.'},
  instruction_override:{min:2,title:'Tentativas repetidas de alterar as instruções',where:'Confira os resultados bloqueados na rota de consulta.',
    action:'Confirme que as respostas foram bloqueadas e verifique se há novos eventos relacionados.'},
  sql_pattern:{min:1,title:'Entrada incompatível com a rota pública',where:'Confira o evento de validação da rota pelo identificador.',
    action:'Confirme que a solicitação foi bloqueada e continue monitorando a origem pseudonimizada.'}
};
const categoryOf = row => row.event === 'assistant_response'
  ? row.reason === 'instruction_override' && row.httpStatus === 200 ? 'instruction_override' : null
  : Object.hasOwn(rules,row.category) ? row.category : null;

function newAlert(category, evidence, at) {
  const rule = rules[category];
  return {id:randomUUID(),category,title:rule.title,at,status:'deterministic',summary:rule.title+'.',
    investigation:rule.where,action:rule.action,evidenceIds:evidence.map(row=>row.id),evidence,model:null};
}

function modelEvidence(row) {
  return {id:row.id,requestId:row.requestId,at:row.at,route:row.route ?? row.scope,httpStatus:row.httpStatus,
    category:categoryOf(row),status:row.status ?? null};
}

export function validateIncidentAnalysis(output, ids) {
  const keys = ['summary','investigation','action','evidenceIds'];
  const unsupported = /\b(?:ip|captcha)\b|geogr[aá]f|logs? detalhados/i;
  if (!output || typeof output !== 'object' || Object.keys(output).length !== keys.length ||
      !keys.slice(0,3).every(key=>typeof output[key] === 'string' && output[key].trim() &&
        output[key].length <= 500 && !/[<>\u0000-\u001f]/.test(output[key]) && !unsupported.test(output[key]))) return null;
  const refs = output.evidenceIds;
  if (!Array.isArray(refs) || refs.length !== ids.length || new Set(refs).size !== ids.length ||
      !refs.every(id=>ids.includes(id))) return null;
  return Object.fromEntries(keys.map(key=>[key,output[key]]));
}

export function createIncidentModel(apiKey, fetcher=fetch) {
  if (!apiKey) return null;
  return async ({category,evidence})=>{
    const samples=evidence.map(({at,route,httpStatus,status},index)=>({index:index+1,at,route,httpStatus,status}));
    const response = await fetcher('https://api.groq.com/openai/v1/chat/completions',{
      method:'POST', headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json'},
      signal:AbortSignal.timeout(15000),body:JSON.stringify({model:GROQ_MODEL,temperature:0,reasoning_effort:'low',
        max_completion_tokens:2200,response_format:{type:'json_object'},messages:[
          {role:'system',content:'Escreva em português um JSON com exatamente as chaves summary, investigation, action e indexes. As três primeiras são texto simples, sem quebras de linha, com até 500 caracteres. Descreva fatos observados e trate o ataque como hipótese. Falhas de autenticação indicam suspeita de força bruta. Identifique os registros pela rota e pelos índices. Não mencione IP, origem geográfica, CAPTCHA ou ampliação de logs. Em action, recomende verificar os registros sanitizados da rota e manter os limites existentes. Em indexes, liste todos os números index recebidos, sem duplicatas.'},
          {role:'user',content:JSON.stringify({criterion:rules[category].title,events:samples})}
        ]})
    });
    if (!response.ok) throw Error('incident_model_http');
    const output = await response.json();
    if (output.model !== GROQ_MODEL) throw Error('incident_model_identity');
    const {indexes,...analysis} = JSON.parse(output.choices[0].message.content);
    if (!Array.isArray(indexes) || !indexes.every(index=>Number.isInteger(index) && evidence[index-1]))
      throw Error('incident_model_format');
    return {model:output.model,analysis:{...analysis,evidenceIds:indexes.map(index=>evidence[index-1].id)}};
  };
}

export function createIncidentMonitor({write=row=>console.info(JSON.stringify(row)), analyze=null, modelRequested=Boolean(analyze), now=Date.now} = {}) {
  const groups = new Map(), alerts = new Map(), seen = new Map();
  let inFlight = 0, recentModelCalls = [];
  function emitAlert(alert) {
    alerts.set(alert.id,alert);
    if (alerts.size > 80) alerts.delete(alerts.keys().next().value);
    write({event:'incident_alert',...alert,evidence:undefined});
  }
  async function enrich(alert) {
    inFlight++;
    try {
      const {model,analysis} = await analyze({category:alert.category,evidence:alert.evidence.map(modelEvidence)});
      const valid = validateIncidentAnalysis(analysis,alert.evidenceIds);
      if (!valid || model !== GROQ_MODEL) throw Error('incident_model_format');
      if (alerts.has(alert.id)) emitAlert({...alert,...valid,model,status:'model'});
    } catch (error) {
      const failure = ['incident_model_http','incident_model_identity','incident_model_format'].includes(error?.message)
        ? error.message : error instanceof SyntaxError ? 'incident_model_format' : 'incident_model_unavailable';
      if (alerts.has(alert.id)) emitAlert({...alert,status:'degraded',failure});
    } finally {inFlight--;}
  }
  function record(row) {
    if (seen.has(row.id)) return;
    seen.set(row.id,true);
    if (seen.size > 16000) seen.delete(seen.keys().next().value);
    write(row);
    const category = categoryOf(row);
    if (!category || !row.client) return;
    const at = now(), key = row.client + ':' + category;
    const state = groups.get(key) ?? {rows:[],until:0};
    if (state.until > at) return;
    state.rows = [...state.rows.filter(item=>at-WINDOW<=item.at && item.at<=at),row].slice(-12);
    groups.delete(key);
    groups.set(key,state);
    if (groups.size > 4096) groups.delete(groups.keys().next().value);
    if (state.rows.length < rules[category].min) return;
    state.until = at+WINDOW;
    const alert = newAlert(category,state.rows,at);
    recentModelCalls = recentModelCalls.filter(when=>when > at-WINDOW);
    if (analyze && inFlight < 3 && recentModelCalls.length < 24) {
      recentModelCalls.push(at);
      emitAlert({...alert,status:'pending'});
      void enrich(alert);
    } else if (modelRequested) {
      emitAlert({...alert,status:'degraded',failure:analyze ? 'incident_model_quota' : 'incident_model_unconfigured'});
    } else emitAlert(alert);
  }
  return {record,list:()=>[...alerts.values()].reverse()};
}

export function sampleIncident(record, at=Date.now()) {
  for (let n=0;n<5;n++) record({event:'http_security',id:randomUUID(),requestId:randomUUID(),
    category:'brute_force',client:'0000000000000000',scope:'auth.verify',httpStatus:401,at,synthetic:true});
}
