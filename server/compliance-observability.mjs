import { compareKycChecklist } from '../dist/kyc-checklist.js';
import { answerPolicy } from '../dist/prototype.js';

const sourceLabels = [
  [/regulamento|regulation/i, 'regulamento-v'],
  [/tabela|fee schedule/i, 'tabela-taxas'],
  [/kyc/i, 'politica-kyc'],
  [/faq/i, 'faq-aprovado']
];
export function localComplianceTurn({ question, locale, kycChecklist, asOf }) {
  if (typeof question !== 'string' || !question.trim() || question.length > 500 || !['pt','en'].includes(locale ?? 'pt')) return null;
  const answer = answerPolicy(question, locale);
  if (asOf !== undefined || /\b\d{4}-\d{2}-\d{2}\b/.test(question)) return {mode:'local',status:'insufficient_evidence',
    claims:[],sources:[],abstention:locale==='en'?'Historical evidence is unavailable.':'A evidência com a vigência solicitada está indisponível.'};
  if (kycChecklist !== undefined && answer.kind !== 'injection_attempt') {
    const comparison = compareKycChecklist(kycChecklist, locale);
    return comparison && { ...comparison, mode:'local' };
  }
  const parsed = answer.source?.match(/^(.*?) v(\d+) §(.+)$/);
  const label = parsed && sourceLabels.find(([pattern]) => pattern.test(parsed[1]))?.[1];
  const sources = label ? [{ documentId: label.endsWith('-v') ? label + parsed[2] : label,
    version: parsed[2] + '.0', item: parsed[3] }] : [];
  return { mode: 'local', status: { answer:'ok', injection_attempt:'injection_blocked', insufficient:'insufficient_evidence' }[answer.kind],
    claims: answer.claims ?? (answer.kind === 'answer' ? [answer.text] : []), sources:answer.sources ?? sources,
    abstention: answer.kind === 'answer' ? null : answer.abstention ?? answer.text };
}

function safeSources(items) {
  if (!Array.isArray(items)) return [];
  return items.slice(0, 12).flatMap(source => {
    if (typeof source?.documentId === 'string' && /^[a-z0-9-]{1,45}$/.test(source.documentId) &&
      typeof source.version === 'string' && /^\d+(?:\.\d+)*$/.test(source.version) &&
      typeof source.item === 'string' && /^[0-9.\u2013-]{1,30}$/.test(source.item)) {
      return [{ documentId: source.documentId, version: source.version, item: source.item }];
    }
    return [];
  });
}

export function assistantAudit(response, httpStatus, client, mode, at = Date.now()) {
  const status = ['ok','insufficient_evidence','human_review','injection_blocked'].includes(response?.status) ? response.status : 'unavailable';
  return { event:'assistant_response', at, client, mode, status, httpStatus, sources:safeSources(response?.sources) };
}

export function triageLogs(records, { now = Date.now(), windowMs = 300_000 } = {}) {
  const groups = new Map();
  for (const row of records) {
    if (!Number.isFinite(row?.at) || row.at < now - windowMs || row.at > now || !/^[a-f0-9]{16}$/.test(row.client)) continue;
    const count = groups.get(row.client) ?? { abstentions:0, injections:0, limits:0 };
    if (['insufficient_evidence','human_review'].includes(row.status)) count.abstentions++;
    if (row.status === 'injection_blocked') count.injections++;
    if (row.httpStatus === 429) count.limits++;
    groups.set(row.client, count);
  }
  const alerts = [];
  for (const [client, count] of groups) {
    const reasons = [];
    if (count.abstentions >= 3) reasons.push('abstenções repetidas');
    if (count.injections >= 2) reasons.push('tentativas repetidas de alterar instruções');
    if (count.limits >= 3) reasons.push('limites HTTP 429 recorrentes');
    if (reasons.length) alerts.push({ event:'incident_alert', at:now, client, ...count,
      message:'Revisar atividade recente: ' + reasons.join(', ') + '.' });
  }
  return alerts;
}

export function createSecurityLogger(write = row => console.info(JSON.stringify(row))) {
  const clients = new Map();
  return row => {
    write(row);
    const now = Date.now();
    const state = clients.get(row.client) ?? { records:[], alertedUntil:0 };
    clients.delete(row.client);
    clients.set(row.client,state);
    if (clients.size > 4096) clients.delete(clients.keys().next().value);
    if (state.alertedUntil > now || row.httpStatus !== 429 &&
        !['insufficient_evidence','human_review','injection_blocked'].includes(row.status)) return;
    state.records = [...state.records.filter(item => item.at >= now - 300_000),row].slice(-16);
    const [alert] = triageLogs(state.records,{now});
    if (alert) {
      state.alertedUntil = now + 300_000;
      write(alert);
    }
  };
}

// Observe the assistant proxy without coupling the policy fallback to the quantitative routes.
export function createAssistantProxy({ ip, client, proxyKey, emit }) {
  let input;
  let response;
  let unavailable = false;
  return {
    async fetch(url, options) {
      try { input = JSON.parse(options.body); } catch { input = null; }
      const headers = { ...options.headers };
      if (proxyKey) Object.assign(headers, {'x-damlu-proxy-key':proxyKey, 'x-damlu-client-ip':ip});
      try {
        response = await globalThis.fetch(url,{...options,headers});
        unavailable = response.status >= 500;
        return response;
      } catch (error) {
        unavailable = true;
        throw error;
      }
    },
    wrap(send) {
      return (res,status,data,headers = {}) => {
        const local = unavailable || status >= 500 || data?.mode === 'local';
        if (local && input?.screen === 'compliance') {
          const fallback = localComplianceTurn(input);
          status = fallback ? 200 : 422;
          data = fallback ?? {status:'invalid_input'};
        }
        if (status === 429) {
          const retry = response?.headers.get('retry-after');
          headers = {...headers,'Retry-After':retry && /^\d{1,5}$/.test(retry) ? retry : '60'};
        }
        emit(assistantAudit(data,status,client,local ? 'local' : 'upstream'));
        return send(res,status,data,headers);
      };
    }
  };
}
