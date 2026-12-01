import solc from 'solc';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const root=resolve(import.meta.dirname,'..');
const names=['DamluShares','DamluMarket','DamluShareOracle'];
const sources=Object.fromEntries(names.map(name=>[name+'.sol',{content:readFileSync(resolve(root,'contracts',name+'.sol'),'utf8')}]));
const input={language:'Solidity',sources,settings:{optimizer:{enabled:true,runs:200},outputSelection:{'*':{'*':['abi','evm.bytecode.object']}}}};
const output=JSON.parse(solc.compile(JSON.stringify(input)));
const errors=output.errors?.filter(item=>item.severity==='error')||[];
if(errors.length)throw new Error(errors.map(item=>item.formattedMessage).join('\n'));
for(const name of names){
  const contract=output.contracts[name+'.sol'][name];
  writeFileSync(resolve(root,'artifacts',name+'.json'),JSON.stringify({compiler:solc.version(),abi:contract.abi,bytecode:'0x'+contract.evm.bytecode.object},null,2)+'\n');
  if(name==='DamluMarket')writeFileSync(resolve(root,'dist/fixtures/DamluMarket.artifact.json'),JSON.stringify({abi:contract.abi,bytecode:'0x'+contract.evm.bytecode.object},null,2)+'\n');
  console.log(name+' compiled.');
}
