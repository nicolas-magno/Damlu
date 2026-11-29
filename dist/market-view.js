import { marketPrice, marketOfferBreakdown } from './market-demo.js';

export const marketActionLabels = {
  transfer: ['Transferência', 'Transfer'], offer: ['Oferta', 'Offer'],
  bid: ['Proposta', 'Bid'], settle: ['Liquidação', 'Settlement'], cancel: ['Cancelamento', 'Cancellation']
};

const suggestedActions = {
  SENDER_NOT_APPROVED: ['Conclua ou solicite revisão do cadastro da carteira de origem.', 'Complete or request a review of the sender’s registration.'],
  RECIPIENT_NOT_APPROVED: ['Peça ao destinatário que conclua o cadastro.', 'Ask the recipient to complete registration.'],
  LOCKUP: ['Aguarde o término da carência para repetir a operação.', 'Wait until the lockup ends before trying again.'],
  JURISDICTION: ['Solicite uma revisão da jurisdição da carteira.', 'Request a review of the wallet’s jurisdiction.'],
  CONCENTRATION: ['Reduza a quantidade para ficar dentro do limite.', 'Reduce the amount to stay within the limit.'],
  OFFER_OPEN: ['Cancele ou conclua a oferta aberta.', 'Cancel or complete the open offer.'],
  BALANCE: ['Confira o saldo disponível e reduza a quantidade.', 'Check available shares and reduce the quantity.'],
  BRL_BALANCE: ['Revise o saldo e o valor da proposta fictícia.', 'Review the balance and the fictional bid amount.'],
  OFFER_UNAVAILABLE: ['Confira o prazo, o estado e o preço da oferta.', 'Check the offer’s expiry, status and price.'],
  BID_UNAVAILABLE: ['Confira se há uma proposta ativa para esta oferta.', 'Check for an active bid on this offer.']
};

