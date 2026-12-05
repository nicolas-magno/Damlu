import test from 'node:test';
import assert from 'node:assert/strict';
import {answerLinaChat} from '../server/lina-chat.mjs';
import {createEducationPage} from '../dist/features/education.js';
import {createLearningTrail} from '../dist/learning-trail.js';
import {placementQuestions} from '../dist/learning-levels.js';
import {resolveLinaReply} from '../dist/groq-chat.js';

const completion=reply=>({ok:true,json:async()=>({choices:[{message:{content:reply}}]})});
test('configured models answer the message even for a suggested question or a known definition',async()=>{
 for(const question of ['Como funciona minha trilha de aprendizado?','O que é uma cota?','Quero conhecer Adangu','Como você tá me escutando?']){
  let calls=0;
  const result=await answerLinaChat({screen:'education',locale:'pt',question,visibleText:'Trilha iniciante. Questão sobre cotas.'},{apiKey:'test',fetcher:async(_url,options)=>{
   calls++;const input=JSON.parse(options.body);
   assert.equal(input.messages.at(-1).content,question);
   assert.match(input.messages[0].content,/mensagem mais recente.*define o assunto/s);
   return completion('Resposta do modelo à mensagem: '+question);
  }});
  assert.equal(calls,1);assert.equal(result.source,'deepseek');assert.equal(result.reply,'Resposta do modelo à mensagem: '+question);
 }
 assert.equal(resolveLinaReply('O que é uma cota?','education','pt',[],'Uma cota representa sua participação; vou usar o exemplo que você pediu.'),
  'Uma cota representa sua participação; vou usar o exemplo que você pediu.');
});
test('Groq is available for chat when DeepSeek is missing or fails, and never receives keys in messages',async()=>{
 for(const apiKey of ['', 'unavailable']){
  const calls=[];
  const result=await answerLinaChat({screen:'education',question:'Como você está me escutando?'},{apiKey,groqKey:'groq-secret',fetcher:async(url,options)=>{
   calls.push(url);
   if(url.includes('deepseek'))return {ok:false,status:503};
   assert.match(url,/api.groq.com/);assert.equal(options.headers.Authorization,'Bearer groq-secret');
   const body=JSON.parse(options.body);assert.equal(body.model,'openai/gpt-oss-120b');
   assert.ok(!JSON.stringify(body.messages).includes('groq-secret'));
   return completion('Recebo o texto enviado por você.');
  }});
  assert.equal(result.source,'groq');assert.equal(result.reply,'Recebo o texto enviado por você.');
  assert.equal(calls.length,apiKey?2:1);
 }
});
test('personal statement fees are not confused with the published conversion fee',async()=>{
 let calls=0;
 const result=await answerLinaChat({screen:'statement',question:'Quanto paguei de taxas neste mês?',context:{screen:'statement',data:{profile:'Ana',period:'2026-07',currency:'BRL',fees:12,sourceRecords:'ana-2026-07-FEE'}}},
  {apiKey:'test',fetcher:async()=>{calls++;return completion('Você pagou R$ 12,00. Origem: ana-2026-07-FEE.');}});
 assert.equal(calls,1);assert.match(result.reply,/12,00.*ana-2026-07-FEE/);assert.equal(result.policy,undefined);
 const rule=await answerLinaChat({screen:'home',question:'Qual é a tarifa de conversão?'},{apiKey:'test',fetcher:()=>assert.fail('Policy evidence stays grounded')});
 assert.ok(rule.policy?.evidence?.length);
});
test('school examples and their reasoning follow-ups are not intercepted as policy consultations',async()=>{
 const previous='Me ensina o que é uma cota com um exemplo de escola';
 for(const question of [previous,'E se a cota cair de 10 para 8, perco 20%?']){
  const r=await answerLinaChat({screen:'education',question,history:[{role:'user',content:previous}]},{apiKey:'test',fetcher:async()=>completion('Vamos raciocinar sobre a participação e a variação do valor da cota.')});
  assert.equal(r.source,'deepseek');assert.equal(r.policy,undefined);
 }
 const comparison=await answerLinaChat({screen:'market',question:'Qual a diferença entre vender no mercado e resgatar?'},{apiKey:'test',fetcher:async(_url,options)=>{
  const messages=JSON.parse(options.body).messages;
  assert.ok(messages.some(row=>row.content.includes('Fontes aplicáveis')));
  return completion('Vender depende de comprador; resgatar segue o regulamento citado.');
 }});
 assert.equal(comparison.source,'deepseek');assert.ok(comparison.policy.evidence.length);
});
test('typed conversations in Learn, Statement and Documents reach the model and retain history',async()=>{
 const saved={document:globalThis.document,window:globalThis.window,fetch:globalThis.fetch};
 globalThis.document={addEventListener(){}};globalThis.window={scrollTo(){}};
 try{
  for(const screen of ['education','statement','compliance','home']){
   const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
   const trail=createLearningTrail({account:'conversation',storage});trail.setAudience('adult');
   placementQuestions.adult.forEach((q,i)=>trail.recordPlacement(i,q.correct));
   const input={value:'',focus(){}};const requests=[];
   globalThis.fetch=async(_url,options)=>{const body=JSON.parse(options.body);requests.push(body);
    return {ok:true,json:async()=>({reply:'Resposta livre para '+body.question,source:'deepseek'})};};
   const page=createEducationPage({app:{page:screen,lang:'pt'},learningAccount:'conversation',learningStorage:storage,
    $:selector=>selector==='#chat-input'?input:null,T:pt=>pt,image:()=>'',esc:String,toast(){},shell(){},paintWidget(){}});
   if(screen==='education')await page.onClick({dataset:{lesson:trail.get().selected}});
   for(const question of ['Quero conhecer Adangu','Como você tá me escutando?','O que você quis dizer com isso?']){
    input.value=question;await page.onClick({dataset:{action:'send-chat'}});
    await new Promise(resolve=>setTimeout(resolve,600));
    assert.match(page.renderWidget(null,'Área'),new RegExp('Resposta livre para '+question.replace(/[?]/g,'\\?')));
   }
   assert.equal(requests.length,3,screen);
   assert.equal(requests[1].history.at(-2).content,'Resposta livre para Quero conhecer Adangu');
   assert.equal(requests[2].history.at(-2).content,'Resposta livre para Como você tá me escutando?');
   if(screen==='education')assert.match(requests[0].visibleText,/cota|risco|fundo|token|carteira/i);
  }
 }finally{Object.assign(globalThis,saved);}
});
