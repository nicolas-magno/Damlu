import { makeStatements } from "../domain.js";

const permissions = {
  "advisor-a": ["ana", "bruno"],
  "advisor-b": ["clara"],
  manager: ["ana", "bruno", "clara"]
};

const operations = [
  [/\b(taxas?|custos?|fees?|costs?)\b/, "Taxas", "Fees", row => row.feeCents],
  [/\b(aportes?|contribuicoes?|deposits?)\b/, "Aportes", "Deposits", row => row.contributionCents],
  [/\b(resgates?|retiradas?|withdrawals?)\b/, "Resgates", "Withdrawals", row => row.withdrawalCents],
  [/\b(cotas?|shares?)\b/, "Cotas", "Shares", row => row.sharesClosing, "count"],
  [/\b(saldo|patrimonio|posicao|balance|value)\b/, "Patrimônio", "Portfolio value", row => row.closingCents, "balance"],
  [/\b(rendimento|rendeu|variacao|desempenho|ganho|perda|return|performance|earnings)\b/,
    "Variação líquida de ativos, câmbio e taxas", "Net change from assets, FX and fees", row => row.assetCents + row.fxCents - row.feeCents]
];

export function createAdvisorPage({ app, T, fmtMoney, nfmt, esc, shell, investor }) {
  const statements = makeStatements();
  const people = Object.keys(statements);
  const ui = { role: "advisor-a", question: "", asked: "", access: null, period: "", client: "" };
  let accessRequest;
  const periods = [...new Set(Object.values(statements).flatMap(rows => rows.map(row => row.period)))].sort().reverse();
  const pct = value => new Intl.NumberFormat(T("pt-BR", "en-US"), { style: "percent", maximumFractionDigits: 1 }).format(value);
  const net = row => row.assetCents + row.fxCents - row.feeCents;
  const money = cents => fmtMoney(cents / 100, "BRL");
  const allowedClients = () => ui.access?.mode === "demo" ? permissions[ui.role] : ui.access?.allowed ?? [];
  const selectPeriod = rows => rows.filter(row => !ui.period || row.period === ui.period);


  async function loadAccess() {
    accessRequest?.abort();
    const request = new AbortController();
    accessRequest = request;
    ui.access = null;
    let access = { mode: "demo" };
    try {
      const response = await fetch("/api/session", {
        credentials: "same-origin", cache: "no-store",
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(5_000)])
      });
      if (response.status === 401 || response.status === 403) {
        access = { mode: "server", allowed: [] };
      } else if (response.ok) {
        const session = await response.json();
        if (Object.hasOwn(session, "advisorAccess")) {
          const allowed = session.advisorAccess?.investorIds;
          access = { mode: "server", allowed: Array.isArray(allowed) ? people.filter(id => allowed.includes(id)) : [] };
        }
      }
    } catch {
      // The offline demonstration only contains the built-in fictional portfolios.
    }
    if (request.signal.aborted) return;
    ui.access = access;
    if (app.page === "advisor") shell();
  }

  function answer(allowed, view) {
    const question = ui.asked.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
    const words = question.match(/[a-z]+/g) ?? [];
    const named = people.filter(id => words.includes(id));
    if (named.some(id => !allowed.includes(id))) return T(
      "A consulta inclui um perfil fora da carteira autorizada para esta consulta.",
      "This query includes a profile outside the portfolio permitted for this query."
    );
    if (/assessor|advisor|permiss|access|cliente|client/.test(question)) {
      const names = allowed.map(id => statements[id][0].investor).join(", ");
      return T(`Este perfil pode consultar ${allowed.length} carteiras: ${names}.`,
        `This profile can access ${allowed.length} portfolios: ${names}.`);
    }
    if (/volume|moviment|activity/.test(question)) {
      const period = question.match(/\b20\d{2}(?:-\d{2})?\b/)?.[0];
      const rows = view.flatMap(id => statements[id].filter(row => period ? row.period.startsWith(period) : !ui.period || row.period === ui.period));
      if (!rows.length) return T("Sem registros para esse período.", "No records for this period.");
      const months = [...new Set(rows.map(row => row.period))].sort();
      return months.map(month => {
        const volume = rows.filter(row => row.period === month).reduce((sum, row) => sum + row.contributionCents + row.withdrawalCents, 0);
        return `${month}: ${money(volume)}`;
      }).join(" · ");
    }
    const operation = operations.find(([pattern]) => pattern.test(question));
    if (!operation) return T(
      "Consulte patrimônio, cotas, aportes, resgates, taxas ou rendimento. Você pode incluir um nome da sua carteira e um período no formato AAAA ou AAAA-MM.",
      "Ask about portfolio value, shares, deposits, withdrawals, fees or performance. You can include a name in your portfolio and a period as YYYY or YYYY-MM."
    );
    const [, pt, en, value, kind] = operation;
    const scope = named.length ? named : view;
    const period = question.match(/\b20\d{2}(?:-\d{2})?\b/)?.[0];
    const byPerson = scope.map(id => period ? statements[id].filter(row => row.period.startsWith(period)) : selectPeriod(statements[id]));
    if (byPerson.some(rows => !rows.length)) return T("Sem registros para esse período.", "No records for this period.");
    const rows = kind ? byPerson.map(items => items.at(-1)) : byPerson.flat();
    const total = rows.reduce((sum, row) => sum + value(row), 0);
    const range = new Set(rows.map(row => row.period));
    const dates = range.size === 1 ? [...range][0] : [...range].sort().filter((_, index) => index === 0 || index === range.size - 1).join(" – ");
    const records = rows.flatMap(row => row.sources ?? []).filter(Boolean);
    return `${T(pt, en)} · ${scope.map(id => statements[id][0].investor).join(", ")} · ${dates}: ${kind === "count" ? nfmt(total) : fmtMoney(total / 100, "BRL")}. ${T("Registros", "Records")}: ${[...new Set(records)].join(", ")}.`;
  }

  function overview(clients, privateMode) {
    const series = clients.map(id => selectPeriod(statements[id]));
    const closing = series.map(rows => rows.at(-1));
    const activity = series.flat();
    const sum = (rows, value) => rows.reduce((total, row) => total + value(row), 0);
    const total = sum(closing, row => row.closingCents);
    const periodNet = sum(activity, net);
    const opening = sum(series, rows => rows[0].openingCents);
    return `<section class="surface portfolio-surface advisor-overview">
      <h2>${T("Visão consolidada", "Consolidated overview")}</h2>
      <dl class="advisor-metrics">
        <div><dt>${T("Patrimônio no fechamento", "Closing portfolio value")}</dt><dd>${money(total)}</dd></div>
        <div><dt>${T("Variação líquida de mercado", "Net market change")}</dt><dd>${money(periodNet)}${privateMode || !opening ? "" : ` <small>${pct(periodNet / opening)}</small>`}</dd></div>
        <div><dt>${T("Aportes líquidos", "Net contributions")}</dt><dd>${money(sum(activity, row => row.contributionCents - row.withdrawalCents))}</dd></div>
        <div><dt>${T("Taxas do período", "Period fees")}</dt><dd>${money(sum(activity, row => row.feeCents))}</dd></div>
      </dl>
      <p class="muted">${T("Percentual da variação líquida sobre o patrimônio de abertura do período.", "Net change percentage uses opening portfolio value.")}</p>
      <h3>${T("Participação por carteira", "Portfolio share by client")}</h3>
      <ul class="advisor-comparison">${closing.sort((a, b) => b.closingCents - a.closingCents).map(row => {
        const share = total > 0 ? row.closingCents / total : 0;
        return `<li><button type="button" class="tab" data-advisor-client="${row.investorId}">${esc(row.investor)}</button>
          <b>${money(row.closingCents)}${privateMode ? "" : ` · ${pct(share)}`}</b>
          ${privateMode ? "" : `<progress aria-label="${esc(row.investor)} · ${pct(share)}" max="1" value="${share}"></progress>`}</li>`;
      }).join("")}</ul>
    </section>`;
  }

  function activityTable(clients) {
    const rows = clients.flatMap(id => selectPeriod(statements[id])).sort((a,b) => b.period.localeCompare(a.period));
    return `<section class="surface portfolio-surface">
      <h2>${T("Movimentações e desempenho", "Activity and performance")}</h2>
      <div class="table-wrap"><table class="data-table"><thead><tr>${[
        T("Competência", "Period"), T("Carteira", "Portfolio"), T("Aportes", "Deposits"), T("Resgates", "Redemptions"),
        T("Ativos", "Assets"), T("Câmbio", "FX"), T("Taxas", "Fees"), T("Fechamento", "Closing value")
      ].map(label => `<th scope="col">${label}</th>`).join("")}</tr></thead>
      <tbody>${rows.map(row => `<tr><th scope="row">${row.period}</th><td>${esc(row.investor)}<details><summary>${T("Ver registros", "View records")}</summary>${(row.sources ?? []).map(id => `<span class="advisor-source-id">${esc(id)}</span>`).join(", ")}</details></td>
        ${[row.contributionCents, row.withdrawalCents, row.assetCents, row.fxCents, row.feeCents, row.closingCents].map(value => `<td>${money(value)}</td>`).join("")}</tr>`).join("")}</tbody>
      </table></div>
    </section>`;
  }

  function render() {
    const demo = ui.access?.mode === "demo";
    const allowed = allowedClients();
    const clients = allowed.includes(ui.client) ? [ui.client] : allowed;
    const unavailable = !ui.access || !allowed.length;
    const hidden = investor.get().prefs.private;
    const roles = [
      ["advisor-a", T("Assessor A", "Advisor A")],
      ["advisor-b", T("Assessor B", "Advisor B")],
      ["manager", T("Gestor", "Manager")]
    ];
    return `<div class="portfolio-view" id="advisor-panel">
      <header class="portfolio-title"><h1 tabindex="-1">${T("Painel do Assessor e do Gestor", "Advisor and Manager Dashboard")}</h1>
        <p>${demo ? T("Demonstração com carteiras fictícias.", "Demo with fictional portfolios.") :
          ui.access ? T("Acesso da sessão definido pelo servidor.", "Session access set by the server.") :
            T("Consultando as permissões da sessão…", "Checking session permissions…")}</p></header>
      <section class="surface portfolio-surface">
        ${demo ? `<label class="field" for="advisor-role"><span>${T("Trocar papel na demonstração", "Switch demo role")}</span>
          <select id="advisor-role">${roles.map(([id, label]) => `<option value="${id}" ${ui.role === id ? "selected" : ""}>${label}</option>`).join("")}</select></label>` : ""}
        ${allowed.length ? `<div class="advisor-filters">
          <label class="field">${T("Carteira", "Portfolio")}<select id="advisor-client"><option value="">${T("Todas as carteiras autorizadas", "All permitted portfolios")}</option>
            ${allowed.map(id => `<option value="${id}" ${id === ui.client ? "selected" : ""}>${esc(statements[id][0].investor)}</option>`).join("")}</select></label>
          <label class="field">${T("Período", "Period")}<select id="advisor-period"><option value="">${T("Todo o histórico", "All periods")}</option>
            ${periods.map(period => `<option ${period === ui.period ? "selected" : ""}>${period}</option>`).join("")}</select></label>
        </div>` : ui.access ? `<p>${T("Nenhuma carteira autorizada para esta sessão.", "No portfolio is authorized for this session.")}</p>` : ""}
      </section>
      ${clients.length ? overview(clients, hidden) : ""}
      <section class="surface portfolio-surface">
        <h2>${T("Consultar a carteira", "Query the portfolio")}</h2>
        <div class="badge-list">${[
          [T("Patrimônio da carteira", "Portfolio value"), T("Patrimônio", "Value")],
          [T("Qual foi o rendimento?", "What was the performance?"), T("Desempenho", "Performance")],
          [T("Quanto a carteira pagou de taxas?", "How much did the portfolio pay in fees?"), T("Taxas", "Fees")],
          [T("Qual foi o volume por mês?", "What was the monthly volume?"), T("Volume por mês", "Monthly volume")],
          [T("Quais clientes posso consultar?", "Which clients can I access?"), T("Permissões", "Permissions")]
        ].map(([question, label]) => `<button type="button" class="tab" data-advisor-query="${question}" ${hidden || unavailable ? "disabled" : ""}>${label}</button>`).join("")}</div>
        <form class="chat-form" id="advisor-query">
          <input name="question" aria-label="${T("Pergunta sobre a carteira", "Portfolio question")}" maxlength="300" required
            placeholder="${T("Ex.: Quanto a carteira pagou de taxas em 2026?", "E.g. How much did this portfolio pay in fees in 2026?")}" value="${hidden ? "" : esc(ui.question)}" ${hidden || unavailable ? "disabled" : ""}>
          <button class="btn" type="submit" ${hidden || unavailable ? "disabled" : ""}>${T("Consultar", "Ask")}</button>
        </form>
        <p role="status">${hidden ? T("Mostre os valores no cabeçalho para consultar a carteira.", "Show amounts in the header to query the portfolio.") :
          !unavailable && ui.asked ? esc(answer(allowed, clients)) : ""}</p>
      </section>
      ${clients.length ? activityTable(clients) : ""}
    </div>`;
  }

  function onChange({ target }) {
    if (target.id === "advisor-role" && ui.access?.mode === "demo" && Object.hasOwn(permissions, target.value)) {
      ui.role = target.value;
      ui.client = "";
    } else if (target.id === "advisor-client" && (!target.value || allowedClients().includes(target.value))) {
      ui.client = target.value;
    } else if (target.id === "advisor-period" && (!target.value || periods.includes(target.value))) {
      ui.period = target.value;
    } else return;
    ui.question = ui.asked = "";
    shell();
  }

  function onClick(control) {
    const { advisorClient, advisorQuery } = control.dataset;
    if (advisorClient && allowedClients().includes(advisorClient)) {
      ui.client = advisorClient;
      ui.question = ui.asked = "";
    } else if (advisorQuery && allowedClients().length && !investor.get().prefs.private) {
      ui.question = ui.asked = advisorQuery;
    } else return;
    shell();
    if (advisorClient) document.getElementById("advisor-client")?.focus();
  }

  function onInput({ target }) {
    if (target.form?.id === "advisor-query") ui.question = target.value;
  }

  function onSubmit(event) {
    if (event.target.id !== "advisor-query") return;
    event.preventDefault();
    if (!ui.access || investor.get().prefs.private) return;
    ui.question = ui.asked = event.target.elements.question.value.trim();
    shell();
  }

  function onLeave() {
    accessRequest?.abort();
    ui.access = null;
    ui.client = ui.period = "";
    ui.question = ui.asked = "";
  }

  function contextData() {
    const clients = allowedClients();
    if (investor.get().prefs.private || !ui.access || !clients.length) return {};
    const selected = clients.includes(ui.client) ? [ui.client] : clients;
    const rows = selected.flatMap(id => selectPeriod(statements[id]));
    return { role: ui.access.mode === "demo" ? ui.role : "session", period: ui.period || "all",
      clients: selected.map(id => statements[id][0].investor).join(", "),
      portfolioBRL: selected.reduce((sum, id) => sum + (selectPeriod(statements[id]).at(-1)?.closingCents ?? 0), 0) / 100,
      volumeBRL: rows.reduce((sum, row) => sum + row.contributionCents + row.withdrawalCents, 0) / 100 };
  }

  return { render, contextData, onEnter: loadAccess, onLeave, onChange, onClick, onInput, onSubmit };
}
