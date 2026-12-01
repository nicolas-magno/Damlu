import {BrowserProvider,Contract,getAddress,id} from 'ethers';
import {publicDeployment} from '../dist/sepolia-client.js';

const $=id=>document.getElementById(id);
const config=window.DAMLU_TESTNET||{};
let provider,contract,account;
const labels=['BRL (centavos)','EUR','GBP','USD'];
const errors={
  NotApproved:'A carteira precisa de aprovação do gestor. Peça revisão do cadastro.',
  JurisdictionBlocked:'A jurisdição da carteira não está habilitada. Peça revisão ao gestor.',
  LockupActive:'A carência ainda não terminou. Aguarde a data de liberação.',
  ConcentrationExceeded:'A quantidade excede o limite da carteira. Reduza a operação.',
  InsufficientBalance:'O saldo disponível é insuficiente, inclusive por ofertas abertas.',
  InsufficientAllowance:'A autorização delegada é insuficiente.',
  ReserveUnavailable:'A custódia atestada não cobre a emissão ou a atestação expirou.',
  OfferUnavailable:'A oferta está encerrada, expirada ou não aceita esta proposta.',
  BidUnavailable:'A proposta foi retirada, expirou ou já foi liquidada.',
  FeeScheduleChanged:'As taxas ou a penalidade mudaram. Faça uma nova proposta.',
  Unauthorized:'A conta conectada não tem permissão para esta operação.',
  InvalidInput:'Confira endereço, quantidade, preço e prazo.'
};
function status(message){$('status').textContent=message}
function number(id,{zero=false}={}){
  const n=Number($(id).value);
  if(!Number.isSafeInteger(n)||n<(zero?0:1))throw new Error('Informe um número inteiro válido.');
  return n;
}
function addr(id){return getAddress($(id).value.trim())}
function errorMessage(error){
  const raw=error?.data||error?.info?.error?.data||error?.revert?.data;
  try{
    const parsed=contract?.interface.parseError(raw);
    if(parsed?.name==='LockupActive'){
      const days=Math.max(0,Math.ceil((Number(parsed.args[1])-Date.now()/1000)/86400));
      return `Faltam ${days} dia${days===1?'':'s'} de carência. Aguarde a liberação para transferir.`;
    }
    if(parsed?.name==='ConcentrationExceeded')return `A carteira de destino ultrapassaria o limite de ${parsed.args[1]} unidades. Reduza a quantidade.`;
    if(parsed?.name)return errors[parsed.name]||parsed.name;
  }catch{}
  return error?.shortMessage||error?.message||String(error);
}
function explorer(path){return String(config.explorerBase||'https://sepolia.etherscan.io').replace(/\/$/,'')+'/'+path}
function displayTx(hash){
  const a=document.createElement('a');a.href=explorer('tx/'+hash);a.target='_blank';a.rel='noopener noreferrer';a.textContent='Ver transação no explorador';
  $('tx-link').replaceChildren(a);
}
async function send(label,makeTx){
  if(!contract)throw new Error('Conecte a MetaMask e informe o contrato.');
  status('Confira '+label+' e o custo de gás na MetaMask.');
  const tx=await makeTx();
  displayTx(tx.hash);
  status('Transação enviada. Aguardando duas confirmações…');
  const receipt=await tx.wait(2);
  if(receipt?.status!==1)throw new Error('A transação não foi confirmada.');
  displayTx(tx.hash);
  status(label+' confirmada em Sepolia.');
  await refresh();
}
function bindForm(id,label,makeTx){
  $(id).addEventListener('submit',async event=>{
    event.preventDefault();
    try{await send(label,makeTx)}catch(error){status('Operação não concluída: '+errorMessage(error))}
  });
}
async function refresh(){
  const [rules,brl,eur,gbp,usd,nextOffer,nextBid,owner,manager,attestor]=await Promise.all([
    contract.walletRules(account),...labels.map((_,asset)=>contract.balanceOf(asset,account)),
    contract.nextOfferId(),contract.nextBidId(),contract.owner(),contract.manager(),contract.attestor()
  ]);
  const summary=$('account-summary');
  summary.replaceChildren();
  const p=document.createElement('p');
  p.textContent='Conta: '+account+' · '+(rules.approved?'aprovada':'não aprovada')+' · jurisdição '+rules.jurisdiction+' · saldos: '+[brl,eur,gbp,usd].map((value,i)=>labels[i]+' '+value).join(' · ');
  summary.append(p);
  const roles=document.createElement('p');
  const ownRoles=[owner===account?'proprietário':null,manager===account?'gestor':null,attestor===account?'atestador':null].filter(Boolean);
  roles.textContent='Papéis: '+(ownRoles.join(', ')||'cliente');
  summary.append(roles);
  const history=$('market-history');history.replaceChildren();
  const maxOffers=Math.min(Number(nextOffer)-1,8);
  for(let id=Math.max(1,Number(nextOffer)-maxOffers);id<Number(nextOffer);id++){
    const offer=await contract.offers(id);
    const p=document.createElement('p');
    p.textContent='Oferta '+id+' · '+offer.amount+' '+labels[Number(offer.asset)]+' · R$ '+(Number(offer.askCents)/100).toFixed(2)+'/unidade · '+(offer.closed?'encerrada':'aberta')+' · vendedor '+offer.seller;
    history.append(p);
  }
  const maxBids=Math.min(Number(nextBid)-1,8);
  for(let id=Math.max(1,Number(nextBid)-maxBids);id<Number(nextBid);id++){
    const bid=await contract.bids(id);
    const p=document.createElement('p');
    p.textContent='Proposta '+id+' para oferta '+bid.offerId+' · R$ '+(Number(bid.priceCents)/100).toFixed(2)+'/unidade · comprador '+bid.buyer+(bid.withdrawn?' · retirada':'');
    history.append(p);
  }
  try{
    const saved=JSON.parse(localStorage.getItem('damlu-market-testnet')||'null');
    const latest=await provider.getBlockNumber();
    const start=saved?.address?.toLowerCase()===await contract.getAddress().then(a=>a.toLowerCase())&&Number.isSafeInteger(saved.deploymentBlock)?saved.deploymentBlock:Math.max(0,latest-1000);
    const trades=await contract.queryFilter(contract.filters.TradeSettled(),start,latest);
    for(const event of trades.slice(-8).reverse()){
      const p=document.createElement('p');
      p.textContent='Liquidação · oferta '+event.args.offerId+' · proposta '+event.args.bidId+' · '+event.args.amount+' '+labels[Number(event.args.asset)]+' · ';
      const a=document.createElement('a');a.href=explorer('tx/'+event.transactionHash);a.target='_blank';a.rel='noopener noreferrer';a.textContent='ver transação';
      p.append(a);history.append(p);
    }
  }catch{
    const p=document.createElement('p');p.textContent='Eventos não puderam ser consultados neste RPC agora. Confira o explorador.';history.append(p);
  }
  if(!history.childNodes.length)history.textContent='Nenhuma oferta ou proposta registrada.';
}
$('contract-address').value=JSON.parse(localStorage.getItem('damlu-market-testnet')||'null')?.address||'';
if (!$('contract-address').value) publicDeployment('DamluMarket').then(deployment => {
  if (deployment && !$('contract-address').value) $('contract-address').value = deployment.address;
});
$('connect').addEventListener('click',async()=>{
  try{
    if(!window.ethereum)throw new Error('MetaMask não encontrada. Abra em um navegador com a extensão instalada.');
    const address=addr('contract-address');
    const accounts=await window.ethereum.request({method:'eth_requestAccounts'});
    account=getAddress(accounts[0]);
    let chain=await window.ethereum.request({method:'eth_chainId'});
    if(BigInt(chain)!==11155111n){
      await window.ethereum.request({method:'wallet_switchEthereumChain',params:[{chainId:'0xaa36a7'}]});
      chain=await window.ethereum.request({method:'eth_chainId'});
    }
    if(BigInt(chain)!==11155111n)throw new Error('Selecione Ethereum Sepolia.');
    provider=new BrowserProvider(window.ethereum);
    if((await provider.getCode(address))==='0x')throw new Error('Nenhum contrato encontrado nesse endereço em Sepolia.');
    const response=await fetch('./fixtures/DamluMarket.artifact.json');
    if(!response.ok)throw new Error('Artefato do contrato indisponível.');
    const artifact=await response.json();
    contract=new Contract(address,artifact.abi,await provider.getSigner());
    if((await contract.DAMLU_MARKET_ID())!==id('DAMLU_MARKET_V1'))throw new Error('O endereço não corresponde a um contrato DamluMarket.');
    localStorage.setItem('damlu-market-testnet',JSON.stringify({chainId:11155111,address}));
    status('Conectado à Sepolia. Revise cada transação na MetaMask.');
    await refresh();
  }catch(error){contract=null;status(errorMessage(error))}
});
bindForm('transfer-form','Transferência',()=>contract.transfer(number('transfer-asset',{zero:true}),addr('transfer-to'),number('transfer-amount'),$('record-blocked').checked?{gasLimit:200000}:{}));
bindForm('offer-form','Oferta',()=>contract.openOffer(number('offer-asset'),number('offer-amount'),number('offer-ask'),Math.floor(Date.now()/1000)+3600));
bindForm('bid-form','Proposta',()=>contract.placeBid(number('bid-offer'),number('bid-price')));
bindForm('accept-form','Liquidação',()=>contract.acceptBid(number('accept-bid')));
bindForm('cancel-form','Cancelamento',()=>contract.cancelOffer(number('cancel-offer')));
bindForm('wallet-form','Regra da carteira',()=>contract.setWallet(addr('wallet-target'),$('wallet-approved').value==='true',number('wallet-jurisdiction'),Math.floor(Date.now()/1000)+number('wallet-lockup',{zero:true})*86400,Math.floor(Date.now()/1000)+number('wallet-penalty',{zero:true})*86400,number('wallet-limit')));
bindForm('attest-form','Atestação',()=>{
  const asset=number('attest-asset',{zero:true}),custody=number('attest-units',{zero:true}),validUntil=Math.floor(Date.now()/1000)+86400;
  const sourceHash=id(JSON.stringify({kind:'manual-synthetic-custody',asset,custody,validUntil}));
  return contract.attest(asset,custody,validUntil,sourceHash);
});
bindForm('mint-form','Emissão',()=>contract.mint(number('mint-asset',{zero:true}),addr('mint-to'),number('mint-amount')));
window.ethereum?.on('accountsChanged',()=>{contract=null;status('A conta mudou. Conecte novamente para conferir as permissões.')});
window.ethereum?.on('chainChanged',()=>{contract=null;status('A rede mudou. Conecte novamente em Sepolia.')});
