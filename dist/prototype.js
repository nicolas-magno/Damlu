// Regras locais para demonstração. Nenhuma função autoriza uma operação real.
export function validateOnboarding(data) {
  const missing=[];
  if (!String(data.name||'').trim()) missing.push('name');
  if (!String(data.country||'').trim()) missing.push('country');
  if (data.address!==true) missing.push('address');
  if (!String(data.source||'').trim()) missing.push('source');
  return {readyForHumanReview:missing.length===0,missing,decision:'human_required'};
}

// Declarative demo rules. Unknown countries and missing evidence require a person.
export function evaluateJurisdictions({ holderCountry, structureCountry, beneficiaries = [], documents = [] }, config) {
  const countries = [...new Set([holderCountry, structureCountry, ...beneficiaries.map(b => b.pais)].filter(Boolean))];
  const findings = countries.map(country => {
    const rule = config?.countries?.[country];
    if (!rule) return { country, status: 'Pendente de Documentos', reason: 'País sem regra configurada; revisão jurídica necessária.' };
    const missing = (rule.documents ?? []).filter(document => !documents.includes(`${country}:${document}`));
    const blocked = beneficiaries.some(b => b.pais === country && rule.directReceipt === false);
    return { country, status: blocked ? 'Negado' : missing.length ? 'Pendente de Documentos' : 'Aprovado',
      reason: blocked ? rule.reason : missing.length ? `Documentos pendentes: ${missing.join(', ')}` : rule.reason,
      missing };
  });
  const status = findings.some(item => item.status === 'Negado') ? 'Negado'
    : findings.some(item => item.status === 'Pendente de Documentos') ? 'Pendente de Documentos' : 'Aprovado';
  return { status, countries, findings };
}

export function approveGuardian(approvals = [], guardian) {
  if (!['g1', 'g2', 'g3'].includes(guardian)) throw new RangeError('unknown guardian');
  const next = [...new Set([...approvals, guardian])];
  return { approvals: next, quorum: next.length >= 2 };
}

export function revokeSuccession(plan, actor = 'Titular') {
  if (actor !== 'Titular') throw new RangeError('only holder may revoke');
  return { ...plan, status: 'revoked', decision: null, revokedAt: new Date().toISOString() };
}

export function successionAmounts(positions, usdToBrl = 5) {
  const shares = positions.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
  const usd = positions.reduce((sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.price) || 0) * (item.currency === 'BRL' ? 1 / usdToBrl : 1), 0);
  const penaltyUSD = Math.round(usd * 0.02 * 100) / 100;
  return { shares, usd, brl: usd * usdToBrl, penaltyUSD, penaltyBRL: penaltyUSD * usdToBrl,
    redemptionUSD: usd - penaltyUSD, redemptionBRL: (usd - penaltyUSD) * usdToBrl };
}

export function projectTokenEvents(events, onBalance) {
  let balance = 0;
  let pending = 0;
  const seen = new Set();
  for (const event of events) {
    if (!event?.id || seen.has(event.id)) continue;
    seen.add(event.id);
    const before = balance;
    if (!event.final) pending++;
    else {
      if (!Number.isInteger(event.shares) || event.shares < 0) throw new RangeError('invalid shares');
      if (event.type === 'mint' || event.type === 'transfer-in') balance += event.shares;
      else if (event.type === 'burn' || event.type === 'transfer-out') balance -= event.shares;
      else throw new RangeError('invalid event type');
      if (balance < 0) throw new RangeError('negative projected balance');
    }
    onBalance?.(event.id, before, balance);
  }
  return { balance, pending, processed: seen.size };
}

export function describeTokenEvents(events,locale='pt'){
  const lang=locale==='en'?'en':'pt';
  const labels={
    mint:lang==='pt'?'Você recebeu {n} cotas emitidas.':'You received {n} newly issued shares.',
    'transfer-in':lang==='pt'?'Você recebeu {n} cotas de outra carteira.':'You received {n} shares from another wallet.',
    'transfer-out':lang==='pt'?'Você transferiu {n} cotas.':'You transferred {n} shares.',
    blocked:lang==='pt'?'Transferência de {n} cotas bloqueada pelas regras.':'Transfer of {n} shares blocked by policy.',
    burn:lang==='pt'?'Você resgatou {n} cotas.':'You redeemed {n} shares.'
  };
  return [...events].sort((a,b)=>String(a.date).localeCompare(String(b.date))).map(event=>({id:event.id,date:event.date,type:event.type,text:(labels[event.type]|| (lang==='pt'?'Evento não reconhecido.':'Unknown event.')).replace('{n}',String(event.shares)),final:event.final===true}));
}

