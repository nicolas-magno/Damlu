import { validateSuccession, evaluateJurisdictions, approveGuardian, revokeSuccession, successionAmounts } from "../prototype.js";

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

export function createSuccessionPage({ app, T, heading, esc, shell, investor, $ }) {
  const state = { families: [], id: "", loadError: false, config: { countries: {} }, configError: '' };
  const current = () => state.families.find(family => family.id === state.id);
  const note = () => T("SIMULAÇÃO FICTÍCIA", "FICTIONAL SIMULATION");
  const record = (family, pt, en, actor = 'Titular', rule = 'Plano fictício') => family.history.unshift({ time: new Date().toISOString(), pt, en, actor, rule });
  const percent = family => family.beneficiarios.reduce((sum, person) => sum + (person.percentual ?? 0), 0);

  function persist() {
    const family = current();
    if (!family) return;
    const { status, step, replaced, decision, history, instructions, approvals, checklist, notifiedAt, beneficiaries, documents } = family;
    const percentages = Object.fromEntries(family.beneficiarios.map(person => [person.id, person.percentual]));
    const cases = investor?.get().succession?.cases ?? {};
    investor?.setSuccession({ family: family.id, status, rules: state.config, cases: { ...cases, [family.id]: {
      status, step, replaced: Boolean(replaced), decision, history, percentages, instructions, approvals, checklist, notifiedAt, beneficiaries, documents
    } } });
  }

  function renderAllocation(total, valid) {
    const message = valid ? T("A divisão fecha em 100%.", "The allocation totals 100%.")
      : T("A soma precisa chegar a 100%. Use números inteiros de 0 a 100.", "The allocation must total 100%. Use whole numbers from 0 to 100.");
    return `<p id="succession-total-label"><strong>${T("Total destinado", "Total allocated")} · ${esc(total)}%</strong></p>
      <meter min="0" max="100" value="${Math.max(0, Math.min(100, total))}" aria-labelledby="succession-total-label"></meter>
      <p role="status">${message}</p>`;
  }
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
    const jurisdiction = evaluateJurisdictions({ holderCountry: family.pais, structureCountry: family.jurisdicaoEstrutura, beneficiaries: family.beneficiarios, documents: family.documents ?? [] }, state.config);
    const amounts = successionAmounts(investor?.get().positions ?? []);
    const money = (value, code) => new Intl.NumberFormat(T('pt-BR','en-US'), { style: 'currency', currency: code }).format(value);
    const elapsed = family.notifiedAt ? Math.floor((Date.now() - Date.parse(family.notifiedAt)) / 86400000) : 0;
    const remaining = Math.max(0, 30 - elapsed);
    const checklist = family.checklist ?? {};
    const approvals = family.approvals ?? [];
    const total = percent(family);
    const status = {
      draft: T("Rascunho", "Draft"),
      review: T("Aguardando revisão humana", "Awaiting human review"),
      disputed: T("Contestação · execução suspensa", "Dispute · execution paused")
      ,revoked: T('Revogado pelo titular','Revoked by holder')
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
        `<option value="${esc(item.id)}" ${item.id === state.id ? "selected" : ""}>${esc(item.titular)}</option>`).join("")}</select></div>
      <h2>${esc(family.titular)} · ${esc(family.pais)}</h2>
      <p>${T("Jurisdição da estrutura", "Structure jurisdiction")} · ${esc(family.jurisdicaoEstrutura)}</p>
      ${family.beneficiarios.map(person => `<div class="field"><label for="benef-${esc(person.id)}">${esc(person.nome)} · ${esc(person.pais)} · %
        ${person.menor ? `<span class="pill bridge-verify">${T("⚠ Menor — processo diferenciado", "⚠ Minor — separate process")}</span>` : ""}</label>
        <input id="benef-${esc(person.id)}" data-beneficiary="${esc(person.id)}" type="number" min="0" max="100" step="1" value="${esc(person.percentual)}"><button class="btn outline" data-action="succession-remove" data-id="${esc(person.id)}">${T('Remover beneficiário','Remove beneficiary')}</button></div>`).join("")}
      <div class="field"><label for="succession-new-name">${T('Novo beneficiário','New beneficiary')}</label><input id="succession-new-name" maxlength="80" placeholder="Nome fictício"><label for="succession-new-country">${T('País','Country')}</label><input id="succession-new-country" maxlength="2" placeholder="BR"><button class="btn outline" data-action="succession-add">${T('Adicionar','Add')}</button></div>
      <div class="field"><label for="succession-instructions">${T('Instruções específicas do titular','Holder instructions')}</label><textarea id="succession-instructions" maxlength="1000">${esc(family.instructions ?? '')}</textarea><button class="btn outline" data-action="succession-instructions">${T('Registrar instruções','Save instructions')}</button></div>
      <button class="btn outline" data-action="succession-revoke" ${family.status === 'revoked' ? 'disabled' : ''}>${T('Revogar plano','Revoke plan')}</button>
      <div id="succession-allocation" class="result allocation-meter ${rule.percentagesValid ? "" : "warn"}">${renderAllocation(total, rule.percentagesValid)}</div>
      <div class="button-row"><button class="btn" id="succession-review" data-action="succession-review" ${rule.percentagesValid && !rule.disputed && family.status !== "review" && family.status !== 'revoked' ? "" : "disabled"}>${T("Enviar para revisão simulada", "Send to simulated review")}</button>
      <button class="btn outline" data-action="succession-dispute">${T("Simular contestação", "Simulate dispute")}</button></div>
      </div><div class="surface"><h2>${T("Estado do caso", "Case status")}</h2><span class="pill orange">${status[family.status]}</span>
      ${rule.jurisdictionConflict ? `<p>${T("Jurisdições diferentes podem exigir processos paralelos.", "Different jurisdictions may require parallel proceedings.")}</p>` : ""}
      <h3>${T("Regras ilustrativas por jurisdição", "Illustrative jurisdiction rules")}</h3>
      <p class="eyebrow">${note()}</p>
      <ul class="line-list">${Object.entries(rules).map(([country, text]) => `<li><b>${esc(country)}</b><span>${esc(text)}</span></li>`).join("")}</ul>
      <h3>${T('Parecer multi-jurisdição','Multi-jurisdiction opinion')}</h3><p><strong>${esc(jurisdiction.status)}</strong> · ${esc(jurisdiction.countries.join(', '))}</p><ul>${jurisdiction.findings.map(item => `<li>${esc(item.country)}: ${esc(item.status)} — ${esc(item.reason)}</li>`).join('')}</ul>
      <label for="succession-document">${T('Registrar documento de cenário (PAÍS:documento)','Record scenario document (COUNTRY:document)')}</label><input id="succession-document" placeholder="BR:inventario"><button class="btn outline" data-action="succession-document-add">${T('Registrar evidência','Record evidence')}</button>
      <label for="succession-rule-json">${T('Adicionar país por JSON','Add country by JSON')}</label><textarea id="succession-rule-json" placeholder='{"code":"AR","directReceipt":true,"documents":["inventario"],"reason":"Revisão humana."}'></textarea><button class="btn outline" data-action="succession-rule-add">${T('Adicionar regra','Add rule')}</button><p role="status">${esc(state.configError)}</p>
      <div class="callout">${T("Nenhum efeito patrimonial nesta simulação", "This simulation has no financial effect")}</div>
      </div></div>
      <section class="surface" style="margin-top:18px"><h2>${T("Beneficiário desconhecia a posição", "Beneficiary was unaware of the position")}</h2>
      <button class="btn outline" data-action="succession-notify">${T("Simular: beneficiário não sabia do investimento", "Simulate: beneficiary was unaware of the investment")}</button>
      ${family.step >= 0 && rule.disputed ? `<p>${T("O caso está contestado. A simulação registra apenas a preferência do beneficiário.", "The case is disputed. The simulation records the beneficiary’s preference only.")}</p>` : ""}
      ${family.step >= 0 ? `<ol class="timeline">${steps.slice(0, family.step + 1).map(([pt, en]) => `<li>${T(pt, en)}</li>`).join("")}</ol>
      <p>${T('Prazo de contestação','Contest period')}: ${remaining} ${T('dias restantes de 30','days remaining of 30')}</p>
      ${remaining > 0 ? `<button class="btn outline" data-action="succession-advance-time">${T('Simular fim dos 30 dias','Simulate end of 30 days')}</button>` : ''}
      <fieldset><legend>${T('Checklist de habilitação','Eligibility checklist')}</legend>${[['death',T('Atestado de óbito','Death certificate')],['identity',T('Documento de identidade','Identity document')],['biometric',T('Biometria facial simulada','Simulated face biometrics')]].map(([key,label]) => `<label><input type="checkbox" data-checklist="${key}" ${checklist[key] ? 'checked' : ''}> ${label}</label>`).join('')}</fieldset>
      <p>${T('Aprovações individuais dos guardiões','Individual guardian approvals')}: ${approvals.length}/3 · ${approvals.length >= 2 ? T('quórum atingido','quorum reached') : T('quórum pendente','quorum pending')}</p><div class="button-row">${['g1','g2','g3'].map((id,i) => `<button class="btn outline" data-action="succession-approve-guardian" data-id="${id}" ${approvals.includes(id) ? 'disabled' : ''}>${T('Aprovar guardião','Approve guardian')} ${i+1}</button>`).join('')}</div>
      <p class="eyebrow">${note()}</p>
      <div class="button-row">${family.step < steps.length - 1 ? `<button class="btn" data-action="succession-next" ${family.step === 1 && (!Object.values(checklist).filter(Boolean).length || !checklist.death || !checklist.identity || !checklist.biometric || approvals.length < 2) ? 'disabled' : ''}>${T("Próxima etapa", "Next step")}</button>`
      : `<button class="btn outline" data-action="succession-port" ${remaining > 0 ? 'disabled' : ''}>${T("Portabilidade", "Portability")}</button><button class="btn outline" data-action="succession-redeem" ${remaining > 0 ? 'disabled' : ''}>${T("Resgate (com penalidade)", "Redemption (with penalty)")}</button>`}</div>` : ""}
      <div class="result"><strong>${T('Comparação financeira da posição atual','Current holding financial comparison')}</strong><p>${amounts.shares} ${T('cotas','shares')} · ${money(amounts.usd,'USD')} · ${money(amounts.brl,'BRL')}</p><p>${T('Portabilidade: penalidade 0%','Portability: 0% penalty')} · ${money(amounts.usd,'USD')} / ${money(amounts.brl,'BRL')}</p><p>${T('Resgate: penalidade 2%','Redemption: 2% penalty')} = −${money(amounts.penaltyUSD,'USD')} / −${money(amounts.penaltyBRL,'BRL')}; ${T('líquido','net')} ${money(amounts.redemptionUSD,'USD')} / ${money(amounts.redemptionBRL,'BRL')}</p><p>1 USD = 5 BRL (${T('taxa fictícia','fictional rate')})</p><a href="#market" data-page="market">${T('Encaminhar ao mercado secundário','Go to secondary market')}</a></div>
      ${family.decision ? `<div class="result" role="status"><strong>${T(...family.decision)}</strong><p>${T("Nenhum efeito patrimonial nesta simulação", "This simulation has no financial effect")}</p><p>${T("A escolha fica registrada como preferência do beneficiário.", "The choice is recorded as the beneficiary’s preference.")}</p></div>` : ""}</section>
      <section class="surface" style="margin-top:18px"><h2>${T("Guardiões", "Guardians")}</h2>
      <p><strong>${T("2 de 3 aprovações necessárias", "2 of 3 approvals required")}</strong></p>
      <ol class="guardian-grid">${names.map((name, i) => `<li><span>${name}</span><b class="pill ${i < 2 || family.replaced ? "" : "orange"}">${i < 2 || family.replaced ? T("Ativo", "Active") : T("Pendente", "Pending")}</b></li>`).join("")}</ol>
      <p>${T(...guardianGuide)}</p>
      <button class="btn outline" data-action="succession-guardians">${T("Explicar o modelo 2 de 3", "Explain the 2-of-3 model")}</button>
      <button class="btn outline" data-action="succession-replace" ${family.replaced ? "disabled" : ""}>${T("Simular substituição com aprovação dos dois guardiões ativos", "Simulate replacement with both active guardians' approval")}</button></section>
      <section class="surface" style="margin-top:18px"><h2>${T("Histórico de alterações", "Change history")}</h2>
      ${family.history.length ? `<ol class="timeline">${family.history.map(event =>
        `<li><time datetime="${esc(event.time)}">${new Date(event.time).toLocaleString(T("pt-BR", "en-US"))}</time><b>${esc(T(event.pt, event.en))}</b> · ${esc(event.actor ?? 'Titular')} · ${esc(event.rule ?? 'Plano fictício')}</li>`).join("")}</ol>`
      : `<p>${T("Nenhuma alteração registrada.", "No changes recorded.")}</p>`}</section>`;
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
      case 'succession-add': {
        if (family.status === 'revoked') return;
        const nome = $('#succession-new-name')?.value.trim().slice(0,80);
        const pais = $('#succession-new-country')?.value.trim().toUpperCase();
        if (!nome || !/^[A-Z]{2}$/.test(pais)) return;
        family.beneficiarios.push({ id: crypto.randomUUID(), nome, pais, percentual: 0, menor: false });
        family.status = 'draft'; record(family, `Beneficiário adicionado: ${nome}`, `Beneficiary added: ${nome}`, 'Titular', 'Alteração de beneficiários'); break;
      }
      case 'succession-remove': {
        if (family.status === 'revoked') return;
        const index = family.beneficiarios.findIndex(person => person.id === el.dataset.id);
        if (index < 0) return;
        const [person] = family.beneficiarios.splice(index, 1);
        family.status = 'draft'; record(family, `Beneficiário removido: ${person.nome}`, `Beneficiary removed: ${person.nome}`, 'Titular', 'Alteração de beneficiários'); break;
      }
      case 'succession-instructions':
        if (family.status === 'revoked') return;
        family.instructions = $('#succession-instructions')?.value.slice(0,1000) ?? '';
        record(family, 'Instruções específicas registradas.', 'Specific instructions saved.', 'Titular', 'Instruções do titular'); break;
      case 'succession-revoke':
        if (family.status === 'revoked') return;
        Object.assign(family, revokeSuccession(family));
        record(family, 'Plano revogado pelo titular.', 'Plan revoked by holder.', 'Titular', 'Revogação'); break;
      case 'succession-rule-add': {
        try {
          const input = JSON.parse($('#succession-rule-json')?.value ?? '');
          if (!/^[A-Z]{2}$/.test(input.code) || typeof input.directReceipt !== 'boolean' || !Array.isArray(input.documents) || !input.documents.every(value => typeof value === 'string' && value.length < 80) || typeof input.reason !== 'string' || input.reason.length > 300) throw Error('Regra inválida');
          state.config.countries[input.code] = { directReceipt: input.directReceipt, documents: input.documents, reason: input.reason };
          state.configError = `Regra ${input.code} adicionada à sessão.`;
          record(family, `Regra ${input.code} adicionada.`, `Rule ${input.code} added.`, 'Titular', 'Configuração declarativa');
        } catch { state.configError = 'JSON inválido: informe code, directReceipt, documents e reason.'; }
        break;
      }
      case 'succession-document-add': {
        const value = $('#succession-document')?.value.trim() ?? '';
        const [country, document] = value.split(':');
        if (!state.config.countries[country]?.documents?.includes(document)) return;
        family.documents ??= [];
        if (!family.documents.includes(value)) family.documents.push(value);
        record(family, `Documento ${value} registrado.`, `Document ${value} recorded.`, 'Herdeiro', 'Evidência por jurisdição'); break;
      }
      case 'succession-approve-guardian': {
        if (family.status === 'revoked' || family.step < 0) return;
        const result = approveGuardian(family.approvals, el.dataset.id);
        family.approvals = result.approvals;
        record(family, `Guardião ${el.dataset.id} aprovou individualmente.`, `Guardian ${el.dataset.id} approved individually.`, el.dataset.id, 'Quórum 2 de 3'); break;
      }
      case 'succession-advance-time':
        if (!family.notifiedAt || family.status === 'revoked') return;
        family.notifiedAt = new Date(Date.now() - 30 * 86400000).toISOString();
        record(family, 'Prazo de 30 dias encerrado na simulação.', 'The 30-day period ended in the simulation.', 'Sistema', 'Prazo de contestação'); break;
      case "succession-review":
        if (!check(family).percentagesValid || ['disputed','revoked'].includes(family.status)) return;
        family.status = "review";
        record(family, "Plano enviado para revisão fictícia.", "Plan sent for fictional review.");
        break;
      case "succession-dispute":
        family.status = "disputed";
        record(family, "Contestação simulada. Execução suspensa.", "Simulated dispute. Execution paused.");
        break;
      case "succession-notify":
        if (family.status === 'revoked') return;
        family.step = 0;
        family.notifiedAt = new Date().toISOString();
        family.checklist = {}; family.approvals = [];
        family.decision = null;
        family.guide = "flow";
        record(family, 'Óbito notificado; habilitação iniciada.', 'Death notified; eligibility started.', 'Sistema', 'Prazo de 30 dias');
        break;
      case "succession-next":
        if (family.step < 0 || family.step >= steps.length - 1) return;
        if (family.step === 1 && (!(family.checklist?.death && family.checklist?.identity && family.checklist?.biometric) || (family.approvals?.length ?? 0) < 2)) return;
        family.step++;
        family.guide = "flow";
        break;
      case "succession-port":
      case "succession-redeem":
        if (family.step !== steps.length - 1 || family.status === 'revoked' || family.status === 'disputed' || !family.notifiedAt || Date.now() - Date.parse(family.notifiedAt) < 30 * 86400000 || evaluateJurisdictions({ holderCountry: family.pais, structureCountry: family.jurisdicaoEstrutura, beneficiaries: family.beneficiarios }, state.config).status === 'Negado') return;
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
    if (el.dataset.action !== "succession-guardians") persist();
    shell();
  }

  function onInput({ target }) {
    if (!target.dataset.beneficiary) return;
    const family = current();
    const value = Number.isFinite(target.valueAsNumber) ? target.valueAsNumber : null;
    const beneficiaries = family.beneficiarios.map(person => person.id === target.dataset.beneficiary
      ? { ...person, percentual: value } : person);
    const total = percent({ beneficiarios: beneficiaries });
    const { percentagesValid } = validateSuccession({ beneficiaries });
    const output = $("#succession-allocation");
    if (output) {
      output.classList.toggle("warn", !percentagesValid);
      output.innerHTML = renderAllocation(total, percentagesValid);
    }
    const review = $("#succession-review");
    if (review) review.disabled = !percentagesValid || family.status !== "draft";
  }

  function onChange({ target }) {
    if (target.id === "succession-family") {
      state.id = target.value;
      persist();
      shell();
      return;
    }
    const family = current();
    if (target.dataset.checklist && family && family.status !== 'revoked') {
      family.checklist ??= {};
      family.checklist[target.dataset.checklist] = target.checked;
      record(family, `Checklist ${target.dataset.checklist}: ${target.checked ? 'confirmado' : 'removido'}.`, `Checklist ${target.dataset.checklist}: ${target.checked ? 'confirmed' : 'removed'}.`, 'Herdeiro', 'Habilitação');
      persist(); shell(); return;
    }
    const person = family?.beneficiarios.find(item => item.id === target.dataset.beneficiary);
    if (!person || family.status === 'revoked') return;
    const old = person.percentual;
    const value = Number.isFinite(target.valueAsNumber) ? target.valueAsNumber : null;
    if (old === value) return;
    person.percentual = value;
    if (family.status === "review") family.status = "draft";
    family.guide = "";
    record(family, person.nome + " · " + (old ?? "—") + "% → " + (value ?? "—") + "%",
      person.nome + " · " + (old ?? "—") + "% → " + (value ?? "—") + "%");
    persist();
    shell();
  }

  async function init() {
    try {
      const [response, rulesResponse] = await Promise.all([fetch("./fixtures/familias-ficticicias.json"), fetch("./fixtures/regras-jurisdicoes.json")]);
      if (!response.ok) throw new Error("Fixture unavailable");
      if (rulesResponse.ok) state.config = await rulesResponse.json();
      const { familias } = await response.json();
      const saved = investor?.get().succession ?? {};
      if (saved.rules?.countries && typeof saved.rules.countries === 'object') state.config = saved.rules;
      state.families = familias.map(family => {
        const draft = saved.cases?.[family.id];
        if (!draft) return { ...family, history: [], status: "draft", step: -1, approvals: [], checklist: {} };
        return { ...family, status: ["draft", "review", "disputed", "revoked"].includes(draft.status) ? draft.status : "draft",
          history: draft.history ?? [], step: draft.step ?? -1, replaced: draft.replaced === true, decision: draft.decision,
          instructions: draft.instructions ?? '', approvals: draft.approvals ?? [], checklist: draft.checklist ?? {}, notifiedAt: draft.notifiedAt, documents: draft.documents ?? [],
          beneficiarios: (draft.beneficiaries ?? family.beneficiarios).map(person => ({ ...person,
            percentual: Object.hasOwn(draft.percentages ?? {}, person.id) ? draft.percentages[person.id] : person.percentual }))
        };
      });
      state.id = state.families.some(family => family.id === saved.family) ? saved.family : state.families[0]?.id;
    } catch {
      state.loadError = true;
    }
    if (app.page === "succession") shell();
  }

  return { render, onClick, onInput, onChange, afterRender, init };
}
