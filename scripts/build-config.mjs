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
const contracts = {};
for (const [name, envName] of [['DamluShares', 'SHARES'], ['DamluMarket', 'MARKET']]) {
  const address = process.env['TESTNET_' + envName + '_CONTRACT'] ?? values['TESTNET_' + envName + '_CONTRACT'];
  const blockNumber = Number(process.env['TESTNET_' + envName + '_DEPLOYMENT_BLOCK'] ?? values['TESTNET_' + envName + '_DEPLOYMENT_BLOCK']);
  if (address && (name === 'DamluMarket' || Number.isSafeInteger(blockNumber) && blockNumber >= 0)) {
    contracts[name] = { address, blockNumber: Number.isSafeInteger(blockNumber) ? blockNumber : null };
  }
}
const publicRpcUrl = process.env.TESTNET_PUBLIC_RPC_URL ?? values.TESTNET_PUBLIC_RPC_URL ?? '';
if (publicRpcUrl && new URL(publicRpcUrl).protocol !== 'https:') throw new Error('TESTNET_PUBLIC_RPC_URL deve usar HTTPS.');
const testnet={publicRpcUrl,contracts,chainId:Number(process.env.TESTNET_CHAIN_ID??values.TESTNET_CHAIN_ID??0),operatorAddress:process.env.TESTNET_OPERATOR_ADDRESS??values.TESTNET_OPERATOR_ADDRESS??'',explorerBase:process.env.TESTNET_EXPLORER_BASE_URL??values.TESTNET_EXPLORER_BASE_URL??''};
writeFileSync(resolve(root,'dist/testnet-config.js'),`window.DAMLU_TESTNET = ${JSON.stringify(testnet)};\n`);
console.log(`Client configuration generated (${publicKey?'Vapi key present':'Vapi key absent'}).`);
