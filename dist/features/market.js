import { ASSETS } from "./assets.js";
import { createMarketDemo, directTransfer, openMarketOffer, placeMarketBid, acceptMarketBid, cancelMarketOffer, marketBlockReason } from "../market-demo.js";
import { renderMarket, renderInvestorMarket, marketActionLabels, marketNextSteps } from "../market-view.js";

const historyGuide = ["O histórico mostra todas as tentativas — aprovadas e bloqueadas. Transparência completa.", "The history shows every attempt, approved or blocked, so you can check what happened."];
const pricingGuide = ["O spread remunera a estrutura pelo serviço de liquidação. A penalidade incentiva a permanência no produto.", "The spread compensates the structure for settlement. The penalty encourages participants to stay in the product."];

const marketInventory = { "euro-liquidity": 15, "global-equity": 12 };
const marketBook = ASSETS.filter(asset => Object.hasOwn(marketInventory, asset.id));

export function createMarketPage({ app, T, fmt, fmtMoney = fmt, heading, esc, shell, investor, $ }) {
  let marketDemo = createMarketDemo();
  let last = null;
  let guide = null;
  let review = null;
  let investorNotice = null;
  const book = () => {
    const portfolio = investor.get();
    const settled = new Set(portfolio.orders.filter(order => order.kind === "market" && order.status === "settled").map(order => order.id));
    const bought = portfolio.movements.filter(item => item.kind === "buy" && settled.has(item.orderId));
    return marketBook.map(item => ({ ...item,
      available: Math.max(0, marketInventory[item.id] - bought.filter(move => move.assetId === item.id).reduce((sum, move) => sum + move.quantity, 0)) }));
  };
  const available = position => position.availableQuantity ?? position.quantity;
  const fee = (price, quantity) => Math.round(price * quantity) / 100;
  const orders = () => (investor?.get().orders ?? []).filter(order => order.kind === "market");
  const openListing = () => orders().find(order => order.status === "open" && order.assetId);
  const feedback = (ok, pt, en) => { investorNotice = { ok, text: T(pt, en) }; };
  const refreshReview = () => {
    investorNotice = null;
    shell();
    $("#trade-review-title")?.focus();
  };

  function onSubmit(event) {
    const form = event.target;
    if (!form.dataset.marketForm) return;
    event.preventDefault();
    const buying = form.dataset.marketForm === "buy";
    const quantity = Number(form.elements.quantity.value);
    const position = buying ? book().find(item => item.id === form.dataset.item)
      : investor.get().positions.find(item => item.id === form.elements.position.value);
    if (!position || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > (buying ? position.available : available(position))) {
      feedback(false, "Confira a quantidade disponível e tente de novo.", "Check the available quantity and try again.");
      shell();
      return;
    }
    const price = buying ? position.price : Number((position.price * 0.98).toFixed(2));
    review = { id: globalThis.crypto.randomUUID(), side: buying ? "buy" : "list", assetId: position.id, name: position.name,
      price, currency: position.currency, quantity, fee: fee(price, quantity) };
    refreshReview();
  }

  function marketOrder(order, status) {
    const amount = Number((order.price * order.quantity + (order.side === "buy" ? order.fee : -order.fee)).toFixed(2));
    return { ...order, kind: "market", status, amount, at: new Date().toISOString(), label: order.name };
  }

  function investorAction(action) {
    switch (action) {
      case "investor-market-back":
        review = null;
        break;
      case "investor-market-accept": {
        const offer = openListing();
        if (!offer) return;
        review = { ...offer, side: "sell" };
        refreshReview();
        return;
      }
      case "investor-market-cancel": {
        const offer = openListing();
        if (!offer) return;
        investor.recordMarket(marketOrder(offer, "cancelled"));
        review = null;
        feedback(true, "Oferta cancelada. As cotas permanecem na carteira.", "Offer cancelled. The shares remain in your wallet.");
        break;
      }
      case "investor-market-confirm": {
        if (!review) return;
        if (review.side === "list") {
          const position = investor.get().positions.find(item => item.id === review.assetId);
          if (!position || available(position) < review.quantity || openListing()) {
            feedback(false, "Confira as cotas disponíveis e encerre qualquer oferta em aberto.", "Check available shares and close any open offer.");
            break;
          }
          investor.recordMarket(marketOrder(review, "open"));
          feedback(true, "Oferta publicada. Revise a proposta antes de aceitar.", "Offer listed. Review the bid before accepting.");
          review = null;
          break;
        }
        const purchase = review.side === "buy";
        if (purchase) {
          const { balances } = investor.get();
          const { quantity, price, fee, currency, assetId } = review;
          if (!book().some(item => item.id === assetId && item.available >= quantity) || balances[currency] < quantity * price + fee) {
            feedback(false, "Saldo ou oferta insuficiente. Confira a conta e ajuste a quantidade.", "Insufficient balance or listing availability. Check your account and adjust the quantity.");
            break;
          }
          if (!orders().some(order => order.id === review.id)) investor.recordMarket(marketOrder(review, "pending"));
        }
        const result = investor.trade({ ...review, id: review.assetId, label: review.name, marketOrder: marketOrder(review, "settled") });
        if (!result?.ok) {
          feedback(false, "A ordem não pôde ser liquidada. Confira a oferta, o saldo e as cotas na Carteira.", "The order could not settle. Check the offer, balance and shares in Wallet.");
          break;
        }
        feedback(true, "Ordem liquidada. A posição e o saldo foram atualizados na Carteira.", "Order settled. Your holdings and balance were updated in Wallet.");
        review = null;
        break;
      }
      default:
        return;
    }
    shell();
  }
  const notice = () => last && {
    ok: last.ok,
    text: last.ok ? T("Condição atendida e estado atualizado no cenário fictício.", "Rule passed and fictional scenario updated.")
      : T(marketBlockReason(last, "pt"), marketBlockReason(last, "en")),
    next: last.ok ? "" : marketNextSteps(last.reasons, T)
  };

  function renderSandbox() {
    return `<details class="surface protection-section" ${last ? "open" : ""}><summary>${T("Simular Cenários de Compliance", "Simulate Compliance Scenarios")}</summary>
      <damlu-scenario data-model="market-stability"><button class="btn outline">${T("Estimar frequência de pausa sob choque de resgate","Estimate pause frequency under redemption stress")}</button> <output></output></damlu-scenario>
      ${renderMarket({ m: marketDemo, notice: notice(), T, heading: () => "", fmt: fmtMoney, esc })}</details>`;
  }

  function render() {
    if (!investor) return renderSandbox();
    const portfolio = investor.get();
    return heading(T("CARTEIRA", "WALLET"), T("Mercado", "Market"), T("Compre e venda posições da conta simulada.", "Buy and sell positions from your simulated account."), "comparando") +
      renderInvestorMarket({ T, esc, fmtMoney, positions: portfolio.positions, orders: orders(),
        book: book().filter(item => item.available > 0),
        review, offer: openListing(), notice: investorNotice, pro: portfolio.prefs.mode === "pro", privacy: portfolio.prefs.private });
  }

  function afterRender() {
    if (investor && app?.page !== "sandbox") return;
    if (last && !last.ok) window.__lina?.say("alerta", marketBlockReason(last, "pt"), marketBlockReason(last, "en"));
    else if (guide === "pricing") window.__lina?.say("comparando", ...pricingGuide);
    else if (guide === "history") window.__lina?.say("comparando", ...historyGuide);
  }

  function onClick(el) {
    const action = el.dataset.action;
    if (action?.startsWith("investor-market-") && investor) { investorAction(action); return; }
    if (!action?.startsWith("market-") || (investor && app?.page !== "sandbox" && !investor.get().prefs.sandbox)) return;
    marketDemo.now = Date.now();
    guide = null;
    switch (action) {
      case "market-reset":
        marketDemo = createMarketDemo();
        last = null;
        guide = "history";
        break;
      case "market-send-brother":
        last = directTransfer(marketDemo, "seller", "brother", 5);
        break;
      case "market-send-buyer":
        last = directTransfer(marketDemo, "seller", "buyer", 5);
        break;
      case "market-approve-brother":
        marketDemo.wallets.brother.approved = true;
        last = { ok: true };
        break;
      case "market-toggle-lockup":
        marketDemo.wallets.seller.unlockAt = marketDemo.now < marketDemo.wallets.seller.unlockAt ? marketDemo.now - 1000 : marketDemo.now + 12 * 86_400_000;
        last = { ok: true };
        break;
      case "market-toggle-jurisdiction":
        marketDemo.wallets.buyer.jurisdiction = !marketDemo.wallets.buyer.jurisdiction;
        last = { ok: true };
        break;
      case "market-toggle-limit":
        marketDemo.wallets.buyer.maxEUR = marketDemo.wallets.buyer.maxEUR === 4 ? 100 : 4;
        last = { ok: true };
        break;
      case "market-open":
        last = openMarketOffer(marketDemo);
        if (last.ok) guide = "pricing";
        break;
      case "market-bid":
        last = placeMarketBid(marketDemo);
        break;
      case "market-accept":
        last = acceptMarketBid(marketDemo);
        break;
      case "market-cancel":
        last = cancelMarketOffer(marketDemo);
        break;
      case "market-revoke-buyer":
        marketDemo.wallets.buyer.approved = !marketDemo.wallets.buyer.approved;
        last = { ok: true };
        break;
      default:
        return;
    }
    shell();
  }

  function contextData() {
    if (investor && app?.page !== "sandbox") {
      const latest = orders()[0];
      return latest ? { lastOperation: { pt: latest.label, en: latest.labelEn ?? latest.label } } : {};
    }
    const entry = marketDemo.history[0];
    if (!entry) return {};
    const [pt, en] = marketActionLabels[entry.action];
    return { lastOperation: {
      pt: pt + (entry.result === "approved" ? " aprovada" : " bloqueada"),
      en: en + (entry.result === "approved" ? " approved" : " blocked")
    } };
  }

  return { render, renderSandbox, onClick, onSubmit, afterRender, contextData,
    resetSession: () => { review = null; investorNotice = null; } };
}
