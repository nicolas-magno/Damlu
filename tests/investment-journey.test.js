import test from "node:test";
import assert from "node:assert/strict";
import * as converter from "../dist/features/simulation.js";
import * as pix from "../dist/pix-journey.js";

function converterPage(lang = "pt") {
  const nodes = new Map(["debit", "credit", "preview", "costs", "alternatives", "lock", "countdown", "title"]
    .map(id => [`#fx-${id}`, { value: "", querySelectorAll: () => [] }]));
  const rates = { BRL: 1, USD: .2, EUR: 1 / 5.5 };
  const page = converter.createSimulationPage({
    $: selector => nodes.get(selector) ?? null,
    T: (pt, en) => lang === "pt" ? pt : en,
    heading: () => "", esc: String, shell: () => {},
    fmtMoney: (value, currency) => `${currency} ${value.toFixed(2)}`,
    investor: {
      get: () => ({ balances: { BRL: 100000, USD: 100000, EUR: 100000 }, prefs: { mode: "pro", private: false } }),
      convertValue: (amount, from, to) => amount * rates[to] / rates[from]
    }
  });
  page.openRoute({ selection: "cambio", brl: null });
  const input = (side, value) => page.onInput({ target: { id: `fx-${side}`, value } });
  const change = (side, value) => page.onChange({ target: { id: `fx-${side}`, value } });
  const click = action => page.onClick({ dataset: { action: `fx-${action}` } });
  const value = side => page.render().match(new RegExp(`id="fx-${side}"[^>]*value="([^"]*)"`))[1];
  return { page, input, change, click, value };
}

test("inverter moedas preserva o envio digitado e recalcula apenas o recebimento com custos", () => {
  for (const lang of ["pt", "en"]) {
    for (const from of ["BRL", "USD", "EUR"]) {
      for (const to of ["BRL", "USD", "EUR"].filter(currency => currency !== from)) {
        const ui = converterPage(lang);
        ui.change("from", from); ui.change("to", to);
        const amount = lang === "pt" ? "1000,50" : "1000.50";
        ui.input("debit", amount);
        for (let inversion = 0; inversion < 6; inversion++) {
          ui.click("swap");
          assert.equal(ui.value("debit"), amount, `${lang}: ${from}/${to}, inversão ${inversion}`);
          assert.equal(ui.page.contextData().amount, 1000.5);
          const { from: currentFrom, to: currentTo } = ui.page.contextData();
          assert.equal(currentFrom, inversion % 2 === 0 ? to : from);
          assert.equal(currentTo, inversion % 2 === 0 ? from : to);
        }
        ui.click("swap");
        // USD -> BRL at 5 BRL/USD still includes spread, IOF and the fixed fee.
        if (from === "BRL" && to === "USD") {
          assert.equal(ui.value("credit"), lang === "pt" ? "4848,50" : "4848.50");
        }
      }
    }
  }
});

test("inverter após editar o recebimento fixa o envio que estava sendo exibido", () => {
  for (const lang of ["pt", "en"]) {
    const ui = converterPage(lang);
    ui.input("credit", "100");
    assert.equal(ui.value("credit"), "100");
    const sending = ui.value("debit");
    ui.click("swap");
    assert.equal(ui.value("debit"), sending);
    assert.equal(ui.page.contextData().from, "USD");
    ui.click("swap");
    assert.equal(ui.value("debit"), sending);
  }
});

test("trocar qualquer seletor de moeda preserva o envio mesmo após editar o recebimento", () => {
  for (const [side, currency] of [["from", "EUR"], ["to", "EUR"], ["from", "USD"], ["to", "BRL"]]) {
    const ui = converterPage();
    ui.input("credit", "100");
    const sending = ui.value("debit");
    ui.change(side, currency);
    assert.equal(ui.value("debit"), sending, `${side}: ${currency}`);
    assert.equal(ui.page.contextData()[side], currency);
  }
});

test("inverter preserva entradas vazias, inválidas e insuficientes sem fabricar um envio", () => {
  for (const amount of ["", "abc", "0", "0,50", "100000001"]) {
    const ui = converterPage();
    ui.input("debit", amount);
    ui.click("swap");
    assert.equal(ui.value("debit"), amount);
    assert.equal(ui.value("credit"), "");
  }
});

test("cotação travada continua bloqueando inversão e troca de moedas", () => {
  const ui = converterPage();
  ui.input("debit", "1000");
  ui.click("lock");
  try {
    const locked = ui.page.contextData();
    ui.click("swap");
    ui.change("from", "EUR");
    ui.change("to", "BRL");
    assert.deepEqual(ui.page.contextData(), locked);
  } finally { ui.click("unlock"); }
});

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
