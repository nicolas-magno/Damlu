import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright-core';

const expected = process.argv[2] ?? 'deterministic';
assert(['deterministic','model','degraded'].includes(expected));
const temp = await mkdtemp(join(tmpdir(),'damlu-incident-browser-'));
const credential = 'fixture-operator-only-for-browser';
const noModel = `const original = fetch; globalThis.fetch = (url,init) => {
  if (String(url).startsWith('https://api.groq.com/')) throw Error('fixture unavailable');
  return original(url,init);
};`;
const preload = expected === 'degraded' ? ['--import','data:text/javascript,'+encodeURIComponent(noModel)] : [];
const server = spawn(process.execPath,[...preload,'server/server.mjs'],{
  env:{...process.env,PORT:'0',DAMLU_ASSISTANT_PORT:'1',DAMLU_DATA_FILE:join(temp,'payments.json'),
    PIX_WEBHOOK_SECRET:'fictional-incident-browser-secret',DAMLU_INCIDENT_OPERATOR_KEY:credential,
    DAMLU_INCIDENT_DEMO_SAMPLE:'1',DAMLU_INCIDENT_MODEL:expected === 'deterministic' ? '' : 'groq',
    ...(expected === 'degraded' ? {GROQ_API_KEY:'fixture-unavailable'} : {})},
  stdio:['ignore','pipe','inherit']
});
let browser;
let log='';
try {
  const base = await new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(Error('Gateway não iniciou.')),5000);
    server.once('exit',code=>reject(Error('Gateway encerrou: '+code)));
    server.stdout.on('data',chunk=>{
      log+=chunk;
      const match=log.match(/http:\/\/127\.0\.0\.1:\d+\//);
      if (match) { clearTimeout(timeout); resolve(match[0]); }
    });
  });
  browser = await chromium.launch({executablePath:process.env.CHROME_BIN || '/usr/bin/google-chrome',args:['--no-sandbox']});
  const context = await browser.newContext({viewport:{width:375,height:812},isMobile:true,hasTouch:true});
  const page=await context.newPage();
  await page.goto(base+'#compliance');
  await page.getByRole('link',{name:'Área de incidentes do operador'}).click();
  await page.getByRole('heading',{name:'Incidentes de compliance'}).waitFor();
  assert.equal((await page.request.get(base+'api/incidents')).status(),403);
  await page.getByLabel('Chave de operador').fill(credential);
  await page.getByLabel('Chave de operador').press('Enter');
  const label = {deterministic:'Triagem por regras',model:/Triagem por IA.*gpt-oss-120b/,
    degraded:'Modelo indisponível. Triagem por regras.'}[expected];
  const refresh = page.getByRole('button',{name:'Atualizar incidentes'});
  await refresh.waitFor();
  const origin=page.getByText(label,{exact:typeof label==='string'});
  const deadline=Date.now()+25_000;
  while (!(await origin.isVisible()) && Date.now()<deadline) {
    await new Promise(resolve=>setTimeout(resolve,350));
    await refresh.click();
    await page.getByText('1 alerta disponível.').waitFor();
  }
  assert(await origin.isVisible(), 'Modo esperado ausente. Estados registrados: '+String(
    [...log.matchAll(/"status":"(pending|deterministic|degraded|model)"(?:,"failure":"([^"]+)")?/g)].map(match=>match.slice(1).join(':'))));
  await page.getByText('Onde investigar',{exact:true}).waitFor();
  await page.getByText('Ação imediata',{exact:true}).waitFor();
  await page.getByText('Consultar evidências (5)').click();
  const evidence = page.locator('.incident-alert li');
  assert.equal(await evidence.count(),5);
  for (const text of await evidence.allTextContents()) {
    const ids=text.match(/[0-9a-f-]{36}/g);
    assert.equal(ids.length,2,text);
    assert(ids.every(id=>log.includes(id)));
  }
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const entries=log.split('\n').filter(line=>line.startsWith('{')).map(line=>JSON.parse(line));
  const alert=entries.findLast(row=>row.event==='incident_alert' && row.status===expected);
  assert(alert?.evidenceIds.every(id=>entries.some(row=>row.event==='http_security' && row.id===id && row.synthetic)));
  assert.equal(entries.filter(row=>row.event==='incident_alert' && row.status===expected).length,1);
  assert(!log.includes(credential));
  console.log(JSON.stringify({mode:expected,model:alert.model,alertId:alert.id,evidence:alert.evidenceIds,
    requests:entries.filter(row=>row.synthetic).map(row=>row.requestId),summary:alert.summary,
    investigation:alert.investigation,action:alert.action,viewport:375,operator:'ok',outside:403}));
} finally {
  await browser?.close();
  const termination = once(server,'exit');
  if (server.exitCode === null) {server.kill();await termination;}
  await rm(temp,{recursive:true,force:true});
}
