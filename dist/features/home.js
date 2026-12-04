import { currencies } from "../currency.js";
import { cashFlowHistory, monthKey, monthlyPerformance, portfolioTotals, snapshotsInOrder } from "./investor-report.js";

const ranges = [["1M", 1], ["6M", 6], ["1A", 12], ["all", 0]];
const currencyColors = ["#076454", "#ca744b", "#729f8d", "#534989"];
const closedOrders = new Set(["settled", "completed", "canceled", "cancelled", "failed", "rejected"]);

function shiftMonth(period, offset) {
  const [year, month] = period.split("-").map(Number);
  return monthKey(new Date(Date.UTC(year, month - 1 + offset, 1)).toISOString());
}

function timelinePoints(values, floor, ceiling) {
  return values.map((value, index) => [
    1 + (98 * index) / Math.max(1, values.length - 1),
    94 - 88 * (value - floor) / (ceiling - floor)
  ]);
}

function lineShape(points, thickness = 0.7) {
  const top = points.map(([x, y]) => `${x}% ${y - thickness}%`);
  const bottom = [...points].reverse().map(([x, y]) => `${x}% ${y + thickness}%`);
  return `polygon(${[...top, ...bottom].join(",")})`;
}

export function createHomePage({ T, fmtMoney, image, app, nfmt, investor, learningProgress, esc, shell }) {
  let range = "6M";
  const locale = () => app.lang === "en" ? "en-US" : "pt-BR";
  const convert = (value, from, to) => investor.convertValue(value, from, to);
  const labelMonth = (period) => new Intl.DateTimeFormat(locale(), { month: "short", timeZone: "UTC" })
    .format(new Date(`${period}-01T00:00:00Z`));
  const percent = (value, signed = false) => new Intl.NumberFormat(locale(), {
    style: "percent", maximumFractionDigits: 1, ...(signed && { signDisplay: "exceptZero" })
  }).format(value);
  const statusLabel = (status) => ({
    pending: T("Pendente", "Pending"),
    initiated: T("Iniciado", "Initiated"),
    paid: T("Pagamento recebido", "Payment received"),
    processing: T("Em processamento", "Processing"),
    submitted: T("Enviado", "Submitted"),
    confirming: T("Em confirmação", "Confirming"),
    converting: T("Câmbio em andamento", "Exchange in progress"),
    scheduled: T("Agendada", "Scheduled"),
    open: T("Em aberto", "Open"),
    reserved: T("Reservada", "Reserved"),
    review: T("Em revisão", "Under review"),
    settling: T("Em liquidação", "Settling")
  })[status] ?? T("Em andamento", "In progress");

  function evolution(points, prefs) {
    if (prefs.private) return `<p class="portfolio-empty">${T("Valores ocultos pelo modo privacidade.", "Values hidden by privacy mode.")}</p>`;
    if (!points.some(point => point.total || point.contributed)) {
      return `<p class="portfolio-empty">${T("As movimentações da sua conta aparecerão aqui.", "Your account activity will appear here.")}</p>`;
    }
    const values = points.flatMap(point => [point.total, point.contributed]);
    const floor = Math.min(0, ...values), ceiling = Math.max(floor + 1, ...values);
    const totals = timelinePoints(points.map(point => point.total), floor, ceiling);
    const contributions = timelinePoints(points.map(point => point.contributed), floor, ceiling);
    const area = `polygon(1% 100%, ${totals.map(([x, y]) => `${x}% ${y}%`).join(",")}, 99% 100%)`;
    const ticks = [...new Set([0, Math.floor((points.length - 1) / 2), points.length - 1])];
    const last = points.at(-1);
    const initial = points[0].total;
    const change = value => initial ? percent(value / initial - 1, true) : "—";
    const label = T("Evolução patrimonial e total líquido aportado", "Portfolio value and net contributions");
    return `<div class="portfolio-chart" role="img" aria-label="${label}">
      <div class="portfolio-chart-area" style="clip-path:${area}"></div>
      <div class="portfolio-chart-line portfolio-chart-contributions" style="clip-path:${lineShape(contributions)}"></div>
      <div class="portfolio-chart-line portfolio-chart-total" style="clip-path:${lineShape(totals)}"></div>
    </div>
    <div class="portfolio-chart-ticks">${ticks.map(index => `<span>${esc(labelMonth(points[index].period))}</span>`).join("")}</div>
    <ul class="portfolio-legend"><li><i></i>${T("Patrimônio", "Portfolio value")} · ${fmtMoney(last.total, prefs.currency)} · ${change(last.total)}</li><li><i></i>${T("Aportes líquidos", "Net contributions")} · ${fmtMoney(last.contributed, prefs.currency)}</li></ul>
    <details class="portfolio-chart-details"><summary>${T("Ver dados do gráfico", "View chart data")}</summary><div class="table-wrap"><table class="data-table">
      <thead><tr><th>${T("Mês", "Month")}</th><th>${T("Patrimônio", "Portfolio value")}</th><th>${T("Aportes líquidos", "Net contributions")}</th><th>${T("Variação do patrimônio desde o início", "Portfolio value change since start")}</th></tr></thead>
      <tbody>${points.map(point => `<tr><th scope="row">${point.period}</th><td>${fmtMoney(point.total, prefs.currency)}</td><td>${fmtMoney(point.contributed, prefs.currency)}</td><td>${change(point.total)}</td></tr>`).join("")}</tbody>
    </table></div></details>`;
  }

  function allocation(totals, prefs) {
    if (prefs.private) return `<p class="portfolio-empty">${T("Valores ocultos pelo modo privacidade.", "Values hidden by privacy mode.")}</p>`;
    const entries = currencies.flatMap((code, index) => totals.allocation[code] > 0
      ? [{ code, value: totals.allocation[code], color: currencyColors[index] }]
      : []);
    if (!entries.length) return `<p class="portfolio-empty">${T("Sua alocação aparecerá após o primeiro aporte.", "Your allocation will appear after your first deposit.")}</p>`;
    const sum = entries.reduce((total, entry) => total + entry.value, 0);
    let angle = 0;
    const stops = entries.map(({ color, value }) => {
      const start = angle;
      angle += value / sum * 100;
      return `${color} ${start}% ${angle}%`;
    }).join(",");
    return `<div class="portfolio-donut" aria-hidden="true" style="--allocation:conic-gradient(${stops})"></div>
      <ul class="portfolio-allocation">${entries.map(({ code, value, color }) => `<li><i style="--swatch:${color}"></i><b>${code}</b><span>${fmtMoney(value, prefs.currency)}</span><small>${percent(value / sum)}</small></li>`).join("")}</ul>`;
  }

  function sparkline(position, snapshots, isPrivate) {
    if (isPrivate) return "";
    const values = snapshots.map(snapshot => snapshot.positions?.find(({ id }) => id === position.id)?.price).filter(Number.isFinite);
    if (values.length < 2) return "";
    const floor = Math.min(...values), ceiling = Math.max(floor + 0.01, ...values);
    return `<span class="portfolio-spark" role="img" aria-label="${T("Histórico do preço", "Price history")}"><i style="clip-path:${lineShape(timelinePoints(values, floor, ceiling), 3)}"></i></span>`;
  }

  function render() {
    const state = investor.get();
    const { prefs, positions, orders, movements, kyc } = state;
    const { currency } = prefs;
    const snapshots = snapshotsInOrder(state.snapshots ?? []);
    const totals = portfolioTotals(state, currency, convert);
    const months = monthlyPerformance(movements, currency, convert);
    const now = monthKey(new Date().toISOString());
    const start = shiftMonth(now, -(ranges.find(([key]) => key === range)[1] || 12));
    const earliest = [months[0]?.period, ...snapshots.map(snapshot => monthKey(snapshot.at))].filter(Boolean).sort()[0];
    const first = range === "all" && earliest ? shiftMonth(earliest, -1) : start;
    const periods = [];
    for (let month = first; month <= now; month = shiftMonth(month, 1)) periods.push(month);
    const history = cashFlowHistory(months, periods, totals.total, state.snapshots, currency, convert);
    if (history.length) history.at(-1).total = totals.total;
    const opening = history[0]?.total ?? 0;
    const netFlow = (history.at(-1)?.contributed ?? 0) - (history[0]?.contributed ?? 0);
    const periodMoves = months.filter(row => row.period > first);
    const measured = Math.abs(opening) > 0 || Math.abs(netFlow) > 0 || periodMoves.some(row => row.performance);
    const variation = measured ? totals.total - opening - netFlow : 0;
    const pending = orders.filter(order => !closedOrders.has(order.status));
    const insight = kyc.status === "verified" || kyc.status === "approved"
      ? pending.length ? T("Você pode acompanhar a liquidação das suas ordens aqui no portfólio.", "You can track order settlement here in your portfolio.")
        : T("O extrato mostra quanto da mudança no seu patrimônio veio de aportes, câmbio, ativos e taxas.", "Your statement shows how much of your portfolio change came from deposits, FX, assets and fees.")
      : T("Acompanhe a verificação da sua conta para concluir sua jornada de investimento.", "Check your account verification as you get ready to invest.");
    const actions = [
      ["pix", "↓", T("Depositar via Pix", "Deposit via Pix")],
      ["simulation", "⇄", T("Converter moeda", "Exchange currency")],
      ["assets", "↗", T("Investir", "Invest"), "buy"],
      ["assets", "↑", T("Resgatar", "Redeem"), "sell"]
    ];
    const learning = learningProgress?.();
    return `<div class="portfolio-view" id="investor-home">
      <header class="portfolio-title"><h1 tabindex="-1">${T("Meu portfólio", "My portfolio")}</h1><p>${T("Saldos, investimentos e movimentações em um só lugar.", "Balances, investments and activity in one place.")}</p></header>
      <section class="portfolio-verdict" aria-labelledby="portfolio-total-title">
        <div class="portfolio-verdict-main">
          <div><h2 id="portfolio-total-title">${T("Patrimônio total", "Total portfolio value")}</h2><strong class="portfolio-big-value" aria-live="polite">${fmtMoney(totals.total, currency)}</strong>
          <p>${prefs.private ? T("Valores ocultos", "Values hidden") : measured
            ? `<b>${variation > 0 ? "+" : ""}${fmtMoney(variation, currency)}${opening > 0 ? ` · ${percent(variation / opening, true)}` : ""}</b> ${T("no período, excluindo aportes e retiradas", "for the period, excluding deposits and withdrawals")}`
            : T("Ainda sem variação registrada no período", "No change recorded for this period yet")}</p></div>
          <div class="portfolio-ranges" role="group" aria-label="${T("Período do patrimônio", "Portfolio period")}">${ranges.map(([key]) => `<button type="button" data-home-period="${key}" aria-pressed="${key === range}">${key === "all" ? T("Tudo", "All") : key === "1A" ? T("1A", "1Y") : key}</button>`).join("")}</div>
        </div>
        <div class="portfolio-breakdown"><div><span>${T("Saldo em conta global", "Global account balance")}</span><b>${fmtMoney(totals.cash, currency)}</b></div><div><span>${T("Investido em ativos", "Invested in assets")}</span><b>${fmtMoney(totals.invested, currency)}</b></div></div>
      </section>
      <section class="portfolio-actions" aria-label="${T("Ações rápidas", "Quick actions")}">${actions.map(([page, icon, label, side]) => `<button type="button" data-key="quick-${page}-${side || "open"}" data-page="${page}"${side ? ` data-asset-side="${side}"` : ""}><span aria-hidden="true">${icon}</span>${label}</button>`).join("")}</section>
      <div class="portfolio-columns">
        <section class="surface portfolio-surface"><h2>${T("Evolução patrimonial", "Portfolio history")}</h2>${evolution(history, prefs)}</section>
        <section class="surface portfolio-surface"><h2>${T("Alocação por moeda", "Allocation by currency")}</h2>${allocation(totals, prefs)}</section>
      </div>
      <div class="portfolio-columns">
        <section class="surface portfolio-surface"><div class="portfolio-card-title"><h2>${T("Minhas posições", "My positions")}</h2><button type="button" class="portfolio-link" data-page="token">${T("Ver carteira", "View holdings")}</button></div>
        ${positions.length ? `<ul class="portfolio-positions">${positions.map(position => `<li><span class="portfolio-position-icon" aria-hidden="true">${esc(position.currency)}</span><div><b>${esc(position.name)}</b><small>${prefs.private ? T("Quantidade oculta", "Quantity hidden") : T(`${nfmt(position.quantity)} cotas`, `${nfmt(position.quantity)} shares`)}</small></div>${sparkline(position, snapshots, prefs.private)}<strong>${fmtMoney(convert(position.quantity * position.price, position.currency, currency), currency)}</strong></li>`).join("")}</ul>` : `<p class="portfolio-empty">${T("Você ainda não tem posições nesta carteira.", "You have no positions in this portfolio yet.")}</p>`}</section>
        <section class="surface portfolio-surface"><div class="portfolio-card-title"><h2>${T("Ordens em curso", "Open orders")}</h2><button type="button" class="portfolio-link" data-page="statement">${T("Ver extrato", "View statement")}</button></div>
        ${pending.length ? `<ul class="portfolio-orders">${pending.map(order => `<li><div><b>${esc(T(order.label, order.labelEn || order.label) || T("Ordem", "Order"))}</b><small>${statusLabel(order.status)}</small></div><strong>${fmtMoney(convert(order.amount, order.currency, currency), currency)}</strong></li>`).join("")}</ul>` : `<p class="portfolio-empty">${T("Nenhuma ordem aguardando liquidação.", "No orders are awaiting settlement.")}</p>`}</section>
      </div>
      <aside class="portfolio-lina"><img src="${image("rosto")}" alt=""><div><h2>${T("Lina, sua copiloto", "Lina, your copilot")}</h2><p>${insight}</p></div><button type="button" class="btn outline" data-page="education">${T("Aprender com a Lina", "Learn with Lina")}${learning ? ` <span>${learning.completed}/${learning.total}</span>` : ""}</button></aside>
    </div>`;
  }

  function onClick(element) {
    const selected = element.dataset.homePeriod;
    if (!ranges.some(([key]) => key === selected) || selected === range) return;
    range = selected;
    shell();
  }

  return { render, onClick };
}
