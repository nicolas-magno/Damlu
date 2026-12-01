import test from 'node:test';
import assert from 'node:assert/strict';
import {createMarketDemo,openMarketOffer,placeMarketBid} from '../dist/market-demo.js';
import {renderMarket,renderInvestorMarket,marketMessage} from '../dist/market-view.js';

test('market page exposes direct transfer, offer lifecycle, price and actionable block reason',()=>{
  const m=createMarketDemo(1_000_000);
  openMarketOffer(m);placeMarketBid(m);
  const html=renderMarket({m,notice:null,T:(pt)=>pt,heading:()=>'',fmt:n=>`R$ ${n.toFixed(2)}`,esc:String});
  for(const action of ['market-send-brother','market-open','market-bid','market-accept','market-cancel','market-revoke-buyer','market-toggle-lockup','market-toggle-jurisdiction','market-toggle-limit'])assert.match(html,new RegExp(`data-action="${action}"`));
  assert.match(html,/R\$ 147\.26/);
  assert.match(marketMessage('RECIPIENT_NOT_APPROVED',(pt)=>pt),/concluir o cadastro/);
  m.wallets.seller.unlockAt=m.now+12*86400000;
  assert.match(marketMessage('LOCKUP',(pt)=>pt,m),/12 dias/);
});

test('the view shows an expired offer and how to release its reservation', () => {
  const m = createMarketDemo(1_000_000);
  openMarketOffer(m);
  m.now = m.offer.expiresAt;
  const html = renderMarket({m, notice: null, T: pt => pt, heading: () => '', fmt: String, esc: String});
  assert.match(html, /30 EUR · Expirada/);
  assert.match(html, /Cancele a oferta expirada para liberar o saldo reservado/);
  assert.doesNotMatch(html, /Composição do preço mínimo de venda/);
});

test('a review shows unit price and fee before disabling a blocked order', () => {
  const html = renderInvestorMarket({
    T: pt => pt, esc: String, fmtMoney: amount => amount.toFixed(2),
    positions: [], orders: [], book: [],
    review: { side: 'buy', price: 100, quantity: 1, name: 'Cota fictícia', currency: 'USD', fee: 1 },
    blocked: 'Saldo insuficiente para o preço mais a taxa.'
  });
  assert.match(html, /100\.00 por cota/);
  assert.match(html, /Taxa simulada de 1% · 1\.00/);
  assert.match(html, /Saldo insuficiente para o preço mais a taxa/);
  assert.match(html, /data-action="investor-market-confirm" disabled/);
});
