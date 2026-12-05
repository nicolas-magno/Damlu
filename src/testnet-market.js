import { BrowserProvider, Contract, getAddress, id, formatEther } from 'ethers';
import { publicDeployment } from '../dist/sepolia-client.js';
import { currencies, money, priceCents, tradeQuote, sameAddress } from './testnet-market-model.js';
import { renderAccount, renderBook, reviewLines, showPanel } from './testnet-market-view.js';

const $ = name => document.getElementById(name);
let provider, contract, account, snapshot, pending;
let busy = false, session = 0;
const dialog = $('trade-review');
const failures = {
  NotApproved: 'Uma das carteiras não está aprovada. Peça ao gestor a revisão do cadastro.',
  JurisdictionBlocked: 'A jurisdição de uma das carteiras não está habilitada. Peça revisão ao gestor.',
  LockupActive: 'A carência ainda não terminou. Aguarde a liberação.',
  ConcentrationExceeded: 'O saldo de destino excederia o limite permitido. Reduza a quantidade.',
  InsufficientBalance: 'Saldo disponível insuficiente. Confira também os valores reservados em ofertas.',
  InsufficientAllowance: 'A autorização delegada é insuficiente.',
  ReserveUnavailable: 'O lastro não cobre a emissão ou a atestação expirou. Consulte o atestador.',
  OfferUnavailable: 'A oferta está encerrada, expirada ou o preço excede o pedido. Atualize as ofertas.',
  BidUnavailable: 'A proposta foi retirada ou a oferta já foi encerrada. Atualize os dados.',
  FeeScheduleChanged: 'Os custos ou o prazo de penalidade mudaram. Retire a proposta e faça outra.',
  Unauthorized: 'A carteira conectada não tem permissão para esta ação.',
  InvalidInput: 'Confira o endereço, a quantidade, o preço e o prazo.'
};
function explain(error) {
  if (error?.code === 4001 || error?.code === 'ACTION_REJECTED') return 'Você cancelou a solicitação na MetaMask. Nenhuma operação foi enviada.';
  const raw = error?.data || error?.info?.error?.data || error?.revert?.data;
  try {
    const parsed = contract?.interface.parseError(typeof raw === 'object' ? raw.data || raw.result : raw);
    if (parsed?.name === 'LockupActive') return `Faltam ${Math.max(0,Math.ceil((Number(parsed.args[1])-Date.now()/1000)/86400))} dias de carência. Aguarde a liberação.`;
    if (parsed?.name) return failures[parsed.name] || 'A regra do contrato bloqueou esta operação.';
  } catch {}
  return error?.shortMessage || error?.message || 'Não foi possível concluir. Atualize os dados e tente novamente.';
}
function status(text, error = false) {
  $('status').textContent = text;
  $('status').parentElement.dataset.error = String(error);
}
function controls() {
  document.querySelectorAll('[data-requires-connection], [data-market-op], [data-select-offer]').forEach(el => { el.disabled = busy || !contract; });
  $('refresh').disabled = busy || !contract;
  $('connect').disabled = busy;
  $('connect').textContent = contract ? 'Reconectar carteira' : 'Conectar MetaMask';
  $('contract-address').disabled = busy || Boolean(contract);
  $('review-confirm').disabled = busy || !pending;
}
function integer(name, zero = false) {
  const text = $(name).value;
  if (!/^\d+$/.test(text) || BigInt(text) < (zero ? 0n : 1n)) throw Error('Informe uma quantidade inteira válida.');
  return BigInt(text);
}
const address = name => {
  try { return getAddress($(name).value.trim()); } catch { throw Error('Informe um endereço de carteira válido (0x e 40 caracteres).'); }
};
const now = () => BigInt(Math.floor(Date.now()/1000));
const operation = (method, args, title, diagnostic = false) => ({ method, args, title, diagnostic });
function txLink(hash) {
  const link = document.createElement('a');
  link.href = 'https://sepolia.etherscan.io/tx/' + hash;
  link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = 'Ver transação no explorador';
  $('tx-link').replaceChildren(link);
}
function savedDeployment() {
  try { const saved = JSON.parse(localStorage.getItem('damlu-market-testnet') || 'null'); return saved?.chainId === 11155111 ? saved : null; }
  catch { return null; }
}
function reset(message) {
  session++; contract = provider = account = snapshot = pending = null;
  dialog.close(); $('account-summary').replaceChildren(); $('admin-panel').hidden = true;
  $('offer-book').textContent = 'Conecte novamente para carregar ofertas da conta atual.';
  $('market-history').textContent = 'Aguardando conexão.'; $('reserve-summary').textContent = 'Aguardando conexão.';
  $('bid-offer').replaceChildren(new Option('Selecione uma oferta', ''));
  $('tx-link').replaceChildren();
  $('connection-label').textContent = message; status(message); controls();
}
async function checkSession() {
  if (!contract) throw Error('Conecte sua carteira antes de operar.');
  const [chain, accounts] = await Promise.all(['eth_chainId','eth_accounts'].map(method => window.ethereum.request({ method })));
  if (BigInt(chain) !== 11155111n || !accounts[0] || !sameAddress(accounts[0],account)) {
    reset('A rede ou a conta mudou. Conecte novamente.'); throw Error('Reconecte a conta em Sepolia.');
  }
}
async function refresh() {
  const active = contract, own = account, version = session;
  const block = await provider.getBlock('latest');
  const [rules, balances, reserved, nextOffer, nextBid, owner, manager, attestor, spread, penalty] = await Promise.all([
    active.walletRules(own), Promise.all(currencies.map((_,a) => active.balanceOf(a,own))),
    Promise.all(currencies.map((_,a) => active.reserved(a,own))), active.nextOfferId(), active.nextBidId(),
    active.owner(), active.manager(), active.attestor(), active.spreadBps(), active.earlyExitBps()
  ]);
  const load = async (next, method) => Promise.all(Array.from({ length: Number(next > 60n ? 60n : next-1n) }, async (_,i) => {
    const key = Number(next)-1-i;
    return { ...await active[method](key).then(row => row.toObject()), id:key };
  }));
  const [offers,bids,jurisdiction,reserves] = await Promise.all([
    load(nextOffer,'offers'),load(nextBid,'bids'),active.jurisdictionAllowed(rules.jurisdiction),
    Promise.all(currencies.map(async (label,a) => {
      const [supply,custody,until,paused] = await Promise.all([active.totalSupply(a),active.custodyUnits(a),active.attestationUntil(a),active.mintPaused(a)]);
      return [label, `${a===0 ? money(custody) : custody+' unidades'} em custódia / ${a===0 ? money(supply) : supply+' unidades'} emitidos · ${paused || custody < supply ? 'Emissão pausada' : BigInt(block.timestamp) >= until ? 'Atestação vencida — emissão bloqueada' : 'Cobertura declarada válida'}`];
    }))
  ]);
  if (session !== version) return;
  snapshot = { rules,balances,reserved,offers,bids,spread,penalty,now:block.timestamp,
    roles: { owner:sameAddress(owner,own),manager:sameAddress(manager,own),attestor:sameAddress(attestor,own) },jurisdiction };
  renderAccount(snapshot,own); renderBook(offers,bids,own,block.timestamp);
  $('reserve-summary').innerHTML = reviewLines(reserves) + '<p class="muted">Última consulta no bloco ' + block.number + '. Custódia declarada pelo atestador; não é comprovação independente.</p>';
  const saved = savedDeployment();
  const start = sameAddress(saved?.address,await active.getAddress()) && Number.isSafeInteger(saved?.deploymentBlock)
    ? saved.deploymentBlock : Math.max(0,block.number-1000);
  try {
    const trades = await active.queryFilter(active.filters.TradeSettled(),start,block.number);
    if (session === version) {
      const history = document.createElement('div');
      const title = document.createElement('h3'); title.textContent = 'Liquidações confirmadas'; history.append(title);
      for (const event of trades.slice(-8).reverse()) {
        const row = document.createElement('p');
        row.textContent = `Oferta #${event.args.offerId} · ${event.args.amount} ${currencies[Number(event.args.asset)]} · vendedor recebeu ${money(event.args.sellerCents)} · `;
        const link = document.createElement('a'); link.href='https://sepolia.etherscan.io/tx/'+event.transactionHash;
        link.target='_blank'; link.rel='noopener noreferrer'; link.textContent='Ver comprovante'; row.append(link); history.append(row);
      }
      if (!trades.length) history.append('Nenhuma liquidação nos blocos consultados.');
      $('market-history').append(history);
    }
  } catch { if (session === version) $('market-history').append('Não foi possível carregar eventos de liquidação neste RPC. Consulte o explorador.'); }
  controls();
}
function operationRows(op) {
  const a = op.args;
  const labels = {
    openOffer:['Moeda','Quantidade','Preço pedido','Expira em'],
    placeBid:['Oferta','Preço proposto'], acceptBid:['Proposta'], cancelOffer:['Oferta'], withdrawBid:['Proposta'],
    setWallet:['Carteira','Aprovada','Jurisdição','Fim da carência','Fim da penalidade','Limite por moeda'],
    attest:['Moeda','Custódia declarada','Válida até','Hash da declaração'],
    mint:['Moeda','Destino','Quantidade'], setFees:['Spread (pontos-base)','Penalidade (pontos-base)'],
    setJurisdiction:['Jurisdição','Permitida']
  };
  return op.rows || (labels[op.method] || []).map((label,i) => [label,
    /Expira|Fim da|Válida até/.test(label) ? new Date(Number(a[i])*1000).toLocaleString('pt-BR') :
    label.startsWith('Preço') ? money(a[i]) :
    label==='Moeda' ? currencies[Number(a[i])] : typeof a[i]==='boolean' ? a[i]?'Sim':'Não' : String(a[i])]);
}
async function pricing(op) {
  if (!['placeBid','acceptBid','openOffer'].includes(op.method)) return [];
  let amount,price,seller,asked;
  if (op.method === 'openOffer') { [ ,amount,price ] = op.args; seller = account; }
  else {
    const bid = op.method === 'acceptBid' ? await contract.bids(op.args[0]) : null;
    const offer = await contract.offers(bid ? bid.offerId : op.args[0]);
    amount = offer.amount; price = bid ? bid.priceCents : op.args[1]; seller = offer.seller;
    asked = offer.askCents;
  }
  const [rule,spread,penalty,block] = await Promise.all([contract.walletRules(seller),contract.spreadBps(),contract.earlyExitBps(),provider.getBlock('latest')]);
  const q = tradeQuote(amount,price,spread,penalty,rule.penaltyUntil,block.timestamp);
  return [...(asked ? [['Preço pedido na oferta',money(asked)],['Desconto sobre o pedido',money((asked-price)*amount)]] : []),
    ['Quantidade',String(amount)+' unidades'],['Preço por unidade',money(price)],['Comprador paga',money(q.gross)],
    ['Spread da estrutura',money(q.spread)],['Penalidade de saída',money(q.penalty)],['Vendedor recebe',money(q.net)]];
}
async function review(op) {
  if (busy) return;
  busy = true; pending = null; controls();
  try {
    status('Verificando permissões e calculando os custos. Nenhuma transação foi enviada.');
    await checkSession(); const version = session;
    const method = contract.getFunction(op.method);
    let blocked = '';
    try { await method.staticCall(...op.args); } catch(error) { if (!op.diagnostic) throw error; blocked = explain(error); }
    const gas = blocked ? 200000n : await method.estimateGas(...op.args);
    const fees = await provider.getFeeData();
    const rows = [...operationRows(op),...await pricing(op),['Limite estimado de gás',String(gas)],
      ['Custo de rede estimado',fees.maxFeePerGas ? formatEther(gas*fees.maxFeePerGas)+' ETH de teste' : 'Confira na MetaMask']];
    if (version !== session) return;
    pending = { ...op, account, contractAddress:await contract.getAddress(), version, gas, blocked };
    $('review-title').textContent = op.title;
    $('review-content').innerHTML = reviewLines(rows);
    $('review-status').textContent = blocked ? 'Teste bloqueado: '+blocked+' Ao confirmar, você pode gastar gás de teste em uma transação que falhará.'
      : op.method === 'placeBid' ? 'Esta proposta não reserva créditos BRL. O vendedor pode aceitar; saldo e regras serão conferidos novamente na liquidação.'
      : op.method === 'openOffer' ? 'A oferta reserva unidades. O valor líquido mostrado é uma estimativa ao preço pedido; o preço aceito e a penalidade podem mudar.'
      : 'As regras serão conferidas novamente antes da assinatura e pelo contrato na execução. O gás pode variar.';
    dialog.showModal();
  } catch(error) { status('Operação bloqueada: '+explain(error),true); $('status').parentElement.focus(); }
  finally { busy = false; controls(); }
}
$('review-confirm').addEventListener('click',async () => {
  if (!pending || busy) return;
  const op = pending; busy = true; controls();
  try {
    await checkSession();
    if (op.version !== session || !sameAddress(op.account,account) || !sameAddress(op.contractAddress,await contract.getAddress())) throw Error('A conexão mudou. Revise novamente.');
    const method = contract.getFunction(op.method);
    if (!op.diagnostic) await method.staticCall(...op.args);
    $('review-status').textContent = 'Confirme esta operação na MetaMask. Não feche a janela enquanto a carteira responde.';
    const tx = await method(...op.args,...(op.diagnostic ? [{gasLimit:op.gas}] : []));
    txLink(tx.hash); dialog.close(); pending = null;
    status('Transação enviada. Aguardando duas confirmações em Sepolia…');
    const receipt = await tx.wait(2);
    if (op.version !== session) return;
    if (receipt?.status !== 1) throw Error('Transação revertida. Consulte o motivo e o status no explorador.');
    status('Operação confirmada.');
    try { await refresh(); } catch { status('Operação confirmada. A consulta do saldo falhou; use Atualizar dados.'); }
  } catch(error) {
    const message = op.blocked || explain(error); $('review-status').textContent = message; status('Operação não concluída: '+message,true);
  } finally { busy = false; controls(); }
});
for (const name of ['review-close','review-back']) $(name).onclick = () => { if (!busy) { pending = null; dialog.close(); controls(); } };
dialog.addEventListener('cancel',event => { if (busy) event.preventDefault(); else pending = null; });
function bindForm(name, makeOperation) {
  $(name).addEventListener('submit',event => {
    event.preventDefault();
    try { void review(makeOperation()); } catch(error) { status(explain(error),true); }
  });
}
$('connect').onclick = async () => {
  if (busy) return;
  reset('Consultando carteira…'); busy = true; controls();
  try {
    if (!window.ethereum) throw Error('MetaMask não encontrada. Use um navegador com a extensão instalada. Você pode continuar explorando o mercado na Carteira.');
    const target = address('contract-address');
    const accounts = await window.ethereum.request({ method:'eth_requestAccounts' });
    if (!accounts[0]) throw Error('Selecione uma conta na MetaMask.');
    if (BigInt(await window.ethereum.request({ method:'eth_chainId' })) !== 11155111n)
      await window.ethereum.request({ method:'wallet_switchEthereumChain',params:[{chainId:'0xaa36a7'}] });
    const version = ++session;
    provider = new BrowserProvider(window.ethereum);
    account = getAddress(accounts[0]);
    if (await provider.getCode(target) === '0x') throw Error('Nenhum contrato encontrado nesse endereço em Sepolia.');
    const response = await fetch('./fixtures/DamluMarket.artifact.json');
    if (!response.ok) throw Error('Contrato indisponível para consulta. Tente novamente.');
    const artifact = await response.json();
    const candidate = new Contract(target,artifact.abi,await provider.getSigner(account));
    if (await candidate.DAMLU_MARKET_ID() !== id('DAMLU_MARKET_V1')) throw Error('Este endereço não corresponde ao mercado Damlu.');
    if (session !== version) return;
    contract = candidate;
    const saved = savedDeployment();
    try { localStorage.setItem('damlu-market-testnet',JSON.stringify({ ...(sameAddress(saved?.address,target) ? saved : {}),chainId:11155111,address:target })); } catch {}
    status('Carregando saldos, ofertas e regras do contrato…');
    await refresh(); status('Carteira conectada. Escolha uma oferta ou publique a sua.');
  } catch(error) { reset(explain(error)); }
  finally { busy = false; controls(); }
};
$('refresh').onclick = async () => {
  if (busy) return; busy = true; controls();
  try { status('Atualizando saldos e negociações…'); await checkSession(); await refresh(); status('Dados atualizados.'); }
  catch(error) { status(explain(error),true); }
  finally { busy = false; controls(); }
};
document.querySelectorAll('[data-panel]').forEach(el => { el.onclick = () => showPanel(el.dataset.panel); });
$('offer-book').onclick = event => {
  const target = event.target.closest('[data-select-offer]');
  if (!target || busy) return;
  $('bid-offer').value = target.dataset.selectOffer;
  const offer = snapshot.offers.find(o => o.id === Number(target.dataset.selectOffer));
  $('bid-price').value = String(offer.askCents/100n)+','+String(offer.askCents%100n).padStart(2,'0');
  $('bid-price').focus();
};
$('market-history').onclick = event => {
  const target = event.target.closest('[data-market-op]');
  if (target) void review(operation(target.dataset.marketOp,[BigInt(target.dataset.id)],target.dataset.marketOp === 'acceptBid' ? 'Aceitar e liquidar proposta' : 'Encerrar negociação'));
};
bindForm('transfer-form',() => ({ ...operation('transfer',[integer('transfer-asset',true),address('transfer-to'),integer('transfer-amount')],'Transferir moedas',$('record-blocked').checked),
  rows:[['Moeda',currencies[Number(integer('transfer-asset',true))]],['Destino',address('transfer-to')],['Quantidade',String(integer('transfer-amount'))]] }));
