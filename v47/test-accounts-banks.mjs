// Several bank accounts: every account must agree with its own entries and all together with the books.
import assert from 'node:assert/strict';
import {normaliseVoucher,journalLines,balances,bankSummary,bankReconciliation,balanceSheet,cashBook,trialBalance,VOUCHER_TYPES,FISCAL_MONTHS} from './accounts-core.mjs';
import {emptyAccountBook,cleanAccountBook} from './accounts-store.mjs';
import {buildReport,AUDIT_PACKET} from './accounts-reports.mjs';
import {voucherForm} from './accounts-voucher.mjs';
const raw=emptyAccountBook();raw.banks=['main','b2','b3','b4'].map((id,i)=>({id,name:'बैंक '+(i+1),branch:'',accountNo:String(100+i)}));
raw.opening.banks={main:500000,b2:200000,b3:0,b4:-0};raw.opening.cash=100000;
const book=cleanAccountBook(raw),opt={fyKey:'2083-84',heads:book.heads,banks:book.banks};
let no=0;const add=x=>{const v=normaliseVoucher({date:'2083-05-10',party:'राम',source:'local',...x},opt);return {...v,id:'v'+(++no),no,status:'active',cleared:false}};
assert.throws(()=>add({type:'income',headId:'i_other',amount:'10',mode:'bank'}),/कुन बैंक खाता/);
assert.throws(()=>add({type:'income',headId:'i_other',amount:'10',mode:'bank',bankId:'gone'}),/कुन बैंक खाता/);
assert.throws(()=>add({type:'bank_transfer',amount:'10',bankId:'main',toBankId:'main'}),/अर्को/);
assert.throws(()=>add({type:'bank_transfer',amount:'10',bankId:'main'}),/छान्नुहोस्/);
assert.equal(add({type:'income',headId:'i_other',amount:'10',mode:'cash'}).mode,'cash');no=0;
// A year of invented entries on four accounts, checked against a separate plain sum.
let seed=7;const rnd=n=>(seed=(seed*48271)%2147483647)%n,plain={cash:100000,main:500000,b2:200000,b3:0,b4:0},ids=['main','b2','b3','b4'],vs=[];
for(let i=0;i<400;i++){
 const m=FISCAL_MONTHS[rnd(12)],date=(m>=4?'2083':'2084')+'-'+String(m).padStart(2,'0')+'-'+String(1+rnd(28)).padStart(2,'0'),b=ids[rnd(4)],amount=(1+rnd(900000)),mode=rnd(3)?'bank':'cash',at=mode==='cash'?'cash':b,k=rnd(6);
 if(k===0){vs.push(add({type:'income',headId:'i_other',amount,mode,bankId:b,date}));plain[at]+=amount}
 else if(k===1){const tds=Math.trunc(amount/100);vs.push(add({type:'expense',headId:'e_misc',amount,tds,mode,bankId:b,date}));plain[at]-=amount-tds}
 else if(k===2){const to=ids[(ids.indexOf(b)+1+rnd(3))%4];vs.push(add({type:'bank_transfer',amount,bankId:b,toBankId:to,date}));plain[b]-=amount;plain[to]+=amount}
 else if(k===3){vs.push(add({type:'cash_withdraw',amount,bankId:b,date}));plain[b]-=amount;plain.cash+=amount}
 else if(k===4){vs.push(add({type:'cash_deposit',amount,bankId:b,date}));plain[b]+=amount;plain.cash-=amount}
 else{vs.push(add({type:'deposit_in',amount,mode,bankId:b,date}));plain[at]+=amount}
}
const bal=balances(book,vs);for(const id of ids)assert.equal(bal.get('bank:'+id)||0,plain[id],id);assert.equal(bal.get('cash'),plain.cash);
const sum=bankSummary(book,vs);for(const r of sum)assert.equal(r.closing,plain[r.bank.id]);
assert.equal(sum.reduce((a,r)=>a+r.closing,0),balanceSheet(book,vs).assets.bank);
assert.equal(sum.reduce((a,r)=>a+r.movedIn-r.movedOut,0),0);
for(const id of ids)assert.equal(cashBook(book,vs,{bankId:id}).bank,plain[id]);assert.equal(cashBook(book,vs).bank,sum.reduce((a,r)=>a+r.closing,0));
const tb=trialBalance(book,vs);assert.equal(tb.dr,tb.cr);
// Month by month the closing of one is the opening of the next, for every account.
let prev=null;for(const m of FISCAL_MONTHS){const now=bankSummary(book,vs,[m]);if(prev)now.forEach((r,i)=>assert.equal(r.opening,prev[i].closing));prev=now}
prev.forEach(r=>assert.equal(r.closing,plain[r.bank.id]));
// Reconciliation: a transfer is ticked separately in each statement.
const t={...add({type:'bank_transfer',amount:5000,bankId:'main',toBankId:'b2'}),cleared:true},only=[t];
assert.equal(bankReconciliation(book,only,{bankId:'main',statementBalance:495000,uptoMonth:3}).difference,0);
assert.deepEqual([bankReconciliation(book,only,{bankId:'b2',statementBalance:200000,uptoMonth:3}).difference,bankReconciliation(book,[{...t,clearedTo:true}],{bankId:'b2',statementBalance:205000,uptoMonth:3}).difference],[0,0]);
// The audit print: each account compared with its own statement.
const rec=buildReport('bankrec',{book,vouchers:only,statements:{main:495000,b2:200000,b3:0,b4:0}});assert.equal(rec.rows.filter(r=>r[0]==='च').map(r=>r[4].money).join(),'0,0,0,0');assert.equal(rec.note,'');
const s=buildReport('bank_summary',{book,vouchers:vs,period:'year'});assert.equal(s.rows.length,4);assert.equal(s.foot.at(-1).money,balanceSheet(book,vs).assets.bank);
assert.ok(AUDIT_PACKET.includes('bank_summary'));
assert.match(voucherForm(book,[t],'२०८३/०८४'),/बैंक खाताबीच रकमान्तर/);assert.deepEqual(journalLines(t).map(l=>[l.acct,l.dr,l.cr]),[['bank:b2',5000,0],['bank:main',0,5000]]);
assert.ok(VOUCHER_TYPES.bank_transfer);
console.log('PASS four bank accounts: 400 entries, balances, transfers, cash book, monthly summary, reconciliation and balance sheet agree');

