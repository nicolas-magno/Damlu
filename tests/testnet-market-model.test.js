import test from 'node:test';
import assert from 'node:assert/strict';
import { money, priceCents, tradeQuote, offerState } from '../src/testnet-market-model.js';

test('market prices use exact cents and match contract rounding for spread and early exit', () => {
  assert.equal(priceCents('5,06'),506n);
  assert.equal(priceCents('5.1'),510n);
  for (const value of ['0','-1','5,123','1e3','abc','']) assert.throws(() => priceCents(value));
  assert.deepEqual(tradeQuote(30,506,100,200,2000,1000),{gross:15180n,spread:151n,penalty:303n,net:14726n});
  assert.deepEqual(tradeQuote(30,506,100,200,2000,2000),{gross:15180n,spread:151n,penalty:0n,net:15029n});
  assert.equal(money(14726n),'R$ 147,26');
  assert.equal(priceCents('9007199254740993,01'),900719925474099301n);
});
test('expired and closed offers cannot be presented as open', () => {
  assert.equal(offerState({closed:false,expiresAt:100},99),'Aberta');
  assert.equal(offerState({closed:false,expiresAt:100},100),'Expirada');
  assert.equal(offerState({closed:true,expiresAt:100},99),'Encerrada');
});
