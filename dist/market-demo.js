import { EARLY_EXIT_BPS, earlyExitPenalty } from "./market-terms.js";
// Isolated, fictional browser scenario. The Solidity contract is the network authority.
export const marketAddress = {
  seller:'0x1111111111111111111111111111111111111111',
  buyer:'0x2222222222222222222222222222222222222222',
  brother:'0x3333333333333333333333333333333333333333'
};
export function createMarketDemo(now=Date.now(), currency="EUR"){
  return {
    now, currency, quoteCents:510, spreadBps:100, earlyExitBps:EARLY_EXIT_BPS,
    wallets:{
      seller:{approved:true,jurisdiction:true,unlockAt:now-1000,penaltyUntil:now+86400000,maxEUR:1000,eur:60,brl:0},
      buyer:{approved:true,jurisdiction:true,unlockAt:now-1000,penaltyUntil:0,maxEUR:100,eur:0,brl:20000},
      brother:{approved:false,jurisdiction:true,unlockAt:now-1000,penaltyUntil:0,maxEUR:100,eur:0,brl:0}
    },
    offer:null,bids:[],events:[],history:[],nextId:1
  };
}
export function checkMarketTransfer(m,from,to,amount,{includeReserved=true}={}){
  const a=m.wallets[from],b=m.wallets[to],reasons=[];
  if(!a?.approved)reasons.push('SENDER_NOT_APPROVED');
  if(!b?.approved)reasons.push('RECIPIENT_NOT_APPROVED');
  if(a&&!a.jurisdiction||b&&!b.jurisdiction)reasons.push('JURISDICTION');
  if(a&&m.now<a.unlockAt)reasons.push('LOCKUP');
  if(b&&b.eur+amount>b.maxEUR)reasons.push('CONCENTRATION');
  const held=includeReserved&&m.offer&&!m.offer.closed&&m.offer.seller===from?m.offer.amount:0;
  if(!a||!Number.isSafeInteger(amount)||amount<=0||a.eur-held<amount)reasons.push('BALANCE');
  return reasons;
}
function record(m,type,detail){m.events.unshift({id:m.nextId++,type,detail,at:new Date(m.now).toISOString()})}
function attempt(m, action, wallet, qty, result, lockupWallet = wallet) {
  if (result.reasons?.includes('LOCKUP')) {
    result.daysRemaining = Math.max(0, Math.ceil((m.wallets[lockupWallet].unlockAt - m.now) / 86_400_000));
  }
  if (result.reasons?.includes('CONCENTRATION')) Object.assign(result, { maxEUR: m.wallets[wallet].maxEUR, currency: m.currency });
  (m.history ??= []).unshift({
    timestamp: new Date(m.now).toISOString(), action, wallet, qty,
    result: result.ok ? 'approved' : 'blocked', reason: result.reasons ?? []
  });
  return result;
}

export function directTransfer(m,from,to,amount){
  const done = result => attempt(m, 'transfer', to, amount, result, from);
  const reasons=checkMarketTransfer(m,from,to,amount);
  if(reasons.length){record(m,'BLOCKED',reasons.join(', '));return done({ok:false,reasons})}
  m.wallets[from].eur-=amount;m.wallets[to].eur+=amount;
  record(m,'TRANSFER',`${amount} ${m.currency} · ${from} → ${to}`);
  return done({ok:true});
}
export function openMarketOffer(m,amount=30,askCents=510){
  const done = result => attempt(m, 'offer', 'seller', amount, result);
  if(m.offer&&!m.offer.closed)return done({ok:false,reasons:['OFFER_OPEN']});
  const seller=m.wallets.seller,reasons=[];
  if(!seller.approved)reasons.push('SENDER_NOT_APPROVED');
  if(!seller.jurisdiction)reasons.push('JURISDICTION');
  if(m.now<seller.unlockAt)reasons.push('LOCKUP');
  if(!Number.isSafeInteger(amount)||amount<=0||!Number.isSafeInteger(askCents)||askCents<=0||seller.eur<amount)reasons.push('BALANCE');
  if(reasons.length)return done({ok:false,reasons});
  m.offer={id:'OFFER-'+m.nextId,seller:'seller',amount,askCents,expiresAt:m.now+3600000,closed:false,acceptedBid:null};
  record(m,'OFFER',`${amount} ${m.currency} · pedido R$ ${(askCents/100).toFixed(2)}/${m.currency}`);
  return done({ok:true,offer:m.offer});
}
export function placeMarketBid(m,priceCents=506){
  const done = result => attempt(m, 'bid', 'buyer', m.offer?.amount ?? null, result);
  const offer=m.offer;
  if(!offer||offer.closed||offer.expiresAt<=m.now||!Number.isSafeInteger(priceCents)||priceCents<=0||priceCents>offer.askCents)return done({ok:false,reasons:['OFFER_UNAVAILABLE']});
  const buyer=m.wallets.buyer,reasons=[];
  if(!buyer.approved)reasons.push('RECIPIENT_NOT_APPROVED');
  if(!buyer.jurisdiction)reasons.push('JURISDICTION');
  if(m.now<buyer.unlockAt)reasons.push('LOCKUP');
  if(buyer.eur+offer.amount>buyer.maxEUR)reasons.push('CONCENTRATION');
  if(m.wallets.buyer.brl<offer.amount*priceCents)reasons.push('BRL_BALANCE');
  if(reasons.length){record(m,'BLOCKED',reasons.join(', '));return done({ok:false,reasons})}
  const bid={id:'BID-'+m.nextId,offerId:offer.id,priceCents,buyer:'buyer',status:'OPEN'};
  m.bids.push(bid);record(m,'BID',`R$ ${(priceCents/100).toFixed(2)}/${m.currency}`);
  return done({ok:true,bid});
}
export function marketPrice(m,priceCents=506,amount=30){
  const gross=amount*priceCents;
  const spread=Math.floor(gross*m.spreadBps/10000);
  const penalty=m.now<m.wallets.seller.penaltyUntil?earlyExitPenalty(gross,m.earlyExitBps):0;
  return{gross,spread,penalty,seller:gross-spread-penalty,quote:amount*m.quoteCents};
}
export function acceptMarketBid(m){
  const done = result => attempt(m, 'settle', 'buyer', m.offer?.amount ?? null, result, 'seller');
  const offer=m.offer,bid=m.bids.find(b=>b.status==='OPEN'&&b.offerId===offer?.id);
  if(!offer||offer.closed||offer.expiresAt<=m.now||!bid)return done({ok:false,reasons:['BID_UNAVAILABLE']});
  const reasons=checkMarketTransfer(m,'seller','buyer',offer.amount,{includeReserved:false});
  const price=marketPrice(m,bid.priceCents,offer.amount);
  if(m.wallets.buyer.brl<price.gross)reasons.push('BRL_BALANCE');
  if(reasons.length){record(m,'BLOCKED',reasons.join(', '));return done({ok:false,reasons})}
  offer.closed=true;offer.acceptedBid=bid.id;bid.status='ACCEPTED';
  m.wallets.seller.eur-=offer.amount;m.wallets.buyer.eur+=offer.amount;
  m.wallets.buyer.brl-=price.gross;m.wallets.seller.brl+=price.seller;
  record(m,'SETTLED',`${offer.amount} ${m.currency} · ${bid.id} · bruto ${price.gross} centavos · líquido ${price.seller} centavos`);
  return done({ok:true,price});
}
export function cancelMarketOffer(m){
  const done = result => attempt(m, 'cancel', 'seller', m.offer?.amount ?? null, result);
  if(!m.offer||m.offer.closed)return done({ok:false,reasons:['OFFER_UNAVAILABLE']});
  m.offer.closed=true;record(m,'CANCELLED',m.offer.id);return done({ok:true});
}

