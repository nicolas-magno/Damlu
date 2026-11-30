import { fixtureReturns } from './quant.js';
// Valores do protótipo são inteiros em centavos; taxas são parâmetros fictícios.
export const FEE_SCHEDULE = Object.freeze({ iofBps: 100, spreadBps: 200, structureFeeUSDCents: 1000, sharePriceUSDCents: 1000, version: 'demo-1' });

export function simulate(amountBRL, quoteCents = 500, waiveFixedFee = false) {
  const feeCents = waiveFixedFee ? 0 : FEE_SCHEDULE.structureFeeUSDCents;
  if (!Number.isFinite(amountBRL) || amountBRL <= 0 || amountBRL > 1e8 || !Number.isInteger(Math.round(amountBRL * 100)) || !Number.isInteger(quoteCents) || quoteCents <= 0) throw new RangeError('invalid simulation input');
  const inputCents = Math.round(amountBRL * 100);
  const iofCents = Math.floor((inputCents * FEE_SCHEDULE.iofBps + 5000) / 10000);
  const afterIofCents = inputCents - iofCents;
  const effectiveQuoteCents = Math.round(quoteCents * (10000 + FEE_SCHEDULE.spreadBps) / 10000);
  const usdBeforeFeeCents = Math.floor(afterIofCents * 100 / effectiveQuoteCents);
  if (usdBeforeFeeCents < feeCents) throw new RangeError('amount below fixed fee');
  const usdForSharesCents = usdBeforeFeeCents - feeCents;
  const shares = Math.floor(usdForSharesCents / FEE_SCHEDULE.sharePriceUSDCents);
  const residualUSDCents = usdForSharesCents - shares * FEE_SCHEDULE.sharePriceUSDCents;
  return { inputBRL: inputCents / 100, quoteBRL: quoteCents / 100, effectiveQuoteBRL: effectiveQuoteCents / 100, iofBRL: iofCents / 100, afterIofBRL: afterIofCents / 100, usdBeforeFee: usdBeforeFeeCents / 100, feeUSD: feeCents / 100, usdForShares: usdForSharesCents / 100, sharePriceUSD: FEE_SCHEDULE.sharePriceUSDCents / 100, shares, residualUSD: residualUSDCents / 100, fictional: true, feeScheduleVersion: waiveFixedFee ? "demo-1-no-fee" : FEE_SCHEDULE.version };
}

const PROFILES = { ana: { name: 'Ana', startShares: 160, seed: 0 }, bruno: { name: 'Bruno', startShares: 260, seed: 1 }, clara: { name: 'Clara', startShares: 90, seed: 2 } };
const months = Array.from({ length: 12 }, (_, i) => { const d = new Date(Date.UTC(2025, 11 + i, 1)); return d.toISOString().slice(0, 7); });
const money = (shares, price, fx) => shares * price * fx / 100;

export function makeStatements() {
  const result = {};
  for (const [id, profile] of Object.entries(PROFILES)) {
    let shares = profile.startShares;
    let cashCents = 0;
    const rates = fixtureReturns(profile.seed);
    const prices = fixtureReturns(profile.seed+8);
    let price = 1000, fx = 500;
    const monthlyFactor = (series,index) => Math.exp(series.slice(21*index,21*(index+1)).reduce((a,b)=>a+b,0));
    result[id] = months.map((period, index) => {
      const p0 = price, f0 = fx;
      // Multiples of 100 USD cents preserve integer BRL cents in this fixture.
      const p1 = price = Math.max(100,100*Math.round(price*monthlyFactor(prices,index)/100));
      const f1 = fx = Math.max(1,Math.round(fx*monthlyFactor(rates,index)));
      const added = index % 3 === 1 ? 4 + profile.seed : 0;
      const removed = index === 7 ? 3 : 0;
      const feeCents = 700 + profile.seed * 200;
      const openingCents = money(shares, p0, f0) + cashCents;
      const assetCents = money(shares, p1 - p0, f0);
      const fxCents = money(shares, p1, f1 - f0);
      const contributionCents = money(added, p1, f1);
      const withdrawalCents = money(removed, p1, f1);
      const closingCents = openingCents + assetCents + fxCents + contributionCents - withdrawalCents - feeCents;
      const prefix = `${id}-${period}`;
      const sources = ['OPEN', 'ASSET', 'FX', 'IN', 'OUT', 'FEE'].map(s => `${prefix}-${s}`);
      const row = { id: prefix, investorId: id, investor: profile.name, period, openingCents, closingCents, openingUSDCents: Math.round(openingCents * 100 / f0), closingUSDCents: Math.round(closingCents * 100 / f1), assetCents, fxCents, contributionCents, withdrawalCents, feeCents, sharesOpening: shares, sharesClosing: shares + added - removed, priceUSDCents: p1, fxCentsPerUSD: f1, sources };
      shares = row.sharesClosing;
      cashCents -= feeCents;
      return row;
    });
  }
  return result;
}

export function answerStatement(rows, question, locale = 'pt') {
  const q = String(question).toLocaleLowerCase(locale === 'en' ? 'en' : 'pt');
  const yearMatch = q.match(/20\d{2}/);
  const relevant = yearMatch ? rows.filter(r => r.period.startsWith(yearMatch[0])) : rows.filter(r => r.period.startsWith('2026'));
  const insufficient = { kind: 'insufficient', text: locale === 'en' ? 'I do not have enough data to answer that from this statement.' : 'Não tenho dados suficientes neste extrato para responder.', sources: [] };
  if (!relevant.length) return insufficient;
  const fmt = n => new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'pt-BR', { style: 'currency', currency: 'BRL' }).format(n / 100);
  const sources = relevant.flatMap(r => r.sources);
  if (/taxa|custo|fee|cost/.test(q)) {
    const total = relevant.reduce((s,r) => s + r.feeCents, 0);
    return { kind: 'fees', text: locale === 'en' ? `Fees in ${relevant.at(-1).period.slice(0,4)}: ${fmt(total)}.` : `Taxas em ${relevant.at(-1).period.slice(0,4)}: ${fmt(total)}.`, valueCents: total, sources: relevant.map(r => r.sources[5]) };
  }
  if (/rendi|rendeu|rendimento|ganh|perd|return|earn|gain|performance/.test(q)) {
    const total = relevant.reduce((s,r) => s + r.assetCents + r.fxCents - r.feeCents, 0);
    return { kind: 'performance', text: locale === 'en' ? `Cash-flow-adjusted change in ${relevant.at(-1).period.slice(0,4)}: ${fmt(total)} (asset + FX − fees).` : `Variação descontados aportes e resgates em ${relevant.at(-1).period.slice(0,4)}: ${fmt(total)} (ativo + câmbio − taxas).`, valueCents: total, sources };
  }
  if (/quanto tenho|saldo|patrim[oô]nio|balance|how much/.test(q)) {
    const latest = relevant.at(-1);
    return { kind: 'balance', text: locale === 'en' ? `Statement balance in ${latest.period}: ${fmt(latest.closingCents)}.` : `Saldo no extrato de ${latest.period}: ${fmt(latest.closingCents)}.`, valueCents: latest.closingCents, sources: latest.sources };
  }
  return insufficient;
}
