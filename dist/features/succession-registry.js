export function createSharedSuccession({ app, T, heading, esc, shell, $, investor }) {
  let rows = null;
  let loading = false;
  let error = '';
  let activeRequest = null;
  const retries = new Map();
  const selected = () => T('pt-BR', 'en-US');
  const escape = value => esc(String(value ?? ''));
  const date = value => escape(new Date(value).toLocaleString(selected()));
  const money = (cents, currency) => escape(new Intl.NumberFormat(selected(), { style: 'currency', currency }).format(cents / 100));
  const units = count => escape(new Intl.NumberFormat(selected()).format(count / 100));
  const email = actor => actor + '@damlu.example';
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
    report: T('Óbito fictício comunicado', 'Fictional death reported'), claim: T('Convite aceito', 'Invitation accepted'),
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
    biometric: T('Biometria facial simulada', 'Simulated facial biometrics')
  })[code] ?? escape(code);
  const control = (action, label, value, outline = false) => `<button type="button" class="btn${outline ? ' outline' : ''}" data-cartorio-action="${action}"${value ? ' value="' + escape(value) + '"' : ''}${disabled()}>${label}</button>`;
  const submit = (label, blocked = false) => `<button type="submit" class="btn"${blocked ? ' disabled' : disabled()}>${label}</button>`;

  function help() {
    return `<details class="surface"><summary>${T('Contas e roteiro da demonstração', 'Demo accounts and walkthrough')}</summary>
      <p>${T('Abra cada conta em um perfil separado do navegador ou saia antes de trocar. Use apenas as contas fictícias desta lista.', 'Open each account in a separate browser profile or sign out before switching. Use only the fictional accounts below.')}</p>
      <ol><li>${T('Titulares publicam o plano', 'Holders publish the plan')} · ${['titular-silva', 'titular-santos', 'titular-alemao'].map(actor => '<code>' + email(actor) + '</code>').join(', ')}</li>
        <li>${T('A estrutura comunica o óbito fictício', 'The structure reports a fictional death')} · <code>${email('estrutura-cartorio')}</code></li>
        <li>${T('O beneficiário recebe a notificação e apresenta evidências', 'The beneficiary receives a notice and submits evidence')} · ${['herdeira-ana', 'herdeiro-pedro', 'herdeiro-miguel', 'herdeiro-erik'].map(actor => '<code>' + email(actor) + '</code>').join(', ')}</li>
        <li>${T('A revisão confere as evidências e decide após o quórum', 'The reviewer verifies evidence and decides after quorum')} · <code>${email('revisor')}</code></li>
        <li>${T('Dois guardiões confirmam o mesmo requerimento', 'Two guardians confirm the same claim')} · ${[1, 2, 3, 4].map(number => '<code>' + email('guardiao-' + number) + '</code>').join(', ')}</li></ol>
      <a href="#login" data-action="cartorio-demo-login" data-cartorio-action="login">${T('Entrar com uma conta fictícia', 'Sign in with a fictional account')}</a>
    </details>`;
  }

  function editPlan(row) {
    const { plan, id } = row;
    const saved = new Map(plan.beneficiaries.map(person => [person.id, person]));
    const draft = plan.version === 0 ? investor?.get().succession?.cases?.[id] : null;
    return `<form class="invest-stack" data-cartorio-form="save">
      <h3>${T('Plano de beneficiários', 'Beneficiary plan')}</h3>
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
          <div class="field"><label for="${escape(inputId)}-country">${T('País (código)', 'Country (code)')}</label><input id="${escape(inputId)}-country" type="text" name="country" maxlength="2" value="${escape(stored?.country ?? 'BR')}"></div>
          <div class="field"><label for="${escape(inputId)}-share">${T('Percentual', 'Allocation percent')}</label><input id="${escape(inputId)}-share" type="number" name="share" min="0" max="100" step="1" value="${Number.isInteger(legacyShare) ? escape(legacyShare) : stored?.share ?? 0}"></div>
        </fieldset>`;
      }).join('')}
      <div class="field"><label for="cartorio-${id}-instructions">${T('Instruções do titular', 'Holder instructions')}</label>
      <textarea id="cartorio-${id}-instructions" name="instructions" maxlength="1000">${escape(draft?.instructions ?? plan.instructions)}</textarea></div>
      <div class="button-row">${submit(T('Salvar rascunho','Save draft'))}
        ${plan.canPublish ? control('publish', T('Publicar plano','Publish plan'), null, true) : ''}
        ${plan.canPublish && plan.published ? control('unpublish', T('Revogar publicação','Revoke publication'), null, true) : ''}</div>
        <p>${T('A publicação usa o último rascunho salvo. Durante um caso, a versão publicada fica vinculada ao protocolo.',
          'Publishing uses the last saved draft. During a case, the published version remains linked to its protocol.')}</p></form>
      ${plan.history.length ? `<details><summary>${T('Histórico de versões do plano', 'Plan version history')}</summary>
        <ol class="timeline">${[...plan.history].reverse().map(event => `<li><time datetime="${escape(event.at)}">${date(event.at)}</time>
          <strong>${actionLabel(event.event)} · v${event.version}</strong> · ${escape(event.actor)}
          <p>${event.snapshot.beneficiaries.map(person => escape(person.name) + ' ' + person.share + '% · ' + escape(person.country)).join(', ')}</p>
          <p>${escape(event.snapshot.instructions)}</p></li>`).join('')}</ol></details>` : ''}`;
  }

  function formatQuote(quote) {
    const { units: count, grossCents, penaltyCents, netCents, currency } = quote;
    return `<dl class="invest-facts cartorio-quote">
      <div><dt>${T('Parcela em cotas', 'Shares allocated')}</dt><dd>${units(count)}</dd></div>
      <div><dt>${T('Valor bruto e valor da portabilidade', 'Gross value and portability value')}</dt><dd>${money(grossCents, currency)}</dd></div>
      <div><dt>${T('Penalidade fictícia de resgate (2%)', 'Fictional redemption penalty (2%)')}</dt><dd>${money(penaltyCents, currency)}</dd></div>
      <div><dt>${T('Valor líquido do resgate', 'Net redemption value')}</dt><dd>${money(netCents, currency)}</dd></div>
    </dl>`;
  }

  function receiptHtml(receipt) {
    const port = receipt.choice === 'port';
    return `<div class="result" role="status"><strong>${port ? T('Comprovante de portabilidade', 'Portability receipt') : T('Comprovante de resgate', 'Redemption receipt')}</strong>
      <p><code>${escape(receipt.id)}</code> · <time datetime="${escape(receipt.at)}">${date(receipt.at)}</time></p>
      <p>${port ? T('Cotas transferidas na demo', 'Shares transferred in demo') : T('Cotas baixadas na demo', 'Shares retired in demo')} · ${units(port ? receipt.units : receipt.retiredUnits)}</p>
      <p>${port ? T('Valor da posição transferida', 'Position value transferred') : T('Crédito fictício líquido', 'Net fictional credit')} · ${money(receipt.cents, receipt.currency)}</p></div>`;
  }

  function findingsHtml(opinion) {
    return `<ul class="line-list">${opinion.findings.map(item => `<li><strong>${escape(item.country)}</strong><span>
      ${escape(T(item.reason, item.reasonEn ?? item.reason))}${item.missing.length ? ' · ' + T('Pendentes', 'Missing') + ' ' + item.missing.map(docName).join(', ') : ''}</span></li>`).join('')}</ul>`;
  }

  function opinionHtml(claim) {
    const { opinion } = claim;
    return `<details><summary>${T('Parecer por jurisdição', 'Jurisdiction opinion')} · ${state(opinion.status)} · v${opinion.version}</summary>
      ${findingsHtml(opinion)}
      ${claim.minor ? `<p>${T('A estrutura deve orientar o representante legal e encaminhar o caso para análise humana. O recebimento direto fica bloqueado.', 'The structure must guide the legal representative and refer the case for human review. Direct receipt is blocked.')}</p>` : ''}
      ${opinion.status === 'REJECTED' ? `<p>${T('A revisão deve avaliar uma alternativa jurídica. Portabilidade e resgate estão bloqueados para esta parcela.', 'The reviewer must assess a legal alternative. Portability and redemption are blocked for this allocation.')}</p>` : ''}
      ${claim.reviewReason ? `<p>${T('Decisão humana', 'Human decision')} · ${state(claim.reviewStatus)} · ${escape(claim.reviewReason)}</p>` : ''}</details>`;
  }

  function claimControls(row, claim) {
    if (row.case.status !== 'open' || claim.status === 'executed') return '';
    if (row.role === 'beneficiary') {
      if (claim.status === 'ready') return `<p>${T('O registro da saída é definitivo neste caso fictício. Confira os valores antes de escolher.', 'The exit is final in this fictional case. Review the amounts before choosing.')}</p>
        <div class="button-row">${control('execute', T('Executar portabilidade', 'Execute portability'), 'port')}${control('execute', T('Executar resgate', 'Execute redemption'), 'redeem', true)}</div>`;
      if (['awaiting_evidence', 'verifying', 'NEEDS_DOCUMENTS'].includes(claim.status)) {
        return `<form data-cartorio-form="evidence" class="invest-stack"><fieldset class="cartorio-evidence">
          <legend>${T('Evidências do requerimento (simulação)', 'Claim evidence (simulation)')}</legend>
          ${claim.opinion.required.map(doc => `<label><input type="checkbox" name="document" value="${escape(doc)}"${claim.documents.includes(doc) ? ' checked' : ''}> ${docName(doc)}</label>`).join('')}
          </fieldset>${submit(T('Enviar evidências fictícias', 'Submit fictional evidence'))}</form>`;
      }
    }
    if (row.role === 'guardian' && ['awaiting_guardians', 'PENDING_REVIEW'].includes(claim.status) && !claim.voted) {
      return control('vote', T('Confirmar como guardião', 'Confirm as guardian'));
    }
    if (row.role === 'reviewer' && claim.status === 'verifying') {
      const complete = ['death', 'identity', 'biometric'].every(item => claim.documents.includes(item));
      return `<p>${claim.documents.map(docName).join(', ')}</p>${complete ? control('verify', T('Confirmar evidências básicas', 'Verify basic evidence'))
        : `<p>${T('Aguardando as três evidências básicas.', 'Waiting for all three basic proofs.')}</p>`}`;
    }
    if (row.role === 'reviewer' && claim.status === 'PENDING_REVIEW') {
      const available = claim.opinion.status === 'APPROVED' ? ['APPROVED', 'NEEDS_DOCUMENTS', 'REJECTED'] : ['NEEDS_DOCUMENTS', 'REJECTED'];
      return `<form class="invest-stack" data-cartorio-form="review">
        <label>${T('Decisão humana', 'Human decision')} <select name="decision">${available.map(key => `<option value="${key}">${state(key)}</option>`).join('')}</select></label>
        <label>${T('Justificativa da revisão', 'Review rationale')} <textarea name="reason" required maxlength="300"></textarea></label>
        ${submit(T('Registrar decisão', 'Record decision'))}</form>`;
    }
    return '';
  }

  function claimHtml(row, claim) {
    return `<article class="cartorio-claim" data-key="cartorio-claim-${escape(claim.id)}" data-cartorio-claim="${escape(claim.id)}">
      <h4>${escape(claim.name ?? claim.id)} ${claim.country ? '· ' + escape(claim.country) + ' · ' + claim.share + '%' : ''}</h4>
      <p><strong>${state(claim.status)}</strong> · ${T('Quórum', 'Quorum')} <span>${claim.voteCount}/3</span></p>
      ${claim.deadline ? `<p>${T('Término da contestação', 'Dispute window ends')} · <time datetime="${escape(claim.deadline)}">${date(claim.deadline)}</time> · ${claim.daysLeft} ${T('dias restantes', 'days left')}</p>` : ''}
      ${claim.quote ? formatQuote(claim.quote) : ''}
      ${claim.opinion.findings ? opinionHtml(claim) : ''}
      ${claim.receipt ? receiptHtml(claim.receipt) : claimControls(row, claim)}
    </article>`;
  }

  function historyHtml(record) {
    return `<details><summary>${T('Trilha de auditoria', 'Audit trail')}</summary><ol class="timeline">
      ${[...record.history].reverse().map(event => `<li><time datetime="${escape(event.at)}">${date(event.at)}</time>
        <strong>${actionLabel(event.action)}</strong> · ${escape(event.actor)} · ${state(event.from)} → ${state(event.to)}
        <p>${T('Plano', 'Plan')} v${event.planRevision} · ${T('Regra', 'Rule')} v${event.ruleVersion}${event.claimId ? ' · ' + escape(event.claimId) : ''}</p>
        ${event.detail?.receiptId ? `<p>${T('Registro da saída', 'Exit record')} · <code>${escape(event.detail.receiptId)}</code></p>` : ''}
        ${event.detail?.opinion?.findings ? `<details><summary>${T('Parecer registrado', 'Recorded opinion')} · ${state(event.detail.opinion.status)}</summary>
          ${findingsHtml(event.detail.opinion)}</details>` : ''}
        ${event.detail?.decision ? `<p>${state(event.detail.decision)}</p>` : ''}
        ${event.detail?.reason ? `<p>${escape(event.detail.reason)}</p>` : ''}</li>`).join('')}
      </ol></details>`;
  }

  function caseHtml(row) {
    if (row.notice) return `<div class="callout">
      <p><strong>${T('Você recebeu uma notificação fictícia.', 'You received a fictional notice.')}</strong></p>
      <p>${T('A estrutura identificou uma posição que pode envolver você. Use o protocolo abaixo para acessar seu requerimento. Em caso de dúvida, fale com o canal fictício indicado.', 'The structure found an investment position that may involve you. Use this protocol to access your claim. For help, use the fictional contact below.')}</p>
      <p>${T('Protocolo', 'Protocol')} · <code>${escape(row.notice.protocol)}</code> · <time datetime="${escape(row.notice.issuedAt)}">${date(row.notice.issuedAt)}</time></p>
      <p>${T('Canal de atendimento fictício', 'Fictional support contact')} · <code>${escape(row.notice.contact)}</code></p>
      ${control('claim', T('Abrir meu requerimento', 'Open my claim'))}</div>`;
    const record = row.case;
    if (!record) return `<p>${T('Nenhum caso disponível para esta conta.', 'No case is available for this account.')}</p>`;
    return `<div class="invest-stack"><p><strong>${state(record.status)}</strong> · <code>${escape(record.id)}</code></p>
      <p>${T('Estrutura', 'Structure')} · ${escape(record.structureCountry)} · ${T('Titular', 'Holder')} · ${escape(record.holderCountry)} · ${T('Cotas restantes', 'Remaining shares')} · ${units(record.remainingUnits)}</p>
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
      ${record.status === 'open' && row.role === 'guardian' && !record.guardians.includes('guardiao-4') ?
        `<form data-cartorio-form="replace" class="invest-stack"><h4>${T('Substituir guardião', 'Replace guardian')}</h4>
          ${record.replacement ? `<p>${T('Proposta atual', 'Current proposal')} · ${escape(record.replacement.target)} · ${record.replacement.votes.length}/2</p>` : ''}
          <label>${T('Guardião a ser substituído', 'Guardian to replace')} <select name="guardian" required>
          ${record.guardians.filter(guardian => guardian !== row.actorId && (!record.replacement || record.replacement.target === guardian)).map(guardian => `<option>${escape(guardian)}</option>`).join('')}</select></label>
          ${submit(T('Consentir substituição', 'Consent to replacement'), record.replacement?.votes.includes(row.actorId) || record.replacement?.target === row.actorId)}</form>` : ''}
      ${historyHtml(record)}</div>`;
  }

  function scenarioHtml(row) {
    return `<section class="surface invest-stack cartorio-scenario" id="cartorio-scenario-${escape(row.id)}" data-cartorio-scenario="${escape(row.id)}">
      <h3 tabindex="-1">${escape(row.label)}</h3><p class="eyebrow">${roles()[row.role]}</p>
      ${row.role === 'owner' ? editPlan(row) : ''}
      ${row.role === 'structure' && row.plan.canReport ?
        control('report', T('Comunicar óbito fictício', 'Report fictional death')) : ''}
      ${caseHtml(row)}
      ${row.past?.length ? `<details><summary>${T('Casos anteriores', 'Previous cases')}</summary>
        ${row.past.map(record => `<div><p><code>${escape(record.id)}</code> · ${state(record.status)}</p>${historyHtml(record)}</div>`).join('')}</details>` : ''}
    </section>`;
  }

  function render() {
    const title = heading(T('SUCESSÃO', 'SUCCESSION'), T('Cartório Digital', 'Digital Succession Registry'),
      T('Planeje a sucessão e acompanhe a habilitação em casos fictícios compartilhados.', 'Plan succession and follow eligibility in shared fictional cases.'));
    return `${rows?.length ? title : ''}<section id="cartorio" class="invest-stack cartorio-registry" aria-busy="${loading || Boolean(activeRequest)}">
      ${rows?.length ? '' : `<h2>${T('Cartório Digital', 'Digital Succession Registry')}</h2>`}
      <p class="callout">${T('Simulação fictícia. A revisão da demo representa etapas que, em um caso real, dependem de profissionais e do processo jurídico.',
        'Fictional simulation. Demo reviews represent steps that would require professional involvement and legal proceedings in a real case.')}</p>
      ${help()}
      <div>${control('refresh', T('Atualizar casos', 'Refresh cases'), null, true)}</div>
      ${error ? `<p role="alert" class="action-blocked">${escape(error)}</p>` : ''}
      ${loading ? `<p role="status">${T('Carregando casos…', 'Loading cases…')}</p>` : ''}
      ${rows && !rows.length ? `<p>${T('Use uma conta fictícia do roteiro para participar de um caso compartilhado.', 'Use a fictional walkthrough account to join a shared case.')}</p>` : ''}
      ${rows?.map(scenarioHtml).join('') ?? ''}</section>`;
  }

  async function refresh() {
    if (loading || activeRequest) return;
    loading = true;
    try {
      const response = await fetch('/api/succession', { cache: 'no-store' });
      if (!response.ok) throw Error();
      rows = (await response.json()).scenarios;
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
    } catch {
      error = T('A resposta não chegou. Repita a mesma ação para confirmar o registro.', 'The response was interrupted. Repeat the same action to confirm the record.');
    } finally {
      activeRequest = null;
      scope.removeAttribute('aria-busy');
      if (app.page === 'succession') {
        const focused = scope.contains(document.activeElement) || document.activeElement === document.body;
        shell();
        if (focused && document.activeElement === document.body) $('#cartorio-scenario-' + id + ' h3')?.focus();
      }
    }
  }

  function onClick(button) {
    const action = button.dataset.cartorioAction;
    if (!action) return false;
    if (action === 'login') {
      sessionStorage.setItem('damlu-login-destination', 'succession');
      return true;
    }
    if (action === 'refresh') {
      refresh();
      shell();
      return true;
    }
    const row = rows?.find(item => item.id === button.closest('[data-cartorio-scenario]')?.dataset.cartorioScenario);
    const data = action === 'claim' ? { protocol: row?.notice?.protocol } : action === 'execute' ? { choice: button.value } : {};
    command(button, action, data);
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
    } else if (action === 'evidence') data = { documents: fields.getAll('document') };
    else data = Object.fromEntries(fields);
    command(form, action, data);
  }

  return { render, onClick, onSubmit, refresh, hasCaseAccess: () => Boolean(rows?.length) };
}
