import { validateOnboarding } from "../prototype.js";
import { classifyDocument, simulatedOcr, searchVault, analystOpinion, createSelectiveCredential, verifySelectiveCredential } from "./onboarding-demo.js";

const example = { name: "Pessoa Exemplo", cpf: "529.982.247-25", dob: "01/01/1990", cep: "01001-000" };
const initial = () => ({ name: "", goal: "learn", cpf: "", dob: "", cep: "", country: "Brasil", address: false, source: "salary", terms: false });
const optionsOnly = (value, options, fallback) => options.includes(value) ? value : fallback;

export function maskKycValue(key, value) {
  if (key === "dob" && /^\d{4}-\d{2}-\d{2}$/.test(String(value))) value = `${value.slice(8, 10)}${value.slice(5, 7)}${value.slice(0, 4)}`;
  const digits = String(value).replace(/\D/g, "");
  if (key === "cpf") return digits.slice(0, 11).replace(/^(\d{3})(\d)/, "$1.$2").replace(/^(\d{3}\.\d{3})(\d)/, "$1.$2").replace(/(\.\d{3})(\d{1,2})$/, "$1-$2");
  if (key === "cep") return digits.slice(0, 8).replace(/^(\d{5})(\d)/, "$1-$2");
  if (key === "dob") return digits.slice(0, 8).replace(/^(\d{2})(\d)/, "$1/$2").replace(/^(\d{2}\/\d{2})(\d)/, "$1/$2");
  return value;
}

export function validCpf(value) {
  const digits = String(value).replace(/\D/g, "");
  if (!/^\d{11}$/.test(digits) || /^(\d)\1{10}$/.test(digits)) return false;
  return [9, 10].every(index => {
    const remainder = Array.from(digits.slice(0, index)).reduce((sum, digit, i) => sum + Number(digit) * (index + 1 - i), 0) % 11;
    return Number(digits[index]) === (remainder < 2 ? 0 : 11 - remainder);
  });
}

export function adultDate(value, now = new Date()) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(value))) value = maskKycValue('dob', value);
  if (!/^\d{2}\/\d{2}\/\d{4}$/.test(value)) return false;
  const [day, month, year] = value.split("/").map(Number);
  if (year < 1900) return false;
  const birth = new Date(year, month - 1, day);
  if (birth.getFullYear() !== year || birth.getMonth() !== month - 1 || birth.getDate() !== day) return false;
  const anniversary = new Date(year + 18, month - 1, day);
  return anniversary <= now;
}

