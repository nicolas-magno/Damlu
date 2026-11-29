import { validateSuccession } from "../prototype.js";

const steps = [
  ["A estrutura notifica os beneficiários cadastrados por e-mail simulado.", "The structure notifies registered beneficiaries by simulated email."],
  ["O beneficiário acessa o portal e comprova identidade (simulado nesta demo).", "The beneficiary visits the portal and verifies their identity (simulated in this demo)."],
  ["Período de contestação: 30 dias fictícios antes de qualquer execução.", "Dispute period: 30 fictional days before any execution."],
  ["Escolha: assumir a posição (portabilidade) ou resgatar com penalidade de 2% fictícia.", "Choose to take over the position (portability) or redeem with a fictional 2% penalty."]
];
const guardianGuide = [
  "O modelo 2 de 3 garante que nenhuma parte aja sozinha. Um guardião pode ser substituído com aprovação dos outros dois.",
  "The 2-of-3 model prevents anyone from acting alone. A guardian can be replaced with the approval of the other two."
];

export function createSuccessionPage({ app, T, heading, esc, shell }) {
  const state = { families: [], id: "", loadError: false };
  const current = () => state.families.find(family => family.id === state.id);
  const note = () => T("SIMULAÇÃO FICTÍCIA", "FICTIONAL SIMULATION");
  const record = (family, pt, en) => family.history.unshift({ time: new Date(), pt, en });
  const check = family => validateSuccession({
    beneficiaries: family.beneficiarios,
    holderCountry: family.pais,
    guardians: family.replaced ? ["g1", "g2", "g3"] : ["g1", "g2"],
    disputed: family.status === "disputed"
  });

  function render() {
    const title = heading(T("SUCESSÃO", "SUCCESSION"), T("Um plano que pode ser conferido.", "A plan people can verify."),
      T("Planeje a sucessão de uma família fictícia e simule as decisões dos beneficiários.", "Plan succession for a fictional family and simulate beneficiary decisions."), "pensando");
    const family = current();
    if (!family) return title + '<p role="status">' + (state.loadError
      ? T("Não foi possível carregar os cenários de sucessão.", "Could not load the succession scenarios.")
      : T("Carregando famílias fictícias…", "Loading fictional families…")) + '</p>';
    const rule = check(family);
    const total = family.beneficiarios.reduce((sum, person) => sum + (person.percentual ?? 0), 0);
    const status = {
      draft: T("Rascunho", "Draft"),
      review: T("Aguardando revisão humana", "Awaiting human review"),
      disputed: T("Contestação · execução suspensa", "Dispute · execution paused")
    };
    const names = [
      T("Assessor principal (simulado)", "Lead adviser (simulated)"),
      T("Familiar designado (simulado)", "Designated relative (simulated)"),
      family.replaced ? T("Guardião substituto (simulado)", "Replacement guardian (simulated)") : T("Terceiro de confiança (simulado)", "Trusted third party (simulated)")
    ];
    const rules = T(family.regrasJurisdicao, family.regrasJurisdicaoEn);
    return `${title}<div class="split"><div class="surface">
      <div class="field"><label for="succession-family">${T("Família fictícia", "Fictional family")}</label>
      <select id="succession-family">${state.families.map(item =>
        `<option value="${esc(item.id)}" ${item.id === state.id ? "selected" : ""}>${esc(item.id === "silva" ? "Silva" : "Santos")}</option>`).join("")}</select></div>
      <h2>${esc(family.titular)} · ${esc(family.pais)}</h2>
      <p>${T("Jurisdição da estrutura", "Structure jurisdiction")} · ${esc(family.jurisdicaoEstrutura)}</p>
      ${family.beneficiarios.map(person => `<div class="field"><label for="benef-${esc(person.id)}">${esc(person.nome)} · ${esc(person.pais)} · %
        ${person.menor ? `<span class="pill bridge-verify">${T("⚠ Menor — processo diferenciado", "⚠ Minor — separate process")}</span>` : ""}</label>
        <input id="benef-${esc(person.id)}" data-beneficiary="${esc(person.id)}" type="number" min="0" max="100" step="1" value="${esc(person.percentual)}"></div>`).join("")}
      <div class="result ${rule.percentagesValid ? "" : "warn"}"><strong>${T("Total", "Total")} · ${total}%</strong>
      <p>${rule.percentagesValid ? T("A divisão fecha em 100%.", "The allocation totals 100%.") : T("Use percentuais inteiros de 0 a 100 cuja soma seja 100%.", "Use whole percentages between 0 and 100 that add up to 100%.")}</p></div>
      <div class="button-row"><button class="btn" data-action="succession-review" ${rule.percentagesValid && !rule.disputed ? "" : "disabled"}>${T("Enviar para revisão simulada", "Send to simulated review")}</button>
      <button class="btn outline" data-action="succession-dispute">${T("Simular contestação", "Simulate dispute")}</button></div>
      </div><div class="surface"><h2>${T("Estado do caso", "Case status")}</h2><span class="pill orange">${status[family.status]}</span>
      ${rule.jurisdictionConflict ? `<p>${T("Jurisdições diferentes podem exigir processos paralelos.", "Different jurisdictions may require parallel proceedings.")}</p>` : ""}
      <h3>${T("Regras ilustrativas por jurisdição", "Illustrative jurisdiction rules")}</h3>
      <p class="eyebrow">${note()}</p>
      <ul class="line-list">${Object.entries(rules).map(([country, text]) => `<li><b>${esc(country)}</b><span>${esc(text)}</span></li>`).join("")}</ul>
      <div class="callout">${T("Nenhum efeito patrimonial nesta simulação", "This simulation has no financial effect")}</div>
      </div></div>
      <section class="surface" style="margin-top:18px"><h2>${T("Beneficiário desconhecia a posição", "Beneficiary was unaware of the position")}</h2>
      <button class="btn outline" data-action="succession-notify">${T("Simular: beneficiário não sabia do investimento", "Simulate: beneficiary was unaware of the investment")}</button>
      ${family.step >= 0 && rule.disputed ? `<p>${T("O caso está contestado. A simulação registra apenas a preferência do beneficiário.", "The case is disputed. The simulation records the beneficiary’s preference only.")}</p>` : ""}
      ${family.step >= 0 ? `<ol class="timeline">${steps.slice(0, family.step + 1).map(([pt, en]) => `<li>${T(pt, en)}</li>`).join("")}</ol>
      <p class="eyebrow">${note()}</p>
      <div class="button-row">${family.step < steps.length - 1 ? `<button class="btn" data-action="succession-next">${T("Próxima etapa", "Next step")}</button>`
      : `<button class="btn outline" data-action="succession-port">${T("Portabilidade", "Portability")}</button><button class="btn outline" data-action="succession-redeem">${T("Resgate (com penalidade)", "Redemption (with penalty)")}</button>`}</div>` : ""}
      ${family.decision ? `<div class="result" role="status"><strong>${T(...family.decision)}</strong><p>${T("Nenhum efeito patrimonial nesta simulação", "This simulation has no financial effect")}</p><p>${T("A escolha fica registrada como preferência do beneficiário.", "The choice is recorded as the beneficiary’s preference.")}</p></div>` : ""}</section>
      <section class="surface" style="margin-top:18px"><h2>${T("Guardiões", "Guardians")}</h2>
      <ul class="line-list">${names.map((name, i) => `<li><span>${T("Guardião", "Guardian")} ${i + 1} · ${name}</span><b>${i < 2 || family.replaced ? T("Ativo", "Active") : T("Pendente", "Pending")}</b></li>`).join("")}</ul>
      <p>${T(...guardianGuide)}</p>
      <button class="btn outline" data-action="succession-guardians">${T("Explicar o modelo 2 de 3", "Explain the 2-of-3 model")}</button>
      <button class="btn outline" data-action="succession-replace" ${family.replaced ? "disabled" : ""}>${T("Simular substituição com aprovação dos dois guardiões ativos", "Simulate replacement with both active guardians' approval")}</button></section>
      <section class="surface" style="margin-top:18px"><h2>${T("Histórico de alterações", "Change history")}</h2>
      ${family.history.length ? `<ol class="timeline">${family.history.map(event =>
        `<li><time datetime="${event.time.toISOString()}">${event.time.toLocaleString(T("pt-BR", "en-US"))}</time><b>${esc(T(event.pt, event.en))}</b></li>`).join("")}</ol>`
      : `<p>${T("Nenhuma alteração nesta sessão.", "No changes this session.")}</p>`}</section>`;
  }

  function afterRender() {
    const family = current();
    if (!family) return;
    const rule = check(family);
    if (family.guide === "guardians") window.__lina?.say("explicando", ...guardianGuide);
    else if (family.guide === "flow" && !family.decision) window.__lina?.say("explicando", ...steps[family.step]);
    else if (!rule.percentagesValid) window.__lina?.say("alerta", "A divisão precisa fechar em 100%.", "The allocation must total 100%.");
    else if (rule.jurisdictionConflict) window.__lina?.say("explicando", "Jurisdições diferentes podem exigir processos paralelos.", "Different jurisdictions may require parallel proceedings.");
  }

  function onClick(el) {
    const family = current();
    if (!family) return;
    family.guide = "";
    switch (el.dataset.action) {
      case "succession-review":
        if (!check(family).percentagesValid || family.status === "disputed") return;
        family.status = "review";
        record(family, "Plano enviado para revisão fictícia.", "Plan sent for fictional review.");
        break;
      case "succession-dispute":
        family.status = "disputed";
        record(family, "Contestação simulada. Execução suspensa.", "Simulated dispute. Execution paused.");
        break;
      case "succession-notify":
        family.step = 0;
        family.decision = null;
        family.guide = "flow";
        break;
      case "succession-next":
        if (family.step < 0 || family.step >= steps.length - 1) return;
        family.step++;
        family.guide = "flow";
        break;
      case "succession-port":
      case "succession-redeem":
        if (family.step !== steps.length - 1) return;
        family.decision = el.dataset.action === "succession-port"
          ? ["Portabilidade escolhida", "Portability selected"]
          : ["Resgate escolhido com penalidade fictícia de 2%", "Redemption selected with a fictional 2% penalty"];
        record(family, ...family.decision);
        break;
      case "succession-replace":
        if (family.replaced) return;
        family.replaced = true;
        record(family, "Substituição simulada aprovada pelos dois guardiões ativos.", "Simulated replacement approved by both active guardians.");
        family.guide = "guardians";
        break;
      case "succession-guardians":
        family.guide = "guardians";
        break;
      default:
        return;
    }
    shell();
  }

  function onChange({ target }) {
    if (target.id === "succession-family") {
      state.id = target.value;
      shell();
      return;
    }
    const family = current();
    const person = family?.beneficiarios.find(item => item.id === target.dataset.beneficiary);
    if (!person) return;
    const old = person.percentual;
    const value = Number.isFinite(target.valueAsNumber) ? target.valueAsNumber : null;
    if (old === value) return;
    person.percentual = value;
    if (family.status === "review") family.status = "draft";
    family.guide = "";
    record(family, person.nome + " · " + (old ?? "—") + "% → " + (value ?? "—") + "%",
      person.nome + " · " + (old ?? "—") + "% → " + (value ?? "—") + "%");
    shell();
  }

  async function init() {
    try {
      const response = await fetch("./fixtures/familias-ficticicias.json");
      if (!response.ok) throw new Error("Fixture unavailable");
      const { familias } = await response.json();
      state.families = familias.map(family => ({ ...family, history: [], status: "draft", step: -1 }));
      state.id = state.families[0].id;
    } catch {
      state.loadError = true;
    }
    if (app.page === "succession") shell();
  }

  return { render, onClick, onChange, afterRender, init };
}
