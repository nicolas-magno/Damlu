import {requestAssistant, citeSource} from "../groq-chat.js";
import { KYC_ITEMS, compareKycChecklist } from "../kyc-checklist.js";
import { answerPolicy } from "../prototype.js";

export const POLICY_DOCUMENTS = Object.freeze([
  { id: "regulamento-v2", pt: "Regulamento v2 (vigente)", en: "Regulation v2 (current)" },
  { id: "regulamento-v1", pt: "Regulamento v1 (histórico)", en: "Regulation v1 (historical)" },
  { id: "tabela-taxas", pt: "Tabela de taxas", en: "Fee schedule" },
  { id: "politica-kyc", pt: "Política KYC", en: "KYC policy" },
  { id: "faq-aprovado", pt: "FAQ aprovado", en: "Approved FAQ" }
]);

const normalize = value => String(value).normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export function findPolicyDocuments(documents, query, lang) {
  const phrases = normalize(query).trim().split(/\s+/).filter(Boolean);
  return documents.filter(doc => {
    const text = normalize([doc[lang], doc.pt, doc.en, doc.body].join(" "));
    return phrases.every(phrase => text.includes(phrase));
  });
}

export function renderPolicyMarkdown(markdown, esc) {
  const inline = value => value.split(/(\*\*[^*]+\*\*)/).map(part =>
    part.startsWith("**") && part.endsWith("**") ? `<strong>${esc(part.slice(2, -2))}</strong>` : esc(part)).join("");
  return markdown.split(/\r?\n/).map(line => {
    if (!line.trim()) return "";
    const heading = line.match(/^#{1,6}\s+(.+)$/);
    return heading ? `<h3>${inline(heading[1])}</h3>` : `<p>${inline(line)}</p>`;
  }).join("");
}

export function createCompliancePage({ app, $, T, heading, esc, shell, linaFeedback }) {
  const state = { question: "", answer: null, query: "", selected: "", docs: POLICY_DOCUMENTS, loading: false, protocol: null, checklist: {}, kyc: null };
  let loaded = false;

  function results() {
    const matches = findPolicyDocuments(state.docs, state.query, app.lang);
    return `${state.loading ? `<p role="status">${T("Carregando fontes…", "Loading sources…")}</p>` : ""}<p role="status">${T(`${matches.length} documentos encontrados.`, `${matches.length} documents found.`)}</p><ul class="line-list">${matches.map(doc =>
      `<li><button class="btn outline" data-action="policy-open" data-doc="${doc.id}" aria-pressed="${state.selected === doc.id}">${T(doc.pt, doc.en)}</button></li>`).join("")}</ul>`;
  }

  const formatted = result => ({
    text:[...result.claims, result.abstention].filter(Boolean).join(" "),
    source:result.sources.map(citeSource).join(", "),
    kind:result.status === "ok" ? "answer" : result.status === "injection_blocked" ? "injection_attempt" : "insufficient"
  });

  function renderChecklist() {
    return `<section class="surface protection-section"><h2>${T("Conferir meu checklist KYC", "Review my KYC checklist")}</h2>
      <p>${T("Marque os itens disponíveis no cenário fictício.", "Mark the items available in this fictional scenario.")}</p>
      <form id="policy-kyc-checklist"><div class="invest-stack">
        ${KYC_ITEMS.map(item => `<label><input type="checkbox" name="${item.key}" ${state.checklist[item.key] ? "checked" : ""}> ${T(item.pt, item.en)}</label>`).join("")}
      </div><button class="btn outline" type="submit">${T("Comparar com a Política KYC", "Compare with KYC policy")}</button></form>
      ${state.kyc ? `<div class="result" role="status"><p>${esc(state.kyc.text)}</p><small>${esc(state.kyc.source)}</small></div>` : ""}</section>`;
  }

  function renderEscalation(answer) {
    if (answer.kind !== "insufficient") return "";
    if (!state.protocol) return `<button class="btn outline" data-action="policy-escalate">${T("Encaminhar à análise humana", "Request human review")}</button>`;
    return `<div class="result" role="status" id="policy-protocol" tabindex="-1"><strong>${T("Protocolo simulado", "Simulated case")} ${esc(state.protocol)}</strong>
      <p>${T("Aguardando análise humana no cenário.", "Awaiting human review in this scenario.")}</p></div>`;
  }

  function render() {
    const doc = state.docs.find(item => item.id === state.selected);
    const answer = state.answer;
    const questions = T([
      "Quando posso solicitar resgate?", "Qual é a taxa de conversão?", "Quais documentos são pedidos?", "Posso transferir a cota?", "O rendimento é garantido?"
    ], [
      "When can I request redemption?", "What is the conversion fee?", "Which KYC documents are needed?", "Can I transfer a share?", "Are returns guaranteed?"
    ]);
    return `${heading(T("AJUDA E DOCUMENTOS", "HELP AND DOCUMENTS"), T("Central de ajuda", "Help center"), T("Consulte as regras do ambiente simulado e os documentos que fundamentam cada resposta.", "Explore the rules of the simulated environment and the documents behind each answer."), "alerta")}
      <div class="split"><section class="surface"><h2>${T("Dúvidas frequentes", "Frequently asked questions")}</h2>
      ${questions.map(question => { const a = answerPolicy(question, app.lang); return `<details class="policy-question"><summary>${esc(question)}</summary><p>${esc(a.text)}</p><small>${esc(a.source)}</small></details>`; }).join("")}</section>
      <section class="surface"><h2>${T("Pergunte sobre as regras", "Ask about the rules")}</h2><form class="chat-form" id="policy-chat"><input name="question" aria-label="${T("Pergunta sobre regras", "Policy question")}" placeholder="${T("Posso transferir a cota?", "Can I transfer a share?")}" value="${esc(state.question)}" required><button class="btn" type="submit">${T("Perguntar", "Ask")}</button></form>
      ${answer ? `<div role="status" class="result ${answer.kind === "insufficient" ? "warn" : ""}"><p>${esc(answer.text)}</p>${answer.source ? `<small class="source">${esc(answer.source)}</small>` : `<span class="pill policy-no-source">${T("Sem fonte", "No source")}</span>`}${renderEscalation(answer)}</div>` : ""}</section></div>${renderChecklist()}
      <section class="surface protection-section"><h2>${T("Documentos do cenário", "Scenario documents")}</h2><div class="field"><label for="policy-query">${T("Buscar por título ou conteúdo", "Search titles or content")}</label><input id="policy-query" type="search" value="${esc(state.query)}"></div>
      <div id="policy-results">${results()}</div>
      ${doc ? `<article class="result" lang="pt-BR" id="policy-document" tabindex="-1">${doc.body ? renderPolicyMarkdown(doc.body, esc) : `<p role="status">${state.loading ? T("Carregando documento…", "Loading document…") : T("Documento indisponível. Tente novamente.", "Document unavailable. Try again.")}</p><button class="btn outline" data-action="policy-retry">${T("Tentar novamente", "Try again")}</button>`}</article>` : ""}</section>`;
  }

  function onInput({ target }) {
    if (target.id === "policy-chat") return;
    if (target.name === "question" && target.form?.id === "policy-chat") state.question = target.value;
    if (target.id !== "policy-query") return;
    state.query = target.value;
    const output = $("#policy-results");
    if (output) output.innerHTML = results();
  }

  function openDocument(id) {
    if (!POLICY_DOCUMENTS.some(doc => doc.id === id)) return false;
    state.selected = id;
    return true;
  }

  function onClick(el) {
    if (el.dataset.action === "policy-escalate" && state.answer?.kind === "insufficient" && !state.protocol) {
      state.protocol = "DAMLU-" + crypto.randomUUID().slice(0, 8).toUpperCase();
      shell();
      $("#policy-protocol")?.focus();
      return;
    }
    if (el.dataset.action === "policy-retry") { loaded = false; onEnter(); return; }
    if (el.dataset.action !== "policy-open" || !openDocument(el.dataset.doc)) return;
    shell();
    $("#policy-document")?.focus();
  }

  let requestId = 0;
  let checklistId = 0;
  async function onSubmit(event) {
    if (event.target.id === "policy-kyc-checklist") {
      event.preventDefault();
      const request = ++checklistId;
      const checklist = Object.fromEntries(KYC_ITEMS.map(item => [item.key, event.target.elements[item.key].checked]));
      state.checklist = checklist;
      let result;
      try {
        result = await requestAssistant({ screen:"compliance", question:"Checklist KYC", locale:app.lang, kycChecklist:checklist });
      } catch { result = compareKycChecklist(checklist, app.lang); }
      if (request !== checklistId || app.page !== "compliance") return;
      state.kyc = formatted(result);
      shell();
      if (result.missing?.length || result.status !== "ok") {
        linaFeedback?.("error", "Confira os itens pendentes e o que a Política KYC pede em cada um.",
          "Review the outstanding items and what the KYC policy asks for in each one.");
      }
      return;
    }
    if (event.target.id !== "policy-chat") return;
    event.preventDefault();
    state.question = event.target.elements.question.value.trim();
    const id = ++requestId;
    const question = state.question;
    state.protocol = null;
    try {
      const result = await requestAssistant({screen:"compliance",question,locale:app.lang});
      if (requestId !== id) return;
      state.answer = formatted(result);
    } catch {
      if (requestId !== id) return;
      state.answer = answerPolicy(question, app.lang);
    }
    shell();
    if (app.page === "compliance" && state.answer.kind !== "answer") {
      linaFeedback?.("error", "Posso ajudar a localizar a política aplicável ou indicar o caminho para análise humana.",
        "I can help find the applicable policy or point you to human review.");
    }
  }

  async function onEnter() {
    if (loaded || state.loading) return;
    state.loading = true;
    state.docs = await Promise.all(POLICY_DOCUMENTS.map(async doc => {
      try {
        const response = await fetch(`./fixtures/${doc.id}.md`);
        if (response.ok) return { ...doc, body: await response.text() };
      } catch {}
      return doc;
    }));
    state.loading = false;
    loaded = true;
    if (app.page === "compliance") shell();
  }

  return { render, onInput, onClick, onSubmit, onEnter, openDocument };
}
