import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdir, copyFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { spawn } from 'node:child_process';

const port = Number(process.env.LANDING_TEST_PORT || 4179);
const server = process.env.LANDING_URL ? null : spawn(process.execPath, ['server/server.mjs'], {
  env: { ...process.env, PORT: String(port), DAMLU_DATA_FILE: resolve('/tmp', `damlu-landing-${process.pid}.json`), PIX_WEBHOOK_SECRET: 'demo-browser-test-only-local' },
  stdio: 'inherit'
});
const base = process.env.LANDING_URL || `http://127.0.0.1:${port}/`;
const out = resolve(process.env.LANDING_SCREENSHOT_DIR || 'artifacts/landing');
await mkdir(out,{recursive:true});
if (server) {
  for (let attempt = 0; attempt < 25; attempt++) {
    if (await fetch(base).then(result => result.ok).catch(() => false)) break;
    await new Promise(done => setTimeout(done, 100));
  }
}
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN || undefined,headless:true,args:['--no-sandbox','--enable-unsafe-swiftshader']});
const failures=[];
try {
  const layouts = [['desktop', {width:1440,height:900}], ['tablet', {width:768,height:1024}], ['mobile', {width:390,height:844}]];
  for (const [name, viewport] of layouts) {
    if (process.env.LANDING_VIEWPORT && process.env.LANDING_VIEWPORT !== name) continue;
    const context=await browser.newContext({viewport,deviceScaleFactor:1,hasTouch:name==='mobile'});
    const page=await context.newPage();
    page.on('pageerror',error=>failures.push(`${name}: ${error.message}`));
    await page.goto(base);
    const heading=page.getByRole('heading',{level:1});
    assert.equal((await heading.getAttribute('aria-label')),'Seu dinheiro sem fronteiras.');
    await page.locator('.cinematic-stage.scene-ready').waitFor({timeout:15000});
    await page.locator('.cinematic-stage[data-lina3d="ready"]').waitFor({timeout:20000});
    const ready = await page.evaluate(() => Math.round(performance.now()));
    const asset = name === 'mobile' ? 'lina-mobile.glb' : 'lina.glb';
    assert(await page.evaluate(filename => performance.getEntriesByType('resource').some(entry => entry.name.endsWith(filename)), asset));
    assert.equal(await page.locator('.cinematic-canvas canvas').count(),1);
    const positions=name==='tablet'?[0,2,4]:[0,1,2,3,4];
    for(const index of positions) {
      await page.evaluate(i=>window.scrollTo({top:document.querySelectorAll('.cinematic-chapter[data-chapter]')[i].offsetTop,behavior:'instant'}),index);
      await page.waitForFunction(i=>Math.abs(Number(document.querySelector('.cinematic-stage').dataset.renderProgress)-i)<.09,index,{timeout:10000});
      await page.waitForTimeout(index === 0 ? 500 : 200);
      if(index===3) assert.equal(await page.locator('.cinematic-stage').getAttribute('data-lina-gesture'),'greeting');
      if(index===4) assert.equal(await page.locator('.cinematic-stage').getAttribute('data-lina-gesture'),'celebrating');
      if (index === 1) {
        const point = page.getByRole('button', {name: 'Lisboa'});
        if (name === 'mobile') await point.tap();
        else await point.press('Enter');
        assert.equal(await point.getAttribute('aria-pressed'), 'true');
        assert.match(await page.locator('.globe-connections [role="status"]').textContent(), /euros/);
      }
      await page.screenshot({path:`${out}/${name}-${Math.round(index*25)}.png`,animations:'disabled'});
    }
    // Reverse scroll must return the same shared scene to its opening state.
    await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
    await page.waitForFunction(()=>Number(document.querySelector('.cinematic-stage').dataset.renderProgress)<.09);
    if(name==='mobile') {
      const menu=page.getByRole('button',{name:/Abrir menu/i});
      await menu.click();
      assert.equal(await menu.getAttribute('aria-expanded'),'true');
      await menu.press('Escape');
      assert.equal(await menu.getAttribute('aria-expanded'),'false');
    }
    const frameRate=await page.evaluate(()=>new Promise(done=>{
      let frames=0,start=performance.now();
      const next=now=>{ frames++; if(now-start>=1000) done(Math.round(frames*1000/(now-start))); else requestAnimationFrame(next); };
      requestAnimationFrame(next);
    }));
    assert.equal(await page.getByRole('button', {name: 'Efeitos 3D'}).count(), 0);
    assert.equal(await page.locator('.cinematic-canvas canvas').count(), 1);
    await page.getByRole('link',{name:/Explorar a conta global/i}).click();
    await page.getByRole('heading',{name:/login/i}).waitFor();
    await page.waitForTimeout(1200);
    if(name==='desktop') await page.screenshot({path:`${out}/login.png`});
    const timing=await page.evaluate(()=>({fcp:performance.getEntriesByName('first-contentful-paint')[0]?.startTime,dom:performance.getEntriesByType('navigation')[0]?.domContentLoadedEventEnd}));
    console.log(`${name}: FCP ${Math.round(timing.fcp??-1)} ms; Lina pronta em ${ready} ms; rAF ${frameRate} quadros/s (Chrome local).`);
    if(name==='desktop') {
      const routePage=await context.newPage();
      await routePage.goto(base);
      await routePage.locator('#transparencia').evaluate(section=>section.scrollIntoView());
      await routePage.getByRole('link',{name:/Abrir simulador/i}).click();
      await routePage.getByRole('heading',{name:/login/i}).waitFor();
      await routePage.getByLabel('E-mail').fill('landing-gate@example.test');
      await routePage.getByRole('button', {name: 'Entrar com e-mail'}).click();
      await routePage.waitForURL('**/#simulation');
      await routePage.goto(base);
      await routePage.locator('#historia').evaluate(section => section.scrollIntoView());
      await routePage.getByRole('link', {name:/Entenda o câmbio/i}).click();
      await routePage.getByRole('heading', {name:/login/i}).waitFor();
      await context.clearCookies();
      await routePage.close();
      await page.route('**/vapi-sdk.js', route => route.fulfill({
        contentType: 'text/javascript',
        body: `export default class TestVoice {
          events = new Map();
          constructor() { window.testVoice = this; }
          on(name, fn) { this.events.set(name, fn); }
          emit(name, data) { this.events.get(name)?.(data); }
          async start() { this.emit('call-start'); return {assistant: {voice: {voiceId: 'Clara'}}}; }
          stop() { this.emit('call-end'); }
        }`
      }));
      let assistantRequests = 0;
      await page.route('**/v1/assistant/turn', route => {
        assistantRequests++;
        return route.fulfill({status: 503});
      });
      await page.getByLabel('E-mail').fill('lina-browser@example.test');
      await page.getByRole('button', {name: 'Entrar com e-mail'}).click();
      await page.locator('.lina-portrait[data-lina3d="ready"]').waitFor({timeout:20000});
      await page.locator('.lina-portrait canvas').evaluate(canvas => { canvas.dataset.qa = 'persistent'; });
      await page.screenshot({path: `${out}/painel-portfolio.png`});
      await page.getByRole('button', {name: 'Abrir chat'}).press('Enter');
      const chat = page.locator('#chat-input');
      await chat.fill('Lina, me explique tudo sobre a aplicação');
      await chat.press('Enter');
      await page.getByText(/demonstração educativa com valores/).waitFor();
      await page.locator('.lina-tour-areas').getByRole('button', {name: 'Câmbio', exact: true}).click();
      await page.getByRole('link', {name: 'Abrir tela · Câmbio'}).press('Enter');
      await page.waitForURL('**/#simulation');
      await page.getByRole('button', {name: 'Fechar conversa'}).click();
      assert.equal(await page.locator('.lina-portrait canvas').getAttribute('data-qa'), 'persistent');
      await page.screenshot({path: `${out}/painel-cambio.png`});
      await page.getByRole('button', {name: 'Abrir chat'}).click();
      await chat.fill('Lina, tell me everything about the app');
      await chat.press('Enter');
      await page.getByText(/educational demo with fictional amounts/).waitFor();
      await page.locator('.lina-tour-areas').getByRole('button', {name: 'Assets', exact: true}).click();
      await page.getByRole('link', {name: 'Open screen · Assets'}).press('Enter');
      await page.waitForURL('**/#assets');
      await page.getByRole('button', {name: 'Fechar conversa'}).click();
      await page.screenshot({path: `${out}/painel-ativos.png`});
      await page.getByRole('button', {name: 'Pausar animação'}).click();
      assert.equal(await page.locator('.lina-portrait').getAttribute('data-paused'), 'true');
      await page.getByRole('button', {name: 'Pausar animação'}).click();
      assert.equal(await page.locator('.lina-portrait').getAttribute('data-paused'), 'false');
      await page.locator('.lina-portrait[data-lina3d="ready"]').waitFor({timeout:20000});
      await page.getByRole('button', {name: 'Ocultar Lina'}).click();
      assert.equal(await page.locator('.lina-portrait').isVisible(), false);
      assert.equal(await page.locator('.lina-portrait canvas').count(), 0);
      await page.getByRole('button', {name: 'Ocultar Lina'}).click();
      await page.locator('.lina-portrait[data-lina3d="ready"]').waitFor({timeout:20000});
      await page.evaluate(() => { window.DAMLU_VAPI = null; });
      await page.getByRole('button', {name: 'Iniciar voz'}).click();
      await page.locator('.lina-companion[data-animation="unavailable"]').waitFor();
      await chat.fill('Qual é o saldo exato?');
      await chat.press('Enter');
      await page.getByText(/Não consigo confirmar esse valor/).waitFor();
      assert.equal(assistantRequests, 1, 'The two guided tours and their follow-ups stay local');

      // Inject SDK events locally so this check requires neither credentials nor microphone access.
      await page.evaluate(() => { window.DAMLU_VAPI = {publicKey: 'test', assistantId: 'test'}; });
      await page.getByRole('button', {name: 'Iniciar voz'}).click();
      const voice = page.getByRole('dialog', {name: 'Conversa com a Lina'});
      await voice.locator('.lina-portrait[data-lina3d="ready"]').waitFor();
      await voice.getByText('Lina está ouvindo').waitFor();
      await page.evaluate(() => window.testVoice.emit('message', {
        type: 'transcript', transcriptType: 'final', role: 'user', transcript: 'Como funciona o app?'
      }));
      await voice.getByText('Lina está pensando').waitFor();
      await page.evaluate(() => window.testVoice.emit('speech-start'));
      await voice.getByText('Lina está falando').waitFor();
      await page.keyboard.press('Escape');
      await voice.waitFor({state: 'detached'});
      await page.locator('.lina-companion .lina-portrait[data-lina3d="ready"]').waitFor();
      await page.getByRole('button', {name: 'Fechar conversa'}).click();
      await page.goto(`${base}#token`);
      await page.locator('.lina-companion .lina-portrait[data-lina3d="ready"]').waitFor();
      await page.waitForTimeout(300);
      await page.screenshot({path: `${out}/painel-cotas.png`});

      const timeline = page.getByRole('region', {name: 'Linha do tempo das suas cotas'});
      const custody = page.getByRole('region', {name: 'Em custódia'});
      const guide = page.locator('#share-cycle-guide');
      assert.equal(await timeline.getByRole('button', {name: 'Custódia', exact: true}).count(), 0);
      assert.equal(await guide.getAttribute('open'), null);
      await guide.locator('summary').click();
      for (const stage of ['Emissão', 'Custódia', 'Transferência', 'Bloqueio', 'Resgate']) {
        const step = guide.getByRole('button', {name: stage, exact: true});
        await step.click();
        assert.equal(await step.getAttribute('aria-pressed'), 'true');
      }

      const verifier = page.getByRole('region', {name: 'Verifique sua cota'});
      const wallet = verifier.getByLabel('Endereço da carteira em Sepolia');
      await verifier.getByRole('button', {name: 'Usar carteira de exemplo'}).click();
      assert.match(await wallet.inputValue(), /^0x[0-9a-f]{40}$/);
      await verifier.getByRole('button', {name: 'Consultar saldo e eventos'}).click();
      await verifier.getByText(/Dados simulados da demonstração/).waitFor();
      await verifier.getByText('162 cotas', {exact: true}).waitFor();
      const pending = verifier.locator('details').filter({hasText: 'Pendente'});
      await pending.locator('summary').click();
      await pending.getByText(/ainda aguarda confirmação/).waitFor();
      assert.equal(await verifier.getByRole('link', {name: /Etherscan/}).count(), 0);

      await page.goto(`${base}#pix`);
      const charge = page.waitForResponse(response => response.url() === new URL('/api/orders', base).href &&
        response.request().method() === 'POST' && response.ok());
      await page.getByRole('button', {name: 'Gerar Pix de demonstração'}).click();
      const {order} = await (await charge).json();
      await page.getByRole('button', {name: 'Simular pagamento'}).click();
      await page.getByRole('button', {name: /Confirmar Pix/}).click();
      await page.getByRole('button', {name: /Ir à carteira/}).click();
      assert.deepEqual(await custody.locator('.share-custody-facts dd').allTextContents(), [String(order.shares), '0', String(order.shares)]);
      await custody.getByText('A primeira carência do Pix termina em', {exact: false}).waitFor();
      assert.equal(await timeline.locator('details').count(), 1);
      const issued = timeline.locator('details').filter({hasText: /Emissão de cotas via Pix.*Confirmado/s});
      await issued.locator('summary').click();
      await issued.getByText(/passaram a compor sua posição/).waitFor();
      await issued.getByRole('button', {name: 'Ver comprovante técnico'}).click();
      const receipt = page.getByRole('dialog', {name: 'Comprovante técnico'});
      assert.equal(JSON.parse(await receipt.locator('pre').textContent()).orderId, order.id);
      await receipt.getByRole('button', {name: 'Fechar'}).click();
      console.log('D05: linha do tempo da própria conta com explicação e comprovante na Carteira.');
    }
    await context.close();
  }
  const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  await page.goto(base);
  await page.locator('.cinematic-stage.scene-ready').waitFor();
  assert.equal(await page.locator('.cinematic-canvas canvas').count(),1);
  await page.close();

  const noWebGL = await browser.newPage();
  await noWebGL.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, options) {
      return type.startsWith('webgl') ? null : getContext.call(this, type, options);
    };
  });
  await noWebGL.goto(base);
  await noWebGL.locator('.cinematic-stage.scene-unavailable').waitFor();
  assert(await noWebGL.locator('.cinematic-fallback').isVisible());
  await noWebGL.screenshot({path:`${out}/fallback.png`});
  await noWebGL.getByRole('link', {name: 'Lina', exact: true}).press('Enter');
  await noWebGL.locator('#lina h2').waitFor();
  assert.equal(await noWebGL.evaluate(() => document.activeElement.id), 'lina-title');
  assert(await noWebGL.locator('#lina .lina-illustration').isVisible());
  await noWebGL.close();

  if(process.env.LANDING_RECORD_VIDEO==='1') {
    const videoContext=await browser.newContext({viewport:{width:1280,height:800},recordVideo:{dir:out,size:{width:960,height:600}}});
    const videoPage=await videoContext.newPage();
    await videoPage.goto(base);
    await videoPage.locator('.cinematic-stage.scene-ready').waitFor();
    await videoPage.waitForTimeout(400);
    const end=await videoPage.locator('.chapter-final').evaluate(section=>section.offsetTop);
    for(let y=0;y<=end;y+=55) { await videoPage.evaluate(value=>window.scrollTo(0,value),y); await videoPage.waitForTimeout(35); }
    await videoPage.waitForTimeout(400);
    await videoPage.close();
    await videoContext.close();
    await copyFile(await videoPage.video().path(),`${out}/journey.webm`);
  }
  assert.deepEqual(failures,[]);
  console.log('Landing: capítulos, reversão, Lina, navegação e fallback validados.');
} finally { await browser.close(); server?.kill(); }
