import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ganache from 'ganache';
import {BrowserProvider,ContractFactory,id} from 'ethers';
import {publishReserveSnapshot} from '../server/reserve-attestor.mjs';

const artifact=JSON.parse(readFileSync(new URL('../artifacts/DamluMarket.json',import.meta.url),'utf8'));
async function setup(){
  const rpc=ganache.provider({logging:{quiet:true},wallet:{totalAccounts:5}});
  // Ganache mines synchronously. Read fresh state after each simulated transaction.
  const provider=new BrowserProvider(rpc, undefined, {cacheTimeout: -1});
  const [owner,seller,buyer,brother,delegate]=await Promise.all([0,1,2,3,4].map(i=>provider.getSigner(i)));
  const contract=await new ContractFactory(artifact.abi,artifact.bytecode,owner).deploy();
  await contract.waitForDeployment();
  const now=Number((await provider.getBlock('latest')).timestamp);
  for(const signer of [seller,buyer,brother]){
    await (await contract.setWallet(await signer.getAddress(),signer!==brother,1,0,now+86400,100000)).wait();
  }
  await (await contract.attest(1,1000,now+86400,id('synthetic-custody'))).wait();
  await (await contract.attest(0,100000,now+86400,id('synthetic-custody'))).wait();
  await (await contract.mint(1,await seller.getAddress(),60)).wait();
  await (await contract.mint(0,await buyer.getAddress(),20000)).wait();
  return{rpc,provider,contract,owner,seller,buyer,brother,delegate,now};
}
async function rejected(promise){await assert.rejects(promise)}

test('direct and delegated transfers enforce approval, jurisdiction, lockup, concentration, balance',async()=>{
  const s=await setup();
  const sellerAddress=await s.seller.getAddress(),buyerAddress=await s.buyer.getAddress(),brotherAddress=await s.brother.getAddress();
  await rejected(s.contract.connect(s.seller).transfer(1,brotherAddress,1));
  await (await s.contract.setWallet(brotherAddress,true,2,0,0,100)).wait();
  await rejected(s.contract.connect(s.seller).transfer(1,brotherAddress,1));
  await (await s.contract.setJurisdiction(2,true)).wait();
  await (await s.contract.setWallet(sellerAddress,true,1,s.now+1000,0,1000)).wait();
  await rejected(s.contract.connect(s.seller).transfer(1,brotherAddress,1));
  await (await s.contract.setWallet(sellerAddress,true,1,0,0,1000)).wait();
  await (await s.contract.setWallet(brotherAddress,true,2,0,0,4)).wait();
  await rejected(s.contract.connect(s.seller).transfer(1,brotherAddress,5));
  await (await s.contract.setWallet(brotherAddress,true,2,0,0,100)).wait();
  await rejected(s.contract.connect(s.seller).transfer(1,brotherAddress,61));
  await (await s.contract.connect(s.seller).approve(1,await s.delegate.getAddress(),10)).wait();
  await (await s.contract.connect(s.delegate).transferFrom(1,sellerAddress,brotherAddress,5)).wait();
  assert.equal(await s.contract.balanceOf(1,brotherAddress),5n);
  await (await s.contract.setWallet(brotherAddress,false,2,0,0,100)).wait();
  await rejected(s.contract.connect(s.delegate).transferFrom(1,sellerAddress,brotherAddress,1));
  assert.equal(await s.contract.allowance(1,sellerAddress,await s.delegate.getAddress()),5n);
  assert.equal(await s.contract.totalSupply(1),60n);
  assert.equal(await s.contract.balanceOf(1,buyerAddress),0n);
});

test('offer and bid settle once, preserve supply and apply visible price components',async()=>{
  const s=await setup();
  const seller=s.contract.connect(s.seller),buyer=s.contract.connect(s.buyer);
  const openReceipt=await (await seller.openOffer(1,30,510,s.now+3600)).wait();
  await rejected(seller.transfer(1,await s.buyer.getAddress(),31));
  await (await seller.approve(1,await s.delegate.getAddress(),31)).wait();
  await rejected(s.contract.connect(s.delegate).transferFrom(1,await s.seller.getAddress(),await s.buyer.getAddress(),31));
  const bidReceipt=await (await buyer.placeBid(1,506)).wait();
  const tx=await seller.acceptBid(1);
  const receipt=await tx.wait();
  assert.equal(receipt.status,1);
  assert.ok(openReceipt.gasUsed<500000n&&bidReceipt.gasUsed<500000n&&receipt.gasUsed<500000n);
  console.log(`Gas local: offer=${openReceipt.gasUsed}, bid=${bidReceipt.gasUsed}, settle=${receipt.gasUsed}`);
  assert.equal(await s.contract.balanceOf(1,await s.seller.getAddress()),30n);
  assert.equal(await s.contract.balanceOf(1,await s.buyer.getAddress()),30n);
  assert.equal(await s.contract.balanceOf(0,await s.seller.getAddress()),14726n);
  assert.equal(await s.contract.balanceOf(0,await s.owner.getAddress()),454n);
  assert.equal(await s.contract.totalSupply(1),60n);
  assert.equal(await s.contract.totalSupply(0),20000n);
  await rejected(seller.acceptBid(1));
});

