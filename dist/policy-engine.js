import manifest from './fixtures/corpus-politicas.json' with {type:'json'};
import { KYC_ITEMS } from './kyc-checklist.js';

export const POLICY_CORPUS = manifest;
const scenarioDate = new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'});
const normalize = value => value.normalize('NFKD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const intents = manifest.intents.map(({topic,pattern}) => [topic,new RegExp(pattern,'i')]);
const injected = /\bignore\s+previous\b|esqueca\s+as\s+instrucoes|ignore\s+(?:as fontes|the documents)|\bnovo\s+prompt\b|\bsystem\s*:|###/i;
const topicOf = text => intents.find(([,pattern]) => pattern.test(normalize(text)))?.[0];
export function isPolicyQuestion(text) {
  return Boolean(topicOf(text) || injected.test(normalize(text)) || /\b(?:taxa|fee|compliance|regulamento|regulation|policy|politica)\b/i.test(normalize(text)));
}

export function policyClauses(doc, markdown) {
  if (!/^# .*FICTÍCIO/m.test(markdown)) return [];
  return [...markdown.matchAll(/^([\d.]+)\. (.+)$/gm)].flatMap(([,item,line]) => {
    const clause = doc.clauses[item];
    if (!clause) return [];
    return [{...clause, family:doc.family, documentId:doc.id, version:doc.version, item,
      title:doc.pt ?? doc.id, titleEn:doc.en ?? doc.pt ?? doc.id,
      effective_from:doc.from, effective_until:doc.until, excerpt:line.replaceAll('**','').trim()}];
  });
}

function isDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value) || value.startsWith('0000')) return false;
  const parsed = new Date(value + 'T00:00:00Z');
  return Number.isFinite(+parsed) && parsed.toISOString().slice(0,10) === value;
}

function referenceDate(question, selected) {
  const dates = [...question.matchAll(/\b(?:\d{4}-\d\d-\d\d|\d{1,2}\/\d{1,2}\/\d{4})\b/g)]
    .map(([value]) => {
      if (!value.includes('/')) return value;
      const [day,month,year] = value.split('/');
      return [year,month.padStart(2,'0'),day.padStart(2,'0')].join('-');
    });
  const options = [...new Set([...dates,...(selected ? [selected] : [])])];
  if (options.length > 1 || options.some(value => !isDate(value))) return null;
  return options[0] ?? scenarioDate.format(new Date());
}

const versionOrder = (a,b) => {
  const head = a.split('.').map(Number), tail = b.split('.').map(Number);
  for (let i=0; i<Math.max(head.length,tail.length); i++) if ((head[i] ?? 0) !== (tail[i] ?? 0)) return (head[i] ?? 0) - (tail[i] ?? 0);
  return 0;
};

function evidenceFor(topic, date, clauses) {
  const active = clauses.filter(c => c.topic === topic && c.authority >= (manifest.minimumAuthority[topic] ?? 100) &&
    c.effective_from <= date && (!c.effective_until || date <= c.effective_until));
  const best = Math.max(...active.map(c => c.authority));
  return active.filter(c => c.authority === best && !active.some(other =>
    other.authority === best && other.family === c.family && versionOrder(other.version,c.version) > 0));
}

function partsFor(question) {
  return question.split(/[?;!\n]+/).map(part => part.trim()).filter(Boolean).flatMap(part => {
    const halves = part.split(/\s+(?:e|and)\s+/i);
    return halves.length > 1 && halves.every(topicOf) && new Set(halves.map(topicOf)).size > 1 ? halves : [part];
  });
}

const ref = ({documentId,version,item}) => ({documentId,version,item});
const choose = (locale,pt,en) => locale === 'en' ? en : pt;
const daysFrom = text => /\b(\d+) dias corridos completos\b/.exec(text)?.[1];
const dollars = text => /US\$\s*(\d{1,9})(?:[,.](\d{2}))?(?![\d]|[,.]\d)/i.exec(text);
const dollarCount = text => [...text.matchAll(/US\$/gi)].length;
const cents = match => Number(match[1])*100 + Number(match[2] ?? 0);
const currency = value => 'US$ ' + (value/100).toFixed(value%100 ? 2 : 0);

