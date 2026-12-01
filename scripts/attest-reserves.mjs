import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {Wallet,Contract,getAddress,id} from 'ethers';
import {explorerTx,loadDeployments,sepoliaProvider,testnetEnvironment} from '../server/sepolia-payment.mjs';
import {publishReserveSnapshot} from '../server/reserve-attestor.mjs';
import {readJson,transactionJournal,writeJson} from './sepolia-journal.mjs';

const root=resolve(import.meta.dirname,'..');
const get=await testnetEnvironment();
const chainId=Number(get('TESTNET_CHAIN_ID'));
const address=get('TESTNET_MARKET_CONTRACT') || (await loadDeployments()).contracts?.DamluMarket?.address;
const key=get('TESTNET_ATTESTOR_PRIVATE_KEY');
if(chainId!==11155111||!address||!key||!get('TESTNET_RPC_URL'))throw new Error('Configure Sepolia, TESTNET_MARKET_CONTRACT e TESTNET_ATTESTOR_PRIVATE_KEY localmente no .env.');
const file=process.argv[2];
if(!file)throw new Error('Informe o caminho do JSON de custódia simulada: npm run attest:reserves -- data/reserves.json');
const snapshot=JSON.parse(readFileSync(resolve(root,file),'utf8'));
const provider=sepoliaProvider(get('TESTNET_RPC_URL'));
if(Number((await provider.getNetwork()).chainId)!==chainId)throw new Error('RPC não corresponde à Sepolia.');
const signer=new Wallet(key,provider);
const artifact=JSON.parse(readFileSync(resolve(root,'artifacts/DamluMarket.json'),'utf8'));
const contract=new Contract(getAddress(address),artifact.abi,signer);
if((await contract.attestor())!==signer.address)throw new Error('A carteira configurada não é o atestador do contrato.');
const manifestPath=resolve(root,'dist/fixtures/sepolia-deployments.json');
const deployment=await readJson(manifestPath,{chainId,fictional:true,contracts:{},operations:{}});
if (deployment.chainId!==chainId) throw new Error('Manifesto de rede inválido.');
const {validUntil,assets}=snapshot;
const normalizedAddress=getAddress(address);
const snapshotId=id(JSON.stringify({chainId,contractAddress:normalizedAddress,validUntil,assets:[...(assets ?? [])].sort((a,b)=>a.asset-b.asset)}));
const snapshots=deployment.reserveSnapshots ??= {};
if (!snapshots[snapshotId]) {
  const run=await transactionJournal(resolve(root,'data/.sepolia-attest-'+normalizedAddress+'.json'),provider);
  const results=await publishReserveSnapshot(contract,snapshot,{chainId,contractAddress:address,
    confirm(item,validUntil,sourceHash) {
      return run(sourceHash+'-'+item.asset,signer,()=>contract.attest.populateTransaction(item.asset,item.custodyUnits,validUntil,sourceHash));
    }});
  snapshots[snapshotId]=results.map(item=>({...item,explorerUrl:explorerTx(item.txHash)}));
  await writeJson(manifestPath,deployment);
}
console.log(JSON.stringify(snapshots[snapshotId],null,2));
