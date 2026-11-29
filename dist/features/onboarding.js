import { validateOnboarding } from "../prototype.js";

const initial = () => ({ name: "", goal: "learn", cpf: "", dob: "", cep: "", country: "Brasil", address: true, source: "salary", terms: false });
const demoDate = "2026-11-29";

export function createOnboardingPage({ $, T, heading, esc, shell }) {
  let data = initial(), step = 0, rejected = false;
  const steps = () => T(["Dados básicos", "Residência", "Origem de recursos", "Conferência"], ["Basics", "Residence", "Source of funds", "Review"]);
  const ready = () => validateOnboarding(data).readyForHumanReview && data.terms;
  function guide() {
    const hints = [
      ["ola", "Olá! Vou te guiar neste cadastro. Use dados inventados nesta demonstração.", "Hi! I’ll guide you through registration. Use invented details in this demo."],
      ["explicando", "O país de residência fiscal determina quais regras se aplicam ao seu investimento.", "Tax residence determines which rules apply to your investment."],
      ["alerta", "A declaração de origem é exigida por regras anti-lavagem. É uma proteção para você e para a estrutura.", "The source declaration is part of anti-money-laundering checks. It protects you and the structure."],
      ready() ? ["comemorando", "Conferi os itens. Seu cadastro fictício está pronto para revisão humana.", "I checked the items. Your fictional application is ready for human review."] :
        ["pensando", "Encontrei itens pendentes. Confira os círculos e volte para completar a simulação.", "I found pending items. Check the circles and go back to complete the simulation."]
    ];
    window.__lina.say(...hints[step]);
  }

  function error(key) {
    switch (key) {
      case "name": return data.name.trim() ? "" : T("Informe um nome inventado.", "Enter an invented name.");
      case "cpf": return /^\d{11}$/.test(data.cpf) && !/^(\d)\1{10}$/.test(data.cpf) ? "" : T("CPF inválido (formato)", "Invalid CPF format");
      case "dob": {
        const cutoff = String(Number(demoDate.slice(0, 4)) - 18) + demoDate.slice(4);
        return data.dob && data.dob <= cutoff ? "" : T("Use uma data fictícia de alguém com 18 anos ou mais.", "Use an invented date for someone aged 18 or older.");
      }
      case "cep": return /^\d{5}-\d{3}$/.test(data.cep) ? "" : T("CEP inválido. Use 8 dígitos.", "Invalid postal code. Use 8 digits.");
      default: return "";
    }
  }
  function field(key, label, attrs = "") {
    return `<div class="field"><label for="kyc-${key}">${label}</label><input id="kyc-${key}" data-kyc="${key}" value="${esc(data[key])}" aria-describedby="err-${key}" ${attrs}><small id="err-${key}" role="status"></small></div>`;
  }
  function select(key, label, options) {
    return `<div class="field"><label for="kyc-${key}">${label}</label><select id="kyc-${key}" data-kyc="${key}">${options.map(([value, name]) => `<option value="${value}" ${String(data[key]) === value ? "selected" : ""}>${name}</option>`).join("")}</select></div>`;
  }
  function review() {
    const items = [[!error("cpf") && !error("dob"), T("Identidade", "Identity")], [data.address, T("Comprovante de endereço", "Address proof")], [data.source, T("Declaração de origem", "Source declaration")], [data.terms, T("Termos de investimento", "Investment terms")]];
    return `<ul>${items.map(([done, label]) => `<li>${done ? "✓" : "○"} ${label} · ${done ? T("Conferido", "Checked") : T("Pendente", "Pending")}</li>`).join("")}</ul><strong>${ready() ? T("Pronto para revisão humana", "Ready for human review") : T("Dados pendentes para revisão", "Missing data before review")}</strong>`;
  }
  function fields() {
    if (step === 0) return field("name", T("Nome fictício", "Fictional name")) +
      field("cpf", T("CPF fictício", "Fictional CPF"), 'inputmode="numeric" maxlength="11"') +
      field("dob", T("Nascimento fictício · data do cenário 29/11/2026", "Fictional birth date · scenario date Nov 29, 2026"), 'type="date"') +
      select("goal", T("Objetivo", "Goal"), [["learn", T("Entender antes de decidir", "Understand before deciding")], ["diversify", T("Diversificação", "Diversification")]]);
    if (step === 1) return select("country", T("País de residência fiscal", "Tax residence"), [["Brasil", "Brasil"], ["other", T("Outro (simulado)", "Other (simulated)")]]) +
      field("cep", T("CEP fictício", "Fictional postal code"), 'inputmode="numeric" maxlength="9" placeholder="#####-###"') +
      select("address", T("Documento de endereço (simulado)", "Address document (simulated)"), [["true", T("Presente", "Present")], ["false", T("Pendente", "Pending")]]) +
      (rejected ? `<p role="status">${T("Comprovante ilegível. Simule o reenvio de uma cópia legível.", "The proof is unreadable. Simulate resubmitting a legible copy.")}</p><button class="btn outline" data-action="resubmit">${T("Simular reenvio", "Simulate resubmission")}</button>` :
        `<button class="btn outline" data-action="reject">${T("Simular rejeição de documento", "Simulate document rejection")}</button>`);
    if (step === 2) return select("source", T("Origem fictícia dos recursos", "Fictional source of funds"), [["salary", T("Salário", "Salary")], ["savings", T("Poupança", "Savings")], ["other", T("Outro", "Other")]]) +
      `<label><input type="checkbox" data-kyc="terms" ${data.terms ? "checked" : ""}> ${T("Conferi os termos de investimento fictícios", "I reviewed the fictional investment terms")}</label>`;
    return review();
  }
  function render() {
    return `${heading(T("CADASTRO", "ONBOARDING"), T("Cadastro sem adivinhação.", "Onboarding without guesswork."), T("SIMULAÇÃO · Use somente dados inventados. Nenhum documento é enviado.", "SIMULATION · Use invented details only. No document is uploaded."), "prancheta")}
      <section class="surface"><div class="flow-steps">${steps().map((label, i) => `<div class="flow-step" ${i === step ? 'aria-current="step"' : ""}>${i < step ? "✓" : i + 1} · ${label}</div>`).join("")}</div>
      <h2>${steps()[step]}</h2>${fields()}<div class="button-row">${step ? `<button class="btn outline" data-action="back">${T("Voltar", "Back")}</button>` : ""}
      <button class="btn" data-action="kyc-next">${step === 3 ? T("Recomeçar simulação", "Restart demo") : T("Continuar", "Continue")}</button></div></section>`;
  }
  function showError(key) {
    const message = error(key);
    $("#err-" + key).textContent = message;
    $("#kyc-" + key).setAttribute("aria-invalid", String(Boolean(message)));
    return message;
  }
  function onInput({ target }) {
    const key = target.dataset.kyc;
    if (!key) return;
    if (key === "cep") {
      const digits = target.value.replace(/\D/g, "").slice(0, 8);
      target.value = digits.replace(/^(\d{5})(\d+)/, "$1-$2");
    }
    data[key] = key === "address" ? target.value === "true" && !rejected : key === "terms" ? target.checked : target.value;
    if (key === "address" && rejected) target.value = "false";
    if ($("#err-" + key)) showError(key);
  }
  function onClick(el) {
    switch (el.dataset.action) {
      case "reject":
        rejected = true; data.address = false; shell();
        window.__lina.say("alerta", "Não consegui ler o comprovante. Use o botão de reenvio simulado.", "I couldn’t read the proof. Use the simulated resubmission button.");
        return;
      case "resubmit": rejected = false; data.address = true; shell(); guide(); return;
      case "back": step--; break;
      case "kyc-next": {
        const keys = step === 0 ? ["name", "cpf", "dob"] : step === 1 ? ["cep"] : [];
        const invalid = keys.filter(key => showError(key));
        if (invalid.length) { $("#kyc-" + invalid[0]).focus(); return; }
        step = (step + 1) % 4;
        if (!step) { data = initial(); rejected = false; }
        break;
      }
      default: return;
    }
    shell(); guide();
  }
  return { render, onEnter: guide, onClick, onInput, onChange: onInput };
}
