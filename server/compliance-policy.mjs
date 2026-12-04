import {readFileSync} from 'node:fs';
import {answerDocumentPolicy, policyClauses, POLICY_CORPUS} from '../dist/policy-engine.js';

export function loadPolicyCorpus(documents = POLICY_CORPUS.documents, fetchDocument = id =>
  readFileSync(new URL('../dist/fixtures/' + id + '.md',import.meta.url),'utf8')) {
  return documents.flatMap(doc => {
    try {
      return policyClauses(doc,fetchDocument(doc.id));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      return [];
    }
  });
}

const approvedClauses = loadPolicyCorpus();
export function localComplianceTurn(input) {
  const result = answerDocumentPolicy({...input,kycChecklist:input.kycChecklist ?? undefined},approvedClauses);
  return result && {...result,mode:'local'};
}
