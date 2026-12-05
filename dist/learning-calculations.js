import { simulate, FEE_SCHEDULE } from "./domain.js";

export const numericTopics = ["cota", "risk", "budget"];
export function gradePrediction(topic, prediction, answer) {
  if (String(prediction).trim() === "" || !Number.isFinite(Number(prediction))) return null;
  return topic === "cota" ? Number.isSafeInteger(Number(prediction)) && Number(prediction) === answer
    : Math.abs(Number(prediction) - answer) < .005;
}
export function learningCalculation(topic, values) {
  const { amount, quote, expense, change, waive } = values;
  if (topic === "cota") {
    if (!Number.isFinite(amount) || amount < 500 || amount > 20000 || ![450, 500, 550, 600].includes(quote)) throw RangeError("input");
    const result = simulate(amount, quote, waive === true);
    return { answer: result.shares, result, key: `cota-${amount}-${quote}-${Boolean(waive)}`, unit: "shares", fees: FEE_SCHEDULE };
  }
  if (topic === "budget") {
    if (!Number.isFinite(amount) || amount < 10 || amount > 1000 || !Number.isFinite(expense) || expense < 0 || expense > 1500) throw RangeError("input");
    return { answer: Math.round(amount * 100 - expense * 100) / 100, key: `budget-${amount}-${expense}`, unit: "BRL" };
  }
  if (topic === "risk") {
    if (![450, 500, 550, 600].includes(quote) || !Number.isFinite(change) || change < -30 || change > 30) throw RangeError("input");
    const dollars = 100 * (1 + change / 100);
    return { answer: Math.round(dollars * quote) / 100, dollars, opening: 500, key: `risk-${quote}-${change}`, unit: "BRL" };
  }
  throw RangeError("topic");
}
