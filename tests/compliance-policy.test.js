import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {answerDocumentPolicy, POLICY_CORPUS} from '../dist/policy-engine.js';
import {loadPolicyCorpus} from '../server/compliance-policy.mjs';
import {answerLinaChat} from '../server/lina-chat.mjs';
import {findPolicyDocuments} from '../dist/features/compliance.js';
import {policyQuestions} from '../dist/features/compliance-faq.js';

const fixture = filename => new URL('./fixtures/compliance/'+filename, import.meta.url);
const publicDocument = id => readFileSync(new URL('../dist/fixtures/'+id+'.md',import.meta.url),'utf8');
const cases = JSON.parse(readFileSync(fixture('gabarito.json')));
const variants = JSON.parse(readFileSync(fixture('variantes.json')));

function variantCorpus(name) {
  const variant = variants[name] ?? {};
  const approved = POLICY_CORPUS.documents.filter(doc=>!variant.remove?.includes(doc.id));
  const extra = variant.add ?? [];
  return loadPolicyCorpus([...approved,...extra],id=>
    extra.some(doc=>doc.id === id) ? readFileSync(fixture(id+'.md'),'utf8') : publicDocument(id));
}

for (const row of cases) test('D07 contingência · '+row.id, () => {
  const result = answerDocumentPolicy({question:row.question,asOf:row.screenDate ?? row.asOf,kycChecklist:row.kycChecklist},
    variantCorpus(row.variant));
  assert.equal(result.corpusVersion,row.corpusVersion);
  assert.equal(result.status,row.status);
  assert.equal(result.needsReview,row.review);
  assert.equal(result.referenceDate,row.status === 'clarify' ? null : row.asOf);
  const text = [...result.claims,result.abstention].join(' ');
  for (const fragment of row.includes) assert(text.toLowerCase().includes(fragment.toLowerCase()), text);
  assert.equal(result.sources.length,row.evidence.length);
  for (const expected of row.evidence) {
    const source = result.evidence.find(e=>e.documentId === expected.documentId && e.version === expected.version && e.item === expected.item);
    assert(source?.excerpt.includes(expected.excerptContains), JSON.stringify(result.evidence));
    assert(source.effective_from <= row.asOf);
    if (source.effective_until) assert(source.effective_until >= row.asOf);
  }
  assert.equal(result.claimEvidence.length,result.claims.length);
  for (const references of result.claimEvidence) assert(references.length);
  assert.doesNotMatch(text,/ABACAXI/);
});

test('biblioteca e índice usam apenas os cinco documentos aprovados', () => {
  const index = loadPolicyCorpus();
  const approved = ['faq-aprovado','politica-kyc','regulamento-v1','regulamento-v2','tabela-taxas'];
  assert.deepEqual([...new Set(index.map(row=>row.documentId))].sort(),approved);
  const library = POLICY_CORPUS.documents.map(doc=>({...doc,body:publicDocument(doc.id)}));
  assert.deepEqual(findPolicyDocuments(library,'','pt').map(doc=>doc.id).sort(),approved);
  for (const query of ['ABACAXI','regulamento-futuro','45 dias','gabarito','README']) {
    assert.equal(findPolicyDocuments(library,query,'pt').length,0);
    assert(!index.some(e=>e.excerpt.includes(query)));
  }
  assert.equal(policyQuestions.length,20);
});

test('Lina aplica o corpus à conversa geral e evita o provedor externo', async () => {
  const fetcher = () => { throw Error('Policy questions must use verified sources'); };
  const unsupported = await answerLinaChat({question:'Qual é a taxa de matrícula escolar?',screen:'home'}, {apiKey:'fixture',fetcher});
  assert.equal(unsupported.policy.status,'insufficient_evidence');
  assert.deepEqual(unsupported.policy.sources,[]);
  const fee = await answerLinaChat({question:'Existe cobrança fixa quando troco reais por dólares?',screen:'home'});
  assert.match(fee.reply,/US\$ 10/);
  assert.equal(fee.policy.sources[0].documentId,'tabela-taxas');
});
