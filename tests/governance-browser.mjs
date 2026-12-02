import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { verifySuccessionBrowser } from './succession-browser.mjs';

const temp = await mkdtemp(join(tmpdir(), 'damlu-governance-'));
const server = spawn(process.execPath, ['server/server.mjs'], {
  env: { ...process.env, PORT: '0', DAMLU_ASSISTANT_PORT: '1', DAMLU_SUCCESSION_DEMO_CLOCK: '1', DAMLU_TRUSTED_PROXY_IP: '127.0.0.1', DAMLU_DATA_FILE: join(temp, 'payments.json'),
    PIX_WEBHOOK_SECRET: 'fictional-governance-browser-check' },
  stdio: ['ignore', 'pipe', 'inherit']
});
let browser;
try {
  const base = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Server did not start')), 5000);
    server.once('exit', code => { clearTimeout(timer); reject(new Error('Server exited with code ' + code)); });
    server.stdout.once('data', chunk => {
      clearTimeout(timer);
      resolve(String(chunk).match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0]);
    });
  });
  assert(base);
  browser = await chromium.launch({ executablePath: process.env.CHROME_BIN, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  await page.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
  await page.route('**/config.js', route => route.fulfill({
    contentType: 'text/javascript', body: 'window.DAMLU_VAPI = null;'
  }));
  await page.route('**/vapi-sdk.js', route => route.fulfill({
    contentType: 'text/javascript',
    body: `export default class TestVoice {
      events = new Map();
      muted = false;
      on(name, handler) { this.events.set(name, handler); }
      async start() {
        this.events.get('call-start')();
        return { assistant: { voice: { voiceId: 'Clara' } } };
      }
      stop() { this.events.get('call-end')(); }
      isMuted() { return this.muted; }
      setMuted(value) { this.muted = value; }
    }`
  }));
  await page.route('**/testnet-config.js', route => route.fulfill({
    contentType: 'text/javascript',
    body: `window.DAMLU_TESTNET = { contracts: { DamluMarket: { address: "0x${'3'.repeat(40)}" } } };`
  }));
  await page.addInitScript(() => {
    window.marketRequests = [];
    window.ethereum = { async request({ method, params }) {
      window.marketRequests.push(method);
      if (method === 'eth_accounts') return ['0x' + '1'.repeat(40)];
      if (method === 'eth_chainId') return '0xaa36a7';
      if (method === 'eth_call' && !params[0].from) {
        return '0x4e384e167cf2abc5b69a068b20d5082f5c6231ee861569cc139857d91246cf10';
      }
      if (method === 'eth_call' && !window.marketUnlocked) {
        const until = BigInt(Math.floor(Date.now() / 1000) + 12 * 86400 - 1);
        throw Object.assign(new Error('LockupActive'), {
          data: '0x5802090c' + '0'.repeat(24) + '1'.repeat(40) + until.toString(16).padStart(64, '0')
        });
      }
      if (method === 'eth_call') return '0x';
      if (method === 'eth_estimateGas') return '0xc350';
      if (method === 'eth_gasPrice') return '0x3b9aca00';
      if (method === 'eth_sendTransaction') return '0x' + 'a'.repeat(64);
      throw new Error('Unexpected wallet request ' + method);
    } };
  });
  page.on('pageerror', error => errors.push(error.message));
  const visit = hash => page.goto(base + '#' + hash);

  await visit('sandbox');
  await page.getByLabel('E-mail').fill('governanca@example.test');
  await page.getByRole('button', { name: 'Entrar com e-mail' }).click();
  await page.waitForURL('**/#sandbox');
  await page.getByText('Explorar registros fictícios de custódia').click();
  const event = page.locator('li').filter({ has: page.locator('[data-event="evt-003"]') });
  await event.getByText('Sem link público para este evento.').waitFor();
  assert.match(await event.innerText(), /172 → 172/);
  assert.equal(await event.getByRole('link').count(), 0);
  console.log('D05 · evt-003 · evento fictício sem link público · 172 → 172 cotas');

  await visit('succession');
  await page.getByRole('button', { name: 'Simular: beneficiário não sabia do investimento' }).click();
  await page.getByRole('button', { name: 'Simular contestação', exact: true }).click();
  assert(await page.getByRole('button', { name: 'Registrar para revisão' }).isDisabled());
  assert(await page.getByRole('button', { name: 'Próxima etapa' }).isDisabled());
  await page.locator('#succession-condition').getByText(/Contestação em aberto/).waitFor();
  console.log('D06 · contestação em aberto · registro e avanço desabilitados');

  await verifySuccessionBrowser(browser, base);

  await visit('compliance');
  const question = page.getByRole('textbox', { name: 'Pergunta sobre regras' });
  const ask = page.getByRole('button', { name: 'Perguntar', exact: true });
  await question.fill('Quanto vou pagar de imposto de renda?');
  await ask.click();
  await page.getByRole('button', { name: 'Encaminhar à análise humana' }).click();
  assert.match(await page.locator('#policy-protocol').innerText(), /DAMLU-[0-9A-F]{8}/);
  await question.fill('Quando posso solicitar resgate? Quanto vou pagar de imposto de renda?');
  await ask.click();
  await page.getByText(/Versão 2\.0 · §7\.2 · Desde 2026-07-01/).waitFor();
  await page.getByRole('button', { name: 'Encaminhar à análise humana' }).click();
  await page.locator('#policy-protocol').waitFor();
  await page.locator('#policy-answer').getByText(/imposto de renda/).waitFor();
  console.log('D07 · protocolo simulado · resposta parcial mantém Regulamento v2 §7.2 e vigência');

  await visit('market');
  await page.getByRole('button', { name: 'Revisar proposta' }).first().click();
  assert(await page.locator('[data-action="investor-market-confirm"]').isDisabled());
  await page.locator('#market-order-block').getByText(/Saldo insuficiente/).waitFor();
  await page.getByText('Transferir em Sepolia', { exact: true }).click();
  await page.getByLabel('Carteira de destino aprovada').fill('0x' + '2'.repeat(40));
  await page.getByLabel('Unidades de EUR').fill('5');
  await page.getByRole('button', { name: 'Conferir regras e estimar taxa' }).click();
  await page.locator('#market-transfer-review').getByText(/Faltam 12 dias/).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Abrir carteira para assinar' }).count(), 0);
  const requests = await page.evaluate(() => window.marketRequests);
  assert(!requests.includes('eth_sendTransaction'));
  assert(!requests.includes('eth_requestAccounts'));
  await page.evaluate(() => { window.marketUnlocked = true; });
  const reviewTransfer = page.getByRole('button', { name: 'Conferir regras e estimar taxa' });
  await reviewTransfer.click();
  const confirmTransfer = page.getByRole('button', { name: 'Abrir carteira para assinar' });
  await confirmTransfer.waitFor();
  await page.locator('#market-transfer-review').getByText(/0,00005 ETH/).waitFor();
  assert(!(await page.evaluate(() => window.marketRequests)).includes('eth_sendTransaction'));
  await confirmTransfer.click();
  const transaction = page.getByRole('link', { name: 'Etherscan ↗', exact: true });
  assert.equal(await transaction.getAttribute('href'), 'https://sepolia.etherscan.io/tx/0x' + 'a'.repeat(64));
  console.log('D09 · saldo insuficiente e carência de 12 dias · gás e assinatura confirmada no provedor simulado');

  await visit('trust');
  await page.locator('#trust-input').fill('demo.damlu.local');
  await page.getByRole('button', { name: 'Verificar canal' }).click();
  await page.locator('#trust-result').getByText(/Canal conhecido/).waitFor();
  await page.locator('#trust-input').fill('canal-desconhecido.example');
  await page.getByRole('button', { name: 'Verificar canal' }).click();
  await page.locator('#trust-result').getByText('Canal não reconhecido').waitFor();
  await page.getByText('Inspeção técnica de transação').click();
  await page.getByRole('button', { name: 'Aprovação ilimitada suspeita' }).click();
  await page.locator('#trust-preview').getByText(/Delegar movimentação · Ilimitado/).waitFor();
  await page.locator('#tx-to').fill('0x' + '9'.repeat(40));
  await page.locator('#trust-preview').waitFor({ state: 'detached' });
  const help = page.locator('#lina-help-trust summary');
  await help.focus();
  await help.press('Enter');
  assert.match(await page.locator('#lina-help-trust a').getAttribute('href'), /registro-assinado/);
  await help.press('Escape');
  assert.equal(await page.locator('#lina-help-trust').getAttribute('open'), null);
  assert.equal(await help.evaluate(element => element === document.activeElement), true);
  console.log('D10 · canal desconhecido e permissão ilimitada · ajuda da Lina fechada pelo teclado');

  await help.press('Enter');
  const voice = page.locator('#lina-help-trust').getByRole('button', { name: 'Conversar por voz' });
  await voice.click();
  await page.getByText('Voz indisponível nesta sessão. O chat continua disponível.', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Fechar conversa' }).click();
  await page.evaluate(() => { window.DAMLU_VAPI = { publicKey: 'fixture', assistantId: 'fixture' }; });
  await voice.click();
  const call = page.getByRole('dialog', { name: 'Conversa com a Lina' });
  const mute = call.getByRole('button', { name: 'Silenciar microfone' });
  await mute.press('Space');
  assert.equal(await mute.getAttribute('aria-pressed'), 'true');
  await mute.press('Space');
  assert.equal(await mute.getAttribute('aria-pressed'), 'false');
  await page.keyboard.press('Escape');
  await call.waitFor({ state: 'detached' });
  console.log('Lina · texto sem credenciais · voz simulada com mudo e fechamento pelo teclado');

  await page.route('**/fixtures/registro-assinado.json', async route => {
    const response = await route.fetch();
    const registry = await response.json();
    registry.payload.version = 'fixture-adulterada';
    await route.fulfill({ response, json: registry });
  });
  await page.reload();
  await page.locator('#trust-input').fill('demo.damlu.local');
  await page.getByRole('button', { name: 'Verificar canal' }).click();
  await page.locator('#trust-result').getByText(/Assinatura inválida/).waitFor();
  assert.deepEqual(errors, []);
  console.log('D10 · assinatura inválida após alteração fictícia do registro');
} finally {
  await browser?.close();
  server.kill();
  await rm(temp, { recursive: true, force: true });
}
