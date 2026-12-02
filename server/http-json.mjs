import {TextDecoder} from 'node:util';

export const httpError = (status,message)=>Object.assign(new Error(message),{status});
export const object = value=>value !== null && typeof value === 'object' && !Array.isArray(value);

export async function readBody(req, limit=40_000) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of req.iterator({destroyOnReturn:false})) {
    bytes += chunk.length;
    if (bytes > limit) throw httpError(413,'Corpo muito grande.');
    chunks.push(chunk);
  }
  try { return new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)); }
  catch { throw httpError(400,'Corpo deve usar UTF-8 válido.'); }
}

export function parseJson(raw) {
  try { return raw ? JSON.parse(raw) : {}; }
  catch { throw httpError(400,'JSON inválido.'); }
}

const text = (value,max,min=1)=>typeof value === 'string' && [...value].length <= max && value.trim().length >= min;
const keys = (value,allowed)=>object(value) && Object.keys(value).every(key=>Object.hasOwn(allowed,key));
const oneOf = (...options)=>value=>options.includes(value);
const isBool = value=>typeof value === 'boolean';
const optional = check=>value=>value === null || check(value);
const hex = (value,length)=>typeof value === 'string' && value.length <= length && /^0x[0-9a-fA-F]*$/.test(value);
const turnFields = {
  question:value=>text(value,500),screen:value=>text(value,40,0),locale:oneOf('pt','en'),
  asOf:value=>typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !value.startsWith('0000') &&
    new Date(value+'T00:00:00Z').toJSON()?.slice(0,10)===value,
  concept:oneOf('cota','token','wallet','record','risk'),audience:oneOf('adult','teen','parent'),
  exercise:isBool,requestReview:isBool,observations:value=>Array.isArray(value) && value.length<=20 && value.every(isBool),
  profile:optional(oneOf('ana','bruno','clara')),period:optional(value=>typeof value==='string' && /^20\d\d-(0[1-9]|1[0-2])$/.test(value)),
  preview:optional(value=>keys(value,{to:1,data:1}) && hex(value.to,42) && value.to.length===42 && hex(value.data,8194)),
  kycChecklist:optional(value=>keys(value,{form:1,address:1,funds:1}) && [value.form,value.address,value.funds].every(isBool))
};

export function checkAssistantTurn(input) {
  if (!keys(input,turnFields) || !turnFields.question(input.question) || !turnFields.screen(input.screen) ||
      Object.entries(input).some(([key,value])=>!turnFields[key](value))) throw httpError(422,'Consulta inválida.');
}

export function requireJson(req) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] ?? '')) throw httpError(415,'Use application/json.');
}

export function reviewInput(req,input,decision=false) {
  const allowed = decision ? {decision:1,expectedVersion:1,reason:1} : {policyTurn:1,domain:1,subjectId:1,summary:1,ruleVersion:1};
  const key = req.headers['idempotency-key'];
  if (!keys(input,allowed) || key !== undefined && (typeof key !== 'string' || !/^[a-z0-9_-]{1,100}$/i.test(key)))
    throw httpError(422,'Revisão inválida.');
  if (decision && (!text(input.decision,30) || input.reason !== undefined && !text(input.reason,300,0) ||
    input.expectedVersion !== undefined && (!Number.isSafeInteger(input.expectedVersion) || input.expectedVersion < 1)))
    throw httpError(422,'Decisão inválida.');
  if (!decision && input.policyTurn !== undefined) {
    if (Object.keys(input).length !== 1 || !keys(input.policyTurn,{question:1,asOf:1})) throw httpError(422,'Consulta de revisão inválida.');
    checkAssistantTurn({...input.policyTurn,screen:'compliance'});
  } else if (!decision && (!text(input.domain,24) || input.subjectId != null && !text(input.subjectId,100) ||
       input.ruleVersion !== undefined && !text(input.ruleVersion,64) || input.summary !== undefined && !object(input.summary))) {
    throw httpError(422,'Campos de revisão inválidos.');
  }
  return input;
}
