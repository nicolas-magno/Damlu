import {getAddress,id} from 'ethers';

export function validateReserveSnapshot(input,{chainId,contractAddress,now=Math.floor(Date.now()/1000)}){
  if(!input||input.chainId!==chainId||getAddress(input.contractAddress)!==getAddress(contractAddress))throw new Error('Rede ou contrato da posição de custódia não corresponde ao contrato configurado.');
  if(!Number.isSafeInteger(input.validUntil)||input.validUntil<=now||input.validUntil>now+86400)throw new Error('Validade da posição de custódia deve estar nas próximas 24 horas.');
  if(!Array.isArray(input.assets)||input.assets.length!==4)throw new Error('A posição deve incluir BRL, EUR, GBP e USD.');
  const ids=new Set();
  for(const item of input.assets){
    if(!Number.isInteger(item.asset)||item.asset<0||item.asset>3||ids.has(item.asset)||!Number.isSafeInteger(item.custodyUnits)||item.custodyUnits<0)throw new Error('Ativo ou quantidade de custódia inválida.');
    ids.add(item.asset);
  }
  return [...input.assets].sort((a,b)=>a.asset-b.asset);
}

export async function publishReserveSnapshot(contract,input,{chainId,contractAddress,now=Math.floor(Date.now()/1000),confirmations=2,
  confirm = async (item, validUntil, sourceHash) => {
    const tx = await contract.attest(item.asset, item.custodyUnits, validUntil, sourceHash);
    return tx.wait(confirmations);
  }}){
  const assets=validateReserveSnapshot(input,{chainId,contractAddress,now});
  const sourceHash=id(JSON.stringify({chainId,contractAddress:getAddress(contractAddress),validUntil:input.validUntil,assets}));
  const results=[];
  for(const item of assets){
    const receipt=await confirm(item,input.validUntil,sourceHash);
    if(receipt?.status!==1)throw new Error('Atestação sem confirmação.');
    const blockTag=receipt.blockNumber;
    const [supply,paused]=await Promise.all([contract.totalSupply(item.asset,{blockTag}),contract.mintPaused(item.asset,{blockTag})]);
    const expectedPaused=BigInt(item.custodyUnits)<supply;
    if(paused!==expectedPaused)throw new Error('Divergência entre posição, emissão e estado de pausa.');
    results.push({asset:item.asset,custodyUnits:item.custodyUnits,supply:supply.toString(),mintPaused:paused,sourceHash,txHash:receipt.hash});
  }
  return results;
}
