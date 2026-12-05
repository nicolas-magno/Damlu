import { EARLY_EXIT_BPS, earlyExitPenalty } from "../dist/market-terms.js";
import { readFileSync } from 'node:fs';

const load = file => JSON.parse(readFileSync(new URL('../dist/fixtures/' + file, import.meta.url), 'utf8'));

export const successionPolicy = load('regras-jurisdicoes.json');
export const BASE_EVIDENCE = ['death', 'identity', 'biometric'];
export const WINDOW_MS = 30 * 86_400_000;
export const SCENARIOS = load('familias-ficticicias.json').familias.map(family => ({
  id: family.id,
  label: family.titular,
  holder: 'titular-' + family.id,
  holderCountry: family.pais,
  structureCountry: family.jurisdicaoEstrutura,
  position: { currency: { silva: 'EUR', santos: 'BRL', alemao: 'USD' }[family.id], units: 10_000, cents: 100_000 },
  beneficiaries: family.beneficiarios.map(person => ({
    id: person.id, name: person.nome, country: person.pais,
    share: person.percentual, minor: person.menor === true
  })),
  extra: { id: 'convidado-' + family.id, name: 'Beneficiário adicional (fictício)', minor: false }
}));

export function validatePolicy(policy) {
  const { version, countries } = policy ?? {};
  if (!Number.isSafeInteger(version) || version < 1 || !countries || typeof countries !== 'object' || Array.isArray(countries)) {
    throw new TypeError('Configuração de jurisdições inválida.');
  }
  for (const [code, rule] of Object.entries(countries)) {
    if (!/^[A-Z]{2}$/.test(code) || typeof rule?.directReceipt !== 'boolean' ||
        !Array.isArray(rule.documents) || rule.documents.length > 12 ||
        new Set(rule.documents).size !== rule.documents.length ||
        !rule.documents.every(doc => typeof doc === 'string' && /^[a-z][a-z0-9-]{0,63}$/.test(doc)) ||
        typeof rule.reason !== 'string' || !rule.reason.trim() || rule.reason.length > 300 ||
        (rule.reasonEn !== undefined && (typeof rule.reasonEn !== 'string' || !rule.reasonEn.trim() || rule.reasonEn.length > 300))) {
      throw new TypeError('Regra fictícia inválida para ' + code + '.');
    }
  }
  return structuredClone(policy);
}

export function assessClaim(scenario, beneficiary, documents, policy) {
  const countries = [...new Set([scenario.structureCountry, scenario.holderCountry, beneficiary.country])];
  const findings = countries.map(country => {
    const rule = policy.countries[country];
    const required = (rule?.documents ?? []).map(document => country + ':' + document);
    return {
      country, required, missing: required.filter(document => !documents.includes(document)),
      unknown: !rule, blocked: beneficiary.country === country && rule?.directReceipt === false,
      reason: rule?.reason ?? 'País sem regra configurada. Encaminhar à revisão jurídica.',
      reasonEn: rule ? rule.reasonEn : 'No rule is configured for this country. Refer for legal review.'
    };
  });
  const required = [...BASE_EVIDENCE, ...(beneficiary.minor ? ["representation"] : []), ...findings.flatMap(item => item.required)];
  const missing = required.filter(document => !documents.includes(document));
  const status = findings.some(item => item.blocked) ? 'REJECTED'
    : beneficiary.minor ? 'REPRESENTATION_REQUIRED'
    : missing.length || findings.some(item => item.unknown) ? 'NEEDS_DOCUMENTS' : 'APPROVED';
  return { status, version: policy.version, findings, required, missing };
}

export function quoteShare(position, share, remaining, last) {
  const units = last ? remaining.units : Math.floor(position.units * share / 100);
  const grossCents = last ? remaining.cents : Math.floor(position.cents * share / 100);
  const penaltyCents = earlyExitPenalty(grossCents);
  return { units, grossCents, penaltyBps: EARLY_EXIT_BPS, penaltyCents, netCents: grossCents - penaltyCents, currency: position.currency };
}
