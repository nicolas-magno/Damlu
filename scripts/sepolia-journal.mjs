import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { Transaction } from 'ethers';

const explorerTx = hash => 'https://sepolia.etherscan.io/tx/' + hash;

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

export function orderedJournalNames(entries) {
  return Object.keys(entries)
    .filter(name => entries[name] && typeof entries[name] === 'object' && !name.startsWith('_'))
    .sort((a, b) => (entries[a].sequence ?? Number.MAX_SAFE_INTEGER) - (entries[b].sequence ?? Number.MAX_SAFE_INTEGER) || a.localeCompare(b));
}

export async function orderedJournalEntries(path) {
  const entries = await readJson(path);
  return orderedJournalNames(entries).map(name => ({ name, ...entries[name] }));
}

export async function transactionJournal(path, provider) {
  const entries = await readJson(path);
  let nextSequence = orderedJournalNames(entries).reduce(
    (max, name) => Math.max(max, Number(entries[name].sequence) || 0),
    0
  );

  async function execute(name, signer, makeRequest, optionsOrStatus = 1) {
    const opts = typeof optionsOrStatus === 'number' ? { expectedStatus: optionsOrStatus } : (optionsOrStatus || {});
    const { expectedStatus = 1, confirmations = 2, timeoutMs = 180_000, chainId = 11155111n } = opts;
    if (typeof provider.getNetwork === 'function') {
      const network = await provider.getNetwork();
      if (BigInt(network.chainId) !== BigInt(chainId)) {
        throw Object.assign(new Error('RPC fora da rede Sepolia configurada.'), { code: 'WRONG_NETWORK' });
      }
    }
    let entry = entries[name];
    if (!entry) {
      const unsigned = await signer.populateTransaction(await makeRequest());
      const raw = await signer.signTransaction(unsigned);
      const { hash } = Transaction.from(raw);
      entry = entries[name] = {
        sequence: ++nextSequence,
        hash,
        raw,
        state: 'PENDING',
        createdAt: new Date().toISOString()
      };
      await writeJson(path, entries);
    } else if (entry.sequence === undefined) {
      entry.sequence = ++nextSequence;
      await writeJson(path, entries);
    }
    let receipt = await provider.getTransactionReceipt(entry.hash);
    if (!receipt && !(await provider.getTransaction(entry.hash)) && entry.raw) {
      try {
        await provider.broadcastTransaction(entry.raw);
      } catch (error) {
        if (!(await provider.getTransaction(entry.hash))) {
          entry.state = 'CONFIRMATION_PENDING';
          entry.lastError = error.message;
          await writeJson(path, entries);
          throw Object.assign(error, { code: error.code || 'CONFIRMATION_PENDING' });
        }
      }
    }
    try {
      receipt = await provider.waitForTransaction(entry.hash, confirmations, timeoutMs);
    } catch (error) {
      entry.state = 'CONFIRMATION_PENDING';
      entry.lastError = error.message;
      await writeJson(path, entries);
      throw Object.assign(new Error(`${name} aguarda confirmação na rede.`), { code: 'CONFIRMATION_PENDING', cause: error });
    }
    if (!receipt) {
      entry.state = 'CONFIRMATION_PENDING';
      await writeJson(path, entries);
      throw Object.assign(new Error(`${name} sem recibo confirmado até o momento.`), { code: 'CONFIRMATION_PENDING' });
    }
    const actualConfirmations = typeof receipt.confirmations === 'function'
      ? Number(await receipt.confirmations())
      : Number(receipt.confirmations ?? confirmations);
    if (receipt.status !== expectedStatus) {
      throw Object.assign(new Error(name + ' terminou com status inesperado.'), { code: 'UNEXPECTED_RECEIPT_STATUS' });
    }
    if (actualConfirmations < confirmations) {
      entry.state = 'CONFIRMATION_PENDING';
      await writeJson(path, entries);
      throw Object.assign(new Error(`${name} aguarda ${confirmations} confirmações.`), { code: 'CONFIRMATION_PENDING' });
    }
    entries[name] = {
      sequence: entry.sequence,
      hash: entry.hash,
      blockNumber: receipt.blockNumber,
      status: receipt.status,
      confirmations: actualConfirmations,
      state: 'CONFIRMED',
      confirmedAt: new Date().toISOString()
    };
    await writeJson(path, entries);
    console.log(name + ' ' + explorerTx(entry.hash));
    return receipt;
  }

  execute.orderedPending = () => orderedJournalNames(entries)
    .filter(name => entries[name].state !== 'CONFIRMED')
    .map(name => ({ name, ...entries[name] }));

  return execute;
}
