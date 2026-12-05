import { currencies, money, offerState, sameAddress, shortAddress } from './testnet-market-model.js';
const esc = text => String(text).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const reviewLines = rows => `<dl class="review-lines">${rows.map(([label,value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`;
export function showPanel(name) {
  document.querySelectorAll('[data-trade-panel]').forEach(el => { el.hidden = el.dataset.tradePanel !== name; });
  document.querySelectorAll('[data-panel]').forEach(el => {
    const selected = el.dataset.panel === name;
    el.setAttribute('aria-pressed', String(selected)); el.classList.toggle('active', selected);
  });
}
export function renderAccount(data, account) {
  const { rules, balances, reserved, roles, jurisdiction, now } = data;
  document.getElementById('connection-label').textContent = `Carteira ${shortAddress(account)} · Ethereum Sepolia`;
  document.getElementById('account-summary').innerHTML = `<div class="market-rule-list">
    <span>${rules.approved ? 'Carteira aprovada' : 'Aprovação pendente'}</span>
    <span>${jurisdiction ? 'Jurisdição permitida' : 'Jurisdição bloqueada'}</span>
    <span>${BigInt(rules.unlockAt) <= BigInt(now) ? 'Carência encerrada' : 'Carência até ' + new Date(Number(rules.unlockAt)*1000).toLocaleDateString('pt-BR')}</span>
    <span>Limite por moeda: ${rules.maxBalance === (2n**256n-1n) ? 'sem teto configurado' : esc(rules.maxBalance)}</span></div>
    <div class="market-balances">${balances.map((balance,i) => `<article>${currencies[i]}<strong>${i === 0 ? money(balance-reserved[i]) : esc(balance-reserved[i]) + ' unidades'}</strong><small>${i === 0 ? money(reserved[i]) : esc(reserved[i])} reservados</small></article>`).join('')}</div>`;
  document.getElementById('admin-panel').hidden = !Object.values(roles).some(Boolean);
  document.querySelectorAll('[data-role]').forEach(el => { el.hidden = !roles[el.dataset.role]; });
}
export function renderBook(offers, bids, account, now) {
  const available = offers.filter(o => offerState(o,now) === 'Aberta' && !sameAddress(o.seller,account));
  document.getElementById('offer-book').innerHTML = available.length ? available.map(o => `<article class="market-offer"><header><h4>${esc(o.amount)} ${currencies[o.asset]}</h4><b>${money(o.askCents)} / unidade</b></header><p>Oferta #${o.id} · ${shortAddress(o.seller)}</p><small>Até ${new Date(Number(o.expiresAt)*1000).toLocaleString('pt-BR')}</small><br><button class="btn outline" data-select-offer="${o.id}">Escolher oferta</button></article>`).join('') : '<p class="market-empty">Nenhuma oferta de outra carteira disponível nesta consulta. Você pode publicar uma oferta em Vender moedas.</p>';
  const select = document.getElementById('bid-offer'); const selected = select.value;
  select.innerHTML = '<option value="">Selecione uma oferta</option>' + available.map(o => `<option value="${o.id}">#${o.id} · ${esc(o.amount)} ${currencies[o.asset]} · até ${money(o.askCents)} / un.</option>`).join('');
  if (available.some(o => String(o.id) === selected)) select.value = selected;
  const ownOffers = offers.filter(o => sameAddress(o.seller,account));
  const relevant = bids.filter(b => sameAddress(b.buyer,account) || ownOffers.some(o => o.id === Number(b.offerId)));
  document.getElementById('market-history').innerHTML = ownOffers.map(o => `<article class="market-offer"><h4>Sua oferta #${o.id} · ${offerState(o,now)}</h4><p>${esc(o.amount)} ${currencies[o.asset]} · ${money(o.askCents)} por unidade</p>${!o.closed ? `<button class="btn outline" data-market-op="cancelOffer" data-id="${o.id}">Cancelar e liberar saldo</button>` : ''}</article>`).join('') + relevant.map(b => {
    const offer = offers.find(o => o.id === Number(b.offerId));
    const actionable = !b.withdrawn && offer && offerState(offer,now) === 'Aberta';
    const seller = offer && sameAddress(offer.seller,account);
    return `<article class="market-offer"><h4>Proposta #${b.id} · oferta #${esc(b.offerId)}</h4><p>${money(b.priceCents)} por unidade · ${b.withdrawn ? 'Retirada' : actionable ? 'Aguardando aceite' : 'Encerrada ou indisponível'}</p><small>Comprador ${shortAddress(b.buyer)}</small><br>${actionable && seller ? `<button class="btn" data-market-op="acceptBid" data-id="${b.id}">Revisar aceite e custos</button>` : actionable ? `<button class="btn outline" data-market-op="withdrawBid" data-id="${b.id}">Retirar proposta</button>` : ''}</article>`;
  }).join('') || '<p class="market-empty">Você ainda não tem ofertas ou propostas entre os registros recentes. Novos registros aparecem após a confirmação.</p>';
}
