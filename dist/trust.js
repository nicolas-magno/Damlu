import { registryKey } from './trust-key.js';

const decodeBase64Url = value => Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')), c => c.charCodeAt(0));
export const demoToken = '0x' + '1'.repeat(40);
const demoRecipient = '0x' + '2'.repeat(40);
const maxUint = 2n**256n-1n;
const scale = 10n**6n;
const walletBalance = 1250n * scale;
const previousApproval = 25n * scale;
const addressPattern = /^0x[0-9a-f]{40}$/;
const formatUnits = amount => {
  if (amount === maxUint) return { unlimited:true, whole:null, fraction:null };
  return { unlimited:false, whole:(amount / scale).toString(), fraction:(amount % scale).toString().padStart(6, '0').replace(/0+$/, '') };
};

export async function verifySignedRegistry(registry, now = Date.now()){
  try {
    if (registry?.algorithm !== 'Ed25519' || registry.publicKey?.x !== registryKey.x ||
        registry.publicKey?.crv !== registryKey.crv || registry.publicKey?.kty !== registryKey.kty ||
        typeof registry.signature !== 'string') return false;
    const {payload} = registry;
    const from = Date.parse(payload.issuedAt), until = Date.parse(payload.expiresAt);
    if (!(from <= now && now < until) || typeof payload.version !== 'string' ||
        !/^[a-z0-9][a-z0-9._-]{1,63}$/i.test(payload.version) ||
        !Array.isArray(payload.identifiers) || !payload.identifiers.every(value => typeof value === 'string')) return false;
    const key = await crypto.subtle.importKey('jwk', registryKey, {name:'Ed25519'}, false, ['verify']);
    return await crypto.subtle.verify('Ed25519',key,decodeBase64Url(registry.signature),new TextEncoder().encode(JSON.stringify(payload)));
  } catch { return false; }
}

export function checkRegisteredIdentifier(registry,value,{chainId}={}){
  const identifier=String(value||'').trim().toLowerCase();
  if(!identifier||identifier.length>240||/\s/.test(identifier))return {status:'unknown'};
  if(chainId !== undefined && /^0x[0-9a-f]{40}$/.test(identifier)){
    const entries = registry?.payload?.officialAddresses ?? registry?.payload?.chainAddresses ?? [];
    const known=entries.some(entry=>entry.chainId===chainId&&entry.address===identifier);
    return {status:known?'known':'unknown'};
  }
  return {status:registry?.payload?.identifiers?.includes(identifier)?'known':'unknown'};
}

export function parseChannelIdentifier(value) {
  const text = String(value ?? '').trim();
  if (!text || text.length > 2048 || /\s/.test(text)) return null;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) {
    if (!/^https:\/\//i.test(text)) return null;
    try {
      const url = new URL(text);
      if (url.username || url.password || url.port) return null;
      return { identifier: url.hostname.toLowerCase(), scope: 'domain' };
    } catch {
      return null;
    }
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(text)) return null;
  if (/^0x[0-9a-f]{40}$/i.test(text)) return { identifier: text.toLowerCase(), scope: 'wallet' };
  if (/^[^@<>\s]+@[a-z\d.-]+$/i.test(text)) return { identifier: text.toLowerCase(), scope: 'email' };
  if (/^[a-z\d](?:[a-z\d.-]*[a-z\d])?$/i.test(text)) {
    return { identifier: text.toLowerCase(), scope: text.includes('.') ? 'domain' : 'code' };
  }
  return null;
}

export async function verifyChannelSafely(registry, value, { chainId, now = Date.now() } = {}) {
  const validRegistry = await verifySignedRegistry(registry, now);
  if (!validRegistry) {
    return {
      status: 'unavailable',
      identifier: null,
      scope: null,
      registryVersion: null,
      reason: 'Registro assinado ausente, adulterado, vencido ou com chave divergente.',
      nextAction: 'Não confie no resultado; atualize o registro assinado por fonte oficial.'
    };
  }
  const parsed = parseChannelIdentifier(value);
  if (!parsed) {
    return {
      status: 'unknown',
      identifier: null,
      scope: null,
      registryVersion: registry.payload.version,
      reason: 'Formato de canal inválido, não-HTTPS ou com parâmetros inseguros.',
      nextAction: 'Confira pelo canal conhecido digitado manualmente sem clicar no link.'
    };
  }
  const lookup = checkRegisteredIdentifier(
    registry,
    parsed.identifier,
    parsed.scope === 'wallet' && chainId !== undefined ? { chainId } : {}
  );
  return {
    status: lookup.status,
    identifier: parsed.identifier,
    scope: parsed.scope,
    registryVersion: registry.payload.version,
    reason: lookup.status === 'known'
      ? 'Identificador exato localizado no registro assinado vigente.'
      : 'Canal não reconhecido no registro assinado vigente.',
    nextAction: lookup.status === 'known'
      ? 'Confirme a solicitação diretamente pelo canal oficial conhecido.'
      : 'Interrompa o contato e valide por canal oficial já conhecido.'
  };
}

export function previewTransaction({to,data}){
  const contract=String(to||'').toLowerCase();
  const calldata=String(data||'').toLowerCase();
  const unknown = reason => ({functionName:'unknown',risk:'danger',reason,recipient:null,amount:null,simulation:null});
  if (!addressPattern.test(contract) || contract !== demoToken) return unknown('unknown contract');
  if (!/^0x[0-9a-f]{8}0{24}[0-9a-f]{104}$/.test(calldata)) return unknown('unknown or malformed call');
  const selector = calldata.slice(2,10);
  const functionName = {a9059cbb:'transfer','095ea7b3':'approve'}[selector];
  if (!functionName) return unknown('unknown function');
  const recipient = '0x'+calldata.slice(34,74);
  if (recipient === '0x'+'0'.repeat(40)) return unknown('zero destination');
  const amount = BigInt('0x'+calldata.slice(74,138));
  const approval = functionName === 'approve';
  const unlimited = approval && amount === maxUint;
  const insufficient = !approval && amount > walletBalance;
  const recognized = recipient === demoRecipient;
  const risk = unlimited ? 'danger' : approval || insufficient || !recognized ? 'attention' : 'low';
  const reason = unlimited ? 'unlimited approval' : approval ? 'token allowance' : insufficient ? 'insufficient balance' :
    !recognized ? 'unrecognized recipient' : 'token transfer';
  const after = approval || insufficient ? walletBalance : walletBalance - amount;
  return {functionName,risk,reason,recipient,amount:amount.toString(),displayAmount:formatUnits(amount),
    sourceId:'abi-demo:' + contract, simulation:{ rejected:insufficient,
      balance:{before:formatUnits(walletBalance),after:formatUnits(after)},
      approval:{before:formatUnits(previousApproval),after:formatUnits(approval ? amount : previousApproval)} }};
}

const encode = (selector, value) => '0x'+selector+demoRecipient.slice(2).padStart(64,'0')+value.toString(16).padStart(64,'0');
export const transactionExamples = Object.freeze({
  transfer:{to:demoToken,data:encode('a9059cbb', 12_500_000n)},
  unlimited:{to:demoToken,data:encode('095ea7b3', maxUint)},
  unknown:{to:'0x'+'9'.repeat(40),data:encode('a9059cbb', scale)}
});
