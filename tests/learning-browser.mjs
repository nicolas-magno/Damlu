import {spawn} from 'node:child_process';
import {chromium} from 'playwright-core';
import {checkLearningJourney,checkStudyEnhancements} from './investor-browser.mjs';
import assert from 'node:assert/strict';
const port=Number(process.env.LEARNING_TEST_PORT||4200),base=`http://127.0.0.1:${port}/`;
const server=spawn(process.execPath,['server/server.mjs'],{env:{...process.env,PORT:String(port),DAMLU_API_RATE_WINDOW_MS:'1000',DAMLU_DATA_FILE:`/tmp/damlu-learning-${process.pid}.json`},stdio:'ignore'});
let browser, page;
try{
 for(let i=0;i<40;i++){if(await fetch(base).then(r=>r.ok).catch(()=>false))break;await new Promise(r=>setTimeout(r,100));}
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'});page.setDefaultTimeout(18000);
 // This suite tests the learning flow; 3D rendering and live model answers have separate tests.
 await page.route('**/landing-scene.js',route=>route.abort());
 await page.route('**/api/chat',route=>{
  const turn=route.request().postDataJSON();
  if(turn.question==='O que esta tela mostra?')assert.match(turn.visibleText,/Você concluiu 1 de 5 lições/);
  return route.fulfill({status:200,json:{reply:turn.question==='O que esta tela mostra?'
   ? 'Você concluiu 1 de 5 lições. Aqui você acompanha o progresso e o que precisa revisar.'
   : 'Uma cota representa uma fração de participação no fundo. O valor pode subir ou cair.',source:'deepseek'}});
 });
 const errors=[];page.on('pageerror',error=>{if(!/landing-scene\.js/.test(error.message))errors.push(error.message);});
 await page.goto(base+'#education');await page.getByLabel('E-mail').fill('learning-audit@example.test');
 await page.getByRole('button',{name:'Entrar com e-mail'}).click();
 await page.locator('.app-shell').waitFor();
 await checkLearningJourney(page,base);
 await checkStudyEnhancements(page,base);
 await page.screenshot({path:'/tmp/damlu-learning-audit.png',fullPage:true});
 assert.deepEqual(errors,[]);
 console.log('Learning flow: adult/teen, PT/EN, placement persistence, lesson feedback, spaced review, stories, notebook and focus passed.');
}catch(error){
 if(page){console.error('Learning failure:',page.url(),await page.locator('body').innerText());await page.screenshot({path:'/tmp/damlu-learning-failure.png',fullPage:true});}
 throw error;
}finally{await browser?.close();server.kill();}
