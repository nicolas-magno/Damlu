import { resolve } from 'node:path';
import { ContractFactory, Wallet, getAddress } from 'ethers';
import { explorerTx, SEPOLIA, sepoliaProvider, testnetEnvironment } from '../server/sepolia-payment.mjs';
import { readJson, transactionJournal, writeJson } from './sepolia-journal.mjs';

const root = resolve(import.meta.dirname, '..');
const get = await testnetEnvironment();
const rpc = get('TESTNET_RPC_URL');
const key = get('TESTNET_DEPLOYER_PRIVATE_KEY');
if (!rpc || !key || BigInt(get('TESTNET_CHAIN_ID') || '0') !== SEPOLIA) {
  throw new Error('Configure TESTNET_RPC_URL, TESTNET_CHAIN_ID=11155111 e TESTNET_DEPLOYER_PRIVATE_KEY.');
}
const provider = sepoliaProvider(rpc);
if ((await provider.getNetwork()).chainId !== SEPOLIA) throw new Error('RPC fora da Sepolia.');
const signer = new Wallet(key, provider);
const expected = get('TESTNET_OPERATOR_ADDRESS');
if (expected && getAddress(expected) !== signer.address) throw new Error('O implantador não corresponde ao operador configurado.');
const file = resolve(root, 'dist/fixtures/sepolia-deployments.json');
const deployment = await readJson(file, { chainId: Number(SEPOLIA), fictional: true, contracts: {}, operations: {} });
if (deployment.chainId !== Number(SEPOLIA)) throw new Error('Manifesto de rede inválido.');
const journal = await transactionJournal(resolve(root, 'data/.sepolia-deploy-' + signer.address + '.json'), provider);
for (const name of ['DamluShares', 'DamluMarket', 'DamluShareOracle']) {
  const prior = deployment.contracts[name];
  if (prior) {
    if (await provider.getCode(prior.address) === '0x') throw new Error('Contrato sem bytecode: ' + name);
    continue;
  }
  const artifact = await readJson(resolve(root, 'artifacts', name + '.json'));
  const factory = new ContractFactory(artifact.abi, artifact.bytecode, signer);
  const receipt = await journal(name, signer, () => factory.getDeployTransaction());
  deployment.contracts[name] = { address: receipt.contractAddress, blockNumber: receipt.blockNumber,
    deploymentTx: receipt.hash, explorerUrl: explorerTx(receipt.hash), compiler: artifact.compiler };
  await writeJson(file, deployment);
}
