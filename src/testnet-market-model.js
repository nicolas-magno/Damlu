export const currencies = ['BRL', 'EUR', 'GBP', 'USD'];
export const sameAddress = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
export const shortAddress = value => `${value.slice(0, 6)}…${value.slice(-4)}`;
export function money(cents) {
  const n = BigInt(cents);
  return `R$ ${(n / 100n).toLocaleString('pt-BR')},${String(n % 100n).padStart(2, '0')}`;
}
export function priceCents(value) {
  const text = String(value).trim().replace(',', '.');
  if (!/^\d+(?:\.\d{1,2})?$/.test(text)) throw Error('Informe um preço em reais, com até duas casas decimais.');
  const [whole, fraction = ''] = text.split('.');
  const cents = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
  if (cents <= 0n) throw Error('O preço deve ser maior que zero.');
  return cents;
}
export function tradeQuote(amount, price, spreadBps, penaltyBps, penaltyUntil, timestamp) {
  const gross = BigInt(amount) * BigInt(price);
  const spread = gross * BigInt(spreadBps) / 10000n;
  const penalty = BigInt(timestamp) < BigInt(penaltyUntil) ? gross * BigInt(penaltyBps) / 10000n : 0n;
  return { gross, spread, penalty, net: gross - spread - penalty };
}
export const offerState = (offer, timestamp) => offer.closed ? 'Encerrada'
  : BigInt(offer.expiresAt) <= BigInt(timestamp) ? 'Expirada' : 'Aberta';
