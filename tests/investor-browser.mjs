import assert from 'node:assert/strict';

export async function checkInvestorJourney(page, base) {
  const button = name => page.getByRole('button', { name, exact: true });
  const visit = async screen => {
    await page.goto(new URL('#' + screen, base).href);
    await page.locator('#investor-screen h1').first().waitFor();
  };

  await visit('education');
  await page.locator('[data-lesson="0"]').click();
  await page.locator('#lesson-answer').fill('Uma fatia. <exemplo>');
  await page.locator('[data-action="check-lesson"]').click();
  await page.locator('[data-action="to-post"]').click();
  await page.locator('#lesson-answer').fill('Uma cota é uma parte de um fundo; lucro e direitos dependem das regras.');
  await page.locator('[data-action="check-lesson"]').click();
  await page.getByText('Comparar minhas explicações', { exact: true }).click();
  const comparison = page.locator('#lesson-explanations');
  await comparison.getByText('Uma fatia. <exemplo>', { exact: true }).waitFor();
  await comparison.getByText(/Uma cota é uma parte de um fundo/).waitFor();
  await page.getByRole('heading', { name: 'Quiz', exact: true }).waitFor();
  await page.locator('#profile').selectOption('teen');
  await page.locator('[data-lesson="3"]').click();
  assert.equal(await comparison.count(), 0);
  await page.locator('[data-lesson="0"]').click();
  await comparison.locator('summary').click();
  await comparison.getByText('Uma fatia. <exemplo>', { exact: true }).waitFor();
  console.log('D01: respostas por conceito revisitadas com quiz e perfil preservados.');

  await visit('simulation');
  await page.locator('#share-amount').fill('10.200');
  assert.equal(await page.locator('#share-ceiling').isVisible(), false);
  assert.deepEqual(await page.locator('[data-share-scenario] strong').allTextContents(), ['197 cotas', '179 cotas', '198 cotas']);
  await page.locator('#share-details summary').click();
  await page.locator('#share-ceiling').fill('3');
  await page.locator('#share-ceiling-status').getByText(/acima do teto de 3%/).waitFor();
  await page.locator('#share-shares').fill('197');
  await page.locator('#share-details').getByText(/10\.200,00 necessários/).waitFor();
  await page.locator('#share-details summary').click();
  await page.locator('#share-ceiling-status').getByText(/acima do teto de 3%/).waitFor();
  await page.locator('[data-share-scenario="1"]').click();
  const shared = await page.locator('#share-url').inputValue();
  await page.goto(shared);
  assert.equal(await page.locator('[data-share-scenario="1"]').getAttribute('aria-pressed'), 'true');
  await page.locator('.share-receipt').getByText('179 cotas', { exact: true }).waitFor();
  console.log('D02: 197, 179 e 198 cotas; teto, inverso e recibo compartilhável.');

  await visit('statement');
  await page.locator('[data-statement-demo="clara"]').click();
  await page.locator('#statement-period').selectOption('2026-07');
  await page.locator('#investor-currency').selectOption('USD');
  const monthly = page.locator('[data-statement-source="performance"]');
  await monthly.click();
  const source = page.getByRole('dialog', { name: /Linhas de origem/ });
  await source.getByText(/Clara · julho de 2026 · USD/).waitFor();
  assert.equal(await source.locator('.statement-source-highlight').count(), 3);
  await button('Voltar ao extrato').click();
  assert.equal(await monthly.evaluate(control => control === document.activeElement), true);
  for (const [component, reference] of [['fee', /-FEE$/], ['redemption', /-OUT$/]]) {
    await page.locator(`[data-statement-source="${component}"]`).click();
    assert.match(await source.locator('.statement-source-highlight th').textContent(), reference);
    await page.keyboard.press('Escape');
    await source.waitFor({ state: 'detached' });
  }
  assert.equal(await page.locator('#statement-period').inputValue(), '2026-07');
  assert.equal(await page.locator('#investor-currency').inputValue(), 'USD');

  await visit('advisor');
  const roles = page.getByLabel('Trocar papel na demonstração');
  const question = page.getByLabel('Pergunta sobre a carteira');
  async function ask(text) {
    await question.fill(text);
    await button('Consultar').click();
  }
  await roles.waitFor();
  await ask('Qual é o patrimônio de Clara em 2026-07?');
  await page.getByText(/fora da carteira autorizada/).waitFor();
  await roles.selectOption('advisor-b');
  await ask('Qual é o patrimônio de Clara em 2026-07?');
  await page.getByText(/Patrimônio · Clara · 2026-07/).waitFor();
  await page.route('**/api/session', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...await response.json(), advisorAccess: { investorIds: ['clara'] } } });
  });
  await page.reload();
  await page.getByText('Acesso da sessão definido pelo servidor.').waitFor();
  assert.equal(await roles.count(), 0);
  await ask('Qual é o patrimônio de Ana em 2026-07?');
  await page.getByText(/fora da carteira autorizada/).waitFor();
  await page.unroute('**/api/session');
  console.log('D03: fonte e foco retornam a Clara/julho/USD; troca de papéis e escopo da sessão conferidos.');

  await visit('onboarding');
  await button('Preencher com exemplo fictício').click();
  await button('Continuar').click();
  await button('Adicionar comprovante de exemplo').click();
  await button('Continuar').click();
  await page.locator('#kyc-source').selectOption('savings');
  await page.locator('#kyc-terms').check();
  await button('Continuar').click();
  await button('Enviar para revisão simulada').click();
  await button('Painel do Analista').click();
  await page.getByLabel('Motivo da recusa do comprovante').selectOption('expired');
  await button('Rejeitar caso').click();
  await button('Visão do Cliente').click();
  await page.getByText(/Comprovante vencido. Reenvie uma cópia atualizada/).waitFor();
  await page.reload();
  await button('Abrir reenvio · Comprovante de endereço').click();
  const resubmit = button('Reenviar exemplo atualizado');
  assert.equal(await resubmit.evaluate(control => control === document.activeElement), true);
  assert.equal(await page.locator('#kyc-cep').inputValue(), '01001-000');
  await resubmit.click();
  await button('Continuar').click();
  assert.equal(await page.locator('#kyc-source').inputValue(), 'savings');
  assert.equal(await page.locator('#kyc-terms').isChecked(), true);
  await button('Continuar').click();
  await button('Enviar para revisão simulada').click();
  await page.getByText('Enviado para revisão simulada', { exact: true }).waitFor();
  console.log('D04: comprovante vencido reenviado após recarga com CEP, origem e termos preservados.');

  await visit('sandbox');
  await page.locator('#investor-sandbox').check();
  await visit('pix');
  await button('Gerar Pix de demonstração').click();
  const orderNumber = page.locator('#pix-receipt-order');
  const events = page.locator('#pix-receipt-events b');
  await orderNumber.waitFor();
  const original = await orderNumber.textContent();
  await page.locator('.invest-sandbox summary').click();
  await button('Rede indisponível').click();
  await page.locator('[data-action="pix-authorize"]').click();
  await page.locator('#pix-receipt-events').getByText('Emissão pendente').waitFor();
  assert.deepEqual(await events.allTextContents(), ['Cobrança gerada', 'Pix recebido', 'Emissão pendente']);
  await button('Retomar processamento').click();
  await page.getByText('Comprovante emitido', { exact: true }).waitFor();
  const history = await events.allTextContents();
  assert.ok(history.indexOf('Cota confirmada') > history.indexOf('Emissão pendente'));
  const timestamps = await page.locator('#pix-receipt-events time').evaluateAll(items => items.map(item => item.dateTime));
  assert.ok(timestamps.every(timestamp => Number.isFinite(Date.parse(timestamp))));

  await button('Novo Pix').click();
  await button('Gerar Pix de demonstração').click();
  await page.waitForFunction(id => document.querySelector('#pix-receipt-order')?.textContent !== id &&
    Boolean(document.querySelector('#pix-receipt-order')), original);
  const recent = await orderNumber.textContent();
  assert.notEqual(recent, original);
  await page.getByRole('button', { name: 'Abrir cobrança ' + original }).click();
  await page.reload();
  await page.getByText('Comprovante emitido', { exact: true }).waitFor();
  assert.equal(await orderNumber.textContent(), original);
  assert.deepEqual(await events.allTextContents(), history);
  await button('Consultar esta ordem').click();
  await page.getByText('Ordem atualizada.', { exact: true }).waitFor();
  assert.equal(await orderNumber.textContent(), original);
  assert.deepEqual(await events.allTextContents(), history);
  assert.deepEqual(await page.locator('#pix-receipt-events time').evaluateAll(items => items.map(item => item.dateTime)), timestamps);
  console.log('D08: Pix recebido, emissão pendente e cota confirmada; ordem anterior preservada após consulta e recarga.');
}
