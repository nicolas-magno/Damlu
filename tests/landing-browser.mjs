import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, copyFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';
import { checkInvestorJourney, finishPlacement } from './investor-browser.mjs';

const port = Number(process.env.LANDING_TEST_PORT || 4179);
const server = process.env.LANDING_URL ? null : spawn(process.execPath, ['server/server.mjs'], {
  env: {
    ...process.env,
    PORT: String(port),
    DAMLU_DATA_FILE: resolve('/tmp', `damlu-landing-${process.pid}.json`),
    PIX_WEBHOOK_SECRET: 'demo-browser-test-only-local',
    // Multiple fresh browser contexts load all their assets from the same local IP.
    DAMLU_API_RATE_WINDOW_MS: '1000'
  },
  stdio: 'inherit'
});
const base = process.env.LANDING_URL || `http://127.0.0.1:${port}/`;
const out = process.env.LANDING_SCREENSHOT_DIR
  ? resolve(process.env.LANDING_SCREENSHOT_DIR) : await mkdtemp(join(tmpdir(), 'damlu-landing-'));
await mkdir(out,{recursive:true});
if (server) {
  for (let attempt = 0; attempt < 25; attempt++) {
    if (await fetch(base).then(result => result.ok).catch(() => false)) break;
    await new Promise(done => setTimeout(done, 100));
  }
}
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN || undefined,headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const failures=[];
const ctaName = /Acessar conta/i;

async function assertNoOverflow(page) {
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'Horizontal overflow');
}

async function assertLinaHasRoom(section) {
  const overlaps = await section.evaluate(el => {
    const slot = el.querySelector('[data-lina-slot]').getBoundingClientRect();
    return [...el.querySelectorAll('h2, .lina-details, .final-action')].some(node => {
      const box = node.getBoundingClientRect();
      return slot.left < box.right && slot.right > box.left &&
        slot.top < box.bottom && slot.bottom > box.top;
    });
  });
  assert.equal(overlaps, false, 'Lina overlaps chapter text or controls');
}

async function assertOpeningLayout(page) {
  await page.evaluate(() => window.scrollTo(0, 0));
  const opening = page.locator('.chapter-opening');
  assert.deepEqual(await opening.locator('h1, p, a').evaluateAll(nodes => nodes.map(node => node.tagName)), ['H1']);
  assert.equal(await page.getByRole('progressbar', {name:'Progressão na página'}).getAttribute('value'), '0');
  await page.getByRole('link', {name: ctaName}).click({trial:true});
}

function disableWebGL() {
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, options) {
    return type.startsWith('webgl') ? null : getContext.call(this, type, options);
  };
}

async function assertFocus(locator) {
  const focusError = await locator.evaluate(element => element === document.activeElement
    ? '' : 'Unexpected focus: ' + document.activeElement?.outerHTML.slice(0, 180));
  assert.equal(focusError, '');
}

async function openLinaOptions(page) {
  const menu = page.locator('[aria-controls="lina-companion-options"]');
  if (await menu.getAttribute('aria-expanded') !== 'true') {
    await page.getByRole('button', { name: 'Mostrar opções da Lina' }).press('Enter');
    await assertFocus(menu);
  }
  assert.equal(await menu.getAttribute('aria-expanded'), 'true');
}

async function openChat(page) {
  await openLinaOptions(page);
  await page.getByRole('button', {name: 'Abrir chat'}).press('Enter');
  await assertFocus(page.getByRole('textbox', {name: 'Mensagem para Lina'}));
}

async function openLoginByKeyboard(page) {
  const cta = page.getByRole('link', {name: ctaName});
  for (let index = 0; index < 20 && !(await cta.evaluate(el => el === document.activeElement)); index++) {
    await page.keyboard.press('Tab');
  }
  await assertFocus(cta);
  const activated = await page.evaluate(() => performance.now());
  await page.keyboard.press('Enter');
  const heading = page.getByRole('heading', {name: 'Login'});
  await heading.waitFor();
  await assertFocus(heading);
  await page.keyboard.press('Tab');
  await assertFocus(page.getByLabel('E-mail'));
  await page.getByRole('button', {name: 'Entrar com e-mail'}).click({trial: true});
  const actionable = await page.evaluate(() => performance.now());
  await assertNoOverflow(page);
  return { actionable: Math.round(actionable), transition: Math.round(actionable - activated) };
}