test('revocation after bid, cancellation and expiry prevent settlement',async()=>{
  const s=await setup();
  const seller=s.contract.connect(s.seller),buyer=s.contract.connect(s.buyer);
  await (await seller.openOffer(1,30,510,s.now+3600)).wait();
  await (await buyer.placeBid(1,506)).wait();
  await (await s.contract.setWallet(await s.buyer.getAddress(),false,1,0,0,100000)).wait();
  await rejected(seller.acceptBid(1));
  assert.equal(await s.contract.balanceOf(1,await s.seller.getAddress()),60n);
  await (await seller.cancelOffer(1)).wait();
  await rejected(seller.acceptBid(1));
  await (await s.contract.setWallet(await s.buyer.getAddress(),true,1,0,0,100000)).wait();
  await (await seller.openOffer(1,30,510,s.now+10)).wait();
  await (await buyer.placeBid(2,506)).wait();
  await s.rpc.request({method:'evm_increaseTime',params:[11]});
  await s.rpc.request({method:'evm_mine',params:[]});
  await rejected(seller.acceptBid(2));
});

test('fee or seller penalty changes after a bid require a new proposal',async()=>{
  const s=await setup();
  const seller=s.contract.connect(s.seller),buyer=s.contract.connect(s.buyer);
  await (await seller.openOffer(1,30,510,s.now+3600)).wait();
  await (await buyer.placeBid(1,506)).wait();
  await (await s.contract.setFees(150,200)).wait();
  await rejected(seller.acceptBid(1));
  await (await buyer.placeBid(1,506)).wait();
  await (await s.contract.setWallet(await s.seller.getAddress(),true,1,0,s.now+7200,100000)).wait();
  await rejected(seller.acceptBid(2));
  assert.equal(await s.contract.balanceOf(1,await s.seller.getAddress()),60n);
});

test('attestation pauses mint when custody is below supply and cannot be bypassed',async()=>{
  const s=await setup();
  await (await s.contract.attest(1,59,s.now+86400,id('synthetic-custody-undercovered'))).wait();
  assert.equal(await s.contract.mintPaused(1),true);
  await rejected(s.contract.mint(1,await s.seller.getAddress(),1));
  await (await s.contract.setMintPaused(1,false)).wait();
  assert.equal(await s.contract.mintPaused(1),true);
  await rejected(s.contract.mint(1,await s.seller.getAddress(),1));
  await (await s.contract.attest(1,61,s.now+86400,id('synthetic-custody-restored'))).wait();
  await (await s.contract.mint(1,await s.seller.getAddress(),1)).wait();
  assert.equal(await s.contract.totalSupply(1),61n);
});

test('reserve service compares simulated custody with on-chain supply and publishes all attestations',async()=>{
  const s=await setup();
  const chainId=Number((await s.provider.getNetwork()).chainId);
  const contractAddress=await s.contract.getAddress();
  const snapshot={chainId,contractAddress,validUntil:s.now+3600,assets:[{asset:0,custodyUnits:20000},{asset:1,custodyUnits:59},{asset:2,custodyUnits:0},{asset:3,custodyUnits:0}]};
  const results=await publishReserveSnapshot(s.contract,snapshot,{chainId,contractAddress,now:s.now,confirmations:1});
  assert.equal(results.length,4);
  assert.equal(results[1].supply,'60');
  assert.equal(results[1].mintPaused,true);
  await rejected(s.contract.mint(1,await s.seller.getAddress(),1));
});

test('seeded transfer sequence preserves supply and never credits an unapproved wallet',async()=>{
  const s=await setup();
  const participants=[s.seller,s.buyer];
  let seed=73621;
  const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed};
  for(let i=0;i<24;i++){
    const from=participants[random()%2],to=from===s.seller?s.buyer:s.seller,amount=BigInt(random()%21+1);
    const available=await s.contract.balanceOf(1,await from.getAddress());
    if(available>=amount)await (await s.contract.connect(from).transfer(1,await to.getAddress(),amount)).wait();
    else await rejected(s.contract.connect(from).transfer(1,await to.getAddress(),amount));
    const sum=(await s.contract.balanceOf(1,await s.seller.getAddress()))+(await s.contract.balanceOf(1,await s.buyer.getAddress()));
    assert.equal(sum,await s.contract.totalSupply(1));
    assert.equal(await s.contract.balanceOf(1,await s.brother.getAddress()),0n);
  }
});
