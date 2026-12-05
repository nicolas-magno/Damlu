import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright-core';
import {finishPlacement} from './investor-browser.mjs';
import {lessonQuestion} from '../dist/learning-trail.js';
import {finishPracticalSteps} from './learning-journey-helpers.mjs';

const port=Number(process.env.LINA_LIVE_PORT||4198),base=`http://127.0.0.1:${port}/`;
const server=spawn(process.execPath,['server/server.mjs'],{env:{...process.env,PORT:String(port),DAMLU_DATA_FILE:`/tmp/damlu-lina-live-${process.pid}.json`},stdio:['ignore','pipe','pipe']});
let browser;
try{
 for(let i=0;i<40;i++){if(await fetch(base).then(r=>r.ok).catch(()=>false))break;await new Promise(r=>setTimeout(r,100));}
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:1360,height:1000},reducedMotion:'reduce'});page.setDefaultTimeout(30000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base+'#education');
 await page.getByLabel('E-mail').fill('lina-conversation-live@example.test');
 await page.getByRole('button',{name:'Entrar com e-mail'}).click();
 await page.locator('[data-action="choose-learning-audience"][data-audience="adult"]').click();
 await finishPlacement(page,'adult',3);
 await page.locator('[data-action="open-lina"]').click();
 async function ask(question,pattern){
  const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/chat'&&r.request().postDataJSON().question===question,{timeout:35000});
  await page.locator('#chat-input').fill(question);await page.getByRole('button',{name:'Enviar mensagem'}).click();
  const result=await (await response).json();
  assert.equal(result.source,'deepseek',JSON.stringify(result));
  assert.match(result.reply,pattern,question);
  await page.waitForFunction(()=>document.querySelector('#chat-history')?.getAttribute('aria-busy')==='false');
  const displayed=await page.locator('.chat-bubble--lina').last().textContent();
  assert.ok(displayed.includes(result.reply),question);
  console.log(JSON.stringify({question,source:result.source,reply:result.reply}));
 }
 await ask('Quero conhecer Adangu',/Damlu.*(?:Pix|Portfólio|conta)/is);
 await ask('Como você tá me escutando?',/texto|digit|escrev|mensage/i);
 await ask('Quanto é 2 mais 2?',/4|quatro/i);
 await ask('Me ensina o que é uma cota com um exemplo de escola',/cota|partes|participa/i);
 await ask('E se a cota cair de 10 para 8, perco 20%?',/20\s*%/);
 await page.locator('[data-action="close-lina"]').click();
 await page.locator('[data-lesson="cota"]').first().click();
 await page.locator('[data-action="start-lesson-quiz"]').click();
 await finishPracticalSteps(page);
 const q=lessonQuestion('cota',undefined,'pre','adult','intermediate');
 await page.locator('input[name="trail-choice"]').nth(q.correct===0?1:0).check();
 await page.locator('[data-action="check-trail-choice"]').click();
 await page.locator('.learn-sync[data-phase="saved"]').waitFor();
 const before=await page.evaluate(()=>Object.fromEntries(Object.entries(localStorage).filter(([key])=>key.startsWith('damlu-learning'))));
 await page.locator('[data-action="open-lina"]').click();
 await ask('Por que minha resposta estava errada?',/participa|lucro|garant/i);
 const after=await page.evaluate(()=>Object.fromEntries(Object.entries(localStorage).filter(([key])=>key.startsWith('damlu-learning'))));
 assert.deepEqual(after,before,'Talking about the exercise cannot change XP or recorded answers');
 await ask('Agora quero saber como faço um Pix',/Pix|cobrança/i);
 await page.screenshot({path:'/tmp/damlu-lina-conversation-live.png',fullPage:true});
 assert.deepEqual(errors,[]);
 console.log('Live browser: login, placement, free conversation, topic changes, learning feedback and unchanged progress passed.');
}finally{await browser?.close();server.kill();}
