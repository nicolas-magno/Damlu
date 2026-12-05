import { makeStatements } from "../domain.js";
import { fiscalSummary, monthKey, monthlyPerformance, movementFee, portfolioTotals, snapshotsInOrder } from "./investor-report.js";

const components = [
  ["asset", "Efeito do ativo", "Asset effect"],
  ["fx", "Efeito do câmbio", "FX effect"],
  ["fee", "Taxas", "Fees"],
  ["contribution", "Aportes", "Deposits"],
  ["withdrawal", "Retiradas", "Withdrawals"],
  ["redemption", "Resgates", "Redemptions"]
];

const demoSources = { asset: 1, fx: 2, fee: 5, contribution: 3, redemption: 4 };
const movementKinds = {
  asset: ["asset-effect", "dividend"], fx: ["fx-effect"], fee: ["fee", "withholding-tax"],
  contribution: ["deposit", "issuance", "succession-portability", "succession-redemption"], withdrawal: ["withdrawal"], redemption: ["sell", "redeem", "redemption"]
};

const emptyRow = (period) => ({
  period, asset: 0, fx: 0, fee: 0, contribution: 0, withdrawal: 0, redemption: 0, performance: 0, entries: []
});

function download(filename, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csvValue(value) {
  const text = value == null ? "" : String(value);
  const escaped = typeof value === "string" && /^[\s]*[=+\-@]/.test(text) ? "'" + text : text;
  return '"' + escaped.replaceAll('"', '""') + '"';
}

export function createStatementPage({ app, T, fmtMoney, image, esc, shell, investor, nfmt }) {
  const demoStatements = makeStatements();
  const ui = { tab: "performance", demo: "ana", period: "", source: "", year: new Date().getFullYear() };
  const locale = () => app.lang === "en" ? "en-US" : "pt-BR";
  const month = (period) => new Intl.DateTimeFormat(locale(), { year: "numeric", month: "long", timeZone: "UTC" })
    .format(new Date(`${period}-01T00:00:00Z`));
  const convert = (value, from, to) => investor.convertValue(value, from, to);
  const latestStatement = () => demoStatements[ui.demo || "ana"].at(-1);
  const money = (value, currency, signed = false) => (signed && !investor.get().prefs.private && value > 0 ? "+" : "") + fmtMoney(value, currency);

  function statementData(state) {
    const { currency } = state.prefs;
    if (ui.demo) {
      const fixture = demoStatements[ui.demo];
      const rows = fixture.map(row => {
        const format = (value) => convert(value / 100, "BRL", currency);
        const values = {
          asset: row.assetCents, fx: row.fxCents, fee: -row.feeCents,
          contribution: row.contributionCents, withdrawal: 0, redemption: -row.withdrawalCents
        };
        return {
          period: row.period,
          opening: format(row.openingCents), closing: format(row.closingCents),
          closingBRL: row.closingCents / 100, closingUSD: row.closingUSDCents / 100,
          ...Object.fromEntries(Object.entries(values).map(([key, cents]) => [key, format(cents)])),
          performance: format(values.asset + values.fx + values.fee),
          entries: [
            { id: row.sources[0], label: T("Saldo inicial", "Opening balance"), amount: row.openingCents / 100, currency: "BRL" },
            ...components.filter(([key]) => key in demoSources).map(([key, pt, en]) => ({ id: row.sources[demoSources[key]], component: key, label: T(pt, en), amount: values[key] / 100, currency: "BRL" }))
          ]
        };
      });
      return { rows, fixture };
    }
    const rows = monthlyPerformance(state.movements, currency, convert);
    const current = monthKey(new Date().toISOString());
    if (!rows.some(row => row.period === current)) rows.push(emptyRow(current));
    rows.sort((a, b) => a.period.localeCompare(b.period));
    const snapshots = snapshotsInOrder(state.snapshots ?? []);
    for (const row of rows) {
      const snapshot = snapshots.findLast(({ at }) => monthKey(at) <= row.period);
      const balance = row.period === current ? state : snapshot;
      if (!balance) continue;
      row.closing = portfolioTotals(balance, currency, convert).total;
      row.closingBRL = currency === "BRL" ? row.closing : portfolioTotals(balance, "BRL", convert).total;
      row.closingUSD = currency === "USD" ? row.closing : portfolioTotals(balance, "USD", convert).total;
    }
    return { rows, fixture: null };
  }

  function selectedRow(rows) {
    return rows.find(row => row.period === ui.period) || rows.at(-1);
  }

  function narration(row, prefs) {
    if (prefs.private) return T("Os valores deste extrato estão ocultos pelo modo privacidade.", "Statement values are hidden by privacy mode.");
    if (!row.entries.length) return T(`Em ${month(row.period)}, nenhuma movimentação foi registrada.`, `There was no recorded activity in ${month(row.period)}.`);
    const { currency } = prefs;
    const activity = T(
      `Em ${month(row.period)}, os aportes foram de ${money(row.contribution, currency)} e as retiradas de ${money(-row.withdrawal, currency)}.`,
      `In ${month(row.period)}, deposits totaled ${money(row.contribution, currency)} and withdrawals totaled ${money(-row.withdrawal, currency)}.`
    );
    const performance = T(
      `O efeito dos ativos foi de ${money(row.asset, currency, true)}, a variação cambial foi de ${money(row.fx, currency, true)} e as taxas somaram ${money(-row.fee, currency)}.`,
      `The asset effect was ${money(row.asset, currency, true)}, the FX effect was ${money(row.fx, currency, true)}, and fees totaled ${money(-row.fee, currency)}.`
    );
    return activity + " " + performance + (row.redemption
      ? T(` Seus resgates transferiram ${money(-row.redemption, currency)} da carteira para o saldo da conta.`, ` Redemptions moved ${money(-row.redemption, currency)} from investments into your cash balance.`)
      : "");
  }

  function componentValue(row, key, prefs) {
    const value = money(row[key], prefs.currency, true);
    const activity = components.reduce((total, [id]) => total + Math.abs(row[id]), 0);
    if (prefs.private || !activity) return value;
    const share = new Intl.NumberFormat(locale(), { style: "percent", maximumFractionDigits: 1 }).format(Math.abs(row[key]) / activity);
    return `${value} · ${share}`;
  }

  function renderChart(rows, row, prefs) {
    const display = rows.slice(-12);
    if (!display.includes(row)) display.unshift(row);
    let peak = 1;
    for (const item of display) {
      const values = components.map(([key]) => item[key]);
      peak = Math.max(peak, ...[1, -1].map(sign => values.reduce((sum, value) => sum + Math.max(0, value * sign), 0)));
    }
    function stack(item, sign) {
      return components.filter(([key]) => item[key] * sign > 0).map(([key]) =>
        `<i class="statement-part statement-part--${key}" style="flex-basis:${100 * Math.abs(item[key]) / peak}%"></i>`).join("");
    }
    return `<section class="surface portfolio-surface"><h2>${T("O que moveu seu patrimônio", "What moved your portfolio")}</h2>
      <ul class="statement-legend">${components.map(([key, pt, en]) => `<li><i class="statement-part statement-part--${key}"></i>${T(pt, en)}</li>`).join("")}</ul>
      ${prefs.private ? `<p class="portfolio-empty">${T("Valores ocultos pelo modo privacidade.", "Values hidden by privacy mode.")}</p>`
        : !rows.some(item => components.some(([key]) => item[key])) ? `<p class="portfolio-empty">${T("As movimentações e os efeitos registrados aparecerão aqui.", "Recorded transactions and performance effects will appear here.")}</p>`
          : `<div class="statement-chart"><div class="statement-axis" aria-hidden="true"><span>+${money(peak, prefs.currency)}</span><span>0</span><span>${money(-peak, prefs.currency)}</span></div><div class="statement-bars" style="--months:${display.length}">
          ${display.map(item => {
            const label = month(item.period) + " · " + components.map(([key, pt, en]) => T(pt, en) + " " + componentValue(item, key, prefs)).join(", ");
            return `<button type="button" data-key="bar-${item.period}" data-statement-period="${item.period}" aria-pressed="${item === row}" aria-label="${esc(label)}" title="${esc(label)}"><span class="statement-positive" aria-hidden="true">${stack(item, 1)}</span><span class="statement-negative" aria-hidden="true">${stack(item, -1)}</span><small>${item.period.slice(5)}</small></button>`;
          }).join("")}
        </div></div>`}
    </section>`;
  }

  function movementName(entry) {
    return ({
      deposit: T("Aporte via Pix", "Pix deposit"),
      issuance: T("Aporte com emissão de cotas", "Contribution with share issuance"),
      conversion: T("Conversão de moeda", "Currency exchange"),
      buy: T("Compra de ativo", "Asset purchase"),
      sell: T("Venda de ativo", "Asset sale"),
      redemption: T("Resgate para a conta global", "Redemption into global account"),
      market: T("Mercado secundário", "Secondary market"),
      withdrawal: T("Retirada", "Withdrawal"),
      dividend: T("Rendimento ou dividendo", "Income or dividend"),
      "withholding-tax": T("Imposto retido", "Withholding tax")
    })[entry.kind] ?? T(entry.label, entry.labelEn || entry.label) ?? T("Movimentação", "Transaction");
  }

  function matchesSource(entry, key, currency) {
    if (key === "performance") return ["asset", "fx", "fee"].some(component => matchesSource(entry, component, currency));
    if (entry.component) return entry.component === key;
    return movementKinds[key]?.includes(entry.kind) || (key === "fee" && movementFee(entry, currency, convert) > 0);
  }

  function sourcesTable(entries, currency, activeComponent) {
    if (!entries.length) return `<p class="portfolio-empty">${T("Nenhuma movimentação registrada neste mês.", "There were no transactions this month.")}</p>`;
    return `<div class="table-wrap" tabindex="0" role="region" aria-label="${T("Registros do extrato", "Statement records")}"><table class="data-table"><thead><tr><th>${T("Registro", "Record")}</th><th>${T("Movimentação", "Transaction")}</th><th>${T("Valor", "Amount")}</th><th>${T("Taxas", "Fees")}</th></tr></thead><tbody>${entries.map(entry => {
      const amount = entry.kind === "conversion" && entry.from && entry.to
        ? `${money(-entry.debit, entry.from)} → ${money(entry.credit, entry.to)}`
        : money(convert(entry.amount, entry.currency, currency), currency, true);
      const cost = movementFee(entry, currency, convert);
      const fee = cost ? money(-cost, currency) : "—";
      return `<tr${activeComponent && matchesSource(entry, activeComponent, currency) ? ' class="statement-source-highlight"' : ""}><th scope="row" class="source">${esc(entry.id)}</th><td>${esc(movementName(entry))}</td><td>${amount}</td><td>${fee}</td></tr>`;
    }).join("")}</tbody></table></div>`;
  }

  function statementQuestion(question, lang) {
    const query = question.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
    const en = lang === "en";
    const say = (pt, english) => en ? english : pt;
    const tax = /impost|tribut|tax return|withhold|taxes|income tax/.test(query);
    const key = /taxa|tarifa|custo|fee/.test(query) ? "fee"
      : /rendi|rendeu|ganh|perd|return|earn|gain|performance/.test(query) ? "performance"
      : /cambio|exchange|fx/.test(query) ? "fx"
      : /ativo|asset/.test(query) ? "asset"
      : /saldo|patrimonio|balance/.test(query) ? "closing"
      : /aporte|deposit|contribution/.test(query) ? "contribution"
      : /resgate|redemption/.test(query) ? "redemption" : null;
    if (!key && !tax) {
      if (!/\b(extrato|statement)\b/.test(query)) return null;
      return say("O extrato mostra como o saldo mudou no período escolhido. Compare os saldos inicial e final e veja quanto veio de aportes, resgates, rendimento, câmbio e tarifas. Na Central Fiscal, você encontra os relatórios e o imposto retido da demonstração.",
        "The statement shows how your balance changed over the selected period. Compare the opening and closing balances and see the effects of deposits, redemptions, performance, exchange rates and fees. Find demo reports and withholding in the Tax Center.");
    }
    const state = investor.get();
    if (state.prefs.private) return say("Mostre os valores no cabeçalho para consultar o extrato.",
      "Show amounts in the header to query your statement.");
    const period = query.match(/\b20\d{2}(?:-(?:0[1-9]|1[0-2]))?\b/)?.[0];
    if (tax) {
      const year = Number(period?.slice(0, 4) ?? ui.year);
      const report = fiscalSummary(state, year, convert);
      const value = new Intl.NumberFormat(en ? "en-US" : "pt-BR", { style: "currency", currency: "BRL" }).format(report.withholding);
      const sources = report.entries.filter(entry => entry.kind === "withholding-tax").map(entry => entry.id);
      if (!sources.length) return say(`A Central Fiscal não tem registros de imposto retido em ${year}.`,
        `The Tax Center has no withholding records for ${year}.`);
      return say(`Imposto retido registrado na Central Fiscal em ${year}: ${value}. Linhas de origem: ${sources.join(", ")}.`,
        `Withholding recorded in the Tax Center for ${year}: ${value}. Source records: ${sources.join(", ")}.`);
    }
    const { rows, fixture } = statementData(state);
    const selected = selectedRow(rows);
    const range = period ?? (/\b(ano|year)\b/.test(query) ? selected.period.slice(0, 4) : selected.period);
    const matching = rows.filter(row => row.period.startsWith(range));
    const value = key === "closing" ? matching.at(-1)?.closing
      : matching.length ? matching.reduce((total, row) => total + (["fee", "redemption"].includes(key) ? -row[key] : row[key]), 0) : null;
    if (value == null || !matching.some(row => row.entries.length)) return say("Não há registros suficientes no extrato para responder sobre esse período.", "The statement has insufficient records to answer for that period.");
    const labels = { performance: ["Variação líquida de ativos, câmbio e taxas", "Net change from assets, FX and fees"],
      closing: ["Patrimônio", "Portfolio value"], ...Object.fromEntries(components.map(([id, pt, english]) => [id, [pt, english]])) };
    const formatted = new Intl.NumberFormat(en ? "en-US" : "pt-BR", { style: "currency", currency: state.prefs.currency }).format(value);
    const sourceKey = key === "closing" ? null : key === "performance" ? "performance" : key;
    const sources = matching.flatMap(row => row.entries.filter(entry =>
      sourceKey ? matchesSource(entry, sourceKey, state.prefs.currency) : entry.id === row.entries[0]?.id)
      .map(entry => entry.id));
    const reference = sources.length ? say(` Linhas de origem: ${[...new Set(sources)].join(", ")}.`,
      ` Source records: ${[...new Set(sources)].join(", ")}.`) : "";
    return `${say(...labels[key])} · ${fixture?.[0].investor ?? say("Minha conta", "My account")} · ${range}: ${formatted}.${reference}`;
  }

  function contextData() {
    const state = investor.get();
    if (state.prefs.private) return {};
    const data = statementData(state);
    const row = selectedRow(data.rows);
    const report = fiscalSummary(state, ui.year, convert);
    return { period: row.period, profile: data.fixture?.[0].investor ?? "Minha conta / My account",
      currency: state.prefs.currency, closing: row.closing, performance: row.performance, fees: -row.fee,
      deposits: row.contribution, redemptions: -row.redemption, taxYear: ui.year, withholdingBRL: report.withholding,
      sourceRecords: row.entries.map(entry => entry.id).slice(0, 8).join(", ") };
  }

  function renderPerformance(state) {
    const { prefs } = state;
    const data = statementData(state);
    const { rows, fixture } = data;
    const row = selectedRow(rows);
    const netLabel = T("Variação líquida do mês", "Net monthly change");
    const [, sourcePt, sourceEn] = components.find(([key]) => key === ui.source) ?? [];
    const sourceLabel = ui.source === "performance" ? netLabel : T(sourcePt, sourceEn);
    const sourceHeading = T("Linhas de origem", "Source records");
    return `<section class="surface portfolio-surface statement-overview">
      <h2>${T("Patrimônio e variação do mês", "Portfolio value and monthly change")}</h2>
      <div class="statement-fiscal-summary">
        <div><span>BRL</span><strong>${row.closingBRL == null ? "—" : money(row.closingBRL, "BRL")}</strong></div>
        <div><span>USD</span><strong>${row.closingUSD == null ? "—" : money(row.closingUSD, "USD")}</strong></div>
        <div><span>${netLabel}</span><strong>${money(row.performance, prefs.currency, true)}</strong>
          <button type="button" class="tab" data-statement-source="performance" aria-haspopup="dialog">${T("Ver origem da variação", "View change sources")}</button></div>
      </div>
    </section>
    <section class="surface portfolio-surface">
      <h2>${T("Extratos fictícios de 12 meses", "12-month fictional statements")}</h2>
      <div class="share-scenarios" role="group" aria-label="${T("Perfis fictícios", "Fictional profiles")}">
        ${Object.entries(demoStatements).map(([id, items]) => `<button type="button" data-statement-demo="${id}" aria-pressed="${ui.demo === id}"><strong>${items[0].investor}</strong><span>${T("12 meses de exemplo", "12 example months")}</span></button>`).join("")}
      </div>
    </section>
    <div class="statement-filters">
      <div class="field"><label for="statement-period">${T("Mês", "Month")}</label><select id="statement-period">${[...rows].reverse().map(item => `<option value="${item.period}" ${item === row ? "selected" : ""}>${month(item.period)}</option>`).join("")}</select></div>
      <button type="button" class="btn outline" data-statement-demo="" aria-pressed="${!ui.demo}">${T("Minha conta", "My account")}</button>
    </div>
    ${renderChart(rows, row, prefs)}
    ${fixture && !prefs.private && rows.indexOf(row)>0 ? `<damlu-scenario data-model="regime-hurst" data-seed="${["ana","bruno","clara"].indexOf(ui.demo)}" data-days="${21*(1+rows.indexOf(row))}"><button class="btn outline">${T("Analisar regime do câmbio fictício","Analyze fictional FX regime")}</button> <output></output></damlu-scenario>` : ""}
    <div class="statement-columns">
      <section class="surface portfolio-surface"><div class="portfolio-card-title"><h2>${T("Resumo de", "Summary for")} ${month(row.period)}</h2><img class="statement-lina" src="${image("rosto")}" alt="Lina"></div>
        <p>${narration(row, prefs)}</p>
        <p class="muted">${T("Percentuais sobre o total absoluto das movimentações e efeitos do mês.", "Percentages of the total absolute activity and effects for the month.")}</p>
        <ul class="line-list statement-components">
          ${fixture ? `<li><span>${T("Saldo inicial", "Opening balance")}</span><b>${money(row.opening, prefs.currency)}</b></li>` : ""}
          ${components.filter(([key]) => !fixture || key in demoSources).map(([key, pt, en]) => `<li>
            <button type="button" data-statement-source="${key}" aria-haspopup="dialog">${T(pt, en)} ↘</button>
            <b>${componentValue(row, key, prefs)}</b></li>`).join("")}
          ${row.closing == null ? "" : `<li><span>${T("Patrimônio registrado", "Recorded portfolio value")}</span><b>${money(row.closing, prefs.currency)}</b></li>`}
        </ul>
      </section>
    </div>
    ${ui.source ? `<dialog class="bridge-dialog investor-dialog" id="statement-sources" aria-labelledby="statement-sources-title">
      <div class="investor-dialog-head"><h2 id="statement-sources-title" tabindex="-1" autofocus>${sourceHeading} · ${sourceLabel}</h2>
        <button type="button" class="btn outline" data-action="statement-close-source">${T("Voltar ao extrato", "Back to statement")}</button></div>
      <p>${esc(fixture?.[0].investor ?? T("Minha conta", "My account"))} · ${month(row.period)} · ${prefs.currency}</p>
      <p role="status">${!row.entries.some(entry => matchesSource(entry, ui.source, prefs.currency)) ? T("Nenhuma linha de origem para esta categoria no mês.", "No source records for this category this month.") : ""}</p>
      ${sourcesTable(row.entries, prefs.currency, ui.source)}</dialog>` : ""}`;
  }

  function renderFiscal(state) {
    const currentYear = new Date().getFullYear();
    const years = [...new Set([currentYear, currentYear - 1, ...[...(state.snapshots ?? []), ...state.movements].map(({ at }) => Number(monthKey(at).slice(0, 4))).filter(year => year > 0 && year <= currentYear)])].sort((a, b) => b - a);
    const year = years.includes(ui.year) ? ui.year : years[0];
    const report = fiscalSummary(state, year, convert);
    return `<section class="surface portfolio-surface statement-fiscal">
      <div class="portfolio-card-title"><div><h2>${T("Central Fiscal", "Tax center")}</h2><p>${T("Relatório simulado para o Imposto de Renda no Brasil.", "Simulated report for Brazilian income tax.")}</p></div>
      <div class="field"><label for="statement-year">${T("Ano-calendário", "Calendar year")}</label><select id="statement-year">${years.map(value => `<option value="${value}" ${value === year ? "selected" : ""}>${value}</option>`).join("")}</select></div></div>
      <div class="statement-fiscal-summary"><div><span>${T("Rendimentos e dividendos", "Income and dividends")}</span><strong>${fmtMoney(report.dividends, "BRL")}</strong></div><div><span>${T("Imposto retido", "Withholding tax")}</span><strong>${fmtMoney(report.withholding, "BRL")}</strong></div></div>
      <h3>${T(`Posição em 31/12/${year}`, `Holdings at 12/31/${year}`)}</h3>
      ${report.positions?.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>${T("Ativo", "Asset")}</th><th>${T("Quantidade", "Quantity")}</th><th>${T("Moeda", "Currency")}</th><th>${T("Valor simulado em BRL", "Simulated BRL value")}</th></tr></thead><tbody>${report.positions.map(position => `<tr><th scope="row">${esc(position.name)}</th><td>${state.prefs.private ? "••••" : nfmt(position.quantity)}</td><td>${esc(position.currency)}</td><td>${fmtMoney(position.totalBRL, "BRL")}</td></tr>`).join("")}</tbody></table></div>`
        : `<p class="portfolio-empty">${report.positions ? T("Nenhum ativo na posição anual.", "No assets in the year-end holdings.") : T("Posição anual indisponível para este ano.", "Year-end holdings are unavailable for this year.")}</p>`}
      ${report.entries.length ? `<details><summary>${T("Ver registros de rendimentos e imposto retido", "View income and withholding records")}</summary>${sourcesTable(report.entries, "BRL")}</details>` : ""}
      <div class="statement-exports" aria-label="${T("Exportar relatório fiscal", "Export tax report")}">
        ${["csv", "json", "pdf"].map(type => `<button class="btn outline" type="button" data-statement-export="${type}" ${state.prefs.private ? "disabled" : ""}>${type === "pdf" ? T("Imprimir / PDF", "Print / PDF") : T("Exportar", "Export") + " " + type.toUpperCase()}</button>`).join("")}
      </div>
      ${state.prefs.private ? `<p>${T("Exiba os valores para exportar o relatório.", "Show balances to export the report.")}</p>` : ""}
    </section>`;
  }

  function render() {
    window.__damluStatementFixture = !investor.get().prefs.private && ui.demo && ui.tab === "performance"
      ? {profile:ui.demo, period:selectedRow(demoStatements[ui.demo]).period} : null;
    return `<div class="portfolio-view" id="investor-statement">
      <header class="portfolio-title"><h1 tabindex="-1">${T("Extrato e impostos", "Statement and taxes")}</h1><p>${T("Acompanhe as movimentações da sua conta e consulte o relatório fiscal.", "Review your account activity and tax report.")}</p></header>
      <div class="statement-tablist" role="group" aria-label="${T("Seção do extrato", "Statement section")}">
        <button type="button" aria-pressed="${ui.tab === "performance"}" data-statement-tab="performance">${T("Extrato", "Statement")}</button>
        <button type="button" aria-pressed="${ui.tab === "fiscal"}" data-statement-tab="fiscal">${T("Central Fiscal", "Tax center")}</button>
      </div>
      ${ui.tab === "fiscal" ? renderFiscal(investor.get()) : renderPerformance(investor.get())}
    </div>`;
  }

  function exportFiscal(type) {
    const state = investor.get();
    if (state.prefs.private) return;
    if (type === "pdf") { window.print(); return; }
    const report = fiscalSummary(state, ui.year, convert);
    const filename = `damlu-ir-${report.year}.${type}`;
    if (type === "json") {
      download(filename, JSON.stringify({ simulation: true, currency: "BRL", ...report }, null, 2), "application/json");
    } else if (type === "csv") {
      const rows = [
        ["section", "date", "record", "asset", "quantity", "currency", "value_brl", "simulated"],
        ["dividends", report.year, "", "", "", "BRL", report.dividends, true],
        ["withholding_tax", report.year, "", "", "", "BRL", report.withholding, true],
        ...report.entries.map(entry => [entry.kind, entry.at, entry.id, "", "", entry.currency, convert(entry.amount, entry.currency, "BRL"), true]),
        ...(report.positions?.map(position => ["holding", `${report.year}-12-31`, position.id, position.name, position.quantity, position.currency, position.totalBRL, true]) ??
          [["holdings_unavailable", `${report.year}-12-31`, "", "", "", "", "", true]])
      ];
      download(filename, "\uFEFF" + rows.map(row => row.map(csvValue).join(",")).join("\r\n"), "text/csv;charset=utf-8");
    }
  }

  function closeSource() {
    const source = ui.source;
    document.querySelector("#statement-sources")?.close();
    ui.source = "";
    shell();
    document.querySelector(`[data-statement-source="${source}"]`)?.focus({ preventScroll: true });
  }

  function afterRender() {
    const dialog = document.querySelector("#statement-sources");
    if (!dialog || dialog.open) return;
    dialog.addEventListener("cancel", event => {
      event.preventDefault();
      closeSource();
    });
    dialog.showModal();
  }

  function onClick(element) {
    const { statementTab, statementPeriod, statementExport, statementDemo, statementSource, action } = element.dataset;
    if (statementDemo !== undefined && (!statementDemo || Object.hasOwn(demoStatements, statementDemo))) {
      ui.demo = statementDemo;
      ui.tab = "performance";
      ui.period = ui.source = "";
      shell();
      return;
    }
    if (action === "statement-close-source") {
      closeSource();
      return;
    }
    if (statementSource === "performance" || Object.hasOwn(movementKinds, statementSource)) {
      ui.source = statementSource;
      shell();
      return;
    }
    if (["performance", "fiscal"].includes(statementTab) && statementTab !== ui.tab) {
      ui.tab = statementTab;
      shell();
    } else if (statementPeriod) {
      ui.period = statementPeriod;
      ui.source = "";
      shell();
    } else if (statementExport) {
      exportFiscal(statementExport);

    }
  }

  function onChange({ target }) {
    if (target.id === "statement-period") {
      ui.period = target.value;
      ui.source = "";
    } else if (target.id === "statement-year") {
      ui.year = Number(target.value);
    } else {
      return;
    }
    shell();
  }

  return { render, afterRender, onLeave() { ui.source = ""; }, onClick, onChange, latestStatement, contextData, statementQuestion };
}