bindForm('offer-form',() => operation('openOffer',[integer('offer-asset'),integer('offer-amount'),priceCents($('offer-ask').value),now()+integer('offer-hours')*3600n],'Publicar oferta'));
bindForm('bid-form',() => operation('placeBid',[integer('bid-offer'),priceCents($('bid-price').value)],'Propor compra'));
bindForm('wallet-form',() => operation('setWallet',[address('wallet-target'),$('wallet-approved').value==='true',integer('wallet-jurisdiction'),now()+integer('wallet-lockup',true)*86400n,now()+integer('wallet-penalty',true)*86400n,integer('wallet-limit')],'Atualizar permissões'));
bindForm('attest-form',() => {
  const asset=integer('attest-asset',true),custody=integer('attest-units',true),until=now()+86400n;
  return operation('attest',[asset,custody,until,id(JSON.stringify({kind:'manual-synthetic-custody',asset:String(asset),custody:String(custody),until:String(until)}))],'Atestar custódia');
});
bindForm('mint-form',() => operation('mint',[integer('mint-asset',true),address('mint-to'),integer('mint-amount')],'Emitir unidades'));
const bps = name => /^0(?:[.,]0{1,2})?$/.test($(name).value.trim()) ? 0n : priceCents($(name).value);
bindForm('fees-form',() => operation('setFees',[bps('fee-spread'),bps('fee-penalty')],'Alterar custos'));
bindForm('jurisdiction-form',() => operation('setJurisdiction',[integer('jurisdiction-code'),$('jurisdiction-allowed').value==='true'],'Atualizar jurisdição'));
window.ethereum?.on('accountsChanged',() => reset('A conta mudou. Reconecte para conferir saldos e permissões.'));
window.ethereum?.on('chainChanged',() => reset('A rede mudou. Reconecte em Sepolia.'));
$('contract-address').value = savedDeployment()?.address || '';
if (!$('contract-address').value) publicDeployment('DamluMarket').then(deployment => {
  if (deployment && !$('contract-address').value && !contract) $('contract-address').value = deployment.address;
  else if (!deployment && !$('contract-address').value && !contract && !busy) {
    document.querySelector('.contract-settings').open = true;
    status('Nenhum contrato está configurado neste navegador. Informe o endereço do mercado fornecido pelo gestor ou volte à Carteira para explorar o cenário.');
  }
});
