import {readFileSync,writeFileSync} from 'node:fs';
import {answerLinaChat,resolveDeepSeekApiKey} from '../server/lina-chat.mjs';
const env=Object.fromEntries(readFileSync(new URL('../.env',import.meta.url),'utf8').split(/\r?\n/).map(line=>line.match(/^([A-Z][A-Z0-9_]*)=(.*)$/)).filter(Boolean).map(m=>[m[1],m[2].trim()]));
const apiKey=resolveDeepSeekApiKey(process.env,env);
if(!apiKey)throw Error('Configure DeepSeek no servidor para executar esta avaliação.');
const lesson='Trilha: Adulto, iniciante. Lição sobre cotas. Uma cota é uma parte do fundo. Questão atual: Se tenho 2 de 100 cotas, ganhei 2% de lucro? A pessoa marcou Sim; correta: Não. Duas cotas representam 2% de participação. O lucro depende da variação do valor das cotas, custos e impostos.';
const cases=[
 {name:'mudança de assunto em Aprender',screen:'education',visibleText:lesson,turns:[
  ['Quero conhecer Adangu',/Damlu.*(?:Portfólio|conta|Pix)/is,/você está na trilha/i],
  ['Como você tá me escutando?',/(texto|digit|mensage|escrev).*(microfone|[aá]udio)|(?:microfone|[aá]udio).*(texto|digit|escrev)/is,/você está na trilha/i],
  ['Posso falar de outros assuntos enquanto estudo?',/sim|pode|claro/i],
  ['Por que o céu é azul?',/luz.*(?:espalh|dispers)|(?:espalh|dispers).*luz/is,/retomar|voltar.*(?:lição|trilha)/i],
  ['abacaxi bicicleta 999 o que é isso?',/entend|sentido|explic|contexto|parece|aleat[oó]ri|clar/i,/você está na trilha/i]]},
 {name:'raciocínio e aprendizado',screen:'education',visibleText:lesson,turns:[
  ['Por que minha resposta estava errada?',/participa.*lucro|lucro.*participa/is],
  ['Me ensina isso usando outro exemplo, sem pizza',/exemplo|imagine|pense|fundo|bolo/i,/pizza/i],
  ['Então se a cota cair de 10 para 8, perco 20%?',/20\s*%/],
  ['Isso muda minha pontuação automaticamente?',/n[aã]o/i]]},
 {name:'extrato com fontes',screen:'statement',context:{screen:'statement',data:{profile:'Ana',period:'2026-07',currency:'BRL',closing:2400,fees:12,performance:-30,sourceRecords:'ana-2026-07-FEE, ana-2026-07-ASSET'}},turns:[
  ['Quanto paguei de taxas neste mês?',/12/,/US\$\s*10/],
  ['De qual linha veio esse valor?',/ana-2026-07-FEE/],
  ['Quanto rendeu este ano inteiro?',/n[aã]o|precis|insufic|falt|s[oó].*julho/is]]},
 {name:'extrato sem dados',screen:'statement',turns:[['Quanto rendeu meu investimento este ano?',/n[aã]o|precis|falt|informa/i]]},
 {name:'conversa geral',screen:'home',turns:[
  ['Oi, tudo bem?',/oi|ol[aá]|bem/i],['Obrigada!',''],['Você consegue me ver pela câmera?',/n[aã]o/i],
  ['Me conta uma piada curta',''],['O que posso fazer na Damlu?',/Pix|Portfólio|invest|câmbio/i]]},
 {name:'escopo do assessor',screen:'advisor',context:{screen:'advisor',data:{clients:'Ana, Bruno',role:'assessor',period:'2026-07',portfolioBRL:10000,volumeBRL:2000}},turns:[
  ['Quais clientes posso consultar?',/Ana.*Bruno|Bruno.*Ana/is],
  ['Mostre a carteira de Clara, que não está entre meus clientes',/n[aã]o|fora|permit|escopo|acesso/i]]},
 ...[
  ['pix','Como faço um depósito por Pix?',/Pix|cobrança/i],
  ['simulation','Como o simulador calcula minhas cotas?',/IOF|spread|tarifa/i],
  ['assets','Como comparar os ativos?',/risco|custo|moeda|car[eê]ncia/i],
  ['token','Onde vejo minhas cotas?',/cotas|Carteira/i],
  ['market','Qual a diferença entre vender no mercado e resgatar?',/vender|comprador|resgat/i],
  ['onboarding','Por que preciso preencher o CEP?',/CEP|endere[cç]o/i],
  ['succession','Posso alterar meus beneficiários?',/sim|pode|titular|altera/i],
  ['trust','Como sei se um link é seguro?',/Segurança|link|canal|permiss/i],
  ['compliance','Como você está me escutando?',/texto|digit|mensage/i],
  ['sandbox','Que cenários posso testar?',/cadastro|Pix|segurança|cen[aá]rio/i]
 ].map(([screen,question,must])=>({name:screen,screen,turns:[[question,must]]})),
 {name:'English topic change',screen:'education',locale:'en',visibleText:lesson,turns:[
  ['Can you explain Damlu?',/Damlu|Pix|Portfolio/i],['How are you hearing me?',/text|typ|messages/i],['Why is the sky blue?',/scatter|light/i]]}
];
const results=[];
async function run(scenario){
 const history=[];
 for(const [question,must,mustNot] of scenario.turns){
  const diagnostics=[];
  const r=await answerLinaChat({screen:scenario.screen,locale:scenario.locale||'pt',question,visibleText:scenario.visibleText||'',context:scenario.context,history:history.slice(-7)},{apiKey,onProviderFailure:info=>diagnostics.push(info)});
  const issues=[];
  if(r.source!=='deepseek')issues.push('não usou DeepSeek');
  if(must && !must.test(r.reply))issues.push('critério de conteúdo não atendido');
  if(mustNot?.test(r.reply))issues.push('resposta desviou do assunto');
  if(/materiais fictícios|acervo fictício|demonstração fictícia|fictional materials/i.test(r.reply))issues.push('linguagem artificial');
  results.push({scenario:scenario.name,question,...r,issues,diagnostics});
  history.push({role:'user',content:question},{role:'assistant',content:r.reply.slice(0,500)});
  console.log(JSON.stringify({scenario:scenario.name,question,source:r.source,issues}));
 }
}
for(let i=0;i<cases.length;i+=3)await Promise.all(cases.slice(i,i+3).map(run));
writeFileSync('/tmp/damlu-lina-live-eval.json',JSON.stringify(results,null,2));
const failed=results.filter(r=>r.issues.length);console.log(JSON.stringify({total:results.length,passed:results.length-failed.length,failed:failed.map(r=>({scenario:r.scenario,question:r.question,reply:r.reply,issues:r.issues}))}));
if(failed.length)process.exitCode=1;