// The statement balance is kept with its account; anything that is not a whole amount of a real month is dropped.
const kept=cleanAccountBook({...raw,banks:[{...raw.banks[0],statements:{6:12345,13:5,7:-1,8:'9'}},raw.banks[1]]});
assert.deepEqual(kept.banks[0].statements,{6:12345});assert.ok(!('statements' in kept.banks[1]));
// An account whose statement is not typed yet shows no difference, only an empty place to write.
const open=buildReport('bankrec',{book,vouchers:only,statements:{main:495000}}).rows.filter(r=>r[0]==='च').map(r=>r[4]);assert.deepEqual(open,[{money:0},'','','']);
const [{blankReport,blankRegister,blankSheet},{MANUAL_TOPICS}]=await Promise.all([import('./accounts-blank.mjs'),import('./accounts-registers.mjs')]);
for(const [,,to] of MANUAL_TOPICS.flatMap(t=>t.parts.flatMap(p=>p[1])).filter(x=>x[0])){const [kind,id]=to.split(':');if(!['report','reg'].includes(kind))continue;
 const sheet=kind==='reg'&&blankSheet(id,''),t=sheet?sheet.table??{headers:[],rows:[]}:kind==='reg'?blankRegister(id,book):blankReport(id,book);
 for(const r of [...t.rows,...(t.foot?[t.foot]:[])]){assert.equal(r.length,t.headers.length,to);assert.ok(r.every(c=>typeof c!=='object'),to)}}
console.log('PASS statement balances kept by account and month; empty forms carry no figures');
