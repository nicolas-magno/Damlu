import { readFileSync, writeFileSync } from 'node:fs';
import {resolve} from 'node:path';
import {generateKeyPairSync,createPrivateKey,createPublicKey,sign} from 'node:crypto';

const root=resolve(import.meta.dirname,'..');
const envPath=resolve(root,'.env');
let env='';
try { env=readFileSync(envPath,'utf8'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
const setting = name => process.env[name] ?? env.split(/\r?\n/).find(line => line.startsWith(name+'='))?.slice(name.length+1).trim().replace(/^['"]|['"]$/g,'');

let key=setting('TRUST_SIGNING_KEY_PKCS8_BASE64');
if(!key){
  const generated=generateKeyPairSync('ed25519');
  key=generated.privateKey.export({format:'der',type:'pkcs8'}).toString('base64');
  env=env.replace(/^TRUST_SIGNING_KEY_PKCS8_BASE64=.*(?:\r?\n|$)/m,'');
  env+=`\nTRUST_SIGNING_KEY_PKCS8_BASE64=${key}\n`;
  writeFileSync(envPath,env,{mode:0o600});
}
const privateKey=createPrivateKey({key:Buffer.from(key,'base64'),format:'der',type:'pkcs8'});
const publicKey=createPublicKey(privateKey).export({format:'jwk'});
const chainAddresses = [
  ['TESTNET_OPERATOR_ADDRESS','operator'],
  ['TESTNET_SHARES_CONTRACT','shares'],
  ['TESTNET_MARKET_CONTRACT','market'],
  ['TESTNET_ORACLE_CONTRACT','oracle']
].flatMap(([name, role]) => {
  const address = setting(name);
  if (!address) return [];
  if (!/^0x[0-9a-f]{40}$/i.test(address) || /^0x0+$/i.test(address)) throw new Error('Endereço inválido em '+name);
  return [{address:address.toLowerCase(),chainId:11155111,role}];
});
const payload={
  version:'local-demo-v2',issuedAt:new Date().toISOString(),expiresAt:'2027-12-31T23:59:59Z',
  identifiers:['demo.damlu.local','demo-001',...new Set(chainAddresses.map(entry=>entry.address))],
  chainAddresses
};
const signature=sign(null,Buffer.from(JSON.stringify(payload)),privateKey).toString('base64url');
writeFileSync(resolve(root,'dist/fixtures/registro-assinado.json'),JSON.stringify({algorithm:'Ed25519',publicKey,payload,signature},null,2)+'\n');
writeFileSync(resolve(root,'dist/trust-key.js'),'// Public Ed25519 trust anchor. Published separately from the registry.\nexport const registryKey = Object.freeze('+JSON.stringify(publicKey)+');\n');
console.log('Signed local registry generated.');