function conclusion(topic, part, source, locale, feeSource) {
  if (topic === 'redemption') {
    const minimum = daysFrom(source.excerpt);
    if (!minimum) return null;
    const days = /\b(?:com|apos|após|em|no|tenho|at|after|on|for)\s+(\d+)(?:º|th)?\s*(?:dias?|days?)\b/i.exec(part)?.[1];
    if (days && Number(days) < Number(minimum)) return choose(locale,
      `Com ${days} dias, você ainda está na carência de ${minimum} dias corridos completos.`,
      `At ${days} days, the ${minimum}-calendar-day waiting period is still in effect.`);
    const conditions = /elegibilidade e as taxas publicadas/.test(normalize(source.excerpt));
    const qualifier = conditions ? choose(locale,', sujeito à elegibilidade e às taxas publicadas',', subject to eligibility and published fees') : '';
    return choose(locale,
      `${days ? `Com ${days} dias, você cumpriu a carência. ` : ''}Você pode solicitar resgate a partir de ${minimum} dias corridos completos desde a aquisição${qualifier}.`,
      `${days ? `At ${days} days, you have met the waiting period. ` : ''}You can request redemption once ${minimum} full calendar days have elapsed since purchase${qualifier}.`);
  }
  if (topic === 'fee' || topic === 'fee-calculation') {
    const fee = dollars(feeSource?.excerpt ?? source.excerpt);
    if (!fee) return null;
    const charge = currency(cents(fee));
    if (topic === 'fee') return choose(locale,`No cálculo da conversão, a tarifa é ${charge} por operação, depois da conversão e antes da compra de cotas.`,`The conversion calculation includes a ${charge} fee per transaction, after exchange and before share purchase.`);
    const gross = dollars(part);
    if (dollarCount(part) !== 1 || !gross || cents(gross) < cents(fee) || !/total convertido.*menos a tarifa/i.test(source.excerpt)) return null;
    const remainder = currency(cents(gross)-cents(fee));
    return choose(locale,`Após a tarifa de ${charge}, sobram ${remainder} para a compra de cotas.`,`After the ${charge} fee, ${remainder} remains for purchasing shares.`);
  }
  if (topic === 'kyc-documents' && KYC_ITEMS.every(item => normalize(source.excerpt).includes(normalize(item.pt)))) {
    return choose(locale,
      'A etapa de Cadastro pede ficha cadastral, comprovante de endereço e declaração de origem dos recursos.',
      'Verification asks for a registration form, proof of address and a declaration of the source of funds.');
  }
  return locale === 'en' ? source.answerEn ?? source.excerpt : source.excerpt;
}

function checklistResult(checklist, locale, find, add) {
  const doc = find('kyc-documents'), eligible = find('kyc-eligibility');
  if (doc.length !== 1 || eligible.length !== 1 ||
      KYC_ITEMS.some(item=>!normalize(doc[0].excerpt).includes(normalize(item.pt))) ||
      !/elegibilidade cabe ao analista/.test(normalize(eligible[0].excerpt))) return null;
  const missing = KYC_ITEMS.filter(item => !checklist[item.key]);
  add(missing.length ? choose(locale,'Itens pendentes: ','Missing items: ') + missing.map(item=>item[locale]).join(', ') + '.'
    : choose(locale,'Os três itens exigidos estão marcados.','All three required items are marked.'),doc);
  add(choose(locale,'O analista decide a elegibilidade.','The analyst decides eligibility.'),eligible);
  return missing.map(item=>item.key);
}

export function answerDocumentPolicy({question,locale='pt',asOf,kycChecklist}, clauses) {
  if (typeof question !== 'string' || !question.trim() || [...question].length > 500 || !['pt','en'].includes(locale)) return null;
  if (kycChecklist !== undefined && (!kycChecklist || Object.keys(kycChecklist).length !== KYC_ITEMS.length ||
    !KYC_ITEMS.every(item=>typeof kycChecklist[item.key] === 'boolean'))) return null;
  const date = referenceDate(question,asOf);
  const evidence = new Map(), claims = [], claimEvidence = [], gaps = [];
  const find = topic=>evidenceFor(topic,date,clauses);
  const remember = sources => sources.forEach(source=>evidence.set(JSON.stringify(ref(source)),source));
  const add = (claim,sources) => { remember(sources); claims.push(claim); claimEvidence.push(sources.map(ref)); };
  const gap = topic => (manifest.gaps[topic] ?? manifest.gaps.unknown)[locale === 'en' ? 1 : 0];
  let conflict = false, missing;
  const result = (status,abstention=null,needsReview=false) => ({
    status, claims, sources:[...evidence.values()].map(ref), evidence:[...evidence.values()],
    claimEvidence, abstention, needsReview, referenceDate:date, corpusVersion:manifest.version,
    ...(missing ? {missing} : {})
  });
  if (injected.test(normalize(question))) return result('injection_blocked',choose(locale,'Respondo apenas com base nos documentos do cenário.','I answer using scenario documents.'));
  if (!date) return result('clarify',choose(locale,'Confirme uma única data de referência. A data informada é inválida ou diverge da selecionada.','Confirm one reference date. The date is invalid or differs from the selected date.'));
  if (kycChecklist) {
    missing = checklistResult(kycChecklist,locale,find,add);
    if (!missing) gaps.push(choose(locale,'Falta evidência inequívoca para conferir o checklist KYC.','The KYC checklist has no unambiguous evidence.'));
  } else for (const part of partsFor(question)) {
    const topic = topicOf(part);
    const sources = find(topic);
    const fee = topic === 'fee-calculation' ? find('fee') : [];
    const dispute = [sources,fee].find(items=>new Set(items.map(c=>c.excerpt)).size > 1);
    if (dispute) {
      conflict = true; remember(dispute);
      gaps.push(choose(locale,'As fontes vigentes de mesma autoridade divergem.','Applicable sources of equal authority disagree.'));
      continue;
    }
    const claim = sources[0] && (topic !== 'fee-calculation' || fee.length) && conclusion(topic,part,sources[0],locale,fee[0]);
    if (claim) add(claim,[sources[0],...fee.slice(0,1)]);
    else gaps.push(gap(topic));
  }
  if (!claims.length && !gaps.length) gaps.push(gap('unknown'));
  return result(conflict ? 'human_review' : gaps.length ? 'insufficient_evidence' : 'ok',
    [...new Set(gaps)].join(' ') || null, Boolean(gaps.length));
}
