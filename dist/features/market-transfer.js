import { connectMarketWallet, reviewMarketTransfer, sendMarketTransfer } from "../sepolia-client.js";
import { marketBlockReason } from "../market-demo.js";

export function createMarketTransferForm({ app, T, esc, shell, $ }) {
  let onChain = null;
  let transferBusy = false;
  let transferReview = null;
  let transferRequest = 0;
  let transferFields = { destination: "", quantity: "" };

  function render(currency) {
    return `<details class="invest-stack" ${onChain || transferBusy || transferReview ? "open" : ""}>
        <summary>${T("Transferir em Sepolia", "Transfer on Sepolia")}</summary>
        <form data-market-form="sepolia-p2p" class="invest-stack">
          <label class="field"><span>${T("Carteira de destino aprovada", "Approved destination wallet")}</span>
            <input name="destination" placeholder="0x…" autocomplete="off" maxlength="42" required ${transferBusy ? "disabled" : ""} value="${esc(transferFields.destination)}"></label>
          <label class="field"><span>${T("Unidades de", "Units of")} ${currency}</span>
            <input name="quantity" type="number" min="1" step="1" required ${transferBusy ? "disabled" : ""} value="${esc(transferFields.quantity)}"></label>
          <button class="btn outline" ${transferBusy ? "disabled" : ""}>${T("Conferir regras e estimar taxa", "Check rules and estimate fee")}</button>
        </form>
        <button class="btn outline" type="button" data-action="market-wallet-connect" ${transferBusy ? "disabled" : ""}>${T("Conectar carteira de teste", "Connect test wallet")}</button>
        <p>${T("Conecte a conta em Sepolia para conferir as regras e o gás. A carteira só pede assinatura após a revisão.", "Connect your Sepolia account to check the rules and gas. The wallet asks for a signature after review.")}</p>
        ${renderTransferReview(currency)}
        ${onChain ? `<p role="status">${esc(onChain.message)} ${onChain.link ? `<a href="${esc(onChain.link)}" target="_blank" rel="noopener noreferrer">Etherscan ↗</a>` : ""}</p>` : ""}
      </details>`;
  }

  function renderTransferReview(currency) {
    if (!transferReview) return "";
    const { result, input } = transferReview;
    const fee = result.ok ? `${(Number(result.estimatedFeeWei) / 1e18).toLocaleString(T("pt-BR", "en-US"), {
      maximumSignificantDigits: 4
    })} ETH` : T("Sem cobrança pelo bloqueio", "No fee for the blocked transfer");
    return `<div class="result ${result.ok ? "" : "warn"}" id="market-transfer-review" tabindex="-1">
      <strong>${result.ok ? T("Transferência pronta para revisão na carteira", "Transfer ready for wallet review")
        : T("Transferência bloqueada", "Transfer blocked")}</strong>
      <p>${T("Quantidade", "Amount")} · ${esc(input.quantity)} ${currency} · ${T("Transferência direta sem preço de venda", "Direct transfer, no sale price")}</p>
      <p>${T("Taxa de mercado: zero. Gás estimado", "Market fee: zero. Estimated gas")} · ${esc(fee)}</p>
      <p>${result.ok ? T("Aprovação, jurisdição, carência, concentração e saldo passaram na consulta. Confira o gás final na carteira.",
        "Approval, jurisdiction, lockup, concentration and balance passed the check. Check the final gas cost in the wallet.")
        : esc(marketBlockReason({ ...result, currency }, app.lang))}</p>
      ${result.ok ? `<button class="btn" data-action="market-transfer-confirm" ${transferBusy ? "disabled" : ""}>${T("Abrir carteira para assinar", "Open wallet to sign")}</button>` : ""}
    </div>`;
  }

  function transferError(error) {
    const errors = {
      NO_WALLET: ["Conecte uma carteira de teste compatível.", "Connect a compatible test wallet."],
      NO_ACCOUNT: ["Use Conectar carteira de teste e confira as regras novamente.", "Use Connect test wallet, then check the rules again."],
      WRONG_NETWORK: ["Selecione a rede Sepolia.", "Select the Sepolia network."],
      ACCOUNT_CHANGED: ["A conta mudou. Confira as regras novamente.", "Your account changed. Check the rules again."],
      TRANSFER_BLOCKED: ["O contrato bloqueou a transferência. Confira as regras da operação.", "The contract blocked the transfer. Review the transfer rules."],
      INVALID_TRANSFER: ["Confira endereço e quantidade.", "Check the address and quantity."],
      NOT_DEPLOYED: ["Configure o contrato de Mercado em Sepolia.", "Configure the Sepolia market contract."]
    };
    return T(...(errors[error.message] ?? ["A operação não foi concluída. Confira a conexão e tente novamente.", "The operation could not complete. Check the connection and try again."]));
  }

  async function connectWallet() {
    if (transferBusy) return;
    transferReview = null;
    const request = ++transferRequest;
    transferBusy = true;
    shell();
    try {
      await connectMarketWallet();
      if (request !== transferRequest) return;
      onChain = { message: T("Carteira conectada em Sepolia. Confira as regras para revisar a transferência.", "Wallet connected on Sepolia. Check the rules to review the transfer.") };
    } catch (error) {
      if (request !== transferRequest) return;
      onChain = { message: transferError(error) };
    } finally {
      if (request === transferRequest) {
        transferBusy = false;
        if (app?.page === "market") shell();
      }
    }
  }

  async function transferOnSepolia(input, reviewedAccount) {
    if (transferBusy) return;
    const request = ++transferRequest;
    transferBusy = true;
    onChain = { message: T("Consultando as regras em Sepolia…", "Checking the rules on Sepolia…") };
    shell();
    try {
      if (reviewedAccount) {
        const transfer = await sendMarketTransfer({ ...input, reviewedAccount });
        if (request !== transferRequest) return;
        transferReview = null;
        onChain = { message: T("Enviada à rede. Confira a confirmação no explorador.", "Sent to the network. Check confirmation in the explorer."), link: transfer.explorerUrl };
      } else {
        const result = await reviewMarketTransfer(input);
        if (request !== transferRequest) return;
        transferReview = { input, result };
        onChain = null;
      }
    } catch (error) {
      if (request !== transferRequest) return;
      transferReview = error.rejection ? { input, result: error.rejection } : null;
      onChain = error.rejection ? null : { message: transferError(error) };
    } finally {
      if (request === transferRequest) {
        transferBusy = false;
        if (app?.page === "market") {
          shell();
          $("#market-transfer-review")?.focus();
        }
      }
    }
  }

  function onInput({ target }) {
    if (target.form?.dataset.marketForm !== "sepolia-p2p") return;
    transferFields = { destination: target.form.elements.destination.value, quantity: target.form.elements.quantity.value };
    if (!transferReview && !onChain) return;
    transferReview = null;
    onChain = null;
    shell();
  }

  function prepare(form, asset) {
    if (transferBusy) return;
    transferFields = { destination: form.elements.destination.value, quantity: form.elements.quantity.value };
    transferReview = null;
    transferOnSepolia({ asset, destination: transferFields.destination.trim(), quantity: Number(transferFields.quantity) });
  }

  function confirm() {
    if (transferReview?.result.ok) transferOnSepolia(transferReview.input, transferReview.result.transaction.from);
  }

  function resetReview() {
    transferReview = null;
    onChain = null;
    transferRequest++;
    transferBusy = false;
  }

  function reset() {
    resetReview();
    transferFields = { destination: "", quantity: "" };
  }

  return { render, prepare, connectWallet, onInput, confirm, resetReview, reset,
    get busy() { return transferBusy; } };
}
