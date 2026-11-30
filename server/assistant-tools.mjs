import { readFileSync } from 'node:fs';
import { Interface, MaxUint256 } from 'ethers';
import { makeStatements, answerStatement } from '../dist/domain.js';

const abi = name => JSON.parse(readFileSync(new URL('../artifacts/' + name + '.json', import.meta.url))).abi;
const contracts = new Map([
  ['0x' + '1'.repeat(40), new Interface(['function approve(address spender,uint256 amount)', 'function transfer(address recipient,uint256 amount)'])],
  ['0x' + '2'.repeat(40), new Interface(abi('DamluShares'))],
  ['0x' + '3'.repeat(40), new Interface(abi('DamluMarket'))]
]);
export function decodeFixture({to, data}) {
  const iface = contracts.get(String(to).toLowerCase());
  try {
    if (!/^0x(?:[0-9a-f]{2}){4,4096}$/i.test(data)) throw Error();
    const tx = iface.parseTransaction({data});
    if (iface.encodeFunctionData(tx.fragment, tx.args).toLowerCase() !== data.toLowerCase()) throw Error();
    const unlimited = tx.name === 'approve' && tx.args.amount === MaxUint256;
    const args = tx.fragment.inputs.map((input, index) => ({name:input.name, type:input.type, value:String(tx.args[index])}));
    return {functionName:tx.name, args, risk:unlimited ? 'danger' : tx.fragment.constant ? 'low' : 'attention',
      recipient:tx.args.spender ?? tx.args.recipient ?? tx.args.to ?? null,
      amount:tx.args.amount?.toString() ?? null, sourceId:'abi-demo:' + to};
  } catch {
    return {functionName:'unknown', risk:'danger', args:[], recipient:null, amount:null, sourceId:null};
  }
}

export function statementFixture({profile, period, question, locale}) {
  if (!['ana','bruno','clara'].includes(profile) || !/^20\d\d-(0[1-9]|1[0-2])$/.test(period) ||
      typeof question !== 'string' || question.length > 500) return null;
  const rows = makeStatements()[profile].filter(row => row.period === period);
  if (!rows.length || [...question.matchAll(/20\d\d(?:-\d\d)?/g)].some(([date]) => !period.startsWith(date))) return null;
  if (/previs|futur|forecast|imposto|tribut|\btax\b/i.test(question)) return null;
  if (/d[oó]lar|USD/i.test(question)) {
    if (!/saldo|patrim[oô]nio|balance/i.test(question)) return null;
    const row = rows[0];
    const text = new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'pt-BR', {style:'currency',currency:'USD'}).format(row.closingUSDCents/100);
    return {text:(locale === 'en' ? 'Balance ' : 'Saldo ') + period + ': ' + text, period, currency:'USD',
      valueCents:row.closingUSDCents, sources:row.sources, sourceId:row.id};
  }
  const answer = answerStatement(rows, period.slice(0,4) + ' ' + question, locale);
  if (!answer.sources.length) return null;
  return {...answer, period, currency:'BRL', sourceId:rows[0].id,
    text:answer.text.replace(/em 20\d\d:|in 20\d\d:/, locale === 'en' ? 'in ' + period + ':' : 'em ' + period + ':')};
}
