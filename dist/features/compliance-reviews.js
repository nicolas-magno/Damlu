async function api(path, options = {}) {
  const {body, key, ...rest} = options;
  const response = await fetch('/api/' + path, {
    ...rest, signal:AbortSignal.timeout(8000),
    headers:{'X-Damlu-Review':'compliance', ...(body ? {'Content-Type':'application/json'} : {}),
      ...(key ? {'Idempotency-Key':key} : {})},
    ...(body ? {body:JSON.stringify(body)} : {})
  });
  if (response.status === 401 && path === 'reviews/session') return {};
  const result = await response.json();
  if (!response.ok) throw Object.assign(new Error(result.message), {status:response.status});
  return result;
}

async function submitReview(answer) {
  const policyTurn = {question:answer.question,asOf:answer.referenceDate};
  const contents = JSON.stringify({...policyTurn,version:answer.corpusVersion});
  const digest = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(contents));
  const key = Array.from(new Uint8Array(digest), value=>value.toString(16).padStart(2,'0')).join('');
  return api('reviews',{method:'POST',key,body:{policyTurn}});
}

export function createComplianceReviews({T, esc, $, paint, answer, refer}) {
  const state = {profile:null, rows:[], loading:false, error:'', submission:null, submitError:'', selected:null};
  const copy = (pt,en) => esc(T(pt,en));
  const status = value => ({
    PENDING_REVIEW:T('Aguardando análise','Awaiting review'), APPROVED:T('Orientação registrada','Guidance recorded'),
    REJECTED:T('Encerrado sem orientação','Closed without guidance'),
    NEEDS_DOCUMENTS:T('Aguardando informações','Awaiting information')
  })[value] ?? value;
  const explanation = error => error.status === 401 ? T('Escolha um perfil fictício e tente novamente.','Choose a demo profile and try again.')
    : error.status === 429 ? T('Limite de solicitações. Aguarde antes de tentar novamente.','Request limit reached. Wait before trying again.')
    : error.status === 409 ? T('O caso foi atualizado. Atualize a lista antes de tentar novamente.','The case changed. Refresh the list before trying again.')
    : T('Não foi possível concluir a operação. Tente novamente.','The operation could not be completed. Try again.');
  const button = (label,action,attrs='') => `<button type="button" class="btn outline" data-action="${action}" ${attrs}>${label}</button>`;

  function renderAction(response) {
    if (!response.needsReview) return '';
    if (state.submission?.answer === response) {
      const {review} = state.submission;
      return `<p tabindex="-1" id="policy-protocol"><strong>${copy('Protocolo','Case reference')}</strong> ${esc(review.id)}</p>
        ${button(copy('Acompanhar protocolo','Track case'),'policy-review-open',`data-case="${esc(review.id)}"`)}`;
    }
    if (state.profile?.reviewDomains?.includes('compliance')) return '';
    return `${!state.profile ? `<p>${copy('Entre como investidor fictício para enviar a pendência.','Choose the demo investor to send this question.')}</p>
      ${button(copy('Usar perfil investidor para encaminhar','Use demo investor to submit'),'policy-demo', 'data-profile="investor"')}`
      : button(copy('Encaminhar à análise humana','Request human review'),'policy-review-create',state.loading ? 'id="policy-review-send" disabled' : 'id="policy-review-send"')}
      <p role="status">${esc(state.submitError)}</p>`;
  }

  function renderCase(row) {
    const summary = row.summary;
    const decisionForm = state.profile?.reviewDomains?.includes('compliance') && state.profile.walletId !== row.ownerWalletId
      && row.status === 'PENDING_REVIEW';
    return `<article class="review-card result" id="policy-case" tabindex="-1">
      <h3>${esc(status(row.status))}</h3>
      <p><strong>${copy('Protocolo','Case reference')}</strong> ${esc(row.id)}</p>
      <p>${esc(summary.question || '')}</p>
      <p>${esc(summary.pending || '')}</p>
      <p><strong>${copy('Data de referência','Reference date')}</strong> ${esc(summary.referenceDate || '')}</p>
      <p><strong>${copy('Versão do corpus','Corpus version')}</strong> ${esc(row.ruleVersion)}</p>
      ${Array.isArray(summary.sources) && summary.sources.length ? `<ul class="line-list">${summary.sources.map(source => `<li>${refer(source)}</li>`).join('')}</ul>` : ''}
      ${row.decision ? `<p><strong>${copy('Decisão do revisor','Reviewer decision')}</strong> ${esc(row.protocol.reason)}</p>` : ''}
      ${decisionForm ? `<form id="policy-review-decision">
        <div class="field"><label for="policy-decision">${copy('Decisão','Decision')}</label><select name="decision" id="policy-decision">
          <option value="APPROVED">${copy('Registrar orientação','Record guidance')}</option>
          <option value="NEEDS_DOCUMENTS">${copy('Pedir informações adicionais','Request more information')}</option>
          <option value="REJECTED">${copy('Encerrar sem orientação','Close without guidance')}</option>
        </select></div><div class="field"><label for="policy-decision-reason">${copy('Parecer para o investidor','Notes for the investor')}</label>
          <textarea id="policy-decision-reason" name="reason" maxlength="300" required></textarea></div>
        <button type="submit" class="btn" ${state.loading ? 'disabled' : ''}>${copy('Registrar decisão','Save decision')}</button></form>` : ''}</article>`;
  }

  function render() {
    return `<section class="surface protection-section policy-review" id="policy-review" aria-labelledby="policy-review-title">
      <h2 id="policy-review-title" tabindex="-1">${copy('Análise humana','Human review')}</h2>
      <p>${copy('Use os perfis fictícios no mesmo navegador para enviar e revisar consultas desta demonstração.',
        'Use the fictional profiles in the same browser to send and review questions for this demo.')}</p>
      <div class="button-row">${button(copy('Entrar como investidor fictício','Use demo investor'),'policy-demo',
        `data-profile="investor" aria-pressed="${state.profile?.demoProfile === 'investor'}"`)}
      ${button(copy('Entrar como revisor fictício','Use demo reviewer'),'policy-demo',
        `data-profile="reviewer" aria-pressed="${state.profile?.demoProfile === 'reviewer'}"`)}
      ${state.profile ? button(copy('Atualizar protocolos','Refresh cases'),'policy-review-refresh') : ''}</div>
      <p id="policy-review-status" role="status">${esc(state.loading ? T('Aguarde…','Please wait…') : state.error ||
        (state.profile ? T(`${state.rows.length} protocolos disponíveis.`, `${state.rows.length} cases available.`) : ''))}</p>
      ${state.profile && state.rows.length ? `<ul class="line-list policy-cases">${state.rows.map(row=>`<li>${button(
        esc(status(row.status) + ' · ' + (row.summary.question || row.id)), 'policy-review-open',
        `data-case="${esc(row.id)}" aria-pressed="${state.selected?.id === row.id}"`)}</li>`).join('')}</ul>` : ''}
      ${state.selected ? renderCase(state.selected) : ''}</section>`;
  }

  async function refresh() {
    const {profile} = await api('reviews/session');
    state.profile = profile ?? null;
    state.rows = profile ? (await api('reviews?domain=compliance')).reviews : [];
    state.selected = state.rows.find(row=>row.id === state.selected?.id) ?? null;
    if (state.submission && !state.rows.some(row=>row.id === state.submission.review.id)) state.submission = null;
  }

  async function run(operation,{focus,submit=false} = {}) {
    if (state.loading) return;
    state.loading = true;
    state.error = state.submitError = '';
    paint();
    let complete = false;
    try { await operation(); complete = true; }
    catch (error) { state[submit ? 'submitError' : 'error'] = explanation(error); }
    finally {
      state.loading = false;
      paint();
      if (complete && focus) $(focus)?.focus();
    }
  }

  function onClick(el) {
    switch (el.dataset.action) {
      case 'policy-demo':
        return run(async () => {
          await api('auth/compliance-demo',{method:'POST',body:{profile:el.dataset.profile}});
          state.selected = null;
          await refresh();
        },{focus:el.closest('#policy-review') ? '#policy-review-title' : '#policy-review-send'});
      case 'policy-review-refresh': return run(refresh);
      case 'policy-review-open':
        return run(async () => { state.selected = (await api('reviews/'+el.dataset.case)).review; }, {focus:'#policy-case'});
      case 'policy-review-create': {
        const response = answer();
        if (!response?.needsReview) return;
        return run(async () => {
          const {review} = await submitReview(response);
          state.submission = {answer:response,review};
          state.rows = [review,...state.rows.filter(row=>row.id !== review.id)];
        }, {focus:'#policy-protocol',submit:true});
      }
    }
  }

  function onSubmit(form) {
    const selected = state.selected;
    if (!selected) return;
    const body = {decision:form.elements.decision.value,reason:form.elements.reason.value.trim(),expectedVersion:selected.version};
    return run(async () => {
      const {review} = await api('reviews/'+selected.id+'/decide',{method:'POST',body});
      state.selected = review;
      state.rows = state.rows.map(row=>row.id === review.id ? review : row);
    },{focus:'#policy-case'});
  }

  return {render, renderAction, onClick, onSubmit, onEnter:()=>run(refresh)};
}
