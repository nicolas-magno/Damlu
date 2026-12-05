import { quotePurchaseFunding } from "../currency.js";

export const ASSETS = [
  { id: "damlu-usd", name: "Damlu Treasury USD", currency: "USD", price: 10, risk: "low", liquidity: "daily", settlement: "T+1",
    type: ["Renda fixa", "Fixed income"], summary: ["Cota com exposição a títulos de curto prazo do Tesouro dos EUA.", "Share with exposure to short-term US Treasury securities."],
    exposure: ["Risco de juros e variação do dólar frente ao real.", "Interest rate risk and changes in the dollar against the real."],
    history: [9.68, 9.74, 9.72, 9.81, 9.87, 9.94, 9.91, 10] },
  { id: "global-equity", name: "Global Equity ETF", currency: "USD", price: 50, risk: "high", liquidity: "daily", settlement: "T+2",
    type: ["Ações globais", "Global equities"], summary: ["Cesta de ações globais de diferentes setores e regiões.", "Basket of global equities from different sectors and regions."],
    exposure: ["As ações podem perder valor. O dólar também pode variar frente ao real.", "Equities can lose value. The dollar can also fluctuate against the real."],
    history: [43, 46, 44.7, 48.4, 46.9, 52, 49.2, 50] },
  { id: "euro-liquidity", name: "Euro Liquidity", currency: "EUR", price: 25, risk: "low", liquidity: "daily", settlement: "T+1",
    type: ["Liquidez em euro", "Euro liquidity"], summary: ["Cota de instrumentos de renda fixa de curto prazo em euros.", "Share in short-term fixed income instruments in euros."],
    exposure: ["Risco de juros e de variação do euro frente ao real.", "Interest rate risk and changes in the euro against the real."],
    history: [24.61, 24.72, 24.78, 24.77, 24.87, 24.93, 24.96, 25] },
  { id: "us-real-estate", name: "Cota Imobiliária EUA", currency: "USD", price: 100, risk: "medium", liquidity: "windows", settlement: "T+2",
    type: ["Imóveis", "Real estate"], summary: ["Exposição a uma carteira demonstrativa de imóveis nos EUA.", "Exposure to a demo portfolio of US properties."],
    exposure: ["Risco de vacância, desvalorização dos imóveis e variação cambial.", "Vacancy, falling property values and exchange rate risk."],
    history: [96, 100, 103, 99, 97, 102, 101, 100] }
];

export function filterAssets({ risk = "", currency = "", liquidity = "" } = {}) {
  return ASSETS.filter(asset => (!risk || asset.risk === risk) &&
    (!currency || asset.currency === currency) && (!liquidity || asset.liquidity === liquidity));
}

