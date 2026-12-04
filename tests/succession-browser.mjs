import assert from 'node:assert/strict';

export async function verifySuccessionBrowser(browser, base) {
  const sessions = [];
  async function signIn(email) {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    sessions.push(context);
    // Each role represents an independent client of the local test proxy.
    const clientIp = '192.0.2.' + sessions.length;
    await context.route('**/*', route => route.request().url().startsWith(base)
      ? route.continue({ headers: { ...route.request().headers(), 'x-forwarded-for': clientIp } })
      : route.abort());
    await context.route('**/config.js', route => route.fulfill({
      contentType: 'text/javascript', body: 'window.DAMLU_VAPI = null;'
    }));
    const page = await context.newPage();
    page.setDefaultTimeout(6000);
    const failures = [];
    page.on('pageerror', error => failures.push(error.message));
    page.on('response', response => {
      if (response.status() >= 400 && failures.length < 12) failures.push(response.status() + ' ' + new URL(response.url()).pathname);
    });
    await page.goto(base + '#succession');
    await page.getByLabel('E-mail').fill(email + '@damlu.example');
    await page.getByRole('button', { name: 'Entrar com e-mail' }).click();
    await page.waitForURL('**/#succession');
    const scenario = id => page.locator('[data-cartorio-scenario="' + id + '"]');
    await page.locator('#cartorio').waitFor().catch(error => {
      throw new Error('Sessão ' + email + ': ' + failures.join(', '), { cause: error });
    });
    return { page, scenario, refresh: () => press(page.locator('#cartorio'), 'Atualizar casos') };
  }

  async function press(root, name) {
    await root.getByRole('button', { name, exact: true }).click();
  }

  async function evidence(scenario, gross) {
    await scenario.getByLabel('Já sabia deste investimento?').selectOption('unaware');
    await press(scenario, 'Abrir meu requerimento');
    const form = scenario.locator('[data-cartorio-form="evidence"]');
    await form.waitFor();
    for (const checkbox of await form.getByRole('checkbox').all()) await checkbox.check();
    await press(form, 'Enviar evidências fictícias');
    await scenario.getByText('Conferência das evidências', { exact: true }).waitFor();
    await scenario.getByText('Valores de portabilidade e resgate', { exact: true }).click();
    const quote = await scenario.locator('.cartorio-quote').innerText();
    assert.match(quote, gross);
  }

  try {
    const owner = await signIn('titular-silva');
    const source = await signIn('estrutura-cartorio');
    const ana = await signIn('herdeira-ana');
    const pedro = await signIn('herdeiro-pedro');
    const guard1 = await signIn('guardiao-1');
    const guard2 = await signIn('guardiao-2');
    const reviewer = await signIn('revisor');
    const unrelated = await signIn('visitante-cartorio');
    assert.equal(await unrelated.scenario('silva').count(), 0);

    const plan = owner.scenario('silva');
    await plan.getByLabel('Instruções do titular').fill('Orientações da família para o exercício.');
    await press(plan, 'Salvar rascunho');
    await plan.getByText('Rascunho v1', { exact: true }).waitFor();
    await press(plan, 'Publicar plano');
    await plan.getByText('Plano publicado v1', { exact: true }).waitFor();
    await source.refresh();
    await press(source.scenario('silva'), 'Comunicar óbito fictício');
    await source.scenario('silva').getByText('Caso aberto', { exact: true }).waitFor();

    const anaNotice = source.scenario('silva').locator('[data-cartorio-claim="ana"]');
    await anaNotice.getByLabel('Canal do aviso fictício').selectOption('email');
    await press(anaNotice, 'Registrar canal');
    await anaNotice.getByText(/E-mail fictício · Aviso em/).waitFor();

    for (const [heir, id] of [[ana, 'ana'], [pedro, 'pedro']]) {
      await heir.refresh();
      const scenario = heir.scenario('silva');
      await scenario.getByText('Você recebeu uma notificação fictícia.', { exact: true }).waitFor();
      await evidence(scenario, id === 'ana' ? /600,00/ : /400,00/);
      assert.equal(await scenario.locator('[data-cartorio-claim]').count(), 1);
    }
    await reviewer.refresh();
    for (const [id, heir] of [['ana', ana], ['pedro', pedro]]) {
      const review = reviewer.scenario('silva').locator('[data-cartorio-claim="' + id + '"]');
      await press(review, 'Confirmar evidências básicas');
      await review.getByText('Aguardando guardiões', { exact: true }).waitFor();
      for (const [guardian, votes] of [[guard1, '1/2 necessárias'], [guard2, '2/2 necessárias']]) {
        await guardian.refresh();
        const claim = guardian.scenario('silva').locator('[data-cartorio-claim="' + id + '"]');
        await press(claim, 'Confirmar como guardião');
        await claim.getByText(votes, { exact: true }).waitFor();
      }
      await reviewer.refresh();
      const form = review.locator('[data-cartorio-form="review"]');
      await form.getByLabel('Justificativa da revisão').fill('Evidências e política da família verificadas.');
      await press(form, 'Registrar decisão');
      await review.getByText('Prazo de contestação', { exact: true }).waitFor();
      await heir.refresh();
      assert.equal(await heir.scenario('silva').getByRole('button', { name: 'Executar portabilidade' }).count(), 0);
    }

    await press(reviewer.scenario('silva'), 'Avançar prazo fictício');
    await reviewer.scenario('silva').getByText('Apto para executar', { exact: true }).first().waitFor();
    await ana.refresh();
    await press(ana.scenario('silva'), 'Executar portabilidade');
    await press(ana.page.getByRole('dialog'), 'Confirmar saída');
    await ana.scenario('silva').getByText('Comprovante de portabilidade', { exact: true }).waitFor();
    await pedro.refresh();
    await press(pedro.scenario('silva'), 'Executar resgate');
    await press(pedro.page.getByRole('dialog'), 'Confirmar saída');
    await pedro.scenario('silva').getByText('Comprovante de resgate', { exact: true }).waitFor();
    await ana.scenario('silva').getByRole('link', { name: 'Ver cotas na carteira' }).click();
    await ana.page.waitForURL('**/#token');
    await ana.page.getByText('Ver posições por ativo', { exact: true }).click();
    await ana.page.getByText('Damlu · EUR', { exact: true }).waitFor();
    await ana.page.goto(base + '#market');
    await ana.page.locator('#market-position').locator('option').filter({ hasText: 'Damlu · EUR' }).waitFor({ state: 'attached' });
    await owner.refresh();
    await plan.getByText('Caso concluído', { exact: true }).waitFor();
    console.log('D06 · sete sessões de papéis distintos · notificação, verificação, dois guardiões, revisão, portabilidade e resgate simulados');

    for (const [family, holder, beneficiary, opinion, amount] of [
      ['santos', 'titular-santos', 'herdeiro-miguel', 'Representação legal necessária', /200,00/],
      ['alemao', 'titular-alemao', 'herdeiro-erik', 'Negado', /1.000,00/]
    ]) {
      const title = await signIn(holder);
      const titleScenario = title.scenario(family);
      await press(titleScenario, 'Publicar plano');
      await titleScenario.getByText('Plano publicado v1', { exact: true }).waitFor();
      await source.refresh();
      await source.page.locator('#cartorio-case-selector').selectOption(family);
      await press(source.scenario(family), 'Comunicar óbito fictício');
      await source.scenario(family).getByText('Caso aberto', { exact: true }).waitFor();
      const heir = await signIn(beneficiary);
      const scenario = heir.scenario(family);
      await evidence(scenario, amount);
      await scenario.locator('[data-cartorio-claim] summary').filter({ hasText: opinion }).waitFor();
      await scenario.getByText('Estados e trilha de auditoria', { exact: true }).click();
      await scenario.getByText('Trilha de auditoria', { exact: true }).click();
      await scenario.getByText('Parecer registrado · ' + opinion, { exact: true }).waitFor();
      assert.equal(await scenario.getByRole('button', { name: 'Executar resgate' }).count(), 0);
      if (family === 'santos') {
        await press(scenario, 'Registrar contestação');
        await scenario.getByText('Contestação em aberto', { exact: true }).waitFor();
      }
    }
    console.log('D06 · Santos e caso DE · representação legal, contestação e recebimento direto impedido');
  } finally {
    await Promise.all(sessions.map(session => session.close()));
  }
}
