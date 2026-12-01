import assert from 'node:assert/strict';
import test from 'node:test';
import {chromium} from 'playwright-core';
import {startLocalServer} from './server-fixture.mjs';

test('Chrome local verifica registro, exemplos pré-assinatura, escape no DOM e protocolo de revisão', {timeout:25000}, async t => {
  const {base} = await startLocalServer(t);
  const browser = await chromium.launch({
    executablePath:process.env.DAMLU_CHROME ?? '/usr/bin/google-chrome', args:['--no-sandbox']
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(7000);
  await page.route('**/*', route => {
    if (new URL(route.request().url()).origin !== base.origin) return route.abort();
    if (new URL(route.request().url()).pathname === '/fixtures/politica-kyc.md') {
      return route.fulfill({contentType:'text/markdown; charset=utf-8',
        body:'# Política KYC da fixture\n\nEste texto contém <em data-marker="lab">um marcador</em>.'});
    }
    return route.continue();
  });
  await page.goto(new URL('#trust',base).href);
  await page.getByLabel('E-mail').fill('security-browser@example.test');
  await page.getByRole('button',{name:'Entrar com e-mail'}).click();
  await page.getByText('Assinatura verificada',{exact:true}).waitFor();
  await page.getByRole('heading',{name:'Primeiros 30 minutos de um incidente'}).waitFor();
  await page.getByText('Inspeção técnica de transação',{exact:true}).click();
  const preview = page.locator('#trust-preview');
  await page.getByRole('button',{name:'Transferência legítima'}).click();
  await preview.getByText('Baixo',{exact:true}).waitFor();
  assert.match(await preview.getByRole('row',{name:/Saldo/}).textContent(), /1\.237,5/);
  await page.getByRole('button',{name:'Aprovação ilimitada suspeita'}).click();
  await preview.getByText('Perigo',{exact:true}).waitFor();
  assert.match(await preview.getByRole('row',{name:/Permissão/}).textContent(), /Ilimitado/);
  await page.getByRole('button',{name:'Contrato desconhecido'}).click();
  await preview.getByText(/operação não foi reconhecid/).waitFor();

  await page.goto(new URL('#compliance',base).href);
  await page.getByRole('button',{name:'Política KYC',exact:true}).click();
  const document = page.locator('#policy-document');
  await document.getByText(/Este texto contém/).waitFor();
  assert.match(await document.textContent(), /<em data-marker="lab">um marcador<\/em>/);
  assert.equal(await document.locator('em, [data-marker="lab"]').count(),0);
  const question = page.getByRole('textbox',{name:'Pergunta sobre regras'});
  await question.fill('Qual é o clima em Marte?');
  await page.getByRole('button',{name:'Perguntar'}).click();
  await page.getByRole('button',{name:'Encaminhar à análise humana'}).click();
  assert.match(await page.locator('#policy-protocol').textContent(), /DAMLU-[0-9A-F]{8}/);
});
