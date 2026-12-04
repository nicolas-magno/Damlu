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
  const ui = { role: "advisor-a", question: "", asked: "", access: null };
  let accessRequest;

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

  function answer(allowed) {
    const question = ui.asked.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
    const words = question.match(/[a-z]+/g) ?? [];
    const named = people.filter(id => words.includes(id));
    if (named.some(id => !allowed.includes(id))) return T(
      "A consulta inclui um perfil fora da carteira autorizada para esta consulta.",
      "This query includes a profile outside the portfolio permitted for this query."
    );
    const operation = operations.find(([pattern]) => pattern.test(question));
    if (!operation) return T(
      "Consulte patrimônio, cotas, aportes, resgates, taxas ou rendimento. Você pode incluir um nome da sua carteira e um período no formato AAAA ou AAAA-MM.",
      "Ask about portfolio value, shares, deposits, withdrawals, fees or performance. You can include a name in your portfolio and a period as YYYY or YYYY-MM."
    );
    const [, pt, en, value, kind] = operation;
    const scope = named.length ? named : allowed;
    const period = question.match(/\b20\d{2}(?:-\d{2})?\b/)?.[0];
    const byPerson = scope.map(id => statements[id].filter(row => !period || row.period.startsWith(period)));
    if (byPerson.some(rows => !rows.length)) return T("Sem registros para esse período.", "No records for this period.");
    const rows = kind ? byPerson.map(items => items.at(-1)) : byPerson.flat();
    const total = rows.reduce((sum, row) => sum + value(row), 0);
    const range = new Set(rows.map(row => row.period));
    const dates = range.size === 1 ? [...range][0] : [...range].sort().filter((_, index) => index === 0 || index === range.size - 1).join(" – ");
    return `${T(pt, en)} · ${scope.map(id => statements[id][0].investor).join(", ")} · ${dates}: ${kind === "count" ? nfmt(total) : fmtMoney(total / 100, "BRL")}.`;
  }

  function render() {
    const demo = ui.access?.mode === "demo";
    const allowed = demo ? permissions[ui.role] : ui.access?.allowed ?? [];
    const unavailable = !ui.access || !allowed.length;
    const hidden = investor.get().prefs.private;
    const latest = allowed.map(id => statements[id].at(-1));
    const total = currency => fmtMoney(latest.reduce((sum, row) => sum + row[`closing${currency === "USD" ? "USD" : ""}Cents`], 0) / 100, currency);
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
        <h2>${T("Carteira autorizada", "Permitted portfolio")}</h2>
        ${allowed.length ? `<p>${demo && ui.role === "manager" ? T("Patrimônio consolidado", "Consolidated portfolio value") : T("Patrimônio da carteira", "Portfolio value")} · <strong>${total("BRL")} / ${total("USD")}</strong></p>
        <ul class="line-list">${latest.map(row => `<li><span>${row.investor}</span><b>${fmtMoney(row.closingCents / 100, "BRL")}</b></li>`).join("")}</ul>` : ui.access ? `<p>${T("Nenhuma carteira autorizada para esta sessão.", "No portfolio is authorized for this session.")}</p>` : ""}
      </section>
      <section class="surface portfolio-surface">
        <h2>${T("Consultar a carteira", "Query the portfolio")}</h2>
        <form class="chat-form" id="advisor-query">
          <input name="question" aria-label="${T("Pergunta sobre a carteira", "Portfolio question")}" maxlength="300" required
            placeholder="${T("Ex.: Quanto a carteira pagou de taxas em 2026?", "E.g. How much did this portfolio pay in fees in 2026?")}" value="${hidden ? "" : esc(ui.question)}" ${hidden || unavailable ? "disabled" : ""}>
          <button class="btn" type="submit" ${hidden || unavailable ? "disabled" : ""}>${T("Consultar", "Ask")}</button>
        </form>
        <p role="status">${hidden ? T("Mostre os valores no cabeçalho para consultar a carteira.", "Show amounts in the header to query the portfolio.") :
          !unavailable && ui.asked ? esc(answer(allowed)) : ""}</p>
      </section>
    </div>`;
  }

  function onChange({ target }) {
    if (ui.access?.mode !== "demo" || target.id !== "advisor-role" || !Object.hasOwn(permissions, target.value)) return;
    ui.role = target.value;
    ui.question = ui.asked = "";
    shell();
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
    ui.question = ui.asked = "";
  }

  return { render, onEnter: loadAccess, onLeave, onChange, onInput, onSubmit };
}
