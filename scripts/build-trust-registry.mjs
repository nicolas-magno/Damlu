import { readFileSync, writeFileSync } from 'node:fs';
import {resolve} from 'node:path';
import {generateKeyPairSync,createPrivateKey,createPublicKey,sign} from 'node:crypto';
import {parseArgs} from 'node:util';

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
const demoPayload={
  version:'local-demo-v2',issuedAt:new Date().toISOString(),expiresAt:'2027-12-31T23:59:59Z',
  identifiers:['demo.damlu.local','demo-001',...new Set(chainAddresses.map(entry=>entry.address))],
  chainAddresses
};
const {values:{'official-addresses':manifestPath}}=parseArgs({options:{'official-addresses':{type:'string'}}});
function officialPayload(path){
  const input=JSON.parse(readFileSync(path,'utf8'));
  const validDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(value)&&
    Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value.replace('Z','.000Z');
  if(typeof input.version!=='string'||!input.version.trim()||!validDate(input.issuedAt)||
      !validDate(input.expiresAt)||input.issuedAt>=input.expiresAt||
      !Array.isArray(input.addresses)||!input.addresses.length)throw Error('Manifesto de endereços inválido.');
  const seen=new Set();
  const officialAddresses=input.addresses.map((entry,index)=>{
    const {address,chainId,purpose,source}=entry??{};
    const url=typeof source==='string'?URL.parse(source):null;
    if(typeof address!=='string'||!/^0x[0-9a-f]{40}$/i.test(address)||/^0x0{40}$/i.test(address)||
        !Number.isSafeInteger(chainId)||chainId<1||typeof purpose!=='string'||!purpose.trim()||
        url?.protocol!=='https:'||url.username||url.password)throw Error(`Endereço ${index+1} inválido.`);
    const normalized=address.toLowerCase();
    const identity=`${chainId}:${normalized}`;
    if(seen.has(identity))throw Error(`Endereço ${index+1} duplicado.`);
    seen.add(identity);
    return {address:normalized,chainId,purpose:purpose.trim(),source:url.href};
  });
  return {version:input.version.trim(),issuedAt:input.issuedAt,expiresAt:input.expiresAt,identifiers:[],officialAddresses};
}
const payload=manifestPath===undefined?demoPayload:officialPayload(manifestPath);
const signature=sign(null,Buffer.from(JSON.stringify(payload)),privateKey).toString('base64url');
writeFileSync(resolve(root,'dist/fixtures/registro-assinado.json'),JSON.stringify({algorithm:'Ed25519',publicKey,payload,signature},null,2)+'\n');
writeFileSync(resolve(root,'dist/trust-key.js'),'// Public Ed25519 trust anchor. Published separately from the registry.\nexport const registryKey = Object.freeze('+JSON.stringify(publicKey)+');\n');
console.log('Signed local registry generated.');
