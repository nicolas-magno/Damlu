import { isCurrency, emptyBalances, currencies, convertValue, quoteConversion } from "./currency.js";

const monetary = value => Math.round(value * 100) / 100;
const nonnegative = value => typeof value === "number" && Number.isFinite(value) && value >= 0;
const positive = value => nonnegative(value) && value > 0;
const preferenceOptions = {
  currency: currencies, private: [false, true], sandbox: [false, true]
};
const fail = reason => ({ ok: false, reason });
const initial = () => ({
  version: 1, prefs: { currency: "BRL", private: false, sandbox: false },
  balances: emptyBalances(), positions: [], orders: [], movements: [],
  snapshots: [], kyc: { status: "pending" }, succession: {}, notices: [], lots: [],
  completedPix: [], completedRedemptions: []
});

function validSuccessionReceipt(receipt) {
  if (!receipt?.id || typeof receipt.id !== "string" || !isCurrency(receipt.currency) ||
      !Number.isFinite(Date.parse(receipt.postedAt ?? receipt.at)) ||
      ![receipt.grossCents, receipt.cents, receipt.penaltyCents].every(value => Number.isSafeInteger(value) && value >= 0) ||
      receipt.cents !== receipt.grossCents - receipt.penaltyCents) return false;
  return receipt.choice === "port"
    ? receipt.penaltyCents === 0 && Number.isSafeInteger(receipt.units) && receipt.units > 0
    : receipt.choice === "redeem";
}

function rebuildSnapshots(movements) {
  const balances = emptyBalances();
  const positions = new Map();
  const snapshots = [];
  const chronological = [...movements].reverse().sort((a,b) => Date.parse(a.at) - Date.parse(b.at));
  const credit = (currency, amount) => { balances[currency] = monetary(balances[currency] + amount); };
  for (const item of chronological) {
    if (item.kind === "conversion") {
      credit(item.from, -item.debit);
      credit(item.to, item.credit);
    } else if (item.kind === "issuance") {
      if (item.residual) credit(item.residualCurrency, item.residual);
    } else if (["deposit","redemption","buy","sell"].includes(item.kind)) {
      credit(item.currency, item.amount);
    } else if (item.kind === "succession-redemption") {
      credit(item.currency, item.amount - item.fee);
    }
    if (item.assetId && item.quantity) {
      const previous = positions.get(item.assetId);
      const outgoing = ["redemption","sell"].includes(item.kind);
      const quantity = Number(((previous?.quantity ?? 0) + (outgoing ? -item.quantity : item.quantity)).toFixed(4));
      if (quantity > 0) {
        positions.set(item.assetId, {
          ...(previous ?? { id:item.assetId, name:item.assetName, currency:item.assetCurrency ?? item.currency, price:item.price }),
          quantity
        });
      } else positions.delete(item.assetId);
    }
    snapshots.push({ at:item.at, balances:{...balances}, positions:Array.from(positions.values()) });
  }
  return snapshots.reverse();
}

