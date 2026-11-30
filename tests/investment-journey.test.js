import test from "node:test";
import assert from "node:assert/strict";
import * as converter from "../dist/features/simulation.js";
import * as pix from "../dist/pix-journey.js";

test("câmbio deduz IOF e tarifa em reais antes de converter pelo spread", () => {
  assert.equal(typeof converter.quoteConversion, "function");
  const quote = converter.quoteConversion({ from: "BRL", to: "USD", amount: 1000, rate: 0.2 });
  assert.equal(quote.iof, 10);
  assert.equal(quote.fee, 1);
  assert.equal(quote.credit, 193.84);
  assert.equal(quote.debit, 1000);
});

test("câmbio inverso encontra o menor débito que entrega o crédito solicitado", () => {
  assert.equal(typeof converter.quoteConversion, "function");
  const order = { from: "EUR", to: "BRL", amount: 1000, rate: 5.5 };
  const quote = converter.quoteConversion({ ...order, side: "credit" });
  assert.equal(quote.credit, 1000);
  assert.equal(quote.debit, 188.41);
  assert.ok(converter.quoteConversion({ ...order, amount: quote.debit - 0.01 }).credit < 1000);
});

test("câmbio não cria saldo a partir de valor abaixo da tarifa", () => {
  assert.equal(typeof converter.quoteConversion, "function");
  assert.equal(converter.quoteConversion({ from: "USD", to: "EUR", amount: 0.9, rate: 0.91 }), null);
});

test("Pix em revisão mantém o pagamento confirmado e bloqueia indicação de crédito", () => {
  assert.equal(typeof pix.pixProgress, "function");
  assert.equal(pix.pixProgress("REQUIRES_REVIEW"), 1);
  assert.equal(pix.pixProgress("CONFIRMED"), 2);
  assert.equal(pix.pixProgress("RECEIPT_READY"), 3);
});

test("filtros de risco, moeda e liquidez se combinam no catálogo", async () => {
  const { filterAssets } = await import("../dist/features/assets.js");
  assert.deepEqual(filterAssets({ risk: "low", currency: "EUR", liquidity: "daily" }).map(o => o.id), ["euro-liquidity"]);
  assert.deepEqual(filterAssets({ risk: "high", currency: "EUR" }), []);
});