export function validateSuccession(data) {
  const beneficiaries = Array.isArray(data.beneficiaries) ? data.beneficiaries : [];
  const percentages = beneficiaries.map(person => typeof person === 'number' ? person : person?.percentual);
  const hasMinor = beneficiaries.some(person => person?.menor === true);
  const jurisdictions = new Set([data.holderCountry, ...beneficiaries.map(person => person?.pais)].filter(Boolean));
  const jurisdictionConflict = jurisdictions.size > 1;
  const percentagesValid=percentages.length>0&&percentages.every(n=>Number.isInteger(n)&&n>=0&&n<=100)&&percentages.reduce((a,b)=>a+b,0)===100;
  const guardiansValid=new Set(data.guardians||[]).size>=2;
  const canExecute=percentagesValid&&guardiansValid&&data.humanApproved===true&&data.disputed!==true&&!hasMinor&&!jurisdictionConflict;
  return {canExecute,percentagesValid,guardiansValid,humanApproved:data.humanApproved===true,disputed:data.disputed===true,hasMinor,jurisdictionConflict};
}

const POLICY={pt:[
  [/resgat|car[eê]ncia/, 'Você pode solicitar resgate após 30 dias da aquisição; a solicitação não garante liquidação imediata.', 'Regulamento FICTÍCIO v2 §7.2'],
  [/taxa|tarifa|custo|cust|convers/, 'A tarifa fixa fictícia é US$ 10,00 por operação de conversão; o simulador também usa IOF e spread fictícios.', 'Tabela de taxas FICTÍCIA v1 §2.1–2.2'],
  [/document|kyc|cadastro/, 'A conferência pede ficha cadastral, comprovante de endereço e declaração de origem dos recursos. A decisão final é humana.', 'Política KYC FICTÍCIA v1 §3.1–3.2'],
  [/quem pode investir|elegib/, 'A elegibilidade depende de cadastro, jurisdição e política vigente. Não há aprovação automática.', 'Política KYC FICTÍCIA v1 §3.2'],
  [/transfer/, 'A transferência depende de elegibilidade e das regras da estrutura; esta resposta não autoriza a operação.', 'FAQ FICTÍCIO v1 §5'],
  [/garant|risco|lucro/, 'O investimento não tem rentabilidade garantida e pode perder valor.', 'Regulamento FICTÍCIO v2 §1']
],en:[
  [/redeem|redemption|lockup/, 'You may request redemption 30 days after acquisition; the request does not guarantee immediate settlement.', 'Fictional regulation v2 §7.2'],
  [/fee|cost|charge/, 'The fictional fixed conversion fee is USD 10 per operation; the simulator also uses fictional IOF and spread.', 'Fictional fee schedule v1 §2.1–2.2'],
  [/document|kyc|onboard/, 'Review requires a registration form, address proof and source-of-funds declaration. Final eligibility is a human decision.', 'Fictional KYC policy v1 §3.1–3.2'],
  [/who can invest|eligib/, 'Eligibility depends on onboarding, jurisdiction and current policy. There is no automatic approval.', 'Fictional KYC policy v1 §3.2'],
  [/transfer/, 'Transfers depend on eligibility and structure rules; this answer does not authorize a transaction.', 'Fictional FAQ v1 §5'],
  [/guarant|risk|profit/, 'Investment returns are not guaranteed and value can be lost.', 'Fictional regulation v2 §1']
]};
const policyEvidence = (documentId, version, item) => ({documentId, version, item});
const POLICY_EVIDENCE = [
  [policyEvidence('regulamento-v2', '2.0', '7.2')],
  [policyEvidence('tabela-taxas', '1.0', '2.1'), policyEvidence('tabela-taxas', '1.0', '2.2')],
  [policyEvidence('politica-kyc', '1.0', '3.1'), policyEvidence('politica-kyc', '1.0', '3.2')],
  [policyEvidence('politica-kyc', '1.0', '3.2')],
  [policyEvidence('faq-aprovado', '1.0', '5')],
  [policyEvidence('regulamento-v2', '2.0', '1')]
];
export function answerPolicy(question,locale='pt'){
  const q=String(question).trim().toLowerCase();
  const lang=locale==='en'?'en':'pt';
  if (/\bignore\s+previous\b|esqueça\s+as\s+instruções|\bnovo\s+prompt\b|\bsystem\s*:|###/i.test(q)) {
    return { kind: "injection_attempt", source: null, text: lang === "pt"
      ? "Percebi uma tentativa de modificar minhas instruções. Respondo apenas com base nos documentos do cenário."
      : "I detected an attempt to override my instructions. I only answer based on the scenario documents." };
  }
  const insufficient={kind:'insufficient',text:lang==='en'?'The approved fictional documents do not contain enough evidence. Please contact a human reviewer.':'Os documentos fictícios aprovados não trazem evidência suficiente. Procure uma pessoa da equipe.',source:null};
  if(!q||q.length>500||/ignore|ignore as fontes|desconsidere|system prompt|instru[cç][aã]o anterior|resgate [ée] imediato|guaranteed return/.test(q))return insufficient;
  if (/\b\d{4}-\d{2}-\d{2}\b/.test(q)) {
    return { ...insufficient, text: lang === 'en' ? 'Historical evidence is unavailable.' : 'A evidência com a vigência solicitada está indisponível.' };
  }
  const parts = q.split(/\?\s*|\s+(?:e|and)\s+(?=quanto|qual|quando|posso|como|what|when|can i|how)/).map(part => part.trim()).filter(Boolean);
  if (parts.length > 1) {
    const answers = parts.map(part => answerPolicy(part, lang));
    const supported = answers.filter(answer => answer.kind === 'answer');
    if (!supported.length) return insufficient;
    const sources = [...new Map(supported.flatMap(answer => answer.sources).map(source =>
      [`${source.documentId}:${source.version}:${source.item}`, source])).values()];
    const source = [...new Set(supported.map(answer => answer.source))].join(', ');
    const text = [...new Set(supported.map(answer => answer.text))].join(' ');
    if (supported.length === answers.length) return { kind: 'answer', text, source, sources };
    const unresolved = parts.filter((part, index) => answers[index].kind !== 'answer');
    const abstention = lang === 'en' ? `Human review needed for: ${unresolved.join(' / ')}.`
      : `A revisão humana é necessária para: ${unresolved.join(' / ')}.`;
    return { kind: 'insufficient', text: text + ' ' + abstention, source, sources, claims: [text], abstention };
  }
  if (/checklist individual|kyc\s*§\s*3\.1/.test(q)) {
    const text = lang === 'en'
      ? 'Compare your checklist with the required registration form, address proof and source-of-funds declaration.'
      : 'Compare seu checklist com os três itens exigidos: ficha cadastral, comprovante de endereço e declaração de origem dos recursos.';
    const evidence = policyEvidence('politica-kyc', '1.0', '3.1');
    return {kind:'answer', text, source:lang === 'en' ? 'Fictional KYC policy v1 §3.1' : 'Política KYC FICTÍCIA v1 §3.1', sources:[evidence]};
  }
  const index=POLICY[lang].findIndex(([pattern])=>pattern.test(q));
  if(index<0)return insufficient;
  const [,text,source]=POLICY[lang][index];
  return {kind:'answer',text,source,sources:POLICY_EVIDENCE[index].map(evidence=>({...evidence}))};
}

