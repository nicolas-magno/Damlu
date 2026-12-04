import {randomBytes} from 'node:crypto';
import {localComplianceTurn} from './compliance-policy.mjs';

const cookie = (req, name) => req.headers.cookie?.split(';').map(value=>value.trim())
  .find(value=>value.startsWith(name+'='))?.slice(name.length+1);
const scope = (value, name, seconds, secure) =>
  `${name}=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${seconds}${secure ? '; Secure' : ''}`;

export function complianceSessionToken(req) {
  return req.headers['x-damlu-review'] === 'compliance' ? cookie(req,'damlu_policy_session') : undefined;
}

export async function openComplianceDemo(req, service, profile, secure) {
  const prior = cookie(req,'damlu_policy_group');
  const group = /^[a-f0-9]{48}$/.test(prior ?? '') ? prior : randomBytes(24).toString('hex');
  const {token, profile:identity} = await service.startComplianceDemo(group,profile);
  return {identity, cookies:[
    scope(group,'damlu_policy_group',30*86400,secure),
    scope(token,'damlu_policy_session',86400,secure)
  ]};
}

export function complianceReviewInput(input) {
  if (!input?.policyTurn) return input;
  const {question,asOf} = input.policyTurn;
  const answer = localComplianceTurn({question,asOf,locale:'pt'});
  if (!answer?.needsReview) {
    throw Object.assign(new Error('Consulte a pergunta novamente para confirmar a pendência.'),{status:422});
  }
  return {domain:'compliance', ruleVersion:answer.corpusVersion, summary:{
    question:question.trim(),
    pending:answer.abstention,
    referenceDate:answer.referenceDate,
    sources:answer.sources.map(s=>`${s.documentId}@${s.version} §${s.item}`)
  }};
}
