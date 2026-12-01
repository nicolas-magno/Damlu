import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { id } from 'ethers';
import { planDailyAuthorization, verifyBridgeReceipt } from '../dist/demo-wallet.js';
import { reconcileShareEvents, verifyShares } from '../dist/sepolia-client.js';

const wallet = '0x' + '1'.repeat(40);
const buyer = '0x' + '2'.repeat(40);
const contract = '0x' + '3'.repeat(40);
const hash = n => '0x' + String(n).repeat(64);
const word = value => '0x' + value.replace(/^0x/, '').padStart(64, '0');

test('reconciles exact units, duplicate logs, self transfers and custody blocks', () => {
  const events = [
    { txHash: hash(1), logIndex: 0, amount: '9007199254740993', to: wallet },
    { txHash: hash(2), logIndex: 1, amount: '5', from: wallet, to: buyer },
    { txHash: hash(3), logIndex: 1, amount: '2', from: wallet },
    { txHash: hash(4), logIndex: 0, amount: '20', from: wallet, to: wallet },
    { txHash: hash(5), logIndex: 0, amount: '0', type: 'blocked' }
  ];
  const expected = '9007199254740986';
  assert.deepEqual(reconcileShareEvents(wallet, [...events, events[1]], BigInt(expected)),
    { balance: expected, indexedBalance: expected, matches: true });
  assert.equal(reconcileShareEvents(wallet, events, 2n).matches, false);
});

test('cached indexer uses a finalized block for logs and balance, then indexes only new blocks', async t => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (String(url).startsWith('./fixtures/')) return Response.json({
      chainId: 11155111, contracts: { DamluShares: { address: contract, blockNumber: 100 } }
    });
    const { method, params } = JSON.parse(options.body);
    let result;
    if (method === 'eth_chainId') result = '0xaa36a7';
    if (method === 'eth_getBlockByNumber') {
      const number = params[0] === 'finalized' ? tip : Number(params[0]);
      result = { hash: hash(number === 100 ? 6 : 7), number: '0x' + number.toString(16) };
    }
    if (method === 'eth_call') {
      assert.equal(Number(params[1]), tip);
      result = tip === 100 ? '0x9' : '0x6';
    }
    if (method === 'eth_getLogs') {
      const [filter] = params;
      ranges.push([Number(filter.fromBlock), Number(filter.toBlock)]);
      const issue = filter.topics[0] === id('SharesIssued(bytes32,address,uint256)');
      const redeem = filter.topics[0] === id('SharesRedeemed(address,uint256)');
      result = issue && tip === 100 ? [{ transactionHash: hash(1), logIndex: '0x0', blockNumber: '0x64',
        topics: [filter.topics[0], hash(8), word(wallet)], data: '0x9' }]
        : redeem && tip === 101 ? [{ transactionHash: hash(2), logIndex: '0x0', blockNumber: '0x65',
          topics: [filter.topics[0], word(wallet)], data: '0x3' }] : [];
    }
    return Response.json({ result });
  });
  const ranges = [];
  let tip = 100;
  globalThis.DAMLU_TESTNET = { publicRpcUrl: 'https://rpc.example.test' };
  t.after(() => delete globalThis.DAMLU_TESTNET);
  const first = await verifyShares(wallet);
  assert.equal(first.matches, true);
  assert.deepEqual(first.events.map(event => [event.source, event.network, event.balanceBefore, event.balanceAfter]),
    [[contract, 'Sepolia', '0', '9']]);
  assert.equal(first.events[0].explorerUrl, 'https://sepolia.etherscan.io/tx/' + hash(1));
  assert.equal((await verifyShares(wallet)).matches, true);
  assert.deepEqual(ranges.splice(0), Array(5).fill([100, 100]));
  tip++;
  const updated = await verifyShares(wallet);
  assert.equal(updated.indexedBalance, '6');
  assert.deepEqual(updated.events.map(event => [event.balanceBefore, event.balanceAfter]), [['0', '9'], ['9', '6']]);
  assert.deepEqual(ranges, Array(5).fill([101, 101]));
});

