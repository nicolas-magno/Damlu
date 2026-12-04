export function sessionAction(action, label, { outline = false, answer, disabled = false } = {}) {
  return `<button type="button" class="btn${outline ? " outline" : ""}" data-action="${action}"${typeof answer === "boolean" ? ` data-correct="${answer}"` : ""}${disabled ? " disabled" : ""}>${label}</button>`;
}

export function sessionFooter(buttons, feedback = "", tone = "") {
  return `<div class="learn-session-footer"${tone ? ` data-feedback="${tone}"` : ""}><div class="learn-session-footer-inner">
    ${feedback}<div class="learn-session-actions">${buttons}</div></div></div>`;
}

export function sessionFeedback(id, correct, title, detail = "") {
  return `<div class="learn-session-feedback" id="${id}" role="status" tabindex="-1">
    <strong><span aria-hidden="true">${correct ? "✓" : "↻"}</span> <span>${title}</span></strong>${detail}</div>`;
}

export function exerciseVisual(T, visual) {
  const fair = visual.kind === "fair";
  const title = fair ? T("Caixa da feira", "Fair cash record") : T("Extrato de cotas", "Share statement");
  const currency = T("R$ ", "$");
  const values = fair ? [[T("Ingressos", "Tickets"), `+ ${currency}${visual.sales}`], [T("Tinta", "Paint"), `− ${currency}${visual.paint}`]]
    : [[T("Cotas do fundo", "Fund shares"), visual.total], [T("Cotas de Ana", "Ana’s shares"), visual.held]];
  return `<figure class="learn-scenario" data-kind="${visual.kind}"><figcaption>${title}</figcaption>
    <dl>${values.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join("")}</dl></figure>`;
}
