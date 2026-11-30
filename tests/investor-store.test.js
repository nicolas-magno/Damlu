import test from 'node:test';
import assert from 'node:assert/strict';
import { createInvestorStore } from '../dist/investor-store.js';

function setup() {
  const map = new Map();
  const storage = { getItem: key => map.get(key) ?? null, setItem: (key, value) => map.set(key, value) };
  const profile = { email: 'ana@example.test', walletId: 'demo:ana' };
  const options = { storage, now: () => new Date('2026-11-29T12:00:00Z'), id: () => String(map.size) };
  return { store: createInvestorStore(profile, options), reload: (who = profile) => createInvestorStore(who, options) };
}

const cash = { id: 'cash-1', kind: 'deposit', status: 'RECEIPT_READY', amountCents: 50_000,
  receipt: { id: 'receipt-1', confirmedAt: '2026-11-29T12:00:00Z' } };

test('Pix, conversion, buy and sell are shared and persist by account', () => {
  const {store, reload} = setup();
  store.syncPix({...cash, status: 'PENDING', receipt: null});
  assert.equal(store.get().balances.BRL, 0);
  store.syncPix(cash);
  store.syncPix(cash);
  assert.equal(store.get().balances.BRL, 500);
  assert.equal(store.exchange({from:'BRL', to:'USD', debit:125, credit:24}).ok, true);
  assert.equal(store.trade({side:'buy', id:'test', name:'Cota Teste', currency:'USD', price:10, quantity:2, fee:1}).ok, true);
  assert.deepEqual(store.get().balances, {BRL:375, USD:3, EUR:0});
  assert.equal(store.get().positions[0].quantity, 2);
  assert.equal(store.trade({side:'sell', id:'test', name:'Cota Teste', currency:'USD', price:10, quantity:1}).ok, true);
  assert.equal(reload().get().balances.USD, 13);
  assert.equal(reload({email:'bia@example.test',walletId:'demo:bia'}).get().positions.length, 0);
  assert.equal(store.get().snapshots.length, 4);
  store.syncPix({...cash,status:'PENDING',receipt:null});
  assert.equal(store.get().orders.find(order => order.id === cash.id).status, 'settled');
});

test('movements reject insufficient funds and legacy Pix shares respect lockup', () => {
  const {store} = setup();
  assert.equal(store.exchange({from:'BRL',to:'USD',debit:1,credit:1}).ok, false);
  assert.equal(store.trade({side:'buy',id:'x',currency:'USD',price:5,quantity:5}).ok, false);
  const legacy = {...cash, kind: undefined, id:'legacy', shares:3};
  store.syncPix(legacy);
  assert.equal(store.get().positions[0].availableQuantity, 0);
  assert.equal(store.trade({side:'sell',id:'damlu-usd',currency:'USD',price:10,quantity:1}).ok, false);
  assert.equal(store.get().balances.BRL, 0);
  assert.equal(store.get().positions[0].quantity, 3);
});

test('an old position redemption credits only once and preferences survive reload', () => {
  const {store, reload} = setup();
  const legacy = {...cash, kind: undefined, id:'legacy', shares:3,
    receipt:{id:'legacy-receipt',confirmedAt:'2026-10-01T12:00:00Z'}};
  store.syncPix(legacy);
  const redemption = {id:'redeemed-1',status:'SETTLED',shares:1,settledAt:'2026-11-29T12:00:00Z'};
  store.syncRedemption(redemption, legacy);
  store.syncRedemption(redemption, legacy);
  assert.equal(store.get().positions[0].quantity, 2);
  assert.equal(store.get().balances.USD, 10);
  store.setPreference('private', true);
  store.setPreference('currency', 'EUR');
  assert.equal(reload().get().prefs.private,true);
  assert.equal(reload().get().prefs.currency,'EUR');
  assert.equal(store.scheduleConversion({from:'BRL',to:'EUR',amount:100,target:0.18}).ok,true);
  assert.equal(store.get().orders[0].status,'pending');
});

test('late Pix records do not alter account balances or positions in earlier snapshots', () => {
  const {store} = setup();
  const issuance = {...cash, kind:undefined, id:'old', shares:5,
    receipt:{id:'old-receipt',confirmedAt:'2026-01-01T12:00:00Z'}};
  const redemption = {id:'old-exit',status:'SETTLED',shares:2,settledAt:'2026-02-01T12:00:00Z'};
  store.syncPix(issuance);
  store.syncPix(cash);
  store.syncRedemption(redemption, issuance);
  const [latest, feb] = store.get().snapshots;
  assert.equal(feb.at, redemption.settledAt);
  assert.equal(feb.balances.BRL,0);
  assert.equal(feb.positions[0].quantity,3);
  assert.equal(latest.balances.BRL,500);
  assert.equal(latest.positions[0].quantity,3);
});