test('wallet daily policy counts a repeated consent once and starts a fresh UTC allowance', () => {
  const now = Date.parse('2026-12-01T23:59:59Z');
  const first = { operationId: 'first', amountCents: 7500, now };
  const second = { operationId: 'second', amountCents: 3000, now };
  const state = planDailyAuthorization({ limitCents: 10000, used: {} }, first);
  assert.equal(planDailyAuthorization(state, first), state);
  assert.throws(() => planDailyAuthorization(state, { ...first, amountCents: 7000 }), /INVALID_AMOUNT/);
  assert.throws(() => planDailyAuthorization(state, second), /DAILY_LIMIT/);
  assert.deepEqual(Object.keys(planDailyAuthorization(state, { ...second, now: now + 2000 }).used), ['second']);
});

test('bridge rejects balances without a matching receipt and both Sepolia confirmations', () => {
  const order = { status: 'RECEIPT_READY', shares: 2, amountCents: 12345, walletId: 'demo:abc', paymentId: 'pix',
    transactionId: hash(2), receipt: { shares: 2, amountCents: 12345, walletId: 'demo:abc', paymentId: 'pix',
      transactionId: hash(2), confirmedAt: '2026-12-01T15:00:00Z', txHash: hash(2), walletAddress: wallet,
      confirmations: 2, network: 'SEPOLIA', explorerUrl: 'https://sepolia.etherscan.io/tx/' + hash(2) } };
  assert.equal(verifyBridgeReceipt(order), true);
  assert.equal(verifyBridgeReceipt({ ...order, status: 'REQUIRES_REVIEW' }), false);
  assert.equal(verifyBridgeReceipt({ ...order, receipt: { ...order.receipt, confirmations: 1 } }), false);
  assert.equal(verifyBridgeReceipt({ ...order, shares: 3 }), false);
});

test('default HTTP boot answers all five routes via Node when Python and Julia are unavailable', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'damlu-fallback-'));
  const preload = `const send = fetch; globalThis.fetch = (url, options) => {
    if (/localhost|127\\.0\\.0\\.1/.test(url) && /:817[45]/.test(url)) throw new TypeError('offline');
    return send(url, options);
  };`;
  const port = await new Promise((resolve, reject) => {
    const socket = createServer();
    socket.once('error', reject);
    socket.listen(0, '127.0.0.1', () => {
      const { port } = socket.address();
      socket.close(error => error ? reject(error) : resolve(port));
    });
  });
  const child = spawn(process.execPath, ['--import', 'data:text/javascript,' + encodeURIComponent(preload), 'server/server.mjs'], {
    env: { ...process.env, PORT: String(port), DAMLU_DATA_FILE: join(dir, 'db.json'), PIX_WEBHOOK_SECRET: 'fallback-integration-test-secret' },
    stdio: ['ignore', 'pipe', 'inherit']
  });
  t.after(async () => {
    child.kill();
    await rm(dir, { recursive: true, force: true });
  });
  const base = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('server failed to start')), 5000);
    child.once('exit', code => { clearTimeout(timer); reject(new Error('server exit ' + code)); });
    child.stdout.on('data', chunk => {
      const url = String(chunk).match(/http:\/\/127\.0\.0\.1:[1-9]\d*/)?.[0];
      if (url) { clearTimeout(timer); resolve(url); }
    });
  });
  const cases = [
    ['/quant/diversification-mc', { initialBRL: 1000, years: 2, model: 'gbm' }, 'percentiles'],
    ['/quant/portfolio-optimize', { initialBRL: 10200 }, 'usdWeight'],
    ['/quant/regime-hurst', { returns: Array.from({ length: 32 }, (_, i) => Math.sin(i)) }, 'windows'],
    ['/quant/market-stability', { spreadBps: 100, earlyExitBps: 200, shock: .3 }, 'grid'],
    ['/v1/assistant/turn', { screen: 'compliance', question: 'qual a carência?' }, 'claims']
  ];
  async function post(path, payload) {
    return fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  }
  for (const [path, payload, field] of cases) {
    const response = await post(path, payload);
    assert.equal(response.status, 200, path);
    const data = await response.json();
    assert.ok(Object.hasOwn(data, field), path);
    assert.deepEqual(data, await (await post(path, payload)).json());
  }
  assert.equal((await post(cases[0][0], { initialBRL: -1 })).status, 422);
});
