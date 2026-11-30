import test from "node:test";
import assert from "node:assert/strict";
import { portfolioTotals, monthlyPerformance, fiscalSummary, cashFlowHistory } from "../dist/features/investor-report.js";

const convert = (value, from, to) => value * { BRL: 1, USD: 5, EUR: 6 }[from] / { BRL: 1, USD: 5, EUR: 6 }[to];
const ledger = [
  { id: "p1", kind: "deposit", amount: 100, currency: "BRL", at: "2026-01-15" },
  { id: "p2", kind: "buy", amount: -10, currency: "USD", at: "2026-01-16" },
  { id: "p3", kind: "fx", amount: -50, currency: "BRL", at: "2026-01-16" },
  { id: "p4", kind: "redeem", amount: 5, currency: "USD", at: "2026-02-18" },
  { id: "p5", kind: "withdrawal", amount: -10, currency: "BRL", at: "2026-02-19" },
  { id: "p6", kind: "fee", amount: 2, currency: "BRL", at: "2026-02-19" },
  { id: "p7", kind: "fx-effect", amount: -3, currency: "BRL", at: "2026-02-28" },
  { id: "p8", kind: "asset-effect", amount: 4, currency: "BRL", at: "2026-02-28" }
];

test("portfolio totals reconcile cash and investments in the display currency", () => {
  const state = { balances: { BRL: 40, USD: 2, EUR: 0 }, positions: [{ currency: "USD", quantity: 5, price: 2 }] };
  assert.deepEqual(portfolioTotals(state, "USD", convert), { cash: 10, invested: 10, total: 20, allocation: { USD: 12, BRL: 8 } });
});

test("statement keeps signed valuation, fees, external flows and source references separate", () => {
  const [jan, feb] = monthlyPerformance(ledger, "BRL", convert);
  assert.equal(jan.contribution, 100);
  assert.equal(jan.asset, 0);
  assert.equal(jan.entries.length, 3);
  assert.equal(feb.withdrawal, -10);
  assert.equal(feb.redemption, -25);
  assert.equal(feb.fee, -2);
  assert.equal(feb.fx, -3);
  assert.equal(feb.asset, 4);
  assert.equal(feb.performance, -1);
  assert.deepEqual(feb.entries.map(entry => entry.id), ["p4", "p5", "p6", "p7", "p8"]);
});

test("cash flow history reverses only portfolio-changing recorded movements", () => {
  const months = monthlyPerformance(ledger, "BRL", convert);
  assert.deepEqual(cashFlowHistory(months, ["2025-12", "2026-01", "2026-02"], 89), [
    { period: "2025-12", total: 0, contributed: 0 },
    { period: "2026-01", total: 100, contributed: 100 },
    { period: "2026-02", total: 89, contributed: 90 }
  ]);
});

test("fiscal positions require a dated year-end snapshot while dividends and withheld tax come from the ledger", () => {
  const movements = [
    ...ledger,
    { id: "d1", kind: "dividend", amount: 3, currency: "USD", at: "2026-04-20" },
    { id: "t1", kind: "withholding-tax", amount: -1, currency: "USD", at: "2026-04-20" },
    { id: "d2", kind: "dividend", amount: 10, currency: "USD", at: "2025-01-20" }
  ];
  const state = { movements, positions: [{ name: "Current only", quantity: 10, currency: "USD", price: 3 }] };
  assert.deepEqual(fiscalSummary(state, 2026, convert), { year: 2026, positions: null, dividends: 15, withholding: 5, entries: [movements[8], movements[9]] });
  const positions = [{ name: "Closing position", quantity: 2, currency: "USD", price: 3 }];
  state.snapshots = [{ at: "2026-12-31", positions }];
  assert.deepEqual(fiscalSummary(state, 2026, convert).positions, [{ ...positions[0], totalBRL: 30 }]);
});

test("exchange costs reconcile the portfolio without treating the conversion as an external flow", () => {
  const [row] = monthlyPerformance([
    { id: "x1", kind: "conversion", currency: "BRL", amount: 0, at: "2026-02-12", from: "BRL", to: "USD", debit: 55, credit: 10 },
    { id: "x2", kind: "buy", currency: "USD", amount: -7, at: "2026-02-13", fee: 1 }
  ], "BRL", convert);
  assert.equal(row.fee, -10);
  assert.equal(row.performance, -10);
  assert.equal(row.fx, 0);
  assert.equal(row.contribution, 0);
});
