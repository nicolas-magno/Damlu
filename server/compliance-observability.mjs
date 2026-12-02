import {randomUUID} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {POLICY_CORPUS} from '../dist/policy-engine.js';
export {localComplianceTurn} from './compliance-policy.mjs';

const assistantStatuses = new Set(['ok','insufficient_evidence','human_review','injection_blocked',
  'clarify','rate_limited','invalid_input','unavailable']);
const corpus = new Map(POLICY_CORPUS.documents.map(doc=>[doc.id,doc]));

function safeSources(items) {
  if (!Array.isArray(items)) return [];
  return items.slice(0,12).flatMap(source=>{
    if (typeof source?.sourceId === 'string' && /^[a-z0-9][a-z0-9.-]{0,69}$/i.test(source.sourceId)) {
      return [{sourceId:source.sourceId}];
    }
    const doc = corpus.get(source?.documentId);
    return doc && source.version === doc.version && Object.hasOwn(doc.clauses, source.item)
      ? [{documentId:doc.id,version:doc.version,item:source.item}] : [];
  });
}

function reasonFor(status, response, httpStatus) {
  if (httpStatus === 499) return 'connection_closed';
  if (httpStatus === 401 || httpStatus === 403) return 'request_denied';
  if (httpStatus === 413) return 'body_too_large';
  if (httpStatus >= 400 && httpStatus < 429) return 'invalid_request';
  if (httpStatus >= 500) return 'service_unavailable';
  if (status === 'insufficient_evidence') return response.claims?.length ? 'partial_evidence' : 'missing_evidence';
  return {human_review:'human_review',injection_blocked:'instruction_override',
    clarify:'clarification_required',rate_limited:'rate_limit',unavailable:'service_unavailable'}[status] ?? null;
}

export function assistantAudit(response, httpStatus, client, mode, at = Date.now(), details = {}) {
  const status = httpStatus === 429 ? 'rate_limited' : httpStatus >= 400 && httpStatus < 429 ? 'invalid_input'
    : assistantStatuses.has(response?.status) ? response.status : 'unavailable';
  const reason = reasonFor(status,response ?? {},httpStatus);
  return {event:'assistant_response',id:details.id ?? randomUUID(),requestId:details.requestId ?? randomUUID(),
    at, route:details.route ?? 'assistant.turn', client,mode,status,httpStatus,elapsedMs:details.elapsedMs ?? 0,
    reason,fallbackReason:details.fallbackReason ?? null,corpusVersion:response?.corpusVersion === POLICY_CORPUS.version ? POLICY_CORPUS.version : null,
    sources:safeSources(response?.sources)};
}

export function requestAudit(res, requestId, route, write) {
  const start = performance.now();
  res.setHeader('X-Damlu-Mode','gateway');
  let client, mode = 'gateway', result, fallbackReason, reported = false;
  const finish = status=>{
    if (reported) return;
    reported = true;
    write(assistantAudit(result,status,client,mode,Date.now(),
      {requestId,route,fallbackReason,elapsedMs:Math.round(performance.now()-start)}));
  };
  res.once('finish',()=>finish(res.statusCode));
  res.once('close',()=>finish(499));
  return {
    setClient(value) {client=value;},
    use(value,cause) {mode=value; fallbackReason=cause; res.setHeader('X-Damlu-Mode',value);},
    capture(data) {result=data;}
  };
}

export function assistantForwardHeaders({ip, proxyKey, requestId, actor}) {
  const headers = {'content-type':'application/json'};
  if (proxyKey) {
    Object.assign(headers,{'x-damlu-proxy-key':proxyKey,'x-damlu-client-ip':ip,'x-request-id':requestId});
    if (actor) headers['x-damlu-identity']=actor;
  }
  return headers;
}
