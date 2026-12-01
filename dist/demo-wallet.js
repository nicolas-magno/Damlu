const databaseName='damlu-demo-wallet-v1';
function openDatabase(){return new Promise((resolve,reject)=>{const request=indexedDB.open(databaseName,1);request.onupgradeneeded=()=>request.result.createObjectStore('keys');request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)})}
function get(db){return new Promise((resolve,reject)=>{const request=db.transaction('keys').objectStore('keys').get('primary');request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)})}
function put(db,pair){return new Promise((resolve,reject)=>{const request=db.transaction('keys','readwrite').objectStore('keys').put(pair,'primary');request.onsuccess=()=>resolve();request.onerror=()=>reject(request.error)})}
export async function localDemoWallet(){
  if(!window.isSecureContext||!crypto?.subtle||!indexedDB)throw new Error('secure browser storage unavailable');
  const db=await openDatabase();
  try{
    let pair=await get(db);
    if(!pair){pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify']);await put(db,pair)}
    const publicKey=await crypto.subtle.exportKey('jwk',pair.publicKey);
    return {publicKey,sign:async payload=>{
      const signature=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},pair.privateKey,new TextEncoder().encode(payload));
      return btoa(String.fromCharCode(...new Uint8Array(signature))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
    }};
  }finally{db.close()}
}

const encoder = new TextEncoder();
const dailyDefault = 100_000_00;
const base64 = value => btoa(String.fromCharCode(...new Uint8Array(value))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unbase64 = value => Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), char => char.charCodeAt(0));
const sha256 = value => crypto.subtle.digest('SHA-256', value);
const recoveryDigest = async value => base64(await sha256(encoder.encode(value)));

function keyFor(walletId) { return 'damlu-wallet-policy:' + walletId; }

function walletPolicy(walletId) {
  const stored = JSON.parse(localStorage.getItem(keyFor(walletId)) || '{}');
  return { ...stored, limitCents: stored.limitCents ?? dailyDefault, used: stored.used ?? {} };
}

function savePolicy(walletId, state) { localStorage.setItem(keyFor(walletId), JSON.stringify(state)); }

export function planDailyAuthorization(policy, { operationId, amountCents, now = Date.now() }) {
  if (!operationId || !Number.isSafeInteger(amountCents) || amountCents < 1) throw new Error('INVALID_AMOUNT');
  const day = new Date(now).toISOString().slice(0, 10);
  const known = Object.hasOwn(policy.used, operationId) && policy.used[operationId];
  if (known) {
    if (known.amountCents !== amountCents) throw new Error('INVALID_AMOUNT');
    return policy;
  }
  const used = Object.fromEntries(Object.entries(policy.used).filter(([, record]) => record.day === day));
  const total = Object.values(used).reduce((sum, record) => sum + record.amountCents, 0);
  if (total + amountCents > policy.limitCents) throw new Error('DAILY_LIMIT');
  return { ...policy, used: { ...used, [operationId]: { day, amountCents } } };
}

