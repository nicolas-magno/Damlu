import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { Transaction } from 'ethers';
import { explorerTx } from '../server/sepolia-payment.mjs';

export async function readJson(path, fallback = {}) {
  return JSON.parse(await readFile(path, 'utf8').catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return JSON.stringify(fallback);
  }));
}

export async function writeJson(path, value) {
  await mkdir(dirname(path), { recursive: true });
  const temp = path + '.' + process.pid + '.tmp';
  await writeFile(temp, JSON.stringify(value, null, 2) + '\n', { mode: 0o600 });
  await rename(temp, path);
}

export async function transactionJournal(path, provider) {
  const entries = await readJson(path);
  return async function execute(name, signer, makeRequest, expectedStatus = 1) {
    let entry = entries[name];
    if (!entry) {
      const unsigned = await signer.populateTransaction(await makeRequest());
      const raw = await signer.signTransaction(unsigned);
      const { hash } = Transaction.from(raw);
      entry = entries[name] = { hash, raw };
      await writeJson(path, entries);
    }
    let receipt = await provider.getTransactionReceipt(entry.hash);
    if (!receipt && !(await provider.getTransaction(entry.hash))) {
      try { await provider.broadcastTransaction(entry.raw); } catch (error) {
        if (!(await provider.getTransaction(entry.hash))) throw error;
      }
    }
    receipt = await provider.waitForTransaction(entry.hash, 2, 180_000);
    if (receipt?.status !== expectedStatus) throw new Error(name + ' terminou com status inesperado.');
    entries[name] = { hash: entry.hash, blockNumber: receipt.blockNumber };
    await writeJson(path, entries);
    console.log(name + ' ' + explorerTx(entry.hash));
    return receipt;
  };
}