export function createInvestorStore(profile, { storage, now = () => new Date(), id = () => crypto.randomUUID() } = {}) {
  const key = "damlu-investor-v1:" + encodeURIComponent(profile.walletId + "|" + profile.email.toLowerCase());
  const listeners = new Set();
  function load() {
    try {
      const saved = JSON.parse(storage?.getItem(key) ?? "null");
      if (saved?.version === 1) {
        const defaults = initial();
        const prefs = Object.fromEntries(Object.entries(preferenceOptions).map(([name, options]) =>
          [name, options.includes(saved.prefs?.[name]) ? saved.prefs[name] : defaults.prefs[name]]));
        return { ...defaults, ...saved, prefs, balances: { ...defaults.balances, ...saved.balances },
          snapshots: saved.snapshots?.map(snapshot => ({ ...snapshot, balances: { ...defaults.balances, ...snapshot.balances } })) ?? [] };
      }
    } catch {}
    return null;
  }
  let state = load() ?? initial();
  let storageFailed = false;

  function get() {
    const positions = state.positions.map(position => ({
      ...position,
      availableQuantity: Math.max(0, position.quantity - state.lots
        .filter(lot => lot.assetId === position.id).reduce((total, lot) => total + lot.shares, 0))
    }));
    return structuredClone({ ...state, positions, profile, storageFailed });
  }

  function publish() {
    try {
      storage?.setItem(key, JSON.stringify(state));
      storageFailed = false;
    } catch {
      storageFailed = true;
    }
    for (const listener of listeners) listener();
  }

  function refresh() {
    if (!storageFailed) state = load() ?? state;
  }

  function updateOrder(order) {
    const existing = state.orders.findIndex(item => item.id === order.id);
    if (existing === -1) state.orders.unshift(order);
    else state.orders[existing] = order;
  }

  function movement({ kind, label, labelEn, currency, amount, at = now().toISOString(), ...details }) {
    const reference = id();
    state.movements.unshift({ id: reference, kind, amount, currency, at, label, labelEn, ...details });
    state.snapshots = rebuildSnapshots(state.movements);
    state.notices.unshift({ id: reference, at, label, labelEn });
    state.notices.length = Math.min(state.notices.length, 40);
  }

  function addPosition(asset, quantity) {
    const item = state.positions.find(position => position.id === asset.id);
    if (item) item.quantity = Number((item.quantity + quantity).toFixed(4));
    else state.positions.push({ ...asset, quantity });
  }

  function removePosition(assetId, quantity) {
    const item = state.positions.find(position => position.id === assetId);
    if (!item) return;
    item.quantity = Number(Math.max(0, item.quantity - quantity).toFixed(4));
    if (item.quantity === 0) state.positions = state.positions.filter(position => position !== item);
  }

  function syncPix(order) {
    if (!order?.id || !Number.isSafeInteger(order.amountCents) || order.amountCents < 1) return;
    refresh();
    const deposit = order.kind === "deposit";
    const kind = deposit ? "deposit" : "issuance";
    const label = deposit ? "Depósito Pix" : "Emissão de cotas via Pix";
    const labelEn = deposit ? "Pix deposit" : "Share issuance through Pix";
    const amount = order.amountCents / 100;
    const existing = state.orders.find(item => item.id === order.id);
    const status = order.receipt ? "settled" : {
      REJECTED: "rejected", REQUIRES_REVIEW: "review", PAYMENT_CONFIRMED: "processing",
      MINT_PENDING: "processing", SUBMITTED: "processing", CONFIRMED: "processing"
    }[order.status] ?? "pending";
    if (existing?.status === "settled" && status !== "settled") return;
    const at = order.receipt?.confirmedAt ?? order.createdAt ?? now().toISOString();
    if (existing?.status === status && existing.at === at) return;
    updateOrder({ id: order.id, kind, status, amount, currency: "BRL", at, label, labelEn });
    if (order.receipt && !state.completedPix.includes(order.id)) {
      let details = {};
      state.completedPix.push(order.id);
      if (deposit) state.balances.BRL = monetary(state.balances.BRL + amount);
      else if (Number.isSafeInteger(order.shares) && order.shares > 0) {
        const assetId = "damlu-usd";
        addPosition({ id: assetId, name: "Damlu Treasury USD", currency: "USD", price: order.simulation?.sharePriceUSD ?? 10 }, order.shares);
        state.lots.push({ orderId: order.id, assetId, shares: order.shares, at });
        const {residualUSD, sharePriceUSD, quoteBRL} = order.simulation ?? {};
        details = { assetId, assetName:"Damlu Treasury USD", assetCurrency:"USD",
          price:sharePriceUSD ?? 10, quantity:order.shares };
        if ([residualUSD, sharePriceUSD, quoteBRL].every(nonnegative)) {
          state.balances.USD = monetary(state.balances.USD + residualUSD);
          const fee = monetary(Math.max(0, amount - (order.shares * sharePriceUSD + residualUSD) * quoteBRL));
          Object.assign(details, { fee, feeCurrency:"BRL", residual:residualUSD, residualCurrency:"USD" });
        }
      }
      movement({ kind, label, labelEn, currency: "BRL", amount, at, orderId: order.id, ...details });
    }
    publish();
  }

  function syncRedemption(redemption, order) {
    if (!redemption?.id || redemption.status !== "SETTLED" || !Number.isSafeInteger(redemption.shares) || redemption.shares < 1) return;
    refresh();
    const lot = state.lots.find(item => item.orderId === order?.id);
    if (!lot || lot.shares < redemption.shares || state.completedRedemptions.includes(redemption.id)) return;
    state.completedRedemptions.push(redemption.id);
    lot.shares -= redemption.shares;
    removePosition(lot.assetId, redemption.shares);
    const amount = monetary(redemption.shares * (order.simulation?.sharePriceUSD ?? 10));
    state.balances.USD = monetary(state.balances.USD + amount);
    const at = redemption.settledAt ?? now().toISOString();
    const labels = { label: "Resgate de cotas", labelEn: "Share redemption" };
    updateOrder({ id: redemption.id, kind: "redemption", status: "settled", amount, currency: "USD", at, ...labels });
    movement({ kind: "redemption", ...labels, currency: "USD", amount, at, orderId: redemption.id,
      assetId:lot.assetId, quantity:redemption.shares });
    publish();
  }

  function syncSuccession(receipts) {
    refresh();
    const recorded = new Set(state.movements.filter(move => move.kind.startsWith("succession-")).map(move => move.orderId));
    let imported = false;
    for (const receipt of receipts) {
      if (!validSuccessionReceipt(receipt) || recorded.has(receipt.id)) continue;
      recorded.add(receipt.id);
      recordSuccessionReceipt(receipt);
      imported = true;
    }
    if (imported) publish();
  }

  function recordSuccessionReceipt({ id, choice, at: scenarioDate, postedAt, currency, units, grossCents, cents, penaltyCents }) {
    const at = postedAt ?? scenarioDate;
    const portable = choice === "port";
    const kind = portable ? "succession-portability" : "succession-redemption";
    const labels = portable ? { label: "Portabilidade por sucessão", labelEn: "Succession transfer" }
      : { label: "Resgate por sucessão", labelEn: "Succession redemption" };
    const amount = grossCents / 100;
    const details = {};
    if (portable) {
      const quantity = units / 100;
      const asset = { id: "succession-" + id, name: "Damlu · " + currency, currency, price: amount / quantity };
      addPosition(asset, quantity);
      Object.assign(details, { assetId: asset.id, assetName: asset.name, price: asset.price, quantity });
    } else {
      state.balances[currency] = monetary(state.balances[currency] + cents / 100);
    }
    updateOrder({ id, kind, status: "settled", amount: cents / 100, currency, at, ...labels });
    movement({ kind, amount, fee: penaltyCents / 100, currency, at, orderId: id, ...labels, ...details });
  }

  function exchange({ from, to, debit, credit, label = "Conversão de moeda" }) {
    if (!isCurrency(from) || !isCurrency(to) || from === to || !positive(debit) || !positive(credit)) return fail("invalid");
    refresh();
    const cost = monetary(debit);
    const proceeds = monetary(credit);
    if (!cost || !proceeds) return fail("invalid");
    if (cost > state.balances[from]) return fail("insufficient_balance");
    state.balances[from] = monetary(state.balances[from] - cost);
    state.balances[to] = monetary(state.balances[to] + proceeds);
    movement({ kind: "conversion", amount: 0, currency: from, label, labelEn: "Currency conversion", from, to, debit: cost, credit: proceeds });
    publish();
    return { ok: true };
  }

  function fundPurchase(currency, missing, funding) {
    const quote = quoteConversion({ from: "BRL", to: currency, amount: missing,
      rate: convertValue(1, "BRL", currency), side: "credit" });
    if (!quote || quote.debit !== funding.debit || quote.credit !== funding.credit ||
        quote.debit > state.balances.BRL) return false;
    state.balances.BRL = monetary(state.balances.BRL - quote.debit);
    state.balances[currency] = monetary(state.balances[currency] + quote.credit);
    movement({ kind: "conversion", amount: 0, currency: "BRL", label: "Câmbio para compra", labelEn: "Exchange for purchase",
      from: "BRL", to: currency, debit: quote.debit, credit: quote.credit });
    return true;
  }

  function trade({ side, id: assetId, name, currency, quantity, price, fee = 0, label, marketOrder, funding }) {
    if (!["buy", "sell"].includes(side) || !assetId || !isCurrency(currency) ||
        !positive(quantity) || !positive(price) || !nonnegative(fee) || quantity < 0.0001) return fail("invalid");
    refresh();
    const listing = marketOrder && state.orders.find(item => item.id === marketOrder.id);
    if (marketOrder && (!listing || listing.kind !== "market" || listing.status !== (side === "buy" ? "pending" : "open") ||
        listing.assetId !== assetId || listing.currency !== currency || listing.quantity !== quantity ||
        listing.price !== price || listing.fee !== fee)) return fail("market_unavailable");
    const position = get().positions.find(item => item.id === assetId);
    if (position && position.currency !== currency) return fail("invalid");
    const units = Number(quantity.toFixed(4));
    const cost = monetary(units * price);
    const charge = monetary(fee);
    const amount = side === "buy" ? -monetary(cost + charge) : monetary(cost - charge);
    if (!cost || side === "sell" && amount <= 0) return fail("invalid");
    if (side === "buy") {
      const missing = monetary(-amount - state.balances[currency]);
      if (funding && !fundPurchase(currency, missing, funding)) return fail("funding_changed");
      if (!funding && missing > 0) return fail("insufficient_balance");
    }
    if (side === "sell" && (!position || units > position.availableQuantity)) return fail("insufficient_position");
    state.balances[currency] = monetary(state.balances[currency] + amount);
    if (side === "buy") addPosition({ id: assetId, name: name ?? assetId, currency, price }, units);
    else removePosition(assetId, units);
    const labelEn = side === "buy" ? "Asset purchase" : "Asset sale";
    const description = label ?? (side === "buy" ? "Compra de ativo" : "Venda de ativo");
    const at = now().toISOString();
    const orderId = listing?.id ?? id();
    updateOrder({ ...(listing ?? {}), id: orderId, kind: listing?.kind ?? side, status: "settled",
      amount: Math.abs(amount), currency, at, label: marketOrder?.label ?? description, labelEn: marketOrder?.labelEn ?? labelEn });
    movement({ kind: side, label: description, labelEn, amount, currency, quantity: units, price, fee: charge, assetId, assetName:name ?? assetId, at, orderId });
    publish();
    return { ok: true, orderId };
  }

  function scheduleConversion({ from, to, amount, target }) {
    if (!isCurrency(from) || !isCurrency(to) || from === to || !positive(amount) || !positive(target)) return fail("invalid");
    refresh();
    updateOrder({ id: id(), kind: "scheduled_conversion", status: "pending", amount: monetary(amount), currency: from,
      at: now().toISOString(), label: "Conversão programada", labelEn: "Scheduled conversion", from, to, target });
    publish();
    return { ok: true };
  }

  function recordMarket({ id: orderId, kind = "market", status, amount = 0, currency, at, label, labelEn, assetId, quantity, price, fee, name }) {
    refresh();
    if (orderId && state.orders.some(item => item.id === orderId && ["settled","cancelled"].includes(item.status))) return;
    updateOrder({ id: orderId ?? id(), kind, status, amount, currency, at: at ?? now().toISOString(), label, labelEn, assetId, quantity, price, fee, name });
    publish();
  }

  function patchSection(section, patch) {
    refresh();
    state[section] = { ...state[section], ...patch };
    publish();
  }

  function setPreference(name, value) {
    if (Object.hasOwn(preferenceOptions, name) && preferenceOptions[name].includes(value)) patchSection("prefs", { [name]: value });
  }

  function handleStorage(event) {
    if (event.key !== key || storageFailed) return;
    state = load() ?? initial();
    for (const listener of listeners) listener();
  }
  if (typeof window !== "undefined" && storage) window.addEventListener("storage", handleStorage);

  return {
    get, convertValue, syncPix, syncRedemption, syncSuccession, exchange, trade, scheduleConversion, recordMarket, setPreference,
    setKyc: patch => patchSection("kyc", patch),
    setSuccession: patch => patchSection("succession", patch),
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  };
}
