import { createMarketDemo, directTransfer, openMarketOffer, placeMarketBid, acceptMarketBid, cancelMarketOffer, marketBlockReason } from "../market-demo.js";
import { renderMarket, marketActionLabels, marketNextSteps } from "../market-view.js";

const historyGuide = ["O histórico mostra todas as tentativas — aprovadas e bloqueadas. Transparência completa.", "The history shows every attempt, approved or blocked, so you can check what happened."];
const pricingGuide = ["O spread remunera a estrutura pelo serviço de liquidação. A penalidade incentiva a permanência no produto.", "The spread compensates the structure for settlement. The penalty encourages participants to stay in the product."];

export function createMarketPage({ T, fmt, heading, esc, shell }) {
  let marketDemo = createMarketDemo();
  let last = null;
  let guide = "history";
  const notice = () => last && {
    ok: last.ok,
    text: last.ok ? T("Condição atendida e estado atualizado no cenário fictício.", "Rule passed and fictional scenario updated.")
      : T(marketBlockReason(last, "pt"), marketBlockReason(last, "en")),
    next: last.ok ? "" : marketNextSteps(last.reasons, T)
  };

  function render() {
    return renderMarket({ m: marketDemo, notice: notice(), T, heading, fmt, esc });
  }

  function afterRender() {
    if (last && !last.ok) window.__lina?.say("alerta", marketBlockReason(last, "pt"), marketBlockReason(last, "en"));
    else if (guide === "pricing") window.__lina?.say("comparando", ...pricingGuide);
    else if (guide === "history") window.__lina?.say("comparando", ...historyGuide);
  }

  function onClick(el) {
    const action = el.dataset.action;
    if (!action?.startsWith("market-")) return;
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
    const entry = marketDemo.history[0];
    if (!entry) return {};
    const [pt, en] = marketActionLabels[entry.action];
    return { lastOperation: {
      pt: pt + (entry.result === "approved" ? " aprovada" : " bloqueada"),
      en: en + (entry.result === "approved" ? " approved" : " blocked")
    } };
  }

  return { render, onClick, afterRender, contextData };
}
