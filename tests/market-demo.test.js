import test from 'node:test';
import assert from 'node:assert/strict';
import {createMarketDemo,checkMarketTransfer,directTransfer,openMarketOffer,placeMarketBid,acceptMarketBid,cancelMarketOffer,marketPrice,marketBlockReason,marketOfferBreakdown} from '../dist/market-demo.js';

test('direct transfer checks approval, jurisdiction, lockup, concentration and balance',()=>{
  const m=createMarketDemo(1_000_000);
  assert.deepEqual(checkMarketTransfer(m,'seller','buyer',5),[]);
  assert.deepEqual(checkMarketTransfer(m,'seller','brother',5),['RECIPIENT_NOT_APPROVED']);
  assert.equal(directTransfer(m,'seller','brother',5).ok,false);
  assert.equal(m.wallets.seller.eur,60);
  m.wallets.brother.approved=true;
  m.wallets.brother.jurisdiction=false;
  assert.deepEqual(checkMarketTransfer(m,'seller','brother',5),['JURISDICTION']);
  m.wallets.brother.jurisdiction=true;
  m.wallets.seller.unlockAt=m.now+12000;
  assert.deepEqual(checkMarketTransfer(m,'seller','brother',5),['LOCKUP']);
  m.wallets.seller.unlockAt=0;
  m.wallets.brother.maxEUR=4;
  assert.deepEqual(checkMarketTransfer(m,'seller','brother',5),['CONCENTRATION']);
  m.wallets.brother.maxEUR=100;
  assert.deepEqual(checkMarketTransfer(m,'seller','brother',61),['BALANCE']);
  assert.equal(directTransfer(m,'seller','brother',5).ok,true);
  assert.equal(m.wallets.seller.eur,55);
  assert.equal(m.wallets.brother.eur,5);
});

test('offer, bid, accept and repricing conserve fictional EUR and BRL',()=>{
  const m=createMarketDemo(1_000_000);
  assert.equal(openMarketOffer(m).ok,true);
  assert.equal(placeMarketBid(m,506).ok,true);
  assert.deepEqual(marketPrice(m),{gross:15180,spread:151,penalty:303,seller:14726,quote:15300});
  const eurBefore=m.wallets.seller.eur+m.wallets.buyer.eur;
  const settled=acceptMarketBid(m);
  assert.equal(settled.ok,true);
  assert.equal(m.wallets.seller.eur+m.wallets.buyer.eur,eurBefore);
  assert.equal(m.wallets.seller.brl+m.wallets.buyer.brl,20000-151-303);
  assert.equal(acceptMarketBid(m).ok,false);
});

test('approval revoked after bid blocks settlement without changing balances',()=>{
  const m=createMarketDemo(1_000_000);
  openMarketOffer(m);placeMarketBid(m);
  m.wallets.buyer.approved=false;
  assert.deepEqual(acceptMarketBid(m).reasons,['RECIPIENT_NOT_APPROVED']);
  assert.equal(m.wallets.seller.eur,60);
  assert.equal(m.wallets.buyer.brl,20000);
  m.wallets.buyer.approved=true;
  assert.equal(acceptMarketBid(m).ok,true);
});

test('cancel and expiry prevent settlement; reserved balance cannot transfer',()=>{
  const m=createMarketDemo(1_000_000);
  openMarketOffer(m,30);
  assert.deepEqual(checkMarketTransfer(m,'seller','buyer',31),['BALANCE']);
  placeMarketBid(m);
  assert.equal(cancelMarketOffer(m).ok,true);
  assert.equal(acceptMarketBid(m).ok,false);
  const m2=createMarketDemo(1_000_000);
  openMarketOffer(m2);placeMarketBid(m2);m2.now+=3600001;
  assert.equal(acceptMarketBid(m2).ok,false);
});

test('a bid from a cancelled offer cannot settle a later offer',()=>{
  const m=createMarketDemo(1_000_000);
  openMarketOffer(m);placeMarketBid(m);cancelMarketOffer(m);
  openMarketOffer(m,20,520);
  assert.equal(acceptMarketBid(m).ok,false);
  assert.equal(m.wallets.seller.eur,60);
  assert.equal(placeMarketBid(m,500).ok,true);
  assert.equal(acceptMarketBid(m).ok,true);
  assert.equal(m.wallets.seller.eur,40);
});

test('D09 explains the principal block codes in both languages', () => {
  for (const [reason, metadata, pt, en] of [
    ['not_approved', {}, /carteira.*aprovada/, /wallet.*approved/],
    ['lockup', { daysRemaining: 12 }, /12 dias/, /12 days/],
    ['jurisdiction', {}, /jurisdição/, /jurisdiction/],
    ['concentration', { maxEUR: 4 }, /4 EUR/, /4 EUR/],
    ['offer_exists', {}, /oferta aberta/, /open offer/]
  ]) {
    const outcome = { ok: false, reason, ...metadata };
    assert.match(marketBlockReason(outcome, 'pt'), pt);
    assert.match(marketBlockReason(outcome, 'en'), en);
  }
});

test('D09 records approved and blocked market attempts with quantities and reasons', () => {
  const market = createMarketDemo(1_000_000);
  directTransfer(market, 'seller', 'brother', 5);
  directTransfer(market, 'seller', 'buyer', 5);
  openMarketOffer(market);
  openMarketOffer(market);
  placeMarketBid(market);
  cancelMarketOffer(market);
  acceptMarketBid(market);
  assert.equal(market.history.length, 7);
  assert.deepEqual(market.history.at(-1), {
    timestamp: new Date(market.now).toISOString(), action: 'transfer', wallet: 'brother', qty: 5,
    result: 'blocked', reason: ['RECIPIENT_NOT_APPROVED']
  });
  assert.equal(market.history[0].result, 'blocked');
  assert.equal(market.history[5].result, 'approved');
});

test('D09 uses the correct wallet for remaining days and concentration limits', () => {
  const market = createMarketDemo(1_000_000);
  openMarketOffer(market);
  market.wallets.buyer.unlockAt = market.now + 12 * 86_400_000;
  market.wallets.buyer.maxEUR = 4;
  const result = placeMarketBid(market);
  assert.match(marketBlockReason(result, 'pt'), /12 dias/);
  assert.match(marketBlockReason(result, 'en'), /4 EUR/);
});

test('D09 lists the EUR components for active and expired early exit terms', () => {
  const market = createMarketDemo(1_000_000);
  assert.deepEqual(marketOfferBreakdown(market), { base: 1, spread: 0.02, penalty: 0.05, minimum: 1.07 });
  market.now = market.wallets.seller.penaltyUntil;
  assert.deepEqual(marketOfferBreakdown(market), { base: 1, spread: 0.02, penalty: 0, minimum: 1.02 });
});
