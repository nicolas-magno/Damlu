import {registryPublicKey} from './registry-key.js';

const decodeBase64Url=value=>Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));

export async function verifySignedRegistry(registry){
  try{
    if(registry?.algorithm!=='Ed25519'||!registry?.publicKey||!registry?.payload||!registry?.signature)return false;
    if(registry.publicKey.x!==registryPublicKey)return false;
    const issued=Date.parse(registry.payload.issuedAt);
    const expires=Date.parse(registry.payload.expiresAt);
    const now=Date.now();
    if(!(issued<=now && now<expires))return false;
    const key=await crypto.subtle.importKey('jwk',registry.publicKey,{name:'Ed25519'},false,['verify']);
    return await crypto.subtle.verify('Ed25519',key,decodeBase64Url(registry.signature),new TextEncoder().encode(JSON.stringify(registry.payload)));
  }catch{return false}
}

export function checkRegisteredIdentifier(registry,value,{chainId}={}){
  const identifier=String(value||'').trim().toLowerCase();
  if(!identifier||identifier.length>240||/\s/.test(identifier))return {status:'unknown'};
  const payload = registry?.payload;
  if (chainId !== undefined && /^0x[0-9a-f]{40}$/.test(identifier)) {
    const known = payload?.officialAddresses?.some(entry => entry.chainId === chainId && entry.address === identifier);
    return {status:known ? 'known' : 'unknown'};
  }
  return {status:payload?.identifiers?.includes(identifier) ? 'known' : 'unknown'};
}

const demoContract = '0x' + '1'.repeat(40);
const demoRecipient = '2'.repeat(40);
const unit = 10n ** 18n;
const maxUint = 2n ** 256n - 1n;
const call = (selector, amount) =>
  '0x' + selector + demoRecipient.padStart(64,'0') + amount.toString(16).padStart(64,'0');

export const TRANSACTION_EXAMPLES = Object.freeze({
  transfer: Object.freeze({to:demoContract, data:call('a9059cbb',10n*unit)}),
  unlimited: Object.freeze({to:demoContract, data:call('095ea7b3',maxUint)}),
  unknown: Object.freeze({to:'0x'+'9'.repeat(40), data:call('a9059cbb',10n*unit)}),
  limited: Object.freeze({to:demoContract, data:call('095ea7b3',10n*unit)})
});

function formatAmount(amount) {
  const fraction = (amount % unit).toString().padStart(18,'0').replace(/0+$/,'');
  return (amount / unit).toString() + (fraction ? ',' + fraction : '');
}

export function previewTransaction({to,data}) {
  const contract=String(to||'').trim().toLowerCase();
  const calldata=String(data||'').trim().toLowerCase();
  const unknown = reason => ({functionName:'unknown', risk:'danger', reason, recipient:null,
    amount:null, displayAmount:null, simulation:null});
  if(contract!==demoContract) return unknown('unknown_contract');
  const parsed = /^0x(a9059cbb|095ea7b3)0{24}([0-9a-f]{40})([0-9a-f]{64})$/.exec(calldata);
  if(!parsed) return unknown('unknown_call');

  const [,selector,address,word] = parsed;
  const recipient = '0x' + address;
  const amount = BigInt('0x'+word);
  const approve = selector === '095ea7b3';
  const unlimited = approve && amount === maxUint;
  const balance = 100n * unit;
  const invalidRecipient = !approve && /^0+$/.test(address);
  const insufficient = !approve && amount > balance;
  const failed = invalidRecipient || insufficient;
  const reason = unlimited ? 'unlimited' : invalidRecipient ? 'invalid_recipient' : insufficient ? 'insufficient_balance' : approve ? 'allowance' : 'transfer';
  const displayAmount = amount === maxUint ? 'Ilimitado' : formatAmount(amount);
  return {
    functionName:approve ? 'approve' : 'transfer',
    risk:unlimited || failed ? 'danger' : approve ? 'attention' : 'low',
    reason, recipient, amount:amount.toString(), displayAmount,
    simulation: {
      balanceBefore:formatAmount(balance),
      balanceAfter:formatAmount(approve || failed ? balance : balance-amount),
      allowanceBefore:approve ? '0' : null,
      allowanceAfter:approve ? displayAmount : null
    }
  };
}
