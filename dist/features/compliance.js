import {requestAssistant} from "../groq-chat.js";
import {KYC_ITEMS} from "../kyc-checklist.js";
import {answerDocumentPolicy, policyClauses, POLICY_CORPUS} from "../policy-engine.js";
import {policyQuestions} from "./compliance-faq.js";
import {createComplianceReviews} from "./compliance-reviews.js";

export const POLICY_DOCUMENTS = Object.freeze(POLICY_CORPUS.documents);

const normalize = value => String(value).normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export function findPolicyDocuments(documents, query, lang) {
  const phrases = normalize(query).trim().split(/\s+/).filter(Boolean);
  return documents.filter(doc => {
    const text = normalize([doc[lang], doc.pt, doc.en, doc.body].join(" "));
    return phrases.every(phrase => text.includes(phrase));
  });
}

export function renderPolicyMarkdown(markdown, esc, selectedItem) {
  const inline = value => value.split(/(\*\*[^*]+\*\*)/).map(part =>
    part.startsWith("**") && part.endsWith("**") ? `<strong>${esc(part.slice(2, -2))}</strong>` : esc(part)).join("");
  return markdown.split(/\r?\n/).map(line => {
    if (!line.trim()) return "";
    const heading = line.match(/^#{1,6}\s+(.+)$/);
    const item = line.match(/^([\d.]+)\. /)?.[1];
    const attrs = item && item === selectedItem ? ' id="policy-clause" class="policy-clause" tabindex="-1"' : '';
    return heading ? `<h3>${inline(heading[1])}</h3>` : `<p${attrs}>${inline(line)}</p>`;
  }).join("");
}

export function createCompliancePage({app,$,T,heading,esc,shell}) {
  const state = {question:'', asOf:'', answer:null, pending:false, query:'', selected:'', item:'', docs:POLICY_DOCUMENTS,
    loading:false, loaded:false, checklist:{}, kyc:null};
  let requestId = 0, checklistId = 0;
  const paint = () => { if (app.page === 'compliance') shell(); };
  const phrases = (pt,en) => esc(T(pt,en));
  const documents = () => state.docs.flatMap(doc => policyClauses(doc,doc.body ?? ''));
  const sameSource = (a,b) => a.documentId === b.documentId && a.version === b.version && a.item === b.item;
  const reviews = createComplianceReviews({T,esc,$,paint,answer:()=>state.answer,refer:reviewSource});
  const title = doc => T(doc.pt,doc.en) + ' v' + doc.version;

  function clauseLink(source) {
    const doc = POLICY_DOCUMENTS.find(doc=>doc.id === source.documentId && doc.version === source.version);
    if (!doc || !Object.hasOwn(doc.clauses,source.item)) return '';
    const href = '#compliance/'+doc.id+'?clause='+source.item;
    return `<a class="policy-clause-link" href="${esc(href)}" data-action="policy-open" data-doc="${doc.id}" data-item="${esc(source.item)}">${phrases('Ler cláusula','Read clause')} ${esc(title(doc))} §${esc(source.item)}</a>`;
  }

  function reviewSource(value) {
    const match = /^([a-z0-9-]+)@([\d.]+) §([\d.]+)$/.exec(value);
    return match && clauseLink({documentId:match[1],version:match[2],item:match[3]}) || esc(value);
  }

  function renderEvidence(sources) {
    return sources.map(source => {
      const validity = source.effective_until ? source.effective_from + ' – ' + source.effective_until
        : T('Desde ','Since ')+source.effective_from;
      const label = source.effective_until ? T('Fonte histórica','Historical source') : T('Fonte vigente','Current source');
      return `<div class="policy-evidence"><p class="source">${esc(label)} · ${phrases('Versão','Version')} ${esc(source.version)} · §${esc(source.item)} · ${esc(validity)}</p>
        <blockquote lang="pt-BR">${esc(source.excerpt)}</blockquote>${clauseLink(source)}</div>`;
    }).join('');
  }

  function answerBody(answer) {
    if (!answer) return '';
    const evidence = answer.evidence ?? [];
    const label = {
      clarify:T('Confirme a data','Confirm the date'),
      unavailable:T('Falha de conexão','Connection unavailable'),
      rate_limited:T('Limite de consultas','Request limit reached'),
      injection_blocked:T('Consulta bloqueada','Question blocked'),
      human_review:T('Conflito entre fontes','Sources disagree'),
      insufficient_evidence:answer.claims.length ? T('Resposta parcial','Partial answer') : T('Sem evidência','No evidence')
    }[answer.status];
    const conclusion = answer.claims.map((claim,index) => {
      const refs = answer.claimEvidence?.[index] ?? [];
      return `<div class="policy-claim"><p>${esc(claim)}</p>${renderEvidence(evidence.filter(s=>refs.some(ref=>sameSource(ref,s))))}</div>`;
    }).join('');
    const unused = evidence.filter(s=>!answer.claimEvidence?.flat().some(ref=>sameSource(ref,s)));
    return `${label ? `<p class="policy-state"><strong>${esc(label)}</strong></p>` : ''}${conclusion}
      ${answer.abstention ? `<p class="policy-gap">${answer.needsReview && answer.claims.length ? `<strong>${phrases('O que precisa de análise','What needs review')}</strong><br>` : ''}${esc(answer.abstention === 'retry' ? T(
        `Tente novamente em ${answer.retryAfter} segundos.`,`Try again in ${answer.retryAfter} seconds.`) : answer.abstention)}</p>` : ''}${renderEvidence(unused)}`;
  }

  function results() {
    const matches = findPolicyDocuments(state.docs,state.query,app.lang);
    return `<p role="status">${state.loading ? phrases('Carregando fontes…','Loading sources…') : phrases(
      `${matches.length} documentos encontrados.`,`${matches.length} documents found.`)}</p>
      <ul class="line-list">${matches.map(doc=>`<li>
        <button type="button" class="btn outline" data-action="policy-open" data-doc="${doc.id}" aria-pressed="${state.selected===doc.id}">${esc(title(doc))} · ${doc.until ? phrases('Histórico','Historical') : phrases('Vigente','Current')}</button></li>`).join('')}</ul>`;
  }

  function renderLibrary() {
    const doc = state.docs.find(doc=>doc.id === state.selected);
    return `<section class="surface protection-section"><h2>${phrases('Documentos do cenário','Scenario documents')}</h2>
      <div class="field"><label for="policy-query">${phrases('Buscar por título ou conteúdo','Search titles or content')}</label>
      <input id="policy-query" type="search" value="${esc(state.query)}"></div><div id="policy-results">${results()}</div>
      ${doc ? `<article class="result policy-document" lang="pt-BR" id="policy-document" tabindex="-1">${doc.body
        ? renderPolicyMarkdown(doc.body,esc,state.item)
        : `<p>${phrases('Documento indisponível.','Document unavailable.')}</p><button type="button" class="btn outline" data-action="policy-retry">${phrases('Tentar novamente','Try again')}</button>`}</article>` : ''}</section>`;
  }

  function renderFaq() {
    const catalog = documents();
    return `<section class="surface protection-section"><h2>${phrases('Dúvidas frequentes','Frequently asked questions')}</h2>
      ${policyQuestions.map(([pt,en],index)=>{
        const question = T(pt,en);
        const answer = catalog.length ? answerDocumentPolicy({question,locale:app.lang},catalog) : null;
        return `<details class="policy-question" data-key="policy-faq-${index}"><summary>${esc(question)}</summary>
          ${answer ? answerBody(answer) : `<p>${phrases('Documentos indisponíveis.','Documents unavailable.')}</p>`}
          ${answer?.needsReview || !answer ? `<button type="button" class="btn outline" data-action="policy-faq" data-question="${index}">${phrases('Consultar e encaminhar','Check and request review')}</button>` : ''}</details>`;
      }).join('')}</section>`;
  }

  function renderChecklist() {
    return `<section class="surface protection-section"><h2>${phrases('Conferir meu checklist KYC','Review my KYC checklist')}</h2>
      <p>${phrases('Marque os itens disponíveis no cenário fictício.','Mark the items available in this fictional scenario.')}</p>
      <form id="policy-kyc-checklist"><div class="invest-stack">${KYC_ITEMS.map(item=>`<label><input type="checkbox" name="${item.key}" ${state.checklist[item.key] ? 'checked' : ''}> ${phrases(item.pt,item.en)}</label>`).join('')}</div>
      <button class="btn outline" type="submit">${phrases('Comparar com a Política KYC','Compare with KYC policy')}</button></form>
      ${state.kyc ? `<div class="result" id="policy-kyc-result" tabindex="-1">${answerBody(state.kyc)}</div>` : ''}</section>`;
  }

  function renderQuestion() {
    const answer = state.answer;
    return `<section class="surface policy-consult"><h2>${phrases('Pergunte sobre as regras','Ask about the rules')}</h2>
      <form id="policy-chat" class="policy-chat">
        <div class="field"><label for="policy-question">${phrases('Pergunta sobre regras','Policy question')}</label>
        <input id="policy-question" name="question" required maxlength="500" value="${esc(state.question)}" placeholder="${phrases('Quando posso pedir resgate?','When can I request redemption?')}"></div>
        <div class="field policy-date"><label for="policy-date">${phrases('Data de referência (opcional)','Reference date (optional)')}</label>
        <input id="policy-date" name="asOf" type="date" value="${esc(state.asOf)}"></div>
        <button class="btn" type="submit" ${state.pending ? 'aria-disabled="true"' : ''}>${phrases('Perguntar','Ask')}</button></form>
      <p id="policy-query-status" role="status">${state.pending ? phrases('Consultando fontes…','Checking sources…') : ''}</p>
      ${answer ? `<article class="result policy-answer" id="policy-answer" tabindex="-1" aria-label="${phrases('Resultado da consulta','Question result')}">
        ${answerBody(answer)}
        ${answer.referenceDate ? `<p class="source">${phrases('Data de referência','Reference date')} ${esc(answer.referenceDate)}</p>` : ''}
        ${reviews.renderAction(answer)}</article>` : ''}</section>`;
  }

  function render() {
    return heading('',T('Documentos e ajuda','Documents and help'),T('Consulte as regras fictícias da Damlu, confira a cláusula e envie pendências para análise.',
      'Check the fictional Damlu rules, read the clause, and send open questions for review.'),'alerta')
      + renderQuestion() + reviews.render() + renderFaq() + renderLibrary() + renderChecklist()
      + `<p class="policy-operator-link"><a href="#incidentes">${phrases('Área de incidentes do operador','Operator incident area')}</a></p>`;
  }

  function openDocument(id,item='') {
    if (!POLICY_DOCUMENTS.some(doc=>doc.id === id)) return false;
    state.selected = id; state.item = item;
    return true;
  }

  function focusDocument() {
    const target = $('#policy-clause') ?? $('#policy-document');
    target?.focus({preventScroll:true});
    target?.scrollIntoView({block:'start',behavior:'instant'});
  }

  function onClick(el,event) {
    const action = el.dataset.action;
    if (action === 'policy-retry') return loadDocuments();
    if (action === 'policy-open' && openDocument(el.dataset.doc,el.dataset.item)) {
      event?.preventDefault();
      if (el.tagName === 'A') history.replaceState(history.state,'',el.getAttribute('href'));
      paint();
      focusDocument();
      return;
    }
    if (action === 'policy-faq') {
      state.asOf = '';
      return ask(T(...policyQuestions[Number(el.dataset.question)]));
    }
    return reviews.onClick(el);
  }

  function onInput({target}) {
    if (target.id === 'policy-question') state.question = target.value;
    if (target.id === 'policy-date') state.asOf = target.value;
    if (target.id !== 'policy-query') return;
    state.query = target.value;
    $('#policy-results').innerHTML = results();
  }

  const offline = () => ({status:'unavailable',claims:[],sources:[],abstention:T(
    'A consulta está indisponível. Tente novamente ou abra os documentos da biblioteca.',
    'The assistant is unavailable. Try again or open a document from the library.')});

  async function ask(question) {
    if (state.pending || !question.trim()) return;
    const id = ++requestId;
    const askedQuestion = question.trim();
    state.question = askedQuestion; state.pending = true; state.answer = null;
    paint();
    let result;
    try {
      result = await requestAssistant({screen:'compliance',question:askedQuestion,locale:app.lang,...(state.asOf ? {asOf:state.asOf} : {})});
    } catch { result = offline(); }
    if (id !== requestId) return;
    state.answer = {...result,question:askedQuestion};
    state.pending = false;
    paint();
    const active = document.activeElement;
    if (active === document.body || active?.form?.id === 'policy-chat' || active?.dataset.action === 'policy-faq') {
      const target = $('#policy-answer');
      target?.focus({preventScroll:true});
      target?.scrollIntoView({block:'start',behavior:'instant'});
    }
  }

  async function onSubmit(event) {
    const form = event.target;
    if (form.id === 'policy-chat') {
      event.preventDefault();
      state.asOf = form.elements.asOf.value;
      return ask(form.elements.question.value);
    }
    if (form.id === 'policy-review-decision') {
      event.preventDefault();
      return reviews.onSubmit(form);
    }
    if (form.id !== 'policy-kyc-checklist') return;
    event.preventDefault();
    const id = ++checklistId;
    state.checklist = Object.fromEntries(KYC_ITEMS.map(({key})=>[key,form.elements[key].checked]));
    let result;
    try {
      result = await requestAssistant({screen:'compliance',question:'Checklist KYC',locale:app.lang,kycChecklist:state.checklist});
    } catch { result = offline(); }
    if (id !== checklistId) return;
    state.kyc = result;
    paint();
    $('#policy-kyc-result')?.focus();
  }

  async function loadDocuments() {
    if (state.loading) return;
    state.loading = true;
    paint();
    state.docs = await Promise.all(POLICY_DOCUMENTS.map(async doc=>{
      try {
        const response = await fetch('./fixtures/'+doc.id+'.md');
        if (response.ok) return {...doc,body:await response.text()};
      } catch {}
      return doc;
    }));
    state.loading = false; state.loaded = true;
    paint();
    if (state.item && document.activeElement === document.body) focusDocument();
  }

  function onEnter() {
    if (!state.loaded) loadDocuments();
    reviews.onEnter();
  }

  return {render,onInput,onClick,onSubmit,onEnter,openDocument};
}