export function createAssetsPage({ T, $, shell, heading, esc, fmtMoney, investor, navigate }) {
  const filters = { risk: "", currency: "", liquidity: "" };
  let asset, review, success;
  let side = "buy";
  let quantity = "1";
  let error = "";

  const asText = pair => T(...pair);
  const assetName = item => item.id === "us-real-estate" ? T(item.name, "US Real Estate Share") : item.name;
  const risks = () => ({ low: T("Baixo", "Low"), medium: T("Moderado", "Moderate"), high: T("Alto", "High") });
  const liquidity = () => ({ daily: T("Diária", "Daily"), windows: T("Por janela", "Scheduled windows") });
  const holding = item => investor.get().positions.find(position => position.id === item.id);
  const amountOf = item => holding(item)?.availableQuantity ?? holding(item)?.quantity ?? 0;
  const visibleQuantity = value => investor.get().prefs.private ? "••••" : value;

  function select(id, label, values) {
    return `<div class="field"><label for="assets-${id}">${label}</label><select id="assets-${id}" data-asset-filter="${id}">
      <option value="">${T("Todos", "All")}</option>${Object.entries(values).map(([key, value]) => `<option value="${key}" ${filters[id] === key ? "selected" : ""}>${value}</option>`).join("")}</select></div>`;
  }

  function card(item) {
    return `<article class="surface invest-asset-card">
      <span class="invest-asset-type">${asText(item.type)} <span>${item.currency}</span></span>
      <div><h2>${assetName(item)}</h2><p>${asText(item.summary)}</p></div>
      <dl class="invest-asset-meta"><div><dt>${T("Risco", "Risk")}</dt><dd>${risks()[item.risk]}</dd></div>
      <div><dt>${T("Liquidez", "Liquidity")}</dt><dd>${liquidity()[item.liquidity]}</dd></div>
      <div><dt>${T("Preço por cota", "Price per share")}</dt><dd>${fmtMoney(item.price, item.currency)}</dd></div></dl>
      <button class="btn outline" data-invest-asset="${item.id}">${side === "sell" ? T("Ver resgate", "View redemption") : T("Ver ativo", "View asset")} →</button>
    </article>`;
  }

  function catalog() {
    const items = filterAssets(filters).filter(item => side === "buy" || holding(item)?.quantity > 0);
    return `<div class="surface invest-filter">
      <div role="group" aria-label="${T("Mostrar ativos", "Show assets")}" class="invest-toggle">
        <button class="tab ${side === "buy" ? "active" : ""}" aria-pressed="${side === "buy"}" data-asset-side="buy">${T("Catálogo", "Catalog")}</button>
        <button class="tab ${side === "sell" ? "active" : ""}" aria-pressed="${side === "sell"}" data-asset-side="sell">${T("Resgatar posições", "Redeem holdings")}</button>
      </div>
      <div class="invest-filters">
        ${select("risk", T("Risco", "Risk"), risks())}${select("currency", T("Moeda", "Currency"), { USD: "USD", EUR: "EUR" })}${select("liquidity", T("Liquidez", "Liquidity"), liquidity())}
      </div></div>
      <p class="invest-count" role="status">${items.length} ${items.length === 1 ? T("ativo encontrado", "asset found") : T("ativos encontrados", "assets found")}</p>
      ${items.length ? `<div class="invest-catalog">${items.map(card).join("")}</div>` : `<div class="surface">
        <p>${side === "sell" ? T("Nenhuma posição do catálogo corresponde aos filtros. Consulte os recibos do Pix para resgatar cotas de emissão direta.", "No catalog positions match your filters. Check Pix receipts to redeem shares issued directly.") : T("Nenhum ativo corresponde aos filtros.", "No assets match your filters.")}</p>
        ${side === "sell" ? `<button class="btn outline" data-page="pix">${T("Abrir histórico Pix", "Open Pix history")}</button>` : ""}</div>`}`;
  }

  function chart(item) {
    const returnPct = (item.history.at(-1) / item.history[0] - 1) * 100;
    return `<section class="invest-history" aria-labelledby="asset-history-title">
      <div class="invest-history-head"><h3 id="asset-history-title">${T("Histórico simulado", "Simulated history")}</h3>
      <b>${investor.get().prefs.private ? "••••" : `${returnPct >= 0 ? "+" : ""}${new Intl.NumberFormat(T("pt-BR", "en-US"), { maximumFractionDigits: 2 }).format(returnPct)}%`}</b></div>
      ${investor.get().prefs.private ? `<p class="muted">${T("Valores ocultos", "Values hidden")}</p>` : `<canvas id="asset-chart" width="640" height="200" role="img" aria-label="${T("Preço simulado por cota, de oito meses atrás até hoje.", "Simulated share price from eight months ago to today.")}"></canvas>
      <div class="invest-chart-label"><span>${T("8 meses", "8 months ago")} · ${fmtMoney(item.history[0], item.currency)}</span>
      <span>${T("Hoje", "Today")} · ${fmtMoney(item.history.at(-1), item.currency)}</span></div>
      <details class="invest-explain"><summary>${T("Ver dados do gráfico", "View chart data")}</summary>
        <ul class="line-list">${item.history.map((price, index) => {
          const variation = new Intl.NumberFormat(T("pt-BR", "en-US"), { style: "percent", signDisplay: "exceptZero", maximumFractionDigits: 2 })
            .format(price / item.history[0] - 1);
          return `<li><span>${index === item.history.length - 1 ? T("Hoje", "Today") : T(`Ponto ${index + 1}`, `Point ${index + 1}`)}</span>
            <b>${fmtMoney(price, item.currency)} · ${variation}</b></li>`;
        }).join("")}</ul>
      </details>`}
    </section>`;
  }

  function paintChart() {
    const canvas = $("#asset-chart");
    const ctx = canvas?.getContext("2d");
    if (!ctx || !asset) return;
    const { width, height } = canvas;
    const history = asset.history;
    const min = Math.min(...history);
    const range = Math.max(...history) - min || 1;
    const coordinates = history.map((value, i) => [14 + ((width - 28) / (history.length - 1)) * i,
      height - 22 - ((value - min) / range) * (height - 42)]);
    ctx.clearRect(0, 0, width, height);
    ctx.strokeStyle = "#dce9e3";
    for (const row of [0.18, 0.43, 0.68, 0.93]) {
      ctx.beginPath();
      ctx.moveTo(0, row * height);
      ctx.lineTo(width, row * height);
      ctx.stroke();
    }
    function drawLine() {
      ctx.beginPath();
      coordinates.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    }
    drawLine();
    ctx.lineTo(coordinates.at(-1)[0], height);
    ctx.lineTo(coordinates[0][0], height);
    ctx.closePath();
    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, "#aad6c4");
    gradient.addColorStop(1, "#e9f3ef");
    ctx.fillStyle = gradient;
    ctx.fill();
    drawLine();
    ctx.lineJoin = "round";
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#28745d";
    ctx.stroke();
  }

  function details(item) {
    return `<section class="surface invest-stack" aria-labelledby="asset-detail-title">
      <p class="invest-asset-type">${asText(item.type)} <span>${item.currency}</span></p>
      <div><h2 id="asset-detail-title" tabindex="-1">${assetName(item)}</h2><p>${asText(item.summary)}</p></div>
      ${chart(item)}
      <dl class="invest-facts">
        <div><dt>${T("Risco", "Risk")} · ${risks()[item.risk]}</dt><dd>${asText(item.exposure)}</dd></div>
        <div><dt>${T("Liquidez e carência", "Liquidity and lockup")}</dt><dd>${item.liquidity === "daily"
          ? T("Resgate diário para cotas compradas no catálogo.", "Daily redemption for shares purchased in the catalog.")
          : T("Liquidez por janelas no cenário do ativo. A boleta registra a simulação na hora.", "Scheduled windows in the asset scenario. The ticket records the demo immediately.")}</dd></div>
        <div><dt>${T("Tributação", "Taxes")}</dt><dd>${T("A ordem usa valores fictícios e não calcula retenção. Consulte a Central Fiscal para ver os registros da conta demonstrativa.", "This demo order does not calculate withholding. Visit the Tax Center for records from the fictional account.")}</dd></div>
      </dl>

    </section>`;
  }

  function tradeQuote() {
    const units = Number(quantity);
    if (!asset || !Number.isFinite(units) || units < 0.0001 || units > 100000 || units !== Number(units.toFixed(4))) return null;
    const subtotal = Math.round(units * asset.price * 100) / 100;
    if (subtotal <= 0) return null;
    const fee = Math.round(subtotal * 0.005 * 100) / 100;
    const total = Math.round((subtotal + (side === "buy" ? fee : -fee)) * 100) / 100;
    const { balances } = investor.get();
    const missing = Math.round((total - balances[asset.currency]) * 100) / 100;
    const funding = side === "buy" ? quotePurchaseFunding(total, asset.currency, balances) : null;
    return { units, subtotal, fee, total, asset, side, funding,
      insufficient: side === "buy" && missing > 0 && (!funding || funding.debit > balances.BRL) };
  }

  function totals(q) {
    return q ? `${visibleQuantity(q.units)} ${q.units === 1 ? T("cota", "share") : T("cotas", "shares")} · ${fmtMoney(q.total, asset.currency)}` : "–";
  }

  function ticket(item) {
    const hideAmounts = investor.get().prefs.private;
    const q = tradeQuote();
    const balance = investor.get().balances[item.currency] ?? 0;
    return `<section class="surface invest-stack" aria-labelledby="assets-ticket">
      <h2 id="assets-ticket">${T("Boleta", "Order ticket")}</h2>
      <div class="invest-toggle" role="group" aria-label="${T("Operação", "Operation")}">
        <button class="tab ${side === "buy" ? "active" : ""}" aria-pressed="${side === "buy"}" data-asset-side="buy">${T("Comprar", "Buy")}</button>
        <button class="tab ${side === "sell" ? "active" : ""}" aria-pressed="${side === "sell"}" data-asset-side="sell">${T("Resgatar", "Redeem")}</button></div>
      <p class="muted">${side === "buy" ? `${T("Saldo disponível", "Available balance")} · ${fmtMoney(balance, item.currency)}`
        : `${T("Cotas disponíveis para resgate", "Shares available to redeem")} · ${visibleQuantity(amountOf(item))}`}</p>
      ${side === "sell" && item.id === "damlu-usd" ? `<div class="callout">${T("Cotas recebidas por emissão direta via Pix seguem carência de 30 dias e podem ser resgatadas no recibo do Pix.", "Shares issued directly via Pix have a 30-day lockup and can be redeemed from the Pix receipt.")}
        <button class="btn outline" data-page="pix">${T("Abrir histórico Pix", "Open Pix history")}</button></div>` : ""}
      <div class="field"><label for="assets-quantity">${T("Quantidade de cotas", "Number of shares")}</label>
      <input id="assets-quantity" type="number" inputmode="decimal" min="0.0001" max="100000" step="0.0001" value="${investor.get().prefs.private ? "" : esc(quantity)}"></div>
      <p class="invest-preview" id="assets-total" role="status">${totals(q)}</p>
      <p class="muted">${T("Preço unitário", "Unit price")} ${fmtMoney(item.price, item.currency)} · ${T("Tarifa simulada", "Simulated fee")} ${T("0,5%", "0.5%")}</p>
      ${hideAmounts ? `<p class="muted">${T("Mostre os valores no cabeçalho para revisar a ordem.", "Show amounts in the header to review the order.")}</p>` : ""}
      <button class="btn" id="assets-start-review" data-action="asset-review" ${q && !hideAmounts && (side === "buy" || amountOf(item) > 0) ? "" : "disabled"}>${T("Revisar ordem", "Review order")}</button>
      ${error ? `<p role="alert" class="result warn">${esc(error)}</p>` : ""}
      ${success ? `<p role="status" class="result">${success.side === "buy" ? T("Compra registrada na carteira.", "Purchase added to your portfolio.") : T("Resgate registrado e saldo creditado na Conta Global.", "Redemption recorded and balance credited to your Global Account.")}</p>
        <button class="btn outline" data-page="token">${T("Ver carteira", "View portfolio")}</button>` : ""}
    </section>`;
  }

  function reviewDialog(q) {
    return `<dialog id="assets-review" class="bridge-dialog invest-dialog" aria-labelledby="assets-review-title">
      <h2 id="assets-review-title">${T("Revise sua ordem simulada", "Review your demo order")}</h2>
      <dl class="invest-facts">
        ${q.funding ? `<div><dt>${T("Conversão para completar a compra", "Exchange to fund the purchase")}</dt>
          <dd>${fmtMoney(q.funding.debit, "BRL")} → ${fmtMoney(q.funding.credit, q.asset.currency)} · Spread 2% ·
          IOF ${fmtMoney(q.funding.iof, "BRL")} · ${T("Tarifa de câmbio", "Exchange fee")} ${fmtMoney(q.funding.fee, "BRL")}</dd></div>` : ""}
        <div><dt>${q.side === "buy" ? T("Quanto pago?", "How much do I pay?") : T("Quanto recebo?", "How much do I receive?")}</dt>
          <dd><b>${fmtMoney(q.total, q.asset.currency)}</b> · ${T("Valor das cotas", "Share value")} ${fmtMoney(q.subtotal, q.asset.currency)} · ${T("Tarifa", "Fee")} ${fmtMoney(q.fee, q.asset.currency)}</dd></div>
        <div><dt>${T("Qual é o ativo?", "Which asset?")}</dt><dd>${assetName(q.asset)} · ${visibleQuantity(q.units)} ${T("cota(s)", "share(s)")}</dd></div>
        <div><dt>${T("Quando liquida?", "When does it settle?")}</dt>
          <dd>${q.asset.settlement} · ${T("Prazo do cenário. O saldo da demonstração é atualizado na hora.", "Scenario settlement time. Your demo balance updates immediately.")}</dd></div>
        <div><dt>${T("Quais são os riscos e a carência?", "What are the risks and lockup?")}</dt><dd>${asText(q.asset.exposure)}
          ${q.asset.liquidity === "daily" ? T("As cotas do catálogo têm liquidez diária.", "Catalog shares have daily liquidity.")
            : T("Os resgates do cenário seguem janelas de liquidez.", "Redemptions in the scenario follow liquidity windows.")}</dd></div>
      </dl>
      ${q.insufficient ? `<p role="alert">${T("Saldo insuficiente para esta ordem. Deposite ou reduza a quantidade.", "Insufficient funds for this order. Deposit or reduce the quantity.")}</p>` : ""}
      <div class="button-row"><button class="btn outline" data-action="asset-cancel" autofocus>${T("Voltar", "Back")}</button>
      <button class="btn" data-action="asset-confirm" ${q.insufficient || investor.get().prefs.private ? "disabled" : ""}>${q.side === "buy" ? T("Investir", "Invest") : T("Resgatar", "Redeem")} ${fmtMoney(q.total, q.asset.currency)} · ${assetName(q.asset)}</button></div>
    </dialog>`;
  }

  function render() {
    return `${heading(T("INVESTIR", "INVEST"), T("Explorar ativos", "Explore assets"),
      T("Compare ativos internacionais e simule ordens com o saldo da sua Conta Global.", "Compare international assets and place demo orders using your Global Account balance."), "explicando")}
      ${asset ? `<button class="btn outline invest-back" data-action="asset-back">← ${T("Voltar à lista", "Back to list")}</button>
      <div class="invest-layout">${details(asset)}${ticket(asset)}</div>` : catalog()}${review ? reviewDialog(review) : ""}`;
  }

  function cancelReview() {
    review = null;
    shell();
    $("#assets-start-review")?.focus();
  }

  function openAsset(id) {
    const item = ASSETS.find(candidate => candidate.id === id);
    if (id && !item) return;
    asset = item ?? null;
    quantity = item && side === "sell" && amountOf(item) > 0 ? String(Math.min(1, amountOf(item))) : "1";
    review = null;
    error = "";
    success = null;
  }

  function onClick(el) {
    const { investAsset, assetSide, action } = el.dataset;
    if (investAsset) {
      if (navigate) { navigate("assets", side, investAsset); return; }
      openAsset(investAsset);
    } else if (assetSide === "buy" || assetSide === "sell") {
      side = assetSide;
    } else if (action === "asset-back") {
      const prev = asset?.id;
      if (navigate) { navigate("assets", side); $(`[data-invest-asset="${prev}"]`)?.focus(); return; }
      asset = null;
      success = null;
      error = "";
      shell();
      $(`[data-invest-asset="${prev}"]`)?.focus();
      return;
    } else if (action === "asset-review") {
      const q = tradeQuote();
      if (!q || investor.get().prefs.private) return;
      review = q;
      error = "";
      shell();
      return;
    } else if (action === "asset-cancel") {
      cancelReview();
      return;
    } else if (action === "asset-confirm" && review && !review.insufficient && !investor.get().prefs.private) {
      const q = review;
      review = null;
      const item = q.asset;
      const result = investor.trade({ side: q.side, id: item.id, name: item.name, currency: item.currency,
        quantity: q.units, price: item.price, fee: q.fee, funding: q.funding,
        label: `${q.side === "buy" ? T("Compra", "Purchase") : T("Resgate", "Redemption")} · ${assetName(item)}` });
      success = result.ok ? q : null;
      error = result.ok ? "" : q.side === "buy"
        ? T("O saldo mudou ou é insuficiente. Revise novamente a ordem.", "Your balance changed or is insufficient. Review the order again.")
        : T("A quantidade excede as cotas disponíveis. Revise a posição e tente novamente.", "The quantity exceeds the available shares. Review your holdings and try again.");
      shell();
      $("#assets-ticket")?.scrollIntoView({ block: "nearest", behavior: "instant" });
      return;
    } else return;
    error = "";
    success = null;
    shell();
    if (investAsset) $("#asset-detail-title")?.focus();
  }

  function onInput(event) {
    if (event.target.id !== "assets-quantity") return;
    quantity = event.target.value;
    const q = tradeQuote();
    $("#assets-total").textContent = totals(q);
    $("#assets-start-review").disabled = !q || investor.get().prefs.private || (side === "sell" && amountOf(asset) <= 0);
  }

  function onChange(event) {
    const key = event.target.dataset.assetFilter;
    if (!key) return;
    filters[key] = event.target.value;
    shell();
  }

  function afterRender() {
    paintChart();
    const dialog = $("#assets-review");
    if (dialog && !dialog.open) {
      dialog.addEventListener("cancel", event => {
        event.preventDefault();
        cancelReview();
      });
      dialog.showModal();
    }
  }

  function openMode(mode) {
    side = mode === "sell" ? "sell" : "buy";
    asset = null;
    review = null;
    success = null;
    error = "";
    Object.keys(filters).forEach(key => { filters[key] = ""; });
  }

  return { render, onInput, onChange, onClick, afterRender, openMode, openAsset,
    contextData: () => asset ? { asset: assetName(asset), currency: asset.currency, type: asText(asset.type) } : {} };
}
