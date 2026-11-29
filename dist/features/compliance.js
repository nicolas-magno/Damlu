import { answerPolicy } from "../prototype.js";

export function createCompliancePage({ app, T, heading, esc, shell }) {
  const state = {
    policyQuestion: "",
    policyAnswer: null
  };

  function render() {
    const questions = app.lang === "pt" ? ["Quando posso solicitar resgate?", "Qual é a taxa de conversão?", "Quais documentos são pedidos?", "Posso transferir a cota?", "O rendimento é garantido?"] : ["When can I request redemption?", "What is the conversion fee?", "Which KYC documents are needed?", "Can I transfer a share?", "Are returns guaranteed?"];
    const docs = [["Regulamento vigente v2", "Current regulation v2", "regulamento-v2.md"], ["Regulamento histórico v1", "Historical regulation v1", "regulamento-v1.md"], ["Tabela de taxas", "Fee schedule", "tabela-taxas.md"], ["Política KYC", "KYC policy", "politica-kyc.md"], ["FAQ aprovado", "Approved FAQ", "faq-aprovado.md"]];
    return `${heading(T("REGRAS E FONTES", "RULES AND SOURCES"), T("Regras em linguagem humana.", "Rules in plain language."), T("Cada resposta parte de documentos fictícios versionados. Quando faltam dados, a Lina encaminha para uma pessoa.", "Every answer comes from versioned fictional documents. When evidence is missing, Lina refers you to a person."), "alerta")}<div class="badge-list"><a class="pill policy-current" href="./fixtures/regulamento-v2.md">${T("Regulamento v2 (vigente)", "Regulation v2 (current)")}</a><a class="pill policy-historical" href="./fixtures/regulamento-v1.md">${T("v1 (histórico)", "v1 (historical)")}</a></div><div class="grid three">${questions.map((q) => {
      const a = answerPolicy(q, app.lang);
      return `<div class="surface"><div class="eyebrow">${esc(a.source || "")}</div><h3>${q}</h3><p>${esc(a.text)}</p></div>`;
    }).join("")}</div><div class="surface" style="margin-top:18px"><h3>${T("Pergunte às regras", "Ask the rules")}</h3><form class="chat-form" id="policy-chat"><input name="question" aria-label="${T("Pergunta sobre regras", "Policy question")}" placeholder="${T("Posso transferir a cota?", "Can I transfer a share?")}" value="${esc(state.policyQuestion)}"><button class="btn" type="submit">${T("Perguntar", "Ask")}</button></form>${state.policyAnswer ? `<div role="status" class="result ${state.policyAnswer.kind === "insufficient" ? "warn" : ""}"><p>${esc(state.policyAnswer.text)}</p>${state.policyAnswer.source ? `<small class="source">${esc(state.policyAnswer.source)}</small>` : `<span class="pill policy-no-source">${T("Sem fonte", "No source")}</span>${state.policyAnswer.kind === "insufficient" ? `<span class="pill policy-abstain">${T("Abstenção", "Abstention")}</span>` : ""}`}</div>` : ""}</div><div class="surface" style="margin-top:18px"><h3>${T("Documentos do cenário", "Scenario documents")}</h3><div class="grid two">${docs.map(([pt, en, file]) => `<a class="pill" href="./fixtures/${file}" target="_blank" rel="noopener">${T(pt, en)}</a>`).join("")}</div></div><div class="callout" style="margin-top:20px">${T("Estas são regras fictícias criadas para teste. Elas não são políticas da Glina. Nenhuma resposta aprova uma operação.", "These are fictional rules created for testing, not Glina policies. No answer approves a transaction.")}</div>`;
  }

  function onSubmit(e) {
    if (e.target.id === "policy-chat") {
      e.preventDefault();
      state.policyQuestion = e.target.elements.question.value.trim();
      state.policyAnswer = answerPolicy(state.policyQuestion, app.lang);
      shell();
      if (state.policyAnswer.kind === "injection_attempt") window.__lina.say("bracos-cruzados", state.policyAnswer.text, state.policyAnswer.text);
    }
  }
  return { render, onSubmit };
}
