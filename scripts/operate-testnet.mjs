import { resolve } from 'node:path';
import { Contract, Wallet, id } from 'ethers';
import { explorerTx, SEPOLIA, sepoliaProvider, testnetEnvironment } from '../server/sepolia-payment.mjs';
import { readJson, transactionJournal, writeJson } from './sepolia-journal.mjs';

const root = resolve(import.meta.dirname, '..');
const file = resolve(root, 'dist/fixtures/sepolia-deployments.json');
const get = await testnetEnvironment();
const deployment = await readJson(file);
const publishOnly = process.argv[2] === 'publish-price';
const rpc = get('TESTNET_RPC_URL');
const key = get('TESTNET_DEPLOYER_PRIVATE_KEY');
if (!rpc || !key || BigInt(get('TESTNET_CHAIN_ID') || '0') !== SEPOLIA || deployment.chainId !== Number(SEPOLIA)) {
  throw new Error('Configure Sepolia e execute npm run deploy:testnet.');
}
const provider = sepoliaProvider(rpc);
if ((await provider.getNetwork()).chainId !== SEPOLIA) throw new Error('RPC fora da Sepolia.');
const operator = new Wallet(key, provider);
const marketAddress = deployment.contracts.DamluMarket.address;
const execute = await transactionJournal(resolve(root, 'data/.sepolia-operations-' + marketAddress + '.json'), provider);
const contract = async name => new Contract(deployment.contracts[name].address,
  (await readJson(resolve(root, 'artifacts', name + '.json'))).abi, operator);
const market = await contract('DamluMarket');
const shares = await contract('DamluShares');
const oracle = await contract('DamluShareOracle');
const operations = deployment.operations ??= {};

async function record(name, signer, request, expectedStatus = 1) {
  const receipt = await execute(name, signer, request, expectedStatus);
  operations[name] = { txHash: receipt.hash, blockNumber: receipt.blockNumber, status: receipt.status, explorerUrl: explorerTx(receipt.hash) };
  await writeJson(file, deployment);
  return receipt;
}

const price = BigInt(process.argv[publishOnly ? 3 : 2] || '5000');
const day = Math.floor((await provider.getBlock('latest')).timestamp / 86400);
if (await oracle.valueByDay(day) === 0n || operations['oracle-' + day]) {
  await record('oracle-' + day, operator, () => oracle.publish.populateTransaction(day, price));
}
if (publishOnly) process.exit(0);

const buyerKey = get('TESTNET_DEMO_BUYER_PRIVATE_KEY');
if (!buyerKey) throw new Error('Configure TESTNET_DEMO_BUYER_PRIVATE_KEY com ETH de teste para registrar o roteiro de mercado.');
const buyer = new Wallet(buyerKey, provider);
const attestor = get('TESTNET_ATTESTOR_PRIVATE_KEY') ? new Wallet(get('TESTNET_ATTESTOR_PRIVATE_KEY'), provider) : operator;
if (buyer.address === operator.address) throw new Error('Comprador e operador precisam ser carteiras de teste distintas.');
if ((await market.attestor()) !== attestor.address) {
  await record('set-attestor', operator, () => market.setAttestor.populateTransaction(attestor.address));
}
const validity = async () => (await provider.getBlock('latest')).timestamp + 3600;
const brl = 0, eur = 1;
const blocked = '0x000000000000000000000000000000000000dEaD';
await record('approve-shares', operator, () => shares.setApproved.populateTransaction(buyer.address, true));
await record('mintOnce', operator, () => shares.mintOnce.populateTransaction(id('damlu-sepolia-demo-v1'), operator.address, 50));
await record('shares-transfer', operator, () => shares.transfer.populateTransaction(buyer.address, 5));
await record('approve-market-buyer', operator, () => market.setWallet.populateTransaction(buyer.address, true, 1, 0, 0, 100000));
await record('attest-eur', attestor, async () => market.attest.populateTransaction(eur, 500, await validity(), id('synthetic-eur')));
await record('attest-brl', attestor, async () => market.attest.populateTransaction(brl, 50000, await validity(), id('synthetic-brl')));
await record('mint-market-eur', operator, () => market.mint.populateTransaction(eur, operator.address, 50));
await record('mint-market-brl', operator, () => market.mint.populateTransaction(brl, buyer.address, 20000));
await record('approved-p2p', operator, () => market.transfer.populateTransaction(eur, buyer.address, 5));
await record('record-blocked', operator, async () => {
  try {
    await market.transfer.staticCall(eur, blocked, 1);
  } catch (error) {
    if (error.revert?.name === 'NotApproved') {
      return market.transfer.populateTransaction(eur, blocked, 1, { gasLimit: 120000 });
    }
    throw error;
  }
  throw new Error('Destino de teste não foi bloqueado.');
}, 0);
const offerReceipt = await record('open-offer', operator, async () =>
  market.openOffer.populateTransaction(eur, 20, 510, (await provider.getBlock('latest')).timestamp + 86400));
const eventId = (receipt, name) => receipt.logs.map(log => market.interface.parseLog(log)).find(event => event?.name === name).args[0];
const bidReceipt = await record('place-bid', buyer, () =>
  market.connect(buyer).placeBid.populateTransaction(eventId(offerReceipt, 'OfferOpened'), 506));
await record('acceptBid', operator, () => market.acceptBid.populateTransaction(eventId(bidReceipt, 'BidPlaced')));
await record('custody-auto-pause', attestor, async () => market.attest.populateTransaction(eur, 1, await validity(), id('synthetic-custody-divergence')));
if (!(await market.mintPaused(eur))) throw new Error('A emissão deve estar pausada.');