export function expireMarketOffer(m) {
  if (!m.offer || m.offer.closed || m.offer.expiresAt > m.now) return {ok:false,reasons:['OFFER_UNAVAILABLE']};
  m.offer.closed = true;
  record(m, 'EXPIRED', m.offer.id);
  return {ok:true};
}

export function marketOfferBreakdown(m) {
  const baseCents = 100;
  const { spread: spreadCents, penalty: penaltyCents } = marketPrice(m, baseCents, 1);
  return { base: baseCents / 100, spread: spreadCents / 100, penalty: penaltyCents / 100,
    minimum: (baseCents + spreadCents + penaltyCents) / 100 };
}

export function marketBlockReason(result, lang = 'pt') {
  if (result?.ok) return '';
  const en = lang === 'en';
  const days = result?.daysRemaining;
  const max = result?.maxEUR;
  const currency = result?.currency ?? 'EUR';
  const codes = result?.reasons ?? (result?.reason ? [result.reason] : []);
  const reasons = {
    not_approved: ['Esta carteira ainda não foi aprovada. O investidor precisa completar o cadastro.', 'This wallet has not been approved yet. Its owner needs to complete registration.'],
    lockup: [
      'O período de carência ainda não terminou.' + (Number.isFinite(days) ? ' Faltam ' + days + (days === 1 ? ' dia.' : ' dias.') : ''),
      'The lockup period has not ended.' + (Number.isFinite(days) ? ' ' + days + (days === 1 ? ' day remains.' : ' days remain.') : '')
    ],
    jurisdiction: ['A jurisdição desta carteira não permite esta operação no momento.', 'This wallet’s jurisdiction does not currently allow the operation.'],
    concentration: [
      'Esta transferência ultrapassaria o limite máximo' + (Number.isFinite(max) ? ' de ' + max + ' ' + currency : '') + ' por carteira.',
      'This transfer would exceed the wallet limit' + (Number.isFinite(max) ? ' of ' + max + ' ' + currency : '') + '.'
    ],
    offer_exists: ['Já existe uma oferta aberta. Cancele a oferta anterior para abrir uma nova.', 'There is already an open offer. Cancel it before opening a new one.'],
    balance: ['O saldo disponível não cobre a quantidade solicitada.', 'Available shares do not cover the requested quantity.'],
    brl_balance: ['O comprador não tem créditos fictícios suficientes para a proposta.', 'The buyer has insufficient fictional credits for the bid.'],
    offer_unavailable: ['Essa oferta expirou, foi cancelada ou não aceita o preço proposto.', 'The offer expired, was cancelled, or does not accept the bid price.'],
    bid_unavailable: ['A proposta não está disponível para liquidação.', 'The bid is unavailable for settlement.']
  };
  const variants = { SENDER_NOT_APPROVED: 'not_approved', RECIPIENT_NOT_APPROVED: 'not_approved', OFFER_OPEN: 'offer_exists' };
  const keys = [...new Set(codes.map(code => variants[code] ?? String(code).toLowerCase()))];
  return keys.map(key => (reasons[key] ?? ['A operação foi bloqueada pelas regras do cenário.', 'Scenario rules blocked this operation.'])[en ? 1 : 0]).join(' ');
}
