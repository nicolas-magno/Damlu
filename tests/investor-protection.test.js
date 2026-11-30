import test from "node:test";
import assert from "node:assert/strict";
import { validCpf, maskKycValue } from "../dist/features/onboarding.js";
import { renderInvestorMarket } from "../dist/market-view.js";
import { renderPolicyMarkdown, findPolicyDocuments } from "../dist/features/compliance.js";

const T = pt => pt;
const esc = value => String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);

test("KYC masks CPF, CEP and dates and validates both CPF check digits", () => {
  assert.equal(maskKycValue("cpf", "52998224725"), "529.982.247-25");
  assert.equal(maskKycValue("cep", "01001000"), "01001-000");
  assert.equal(maskKycValue("dob", "01011990"), "01/01/1990");
  assert.equal(validCpf("529.982.247-25"), true);
  assert.equal(validCpf("529.982.247-26"), false);
  assert.equal(validCpf("111.111.111-11"), false);
});

test("the investor market renders four review questions without administrative controls", () => {
  const order = { id: "test", name: "Cota Teste", quantity: 3, price: 100, fee: 3, currency: "EUR", side: "buy" };
  const page = renderInvestorMarket({ T, esc, fmtMoney: String, positions: [], orders: [], book: [order], review: order });
  for (const question of ["Qual é o total?", "O que estou comprando?", "Quando liquida?", "Quais são os riscos e as taxas?"]) assert.ok(page.includes(question));
  assert.doesNotMatch(page, /market-revoke-buyer|market-toggle-lockup|market-send-brother/);
  assert.match(page, /303/);
});

test("approved document rendering escapes markup and search ignores accents", () => {
  const document = { id: "rules", pt: "Regulamento", en: "Rules", body: "# Resgate\n\nApós **30 dias**. <script>alert(1)</script>" };
  assert.match(renderPolicyMarkdown(document.body, esc), /<strong>30 dias<\/strong>/);
  assert.doesNotMatch(renderPolicyMarkdown(document.body, esc), /<script>/);
  assert.deepEqual(findPolicyDocuments([document], "apos", "pt"), [document]);
});

test("KYC resumes the fictional sample and does not save free-form identity fields", async () => {
  const { createOnboardingPage } = await import("../dist/features/onboarding.js");
  const fake = { kyc: { status: "pending" }, prefs: { sandbox: true } };
  const investor = { get: () => fake, setKyc: patch => Object.assign(fake.kyc, structuredClone(patch)) };
  const context = { T, esc, heading: () => "", shell: () => {}, $: () => null, investor };
  const first = createOnboardingPage(context);
  first.onClick({ dataset: { action: "kyc-example" } });
  first.onClick({ dataset: { action: "kyc-next" } });
  assert.deepEqual(fake.kyc.draft, { step: 1, example: true, goal: "learn", country: "Brasil", source: "salary", address: false, terms: false });
  const resumed = createOnboardingPage(context);
  assert.match(resumed.render(), /Residência<\/h2>/);
  resumed.onClick({ dataset: { action: "kyc-back" } });
  resumed.onInput({ target: { dataset: { kyc: "name" }, value: "Nome digitado e temporário" } });
  assert.equal(fake.kyc.draft.example, false);
  assert.doesNotMatch(JSON.stringify(fake.kyc), /Nome digitado|529/);
  assert.match(resumed.render(), /Nome digitado/);
  resumed.onClick({ dataset: { action: "kyc-reject", reason: "expired" } });
  assert.equal(fake.kyc.status, "rejected");
  assert.match(resumed.render(), /Comprovante vencido/);
  resumed.onClick({ dataset: { action: "kyc-clear" } });
  assert.deepEqual(fake.kyc, { status: "pending", draft: null, reason: "" });
});

test("channel check recognizes exact identifiers by type", async () => {
  const { identifyChannel } = await import("../dist/features/trust.js");
  assert.deepEqual(identifyChannel("https://demo.damlu.local/help"), { identifier: "demo.damlu.local", scope: "domain" });
  assert.deepEqual(identifyChannel("Sender@demo.damlu.local"), { identifier: "sender@demo.damlu.local", scope: "email" });
  assert.deepEqual(identifyChannel("https://demo.damlu.local.example.org/"), { identifier: "demo.damlu.local.example.org", scope: "domain" });
  assert.equal(identifyChannel("https://demo.damlu.local@example.org/"), null);
  assert.equal(identifyChannel("file:///home/demo.damlu.local"), null);
});

