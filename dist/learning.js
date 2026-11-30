import {quantRequest} from './quant.js';

const rubrics={
  pt:{
    cota:[/parte|fatia|participa/,/fundo|estrutura/,/n[aã]o garant|sem garanti|pode perder/],
    token:[/token|digital/,/registro|representa/,/n[aã]o garant|depende de|documento|regra/],
    wallet:[/carteira|chave/,/assin|control|acesso/,/proteg|n[aã]o compart|confer/],
    record:[/registro|transa[cç][aã]o|rede/,/evento|transfer|emiss[aã]o/,/n[aã]o prov|confer|documento|n[aã]o garant/],
    risk:[/ativo|c[aâ]mbio|liquid|perda/,/diversif|divid|concentra/,/n[aã]o garant|pode perder|n[aã]o elimina/]
  },
  en:{
    cota:[/part|portion|share/,/fund|structure/,/not guarante|no guarante|can lose|loss/],
    token:[/token|digital/,/record|represent/,/not guarante|depend|document|rule/],
    wallet:[/wallet|key/,/sign|control|access/,/protect|never shar|review|check/],
    record:[/record|transaction|network/,/event|transfer|issu/,/not prove|check|document|not guarante/],
    risk:[/asset|fx|currency|liquid|loss/,/diversif|split|concentrat/,/not guarante|can lose|does not eliminat/]
  }
};

export function evaluateConcept(concept,text,locale='pt'){
  const lang=locale==='en'?'en':'pt';
  const normalized=String(text||'').toLocaleLowerCase(lang==='en'?'en':'pt').normalize('NFC');
  const criteria=rubrics[lang][concept];
  if(!criteria)throw new RangeError('unknown concept');
  if(normalized.trim().length<12)return {score:0,status:'insufficient',evidence:[],missing:[0,1,2]};
  const misconception=lang==='pt'?/(?:garante|garantido|sem risco|nunca perd)/.test(normalized)&&!/(?:n[aã]o garant|sem garanti|n[aã]o elimina|pode perder)/.test(normalized):/(?:guaranteed|guarantees|no risk|never lose)/.test(normalized)&&!/(?:not guarante|no guarante|can lose|does not eliminat)/.test(normalized);
  const evidence=criteria.map((pattern,i)=>pattern.test(normalized)?i:null).filter(i=>i!==null);
  const missing=[0,1,2].filter(i=>!evidence.includes(i));
  const score=misconception?0:Math.round(evidence.length/3*100);
  return {score,status:misconception?'review':score===100?'understood':score===0?'insufficient':'review',evidence,missing};
}

function question(pt, en, optionsPt, optionsEn, correct) {
  return { pt, en, options: { pt: optionsPt, en: optionsEn }, correct };
}
export const quizBank = {
  cota: [
    question("O que uma cota representa?", "What does a share represent?", ["Uma dívida pessoal", "Uma fração do fundo", "Uma taxa", "Uma moeda"], ["Personal debt", "A fraction of a fund", "A fee", "A currency"], 1),
    question("O que uma cota NÃO garante?", "What does a share NOT guarantee?", ["Participação", "Uma unidade contábil", "Lucro", "Direitos definidos no regulamento"], ["Participation", "An accounting unit", "Profit", "Rights defined in the rules"], 2)
  ],
  token: [
    question("Para que serve o token no registro?", "What does a token do in the record?", ["Representar um direito", "Fixar o câmbio", "Pagar taxas automaticamente", "Eliminar riscos"], ["Represent a right", "Fix FX rates", "Automatically pay fees", "Remove risks"], 0),
    question("O que o token não substitui?", "What does the token not replace?", ["Um código digital", "Uma referência", "Um identificador", "Os documentos do produto"], ["A digital code", "A reference", "An identifier", "Product documents"], 3)
  ],
  wallet: [
    question("Por que proteger a carteira?", "Why protect a wallet?", ["Para valorizar a cota", "Para controlar quem assina", "Para fixar o preço", "Para evitar inflação"], ["To raise share value", "To control who signs", "To fix the price", "To avoid inflation"], 1),
    question("O que nunca compartilhar?", "What should you never share?", ["O nome da rede", "O código do token", "A chave privada", "A tabela de taxas"], ["The network name", "The token code", "The private key", "The fee table"], 2)
  ],
  record: [
    question("O que o registro em blockchain mostra?", "What does the blockchain record show?", ["Lucro futuro", "Qualidade do ativo", "Risco zero", "Eventos de transferência"], ["Future profit", "Asset quality", "Zero risk", "Transfer events"], 3),
    question("O que o registro não prova?", "What does the record not prove?", ["A qualidade do ativo", "Uma emissão registrada", "A ordem dos blocos", "Uma transferência registrada"], ["Asset quality", "A recorded issuance", "Block order", "A recorded transfer"], 0)
  ],
  risk: [
    question("O que é risco cambial?", "What is FX risk?", ["Custo fixo", "Oscilação de valor entre moedas", "Imposto federal", "Prazo de resgate"], ["A fixed cost", "Changing value between currencies", "Federal tax", "A redemption period"], 1),
    question("Por que diversificar não elimina perdas?", "Why can a diversified portfolio lose value?", ["O câmbio fica fixo", "Taxas desaparecem", "Vários ativos podem cair juntos", "Toda cota vence no mesmo dia"], ["FX becomes fixed", "Fees disappear", "Several assets can fall together", "All shares expire together"], 2)
  ]
};

export function quizProgress(answers) {
  let quizScore = 0, mastered = 0;
  for (const [id, questions] of Object.entries(quizBank)) {
    const hits = questions.filter((q, index) => answers[id]?.[index] === q.correct).length;
    quizScore += hits;
    if (hits === questions.length) mastered++;
  }
  return { quizScore, mastered, quizCompleted: mastered === Object.keys(quizBank).length };
}

export function projectDiversification(initialBRL = 1000, years = 10) {
  if (!Number.isFinite(initialBRL) || initialBRL < 0 || !Number.isInteger(years) || years < 0 || years > 10) throw new RangeError("invalid projection");
  let dollar = initialBRL;
  for (let year = 0; year < years; year++) dollar *= 1.03 * (year % 2 === 0 ? 1.15 : 0.85);
  const deflator = 1.06 ** years;
  return { real: initialBRL / deflator, dollar: dollar / deflator, mixed: (initialBRL + dollar) / (2 * deflator) };
}

// Preserve the synchronous educational scenario when the quantitative service is offline.
export async function loadDiversificationProjection(initialBRL = 1000, years = 10) {
  const local = projectDiversification(initialBRL, years);
  if (initialBRL === 0 || years === 0) return local;
  try {
    const result = await quantRequest('diversification-mc', {initialBRL, years, model:'heston_jump'});
    const values = [result.real, result.dollar, result.mixed, result.cvar95,
      result.percentiles?.p10, result.percentiles?.p50, result.percentiles?.p90];
    return values.every(Number.isFinite) ? result : local;
  } catch { return local; }
}
