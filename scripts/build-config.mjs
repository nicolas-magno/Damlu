import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root=resolve(import.meta.dirname,'..');
let data='';
try { data=readFileSync(resolve(root,'.env'),'utf8'); } catch {}
const values={};
for(const line of data.split(/\r?\n/)){
  const match=line.match(/^([A-Z][A-Z0-9_]*)=(.*)$/);
  if(match) values[match[1]]=match[2].trim().replace(/^['"]|['"]$/g,'');
}
const publicKey=process.env.VAPI_PUBLIC_KEY ?? values.VAPI_PUBLIC_KEY ?? '';
const assistantId=process.env.VAPI_ASSISTANT_ID ?? values.VAPI_ASSISTANT_ID ?? '';
const config={publicKey,assistantId};
writeFileSync(resolve(root,'dist/config.js'),`window.DAMLU_VAPI = ${JSON.stringify(config)};\n`);
const testnet={chainId:Number(process.env.TESTNET_CHAIN_ID??values.TESTNET_CHAIN_ID??0),operatorAddress:process.env.TESTNET_OPERATOR_ADDRESS??values.TESTNET_OPERATOR_ADDRESS??'',explorerBase:process.env.TESTNET_EXPLORER_BASE_URL??values.TESTNET_EXPLORER_BASE_URL??''};
writeFileSync(resolve(root,'dist/testnet-config.js'),`window.DAMLU_TESTNET = ${JSON.stringify(testnet)};\n`);
console.log(`Client configuration generated (${publicKey?'Vapi key present':'Vapi key absent'}).`);
