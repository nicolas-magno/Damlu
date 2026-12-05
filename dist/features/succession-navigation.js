const email = actor => actor + '@damlu.example';

export function renderSuccessionRoles(T, escape, open = false) {
  const demoRoles = [
    ['titular-silva', T('Titular · Família Silva', 'Holder · Silva family')],
    ['titular-santos', T('Titular · Família Santos', 'Holder · Santos family')],
    ['titular-alemao', T('Titular · Família Alemão', 'Holder · Alemão family')],
    ['estrutura-cartorio', T('Estrutura responsável', 'Structure operator')],
    ['revisor', T('Revisor humano', 'Human reviewer')],
    ...[1, 2, 3, 4].map(number => ['guardiao-' + number, T('Guardião ', 'Guardian ') + number]),
    ...['herdeira-ana', 'herdeiro-pedro', 'herdeiro-joao', 'herdeiro-miguel', 'herdeiro-erik', 'herdeira-lucia', 'herdeiro-convidado-silva', 'herdeiro-convidado-santos', 'herdeiro-convidado-alemao']
      .map(actor => [actor, T('Beneficiário · ', 'Beneficiary · ') + actor.replace(/^herdeir[ao]-/, '').replace('convidado-', T('adicional da família ', 'additional from family '))])
  ];
  return `<details class="surface cartorio-roles" ${open ? "open" : ""}>
    <summary>${T('Contas e roteiro da demonstração', 'Demo accounts and walkthrough')}</summary>
    <p>${T('Troque de conta para atuar como outro participante do mesmo caso. O login substitui a sessão desta janela.',
      'Switch accounts to act as another participant in the same case. Signing in replaces this window’s session.')}</p>
    <label class="field">${T('Papel e conta fictícia', 'Role and fictional account')}
      <select id="cartorio-demo-actor">${demoRoles.map(([actor, label]) => `<option value="${email(actor)}">${escape(label)}</option>`).join('')}</select></label>
    <a class="btn" href="#login" data-action="cartorio-demo-login" data-cartorio-action="login">${T('Entrar com uma conta fictícia', 'Sign in with a fictional account')}</a>
  </details>`;
}

export function renderSuccessionSteps(T, phase) {
  const labels = [
    T('Definir o plano', 'Set up the plan'), T('Comunicar e habilitar', 'Notify and verify'),
    T('Revisar e contestar', 'Review and contest'), T('Registrar a saída', 'Record the exit')
  ];
  return `<ol class="cartorio-flow" aria-label="${T('Etapas da sucessão', 'Succession steps')}">${labels.map((label, index) =>
    `<li ${index === phase ? 'aria-current="step"' : ''}><span>${index + 1}</span>${label}</li>`).join('')}</ol>`;
}

export function successionPhase(row) {
  if (row.case?.status === 'completed') return 3;
  const claims = row.case?.claims ?? [];
  if (claims.some(claim => ['ready', 'executed'].includes(claim.status))) return 3;
  if (row.case?.status === 'disputed' || claims.some(claim => ['PENDING_REVIEW', 'contestation', 'NEEDS_DOCUMENTS', 'REJECTED'].includes(claim.status))) return 2;
  return row.case || row.plan?.published || row.role === 'beneficiary' ? 1 : 0;
}
