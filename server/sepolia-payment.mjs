import { readFile } from 'node:fs/promises';
import { createHmac } from 'node:crypto';
import { Contract, FetchRequest, JsonRpcProvider, Wallet, getAddress, id } from 'ethers';

export const SEPOLIA = 11155111n;
export const explorerTx = hash => 'https://sepolia.etherscan.io/tx/' + hash;

export async function testnetEnvironment() {
  const raw = await readFile(new URL('../.env', import.meta.url), 'utf8').catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return '';
  });
  const values = Object.fromEntries([...raw.matchAll(/^([A-Z][A-Z0-9_]*)=(.*)$/gm)]
    .map(([, key, value]) => [key, value.trim().replace(/^(['"])(.*)\1$/, '$2')]));
  return name => process.env[name] ?? values[name];
}

export function sepoliaProvider(url) {
  const request = new FetchRequest(url);
  request.timeout = 7_000;
  return new JsonRpcProvider(request, Number(SEPOLIA), { pollingInterval: 1800 });
}

export async function loadDeployments() {
  return JSON.parse(await readFile(new URL('../dist/fixtures/sepolia-deployments.json', import.meta.url), 'utf8')
    .catch(error => { if (error.code !== 'ENOENT') throw error; return '{}'; }));
}

export async function configuredSepoliaSettlement() {
  const get = await testnetEnvironment();
  if (get('TESTNET_PIX_ENABLED') !== 'true') return null;
  const deployment = (await loadDeployments()).contracts?.DamluShares;
  const address = get('TESTNET_SHARES_CONTRACT') || deployment?.address;
  const firstBlock = Number(get('TESTNET_SHARES_DEPLOYMENT_BLOCK') || deployment?.blockNumber);
  const secret = get('TESTNET_PIX_WALLET_SEED');
  const key = get('TESTNET_PIX_PRIVATE_KEY');
  const url = get('TESTNET_RPC_URL');
  if (!url || !address || !key || !secret || secret.length < 32 || !Number.isSafeInteger(firstBlock) || firstBlock < 0 ||
      BigInt(get('TESTNET_CHAIN_ID') || '0') !== SEPOLIA) throw new Error('Configuração do Pix Sepolia incompleta.');

  const provider = sepoliaProvider(url);
  const signer = new Wallet(key, provider);
  const artifact = JSON.parse(await readFile(new URL('../artifacts/DamluShares.json', import.meta.url), 'utf8'));
  const contractAddress = getAddress(address);
  const shares = new Contract(contractAddress, artifact.abi, signer);
  const addressFor = walletId => new Wallet('0x' + createHmac('sha256', secret).update(walletId).digest('hex')).address;

  async function settle({ walletId, operation, quantity, redeem = false }) {
    if ((await provider.getNetwork()).chainId !== SEPOLIA) throw new Error('RPC fora da Sepolia.');
    const wallet = addressFor(walletId);
    const operationId = id('pix:' + operation);
    const eventName = redeem ? 'RedemptionProcessed' : 'SharesIssued';
    const done = redeem ? shares.redeemedOperation : shares.mintedOperation;
    const latest = await provider.getBlockNumber();
    let receipt;
    if (await done(operationId)) {
      for (let end = latest; end >= firstBlock; end -= 2000) {
        const logs = await shares.queryFilter(shares.filters[eventName](operationId, wallet), Math.max(firstBlock, end - 1999), end);
        if (logs.length) {
          receipt = await provider.getTransactionReceipt(logs[0].transactionHash);
          break;
        }
      }
    } else {
      if (!redeem) {
        if (!(await shares.approved(wallet))) await (await shares.setApproved(wallet, true)).wait(1, 22_000);
        if ((await shares.redemptionOperator(wallet)) !== signer.address) {
          await (await shares.setRedemptionOperator(wallet, signer.address)).wait(1, 22_000);
        }
      }
      const tx = redeem ? await shares.redeemOnce(operationId, wallet, quantity) :
        await shares.mintOnce(operationId, wallet, quantity);
      receipt = await tx.wait(2, 28_000);
    }
    if (!receipt || receipt.status !== 1 || await receipt.confirmations() < 2) throw new Error('Liquidação Sepolia pendente.');
    const verified = receipt.logs.some(log => {
      if (getAddress(log.address) !== contractAddress) return false;
      const parsed = shares.interface.parseLog(log);
      return parsed?.name === eventName && parsed.args[0] === operationId && parsed.args[1] === wallet &&
        parsed.args[2] === BigInt(quantity);
    });
    if (!verified) throw new Error('Evento da ponte diverge da operação Pix.');
    const confirmedBlock = await provider.getBlock(receipt.blockNumber);
    return { network: 'SEPOLIA', txHash: receipt.hash, explorerUrl: explorerTx(receipt.hash), walletAddress: wallet,
      transactionId: receipt.hash, confirmations: await receipt.confirmations(), confirmedAt: new Date(confirmedBlock.timestamp * 1000).toISOString() };
  }
  return { settle, contractAddress };
}