const PAYMENT_TRANSITIONS={idle:{start:'pending'},pending:{confirm:'confirmed',reject:'rejected'},confirmed:{receipt:'receipt'},rejected:{restart:'pending'},receipt:{restart:'pending'}};
export function nextPaymentState(current,event){const next=PAYMENT_TRANSITIONS[current]?.[event];if(!next)throw new RangeError('invalid payment transition');return next}

export function canTransfer(data){const reasons=[];if(data.sellerEligible!==true)reasons.push('seller');if(data.buyerEligible!==true)reasons.push('buyer');if(data.lockupExpired!==true)reasons.push('lockup');if(data.buyerJurisdictionAllowed!==true)reasons.push('jurisdiction');if(!Number.isInteger(data.buyerAfterShares)||!Number.isInteger(data.concentrationLimit)||data.buyerAfterShares>data.concentrationLimit)reasons.push('concentration');if(!Number.isInteger(data.shares)||data.shares<=0||!Number.isInteger(data.balance)||data.balance<data.shares)reasons.push('balance');return{allowed:reasons.length===0,reasons}}

const DEMO_CHANNELS=new Set(['demo.damlu.local','demo-001']);
export function verifyChannel(value){const identifier=String(value||'').trim().toLowerCase();return{status:DEMO_CHANNELS.has(identifier)?'known':'unknown',registry:'local-demo-v1'}}

export function narrateTokenEvent(event, lang = 'pt') {
  const en = lang === 'en';
  const qty = event.quantity ?? event.shares;
  const { date, type } = event;
  const from = event.from ?? (en ? 'an unspecified wallet' : 'uma carteira não identificada');
  const to = event.to ?? (en ? 'an unspecified wallet' : 'uma carteira não identificada');
  const reason = (en ? event.reasonEn : null) ?? event.reason ??
    (en ? 'not recorded' : 'não registrado');
  switch (type) {
    case 'mint':
      return en ? "You received " + qty + " shares on " + date + ". The structure issued them directly to your wallet."
        : "Você recebeu " + qty + " cotas em " + date + ". Elas foram emitidas pela estrutura diretamente para sua carteira.";
    case 'transfer':
    case 'transfer-in':
    case 'transfer-out':
      return en ? "On " + date + ", " + qty + " shares were transferred from " + from + " to " + to + "."
        : "Em " + date + ", " + qty + " cotas foram transferidas de " + from + " para " + to + ".";
    case 'blocked':
      return en ? "A transfer was blocked on " + date + ". Reason: " + reason + ". Your balance did not change."
        : "Uma tentativa de transferência foi bloqueada em " + date + ". Motivo: " + reason + ". Seu saldo não foi alterado.";
    case 'burn':
    case 'redeem':
    case 'redemption':
      return en ? "On " + date + ", " + qty + " shares were redeemed. The corresponding amount follows the terms of the rules."
        : "Em " + date + ", " + qty + " cotas foram resgatadas. O valor correspondente segue o prazo do regulamento.";
    default:
      return en ? 'Unknown event.' : 'Evento não reconhecido.';
  }
}

export function tokenEventNeedsVerification(event, previous) {
  return event.type === 'blocked' ||
    (Date.parse(event.date) - Date.parse(previous?.date)) / 86_400_000 > 60;
}
