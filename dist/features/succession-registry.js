import { createSuccessionClaims } from "./succession-claims.js";
import { renderSuccessionRoles, renderSuccessionSteps, successionPhase } from "./succession-navigation.js";

export function createSharedSuccession({ app, T, heading, esc, shell, $, investor }) {
  let rows = null;
  let loading = false;
  let error = '';
  let selectedCase = null;
  let changingRole = false;
  let activeRequest = null;
  const retries = new Map();
  const selected = () => T('pt-BR', 'en-US');
  const escape = value => esc(String(value ?? ''));
  const date = value => escape(new Date(value).toLocaleString(selected()));
  const money = (cents, currency) => escape(new Intl.NumberFormat(selected(), { style: 'currency', currency }).format(cents / 100));
  const units = count => escape(new Intl.NumberFormat(selected()).format(count / 100));
  const disabled = () => loading || activeRequest ? ' disabled' : '';
  const roles = () => ({
    owner: T('Titular', 'Holder'), structure: T('Estrutura responsável', 'Structure operator'),
    reviewer: T('Revisão humana', 'Human reviewer'), guardian: T('Guardião', 'Guardian'),
    beneficiary: T('Beneficiário', 'Beneficiary')
  });
  const states = () => ({
    open: T('Caso aberto', 'Case opened'), disputed: T('Contestação em aberto', 'Dispute open'),
    revoked: T('Caso revogado', 'Case revoked'), completed: T('Caso concluído', 'Case completed'),
    claim_revoked: T('Requerimento revogado', 'Claim revoked'), claim_paused: T('Requerimento suspenso', 'Claim paused'),
    published: T('Plano publicado', 'Plan published'), invited: T('Convite emitido', 'Invitation sent'),
    awaiting_evidence: T('Evidências pendentes', 'Evidence pending'), verifying: T('Conferência das evidências', 'Evidence verification'),
    awaiting_guardians: T('Aguardando guardiões', 'Awaiting guardians'), PENDING_REVIEW: T('Aguardando revisão humana', 'Awaiting human review'),
    NEEDS_DOCUMENTS: T('Pendente de documentos', 'Needs documents'), REJECTED: T('Negado', 'Denied'),
    APPROVED: T('Aprovado', 'Approved'), REPRESENTATION_REQUIRED: T('Representação legal necessária', 'Legal representative required'),
    contestation: T('Prazo de contestação', 'Dispute window'), ready: T('Apto para executar', 'Ready to execute'),
    executed: T('Execução registrada', 'Execution recorded')
  });
  const events = () => ({
    save: T('Rascunho salvo', 'Draft saved'), publish: T('Plano publicado', 'Plan published'),
    unpublish: T('Publicação revogada', 'Publication revoked'),
    report: T('Óbito fictício comunicado', 'Fictional death reported'), notify: T('Canal de contato registrado', 'Contact channel recorded'), claim: T('Convite aceito', 'Invitation accepted'),
    evidence: T('Evidências enviadas', 'Evidence submitted'), verify: T('Identidade conferida', 'Identity verified'),
    vote: T('Confirmação de guardião', 'Guardian confirmation'), review: T('Decisão humana', 'Human decision'),
    dispute: T('Contestação aberta', 'Dispute opened'), resolve: T('Contestação analisada', 'Dispute resolved'),
    revoke: T('Caso revogado', 'Case revoked'), replace: T('Voto de substituição', 'Replacement vote'),
    advance: T('Prazo fictício avançado', 'Fictional deadline advanced'), execute: T('Saída executada', 'Exit executed')
  });
  const state = id => states()[id] ?? escape(id);
  const actionLabel = id => events()[id] ?? escape(id);
  const docName = code => ({
    death: T('Atestado de óbito', 'Death certificate'), identity: T('Documento de identidade', 'Identity document'),
    biometric: T('Biometria facial simulada', 'Simulated facial biometrics'),
    representation: T('Comprovação de representação legal', 'Proof of legal representation')
  })[code] ?? escape(code);
  const contactChannels = () => ({
    portal: T('Caixa de avisos da Damlu', 'Damlu inbox'), email: T('E-mail fictício', 'Fictional email'), phone: T('Telefone fictício', 'Fictional phone')
  });
  const awarenessLabels = () => ({
    unaware: T('Não sabia do investimento', 'Unaware of the investment'),
    aware: T('Já sabia do investimento', 'Aware of the investment'),
    undisclosed: T('Preferiu não informar', 'Chose not to say')
  });
  const control = (action, label, value, outline = false) => `<button type="button" class="btn${outline ? ' outline' : ''}" data-cartorio-action="${action}"${value ? ' value="' + escape(value) + '"' : ''}${disabled()}>${label}</button>`;
  const submit = (label, blocked = false) => `<button type="submit" class="btn"${blocked ? ' disabled' : disabled()}>${label}</button>`;

  function editPlan(row) {
    const { plan, id } = row;
    const saved = new Map(plan.beneficiaries.map(person => [person.id, person]));
    const draft = plan.version === 0 ? investor?.get().succession?.cases?.[id] : null;
    return `<form class="invest-stack" data-cartorio-form="save" ${draft ? 'data-imported-draft' : ''}>
      <h4>${T('Plano de beneficiários', 'Beneficiary plan')}</h4>
      <p><span class="pill">${T('Rascunho v', 'Draft v')}${plan.version}</span>
        <span class="pill">${plan.published ? T('Plano publicado v', 'Published plan v') + plan.published : T('Sem plano publicado', 'No published plan')}</span></p>
      ${draft ? `<p>${T('Há um rascunho da simulação anterior neste navegador. As instruções e os percentuais compatíveis podem ser conferidos antes de salvar.', 'This browser contains a previous simulation draft. Review the compatible instructions and allocations before saving.')}</p>` : ''}
      ${plan.catalog.map(person => {
        const stored = saved.get(person.id);
        const legacyPerson = draft?.beneficiaries?.find(entry => entry.id === person.id);
        const legacyShare = legacyPerson?.percentual ?? draft?.percentages?.[person.id];
        const inputId = 'cartorio-' + id + '-' + person.id;
        return `<fieldset class="cartorio-person" data-cartorio-person="${escape(person.id)}"><legend>${escape(person.name)}</legend>
          <label><input type="checkbox" name="include" ${stored ? 'checked' : ''}> ${T('Incluir no plano', 'Include in plan')}</label>
          <div class="field"><label for="${escape(inputId)}-country">${T('País (código)', 'Country (code)')}</label><input id="${escape(inputId)}-country" type="text" name="country" maxlength="2" value="${escape(stored?.country ?? person.country ?? 'BR')}"></div>
          <div class="field"><label for="${escape(inputId)}-share">${T('Percentual', 'Allocation percent')}</label><input id="${escape(inputId)}-share" type="number" name="share" min="0" max="100" step="1" value="${Number.isInteger(legacyShare) ? escape(legacyShare) : stored?.share ?? 0}"></div>
        </fieldset>`;
      }).join('')}
      <p class="cartorio-total" role="status" data-allocation-total></p>
      <div class="field"><label for="cartorio-${id}-instructions">${T('Instruções do titular', 'Holder instructions')}</label>
      <textarea id="cartorio-${id}-instructions" name="instructions" maxlength="1000">${escape(draft?.instructions ?? plan.instructions)}</textarea></div>
      <div class="button-row">${submit(T('Salvar rascunho','Save draft'))}
        ${plan.canPublish ? control('publish', T('Publicar plano','Publish plan'), null, true) : ''}
        ${plan.canPublish && plan.published ? control('unpublish', T('Revogar publicação','Revoke publication'), null, true) : ''}</div>
        <p>${T('Salve o rascunho antes de publicar. Durante um caso, o rascunho pode ser editado e a versão publicada fica vinculada ao protocolo.',
          'Save the draft before publishing. During a case, you can edit the draft and the published version remains linked to its protocol.')}</p></form>
      ${plan.history.length ? `<details><summary>${T('Histórico de versões do plano', 'Plan version history')}</summary>
        <ol class="timeline">${[...plan.history].reverse().map(event => `<li><time datetime="${escape(event.at)}">${date(event.at)}</time>
          <strong>${actionLabel(event.event)} · v${event.version}</strong> · ${escape(event.actor)}
          <p>${event.snapshot.beneficiaries.map(person => escape(person.name) + ' ' + person.share + '% · ' + escape(person.country)).join(', ')}</p>
          <p>${escape(event.snapshot.instructions)}</p></li>`).join('')}</ol></details>` : ''}`;
  }

  const { claimHtml, findingsHtml } = createSuccessionClaims({
    T, escape, money, units, date, docName, state, control, submit, contactChannels, awarenessLabels
  });

  function historyHtml(record) {
    return `<details><summary>${T('Trilha de auditoria', 'Audit trail')}</summary><ol class="timeline">
      ${[...record.history].reverse().map(event => `<li><time datetime="${escape(event.at)}">${date(event.at)}</time>
        <strong>${actionLabel(event.action)}</strong> · ${escape(event.actor)} · ${state(event.from)} → ${state(event.to)}
        <p>${T('Plano', 'Plan')} v${event.planRevision} · ${T('Regra', 'Rule')} v${event.ruleVersion}${event.claimId ? ' · ' + escape(event.claimId) : ''}</p>
        ${event.detail?.receiptId ? `<p>${T('Registro da saída', 'Exit record')} · <code>${escape(event.detail.receiptId)}</code></p>` : ''}
        ${event.detail?.opinion?.findings ? `<details><summary>${T('Parecer registrado', 'Recorded opinion')} · ${state(event.detail.opinion.status)}</summary>
          ${findingsHtml(event.detail.opinion)}</details>` : ''}
        ${event.detail?.decision ? `<p>${state(event.detail.decision)}</p>` : ''}
        ${event.detail?.channel ? `<p>${contactChannels()[event.detail.channel]}${event.detail.awareness ? ' · ' + awarenessLabels()[event.detail.awareness] : ''}</p>` : ''}
        ${event.detail?.reason ? `<p>${escape(event.detail.reason)}</p>` : ''}</li>`).join('')}
      </ol></details>`;
  }

  function caseHtml(row) {
    if (row.notice) return `<div class="callout">
      <p><strong>${T('Você recebeu uma notificação fictícia.', 'You received a fictional notice.')}</strong></p>
      <p>${T('A estrutura identificou uma posição que pode envolver você. Use o protocolo abaixo para acessar seu requerimento. Em caso de dúvida, fale com o canal fictício indicado.', 'The structure found an investment position that may involve you. Use this protocol to access your claim. For help, use the fictional contact below.')}</p>
      <p>${T('Protocolo', 'Protocol')} · <code>${escape(row.notice.protocol)}</code> · <time datetime="${escape(row.notice.issuedAt)}">${date(row.notice.issuedAt)}</time></p>
      <p>${contactChannels()[row.notice.channel]} · ${T('Canal de atendimento fictício', 'Fictional support contact')} · <code>${escape(row.notice.contact)}</code></p>
      <form data-cartorio-form="claim" class="invest-stack">
        <label class="field">${T('Já sabia deste investimento?', 'Did you know about this investment?')}
        <select name="awareness">${Object.entries(awarenessLabels()).reverse().map(([key, label]) =>
          `<option value="${key}">${label}</option>`).join('')}</select></label>
        ${submit(T('Abrir meu requerimento', 'Open my claim'))}</form></div>`;
    const record = row.case;
    if (!record) {
      if (row.role === 'owner') return row.plan.published ? `<p>${T('Plano publicado. A estrutura pode comunicar o evento sucessório.', 'Plan published. The structure can report the succession event.')}</p>` : '';
      if (row.role === 'structure' && row.plan.canReport) return '';
      return `<p>${T('Nenhum caso em andamento para esta conta.', 'No active case for this account.')}</p>`;
    }
    return `<div class="invest-stack"><p class="cartorio-case-status"><strong>${state(record.status)}</strong></p>
      <p>${T('Estrutura', 'Structure')} · ${escape(record.structureCountry)} · ${T('Titular', 'Holder')} · ${escape(record.holderCountry)} ${record.remainingUnits == null ? '' : ' · ' + T('Cotas restantes', 'Remaining shares') + ' · ' + units(record.remainingUnits)}</p>
      ${record.instructions ? `<p>${T('Instruções da versão publicada', 'Published instructions')} · ${escape(record.instructions)}</p>` : ''}
      ${record.claims.map(claim => claimHtml(row, claim)).join('')}
      <div class="button-row">
        ${record.status === 'open' && ['owner', 'beneficiary'].includes(row.role) ? control('dispute', T('Registrar contestação', 'Open dispute'), null, true) : ''}
        ${['open', 'disputed'].includes(record.status) && row.role === 'owner' ? control('revoke', T('Revogar caso', 'Revoke case'), null, true) : ''}
        ${record.status === 'open' && row.role === 'reviewer' && record.allowDemoClock && record.claims.some(claim => claim.status === 'contestation') ?
          control('advance', T('Avançar prazo fictício', 'Advance fictional deadline'), null, true) : ''}</div>
      ${record.status === 'disputed' && row.role === 'reviewer' ? `<form data-cartorio-form="resolve" class="invest-stack">
        <label>${T('Justificativa do encerramento', 'Resolution rationale')} <textarea name="reason" required maxlength="300"></textarea></label>
        ${submit(T('Encerrar contestação', 'Resolve dispute'))}</form>` : ''}
      ${record.status === 'open' && row.role === 'guardian' && record.substitutes?.length ?
        `<form data-cartorio-form="replace" class="invest-stack"><h4>${T('Substituir guardião', 'Replace guardian')}</h4>
          ${record.replacement ? `<p>${T('Proposta atual', 'Current proposal')} · ${escape(record.replacement.target)} · ${record.replacement.votes.length}/2</p>` : ''}
          <label>${T('Guardião a ser substituído', 'Guardian to replace')} <select name="guardian" required>
          ${record.guardians.filter(guardian => guardian !== row.actorId && (!record.replacement || record.replacement.target === guardian)).map(guardian => `<option>${escape(guardian)}</option>`).join('')}</select></label>
          <label>${T('Substituto', 'Replacement')} <select name="substitute" required>
          ${record.substitutes.filter(id => !record.replacement || id === (record.replacement.substitute ?? 'guardiao-4')).map(id => `<option>${escape(id)}</option>`).join('')}</select></label>
          ${submit(T('Consentir substituição', 'Consent to replacement'), record.replacement?.votes.includes(row.actorId) || record.replacement?.target === row.actorId)}</form>` : ''}
      <details class="cartorio-technical"><summary>${T('Estados e trilha de auditoria', 'States and audit trail')}</summary>
        <p>${T('Protocolo', 'Protocol')} <code>${escape(record.id)}</code> · ${T('Caso', 'Case')} v${record.version} · ${T('Plano', 'Plan')} v${record.planRevision} · ${T('Regra', 'Rule')} v${record.ruleVersion}</p>
        ${historyHtml(record)}</details></div>`;
  }

  function scenarioHtml(row) {
    return `<section class="surface invest-stack cartorio-scenario" id="cartorio-scenario-${escape(row.id)}" data-cartorio-scenario="${escape(row.id)}"
      ${row.id !== selectedCase ? 'hidden' : ''}>
      <header class="cartorio-case-heading"><h3 tabindex="-1">${escape(row.label)}</h3><span class="pill">${roles()[row.role]}</span></header>
      ${renderSuccessionSteps(T, successionPhase(row))}
      ${row.role === 'owner' ? `<details class="cartorio-plan" ${row.case ? '' : 'open'}><summary>${T('Editar beneficiários e instruções', 'Edit beneficiaries and instructions')}</summary>${editPlan(row)}</details>` : ''}
      ${row.role === 'structure' && row.plan.canReport ?
        control('report', T('Comunicar óbito fictício', 'Report fictional death')) : ''}
      ${caseHtml(row)}
      ${row.past?.length ? `<details><summary>${T('Casos anteriores', 'Previous cases')}</summary>
        ${row.past.map(record => `<div><p><code>${escape(record.id)}</code> · ${state(record.status)}</p>${historyHtml(record)}</div>`).join('')}</details>` : ''}
    </section>`;
  }

  function render() {
    const title = heading(T('SUCESSÃO', 'SUCCESSION'), T('Cartório Digital', 'Digital Succession Registry'),
      T('Planeje a sucessão e acompanhe os passos de cada participante em casos fictícios.', 'Plan succession and follow each participant’s steps in fictional cases.'));
    return `${title}<section id="cartorio" class="invest-stack cartorio-registry" aria-busy="${loading || Boolean(activeRequest)}">
      ${rows?.length ? `<div class="surface cartorio-workspace">
        ${rows.length > 1 ? `<label class="field">${T('Caso disponível', 'Available case')}<select id="cartorio-case-selector">
          ${rows.map(row => `<option value="${escape(row.id)}" ${row.id === selectedCase ? 'selected' : ''}>${escape(row.label)}</option>`).join('')}</select></label>` : ''}
        ${control('refresh', T('Atualizar casos', 'Refresh cases'), null, true)}</div>`
        : `<div class="surface">${renderSuccessionSteps(T, -1)}<p>${T('Escolha uma conta fictícia abaixo para abrir o primeiro plano ou entrar em um caso existente.',
          'Choose a fictional account below to start a plan or join an existing case.')}</p></div>`}
      ${error ? `<p id="cartorio-action-error" role="alert" tabindex="-1" class="action-blocked">${escape(error)}</p>` : ''}
      ${loading ? `<p role="status">${T('Carregando casos…', 'Loading cases…')}</p>` : ''}
      ${error && !rows?.length ? control('refresh', T('Atualizar casos', 'Refresh cases'), null, true) : ''}
      ${rows?.map(scenarioHtml).join('') ?? ''}${renderSuccessionRoles(T, escape, rows?.length === 0)}
      </section>`;
  }

  function syncReceipts() {
    for (const row of rows ?? []) {
      if (row.role === 'beneficiary') investor?.syncSuccession?.(row.case?.ledger ?? []);
    }
  }

  function updateAllocation(form) {
    const total = [...form.querySelectorAll('[data-cartorio-person]')].reduce((sum, person) =>
      sum + (person.querySelector('[name="include"]').checked ? Number(person.querySelector('[name="share"]').value) : 0), 0);
    const dirty = form.hasAttribute('data-imported-draft') || [...form.elements].some(field =>
      field.type === 'checkbox' ? field.checked !== field.defaultChecked :
        ['text', 'number', 'textarea'].includes(field.type) && field.value !== field.defaultValue);
    const note = form.querySelector('[data-allocation-total]');
    note.textContent = T(`Total distribuído: ${total}% de 100%`, `Total allocated: ${total}% of 100%`)
      + (total === 100 && dirty ? T(' · Salve as alterações para publicar.', ' · Save changes to publish.') : '');
    const publish = form.querySelector('[data-cartorio-action="publish"]');
    if (publish) publish.disabled = Boolean(disabled()) || dirty || total !== 100;
  }

  async function refresh() {
    if (loading || activeRequest) return;
    loading = true;
    try {
      const response = await fetch('/api/succession', { cache: 'no-store' });
      if (!response.ok) throw Error();
      rows = (await response.json()).scenarios;
      if (!rows.some(row => row.id === selectedCase)) selectedCase = rows[0]?.id;
      syncReceipts();
      error = '';
    } catch {
      error = T('Não foi possível carregar os casos. Tente atualizar.', 'Cases could not be loaded. Try refreshing.');
    } finally {
      loading = false;
      if (app.page === 'succession') shell();
    }
  }

  async function command(control, action, data = {}) {
    if (activeRequest || loading) return;
    const scope = control.closest('[data-cartorio-scenario]');
    const id = scope?.dataset.cartorioScenario;
    const row = rows?.find(item => item.id === id);
    if (!row) return;
    const planning = ['save', 'publish', 'unpublish', 'report'].includes(action);
    const claimId = control.closest('[data-cartorio-claim]')?.dataset.cartorioClaim;
    const payload = {
      version: planning ? row.plan?.version : row.case?.version,
      ...(planning ? {} : { caseId: row.case?.id }),
      ...(claimId ? { claimId } : {}),
      ...data
    };
    const fingerprint = JSON.stringify([id, action, payload]);
    const key = retries.get(fingerprint) ?? crypto.randomUUID();
    retries.set(fingerprint, key);
    activeRequest = key;
    scope.setAttribute('aria-busy', 'true');
    control.querySelector?.('button[type="submit"]')?.setAttribute('disabled', '');
    if (control.tagName === 'BUTTON') control.disabled = true;
    try {
      const response = await fetch('/api/succession/' + id + '/' + action, {
        method: 'POST', headers: { 'content-type': 'application/json', 'idempotency-key': key },
        body: JSON.stringify(payload)
      });
      const result = await response.json();
      if (response.ok || response.status < 500) retries.delete(fingerprint);
      if (!response.ok) {
        error = response.status === 409 ? T(result.message + ' Atualize os casos se necessário.', 'The case has changed or this step is blocked. Refresh cases and check the requirements.')
          : T(result.message, 'The action could not be saved. Check the current case and try again.');
        return;
      }
      error = '';
      rows = rows.map(item => item.id === id ? result.scenario : item);
      syncReceipts();
    } catch {
      error = T('A resposta não chegou. Repita a mesma ação para confirmar o registro.', 'The response was interrupted. Repeat the same action to confirm the record.');
    } finally {
      activeRequest = null;
      scope.removeAttribute('aria-busy');
      if (app.page === 'succession') {
        const focused = scope.contains(document.activeElement) || document.activeElement === document.body;
        shell();
        if (error) $('#cartorio-action-error')?.focus();
        else if (focused && document.activeElement === document.body) $('#cartorio-scenario-' + id + ' h3')?.focus();
      }
    }
  }

  function onClick(button) {
    const action = button.dataset.cartorioAction;
    if (!action) return false;
    if (action === 'confirm-exit') {
      const claim = button.closest('[data-cartorio-claim]');
      const row = rows?.find(item => item.id === selectedCase);
      const quote = row?.case.claims.find(item => item.id === claim?.dataset.cartorioClaim)?.quote;
      if (quote) confirmExit(button, quote);
      return true;
    }
    if (action === 'revoke' || action === 'unpublish') {
      const isCase = action === 'revoke';
      confirmCommand(button, action, {}, isCase ? T('Revogar caso', 'Revoke case') : T('Revogar publicação', 'Revoke publication'),
        isCase ? T('As parcelas que ainda não foram executadas ficarão bloqueadas.', 'Allocations that have yet to execute will be blocked.')
          : T('A estrutura só poderá comunicar um evento após uma nova publicação.', 'The structure can report an event once a new plan is published.'),
        T('Confirmar revogação', 'Confirm revocation'));
      return true;
    }
    if (action === 'login') {
      if (changingRole) return true;
      changingRole = true;
      sessionStorage.setItem('damlu-login-destination', 'succession');
      sessionStorage.setItem('damlu-demo-login-email', $('#cartorio-demo-actor')?.value ?? '');
      return true;
    }
    if (action === 'refresh') {
      refresh();
      shell();
      return true;
    }
    command(button, action);
    return true;
  }

  function onSubmit(event) {
    const form = event.target;
    const action = form.dataset.cartorioForm;
    if (!action) return;
    event.preventDefault();
    const fields = new FormData(form);
    let data;
    if (action === 'save') {
      const beneficiaries = [...form.querySelectorAll('[data-cartorio-person]')].flatMap(person => {
        if (!person.querySelector('[name="include"]').checked) return [];
        return [{
          id: person.dataset.cartorioPerson, country: person.querySelector('[name="country"]').value.trim().toUpperCase(),
          share: person.querySelector('[name="share"]').valueAsNumber
        }];
      });
      data = { instructions: fields.get('instructions'), beneficiaries };
    } else if (action === 'claim') {
      const row = rows?.find(item => item.id === form.closest('[data-cartorio-scenario]')?.dataset.cartorioScenario);
      data = { awareness: fields.get('awareness'), protocol: row?.notice?.protocol };
    } else if (action === 'evidence') data = { documents: fields.getAll('document') };
    else data = Object.fromEntries(fields);
    command(form, action, data);
  }

  function confirmExit(button, quote) {
    const port = button.value === 'port';
    confirmCommand(button, 'execute', { choice: button.value },
      port ? T('Confirmar portabilidade', 'Confirm portability') : T('Confirmar resgate', 'Confirm redemption'),
      port ? T('Cotas a receber', 'Shares to receive') + ' · ' + units(quote.units)
        : T('Crédito líquido', 'Net credit') + ' · ' + money(quote.netCents, quote.currency),
      T('Confirmar saída', 'Confirm exit'));
  }

  function confirmCommand(button, action, payload, title, message, label) {
    const dialog = document.createElement('dialog');
    dialog.className = 'bridge-dialog invest-dialog';
    dialog.setAttribute('aria-labelledby', 'cartorio-confirm-title');
    dialog.innerHTML = `<h3 id="cartorio-confirm-title">${title}</h3><p>${message}</p>
      <form method="dialog" class="button-row"><button class="btn outline" value="cancel" autofocus>${T('Voltar', 'Back')}</button>
      <button class="btn" value="confirm">${label}</button></form>`;
    document.body.append(dialog);
    dialog.addEventListener('close', () => {
      dialog.remove();
      if (dialog.returnValue === 'confirm') command(button, action, payload);
      else button.focus();
    }, { once: true });
    dialog.showModal();
  }

  function onChange({ target }) {
    if (target.id === 'cartorio-case-selector' && rows?.some(row => row.id === target.value)) {
      selectedCase = target.value;
      shell();
      $('#cartorio-scenario-' + selectedCase + ' h3')?.focus();
    }
  }

  function onInput({ target }) {
    const form = target.closest?.('[data-cartorio-form="save"]');
    if (form) updateAllocation(form);
  }

  function afterRender() {
    document.querySelectorAll('#cartorio [data-cartorio-form="save"]').forEach(updateAllocation);
  }

  return { render, onClick, onSubmit, onInput, onChange, afterRender, onEnter: refresh };
}
