const CHAIN_ID = 11155111n;
const EXPLORER = 'https://sepolia.etherscan.io/tx/';
export const evmAddress = /^0x[0-9a-f]{40}$/i;
export const txHash = /^0x[0-9a-f]{64}$/i;
const word = value => String(value).replace(/^0x/, '').toLowerCase().padStart(64, '0');
const hex = n => '0x' + n.toString(16);

const TOPICS = {
  "marketId": "0x4e384e167cf2abc5b69a068b20d5082f5c6231ee861569cc139857d91246cf10",
  "issued": "0x694f946ff31f0481201eb89aa5c4892b619ed9aedd6150953bdab28170e49853",
  "transferred": "0x99c01cd4f8275976ef33d24514b1694c8a9d5730d92e26996834343e09778e99",
  "redeemed": "0xc064950777109fc27d3ee46c0e316d1aad25e9b115d36ea363e5623fabf0f4fe",
  "approval": "0x19a02e83ad665300626845bfc107021dcb7f61c78681a258480bc5d7145bca55"
};
const SELECTORS = {
  "marketId": "0xf4db413d",
  "marketTransfer": "0xb0017321",
  "balanceOf": "0x70a08231",
  "mintPaused": "0xd1f67d5f",
  "totalSupply": "0x496d9f44",
  "custodyUnits": "0x02eee710",
  "attestationUntil": "0x3e309f9f"
};

let nextId = 0;
async function rpc(method, params) {
  const url = globalThis.DAMLU_TESTNET?.publicRpcUrl;
  if (!url) throw new Error('NO_RPC');
  const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++nextId, method, params }), signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error('RPC');
  const data = await response.json();
  if (data.error || data.result === undefined) throw new Error('RPC');
  return data.result;
}

let manifest;
export async function publicDeployment(name) {
  manifest ??= fetch('./fixtures/sepolia-deployments.json', { signal: AbortSignal.timeout(5000) })
    .then(response => response.ok ? response.json() : null)
    .catch(() => null);
  const data = await manifest;
  const deployment = data?.chainId === Number(CHAIN_ID) && data.contracts?.[name];
  const manual = globalThis.DAMLU_TESTNET?.contracts?.[name];
  return deployment || manual || null;
}

async function chainBlock(tag) {
  const [network, block] = await Promise.all([rpc('eth_chainId', []), rpc('eth_getBlockByNumber', [tag, false])]);
  if (BigInt(network) !== CHAIN_ID || !block) throw new Error('WRONG_NETWORK');
  return block;
}

async function contractUint(contract, selector, arg, block) {
  const value = await rpc('eth_call', [{ to: contract, data: SELECTORS[selector] + word(arg) }, block]);
  return BigInt(value);
}

export function reconcileShareEvents(wallet, events, chainBalance) {
  const own = wallet.toLowerCase();
  const unique = new Map(events.map(event => [event.txHash + ':' + event.logIndex, event]));
  let total = 0n;
  for (const event of unique.values()) {
    const units = BigInt(event.amount);
    if (event.to?.toLowerCase() === own) total += units;
    if (event.from?.toLowerCase() === own) total -= units;
  }
  return { balance: chainBalance.toString(), indexedBalance: total.toString(), matches: total === BigInt(chainBalance) };
}

const lastIndexed = new Map();
const loading = new Map();
const chunkSize = 2000;
const topicAddress = value => '0x' + value.slice(-40);
const transactionLink = value => txHash.test(value) ? EXPLORER + value : null;

async function addressLogs(contract, address, start, end) {
  const wallet = '0x' + word(address);
  const filters = [[TOPICS.issued, null, wallet], [TOPICS.transferred, wallet], [TOPICS.transferred, null, wallet],
    [TOPICS.redeemed, wallet], [TOPICS.approval, wallet]];
  const raw = await Promise.all(filters.map(topics =>
    rpc('eth_getLogs', [{ address: contract, fromBlock: hex(start), toBlock: hex(end), topics }])));
  const unique = new Map(raw.flat().map(event => [event.transactionHash + ':' + event.logIndex, event]));
  return [...unique.values()].map(event => {
    const [signature, first, second] = event.topics;
    const common = { txHash: event.transactionHash, block: Number(event.blockNumber),
      logIndex: Number(event.logIndex), explorerUrl: transactionLink(event.transactionHash) };
    const amount = BigInt(event.data).toString();
    if (signature === TOPICS.issued) return { ...common, type: 'issue', amount, to: topicAddress(second) };
    if (signature === TOPICS.transferred) return { ...common, type: 'transfer', amount, from: topicAddress(first), to: topicAddress(second) };
    if (signature === TOPICS.redeemed) return { ...common, type: 'redeem', amount, from: topicAddress(first) };
    return { ...common, type: amount === '0' ? 'blocked' : 'approved', amount: '0' };
  });
}

