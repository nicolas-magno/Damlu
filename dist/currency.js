import { FEE_SCHEDULE } from "./domain.js";

const rates = Object.freeze({ BRL: 1, USD: 5, EUR: 5.1, GBP: 6.5 });
export const currencies = Object.freeze(Object.keys(rates));
export const isCurrency = currency => Object.hasOwn(rates, currency);
export const emptyBalances = () => Object.fromEntries(currencies.map(currency => [currency, 0]));
export function convertValue(amount, from, to) {
  return isCurrency(from) && isCurrency(to) && Number.isFinite(amount) ? amount * rates[from] / rates[to] : NaN;
}

const maximum = 100_000_000;
const fixedFeeCents = 100;
const spread = FEE_SCHEDULE.spreadBps / 10000;
const iofRate = FEE_SCHEDULE.iofBps / 10000;

export function quoteConversion({ from, to, amount, rate, side = "debit" }) {
  if (!currencies.includes(from) || !currencies.includes(to) || from === to ||
      !Number.isFinite(rate) || rate <= 0 || !Number.isFinite(amount) || amount < 0.01 || amount > maximum) return null;

  const commercial = rate;
  const afterSpread = commercial * (1 - spread);
  const applyIof = from === "BRL" || to === "BRL";
  const tax = debitCents => applyIof ? Math.round(debitCents * iofRate) : 0;
  const proceeds = debitCents => Math.floor((debitCents - tax(debitCents) - fixedFeeCents) * afterSpread + 1e-8);
  const inputCents = Math.round(amount * 100);
  let debitCents = inputCents;

  if (side === "credit") {
    let low = fixedFeeCents + 1;
    let high = maximum * 100;
    if (proceeds(high) < inputCents) return null;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if (proceeds(middle) >= inputCents) high = middle;
      else low = middle + 1;
    }
    debitCents = low;
  }

  const creditCents = proceeds(debitCents);
  if (creditCents < 1) return null;
  return { from, to, debit: debitCents / 100, credit: creditCents / 100, commercial,
    effective: creditCents / debitCents, target: side === "credit" ? inputCents / 100 : null, iof: tax(debitCents) / 100, fee: fixedFeeCents / 100, applyIof };
}

export function quotePurchaseFunding(total, currency, balances) {
  const missing = Math.round((total - balances[currency]) * 100) / 100;
  if (missing <= 0) return null;
  return quoteConversion({ from: "BRL", to: currency, amount: missing,
    rate: convertValue(1, "BRL", currency), side: "credit" });
}