async function frameRate(page, duration = 1500) {
  return page.evaluate(ms => new Promise(done => {
    const stage = document.querySelector('.cinematic-stage');
    const start = performance.now();
    const first = Number(stage.dataset.renderFrames);
    function sample(now) {
      if (now - start < ms) requestAnimationFrame(sample);
      else done(Math.round(1000 * (Number(stage.dataset.renderFrames) - first) / (now - start)));
    }
    requestAnimationFrame(sample);
  }), duration);
}
try {
  const layouts = [['desktop', {width:1440,height:900}], ['tablet', {width:768,height:1024}], ['mobile', {width:390,height:844}]];
  for (const [name, viewport] of layouts) {
    if (process.env.LANDING_VIEWPORT && process.env.LANDING_VIEWPORT !== name) continue;
    const context=await browser.newContext({viewport,deviceScaleFactor:1,hasTouch:name==='mobile'});
    context.setDefaultTimeout(15000);
    const page=await context.newPage();
    page.on('pageerror',error=>failures.push(`${name}: ${error.message}`));
    const early = await context.newPage();
    await early.route('**/landing-scene.js', route => route.abort());
    await early.goto(base);
    assert.equal(await early.locator('.cinematic-canvas canvas').count(), 0);
    const loginTime = await openLoginByKeyboard(early);
    if (name === 'desktop') {
      await early.route('**/api/auth/start', route => route.fulfill({
        status: 503, json: {message: 'Serviço temporariamente indisponível.'}
      }));
      const email = early.getByLabel('E-mail');
      await email.fill('login-retry@example.test');
      const submit = early.getByRole('button', {name: 'Entrar com e-mail'});
      await submit.press('Enter');
      await early.getByRole('alert').filter({hasText: 'tente entrar novamente'}).waitFor();
      assert(await submit.isEnabled());
      await assertFocus(submit);
      assert.equal(await email.inputValue(), 'login-retry@example.test');
    }
    await early.close();
    page.on('console', message => {
      if (message.type() === 'error' && /webgl|gl_invalid|shader error/i.test(message.text())) {
        failures.push(`${name}: ${message.text()}`);
      }
    });
    if (name === 'desktop') {
      const textureRequested = Promise.withResolvers();
      const releaseTexture = Promise.withResolvers();
      await page.route('**/earth-damlu.webp', async route => {
        textureRequested.resolve();
        await releaseTexture.promise;
        await route.continue();
      });
      try {
        await page.goto(base);
        await textureRequested.promise;
        assert.equal(await page.locator('.cinematic-fallback').isVisible(), false);
        assert.equal(await page.locator('.cinematic-canvas canvas').isVisible(), false);
      } finally {
        releaseTexture.resolve();
      }
    } else await page.goto(base);
    await assertNoOverflow(page);
    const heading=page.getByRole('heading',{level:1});
    assert.equal((await heading.getAttribute('aria-label')),'Seu dinheiro sem fronteiras.');
    await page.locator('.cinematic-stage.scene-ready').waitFor({timeout:15000});
    assert.equal(await page.locator('.cinematic-fallback').isVisible(), false);
    const sceneReady = await page.evaluate(() => Math.round(performance.now()));
    await page.locator('.cinematic-stage[data-lina3d="ready"]').waitFor({timeout:20000});
    const ready = await page.evaluate(() => Math.round(performance.now()));
    const asset = name === 'mobile' ? 'lina-mobile.glb' : 'lina.glb';
    assert(await page.evaluate(filename => performance.getEntriesByType('resource').some(entry => entry.name.endsWith(filename)), asset));
    assert.equal(await page.locator('.cinematic-canvas canvas').count(),1);
    if (name === 'mobile') await assertOpeningLayout(page);
    const positions=name==='tablet'?[0,2,4]:[0,1,2,3,4];
    for(const index of positions) {
      await page.evaluate(i=>window.scrollTo({top:document.querySelectorAll('.cinematic-chapter[data-chapter]')[i].offsetTop,behavior:'instant'}),index);
      await page.waitForFunction(i=>Math.abs(Number(document.querySelector('.cinematic-stage').dataset.renderProgress)-i)<.09,index,{timeout:10000});
      await page.waitForTimeout(index === 0 ? 500 : 200);
      if(index===3) assert.equal(await page.locator('.cinematic-stage').getAttribute('data-lina-gesture'),'greeting');
      if(index===4) assert.equal(await page.locator('.cinematic-stage').getAttribute('data-lina-gesture'),'celebrating');
      if (index >= 3) await assertLinaHasRoom(page.locator('.cinematic-chapter').nth(index));
      if (index === 1) {
        const point = page.getByRole('button', {name: 'Lisboa'});
        if (name === 'mobile') await point.tap();
        else await point.press('Enter');
        assert.equal(await point.getAttribute('aria-pressed'), 'true');
        assert.match(await page.locator('.globe-connections [role="status"]').textContent(), /euros/);
      }
      await page.screenshot({path:`${out}/${name}-${Math.round(index*25)}.png`,animations:'disabled'});
      if (index === 3) {
        const lina = page.getByRole('button', {name: 'Interagir com a Lina'});
        if (name === 'mobile') await lina.tap();
        else {
          await lina.hover();
          await page.waitForFunction(() => document.querySelector('.cinematic-stage').dataset.linaGesture === 'curious');
          await lina.press('Enter');
        }
        const chatLink = page.getByRole('link', {name: 'Abrir chat com a Lina'});
        assert.equal(await chatLink.getAttribute('href'), '#home?lina=chat');
        assert.equal(await lina.getAttribute('aria-expanded'), 'true');
        await page.keyboard.press('Escape');
        assert.equal(await lina.getAttribute('aria-expanded'), 'false');
      }
    }
    // Reverse scroll must return the same shared scene to its opening state.
    await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
    await page.waitForFunction(()=>Number(document.querySelector('.cinematic-stage').dataset.renderProgress)<.09);
    if(name==='mobile') {
      const menu=page.getByRole('button',{name:/Abrir menu/i});
      await menu.click();
      assert.equal(await menu.getAttribute('aria-expanded'),'true');
      await menu.press('Tab');
      await page.keyboard.press('Escape');
      await assertFocus(menu);
      assert.equal(await menu.getAttribute('aria-expanded'),'false');
    }
    const fps = await frameRate(page);
    assert.equal(await page.getByRole('button', {name: 'Efeitos 3D'}).count(), 0);
    assert.equal(await page.locator('.cinematic-canvas canvas').count(), 1);
    await page.getByRole('link',{name:/Acessar conta/i}).click();
    await page.getByRole('heading',{name:/login/i}).waitFor();
    if(name==='desktop') await page.screenshot({path:`${out}/login.png`});
    const timing=await page.evaluate(()=>({fcp:performance.getEntriesByName('first-contentful-paint')[0]?.startTime,dom:performance.getEntriesByType('navigation')[0]?.domContentLoadedEventEnd}));
    console.log(`${name}: FCP ${Math.round(timing.fcp??-1)} ms; login acionável ${loginTime.actionable} ms desde a navegação (${loginTime.transition} ms após Enter, cena bloqueada); cena pronta ${sceneReady} ms; Lina pronta ${ready} ms; cena ${fps} quadros/s (Chrome SwiftShader).`);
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
      await routePage.getByRole('button', {name:'Buscar funcionalidades'}).click();
      const search = routePage.getByRole('dialog', {name:'Funcionalidades'});
      await search.getByRole('searchbox').fill('cambio');
      await search.getByRole('link', {name:/Câmbio e conversão/i}).click();
      await routePage.waitForURL('**/#simulation/cambio');
      await context.clearCookies();
      await routePage.goto(base);
      await routePage.locator('#lina').evaluate(section => section.scrollIntoView({behavior: 'instant'}));
      await routePage.getByRole('button', {name: 'Interagir com a Lina'}).click();
      await routePage.getByRole('link', {name: 'Abrir chat com a Lina'}).click();
      await routePage.getByRole('heading', {name: /login/i}).waitFor();
      await routePage.getByLabel('E-mail').fill('landing-lina-chat@example.test');
      await routePage.getByRole('button', {name: 'Entrar com e-mail'}).click();
      await routePage.locator('#chat-input').waitFor();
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
      const chatResponse = Promise.withResolvers();
      await page.route('**/api/chat', async route => {
        assistantRequests++;
        await chatResponse.promise;
        await route.fulfill({status: 503});
      });
      await page.getByLabel('E-mail').fill('lina-browser@example.test');
      await page.getByRole('button', {name: 'Entrar com e-mail'}).click();
      await page.locator('.lina-portrait[data-lina3d="ready"]').waitFor({timeout:20000});
      await page.locator('.lina-portrait canvas').evaluate(canvas => { canvas.dataset.qa = 'persistent'; });
      await page.screenshot({path: `${out}/painel-portfolio.png`});
      await openChat(page);
      const chat = page.locator('#chat-input');
      await chat.fill('Lina, me explique tudo sobre a aplicação');
      await chat.press('Enter');
      await page.getByText(/demonstração educativa com valores/).waitFor();
      await page.locator('.lina-tour-areas').getByRole('button', {name: 'Câmbio', exact: true}).click();
      await page.getByRole('link', {name: 'Abrir tela · Câmbio'}).press('Enter');
      await page.waitForURL('**/#simulation/cambio');
      await page.getByRole('button', {name: 'Fechar conversa'}).press('Enter');
      await assertFocus(page.getByRole('button', {name: 'Abrir chat'}));
      assert.equal(await page.locator('.lina-portrait canvas').getAttribute('data-qa'), 'persistent');
      await page.screenshot({path: `${out}/painel-cambio.png`});
      await openChat(page);
      await chat.fill('Lina, tell me everything about the app');
      await chat.press('Enter');
      await page.getByText(/educational demo with fictional amounts/).waitFor();
      await page.locator('.lina-tour-areas').getByRole('button', {name: 'Assets', exact: true}).click();
      await page.getByRole('link', {name: 'Open screen · Assets'}).press('Enter');
      await page.waitForURL('**/#assets');
      await chat.press('Escape');
      await assertFocus(page.getByRole('button', {name: 'Abrir chat'}));
      await page.keyboard.press('Escape');
      await assertFocus(page.getByRole('button', {name: 'Mostrar opções da Lina'}));
      await page.screenshot({path: `${out}/painel-ativos.png`});
      await openLinaOptions(page);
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
      await assertFocus(chat);
      assert.match(await chat.evaluate(el => el.getAttribute('aria-describedby')), /lina-voice-error/);
      await page.getByRole('alert').filter({hasText: 'O chat continua disponível'}).waitFor();
      await chat.fill('Qual é o saldo exato?');
      await chat.press('Enter');
      const history = page.getByRole('log', {name:'Histórico da conversa'});
      await page.getByRole('status').filter({hasText: 'Lina está escrevendo…'}).waitFor();
      assert.equal(await history.getAttribute('aria-busy'), 'true');
      assert.equal(await chat.inputValue(), '');
      const draft = 'Onde confiro as taxas?';
      await chat.fill(draft);
      await chat.press('Tab');
      const dictate = page.getByRole('button', {name: 'Ditar mensagem'});
      await assertFocus(dictate);
      chatResponse.resolve();
      await history.getByText(/Não consigo confirmar esse valor/).waitFor();
      assert.equal(await history.getAttribute('aria-busy'), 'false');
      assert.equal(await chat.inputValue(), draft, 'A late response must preserve the next draft');
      await assertFocus(dictate);
      await page.getByText('Guia local da demonstração').waitFor();
      assert.equal(assistantRequests, 1, 'The two guided tours and their follow-ups stay local');

      // Inject SDK events locally so this check requires neither credentials nor microphone access.
      await page.evaluate(() => { window.DAMLU_VAPI = {publicKey: 'test', assistantId: 'test'}; });
      await page.getByRole('button', {name: 'Iniciar voz'}).click();
      const voice = page.getByRole('dialog', {name: 'Conversa com a Lina'});
      await assertFocus(voice.getByRole('button', {name: 'Encerrar chamada'}));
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
      await assertFocus(page.getByRole('button', {name: 'Iniciar voz'}));
      await page.locator('.lina-companion .lina-portrait[data-lina3d="ready"]').waitFor();
      await page.getByRole('button', {name: 'Fechar conversa'}).click();
      assert.equal(await page.locator('#jury-route, #investor-search').count(), 0);
      assert.equal(await page.getByRole('button', {name:'Buscar', exact:true}).count(), 0);
      const investorNav = page.getByRole('navigation', {name:'Navegação principal'});
      await investorNav.getByRole('button', {name:'Aprender'}).press('Enter');
      await page.getByRole('heading', {name:'Escolha sua trilha'}).waitFor();
      await page.getByRole('button', {name:/^Adulto/}).press('Enter');
      await finishPlacement(page, 'adult');
      await page.getByRole('heading', {name:'Trilha da Lina'}).waitFor();
      await page.locator('[data-lesson="cota"]').press('Enter');
      await assertFocus(page.getByRole('heading', {name:'O que é uma cota?'}));
      assert.equal(await page.getByRole('dialog', {name:'Converse com a Lina'}).count(), 0);
      await page.getByRole('button', {name:'Trilha', exact:true}).press('Enter');
      await investorNav.getByRole('button', {name:'Planejar e proteger'}).press('Enter');
      await page.getByText('Ferramentas de verificação', {exact:true}).click();
      const vault = page.getByRole('region', {name:'Cofre de documentos fictícios'});
      await vault.getByText('Nenhum documento adicionado.').waitFor();
      await vault.getByRole('button', {name:'Adicionar comprovante fictício'}).click();
      await vault.getByLabel('Endereço').waitFor();
      await vault.getByRole('button', {name:/Confirmar campos de/}).click();
      await vault.getByText('Campos confirmados', {exact:true}).waitFor();
      await vault.getByLabel('Consultar campos confirmados').fill('qual é o endereço?');
      await vault.getByRole('button', {name:'Consultar documentos'}).click();
      await vault.getByText(/CEP 01001-000/).waitFor();
      await investorNav.getByRole('button', {name:'Carteira'}).press('Enter');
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
      await guide.getByRole('button', {name: 'Transferência', exact: true}).press('Enter');
      await guide.getByText(/As duas carteiras precisam estar aprovadas/).waitFor();

      const verifier = page.getByRole('region', {name: 'Verifique sua cota'});
      const wallet = verifier.getByLabel('Endereço da carteira em Sepolia');
      await wallet.fill('0x1234');
      await verifier.getByRole('button', {name: 'Consultar saldo e eventos'}).press('Enter');
      await verifier.getByRole('status').filter({hasText: '40 dígitos hexadecimais'}).waitFor();
      await verifier.getByRole('button', {name: 'Usar carteira de exemplo'}).click();
      assert.match(await wallet.inputValue(), /^0x[0-9a-f]{40}$/);
      await verifier.getByRole('button', {name: 'Consultar saldo e eventos'}).click();
      await verifier.getByText(/Dados simulados da demonstração/).waitFor();
      await verifier.getByText('162 cotas', {exact: true}).waitFor();
      const pending = verifier.locator('details').filter({hasText: 'Pendente'});
      await pending.locator('summary').click();
      await pending.getByText(/ainda aguarda confirmação/).waitFor();
      await pending.getByText(/162 → 162/).waitFor();
      assert.equal(await verifier.getByRole('link', {name: /Etherscan/}).count(), 0);
      const linaHelp = verifier.locator('#lina-help-token');
      await linaHelp.locator('summary').press('Enter');
      await linaHelp.getByText(/A titularidade registra a quem a cota pertence/).waitFor();
      assert.equal(await linaHelp.getByRole('link', {name: /Consultar fonte/}).getAttribute('href'), './fixtures/eventos-cotas-ficticios.json');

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
      const investorPage = await browser.newPage({ viewport });
      try {
        await investorPage.goto(new URL('#login', base).href);
        await investorPage.getByLabel('E-mail').fill('investor-journey@example.test');
        await investorPage.getByRole('button', {name: 'Entrar com e-mail'}).click();
        await investorPage.waitForURL('**/#home');
        await investorPage.route('**/v1/assistant/turn', route => route.fulfill({status: 503}));
        await checkInvestorJourney(investorPage, base);
      } finally {
        await investorPage.close();
      }
    }
    await context.close();
  }
  const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  await page.goto(base);
  await page.locator('.cinematic-stage.scene-ready').waitFor({timeout:15000});
  await page.getByRole('button', { name: 'Abrir menu' }).click();
  const canvasBeforeLanguage = await page.locator('.cinematic-canvas canvas').elementHandle();
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  await page.getByRole('heading', { name: 'Your money without borders.' }).waitFor();
  assert.equal(await page.locator('.cinematic-canvas canvas').evaluate((canvas, original) => canvas === original, canvasBeforeLanguage), true);
  assert.equal(await page.locator('html').getAttribute('lang'), 'en');
  await page.reload();
  await page.getByRole('link', { name: 'Sign in' }).click();
  await page.getByRole('heading', { name: 'Sign in' }).waitFor();
  await page.reload();
  assert.equal(await page.locator('html').getAttribute('lang'), 'en-US');
  await page.getByLabel('Email').fill('demo@localhost');
  await page.getByRole('button', { name: 'Sign in with email' }).click();
  await page.getByRole('alert').filter({ hasText: 'Enter a valid fictional email address.' }).waitFor();
  await page.getByRole('link', { name: 'damlu.' }).click();
  await page.getByRole('button', { name: 'Open menu' }).click();
  assert.equal(await page.getByRole('button', { name: 'EN', exact: true }).getAttribute('aria-pressed'), 'true');
  await page.getByRole('button', { name: 'PT', exact: true }).click();
  await page.getByRole('button', { name: 'Abrir menu' }).click();
  await page.getByRole('heading', { name: 'Seu dinheiro sem fronteiras.' }).waitFor();
  await page.locator('.cinematic-stage.scene-ready').waitFor({timeout:15000});
  assert.equal(await page.locator('.cinematic-canvas canvas').count(), 1);
  assert.equal(await page.locator('.cinematic-fallback, .lina-illustration').count(), 0);
  await openLoginByKeyboard(page);
  await page.close();

  const noWebGL = await browser.newPage({viewport:{width:390,height:844}});
  await noWebGL.addInitScript(disableWebGL);
  await noWebGL.goto(base);
  await noWebGL.locator('.cinematic-stage.scene-unavailable').waitFor();
  assert.equal(await noWebGL.locator('.cinematic-fallback').count(), 0);
  await assertOpeningLayout(noWebGL);
  await noWebGL.screenshot({path:`${out}/fallback.png`, animations:'disabled'});
  await assertNoOverflow(noWebGL);
  await noWebGL.getByRole('button', {name: 'Abrir menu'}).press('Enter');
  await noWebGL.getByRole('link', {name: 'Lina', exact: true}).press('Enter');
  await noWebGL.locator('#lina h2').waitFor();
  assert.equal(await noWebGL.evaluate(() => document.activeElement.id), 'lina-title');
  assert.equal(await noWebGL.locator('#lina .lina-illustration').count(), 0);
  await noWebGL.goto(base);
  await openLoginByKeyboard(noWebGL);
  await noWebGL.close();

  // A 390×844 output at 2× with 195×422 CSS pixels exercises zoom and reflow together.
  for (const webGL of [true, false]) {
    const zoom = await browser.newPage({viewport:{width:195,height:422},deviceScaleFactor:2});
    if (!webGL) await zoom.addInitScript(disableWebGL);
    await zoom.goto(base);
    if (webGL) await zoom.locator('.cinematic-stage[data-lina3d="ready"]').waitFor({timeout:20000});
    else await zoom.locator('.cinematic-stage.scene-unavailable').waitFor();
    await assertNoOverflow(zoom);
    const mode = webGL ? 'webgl' : 'fallback';
    await zoom.screenshot({path:`${out}/mobile-200-${mode}-inicio.png`, animations:'disabled'});
    await assertOpeningLayout(zoom);
    await zoom.screenshot({path:`${out}/mobile-200-${mode}-cta.png`, animations:'disabled'});
    await zoom.getByRole('link', {name: ctaName}).press('Enter');
    await assertFocus(zoom.getByRole('heading', {name:'Login'}));
    await assertNoOverflow(zoom);
    await zoom.close();
  }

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
  console.log('Landing: capítulos, reversão, Lina, navegação e fallback validados. Capturas em ' + out);
} finally { await browser.close(); server?.kill(); }
