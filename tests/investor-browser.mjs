import assert from 'node:assert/strict';
import { placementQuestions } from '../dist/learning-levels.js';
import { lessonQuestion } from '../dist/learning-trail.js';
import { courseStories } from '../dist/learning-stories.js';
import { finishPracticalSteps, mockLearningAssessments } from './learning-journey-helpers.mjs';

export async function finishPlacement(page, audience, correct = 3, start = 0) {
  for (const [index, question] of placementQuestions[audience].entries()) {
    if (index < start) continue;
    await page.locator('input[name="placement-choice"]').nth(index < correct ? question.correct : question.options.pt.length - 1).check();
    await page.locator('[data-action="record-learning-placement"]').click();
  }
  await page.locator('[data-action="back-learning-map"]').click();
}

function controls(page, base) {
  const button = name => page.getByRole('button', { name, exact: true });
  const visit = async screen => {
    await page.goto(new URL('#' + screen, base).href);
    await page.locator('#investor-screen h1').first().waitFor();
  };
  return { button, visit };
}

function fullyOnScreen(locator) {
  return locator.evaluate(element => {
    const rect = element.getBoundingClientRect();
    return rect.top >= 0 && rect.bottom <= window.innerHeight;
  });
}

export async function checkLearningJourney(page, base) {
  await mockLearningAssessments(page);
  const { button, visit } = controls(page, base);
  await visit('education');
  await page.getByRole('heading', { name: 'Escolha sua trilha' }).waitFor();
  assert.deepEqual(await page.locator('.learn-audience strong').allTextContents(), ['Adulto', 'Adolescente']);
  assert.equal(await page.getByRole('button', { name: 'Perfil de investidor', exact: true }).count(), 0);
  assert.equal(await page.getByRole('heading', { name: 'Simulador de Diversificação' }).count(), 0);
  await page.getByRole('button', { name: /^Adulto/ }).click();
  await page.getByRole('heading', { name: 'Teste de nível' }).waitFor();
  await page.locator('input[name="placement-choice"]').nth(placementQuestions.adult[0].correct).check();
  await page.locator('[data-action="record-learning-placement"]').click();
  await page.reload();
  await page.getByText('Pergunta 2 de 5', { exact: true }).waitFor();
  await finishPlacement(page, 'adult', 3, 1);
  await page.getByText('Seção 1 · Unidade 1', { exact: true }).waitFor();
  await page.getByRole('heading', { name: 'Cotas e suas escolhas' }).waitFor();
  assert.equal(await page.locator('[data-lesson="risk"]').isEnabled(), false);
  const step = page.locator('.trail-step');
  const explain = async () => { await page.locator('[data-action="to-post"]').click(); await finishPracticalSteps(page); };
  const choice = async name => {
    assert.equal(await step.getByRole('textbox').count(), 0);
    await step.getByRole('radio', { name, exact: true }).check();
    await page.locator('[data-action="check-trail-choice"]').click();
  };
  const proceed = async () => { await page.locator('[data-action="continue-trail"]').click(); await finishPracticalSteps(page); };
  const desktop = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.locator('[data-action="open-learning-review"]').count(), 0);
  const cota = page.locator('[data-lesson="cota"]');
  await cota.waitFor();
  assert.equal(await fullyOnScreen(cota), true);
  await cota.click();
  assert.equal(await page.locator('#investor-mobile').isVisible(), false);
  await step.getByRole('heading', { name: 'Mini aula' }).waitFor();
  await step.getByText(/Uma cota representa uma fração/).waitFor();
  assert.equal(await step.getByRole('radio').count(), 0);
  await button('Começar tarefa').click();
  await finishPracticalSteps(page);
  assert.equal(await page.locator('[data-action="check-trail-choice"]').isEnabled(), false);
  await button('Pedir dica à Lina').click();
  assert.equal(await step.getByText(/O que ela passa a ter/).isVisible(), true);
  await button('Dica para esta etapa').click();
  await page.getByRole('log').getByText(/Separe quantas partes a pessoa tem/).waitFor();
  await button('Fechar conversa').click();
  await choice('Uma parte do fundo com lucro garantido');
  await step.locator('.trail-option.correct').getByText('Uma parte do fundo, cujo valor pode subir ou cair', { exact: true }).waitFor();
  assert.equal(await fullyOnScreen(button('Continuar')), true);
  assert.equal(await fullyOnScreen(step.getByRole('status')), true);
  const lina = await button('Pedir dica à Lina').boundingBox();
  const continueButton = await button('Continuar').boundingBox();
  assert.ok(continueButton.x + continueButton.width <= lina.x);
  const errorCallout = button('Quer entender por que errou?');
  const calloutBounds = await errorCallout.boundingBox();
  const feedbackBounds = await step.getByRole('status').boundingBox();
  assert.ok(calloutBounds.y + calloutBounds.height <= feedbackBounds.y);
  await errorCallout.click();
  await page.getByRole('log').getByText(/Você marcou.*lucro garantido.*A alternativa correta é/).waitFor();
  await button('Fechar conversa').click();
  await page.setViewportSize(desktop);
  await proceed();
  await step.getByText('Participação e lucro', { exact: true }).waitFor();
  await explain();
  await step.getByText('Extrato de cotas', { exact: true }).waitFor();
  await choice('Ela tem 5 das 100 cotas e pode ter ganho ou perda');
  await proceed();
  await choice('Uma fração do fundo');
  await proceed();
  await choice('Participação');
  await step.getByRole('status').getByText('Participação e lucro', { exact: true }).waitFor();
  await proceed();
  await step.getByText(/O fundo teve perda no mês/).waitFor();
  await choice('Ele fica fixo');
  await proceed();
  await step.getByRole('heading', { name: 'Lição concluída!' }).waitFor();
  await step.getByText('+12 XP', { exact: true }).waitFor();
  await step.getByText('Onde está o risco?', { exact: true }).waitFor();
  await step.getByRole('button', { name: /Participação e lucro/ }).click();
  await choice('Ele pode cair');
  await proceed();
  assert.deepEqual(await step.locator('.trail-metrics dd').allTextContents(), ['50%', '100%', '1/2', '1/1']);
  const comparison = page.locator('#lesson-answers');
  await page.locator('#learn-lesson-details > summary').click();
  await comparison.locator('summary').click();
  await comparison.getByText('Uma parte do fundo com lucro garantido', { exact: false }).waitFor();
  await comparison.getByText('Ela tem 5 das 100 cotas e pode ter ganho ou perda', { exact: false }).waitFor();
  await button('Continuar na trilha').click();
  assert.equal(await page.locator('[data-lesson="risk"]').isEnabled(), true);
  assert.equal(await page.locator('[data-lesson="token"]').isEnabled(), false);
  await page.locator('.learn-hud').getByText('12 XP', { exact: true }).waitFor();
  await page.locator('.learn-hud').getByText('1 dia seguido', { exact: true }).waitFor();
  await button('Meu progresso').click();
  await page.getByRole('heading', { name: 'Seu próximo passo' }).waitFor();
  assert.equal(await page.locator('#learn-progress-details').getAttribute('open'), null);
  await page.locator('#learn-progress-details > summary').click();
  await page.getByRole('heading', { name: 'Resultados por lição' }).waitFor();
  const result = page.getByRole('row').filter({ hasText: 'O que é uma cota?' });
  assert.deepEqual(await result.getByRole('cell').allTextContents(), ['50%', '100%', '1/2', '1/1']);
  await page.locator('.learn-progress-metrics').getByText('3/5', { exact: true }).waitFor();
  await button('Conversar com a Lina').click();
  await page.getByRole('textbox', { name: 'Mensagem para Lina' }).fill('O que esta tela mostra?');
  await button('Enviar mensagem').click();
  await page.getByRole('log').getByText(/Você concluiu 1 de 5 lições/).waitFor();
  await button('Fechar conversa').click();
  await button('Trilha').click();
  await page.locator('[data-lesson="risk"]').click();
  assert.equal(await comparison.count(), 0);
  await button('Trilha').click();
  await page.locator('[data-lesson="cota"]').click();
  await page.locator('#learn-lesson-details > summary').click();
  await comparison.locator('summary').click();
  await comparison.getByText('Uma parte do fundo com lucro garantido', { exact: false }).waitFor();

  await page.reload();
  await page.getByRole('heading', { name: 'Trilha da Lina' }).waitFor();
  await page.locator('[data-lesson="cota"]').click();
  await step.getByRole('heading', { name: 'Lição concluída!' }).waitFor();
  assert.deepEqual(await step.locator('.trail-metrics dd').allTextContents(), ['50%', '100%', '1/2', '1/1']);
  await page.locator('#learn-lesson-details > summary').click();
  await comparison.locator('summary').click();
  await comparison.getByText('Uma parte do fundo com lucro garantido', { exact: false }).waitFor();

  await button('Trilha').click();
  await button('Trocar trilha').click();
  await page.getByRole('button', { name: /^Adolescente/ }).click();
  await finishPlacement(page, 'teen');
  await page.getByRole('heading', { name: 'A feira da turma' }).waitFor();
  await page.locator('.learn-hud').getByText('0 XP', { exact: true }).waitFor();
  assert.equal(await page.locator('[data-lesson="cota"]').isEnabled(), false);
  await page.locator('.learn-section-index summary').click();
  await page.getByRole('button', { name: /Seção 2.*Um mundo digital/ }).click();
  assert.equal(await page.getByRole('heading', { name: 'Um mundo digital' }).evaluate(el => el === document.activeElement), true);
  await page.locator('.investor-locale [data-lang="en"]').click();
  await page.locator('[data-lesson="budget"]').click();
  await button("Start task").click();
  await finishPracticalSteps(page);
  await choice("I don't know yet");
  await proceed();
  await step.getByText(/two jars at the stand/).waitFor();
  await explain();
  await step.getByText('Fair cash record', { exact: true }).waitFor();
  await choice('$55 in, $38 out, and $17 left');
  await proceed();
  await choice('Money from the raffle tickets');
  await proceed();
  await choice('$25');
  await proceed();
  await step.getByText(/The class took in \$110 at the fair/).waitFor();
  await choice('$110 came in, $85 went out, and $35 is left');
  await step.getByRole('status').getByText("What's left in the budget", { exact: true }).waitFor();
  await proceed();
  await choice('$15 short');
  await proceed();
  assert.deepEqual(await step.locator('.trail-metrics dd').allTextContents(), ['0%', '100%', '2/2', '1/1']);
  const schoolChatRequests = [];
  const captureSchoolRequest = request => {
    if (new URL(request.url()).pathname === '/api/chat') schoolChatRequests.push(request.url());
  };
  page.on('request', captureSchoolRequest);
  const answerSchoolQuestion = route => route.fulfill({status:200,json:{
    reply:'A digital wallet controls the keys used to sign actions. Think of your school portal password: someone with it can send messages as you.',source:'deepseek'}});
  await page.route('**/api/chat',answerSchoolQuestion);
  await button('Ask Lina for a tip').click();
  await page.getByRole('textbox', { name: 'Message to Lina' }).fill('How does a wallet work?');
  await button('Send message').click();
  await page.getByRole('log').getByText(/school portal password/).waitFor();
  assert.equal(schoolChatRequests.length, 1, 'A typed learning question reaches the conversational model');
  await page.unroute('**/api/chat',answerSchoolQuestion);
  page.off('request', captureSchoolRequest);
  await button('Close conversation').click();
  await button('Path').click();
  await page.locator('.learn-hud').getByText('14 XP', { exact: true }).waitFor();
  await button('Change path').click();
  await page.getByRole('button', { name: /^Adult/ }).click();
  await page.locator('.learn-hud').getByText('12 XP', { exact: true }).waitFor();
  assert.equal(await page.locator('[data-lesson="budget"]').count(), 0);
  await page.locator('.investor-locale [data-lang="pt"]').click();
  console.log('D01: nivelamento salvo, seções, métricas, revisão e Lina contextual em PT/EN.');
}

