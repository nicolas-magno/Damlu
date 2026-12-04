import { readFile } from 'node:fs/promises';
import { createHmac } from 'node:crypto';
import { resolve } from 'node:path';
import { Contract, FetchRequest, JsonRpcProvider, Wallet, getAddress, id } from 'ethers';
import { transactionJournal } from '../scripts/sepolia-journal.mjs';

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

export async function sepoliaAdapterStatus({ env } = {}) {
  const get = env || await testnetEnvironment();
  const deployments = await loadDeployments();
  const deployment = deployments.contracts?.DamluShares;
  const url = get('TESTNET_RPC_URL');
  const address = get('TESTNET_SHARES_CONTRACT') || deployment?.address;
  const firstBlock = Number(get('TESTNET_SHARES_DEPLOYMENT_BLOCK') || deployment?.blockNumber);
  const chainIdRaw = get('TESTNET_CHAIN_ID') || '0';
  const enabled = get('TESTNET_PIX_ENABLED') === 'true';

  if (!url || !address || BigInt(chainIdRaw) !== SEPOLIA) {
    return {
      configured: false,
      state: 'Demonstração local',
      status: 'local_demo',
      network: 'SIMULATED_LOCAL',
      chainId: Number(SEPOLIA),
      origin: 'local-demo:sepolia-adapter',
      reason: !url ? 'RPC Sepolia ausente.' : 'Contrato ou cadeia Sepolia não configurados.',
      nextAction: 'Configure TESTNET_RPC_URL, TESTNET_CHAIN_ID=11155111 e TESTNET_SHARES_CONTRACT para leitura e liquidação em Sepolia.'
    };
  }
  return {
    configured: enabled && Number.isSafeInteger(firstBlock) && firstBlock >= 0 && Boolean(get('TESTNET_PIX_PRIVATE_KEY')) && (get('TESTNET_PIX_WALLET_SEED')?.length ?? 0) >= 32,
    state: enabled ? 'Sepolia configurada' : 'Demonstração local',
    status: enabled ? 'sepolia_ready' : 'local_demo',
    network: enabled ? 'SEPOLIA' : 'SIMULATED_LOCAL',
    chainId: Number(SEPOLIA),
    contractAddress: getAddress(address),
    firstBlock: Number.isSafeInteger(firstBlock) ? firstBlock : null,
    origin: enabled ? 'sepolia:testnet-config' : 'local-demo:sepolia-adapter',
    reason: enabled ? 'Configuração Sepolia pronta para reconciliação.' : 'Liquidação Pix em Sepolia desativada (TESTNET_PIX_ENABLED != true); operando em demonstração local.',
    nextAction: enabled ? 'Execute ou consulte liquidações em Sepolia.' : 'Ative TESTNET_PIX_ENABLED=true com credenciais de teste caso deseje liquidar em Sepolia.'
  };
}

export async function reconcileSepoliaEvidence({
  receipt,
  networkChainId,
  expectedContract,
  iface,
  eventName,
  operationId,
  wallet,
  quantity,
  minConfirmations = 2,
  confirmations
}) {
  if (BigInt(networkChainId ?? 0) !== SEPOLIA) {
    throw Object.assign(new Error('RPC fora da Sepolia.'), { code: 'WRONG_NETWORK' });
  }
  const contractAddress = getAddress(expectedContract);
  const walletAddress = getAddress(wallet);
  if (!receipt || !/^0x[0-9a-f]{64}$/i.test(receipt.hash || '') || receipt.status !== 1) {
    throw Object.assign(new Error('Recibo Sepolia ausente ou falhou.'), { code: 'CONFIRMATION_PENDING' });
  }
  if (receipt.to && getAddress(receipt.to) !== contractAddress) {
    throw Object.assign(new Error('Contrato do recibo diverge da configuração Sepolia.'), { code: 'CONTRACT_MISMATCH' });
  }
  const actualConfirmations = confirmations !== undefined
    ? Number(confirmations)
    : typeof receipt.confirmations === 'function'
      ? Number(await receipt.confirmations())
      : Number(receipt.confirmations ?? 0);
  if (!Number.isFinite(actualConfirmations) || actualConfirmations < minConfirmations) {
    throw Object.assign(new Error('Liquidação Sepolia aguarda confirmações mínimas.'), { code: 'CONFIRMATION_PENDING' });
  }
  const verified = (receipt.logs || []).some(log => {
    if (getAddress(log.address) !== contractAddress) return false;
    const parsed = iface.parseLog(log);
    return parsed?.name === eventName &&
      parsed.args[0] === operationId &&
      getAddress(parsed.args[1]) === walletAddress &&
      BigInt(parsed.args[2]) === BigInt(quantity);
  });
  if (!verified) {
    throw Object.assign(new Error('Evento da ponte diverge da operação Pix.'), { code: 'EVENT_MISMATCH' });
  }
  return {
    reconciled: true,
    network: 'SEPOLIA',
    chainId: Number(SEPOLIA),
    contractAddress,
    txHash: receipt.hash,
    receiptStatus: receipt.status,
    eventName,
    eventVerified: true,
    operationId,
    walletAddress,
    confirmations: actualConfirmations
  };
}

export async function configuredSepoliaSettlement({ journalPath } = {}) {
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
  const resolvedJournal = journalPath || resolve(import.meta.dirname, '../data/.sepolia-pix-' + contractAddress + '.json');
  const execute = await transactionJournal(resolvedJournal, provider);

  async function settle({ walletId, operation, quantity, redeem = false }) {
    const network = await provider.getNetwork();
    if (network.chainId !== SEPOLIA) throw new Error('RPC fora da Sepolia.');
    if (await provider.getCode(contractAddress) === '0x') {
      throw new Error('Contrato DamluShares ausente na rede Sepolia.');
    }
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
        if (!(await shares.approved(wallet))) {
          await execute(`approve:${wallet}`, signer, () => shares.setApproved.populateTransaction(wallet, true), { confirmations: 1, timeoutMs: 22_000 });
        }
        if ((await shares.redemptionOperator(wallet)) !== signer.address) {
          await execute(`operator:${wallet}`, signer, () => shares.setRedemptionOperator.populateTransaction(wallet, signer.address), { confirmations: 1, timeoutMs: 22_000 });
        }
      }
      receipt = await execute(
        `${redeem ? 'redeem' : 'mint'}:${operation}`,
        signer,
        () => redeem ? shares.redeemOnce.populateTransaction(operationId, wallet, quantity) : shares.mintOnce.populateTransaction(operationId, wallet, quantity),
        { confirmations: 2, timeoutMs: 28_000 }
      );
    }
    const reconciled = await reconcileSepoliaEvidence({
      receipt,
      networkChainId: network.chainId,
      expectedContract: contractAddress,
      iface: shares.interface,
      eventName,
      operationId,
      wallet,
      quantity,
      minConfirmations: 2
    });
    const confirmedBlock = await provider.getBlock(receipt.blockNumber);
    return {
      ...reconciled,
      explorerUrl: explorerTx(receipt.hash),
      transactionId: receipt.hash,
      confirmedAt: new Date(confirmedBlock.timestamp * 1000).toISOString(),
      origin: 'sepolia:etherscan',
      modeLabel: 'Sepolia Testnet'
    };
  }
  return { settle, contractAddress };
}
