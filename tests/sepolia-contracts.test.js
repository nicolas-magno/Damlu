import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ganache from 'ganache';
import { BrowserProvider, ContractFactory, id } from 'ethers';

test('contract oracle records one UTC value per day and custody redemption is idempotent', async t => {
  const rpc = ganache.provider({ logging: { quiet: true }, wallet: { totalAccounts: 3 } });
  t.after(() => rpc.disconnect());
  const provider = new BrowserProvider(rpc, undefined, { cacheTimeout: -1 });
  const [owner, holder, operator] = await Promise.all([0, 1, 2].map(index => provider.getSigner(index)));
  async function deploy(name) {
    const { abi, bytecode } = JSON.parse(await readFile(new URL('../artifacts/' + name + '.json', import.meta.url), 'utf8'));
    const contract = await new ContractFactory(abi, bytecode, owner).deploy();
    return contract.waitForDeployment();
  }
  const oracle = await deploy('DamluShareOracle');
  const today = Math.floor((await provider.getBlock('latest')).timestamp / 86400);
  await assert.rejects(oracle.connect(holder).publish.staticCall(today, 5000), /Unauthorized/);
  await assert.rejects(oracle.publish.staticCall(today - 1, 5000), /InvalidDailyValue/);
  await (await oracle.publish(today, 5000)).wait();
  assert.equal(await oracle.valueByDay(today), 5000n);
  await assert.rejects(oracle.publish.staticCall(today, 5001), /InvalidDailyValue/);

  const shares = await deploy('DamluShares');
  await (await shares.setApproved(holder.address, true)).wait();
  await (await shares.setIssuer(operator.address, true)).wait();
  await (await shares.mintOnce(id('mint:001'), holder.address, 9)).wait();
  const operation = id('redeem:001');
  await assert.rejects(shares.connect(operator).redeemOnce.staticCall(operation, holder.address, 4), /Unauthorized/);
  await (await shares.setRedemptionOperator(holder.address, operator.address)).wait();
  const tx = await (await shares.connect(operator).redeemOnce(operation, holder.address, 4)).wait();
  assert.equal(await shares.balanceOf(holder.address), 5n);
  assert.equal(await shares.totalSupply(), 5n);
  assert.ok(tx.logs.some(log => log.fragment?.name === 'RedemptionProcessed'));
  await assert.rejects(shares.connect(operator).redeemOnce.staticCall(operation, holder.address, 4), /AlreadyIssued/);
  await (await shares.connect(holder).redeem(1)).wait();
  assert.equal(await shares.totalSupply(), 4n);
});
