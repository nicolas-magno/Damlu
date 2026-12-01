import { readFileSync, writeFileSync } from 'node:fs';
import {parseArgs} from 'node:util';
import {resolve} from 'node:path';
import {generateKeyPairSync,createPrivateKey,createPublicKey,sign} from 'node:crypto';

function officialPayload(path) {
  const {version, issuedAt, expiresAt, addresses} = JSON.parse(readFileSync(path,'utf8'));
  const validDate = value => typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value.replace('Z','.000Z');
  if (typeof version !== 'string' || !version.trim() || !validDate(issuedAt) ||
      !validDate(expiresAt) || issuedAt >= expiresAt || !Array.isArray(addresses) || !addresses.length) {
    throw new Error('Informe versão, intervalo UTC válido e endereços no manifesto.');
  }
  const seen = new Set();
  const officialAddresses = addresses.map((entry, index) => {
    const {address, chainId, purpose, source} = entry ?? {};
    const url = typeof source === 'string' ? URL.parse(source) : null;
    if (typeof address !== 'string' || !/^0x[0-9a-f]{40}$/i.test(address) || /^0x0{40}$/i.test(address) ||
        !Number.isSafeInteger(chainId) || chainId < 1 || typeof purpose !== 'string' || !purpose.trim() ||
        url?.protocol !== 'https:' || url.username || url.password) {
      throw new Error(`Registro ${index + 1} requer endereço EVM, chainId, finalidade e fonte HTTPS.`);
    }
    const normalized = address.toLowerCase();
    const identity = chainId + ':' + normalized;
    if (seen.has(identity)) throw new Error(`Registro ${index + 1} duplica um endereço na mesma rede.`);
    seen.add(identity);
    return {address:normalized,chainId,purpose:purpose.trim(),source:url.href};
  });
  // Source ownership and deployment must be checked by the operator before signing.
  return {version:version.trim(),issuedAt,expiresAt,identifiers:[],officialAddresses};
}

const {values:options} = parseArgs({options:{'official-addresses':{type:'string'}}});
const manifest = options['official-addresses'];
const demoPayload = {version:'local-demo-v2',issuedAt:'2026-11-27T00:00:00Z',expiresAt:'2027-12-31T23:59:59Z',
  identifiers:['demo.damlu.local','demo-001',...['1','2','3'].map(d=>'0x'+d.repeat(40))]};
const payload = manifest === undefined ? demoPayload : officialPayload(manifest);

const root=resolve(import.meta.dirname,'..');
const envPath=resolve(root,'.env');
let env;
try { env=readFileSync(envPath,'utf8'); } catch(error) { if(error.code!=='ENOENT') throw error; env=''; }
let key=process.env.TRUST_SIGNING_KEY_PKCS8_BASE64||env.match(/^TRUST_SIGNING_KEY_PKCS8_BASE64=(.+)$/m)?.[1];
if(!key){
  const generated=generateKeyPairSync('ed25519');
  key=generated.privateKey.export({format:'der',type:'pkcs8'}).toString('base64');
  env+=`\nTRUST_SIGNING_KEY_PKCS8_BASE64=${key}\n`;
  writeFileSync(envPath,env,{mode:0o600});
}
const privateKey=createPrivateKey({key:Buffer.from(key,'base64'),format:'der',type:'pkcs8'});
const publicKey=createPublicKey(privateKey).export({format:'jwk'});
const signature=sign(null,Buffer.from(JSON.stringify(payload)),privateKey).toString('base64url');
writeFileSync(resolve(root,'dist/fixtures/registro-assinado.json'),JSON.stringify({algorithm:'Ed25519',publicKey,payload,signature},null,2)+'\n');
writeFileSync(resolve(root,'dist/registry-key.js'), `export const registryPublicKey = ${JSON.stringify(publicKey.x)};\n`);
console.log(manifest === undefined ? 'Signed local registry generated.' : 'Registry signed using the supplied manifest.');
