export function createSuccessionClaims({ T, escape, money, units, date, docName, state, control, submit, contactChannels, awarenessLabels }) {
  function formatQuote(quote) {
    const { units: count, grossCents, penaltyBps = 200, penaltyCents, netCents, currency } = quote;
    return `<dl class="invest-facts cartorio-quote">
      <div><dt>${T('Parcela em cotas', 'Shares allocated')}</dt><dd>${units(count)}</dd></div>
      <div><dt>${T('Valor bruto e valor da portabilidade', 'Gross value and portability value')}</dt><dd>${money(grossCents, currency)}</dd></div>
      <div><dt>${T(`Penalidade fictícia de resgate (${penaltyBps / 100}%)`, `Fictional redemption penalty (${penaltyBps / 100}%)`)}</dt><dd>${money(penaltyCents, currency)}</dd></div>
      <div><dt>${T('Valor líquido do resgate', 'Net redemption value')}</dt><dd>${money(netCents, currency)}</dd></div>
    </dl><p class="muted">${T('A saída antecipada usa a regra fictícia do Desafio 9. A penalidade incide sobre o bruto e é arredondada para baixo ao centavo.',
      'Early exit uses the fictional Challenge 9 rule. The penalty applies to gross value and is rounded down to the cent.')}
      <a href="#market" data-page="market">${T('Abrir mercado secundário', 'Open secondary market')}</a></p>`;
  }

  function receiptHtml(receipt, role) {
    const port = receipt.choice === 'port';
    return `<div class="result" role="status"><strong>${port ? T('Comprovante de portabilidade', 'Portability receipt') : T('Comprovante de resgate', 'Redemption receipt')}</strong>
      <p><code>${escape(receipt.id)}</code> · <time datetime="${escape(receipt.at)}">${date(receipt.at)}</time></p>
      <p>${port ? T('Cotas transferidas na demo', 'Shares transferred in demo') : T('Cotas baixadas na demo', 'Shares retired in demo')} · ${units(port ? receipt.units : receipt.retiredUnits)}</p>
      <p>${port ? T('Valor da posição transferida', 'Position value transferred') : T('Crédito fictício líquido', 'Net fictional credit')} · ${money(receipt.cents, receipt.currency)}</p>
      ${(role === 'beneficiary' && port) ? `<a href="#token" data-page="token">${T('Ver cotas na carteira', 'View shares in wallet')}</a>` : ''}</div>`;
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
    if (claim.status === 'contestation') return `<p>${T('A saída fica disponível após o prazo, se não houver contestação ou revogação.',
      'The exit becomes available after the window if the case remains undisputed and active.')}</p>`;
    if (row.role === 'structure' && claim.status === 'invited') return contactForm(claim);
    if (row.role === 'beneficiary') {
      if (claim.status === 'ready') {
        return `<p>${T('Escolha manter as cotas na carteira ou receber o valor líquido em saldo fictício.', 'Choose to keep shares in your portfolio or receive the net amount in your demo balance.')}</p>
          <div class="button-row">${control('confirm-exit', T('Executar portabilidade', 'Execute portability'), 'port')}${control('confirm-exit', T('Executar resgate', 'Execute redemption'), 'redeem', true)}</div>`;
      }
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

  function contactForm(claim) {
    return `<form data-cartorio-form="notify" class="cartorio-contact-form">
      <label class="field">${T('Canal do aviso fictício', 'Fictional notice channel')}
        <select name="channel">${Object.entries(contactChannels()).map(([key, label]) =>
          `<option value="${key}" ${claim.contact?.channel === key ? "selected" : ""}>${label}</option>`).join('')}</select></label>
      ${submit(T('Registrar canal', 'Record channel'))}
    </form>`;
  }

  function contactStatus(contact) {
    if (!contact) return '';
    return `<p class="cartorio-contact-state">${contactChannels()[contact.channel]} · ${T('Aviso em', 'Notified on')} ${date(contact.notifiedAt)}
      ${contact.acknowledgedAt ? `· ${T('Contato confirmado em', 'Contact confirmed on')} ${date(contact.acknowledgedAt)} · ${awarenessLabels()[contact.awareness] ?? ''}`
        : `· ${T('Aguardando retorno do beneficiário', 'Waiting for the beneficiary to respond')}`}</p>`;
  }

  function claimHtml(row, claim) {
    return `<article class="cartorio-claim" data-key="cartorio-claim-${escape(claim.id)}" data-cartorio-claim="${escape(claim.id)}">
      <h4>${escape(claim.name ?? claim.id)} ${claim.country ? '· ' + escape(claim.country) + ' · ' + claim.share + '%' : ''}</h4>
      <p><strong>${state(claim.status)}</strong> · ${T('Confirmações', 'Confirmations')} <span>${claim.voteCount}/2 ${T('necessárias', 'required')}</span></p>
      ${contactStatus(claim.contact)}
      ${claim.deadline ? `<p>${T('Término da contestação', 'Dispute window ends')} · <time datetime="${escape(claim.deadline)}">${date(claim.deadline)}</time> · ${claim.daysLeft} ${T('dias restantes', 'days left')}</p>` : ''}
      ${claim.quote ? `<details class="cartorio-value" ${claim.status === 'ready' ? 'open' : ''}><summary>${T('Valores de portabilidade e resgate', 'Portability and redemption amounts')}</summary>${formatQuote(claim.quote)}</details>` : ''}
      ${claim.opinion.findings ? opinionHtml(claim) : ''}
      ${claim.receipt ? receiptHtml(claim.receipt, row.role) : claimControls(row, claim)}
    </article>`;
  }

  return { claimHtml, findingsHtml };
}