export async function checkStudyEnhancements(page, base) {
  const { button } = controls(page, base);
  const action = name => page.locator(`[data-action="${name}"]`);
  const review = page.locator('.learn-study-card');
  const story = courseStories('adult', 'intermediate')[0];
  const storyNode = page.locator(`[data-story="${story.id}"]`);
  assert.equal(await storyNode.isEnabled(), false);

  await button('Abrir revisão').click();
  await page.getByRole('button', { name: /^Cartões/ }).click();
  for (let index = 0; index < 2; index++) {
    await button('Virar cartão').click();
    await page.locator('#learn-card-answer').waitFor();
    await button(index === 0 ? 'Preciso revisar' : 'Lembrei').click();
    await button('Continuar').click();
  }
  await review.getByText(/Você ganhou 8 XP/).waitFor();
  await button('Ver meu progresso').click();
  await page.locator('.learn-hud').getByText('20 XP', { exact: true }).waitFor();
  const reviewDay = await page.evaluate(() => new Date().toISOString());
  const day = new Date(reviewDay);
  day.setDate(day.getDate() + 8);
  try {
    await page.clock.setFixedTime(day);
    await button('Trilha').click();
    await button('Revisar 2 pontos').click();
    await review.getByText('2 pontos para revisar hoje', { exact: true }).waitFor();
    await page.getByRole('button', { name: /^Perguntas/ }).click();
    for (let index = 0; index < 2; index++) {
      await review.getByRole('radio').nth(index === 0 ? 1 : 0).check();
      await action('grade-learning-review').click();
      if (index === 0) {
        await review.getByRole('status').getByText('Vamos simplificar', { exact: true }).waitFor();
        const original = await page.locator('#learn-study-question').textContent();
        await button('Testar com outro exemplo').click();
        assert.notEqual(await page.locator('#learn-study-question').textContent(), original);
        await review.getByRole('radio').first().check();
        await action('grade-learning-remedy').click();
        await review.getByRole('status').waitFor();
      }
      await button('Continuar').click();
    }
    await review.getByText(/Você ganhou 8 XP/).waitFor();
    await button('Ver meu progresso').click();
    await page.locator('#learn-progress-details > summary').click();
    await page.locator('.learn-progress-metrics div').filter({ hasText: 'Lembrança após 7 dias' }).getByText(/^[0-2]\/2$/).waitFor();
    await page.locator('.learn-review-mission').getByText('1/3', { exact: true }).waitFor();
    await button('Trilha').click();

    await page.locator('[data-lesson="risk"]').click();
    await button('Começar tarefa').click();
    await finishPracticalSteps(page);
    for (const [phase, index] of [['pre'], ['post'], ['practice', 0], ['practice', 1], ['challenge']]) {
      const item = lessonQuestion('risk', index, phase, 'adult', 'intermediate');
      await page.locator('input[name="trail-choice"]').nth(item.correct).check();
      await action('check-trail-choice').click();
      await action('continue-trail').click();
      await finishPracticalSteps(page);
      if (phase === 'pre') { await action('to-post').click(); await finishPracticalSteps(page); }
    }
    await page.getByRole('button', { name: /^História disponível/ }).click();
    for (const [index, scene] of story.scenes.entries()) {
      await review.getByText(`Decisão ${index + 1} de 3`, { exact: true }).waitFor();
      await review.getByRole('radio').nth(scene.correct).check();
      await action('grade-learning-story').click();
      await review.getByRole('status').getByText(scene.choices[scene.correct].feedback[0], { exact: true }).waitFor();
      if (index === 0) {
        await page.reload();
        await page.locator('.learn-unit.is-current').getByRole('heading', { name: 'Do papel ao digital' }).waitFor();
        await page.getByText('Unidades anteriores', { exact: true }).click();
        await storyNode.click();
      } else await button('Continuar').click();
    }
    await review.getByText('3 de 3 decisões acertadas.', { exact: true }).waitFor();
    await button('Voltar à trilha').click();

    await page.getByText('Unidades anteriores', { exact: true }).click();
    await page.locator('[data-lesson="cota"]').click();
    await button('Pedir dica à Lina').click();
    const chat = page.getByRole('log');
    await page.getByRole('textbox', { name: 'Mensagem para Lina' }).fill('Explique o que é uma cota.');
    await button('Enviar mensagem').click();
    await chat.getByRole('button', { name: 'Guardar no caderno' }).last().click();
    await button('Fechar conversa').click();
    await page.locator('.learn-inline-notebook summary').click();
    await page.getByLabel('Minha anotação').fill('Minha anotação dentro da lição.');
    await button('Salvar anotação').click();
    await page.getByText('Anotação salva.', { exact: true }).waitFor();
    await button('Trilha').click();
    await button('Anotações salvas').click();
    await page.getByLabel('Conceito', { exact: true }).selectOption('cota');
    await page.getByRole('heading', { name: 'Dicas da Lina' }).waitFor();
    assert.equal(await page.getByLabel('Minha anotação').inputValue(), 'Minha anotação dentro da lição.');
    await button('Remover dica').waitFor();
    await page.getByLabel('Minha anotação').fill('Quero lembrar o que uma cota representa.');
    await button('Salvar anotação').click();
    await button('Trilha').click();
    await button('Anotações salvas').click();
    await page.getByLabel('Conceito', { exact: true }).selectOption('cota');
    assert.equal(await page.getByLabel('Minha anotação').inputValue(), 'Quero lembrar o que uma cota representa.');
    await button('Remover dica').click();
    await button('Remover dica').waitFor({ state: 'detached' });

    await button('Trilha').click();
    await button('Modo foco').click();
    await button('5 min').click();
    assert.match(await page.getByRole('timer').textContent(), /^5:00$/);
    assert.equal(await page.locator('.app-shell').getAttribute('data-learning-focus'), '');
    assert.equal(await page.locator('.topbar').isVisible(), false);
    await button('Encerrar foco').click();
    await page.getByRole('timer').waitFor({ state: 'detached' });
    assert.equal(await page.locator('.topbar').isVisible(), false);
    await button('Trilha').click();
    assert.equal(await page.locator('.topbar').isVisible(), true);

    const desktop = page.viewportSize();
    await page.setViewportSize({ width: 390, height: 844 });
    try {
      await button('Modo foco').click();
      await button('10 min').click();
      assert.equal(await page.getByRole('timer').textContent(), '10:00');
      assert.equal(await page.locator('#investor-mobile').isVisible(), false);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false);
      await page.clock.setFixedTime(new Date(day.getTime() + 11 * 60_000));
      await page.getByRole('timer').waitFor({ state: 'detached' });
      assert.equal(await page.locator('#investor-mobile').isVisible(), false);
      await button('Trilha').click();
      assert.equal(await page.locator('#investor-mobile').isVisible(), true);
    } finally {
      await page.setViewportSize(desktop);
    }
  } finally {
    await page.clock.setFixedTime(new Date());
  }
  console.log('D01: cartões, revisão com intervalo, XP, missão, história, caderno e modo foco.');
}