export function createOnboardingPage({ app, $, T, heading, esc, shell, investor, linaFeedback }) {
  let data, step, status, reason, feedback;
  const attempted = new Set();
  let reviewReason = '';
  let view = 'client', vault = [], vaultAnswer = '', credential = null, verification = null, audit = [], sources = [];
  fetch('./fixtures/fontes-publicas-ficticias.json').then(response => response.json()).then(value => { sources = value; }).catch(() => {});
  const identityFields = Object.keys(example);
  function draftKey() {
    const profile = investor?.get().profile;
    return profile?.walletId ? "damlu-kyc-session:" + encodeURIComponent(profile.walletId) : null;
  }
  function restoreIdentity() {
    try {
      const key = draftKey();
      if (!key || typeof sessionStorage === "undefined") return {};
      const stored = JSON.parse(sessionStorage.getItem(key) ?? "{}");
      return Object.fromEntries(identityFields.filter(field => typeof stored?.[field] === "string")
        .map(field => [field, stored[field].slice(0,100)]));
    } catch { return {}; }
  }
  function saveIdentity(clear = false) {
    try {
      const key = draftKey();
      if (!key || typeof sessionStorage === "undefined") return;
      if (clear) sessionStorage.removeItem(key);
      else sessionStorage.setItem(key, JSON.stringify(Object.fromEntries(identityFields.map(field => [field, data[field]]))));
    } catch {}
  }
  function resetSession() {
    const saved = investor?.get().kyc ?? {};
    const draft = saved.draft ?? {};
    data = { ...initial(), ...(draft.example === true ? example : restoreIdentity()),
      goal: optionsOnly(draft.goal, ["learn", "diversify"], "learn"),
      country: optionsOnly(draft.country, ["Brasil", "other"], "Brasil"),
      source: optionsOnly(draft.source, ["salary", "savings", "other"], "salary"),
      address: draft.address === true, terms: draft.terms === true };
    step = Number.isInteger(draft.step) && draft.step >= 0 && draft.step <= 3 ? draft.step : 0;
    status = saved.status ?? "pending";
    reason = saved.reason ?? "";
    reviewReason = "";
    feedback = "";
    attempted.clear();
    vault = saved.vault ?? [];
    audit = saved.audit ?? [];
  }
  resetSession();

  const steps = () => T(["Dados básicos", "Residência", "Origem dos recursos", "Revisão"], ["Basics", "Residence", "Source of funds", "Review"]);
  const issues = ["name", "cpf", "dob", "cep", "address", "terms"];
  const fieldSteps = { name: 0, cpf: 0, dob: 0, cep: 1, address: 1, terms: 2 };
  const ready = () => validateOnboarding(data).readyForHumanReview && !issues.some(error);
  const rejected = () => status === "rejected";
  const rejectionReasons = () => ({
    unreadable: T("Documento com reflexo. Reenvie uma cópia legível, sem reflexo.", "The document has glare. Resubmit a clear copy without glare."),
    expired: T("Comprovante vencido. Reenvie uma cópia atualizada.", "The proof has expired. Resubmit a current copy.")
  });

  function rejectDocument(key) {
    reason = key;
    data.address = false;
    step = fieldSteps.address;
    persist("rejected");
  }

  function persist(update = status) {
    status = update;
    saveIdentity();
    const isExample = Object.entries(example).every(([key, value]) => data[key] === value);
    const { goal, country, source, address, terms } = data;
    investor?.setKyc({ status, reason, ...(vault.length || investor?.get().kyc?.vault ? { vault } : {}),
      ...(audit.length || investor?.get().kyc?.audit ? { audit } : {}),
      draft: { step, example: isExample, goal, country, source, address, terms } });
    feedback = investor?.get().storageFailed
      ? T("O dispositivo não salvou o rascunho. O progresso permanece nesta sessão.", "This device could not save the draft. Your progress stays in this session.")
      : T("Rascunho salvo neste dispositivo. Digitação livre permanece nesta sessão.", "Draft saved on this device. Free-form input stays in this session.");
    const output = $("#kyc-feedback");
    if (output) output.textContent = feedback;
  }

  function error(key) {
    switch (key) {
      case "name": return data.name.trim() ? "" : T("Informe um nome inventado.", "Enter an invented name.");
      case "cpf": return validCpf(data.cpf) ? "" : T("CPF inválido. Confira os 11 dígitos ou use o exemplo.", "Invalid CPF. Check all 11 digits or use the sample.");
      case "dob": return adultDate(data.dob) ? "" : T("Informe uma data válida no formato DD/MM/AAAA, de uma pessoa fictícia com 18 anos ou mais.", "Enter a valid date in DD/MM/YYYY format for an invented person aged 18 or older.");
      case "cep": return !data.cep ? T("Informe o CEP para continuar.", "Enter the postal code to continue.") : /^\d{5}-\d{3}$/.test(data.cep) ? "" : T("CEP inválido. Use 8 dígitos.", "Invalid postal code. Use 8 digits.");
      case "address": return data.address ? "" : T("Adicione o comprovante de exemplo.", "Add the sample proof.");
      case "terms": return data.terms ? "" : T("Confira e marque os termos para enviar.", "Review and check the terms before submitting.");
      default: return "";
    }
  }

  function field(key, label, why, attrs = "") {
    return `<div class="field"><label for="kyc-${key}">${label}</label><input id="kyc-${key}" data-kyc="${key}" value="${esc(data[key])}" aria-describedby="why-${key} err-${key}" ${attempted.has(key) && error(key) ? 'aria-invalid="true"' : ""} ${attrs}>
    <small id="why-${key}">${why}</small><small class="kyc-field-error" id="err-${key}" role="status">${attempted.has(key) ? error(key) : ""}</small></div>`;
  }

  function select(key, label, options, why) {
    return `<div class="field"><label for="kyc-${key}">${label}</label><select id="kyc-${key}" data-kyc="${key}" aria-describedby="why-${key}">${options.map(([value, name]) => `<option value="${value}" ${String(data[key]) === value ? "selected" : ""}>${name}</option>`).join("")}</select><small id="why-${key}">${why}</small></div>`;
  }

  function fields() {
    if (step === 0) return `<p><button class="btn outline" data-action="kyc-example">${T("Preencher com exemplo fictício", "Fill with fictional sample")}</button></p>` +
      field("name", T("Nome fictício", "Fictional name"), T("Identifica a pessoa no cadastro de exemplo.", "Identifies the person in the sample application."), 'maxlength="100" autocomplete="off"') +
      field("cpf", T("CPF fictício", "Fictional CPF"), T("Demonstra como conferimos os dígitos do cadastro.", "Shows how we check registration digits."), 'inputmode="numeric" maxlength="14" autocomplete="off" placeholder="000.000.000-00"') +
      field("dob", T("Nascimento fictício", "Fictional birth date"), T("Confirma a maioridade no cenário.", "Checks the minimum age in the scenario."), `inputmode="numeric" maxlength="10" autocomplete="off" placeholder="${T("DD/MM/AAAA", "DD/MM/YYYY")}"`) +
      select("goal", T("Objetivo", "Goal"), [["learn", T("Entender antes de decidir", "Understand before deciding")], ["diversify", T("Diversificação", "Diversification")]], T("Contextualiza as explicações da Lina.", "Helps Lina tailor explanations."));
    const proofAction = rejected() && reason === "expired" ? T("Reenviar exemplo atualizado", "Resubmit current sample") :
      rejected() ? T("Reenviar exemplo legível", "Resubmit readable sample") : T("Adicionar comprovante de exemplo", "Add sample proof");
    if (step === 1) return select("country", T("País de residência fiscal", "Tax residence"), [["Brasil", "Brasil"], ["other", T("Outro (simulado)", "Other (simulated)")]], T("Determina as regras aplicáveis ao cenário.", "Determines which rules apply in the scenario.")) +
      field("cep", T("CEP fictício", "Fictional postal code"), T("Confere o formato do endereço de exemplo.", "Checks the sample address format."), 'inputmode="numeric" autocomplete="off" maxlength="9" placeholder="00000-000"') +
      `<div class="result"><strong>${T("Comprovante de endereço", "Proof of address")}</strong>
      <p>${data.address ? T("Comprovante fictício adicionado.", "Fictional proof added.") : T("Use um comprovante de exemplo para simular a conferência de endereço.", "Use a sample proof to simulate address verification.")}</p>
      ${data.address ? "" : `<button class="btn outline" id="kyc-address" aria-describedby="err-address" data-action="kyc-document">${proofAction}</button>`}
      <small class="kyc-field-error" id="err-address" role="status">${rejected() ? rejectionReasons()[reason] ?? "" : attempted.has("address") ? error("address") : ""}</small></div>`;
    if (step === 2) return select("source", T("Origem fictícia dos recursos", "Fictional source of funds"), [["salary", T("Salário", "Salary")], ["savings", T("Poupança", "Savings")], ["other", T("Outro", "Other")]], T("Simula a declaração usada na verificação cadastral.", "Simulates the declaration used during verification.")) +
      `<label><input type="checkbox" id="kyc-terms" data-kyc="terms" aria-describedby="err-terms" ${data.terms ? "checked" : ""}> ${T("Conferi os termos de investimento fictícios", "I reviewed the fictional investment terms")}</label> <a href="#compliance" data-page="compliance">${T("Ler documentos", "Read documents")}</a><small class="kyc-field-error" id="err-terms" role="status">${attempted.has("terms") ? error("terms") : ""}</small>`;
    const summary = [
      [T("Nome fictício", "Fictional name"), data.name],
      [T("País de residência", "Country of residence"), data.country === "Brasil" ? T("Brasil", "Brazil") : T("Outro", "Other")],
      [T("CEP", "Postal code"), data.cep],
      [T("Origem dos recursos", "Source of funds"), sourceLabel()]
    ];
    return `<dl class="invest-facts">${summary.map(([label, value]) => `<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl>
      <div class="button-row">${steps().slice(0, 3).map((label, index) => `<button class="btn outline" data-action="kyc-edit" data-step="${index}">${T("Editar", "Edit")} ${label}</button>`).join("")}</div>`;
  }

  const sourceLabel = () => ({ salary: T("Salário", "Salary"), savings: T("Poupança", "Savings"), other: T("Outro", "Other") })[data.source];
  const statusLabel = () => ({
    pending: T("Ainda não enviado", "Not submitted"), draft: T("Rascunho", "Draft"),
    review: T("Em análise", "Under review"), rejected: T("Ajuste solicitado", "Changes requested"),
    approved: T("Cadastro aprovado", "Application approved"), verified: T("Cadastro aprovado", "Application approved")
  })[status];


  function renderSandbox() {
    return `<details class="surface protection-section" ${rejected() ? "open" : ""}><summary>${T("Simular rejeição de cadastro", "Simulate registration rejection")}</summary>
      <div class="button-row"><button class="btn outline" data-action="kyc-reject" data-reason="unreadable">${T("Documento com reflexo", "Document with glare")}</button><button class="btn outline" data-action="kyc-reject" data-reason="expired">${T("Comprovante vencido", "Expired proof")}</button></div>
      ${rejected() ? `<p role="status">${T("Pendência registrada no cadastro simulado.", "Issue recorded in the simulated application.")} <a href="#onboarding" data-page="onboarding">${T("Abrir cadastro", "Open onboarding")}</a></p>` : ""}</details>`;
  }

  function render() {
    return `${heading(T("PLANEJAR E PROTEGER", "PLAN AND PROTECT"), T("Cadastro e verificação", "Registration and verification"), T("Use dados inventados ou o exemplo pronto. A conferência é simulada e fica no dispositivo.", "Use invented details or the ready-made sample. Verification is simulated and stays on this device."), "prancheta")}
      <div class="button-row kyc-views" role="group" aria-label="${T("Visões da verificação", "Verification views")}"><button class="btn outline" data-action="kyc-client" aria-pressed="${view === 'client'}">${T('Visão do Cliente','Client view')}</button><button class="btn outline" data-action="kyc-analyst" aria-pressed="${view === 'analyst'}">${T('Painel do Analista','Analyst panel')}</button></div>
      ${view === 'analyst' ? renderAnalyst() : renderClient()}`;
  }

  function renderClient() {
    return `<section class="surface kyc-wizard" aria-label="${T("Etapas do cadastro", "Application steps")}">
      <div class="kyc-step-heading"><strong>${T(`Etapa ${step + 1} de 4`, `Step ${step + 1} of 4`)}</strong><span class="pill">${statusLabel()}</span></div>
      <ol class="flow-steps kyc-steps">${steps().map((label, i) => `<li class="flow-step" ${i === step ? 'aria-current="step"' : ""}>${i + 1} · ${label}</li>`).join("")}</ol>
      <p id="kyc-feedback" role="status">${esc(feedback)}</p>
      ${["review", "approved", "verified"].includes(status) ? `<div class="result"><strong>${status === "review" ? T("Enviado para revisão simulada", "Submitted for simulated review") : statusLabel()}</strong><p>${T("O status fica registrado nesta conta. Você pode voltar ao cadastro para corrigir os dados fictícios.", "The status is saved in this account. You can return to edit the fictional details.")}</p></div><button class="btn outline" data-action="kyc-edit" data-step="0">${T("Editar cadastro", "Edit application")}</button>` :
        `
        <h2 id="kyc-current-step" tabindex="-1">${steps()[step]}</h2>${fields()}<div class="button-row">
        ${step > 0 ? `<button class="btn outline" data-action="kyc-back">${T("Voltar", "Back")}</button>` : ""}
        <button class="btn" data-action="${step === 3 ? "kyc-submit" : "kyc-next"}">${step === 3 ? T("Enviar para revisão simulada", "Submit for simulated review") : T("Continuar", "Continue")}</button></div>
        `}
      <details class="protection-section"><summary>${T("Limpar rascunho", "Clear draft")}</summary><p>${T("Apaga os dados e o status do cadastro fictício desta conta.", "Deletes this account’s fictional application and status.")}</p>
      <button class="btn outline" data-action="kyc-clear">${T("Confirmar limpeza", "Confirm clearing")}</button></details>
      </section><details class="surface kyc-tools"><summary>${T("Ferramentas de verificação", "Verification tools")}</summary>${renderVault()}<section class="surface"><h2>${T('Prova seletiva de atributos','Selective attribute proof')}</h2><p>${T('Demonstração SD-JWT com SHA-256: revela apenas maioridade e residência. Emissor fictício sem assinatura confiável.','SD-JWT SHA-256 demo: reveals age threshold and residence only. Fictional issuer without a trusted signature.')}</p><button class="btn outline" data-action="kyc-credential">${T('Gerar e verificar prova','Create and verify proof')}</button>${verification ? `<p role="status">${verification.valid ? T('Atributos confirmados','Attributes confirmed') : T('Atributos não confirmados','Attributes not confirmed')} · ${T('Emissor não confiável para uso real','Issuer not trusted for real use')}</p><code>${esc(JSON.stringify(verification.values))}</code>` : ''}</section></details>`;
  }

  function renderVaultDocument(doc, index) {
    const fields = Object.entries(doc.fields);
    const labels = { nome: T("Nome", "Name"), endereco: T("Endereço", "Address"), renda: T("Renda", "Income") };
    const review = doc.confirmed ? T("Campos confirmados", "Fields confirmed")
      : fields.length ? T("Aguardando revisão", "Awaiting review") : T("Sem campos simulados", "No simulated fields");
    return `<li class="review-card invest-stack" data-key="vault-document-${index}">
      <div class="vault-document-head"><div><h3>${esc(doc.kind)}</h3><p class="muted">${esc(doc.name)}</p></div>
        <span class="pill ${doc.confirmed ? "" : "orange"}" role="status">${review}</span></div>
      ${fields.length ? `<div class="grid two">${fields.map(([key, value]) => `<label class="field"><span>${esc(labels[key] ?? key)}</span>
        <input data-vault-field="${index}:${esc(key)}" value="${esc(value)}" maxlength="200"></label>`).join("")}</div>` : ""}
      <button type="button" class="btn outline" data-action="kyc-vault-confirm" data-index="${index}" aria-label="${esc(T("Confirmar campos de", "Confirm fields for") + " " + doc.name)}">${T("Confirmar campos", "Confirm fields")}</button>
    </li>`;
  }

  function renderVault() {
    return `<section class="surface invest-stack protection-section" aria-labelledby="kyc-vault-title">
      <header><h2 id="kyc-vault-title">${T("Cofre de documentos fictícios", "Fictional document vault")}</h2>
        <p>${T("Revise os campos preenchidos pela simulação. Use apenas arquivos fictícios.", "Review the fields filled in by the simulation. Use only fictional files.")}</p></header>
      <div class="vault-add">
        <label class="field"><span>${T("Selecionar arquivo fictício", "Select fictional file")}</span>
          <input id="kyc-file" type="file" accept="image/*,.pdf" aria-describedby="kyc-file-hint"></label>
        <button type="button" class="btn outline" data-action="kyc-vault-sample">${T("Adicionar comprovante fictício", "Add fictional proof")}</button>
      </div>
      <small class="muted" id="kyc-file-hint">${T("PDF ou imagem. O dispositivo guarda apenas o nome e os campos. A simulação não lê nem envia o conteúdo do arquivo.", "PDF or image. The device keeps only the file name and fields. The simulation does not read or upload the file contents.")}</small>
      ${vault.length ? `<ul class="vault-documents invest-stack">${vault.map(renderVaultDocument).join("")}</ul>`
        : `<p class="muted">${T("Nenhum documento adicionado.", "No documents added.")}</p>`}
      <div class="invest-stack vault-search">
        <label class="field"><span>${T("Consultar campos confirmados", "Look up confirmed fields")}</span>
          <input id="kyc-vault-question" name="question" type="search" placeholder="${T("Ex.: qual é o endereço?", "E.g. What is the address?")}"></label>
        <button type="button" class="btn outline" data-action="kyc-vault-search">${T("Consultar documentos", "Look up documents")}</button>
        <p id="kyc-vault-answer" role="status">${esc(vaultAnswer)}</p>
      </div>
    </section>`;
  }

  function renderAnalyst() {
    const opinion = analystOpinion(data, sources);
    const checks = [
      ["CPF", validCpf(data.cpf)], [T("Maioridade", "Adult age"), adultDate(data.dob)], ["CEP", !error("cep")],
      [T("Comprovante de endereço", "Proof of address"), data.address], [T("Termos conferidos", "Terms reviewed"), data.terms]
    ];
    return `<section class="surface kyc-review" aria-labelledby="kyc-analyst-title">
      <header class="kyc-step-heading"><div><h2 id="kyc-analyst-title" tabindex="-1">${T("Conferir cadastro", "Review application")}</h2>
      <p>${esc(data.name || T("Cadastro fictício", "Fictional application"))}</p></div><span class="pill">${statusLabel()}</span></header>
      ${status === "pending" || status === "draft" ? `<p class="callout">${T("Envie o cadastro pela Visão do Cliente para liberar as decisões do analista.", "Submit the application from Client view to unlock analyst decisions.")}</p>` : ""}
      <div class="kyc-review-columns"><section><h3>${T("Conferências do cadastro", "Application checks")}</h3>
        <ul class="line-list">${checks.map(([label, valid]) => `<li><span>${label}</span><strong>${valid ? T("Conferido", "Checked") : T("A conferir", "Needs review")}</strong></li>`).join("")}
        <li><span>${T("Origem declarada", "Declared source")}</span><strong>${sourceLabel()}</strong></li></ul>
        <details><summary>${T("Consultar parecer e fontes simuladas", "View opinion and simulated sources")}</summary>
        <p>${esc(T(opinion.reason, "Consult the fictional sources and review identity, residence and source of funds."))}</p>
        <p>${T("A decisão é registrada pelo analista.", "The analyst records the decision.")}</p></details></section>
      ${renderAnalystDecision()}</div>
      <details><summary>${T("Histórico de revisão", "Review history")}</summary>${audit.length ? `<ol class="timeline">${audit.map(item => `<li><time datetime="${esc(item.at)}">${esc(new Date(item.at).toLocaleString(T("pt-BR", "en-US")))}</time> · ${esc(item.actor)} · ${esc(item.action)}</li>`).join("")}</ol>` : `<p>${T("Nenhuma decisão registrada.", "No decisions recorded.")}</p>`}</details>
    </section>`;
  }

  function renderAnalystDecision() {
    return `<section class="kyc-decision"><h3>${T("Registrar decisão", "Record a decision")}</h3>
      ${status === "review" ? `<button class="btn" data-action="kyc-approve">${T("Aprovar caso", "Approve case")}</button>
        <details class="kyc-rejection"><summary>${T("Solicitar novo comprovante", "Request new proof")}</summary>
        <label class="field" for="kyc-rejection-reason">${T("Motivo da recusa do comprovante", "Reason for rejecting proof of address")}
          <select id="kyc-rejection-reason"><option value="">${T("Selecione o motivo", "Select a reason")}</option>${Object.entries({ unreadable: T("Documento com reflexo", "Document with glare"), expired: T("Comprovante vencido", "Expired proof") }).map(([key, label]) =>
            `<option value="${key}" ${key === reviewReason ? "selected" : ""}>${label}</option>`).join("")}</select>
        </label><button class="btn outline" data-action="kyc-human-reject" ${reviewReason ? "" : "disabled"}>${T("Rejeitar caso", "Reject case")}</button></details>`
      : `<p>${rejected() ? rejectionReasons()[reason] ?? statusLabel() : statusLabel()}</p>`}</section>`;
  }

  function showError(key) {
    const message = error(key);
    const output = $("#err-" + key);
    if (output) output.textContent = message;
    $("#kyc-" + key)?.setAttribute("aria-invalid", String(Boolean(message)));
    return message;
  }

  function onInput({ target }) {
    if (target.id === "kyc-rejection-reason") {
      reviewReason = target.value;
      shell();
      return;
    }
    if (target.dataset.vaultField) {
      const [index, key] = target.dataset.vaultField.split(':');
      if (vault[Number(index)]?.fields && Object.hasOwn(vault[Number(index)].fields, key)) { vault[Number(index)].fields[key] = target.value.slice(0, 200); vault[Number(index)].confirmed = false; persist(); }
      return;
    }
    if (target.id === 'kyc-file' && target.files?.[0]) {
      const name = target.files[0].name.slice(0, 100), kind = classifyDocument(name);
      vault.push({ name, kind, fields: simulatedOcr(kind, data), confirmed: false }); persist(); shell(); return;
    }
    const key = target.dataset.kyc;
    if (!key) return;
    if (["cpf", "cep", "dob"].includes(key)) {
      const digitsBeforeCaret = target.value.slice(0, target.selectionStart).replace(/\D/g, "").length;
      const formatted = maskKycValue(key, target.value);
      if (formatted !== target.value) {
        target.value = formatted;
        let caret = 0;
        let seen = 0;
        while (caret < formatted.length && seen < digitsBeforeCaret) {
          if (/\d/.test(formatted[caret])) seen++;
          caret++;
        }
        target.setSelectionRange(caret, caret);
      }
    }
    const value = key === "terms" ? target.checked : target.value;
    if (data[key] === value) return;
    data[key] = value;
    if (attempted.has(key)) showError(key);
    persist(rejected() ? status : "draft");
  }

  function onClick(el) {
    let focus = "#kyc-current-step";
    switch (el.dataset.action) {
      case 'kyc-client': view = 'client';
        if (rejected()) focus = '#kyc-address';
        break;
      case 'kyc-analyst': view = 'analyst'; focus = '#kyc-analyst-title'; break;
      case 'kyc-vault-sample': vault.push({ name: 'comprovante-residencia-demo.pdf', kind: 'Comprovante de Residência', fields: simulatedOcr('Comprovante de Residência', data), confirmed: false }); persist(); break;
      case 'kyc-vault-confirm': {
        const doc = vault[Number(el.dataset.index)]; if (!doc) return;
        doc.confirmed = true;
        if (doc.kind === 'Comprovante de Residência') {
          data.address = true;
          if (rejected() && Object.hasOwn(rejectionReasons(), reason)) {
            reason = "";
            status = "draft";
          }
        }
        audit.unshift({ at: new Date().toISOString(), actor: 'Cliente', action: `OCR confirmado: ${doc.kind}` }); persist(); break;
      }
      case 'kyc-vault-search': vaultAnswer = searchVault($('#kyc-vault-question')?.value, vault); break;
      case 'kyc-credential':
        createSelectiveCredential({ adult: adultDate(data.dob), residentBR: data.country === 'Brasil' }).then(async value => { credential = value; verification = await verifySelectiveCredential(value); shell(); }); return;
      case 'kyc-approve': case 'kyc-human-reject':
        if (status !== 'review') return;
        if (el.dataset.action === 'kyc-human-reject') {
          if (!Object.hasOwn(rejectionReasons(), reviewReason)) return;
          audit.unshift({ at: new Date().toISOString(), actor: 'Analista (simulado)', action: `Comprovante recusado: ${reviewReason}` });
          rejectDocument(reviewReason);
        } else {
          audit.unshift({ at: new Date().toISOString(), actor: 'Analista (simulado)', action: 'Aprovado' });
          persist("approved");
        }
        reviewReason = "";
        if (status === 'approved') linaFeedback?.("success", "Cadastro aprovado no cenário simulado.", "Application approved in the simulated scenario.");
        else linaFeedback?.("error", "Vamos conferir o que ficou pendente no cadastro simulado.", "Let's review the outstanding items in the simulated application.");
        break;
      case "kyc-example": Object.assign(data, example); persist(rejected() ? status : "draft"); break;
      case "kyc-document":
        data.address = true;
        reason = "";
        persist("draft");
        break;
      case "kyc-edit": step = Number(el.dataset.step); persist(rejected() ? status : "draft"); break;
      case "kyc-back": step = Math.max(step - 1, 0); persist(); break;
      case "kyc-next": {
        const invalid = issues.find(key => fieldSteps[key] === step && error(key));
        if (invalid) {
          attempted.add(invalid);
          showError(invalid);
          $("#kyc-" + invalid)?.focus();
          return;
        }
        step = Math.min(step + 1, 3);
        persist();
        break;
      }
      case "kyc-submit": {
        if (!ready()) {
          const invalid = issues.find(error);
          step = fieldSteps[invalid] ?? 0;
          persist();
          if (invalid) { attempted.add(invalid); focus = "#kyc-" + invalid; }
        } else {
          audit.unshift({ at: new Date().toISOString(), actor: 'Cliente', action: 'Enviado à revisão humana' });
          persist("review");
          feedback = T("Cadastro enviado para conferência simulada.", "Application sent for simulated verification.");
          linaFeedback?.("success", feedback);
        }
        break;
      }
      case "kyc-clear":
        saveIdentity(true);
        investor?.setKyc({ status: "pending", draft: null, reason: "", ...(investor?.get().kyc?.vault ? { vault: [] } : {}), ...(investor?.get().kyc?.audit ? { audit: [] } : {}) });
        data = initial(); step = 0; status = "pending"; reason = ""; reviewReason = "";
        vault = []; audit = []; verification = null; attempted.clear();
        feedback = T("Rascunho e status apagados.", "Draft and status cleared.");
        break;
      case "kyc-reject":
        if (app?.page !== "sandbox" && !investor?.get().prefs.sandbox) return;
        rejectDocument(el.dataset.reason === "expired" ? "expired" : "unreadable");
        linaFeedback?.("error", "Vamos conferir o comprovante que ficou pendente e testar o reenvio.",
          "Let's check the proof of address that needs attention and try resubmitting it.");
        break;
      default: return;
    }
    shell();
    $(focus)?.focus();
  }

  function onChange(event) {
    onInput(event);
    if (event.target.dataset.kyc) shell();
  }

  return { render, renderSandbox, onClick, onInput, onChange, resetSession };
}