test("market reviews persist a listing and settle the same order against the shared portfolio", async () => {
  const { createMarketPage } = await import("../dist/features/market.js");
  const { createInvestorStore } = await import("../dist/investor-store.js");
  const map = new Map();
  const storage = { getItem: key => map.get(key), setItem: (key, value) => map.set(key, value) };
  const profile = { email: "market@example.test", walletId: "demo:market" };
  const investor = createInvestorStore(profile, { storage });
  investor.syncPix({ id: "deposit", kind: "deposit", amountCents: 100_000, receipt: {} });
  assert.equal(investor.exchange({ from: "BRL", to: "EUR", debit: 530, credit: 100 }).ok, true);
  const page = store => createMarketPage({ investor: store, T, esc, fmtMoney: String, heading: () => "",
    shell: () => {}, $: () => null });
  const click = (screen, action) => screen.onClick({ dataset: { action: "investor-market-" + action } });
  const form = (action, item, quantity) => ({
    preventDefault() {},
    target: { dataset: { marketForm: action, item }, elements: { position: { value: item }, quantity: { value: quantity } } }
  });

  const original = page(investor);
  original.onSubmit(form("buy", "euro-liquidity", 2));
  assert.equal(investor.get().positions.length, 0);
  click(original, "confirm");
  assert.equal(investor.get().positions[0].quantity, 2);
  assert.equal(investor.get().balances.EUR, 49.5);
  assert.equal(investor.get().orders.filter(order => order.kind === "buy").length, 0);
  assert.equal(investor.get().orders.filter(order => order.kind === "market" && order.status === "settled").length, 1);

  original.onSubmit(form("sell", "euro-liquidity", 1));
  click(original, "confirm");
  assert.equal(investor.get().positions[0].quantity, 2);
  const restored = createInvestorStore(profile, { storage });
  const resumed = page(restored);
  assert.match(resumed.render(), /Revisar aceite/);
  click(resumed, "accept");
  click(resumed, "confirm");
  click(resumed, "confirm");
  assert.equal(restored.get().positions[0].quantity, 1);
  assert.equal(restored.get().balances.EUR, 73.75);
  assert.equal(restored.get().orders.filter(order => order.kind === "market" && order.status === "settled").length, 2);
});

test("succession saves a valid allocation and the simulated dispute and restores them on return", async context => {
  const { readFile } = await import("node:fs/promises");
  const { createSuccessionPage } = await import("../dist/features/succession.js");
  const fixture = JSON.parse(await readFile(new URL("../dist/fixtures/familias-ficticicias.json", import.meta.url), "utf8"));
  context.mock.method(globalThis, "fetch", async () => ({ ok: true, json: async () => structuredClone(fixture) }));
  const saved = {};
  const investor = { get: () => ({ succession: saved }), setSuccession: patch => Object.assign(saved, structuredClone(patch)) };
  const options = { T, esc, heading: () => "", shell: () => {}, $: () => null, investor, app: { page: "succession" } };
  const first = createSuccessionPage(options);
  await first.init();
  first.onChange({ target: { dataset: { beneficiary: "ana" }, valueAsNumber: 70 } });
  assert.match(first.render(), /110%/);
  assert.match(first.render(), /succession-review" disabled/);
  first.onChange({ target: { dataset: { beneficiary: "pedro" }, valueAsNumber: 30 } });
  first.onClick({ dataset: { action: "succession-review" } });
  assert.equal(saved.status, "review");
  first.onClick({ dataset: { action: "succession-dispute" } });
  assert.equal(saved.status, "disputed");
  const resumed = createSuccessionPage(options);
  await resumed.init();
  assert.match(resumed.render(), /Contestação · execução suspensa/);
  assert.match(resumed.render(), /value="70"/);
  assert.match(resumed.render(), /2 de 3 aprovações necessárias/);
});
