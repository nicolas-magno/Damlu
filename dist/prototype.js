// Regras locais para demonstração. Nenhuma função autoriza uma operação real.
export function validateOnboarding(data) {
  const missing=[];
  if (!String(data.name||'').trim()) missing.push('name');
  if (!String(data.country||'').trim()) missing.push('country');
  if (data.address!==true) missing.push('address');
  if (!String(data.source||'').trim()) missing.push('source');
  return {readyForHumanReview:missing.length===0,missing,decision:'human_required'};
}

export function projectTokenEvents(events) {
  let balance=0,pending=0;const seen=new Set();
  for(const event of events){if(!event?.id||seen.has(event.id))continue;seen.add(event.id);if(!event.final){pending++;continue}if(!Number.isInteger(event.shares)||event.shares<0)throw new RangeError('invalid shares');if(event.type==='mint'||event.type==='transfer-in')balance+=event.shares;else if(event.type==='burn'||event.type==='transfer-out')balance-=event.shares;else throw new RangeError('invalid event type');if(balance<0)throw new RangeError('negative projected balance')}
  return {balance,pending,processed:seen.size};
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
  const percentages=Array.isArray(data.beneficiaries)?data.beneficiaries:[];
  const percentagesValid=percentages.length>0&&percentages.every(n=>Number.isInteger(n)&&n>=0&&n<=100)&&percentages.reduce((a,b)=>a+b,0)===100;
  const guardiansValid=new Set(data.guardians||[]).size>=2;
  const canExecute=percentagesValid&&guardiansValid&&data.humanApproved===true&&data.disputed!==true;
  return {canExecute,percentagesValid,guardiansValid,humanApproved:data.humanApproved===true,disputed:data.disputed===true};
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
  const found=POLICY[lang].find(([pattern])=>pattern.test(q));
  return found?{kind:'answer',text:found[1],source:found[2]}:insufficient;
}

const PAYMENT_TRANSITIONS={idle:{start:'pending'},pending:{confirm:'confirmed',reject:'rejected'},confirmed:{receipt:'receipt'},rejected:{restart:'pending'},receipt:{restart:'pending'}};
export function nextPaymentState(current,event){const next=PAYMENT_TRANSITIONS[current]?.[event];if(!next)throw new RangeError('invalid payment transition');return next}

export function canTransfer(data){const reasons=[];if(data.sellerEligible!==true)reasons.push('seller');if(data.buyerEligible!==true)reasons.push('buyer');if(data.lockupExpired!==true)reasons.push('lockup');if(data.buyerJurisdictionAllowed!==true)reasons.push('jurisdiction');if(!Number.isInteger(data.buyerAfterShares)||!Number.isInteger(data.concentrationLimit)||data.buyerAfterShares>data.concentrationLimit)reasons.push('concentration');if(!Number.isInteger(data.shares)||data.shares<=0||!Number.isInteger(data.balance)||data.balance<data.shares)reasons.push('balance');return{allowed:reasons.length===0,reasons}}

const DEMO_CHANNELS=new Set(['demo.damlu.local','demo-001']);
export function verifyChannel(value){const identifier=String(value||'').trim().toLowerCase();return{status:DEMO_CHANNELS.has(identifier)?'known':'unknown',registry:'local-demo-v1'}}
