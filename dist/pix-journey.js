export function pixTimer(elapsedMs) {
  const seconds = Math.floor(Math.max(0, elapsedMs) / 1000);
  const minutes = String(Math.floor(seconds / 60)).padStart(2, '0');
  const remainder = String(seconds % 60).padStart(2, '0');
  const met = elapsedMs < 60_000;
  return { text: minutes + ':' + remainder, tone: met ? 'green' : elapsedMs <= 90_000 ? 'yellow' : 'red', met };
}

const day = 86_400_000;

export function pixRedemptionUnlockAt(confirmedAt) {
  return Date.parse(confirmedAt) + 30 * day;
}

export function pixRedemptionDays(confirmedAt, now = Date.now()) {
  return Math.max(0, Math.ceil((pixRedemptionUnlockAt(confirmedAt) - now) / day));
}

export function pixIssuancePayload({ id, walletId, shares, amountCents, kind }) {
  return JSON.stringify({ action: kind === 'deposit' ? 'DEMO_DEPOSIT' : 'DEMO_ISSUE', orderId: id, walletId, shares, amountCents });
}

export function pixProgress(status) {
  if (status === 'RECEIPT_READY') return 3;
  if (status === 'CONFIRMED' || status === 'SUBMITTED' || status === 'FUNDS_CREDITED') return 2;
  if (['PAYMENT_CONFIRMED', 'MINT_PENDING', 'FUNDS_POSTING', 'REQUIRES_REVIEW'].includes(status)) return 1;
  return status === 'PENDING' ? 0 : -1;
}
