export function pixTimer(elapsedMs) {
  const seconds = Math.floor(Math.max(0, elapsedMs) / 1000);
  const minutes = String(Math.floor(seconds / 60)).padStart(2, '0');
  const remainder = String(seconds % 60).padStart(2, '0');
  const met = elapsedMs < 60_000;
  return { text: minutes + ':' + remainder, tone: met ? 'green' : elapsedMs <= 90_000 ? 'yellow' : 'red', met };
}

export function pixRedemptionDays(confirmedAt, now = Date.now()) {
  const day = 86_400_000;
  return Math.max(0, Math.ceil((Date.parse(confirmedAt) + 30 * day - now) / day));
}

export function pixIssuancePayload({ id, walletId, shares, amountCents }) {
  return JSON.stringify({ action: 'DEMO_ISSUE', orderId: id, walletId, shares, amountCents });
}
