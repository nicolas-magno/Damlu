const encode = bytes => btoa(String.fromCharCode(...bytes)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
const utf8 = value => new TextEncoder().encode(value);
const digest = async value => encode(new Uint8Array(await crypto.subtle.digest('SHA-256', utf8(value))));

export function classifyDocument(name) {
  const value = String(name).toLowerCase();
  if (/cnh|rg|identidade|identity/.test(value)) return 'RG/CNH';
  if (/renda|salario|income|holerite/.test(value)) return 'Comprovante de Renda';
  if (/resid|endere|address|conta/.test(value)) return 'Comprovante de Residência';
  return 'Documento não classificado';
}

export function simulatedOcr(kind, data) {
  if (kind === 'RG/CNH') return { nome: data.name || 'Pessoa Exemplo' };
  if (kind === 'Comprovante de Residência') return { endereco: `CEP ${data.cep || '01001-000'}, Brasil` };
  if (kind === 'Comprovante de Renda') return { renda: 'R$ 5.000,00 (exemplo)' };
  return {};
}

export function searchVault(question, documents) {
  const q = String(question).toLowerCase();
  const field = /endere|address|resid/.test(q) ? 'endereco' : /renda|sal[aá]rio|income/.test(q) ? 'renda' : /nome|identidade/.test(q) ? 'nome' : null;
  const found = documents.find(doc => doc.confirmed && field && doc.fields?.[field]);
  return found ? `${found.fields[field]} — ${found.kind}` : 'Nenhum documento confirmado responde a essa pergunta.';
}

export function analystOpinion(data, publicSources = []) {
  const hit = publicSources.find(entry => entry.name?.toLowerCase() === String(data.name).toLowerCase());
  return hit ? { recommendation: 'Revisão humana prioritária', reason: `${hit.source}: ${hit.note}` }
    : { recommendation: 'Encaminhar à revisão humana', reason: 'Sem correspondência nas fontes fictícias consultadas. Conferir identidade, residência e origem dos recursos.' };
}

// RFC 9901 disclosure digest and holder-selected disclosures. Demo has no trusted issuer signature.
export async function createSelectiveCredential({ adult, residentBR }) {
  const disclosures = await Promise.all([['maioridade_18', adult], ['residencia_Brasil', residentBR]].map(async ([key, value]) => {
    const disclosure = encode(utf8(JSON.stringify([crypto.randomUUID(), key, Boolean(value)])));
    return { key, disclosure, digest: await digest(disclosure) };
  }));
  const payload = { _sd_alg: 'sha-256', _sd: disclosures.map(item => item.digest), iss: 'damlu-demo-untrusted', vct: 'damlu.demo/eligibility' };
  return { payload, disclosures, presentation: `${encode(utf8(JSON.stringify({ alg: 'none', typ: 'dc+sd-jwt' })))}.${encode(utf8(JSON.stringify(payload)))}.~${disclosures.map(item => item.disclosure).join('~')}~` };
}

export async function verifySelectiveCredential(credential) {
  const values = {};
  for (const item of credential.disclosures) {
    if (!credential.payload._sd.includes(await digest(item.disclosure))) return { valid: false, values: {} };
    const decoded = JSON.parse(atob(item.disclosure.replace(/-/g, '+').replace(/_/g, '/')));
    values[decoded[1]] = decoded[2];
  }
  return { valid: values.maioridade_18 === true && values.residencia_Brasil === true, values, trustedIssuer: false };
}