export function demoWalletSettings(walletId) {
  const state = walletPolicy(walletId);
  return { limitCents: state.limitCents, passkey: Boolean(state.passkey), guardians: Boolean(state.guardians),
    passkeyAvailable: Boolean(globalThis.PublicKeyCredential && navigator.credentials &&
      !/^\d+\.\d+\.\d+\.\d+$|^\[/.test(location.hostname)) };
}

function lockPolicy(walletId, fn) {
  return navigator.locks ? navigator.locks.request(keyFor(walletId), fn) : fn();
}

export function setWalletDailyLimit(walletId, limitCents) {
  if (!Number.isSafeInteger(limitCents) || limitCents < 10000 || limitCents > dailyDefault) throw new Error('INVALID_LIMIT');
  return lockPolicy(walletId, () => savePolicy(walletId, { ...walletPolicy(walletId), limitCents }));
}

export const simulatedPaymaster = { covered: true, userGasUnits: 0, mode: 'simulation' };

export function verifyBridgeReceipt(order) {
  const receipt = order?.receipt;
  if (order?.status !== 'RECEIPT_READY' || !receipt || order.walletId !== receipt.walletId ||
      order.shares !== receipt.shares || order.amountCents !== receipt.amountCents || receipt.paymentId !== order.paymentId ||
      !order.paymentId || order.transactionId !== receipt.transactionId || !Number.isFinite(Date.parse(receipt.confirmedAt))) return false;
  if (receipt.network === 'SEPOLIA') {
    return /^0x[0-9a-f]{64}$/i.test(receipt.txHash) && /^0x[0-9a-f]{40}$/i.test(receipt.walletAddress) &&
      receipt.transactionId === receipt.txHash && receipt.confirmations >= 2 &&
      receipt.explorerUrl === 'https://sepolia.etherscan.io/tx/' + receipt.txHash;
  }
  return receipt.network === 'SIMULATED_LOCAL' && /^(CASH|SIM)-[0-9a-f]+$/i.test(receipt.transactionId);
}

export async function enrollDemoPasskey(walletId) {
  if (!demoWalletSettings(walletId).passkeyAvailable) throw new Error('PASSKEY_UNAVAILABLE');
  const existing = walletPolicy(walletId);
  if (existing.passkey) throw new Error('PASSKEY_EXISTS');
  const credential = await navigator.credentials.create({ publicKey: {
    challenge: crypto.getRandomValues(new Uint8Array(32)),
    rp: { name: 'Damlu' },
    user: { id: await sha256(encoder.encode(walletId)), name: walletId, displayName: 'Carteira Damlu' },
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
    authenticatorSelection: { userVerification: 'required', residentKey: 'preferred' },
    attestation: 'none', timeout: 60_000
  } });
  const publicKey = credential?.response.getPublicKey?.();
  if (!publicKey || credential.response.getPublicKeyAlgorithm?.() !== -7) throw new Error('PASSKEY_UNAVAILABLE');
  return lockPolicy(walletId, () => {
    const current = walletPolicy(walletId);
    if (current.passkey) throw new Error('PASSKEY_EXISTS');
    savePolicy(walletId, { ...current, passkey: { id: credential.id, publicKey: base64(publicKey) } });
  });
}

function rawSignature(der) {
  if (der[0] !== 0x30 || der[1] !== der.length - 2) throw new Error('PASSKEY_SIGNATURE');
  const raw = new Uint8Array(64);
  let offset = 2;
  for (let component = 0; component < 2; component++) {
    if (der[offset++] !== 2) throw new Error('PASSKEY_SIGNATURE');
    const length = der[offset++];
    let value = der.slice(offset, offset + length);
    if (value.length === 33 && value[0] === 0) value = value.slice(1);
    if (!value.length || value.length > 32) throw new Error('PASSKEY_SIGNATURE');
    raw.set(value, component * 32 + 32 - value.length);
    offset += length;
  }
  if (offset !== der.length) throw new Error('PASSKEY_SIGNATURE');
  return raw;
}

async function passkeyAuthorization(passkey, payload) {
  const nonce = base64(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = await sha256(encoder.encode(nonce + ':' + payload));
  const credential = await navigator.credentials.get({ publicKey: {
    challenge, allowCredentials: [{ type: 'public-key', id: unbase64(passkey.id) }],
    userVerification: 'required', timeout: 60_000
  } });
  if (!credential || credential.id !== passkey.id) throw new Error('PASSKEY_REQUIRED');
  const response = credential.response;
  const data = JSON.parse(new TextDecoder().decode(response.clientDataJSON));
  const auth = new Uint8Array(response.authenticatorData);
  const rpHash = base64(await sha256(encoder.encode(location.hostname)));
  if (data.type !== 'webauthn.get' || data.origin !== location.origin || data.crossOrigin ||
      data.challenge !== base64(challenge) || auth.length < 37 || (auth[32] & 5) !== 5 ||
      base64(auth.slice(0, 32)) !== rpHash) throw new Error('PASSKEY_INVALID');
  const signed = new Uint8Array(auth.length + 32);
  signed.set(auth);
  signed.set(new Uint8Array(await sha256(response.clientDataJSON)), auth.length);
  const key = await crypto.subtle.importKey('spki', unbase64(passkey.publicKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  if (!(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key,
    rawSignature(new Uint8Array(response.signature)), signed))) throw new Error('PASSKEY_INVALID');
}

export async function createGuardianCodes(walletId) {
  const existing = walletPolicy(walletId);
  if (existing.guardians) throw new Error('GUARDIANS_EXIST');
  if (existing.passkey) await passkeyAuthorization(existing.passkey, 'configure-guardians:' + walletId);
  const codes = Array.from({ length: 3 }, () => base64(crypto.getRandomValues(new Uint8Array(18))));
  const guardians = await Promise.all(codes.map(recoveryDigest));
  return lockPolicy(walletId, () => {
    const current = walletPolicy(walletId);
    if (current.guardians) throw new Error('GUARDIANS_EXIST');
    savePolicy(walletId, { ...current, guardians });
    return codes;
  });
}

export async function recoverDemoWallet(walletId, approvals) {
  const candidates = await Promise.all([...new Set(approvals.map(code => code.trim()))].map(recoveryDigest));
  return lockPolicy(walletId, () => {
    const current = walletPolicy(walletId);
    if (!current.guardians || candidates.filter(code => current.guardians.includes(code)).length < 2) throw new Error('GUARDIAN_QUORUM');
    delete current.passkey;
    delete current.guardians;
    savePolicy(walletId, current);
  });
}

export async function authorizeDemoWallet(walletId, payload, limits) {
  const wallet = await localDemoWallet();
  const passkey = walletPolicy(walletId).passkey;
  if (passkey) await passkeyAuthorization(passkey, payload);
  return lockPolicy(walletId, async () => {
    const current = walletPolicy(walletId);
    if (current.passkey?.id !== passkey?.id) throw new Error('PASSKEY_CHANGED');
    const next = limits ? planDailyAuthorization(current, limits) : current;
    const signature = await wallet.sign(payload);
    if (limits) savePolicy(walletId, next);
    return signature;
  });
}
