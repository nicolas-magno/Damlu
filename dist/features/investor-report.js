export const monthKey = (date) => String(date ?? "").slice(0, 7);

export function portfolioTotals({ balances, positions }, currency, convert) {
  const allocation = {};
  function allocate(value, from) {
    const amount = convert(Number(value) || 0, from, currency);
    if (amount) allocation[from] = (allocation[from] ?? 0) + amount;
    return amount;
  }
  const cash = Object.entries(balances ?? {}).reduce((sum, [from, value]) => sum + allocate(value, from), 0);
  const invested = (positions ?? []).reduce((sum, position) => sum + allocate(position.quantity * position.price, position.currency), 0);
  return { cash, invested, total: cash + invested, allocation };
}

export function movementFee(movement, currency, convert) {
  if (movement.fee) return convert(Math.abs(movement.fee), movement.feeCurrency || movement.currency, currency);
  if (!["conversion", "fx"].includes(movement.kind) || !movement.from || !movement.to) return 0;
  return Math.max(0, convert(movement.debit, movement.from, currency) - convert(movement.credit, movement.to, currency));
}

export function snapshotsInOrder(snapshots) {
  return [...snapshots].reverse().sort((a, b) => a.at.localeCompare(b.at));
}

export function monthlyPerformance(movements, currency, convert) {
  const periods = new Map();
  for (const movement of movements ?? []) {
    const period = monthKey(movement.at);
    if (!/^\d{4}-\d{2}$/.test(period)) continue;
    if (!periods.has(period)) {
      periods.set(period, { period, asset: 0, fx: 0, fee: 0, contribution: 0, withdrawal: 0, redemption: 0, performance: 0, entries: [] });
    }
    const row = periods.get(period);
    const amount = convert(movement.amount || 0, movement.currency, currency);
    const fee = movementFee(movement, currency, convert);
    row.entries.push(movement);
    row.fee -= fee;
    switch (movement.kind) {
      case "deposit":
      case "issuance":
      case "succession-portability":
      case "succession-redemption":
        row.contribution += Math.abs(amount);
        break;
      case "withdrawal":
        row.withdrawal -= Math.abs(amount);
        break;
      case "sell":
      case "redeem":
      case "redemption":
        row.redemption -= Math.abs(amount);
        break;
      case "asset-effect":
      case "dividend":
        row.asset += amount;
        break;
      case "fx-effect":
        row.fx += amount;
        break;
      case "fee":
      case "withholding-tax":
        row.fee -= Math.abs(amount);
        break;
    }
    row.performance = row.asset + row.fx + row.fee;
  }
  return [...periods.values()].sort((a, b) => a.period.localeCompare(b.period));
}

export function cashFlowHistory(months, periods, currentTotal, snapshots = [], currency, convert) {
  let contributed = 0;
  let total = currentTotal - months.reduce((sum, row) => sum + row.contribution + row.withdrawal + row.performance, 0);
  let cursor = 0;
  let snapshotIndex = 0;
  let lastSnapshot;
  const sorted = snapshotsInOrder(snapshots);
  return periods.map(period => {
    while (cursor < months.length && months[cursor].period <= period) {
      const row = months[cursor++];
      contributed += row.contribution + row.withdrawal;
      total += row.contribution + row.withdrawal + row.performance;
    }
    while (snapshotIndex < sorted.length && monthKey(sorted[snapshotIndex].at) <= period) {
      lastSnapshot = sorted[snapshotIndex++];
    }
    const marked = sorted.length ? (lastSnapshot ? portfolioTotals(lastSnapshot, currency, convert).total : 0) : total;
    return { period, total: marked, contributed };
  });
}

export function fiscalSummary(state, year, convert, now = new Date()) {
  const yearEnd = `${year}-12-31`;
  const snapshots = snapshotsInOrder(state.snapshots ?? []).filter(({ at }) => at.slice(0, 10) <= yearEnd);
  const snapshot = now.toISOString().slice(0, 10) > yearEnd
    ? snapshots.at(-1)
    : snapshots.findLast(({ at }) => at.startsWith(yearEnd));
  const entries = (state.movements ?? []).filter(entry =>
    monthKey(entry.at).startsWith(`${year}-`) && ["dividend", "withholding-tax"].includes(entry.kind));
  const sum = (kind) => entries.filter(entry => entry.kind === kind).reduce((total, entry) =>
    total + convert(Math.abs(entry.amount), entry.currency, "BRL"), 0);
  return {
    year,
    positions: snapshot ? snapshot.positions.map(position => ({
      ...position,
      totalBRL: convert(position.quantity * position.price, position.currency, "BRL")
    })) : null,
    dividends: sum("dividend"),
    withholding: sum("withholding-tax"),
    entries
  };
}
