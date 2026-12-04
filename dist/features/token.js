import { evmAddress, verifyShares } from '../sepolia-client.js';
import { projectTokenEvents, describeTokenEvents, narrateTokenEvent, tokenEventNeedsVerification } from "../prototype.js";
import { pixRedemptionUnlockAt } from "../pix-journey.js";

const exampleAddress = "0x000000000000000000000000000000000000d005";

export function createTokenPage({ app, $, T, image, heading, esc, shell, investor, linaHelp, fmtMoney = value => value }) {
  const state = {
    wallet: "alpha",
    tokenData: null,
    selectedId: null
  };

  const stages = [
    ["Emissão", "Issuance", "O contrato cria cotas após a confirmação da operação.", "The contract creates shares after operation confirmation."],
    ["Custódia", "Custody", "O saldo em custódia mostra quantas cotas você possui. Regras da operação podem limitar quando você pode vender ou resgatar.", "The custody balance shows how many shares you hold. The operation’s rules may limit when you can sell or redeem them."],
    ["Transferência", "Transfer", "As cotas saem de uma carteira e entram em outra. As duas carteiras precisam estar aprovadas.", "Shares leave one wallet and enter another. Both wallets must be approved."],
    ["Bloqueio", "Block", "Uma operação rejeitada não muda o saldo. Uma carteira sem aprovação não pode transferir cotas.", "A rejected operation leaves the balance unchanged. An unapproved wallet cannot transfer shares."],
    ["Resgate", "Redemption", "As cotas resgatadas saem do saldo e são queimadas.", "Redeemed shares leave the balance and are burned."]
  ];
  let stage = 0;
  let address = "";
  let lookup;
  let request = 0;
  let fixtureRequest;

  const ownership = [
    "A titularidade registra a quem a cota pertence, a custódia indica onde ela é mantida e o lastro exige comprovação separada.",
    "Ownership records who owns the share, custody indicates where it is held, and reserves require separate evidence."
  ];

  function eventEvidence({ source, network, balanceBefore, balanceAfter, explorerUrl }) {
    return `<p class="source token-event-source">${T("Fonte", "Source")} · ${esc(source)} · ${T("Rede", "Network")} · ${esc(network)}</p>
      <p>${balanceBefore == null || balanceAfter == null ? T("Saldo antes e depois indisponível.", "Before and after balances unavailable.")
        : `${T("Saldo antes → depois", "Balance before → after")} · ${esc(balanceBefore)} → ${esc(balanceAfter)}`}</p>
      ${explorerUrl ? `<a href="${esc(explorerUrl)}" target="_blank" rel="noopener noreferrer">${T("Ver transação no Etherscan", "View transaction on Etherscan")} ↗</a>`
        : `<span class="tiny">${T("Sem link público para este evento.", "No public link for this event.")}</span>`}`;
  }

  function renderVerifier() {
    const descriptions = {
      issue: T("Emissão", "Issuance"), transfer: T("Transferência", "Transfer"), redeem: T("Resgate", "Redemption"),
      blocked: T("Carteira bloqueada", "Wallet blocked"), approved: T("Carteira aprovada", "Wallet approved")
    };
    return `<section class="surface invest-stack protection-section" aria-labelledby="token-verifier-title">
      <h2 id="token-verifier-title">${T("Verifique sua cota", "Verify your share")}</h2>
      <form id="token-sepolia-lookup" class="review-card invest-stack" aria-labelledby="token-lookup-title">
        <h3 id="token-lookup-title">${T("Consultar carteira", "Look up a wallet")}</h3>
        <label class="field" for="token-sepolia-address"><span>${T("Endereço da carteira em Sepolia", "Sepolia wallet address")}</span>
          <input id="token-sepolia-address" name="wallet" value="${esc(address)}" placeholder="0x…" maxlength="42" autocomplete="off" spellcheck="false" aria-describedby="token-address-help token-example-help" required></label>
        <p id="token-address-help">${T("O aplicativo da carteira gera esse endereço público para você. Para consultar a rede de teste Sepolia, copie o endereço exibido na sua carteira. Ele começa com 0x e tem mais 40 caracteres de 0 a 9 ou de A a F.",
          "Your wallet app generates this public address for you. To look up shares on the Sepolia test network, copy the address shown in your wallet. It starts with 0x, followed by 40 characters from 0 to 9 or A to F.")}</p>
        <p id="token-example-help" class="muted">${T("Você pode testar com uma carteira de exemplo e dados simulados.", "You can try this with an example wallet and simulated data.")}</p>
        <div class="button-row">
          <button type="button" class="btn outline" data-action="token-use-example">${T("Usar carteira de exemplo", "Use example wallet")}</button>
          <button type="submit" class="btn" ${lookup?.pending ? "disabled" : ""}>${T("Consultar saldo e eventos", "Look up balance and events")}</button>
        </div>
        <small class="muted">${T("Fonte das consultas em Sepolia: contrato de cotas via RPC público.", "Source for Sepolia lookups: the shares contract via public RPC.")}</small>
        <div id="token-lookup-status" role="status">${esc(lookup?.message)}</div>
      </form>
      ${lookup?.example ? renderExampleLookup(lookup.example) : ""}
      ${lookup?.data ? `<dl class="invest-facts">
        <div><dt>balanceOf</dt><dd>${esc(lookup.data.balance)}</dd></div>
        <div><dt>${T("Soma dos eventos", "Event sum")}</dt><dd>${esc(lookup.data.indexedBalance)}</dd></div>
        <div><dt>${T("Reconciliação", "Reconciliation")} · ${T("bloco", "block")} ${lookup.data.block}</dt>
          <dd>${lookup.data.matches ? T("Saldos conferem", "Balances match") : T("Divergência encontrada", "Discrepancy found")}</dd></div>
        </dl>${lookup.data.events.length ? `<h3>${T("Linha do tempo em Sepolia", "Sepolia timeline")}</h3><ol class="timeline share-timeline" role="list">
        ${[...lookup.data.events].reverse().map(event => `<li data-key="${esc(event.txHash)}:${event.logIndex}"><details>
          <summary><strong>${descriptions[event.type]}</strong><small>${T("Bloco", "Block")} ${event.block}${event.amount !== "0" ? " · " + esc(event.amount) + " " + T("cotas", "shares") : ""}</small></summary>
          <p>${chainExplanation(event)}</p>
          ${eventEvidence(event)}
        </details></li>`).join("")}</ol>` : ""}
        ${lookup.data.events.length ? "" : `<p>${T("Nenhum evento para este endereço.", "No events for this address.")}</p>`}` : ""}
      ${linaHelp?.({ id: "token", question: T("O que minha cota comprova?", "What does my share record prove?"),
        answer: T(...ownership), href: lookup?.data?.contract
          ? "https://sepolia.etherscan.io/address/" + lookup.data.contract : "./fixtures/eventos-cotas-ficticios.json" }) ?? ""}
    </section>`;
  }

  function projectLocalEvents(events) {
    const ordered = [...events].sort((a, b) => a.date.localeCompare(b.date));
    const balances = new Map();
    const projected = projectTokenEvents(ordered.filter(event => event.type !== "blocked"),
      (id, before, after) => balances.set(id, { before, after }));
    let confirmed = 0;
    for (const event of ordered) {
      const result = balances.get(event.id);
      if (result) confirmed = result.after;
      else balances.set(event.id, { before: confirmed, after: confirmed });
    }
    return { ...projected, balances };
  }

  function localEventEvidence(snapshot) {
    return eventEvidence({ source: T("Fixture fictícia local", "Local fictional fixture"), network: T("Simulação local", "Local simulation"),
      balanceBefore: snapshot?.before, balanceAfter: snapshot?.after });
  }

  function renderExampleLookup({ events, balance, pending, balances }) {
    const originals = new Map(events.map(event => [event.id, event]));
    return `<h3>${T("Resultado da carteira de exemplo", "Example wallet results")}</h3>
      <p class="callout">${T("Dados simulados da demonstração. Esta consulta não acessa Sepolia.", "Simulated demo data. This lookup does not access Sepolia.")}</p>
      <dl class="invest-facts">
        <div><dt>${T("Saldo confirmado no exemplo", "Confirmed balance in this example")}</dt><dd>${balance} ${T("cotas", "shares")}</dd></div>
        <div><dt>${T("Eventos pendentes", "Pending events")}</dt><dd>${pending}</dd></div>
      </dl>
      <ol class="timeline share-timeline" role="list">${describeTokenEvents(events, app.lang).reverse().map(event => `<li data-key="example:${esc(event.id)}"><details>
        <summary><strong>${esc(event.text)}</strong>${event.final ? "" : ` <span class="pill orange">${T("Pendente", "Pending")}</span>`}
          <small><time datetime="${esc(event.date)}">${esc(event.date)}</time></small></summary>
        <p>${event.final ? esc(narrateTokenEvent(originals.get(event.id), app.lang))
          : T("Esta movimentação ainda aguarda confirmação e não alterou o saldo.", "This movement is awaiting confirmation and has not changed the balance.")}</p>
        ${localEventEvidence(balances.get(event.id))}
      </details></li>`).join("")}</ol>`;
  }

  function chainExplanation(event) {
    const explanations = {
      issue: T("O contrato emitiu cotas para esta carteira.", "The contract issued shares to this wallet."),
      transfer: T("O contrato registrou a transferência entre os endereços abaixo.", "The contract recorded a transfer between the addresses below."),
      redeem: T("O contrato retirou do saldo as cotas resgatadas.", "The contract deducted the redeemed shares from the balance."),
      blocked: T("A aprovação desta carteira foi revogada. Esse registro não altera o saldo.", "This wallet’s approval was revoked. This record leaves the balance unchanged."),
      approved: T("O contrato registrou a aprovação desta carteira para operar.", "The contract recorded this wallet’s approval to transact.")
    };
    return explanations[event.type] + (event.type === "transfer" ? `<br>
      ${T("Origem", "From")} <code>${esc(event.from)}</code><br>
      ${T("Destino", "To")} <code>${esc(event.to)}</code>` : "");
  }

  async function onSubmit(event) {
    if (event.target.id !== "token-sepolia-lookup") return;
    event.preventDefault();
    address = event.target.elements.wallet.value.trim();
    const current = ++request;
    if (!evmAddress.test(address)) {
      lookup = { message: T("Informe um endereço 0x com 40 dígitos hexadecimais.", "Enter a 0x address with 40 hexadecimal digits.") };
      shell();
      return;
    }
    const example = address.toLowerCase() === exampleAddress;
    lookup = { pending: true, message: example
      ? T("Carregando carteira de exemplo…", "Loading the example wallet…")
      : T("Consultando Sepolia…", "Reading Sepolia…") };
    shell();
    try {
      if (example) {
        const events = (await loadEvents())?.wallets?.alpha;
        if (!events?.length) throw new Error("EXAMPLE_UNAVAILABLE");
        const projected = projectLocalEvents(events);
        if (current === request) lookup = { example: { events, ...projected } };
      } else {
        const data = await verifyShares(address);
        if (current === request) lookup = { data };
      }
    } catch (error) {
      if (current === request) {
        let message = T("A leitura de Sepolia está indisponível. Tente novamente.", "Sepolia reads are unavailable. Try again.");
        if (example) {
          message = T("A carteira de exemplo não carregou. Tente novamente.", "The example wallet could not be loaded. Try again.");
        } else if (["NOT_DEPLOYED", "NO_RPC"].includes(error.message)) {
          message = T("A consulta em Sepolia ainda não está configurada neste ambiente. Você pode testar com a carteira de exemplo.",
            "Sepolia lookups are not configured in this environment. You can try the example wallet.");
        }
        lookup = { message };
      }
    }
    if (current === request && app.page === "token") shell();
  }

  function renderExamples() {
    const all = state.tokenData?.wallets || {};
    const events = all[state.wallet] || [];
    let projected = { balance: 0, pending: 0, balances: new Map() };
    try {
      projected = projectLocalEvents(events);
    } catch {}
    const timeline = describeTokenEvents(events, app.lang);
    const selected = events.find(event => event.id === state.selectedId);
    const entries = timeline.map((event, index) => {
      const verify = tokenEventNeedsVerification(event, timeline[index - 1]);
      return `<li><small>${esc(event.date)} · ${esc(event.id)}</small>
        <button class="btn light" data-action="token-narrate" data-event="${esc(event.id)}" aria-pressed="${event.id === state.selectedId}">${esc(event.text)}</button>
        ${verify ? `<span class="pill bridge-verify">${T("⚠ Verificar", "⚠ Verify")}</span>` : ""}
        <span class="pill ${event.final ? "" : "orange"}">${event.final ? T("Confirmado no cenário", "Confirmed in scenario") : T("Pendente", "Pending")}</span>
        ${localEventEvidence(projected.balances.get(event.id))}</li>`;
    }).join("");
    return `${heading(T("COTAS E REGISTROS", "SHARES AND RECORDS"), T("A história da sua cota.", "Your share, explained."),
      T("Veja eventos traduzidos para linguagem simples e confira quando uma informação ainda não foi confirmada.",
        "See events in plain language and know when a detail is not yet confirmed."), "bracos-cruzados")}
      <div class="split"><div class="surface">
        <div class="field"><label for="wallet">${T("Carteira de exemplo", "Example wallet")}</label>
        <select id="wallet">
          <option value="alpha" ${state.wallet === "alpha" ? "selected" : ""}>${T("Carteira A · movimentações", "Wallet A · activity")}</option>
          <option value="beta" ${state.wallet === "beta" ? "selected" : ""}>${T("Carteira B · recebimento", "Wallet B · receiving")}</option>
          <option value="empty" ${state.wallet === "empty" ? "selected" : ""}>${T("Carteira C · sem eventos", "Wallet C · no events")}</option>
        </select></div>
        <div class="metric-grid" style="grid-template-columns:1fr 1fr">
          <div class="metric"><span>${T("SALDO CONFIRMADO", "CONFIRMED BALANCE")}</span><strong>${projected.balance}</strong><span>${T("cotas no histórico local", "shares in local history")}</span></div>
          <div class="metric"><span>${T("PENDENTE", "PENDING")}</span><strong>${projected.pending}</strong><span>${T("evento não finalizado", "unfinalized event")}</span></div>
        </div>
        <div class="section-heading"><h2>${T("Linha do tempo", "Timeline")}</h2></div>
        ${entries ? `<ol class="timeline">${entries}</ol>` : `<div class="result warn">${T("Nenhum evento encontrado para esta carteira. Não é possível confirmar um saldo.", "No events found for this wallet. A balance cannot be confirmed.")}</div>`}
      </div><div class="surface">
        <div class="lina-panel"><img src="${image("explicando")}" alt="Lina"><div><b>${T("O que o registro comprova", "What the record proves")}</b>
        <p class="tiny">${T("O evento mostra o movimento da cota. Direitos, pagamento e lastro exigem outras fontes.", "An event shows share movement. Rights, payment and reserves require other sources.")}</p></div></div>
        <div class="result warn"><strong>${T("Origem dos registros", "Record source")}</strong>
          <p>${T("Esta linha do tempo usa eventos sintéticos locais. Em produção, os eventos viriam do contrato publicado em Sepolia.", "This timeline uses local synthetic events. In production, the events would come from the contract published on Sepolia.")}</p>
          <a href="./fixtures/eventos-cotas-ficticios.json">${T("Abrir fonte local", "Open local source")}</a>
        </div>
        <div class="button-row"><button class="btn outline" data-action="token-evidence" ${selected ? "" : "disabled"}>${T("Ver evidência técnica", "View technical evidence")}</button></div>
        <dialog class="bridge-dialog" id="token-evidence" aria-labelledby="token-evidence-title">
          <h2 id="token-evidence-title">${T("Evidência técnica", "Technical evidence")}</h2>
          <pre>${selected ? esc(JSON.stringify(selected, null, 2)) : ""}</pre>
          <form method="dialog"><button class="btn outline">${T("Fechar", "Close")}</button></form>
        </dialog>
        ${linaHelp?.({ id: "token-local", question: T("Por que o saldo não mudou?", "Why did the balance stay the same?"),
          answer: T("A transferência bloqueada e o evento pendente mantêm o saldo confirmado. Confira o histórico da carteira fictícia.",
            "The blocked transfer and pending event leave the confirmed balance unchanged. Check the fictional wallet history."),
          href: "./fixtures/eventos-cotas-ficticios.json" }) ?? ""}
        <div class="callout" style="margin-top:18px">${T("Uma transferência bloqueada aparece na linha do tempo, mas não diminui o saldo. Eventos pendentes também não alteram o saldo confirmado.", "A blocked transfer appears in the timeline but does not reduce balance. Pending events do not change confirmed balance.")}</div>
      </div></div>`;
  }

  let receiptId = "";
  const shareKinds = ["issuance", "buy", "sell", "redemption"];
  const shareOrderKinds = [...shareKinds, "market"];
  const awaiting = ["pending", "processing", "review", "open"];
  const shareMovements = portfolio => portfolio.movements.filter(move => shareKinds.includes(move.kind));

  function renderCustody({ positions, lots, prefs }) {
    const locale = app.lang === "en" ? "en-US" : "pt-BR";
    const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 4 });
    const units = value => prefs.private ? "••••" : number.format(value);
    const confirmed = positions.reduce((sum, position) => sum + position.quantity, 0);
    const available = positions.reduce((sum, position) => sum + (position.availableQuantity ?? position.quantity), 0);
    const now = Date.now();
    let locked = 0;
    let nextUnlock = Infinity;
    for (const lot of lots) {
      const unlock = pixRedemptionUnlockAt(lot.at);
      if (lot.shares > 0 && unlock > now) {
        locked += lot.shares;
        nextUnlock = Math.min(nextUnlock, unlock);
      }
    }
    const date = Number.isFinite(nextUnlock) && !prefs.private
      ? new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(nextUnlock) : "";
    return `<section class="surface invest-stack protection-section" aria-labelledby="share-custody-title">
      <h2 id="share-custody-title">${T("Em custódia", "In custody")}</h2>
      <dl class="share-custody-facts">
        <div><dt>${T("Cotas confirmadas", "Confirmed shares")}</dt><dd>${units(confirmed)}</dd></div>
        <div><dt>${T("Disponíveis no mercado", "Available on the market")}</dt><dd>${units(available)}</dd></div>
        <div><dt>${T("Em carência para resgate", "In redemption lockup")}</dt><dd>${units(locked)}</dd></div>
      </dl>
      ${date ? `<p class="muted">${T("A primeira carência do Pix termina em", "The first Pix lockup ends on")} <time datetime="${new Date(nextUnlock).toISOString()}">${date}</time>.</p>` : ""}
      ${positions.length ? `<details class="share-guide">
        <summary>${T("Ver posições por ativo", "View holdings by asset")}</summary>
        <div class="table-wrap"><table class="data-table"><thead><tr><th scope="col">${T("Ativo", "Asset")}</th><th scope="col">${T("Cotas confirmadas", "Confirmed shares")}</th><th scope="col">${T("Disponíveis no mercado", "Available on the market")}</th><th scope="col">${T("Valor da posição", "Holding value")}</th></tr></thead>
        <tbody>${positions.map(position => `<tr><th scope="row">${esc(position.name)}</th><td>${units(position.quantity)}</td><td>${units(position.availableQuantity ?? position.quantity)}</td><td>${esc(fmtMoney(position.quantity * position.price, position.currency))}</td></tr>`).join("")}</tbody></table></div>
        ${confirmed > available ? `<p class="muted">${T("Cotas emitidas pelo Pix seguem o fluxo de resgate do Pix.", "Shares issued through Pix follow the Pix redemption flow.")}</p>` : ""}
      </details>` : `<p>${T("As cotas adquiridas aparecem aqui após a confirmação.", "Purchased shares appear here after confirmation.")}</p>
        <a class="btn outline" href="#assets" data-page="assets">${T("Explorar ativos", "Explore assets")}</a>`}
    </section>`;
  }

  function renderCycleGuide() {
    return `<details class="surface protection-section share-guide" id="share-cycle-guide">
      <summary>${T("Entenda o ciclo da cota", "Understand the share lifecycle")}</summary>
      <div class="share-stages" role="group" aria-label="${T("Ciclo da cota", "Share lifecycle")}">
        ${stages.map(([pt, en], index) => `<button type="button" class="btn outline" data-action="token-stage" data-stage="${index}" aria-pressed="${index === stage}">${T(pt, en)}</button>`).join("")}
      </div>
      <p class="callout" aria-live="polite">${T(...stages[stage].slice(2))}</p>
      <button type="button" class="btn outline" data-action="token-use-example">${T("Preencher a carteira de exemplo", "Fill in the example wallet")}</button>
    </details>`;
  }

  function renderAccountTimeline(activity, pending, rejected, privateMode) {
    const locale = app.lang === "en" ? "en-US" : "pt-BR";
    const dateTime = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
    const quantityFormat = new Intl.NumberFormat(locale, { maximumFractionDigits: 4 });
    const explanations = {
      issuance: T("As cotas foram emitidas e passaram a compor sua posição na conta simulada.", "The shares were issued and added to your holdings in the simulated account."),
      buy: T("As cotas da compra entraram na sua posição e ficaram sob custódia na conta simulada.", "The purchased shares were added to your holdings in the simulated account."),
      sell: T("As cotas vendidas saíram da sua posição na conta simulada.", "The sold shares were removed from your holdings in the simulated account."),
      redemption: T("As cotas resgatadas saíram da sua posição na conta simulada.", "The redeemed shares were removed from your holdings in the simulated account.")
    };
    const records = [
      ...activity.map(move => ({ ...move, status: "settled" })),
      ...pending, ...rejected
    ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    return `<section class="surface invest-stack protection-section" aria-labelledby="share-history-title">
      <h2 id="share-history-title">${T("Linha do tempo das suas cotas", "Your share timeline")}</h2>
      ${records.length ? `<ol class="timeline share-timeline" role="list">${records.map(record => {
        const settled = record.status === "settled";
        const rejected = record.status === "rejected";
        const label = app.lang === "en" ? record.labelEn ?? record.label : record.label;
        const status = settled ? T("Confirmado", "Confirmed") : rejected ? T("Recusado", "Rejected") : T("Em andamento", "In progress");
        const explanation = settled ? explanations[record.kind] : rejected
          ? T("A operação foi recusada e nenhuma cota foi movimentada.", "The operation was rejected and no shares were moved.")
          : T("A operação ainda está em andamento. Ela só alterará o saldo de cotas após a confirmação.", "The operation is still in progress. Your share balance only changes after confirmation.");
        const date = new Date(record.at);
        return `<li data-key="share-history:${esc(record.id)}"><details>
          <summary><strong>${esc(label)}</strong><span class="pill${settled ? "" : " orange"}">${status}</span>
            <small><time datetime="${esc(record.at)}">${esc(Number.isNaN(date.getTime()) ? T("Data indisponível", "Date unavailable") : dateTime.format(date))}</time>
            ${!privateMode && record.quantity ? ` · ${quantityFormat.format(record.quantity)} ${record.quantity === 1 ? T("cota", "share") : T("cotas", "shares")}` : ""}</small></summary>
          <p>${explanation}</p>
          ${record.assetName ? `<p>${T("Ativo", "Asset")} · ${esc(record.assetName)}</p>` : ""}
          ${!settled && !privateMode && record.amount > 0 ? `<p>${T("Valor da ordem", "Order amount")} · ${esc(fmtMoney(record.amount, record.currency))}</p>` : ""}
          ${settled ? `<button type="button" class="btn outline" data-action="token-account-receipt" data-receipt="${esc(record.id)}">${T("Ver comprovante técnico", "View technical receipt")}</button>` : ""}
        </details></li>`;
      }).join("")}</ol>` : `<p>${T("As movimentações da sua conta simulada aparecem aqui quando você emite, compra, vende ou resgata cotas.", "Activity from your simulated account appears here when you issue, buy, sell, or redeem shares.")}</p>`}
    </section>`;
  }

  function renderSandbox() {
    return `<details class="surface protection-section" ${state.selectedId ? "open" : ""}><summary>${T("Explorar registros fictícios de custódia", "Explore fictional custody records")}</summary>${renderExamples()}</details>`;
  }

  function render() {
    if (!investor) return renderExamples();
    const portfolio = investor.get();
    const privateMode = portfolio.prefs.private;
    const activity = shareMovements(portfolio);
    const selected = activity.find(move => move.id === receiptId);
    const shareOrders = portfolio.orders.filter(order => shareOrderKinds.includes(order.kind));
    const pending = shareOrders.filter(order => awaiting.includes(order.status));
    const rejected = shareOrders.filter(order => order.status === "rejected");
    return `${heading(T("CARTEIRA", "WALLET"), T("Minhas posições e custódia", "My holdings and custody"), T("Veja as cotas confirmadas, o que aguarda liquidação e os comprovantes da conta simulada.", "Review confirmed shares, activity awaiting settlement, and receipts from your simulated account."), "bracos-cruzados")}
      ${renderCustody(portfolio)}
      ${renderAccountTimeline(activity, pending, rejected, privateMode)}
      ${renderCycleGuide()}
      ${renderVerifier()}
      <dialog class="bridge-dialog" id="token-account-evidence" aria-labelledby="token-account-evidence-title">
        <h2 id="token-account-evidence-title">${T("Comprovante técnico", "Technical receipt")}</h2>
        <p>${T("Registro da conta simulada neste dispositivo.", "Record from the simulated account on this device.")}</p>
        ${selected ? `<pre>${esc(JSON.stringify(privateMode ? { id: selected.id, kind: selected.kind, at: selected.at } : selected, null, 2))}</pre>` : ""}
        <form method="dialog"><button class="btn outline">${T("Fechar", "Close")}</button></form></dialog>`;
  }

  function onChange(e) {
    if (e.target.id === "wallet") {
      state.wallet = e.target.value;
      state.selectedId = null;
      shell();
    }
  }

  function onClick(el) {
    if (el.dataset.action === "token-use-example") {
      request++;
      lookup = undefined;
      address = exampleAddress;
      shell();
      const input = $("#token-sepolia-address");
      input.value = exampleAddress;
      input.focus();
    }
    if (el.dataset.action === "token-stage") {
      stage = Number(el.dataset.stage);
      shell();
      $(`[data-stage="${stage}"]`)?.focus();
    }
    if (el.dataset.action === "token-account-receipt") {
      receiptId = el.dataset.receipt;
      shell();
      $("#token-account-evidence")?.showModal();
    }
    if (el.dataset.action === "token-narrate") {
      state.selectedId = el.dataset.event;
      shell();
      document.querySelector('[data-action="token-narrate"][aria-pressed="true"]')?.focus();
    }
    if (el.dataset.action === "token-evidence") $("#token-evidence")?.showModal();
  }

  function afterRender() {
    if (investor && app.page !== "sandbox") return;
    const events = state.tokenData?.wallets?.[state.wallet] ?? [];
    const ordered = [...events].sort((a, b) => a.date.localeCompare(b.date));
    const index = ordered.findIndex(event => event.id === state.selectedId);
    const event = ordered[index];
    if (event) {
      const warning = tokenEventNeedsVerification(event, ordered[index - 1]);
      const pose = warning ? "alerta" : { mint: "comemorando", burn: "cofrinho" }[event.type] ?? "explicando";
      const pt = warning ? " Detectei uma inconsistência na linha do tempo. Recomendo conferir a evidência técnica." : "";
      const en = warning ? " I found a discrepancy in the timeline. I recommend checking the technical evidence." : "";
      const pending = !event.final && event.type !== "blocked";
      window.__lina?.say(pose,
        (pending ? "Evento pendente. " : "") + narrateTokenEvent(event, "pt") + pt,
        (pending ? "Pending event. " : "") + narrateTokenEvent(event, "en") + en);
    } else if (ordered.some((item, i) => tokenEventNeedsVerification(item, ordered[i - 1]))) {
      window.__lina?.say("alerta",
        "Detectei uma inconsistência na linha do tempo. Recomendo conferir a evidência técnica.",
        "I found a discrepancy in the timeline. I recommend checking the technical evidence.");
    }
  }

  function loadEvents() {
    fixtureRequest ??= fetch("./fixtures/eventos-cotas-ficticios.json").then(response => {
      if (!response.ok) throw new Error("EXAMPLE_UNAVAILABLE");
      return response.json();
    }).then(data => {
      state.tokenData = data;
      if (app.page === "sandbox") shell();
      return data;
    }).catch(() => {
      fixtureRequest = undefined;
      return null;
    });
    return fixtureRequest;
  }
  return { render, renderSandbox, onClick, onChange, onSubmit, loadEvents, afterRender,
    contextData: () => ({ events: investor ? shareMovements(investor.get()).length : state.tokenData?.wallets?.[state.wallet]?.length ?? 0 }) };
}
