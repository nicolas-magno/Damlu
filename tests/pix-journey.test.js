import test from 'node:test';
import assert from 'node:assert/strict';
import { pixTimer, pixRedemptionDays, pixIssuancePayload } from '../dist/pix-journey.js';

test('D08 displays mm:ss and changes tone at the timer boundaries', () => {
  assert.deepEqual(pixTimer(0), { text: '00:00', tone: 'green', met: true });
  assert.deepEqual(pixTimer(60_000), { text: '01:00', tone: 'yellow', met: false });
  assert.equal(pixTimer(90_000).tone, 'yellow');
  assert.equal(pixTimer(90_001).tone, 'red');
});

test('D08 calculates remaining lockup days from confirmed issuance', () => {
  const day = 86_400_000;
  const start = '2026-01-01T00:00:00.000Z';
  const acquired = Date.parse(start);
  assert.equal(pixRedemptionDays(start, acquired), 30);
  assert.equal(pixRedemptionDays(start, acquired + 30 * day - 1), 1);
  assert.equal(pixRedemptionDays(start, acquired + 30 * day), 0);
});

test('D08 issuance consent binds the wallet, order, shares and amount', () => {
  const order = { id: 'test-order', walletId: 'test-wallet', shares: 3, amountCents: 500 };
  assert.deepEqual(JSON.parse(pixIssuancePayload(order)), {
    action: 'DEMO_ISSUE', orderId: 'test-order', walletId: 'test-wallet', shares: 3, amountCents: 500
  });
});
