import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright-core';

const temp = await mkdtemp(join(tmpdir(),'damlu-compliance-browser-'));
const servers = new Set();
let browser;
async function start(port=0) {
  const server = spawn(process.execPath,['server/server.mjs'],{env:{...process.env,PORT:String(port),
    DAMLU_ASSISTANT_PORT:process.env.DAMLU_ASSISTANT_PORT ?? '1',DAMLU_DATA_FILE:join(temp,'payments.json'),
    PIX_WEBHOOK_SECRET:'fictional-compliance-test-secret'},stdio:['ignore','pipe','inherit']});
  servers.add(server);
  let timer;
  try {
    const output = await Promise.race([
      once(server.stdout,'data').then(([data])=>String(data)),
      once(server,'exit').then(([code])=>{throw Error('Server exited: '+code);}),
      new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Server start timeout')),5000);})
    ]);
    const base = output.match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0];
    assert(base,output);
    server.stdout.resume();
    return {server,base};
  } finally {clearTimeout(timer);}
}

const headers = {'X-Damlu-Review':'compliance'};
try {
  const first = await start();
  const {base} = first;
  browser = await chromium.launch({executablePath:process.env.CHROME_BIN || '/usr/bin/google-chrome',args:['--no-sandbox']});
  const context = await browser.newContext({viewport:{width:390,height:844},isMobile:true,deviceScaleFactor:2,hasTouch:true});
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/*',route=>route.request().url().startsWith(base) ? route.continue() : route.abort());
  await page.goto(base);
  await page.getByRole('link',{name:'Documentos e ajuda',exact:true}).click();
  await page.getByRole('heading',{name:'Documentos e ajuda',exact:true}).waitFor();
  assert.equal(await page.locator('.policy-question').count(),20);
  const review = page.locator('#policy-review');
  await review.getByRole('button',{name:'Entrar como investidor fictício'}).click();
  await review.getByText('0 protocolos disponíveis.').waitFor();

  const question = page.getByLabel('Pergunta sobre regras');
  const date = page.getByLabel('Data de referência (opcional)');
  const answer = page.locator('#policy-answer');
  await date.fill('2026-06-30');
  await question.fill('Quando posso solicitar resgate?');
  await question.press('Enter');
  await answer.getByText(/60 dias corridos/).first().waitFor();
  await answer.getByRole('link',{name:/v1.*§7\.2/}).click();
  assert.match(await page.locator('#policy-clause').innerText(),/60 dias/);
  await date.fill('2026-07-01');
  await question.press('Enter');
  await answer.getByText(/30 dias corridos/).first().waitFor();
  await date.fill('');

  await question.fill('Quando posso solicitar resgate? Quanto vou pagar de imposto de renda?');
  await question.press('Enter');
  await answer.getByText('Resposta parcial').waitFor();
  await answer.getByText(/30 dias corridos/).first().waitFor();
  await answer.getByText(/Falta uma regra sobre imposto de renda/).waitFor();
  assert.equal(await page.evaluate(()=>document.activeElement.id),'policy-answer');
  await page.keyboard.press('Tab');
  assert.match(await page.evaluate(()=>document.activeElement.innerText), /Ler cláusula.*§7\.2/);
  await page.keyboard.press('Enter');
  await page.locator('#policy-clause').waitFor();
  assert.equal(await page.evaluate(()=>document.activeElement.id),'policy-clause');
  assert.match(await page.locator('#policy-clause').innerText(),/30 dias/);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));

  let requests = 0;
  await page.route('**/api/reviews',async route=>{
    if (route.request().method() !== 'POST') return route.continue();
    requests++;
    if (requests === 1) return route.fulfill({status:500,json:{message:'Falha interna.'}});
    if (requests === 2) {
      const persisted = await route.fetch();
      assert.equal(persisted.status(),201);
      return route.abort();
    }
    return route.continue();
  });
  const send = answer.getByRole('button',{name:'Encaminhar à análise humana'});
  await send.evaluate(button=>{button.click();button.click();});
  await answer.getByText('Não foi possível concluir a operação. Tente novamente.').waitFor();
  assert.equal(requests,1);
  assert.deepEqual((await (await page.request.get(base+'api/reviews?domain=compliance',{headers})).json()).reviews,[]);
  await send.click();
  await answer.getByText('Não foi possível concluir a operação. Tente novamente.').waitFor();
  assert.equal(requests,2);
  await send.click();
  await answer.getByText('Acompanhar protocolo').waitFor();
  const id = (await page.locator('#policy-protocol').innerText()).match(/[a-f0-9-]{36}/)?.[0];
  assert(id);
  let cases = await page.request.get(base+'api/reviews?domain=compliance',{headers});
  assert.deepEqual((await cases.json()).reviews.map(row=>row.id),[id]);

  await page.reload();
  await review.getByRole('button',{name:/Aguardando análise/}).waitFor();
  await review.getByRole('button',{name:'Entrar como revisor fictício'}).click();
  await review.getByRole('button',{name:/Aguardando análise/}).click();
  let detail = page.locator('#policy-case');
  await detail.getByText(/2026-/).first().waitFor();
  await detail.getByRole('link',{name:/§7\.2/}).waitFor();
  await detail.getByLabel('Parecer para o investidor').fill('A base não define como declarar imposto de renda.');
  await detail.getByRole('button',{name:'Registrar decisão'}).click();
  await detail.getByText('Orientação registrada').waitFor();

  const outsider = await browser.newContext();
  await outsider.request.post(base+'api/auth/compliance-demo',{data:{profile:'reviewer'}});
  const forbidden = await outsider.request.get(base+'api/reviews/'+id,{headers});
  assert.equal(forbidden.status(),403);
  await outsider.close();

  await review.getByRole('button',{name:'Entrar como investidor fictício'}).click();
  await review.getByRole('button',{name:/Orientação registrada/}).click();
  await detail.getByText('A base não define como declarar imposto de renda.').waitFor();
  const exited = once(first.server,'exit');
  first.server.kill();
  await exited;
  await start(Number(new URL(base).port));
  await page.reload();
  await review.getByRole('button',{name:/Orientação registrada/}).click();
  detail = page.locator('#policy-case');
  await detail.getByText('A base não define como declarar imposto de renda.').waitFor();
  assert.match(await detail.innerText(),new RegExp(id));

  await question.fill('Qual a idade mínima para investir?');
  await question.press('Enter');
  await answer.getByText('Sem evidência',{exact:true}).waitFor();
  await answer.getByRole('button',{name:'Encaminhar à análise humana'}).click();
  await answer.getByText('Acompanhar protocolo').waitFor();
  const secondId = (await page.locator('#policy-protocol').innerText()).match(/[a-f0-9-]{36}/)?.[0];
  assert(secondId && secondId !== id);
  const tracked = await page.request.get(base+'api/reviews/'+secondId,{headers});
  assert.equal((await tracked.json()).review.status,'PENDING_REVIEW');
  await page.route('**/v1/assistant/turn',route=>route.abort());
  await question.fill('Qual é a taxa de matrícula escolar?');
  await question.press('Enter');
  await answer.getByText('Falha de conexão').waitFor();
  assert.equal(await answer.locator('blockquote').count(),0);
  await page.unroute('**/v1/assistant/turn');
  await page.route('**/v1/assistant/turn',route=>route.fulfill({status:429,
    headers:{'Retry-After':'17'},json:{status:'rate_limited',claims:[],sources:[]}}));
  await question.press('Enter');
  await answer.getByText('Limite de consultas').waitFor();
  await answer.getByText(/17 segundos/).waitFor();
  await page.emulateMedia({reducedMotion:'reduce'});
  for (const viewport of [{width:375,height:780},{width:780,height:375}]) {
    await page.setViewportSize(viewport);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
  }
  assert.deepEqual(errors,[]);
  console.log('D07 navegador · 390px · 2/2 encaminhamentos · vigência, teclado, leitura da cláusula, falha de gravação, perda da resposta, novo envio, decisão, recarga, reinício, isolamento, rede e HTTP 429');
} finally {
  await browser?.close();
  for (const server of servers) if (server.exitCode === null && server.signalCode === null) server.kill();
  await rm(temp,{recursive:true,force:true});
}