export async function checkInvestorJourney(page, base) {
  const { button, visit } = controls(page, base);
  await checkLearningJourney(page, base);
  await checkStudyEnhancements(page, base);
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
  await page.locator('#kyc-cep').fill('');
  assert.equal(await page.locator('#err-cep').isVisible(), false);
  await button('Continuar').click();
  await page.getByText('Informe o CEP para continuar.', { exact: true }).waitFor();
  assert.equal(await page.locator('#kyc-cep').evaluate(el => el === document.activeElement), true);
  await page.locator('#kyc-cep').fill('01001000');
  await button('Adicionar comprovante de exemplo').click();
  await button('Continuar').click();
  await page.locator('#kyc-source').selectOption('savings');
  await page.locator('#kyc-terms').check();
  await button('Continuar').click();
  await button('Enviar para revisão simulada').click();
  await button('Painel do Analista').click();
  await page.getByText('Solicitar novo comprovante', { exact: true }).click();
  await page.getByLabel('Motivo da recusa do comprovante').selectOption('expired');
  await button('Rejeitar caso').click();
  await button('Visão do Cliente').click();
  await page.getByText(/Comprovante vencido. Reenvie uma cópia atualizada/).waitFor();
  await page.reload();
  assert.equal(await page.getByText('Pendências por documento', { exact: true }).count(), 0);
  const resubmit = button('Reenviar exemplo atualizado');
  await resubmit.waitFor();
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
