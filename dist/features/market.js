import { readMarketReserve, sendMarketTransfer } from '../sepolia-client.js';
import { ASSETS } from "./assets.js";
import { createMarketDemo, directTransfer, openMarketOffer, placeMarketBid, acceptMarketBid, cancelMarketOffer, expireMarketOffer, marketBlockReason } from "../market-demo.js";
import { renderMarket, renderInvestorMarket, marketActionLabels, marketNextSteps } from "../market-view.js";

const historyGuide = ["O histórico mostra todas as tentativas — aprovadas e bloqueadas. Transparência completa.", "The history shows every attempt, approved or blocked, so you can check what happened."];
const pricingGuide = ["O spread remunera a estrutura pelo serviço de liquidação. A penalidade incentiva a permanência no produto.", "The spread compensates the structure for settlement. The penalty encourages participants to stay in the product."];

const marketInventory = { "euro-liquidity": 15, "global-equity": 12 };
const marketBook = ASSETS.filter(asset => Object.hasOwn(marketInventory, asset.id));

export function createMarketPage({ app, T, fmt, fmtMoney = fmt, heading, esc, shell, investor, $, linaFeedback }) {
  let marketDemo = createMarketDemo();
  let last = null;
  let guide = null;
  let review = null;
  let investorNotice = null;
  const currencies = ["EUR", "GBP", "USD"];
  const scenarios = new Map();
  const divergentReserves = new Set();
  let selectedCurrency = "EUR";
  let p2pFeedback = null;
  let reserveInterval;
  let onChain = null;
  let transferBusy = false;
  let transferFields = { destination: "", quantity: "" };
  let reserveRequest = 0;
  const scenario = () => {
    if (!scenarios.has(selectedCurrency)) scenarios.set(selectedCurrency, createMarketDemo(Date.now(), selectedCurrency));
    return scenarios.get(selectedCurrency);
  };

  function renderP2P() {
    const demo = scenario();
    const { offer, wallets } = demo;
    const active = offer && !offer.closed;
    const supply = Object.values(wallets).reduce((total, wallet) => total + wallet.eur, 0);
    const divergent = divergentReserves.has(selectedCurrency);
    const custody = Math.max(0, supply - Number(divergent));
    const amount = units => investor.get().prefs.private ? "••••" : new Intl.NumberFormat(app?.lang ?? "pt-BR").format(units) + " " + selectedCurrency;
    return `<section class="surface invest-stack"><h2>${T("Transferência P2P", "P2P transfer")}</h2>
      <p>${T("Cenário fictício com remetente e comprador aprovados.", "Fictional scenario with an approved seller and buyer.")}</p>
      <label class="field" for="p2p-currency"><span>${T("Moeda", "Currency")}</span><select id="p2p-currency">
        ${currencies.map(currency => `<option ${currency === selectedCurrency ? "selected" : ""}>${currency}</option>`).join("")}
      </select></label>
      <p>${T("Remetente", "Sender")} · ${amount(wallets.seller.eur)} ·
        ${T("Comprador", "Buyer")} · ${amount(wallets.buyer.eur)}</p>
      <form data-market-form="p2p" class="button-row"><label>${T("Unidades", "Units")} <input name="quantity" type="number" value="5" min="1" step="1" required></label>
        <button class="btn">${T("Transferir ao comprador aprovado", "Transfer to approved buyer")}</button></form>
      <p>${active ? T("Oferta expira em", "Offer expires at") + " " + new Date(offer.expiresAt).toLocaleTimeString(app?.lang ?? "pt-BR")
        : T("Nenhuma oferta em aberto no cenário.", "No open offer in this scenario.")}</p>
      <div class="button-row">
        <button class="btn outline" data-action="p2p-open" ${active ? "disabled" : ""}>${T("Abrir oferta por 30 segundos", "Open offer for 30 seconds")}</button>
        <button class="btn outline" data-action="p2p-expire" ${active ? "" : "disabled"}>${T("Simular expiração da oferta", "Simulate offer expiry")}</button>
      </div>
      ${p2pFeedback ? `<p role="status">${esc(p2pFeedback)}</p>` : ""}
      <details class="invest-stack" ${onChain || transferBusy ? "open" : ""}>
        <summary>${T("Transferir em Sepolia", "Transfer on Sepolia")}</summary>
        <form data-market-form="sepolia-p2p" class="invest-stack">
          <label class="field"><span>${T("Carteira de destino aprovada", "Approved destination wallet")}</span>
            <input name="destination" placeholder="0x…" autocomplete="off" maxlength="42" required value="${esc(transferFields.destination)}"></label>
          <label class="field"><span>${T("Unidades de", "Units of")} ${selectedCurrency}</span>
            <input name="quantity" type="number" min="1" step="1" required value="${esc(transferFields.quantity)}"></label>
          <button class="btn outline" ${transferBusy ? "disabled" : ""}>${T("Revisar na carteira de teste", "Review in test wallet")}</button>
        </form>
        ${onChain ? `<p role="status">${esc(onChain.message)} ${onChain.link ? `<a href="${esc(onChain.link)}" target="_blank" rel="noopener noreferrer">Etherscan ↗</a>` : ""}</p>` : ""}
      </details>
      <p><a href="./testnet-market.html" target="_blank" rel="noopener noreferrer">${T("Operar em Sepolia", "Trade on Sepolia")} ↗</a></p>
    </section><section class="surface invest-stack"><h2>${T("Prova de Lastro", "Proof of Reserves")}</h2>
      <p id="market-reserve" role="status">${T("Consultando Sepolia…", "Checking Sepolia…")}</p>
      <p role="status">${T("Cenário local", "Local scenario")} · ${custody < supply ? T("Emissão pausada", "Minting paused") : T("Emissão ativa", "Minting active")} ·
        ${T("Custódia simulada", "Simulated custody")} ${amount(custody)} / ${T("Emitidas", "Issued")} ${amount(supply)}</p>
      <button class="btn outline" data-action="p2p-custody">${divergent ? T("Restaurar custódia simulada", "Restore simulated custody")
        : T("Simular divergência de custódia", "Simulate a custody shortfall")}</button></section>`;
  }

  async function refreshReserve() {
    const output = $("#market-reserve");
    if (!output) return;
    const request = ++reserveRequest;
    const currency = selectedCurrency;
    let label;
    try {
      const value = await readMarketReserve(currencies.indexOf(currency) + 1);
      const status = value.paused ? T("Emissão pausada", "Minting paused") : T("Emissão ativa", "Minting active");
      label = `Sepolia · ${currency} · ${status} · ${T("Custódia", "Custody")} ${value.custody} / ${T("Cotas emitidas", "Shares issued")} ${value.supply} · ${T("bloco", "block")} ${value.block}`;
    } catch (error) {
      label = error.message === "NOT_DEPLOYED" || error.message === "NO_RPC"
        ? T("Sepolia ainda não está configurada para leitura de lastro.", "Sepolia reserve reads are not configured yet.")
        : T("Leitura de lastro indisponível no momento.", "Reserve data is currently unavailable.");
    }
    if (request === reserveRequest && output.isConnected) output.textContent = label;
  }

  function onChange(event) {
    if (event.target.id !== "p2p-currency" || !currencies.includes(event.target.value)) return;
    selectedCurrency = event.target.value;
    p2pFeedback = null;
    shell();
    $("#p2p-currency")?.focus();
  }

  function renderP2PResult(result, pt, en) {
    p2pFeedback = result.ok ? T(pt, en) : T(marketBlockReason(result, "pt"), marketBlockReason(result, "en"));
    shell();
    if (!result.ok) linaFeedback?.("error", marketBlockReason(result, "pt"), marketBlockReason(result, "en"));
  }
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

  async function transferOnSepolia(form) {
    if (transferBusy) return;
    transferFields = { destination: form.elements.destination.value.trim(), quantity: form.elements.quantity.value };
    const asset = currencies.indexOf(selectedCurrency) + 1;
    transferBusy = true;
    onChain = { message: T("Aguardando a carteira de teste…", "Waiting for the test wallet…") };
    shell();
    try {
      const transfer = await sendMarketTransfer({ asset, destination: transferFields.destination, quantity: Number(transferFields.quantity) });
      onChain = { message: T("Enviada à rede. Confira a confirmação no explorador.", "Sent to the network. Check confirmation in the explorer."), link: transfer.explorerUrl };
    } catch (error) {
      const errors = {
        NO_WALLET: ["Conecte uma carteira de teste compatível.", "Connect a compatible test wallet."],
        TRANSFER_BLOCKED: ["O contrato bloqueou a transferência. Confira as aprovações e o saldo.", "The contract blocked the transfer. Check approvals and balance."],
        INVALID_TRANSFER: ["Confira endereço e quantidade.", "Check the address and quantity."],
        NOT_DEPLOYED: ["Configure o contrato de Mercado em Sepolia.", "Configure the Sepolia market contract."]
      };
      onChain = { message: T(...(errors[error.message] ?? ["A transferência não foi enviada.", "The transfer was not sent."])) };
    } finally {
      transferBusy = false;
      if (app?.page === "market") shell();
    }
  }

  function onSubmit(event) {
    const form = event.target;
    if (!form.dataset.marketForm) return;
    event.preventDefault();
    if (form.dataset.marketForm === "sepolia-p2p") {
      transferOnSepolia(form);
      return;
    }
    if (form.dataset.marketForm === "p2p") {
      const demo = scenario();
      demo.now = Date.now();
      const result = directTransfer(demo, "seller", "buyer", Number(form.elements.quantity.value));
      renderP2PResult(result, "Transferência concluída no cenário.", "Transfer completed in the scenario.");
      return;
    }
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
        review, offer: openListing(), notice: investorNotice, pro: portfolio.prefs.mode === "pro", privacy: portfolio.prefs.private }) + renderP2P();
  }

  function afterRender() {
    if (investor && app?.page === "market") {
      refreshReserve();
      reserveInterval ??= setInterval(refreshReserve, 20_000);
      return;
    }
    if (investor && app?.page !== "sandbox") return;
    if (last && !last.ok) linaFeedback?.("error", marketBlockReason(last, "pt"), marketBlockReason(last, "en"));
    else if (guide === "pricing") window.__lina?.say("comparando", ...pricingGuide);
    else if (guide === "history") window.__lina?.say("comparando", ...historyGuide);
  }

  function onClick(el) {
    const action = el.dataset.action;
    if (action === "p2p-custody") {
      if (!divergentReserves.delete(selectedCurrency)) divergentReserves.add(selectedCurrency);
      shell();
      return;
    }
    if (action === "p2p-open" || action === "p2p-expire") {
      const demo = scenario();
      demo.now = Date.now();
      if (action === "p2p-open") {
        const result = openMarketOffer(demo, 10);
        if (result.ok) result.offer.expiresAt = demo.now + 30_000;
        renderP2PResult(result, "Oferta aberta no cenário.", "Offer opened in the scenario.");
      } else if (demo.offer && !demo.offer.closed) {
        demo.now = Math.max(demo.now, demo.offer.expiresAt);
        renderP2PResult(expireMarketOffer(demo), "Oferta expirada. Unidades liberadas.", "Offer expired. Shares released.");
      }
      return;
    }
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

  return { render, renderSandbox, onClick, onSubmit, onChange, afterRender, contextData,
    onLeave() { clearInterval(reserveInterval); reserveInterval = undefined; reserveRequest++; },
    resetSession: () => { review = null; investorNotice = null; onChain = null; transferFields = { destination: "", quantity: "" }; scenarios.clear(); divergentReserves.clear(); } };
}