export function marketNextSteps(reasons, T) {
  return reasons.map(code => T(...(suggestedActions[code] ?? ['Confira as condições da operação.', 'Check the operation rules.']))).join(' ');
}
const messages={
  SENDER_NOT_APPROVED:['A carteira de origem precisa de aprovação. Solicite revisão do cadastro.','The sender wallet needs approval. Request a registration review.'],
  RECIPIENT_NOT_APPROVED:['A carteira de destino ainda não foi aprovada. Convide a pessoa a concluir o cadastro.','The recipient wallet is not approved. Invite them to complete registration.'],
  JURISDICTION:['A jurisdição de uma das carteiras não está habilitada. Peça revisão à equipe.','A wallet jurisdiction is not enabled. Request a review.'],
  LOCKUP:['A carência da carteira de origem ainda não terminou. Aguarde a data de liberação.','The sender lockup has not ended. Wait until the release date.'],
  CONCENTRATION:['A transferência excederia o limite por carteira. Reduza a quantidade.','The transfer exceeds the wallet limit. Reduce the amount.'],
  BALANCE:['O saldo disponível não cobre a quantidade, incluindo ofertas abertas. Reduza a quantidade.','Available balance does not cover the amount, including open offers. Reduce the amount.'],
  BRL_BALANCE:['O comprador não tem créditos fictícios suficientes para a proposta.','The buyer lacks enough fictional credits for the bid.'],
  OFFER_OPEN:['Já existe uma oferta aberta. Cancele ou conclua essa oferta.','An offer is already open. Cancel or complete it.'],
  OFFER_UNAVAILABLE:['A oferta foi cancelada, expirou ou o preço proposto é inválido.','The offer was cancelled, expired, or the proposed price is invalid.'],
  BID_UNAVAILABLE:['A proposta não pode mais ser aceita. Verifique a oferta e sua validade.','The bid can no longer be accepted. Check the offer and its expiry.']
};
export function marketMessage(code,T,m){
  if(code==='LOCKUP'&&m){
    const days=Math.max(0,Math.ceil((m.wallets.seller.unlockAt-m.now)/86400000));
    return T(`Faltam ${days} dia${days===1?'':'s'} de carência. Aguarde a liberação.`,`${days} day${days===1?'':'s'} of lockup remain. Wait until release.`);
  }
  const pair=messages[code]||[code,code];return T(pair[0],pair[1]);
}
export function renderMarket({m,notice,T,heading,fmt,esc}){
  const offer=m.offer,bid=m.bids.find(b=>b.status==='OPEN'&&b.offerId===offer?.id);
  const {gross, spread, penalty, seller: net} = marketPrice(m, bid?.priceCents ?? 506, offer?.amount ?? 30);
  const expired = offer && !offer.closed && offer.expiresAt <= m.now;
  const breakdown = offer && !offer.closed && !expired ? marketOfferBreakdown(m) : null;
  const fictional = T('SIMULAÇÃO FICTÍCIA', 'FICTIONAL SIMULATION');
  const remaining = Math.max(0, Math.ceil((m.wallets.seller.unlockAt - m.now) / 86_400_000));
  const walletLabels = {
    seller: T('Vendedor', 'Seller'), buyer: T('Comprador', 'Buyer'), brother: T('Irmão', 'Brother')
  };
  const status=offer?(offer.closed?offer.acceptedBid?T('Liquidada','Settled'):T('Cancelada','Cancelled'):expired?T('Expirada','Expired'):T('Aberta','Open')):T('Nenhuma oferta','No offer');
  const eventNames={BLOCKED:T('Bloqueada','Blocked'),TRANSFER:T('Transferência','Transfer'),OFFER:T('Oferta aberta','Offer opened'),BID:T('Proposta feita','Bid placed'),SETTLED:T('Liquidada','Settled'),CANCELLED:T('Cancelada','Cancelled')};
  return `${heading(T('TRANSFERÊNCIAS E CÂMBIO','TRANSFERS AND FX'),T('Transferir só quando puder.','Transfer only when permitted.'),T('Confira as condições, negocie moedas fictícias e veja cada decisão registrada.','Check the rules, trade fictional currencies and inspect each decision.'),'comparando')}
  <div class="result warn"><strong>${fictional}</strong><p>${T('As ações desta tela usam carteiras e saldos fictícios. O contrato foi compilado e testado em EVM local.','This page uses fictional wallets and balances. The contract was compiled and tested in a local EVM.')}</p><a href="./testnet-market.html">${T('Abrir visão técnica da Sepolia','Open Sepolia technical view')}</a></div>
  ${notice?`<div class="result ${notice.ok?'':'warn'}" role="status"><strong>${notice.ok?T('Operação registrada','Operation recorded'):T('🚫 Operação bloqueada','🚫 Operation blocked')}</strong><p>${esc(notice.text)}</p>${notice.next ? `<p><b>${T("O que fazer", "What to do")}</b> · ${esc(notice.next)}</p>` : ""}</div>`:''}
  <div class="split" style="margin-top:18px"><div class="surface"><div class="eyebrow">${fictional}</div><h2>${T('Envie 5 euros fictícios','Send 5 fictional euros')}</h2><p>${T('O irmão ainda não está aprovado. A mesma regra é verificada dentro do contrato, inclusive em transferFrom.','The brother is not yet approved. The same rule is enforced by the contract, including transferFrom.')}</p><ul class="line-list"><li><span>${T('Saldo de origem','Sender balance')}</span><b>${m.wallets.seller.eur} EUR</b></li><li><span>${T('Irmão aprovado','Brother approved')}</span><b>${m.wallets.brother.approved?T('Sim','Yes'):T('Não','No')}</b></li><li><span>${T('Comprador aprovado','Buyer approved')}</span><b>${m.wallets.buyer.approved?T('Sim','Yes'):T('Não','No')}</b></li><li><span>${T('Carência do vendedor','Seller lockup')}</span><b>${remaining ? remaining + T(' dias restantes',' days left'):T('Encerrada','Ended')}</b></li><li><span>${T('Jurisdição do comprador','Buyer jurisdiction')}</span><b>${m.wallets.buyer.jurisdiction?T('Habilitada','Enabled'):T('Bloqueada','Blocked')}</b></li><li><span>${T('Limite do comprador','Buyer limit')}</span><b>${m.wallets.buyer.maxEUR} EUR</b></li></ul><div class="button-row"><button class="btn outline" data-action="market-send-brother">${T('Enviar ao irmão','Send to brother')}</button><button class="btn outline" data-action="market-send-buyer">${T('Enviar ao comprador','Send to buyer')}</button><button class="btn light" data-action="market-approve-brother">${T('Aprovar irmão fictício','Approve fictional brother')}</button></div><div class="button-row"><button class="btn light" data-action="market-toggle-lockup">${T('Alternar carência','Toggle lockup')}</button><button class="btn light" data-action="market-toggle-jurisdiction">${T('Alternar jurisdição','Toggle jurisdiction')}</button><button class="btn light" data-action="market-toggle-limit">${T('Alternar limite','Toggle limit')}</button></div></div>
  <div class="surface"><div class="eyebrow">${fictional}</div><h2>${offer?.amount ?? 30} EUR · ${status}</h2>${expired ? `<p role="status">${T('Cancele a oferta expirada para liberar o saldo reservado e abrir outra.', 'Cancel the expired offer to release its reserved balance and list another.')}</p>` : ''}<p>${T('O vendedor anuncia, o comprador propõe R$ 5,06 por euro e o vendedor decide. As regras são conferidas novamente no aceite.','The seller lists, the buyer bids R$ 5.06 per euro, and the seller decides. Rules are checked again on acceptance.')}</p><ul class="line-list"><li><span>${T('Cotação de tela','Screen quote')}</span><b>R$ 5,10/EUR</b></li><li><span>${T('Preço pedido','Ask price')}</span><b>R$ 5,10/EUR</b></li><li><span>${T('Proposta','Bid')}</span><b>${bid?'R$ 5,06/EUR':T('Aguardando','Pending')}</b></li></ul><div class="button-row"><button class="btn outline" data-action="market-open">${T('Publicar oferta','List offer')}</button><button class="btn outline" data-action="market-bid">${T('Propor R$ 5,06','Bid R$ 5.06')}</button><button class="btn" data-action="market-accept">${T('Aceitar e liquidar','Accept and settle')}</button><button class="btn light" data-action="market-cancel">${T('Cancelar oferta','Cancel offer')}</button></div><div class="button-row"><button class="btn light" data-action="market-revoke-buyer">${m.wallets.buyer.approved?T('Revogar comprador fictício','Revoke fictional buyer'):T('Reaprovar comprador fictício','Reapprove fictional buyer')}</button><button class="btn light" data-action="market-reset">${T('Reiniciar cenário','Reset scenario')}</button></div></div></div>
  <div class="split" style="margin-top:18px"><div class="surface"><h3>${T('Como o preço é formado','How the price is formed')}</h3><p class='eyebrow'>${fictional}</p><ul class="line-list"><li><span>${offer?.amount ?? 30} EUR × ${fmt((bid?.priceCents ?? 506) / 100)}</span><b>${fmt(gross/100)}</b></li><li><span>${T('Spread da estrutura','Venue spread') + ' · ' + m.spreadBps / 100 + '%'}</span><b>−${fmt(spread/100)}</b></li><li><span>${T('Saída antecipada','Early exit') + ' · ' + m.earlyExitBps / 100 + '%'}</span><b>−${fmt(penalty/100)}</b></li><li><span>${T('Líquido do vendedor','Seller net')}</span><b>${fmt(net/100)}</b></li></ul><p class="tiny">${T('A proposta tem deságio de R$ 0,04/EUR frente à cotação de tela. O vendedor pode comparar o líquido e o prazo da oferta com os do resgate. A emissão de novas cotas depende da entrada primária.','The bid is R$ 0.04/EUR below the screen quote. The seller can compare net proceeds and timing with redemption. New units require primary issuance.')}</p></div>
  <div class="surface"><h3>${T('Histórico do cenário','Scenario history')}</h3>${m.events.length?`<ol class="timeline">${m.events.map(e=>`<li><small>${esc(e.at)} · ${esc(e.id)}</small><b>${eventNames[e.type]}</b><span>${esc(e.detail)}</span></li>`).join('')}</ol>`:`<p>${T('Nenhuma ação registrada ainda.','No actions recorded yet.')}</p>`}</div></div>
  ${breakdown ? `<section class="surface" style="margin-top:18px">
    <h3>${T('Composição do preço mínimo de venda', 'Minimum sale price breakdown')}</h3>
    <p class="eyebrow">${fictional}</p>
    <ul class="line-list">
      <li><span>${T('Preço base da cota', 'Base share price')}</span><b>${fmt(breakdown.base, 'EUR')}</b></li>
      <li><span>${T('Spread da estrutura', 'Venue spread')} · ${breakdown.spread * 100}%</span><b>${fmt(breakdown.spread, 'EUR')}</b></li>
      <li><span>${T('Penalidade antecipada', 'Early exit penalty')} · ${breakdown.penalty * 100}%</span><b>${fmt(breakdown.penalty, 'EUR')}</b></li>
      <li><strong>${T('Preço mínimo de venda ilustrativo', 'Illustrative minimum sale price')}</strong><b>${fmt(breakdown.minimum, 'EUR')}</b></li>
    </ul>
    <p class="tiny">${T('Exemplo por cota em euros com taxas próprias. A liquidação usa as taxas e a proposta em reais mostradas acima.', 'Per-share example in euros with its own rates. Settlement uses the rates and BRL bid shown above.')}</p>
  </section>` : ''}
  <section class="surface" style="margin-top:18px"><h3>${T('Histórico de operações', 'Operation history')}</h3>
    <p class="eyebrow">${fictional}</p>
    ${m.history?.length ? `<div class="table-wrap"><table class="data-table"><thead><tr>
      ${[T('Data e hora', 'Date and time'), T('Operação', 'Operation'), T('Carteira', 'Wallet'), T('Quantidade', 'Quantity'), T('Resultado', 'Result'), T('Motivo', 'Reason')].map(label => `<th scope="col">${label}</th>`).join('')}
    </tr></thead><tbody>
      ${m.history.map(entry => `<tr><td><time datetime="${esc(entry.timestamp)}">${new Date(entry.timestamp).toLocaleString(T('pt-BR', 'en-US'))}</time></td>
        <td>${T(...marketActionLabels[entry.action])}</td><td>${esc(walletLabels[entry.wallet] ?? entry.wallet)}</td><td>${esc(entry.qty ?? '—')}</td>
        <td>${entry.result === 'approved' ? T('Aprovada', 'Approved') : T('Bloqueada', 'Blocked')}</td><td>${esc(entry.reason.join(', ') || '—')}</td></tr>`).join('')}
    </tbody></table></div>` : `<p>${T('Nenhuma tentativa registrada.', 'No attempts recorded.')}</p>`}
  </section>`;
}