async function indexShares(wallet, deployment) {
  const contract = deployment.address;
  const start = Number(deployment.blockNumber);
  if (!evmAddress.test(contract) || !Number.isSafeInteger(start) || start < 0) throw new Error('NOT_DEPLOYED');
  const block = await chainBlock('finalized');
  const tip = Number(block.number);
  if (tip < start) throw new Error('AWAITING_FINALITY');
  const key = contract.toLowerCase() + ':' + wallet;
  let cached = lastIndexed.get(key);
  if (cached && cached.tip !== tip) {
    const previous = await rpc('eth_getBlockByNumber', [hex(cached.tip), false]);
    if (cached.tip > tip || previous?.hash !== cached.hash) cached = null;
  }
  const events = cached ? [...cached.events] : [];
  for (let first = (cached?.tip ?? start - 1) + 1; first <= tip; first += chunkSize) {
    events.push(...await addressLogs(contract, wallet, first, Math.min(tip, first + chunkSize - 1)));
  }
  const balance = await contractUint(contract, 'balanceOf', wallet, block.number);
  const reconciliation = reconcileShareEvents(wallet, events, balance);
  if (reconciliation.matches) {
    lastIndexed.delete(key);
    lastIndexed.set(key, { tip, hash: block.hash, events });
    if (lastIndexed.size > 20) lastIndexed.delete(lastIndexed.keys().next().value);
  } else lastIndexed.delete(key);
  return { contract, block: tip, events: [...events].sort((a, b) => b.block - a.block || b.logIndex - a.logIndex), ...reconciliation };
}

export async function verifyShares(address) {
  if (!evmAddress.test(address)) throw new Error('INVALID_ADDRESS');
  const wallet = address.toLowerCase();
  const deployment = await publicDeployment('DamluShares');
  if (!deployment) throw new Error('NOT_DEPLOYED');
  if (!loading.has(wallet)) loading.set(wallet, indexShares(wallet, deployment).finally(() => loading.delete(wallet)));
  return loading.get(wallet);
}

export async function readMarketReserve(asset) {
  const market = await publicDeployment('DamluMarket');
  if (!market || !evmAddress.test(market.address)) throw new Error('NOT_DEPLOYED');
  const block = await chainBlock('latest');
  const [paused, supply, custody, validUntil] = await Promise.all(['mintPaused', 'totalSupply', 'custodyUnits', 'attestationUntil']
    .map(selector => contractUint(market.address, selector, hex(asset), block.number)));
  return { paused: paused !== 0n || custody < supply || validUntil <= BigInt(block.timestamp),
    supply: supply.toString(), custody: custody.toString(), validUntil: Number(validUntil), block: Number(block.number) };
}

export async function sendMarketTransfer({ asset, destination, quantity }, ethereum = globalThis.ethereum) {
  if (!ethereum) throw new Error('NO_WALLET');
  if (!evmAddress.test(destination) || ![1, 2, 3].includes(asset) || !Number.isSafeInteger(quantity) || quantity < 1) {
    throw new Error('INVALID_TRANSFER');
  }
  const market = await publicDeployment('DamluMarket');
  if (!market || !evmAddress.test(market.address)) throw new Error('NOT_DEPLOYED');
  const request = (method, params) => ethereum.request({ method, params });
  const [account] = await request('eth_requestAccounts', []);
  if (!evmAddress.test(account)) throw new Error('NO_WALLET');
  if (BigInt(await request('eth_chainId', [])) !== CHAIN_ID) {
    await request('wallet_switchEthereumChain', [{ chainId: hex(CHAIN_ID) }]);
  }
  if (BigInt(await request('eth_chainId', [])) !== CHAIN_ID) throw new Error('WRONG_NETWORK');
  const marketId = await request('eth_call', [{ to: market.address, data: SELECTORS.marketId }, 'latest']);
  if (marketId !== TOPICS.marketId) throw new Error('NOT_DEPLOYED');
  const transaction = { from: account, to: market.address,
    data: SELECTORS.marketTransfer + word(hex(asset)) + word(destination) + word(hex(quantity)) };
  try {
    // The same permission rules run on the contract when the signed transfer is mined.
    await request('eth_call', [transaction, 'latest']);
  } catch {
    throw new Error('TRANSFER_BLOCKED');
  }
  const hash = await request('eth_sendTransaction', [transaction]);
  const explorerUrl = transactionLink(hash);
  if (!explorerUrl) throw new Error('RPC');
  return { hash, explorerUrl };
}
