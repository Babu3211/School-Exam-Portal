// Accounts and salary against a second, separately written calculation: thousands of random entries, small and very large.
import assert from 'node:assert/strict';
import * as A from './accounts-core.mjs';
import {calculateBook,calculateSalary} from './salary-calc.mjs';
let seed=20831;const rnd=n=>(seed=(seed*1103515245+12345)%2147483648)%n,pick=a=>a[rnd(a.length)];
assert.equal(A.voucherTotal({type:'income',headId:'x',amount:A.toPaisa('50000000'),mode:'bank',bankId:'main'}),5000000000,'Rs 5 crore stays Rs 5 crore');
const heads={income:[{id:'i1',code:'1',name:'I1'},{id:'i2',code:'2',name:'I2'}],expense:[{id:'e1',code:'3',name:'E1',kind:'current'},{id:'e2',code:'4',name:'E2',kind:'capital'}]},banks=[{id:'main',name:'M'},{id:'b2',name:'B'}];
for(let run=0;run<40;run++){
 const big=run%4===0,money=()=>1+rnd(big?2000000000:5000000)*(big?3:1),book={heads,banks,opening:{cash:money(),banks:{main:money(),b2:money()},advances:[{party:'Ram',amount:money()}],deposits:[{party:'Sita',amount:money()}],tds:money()},budget:{e1:{internal:money()}},incomeEstimate:{}};
 // The second calculation: plain running totals per pocket, written from the meaning of each entry.
 const t={cash:book.opening.cash,main:book.opening.banks.main,b2:book.opening.banks.b2,adv:book.opening.advances[0].amount,dep:book.opening.deposits[0].amount,tds:book.opening.tds,inc:{i1:0,i2:0},exp:{e1:0,e2:0}},vs=[];
 for(let i=0;i<120;i++){
  const type=pick(Object.keys(A.VOUCHER_TYPES).filter(x=>['income','expense','advance_issue','advance_settle','deposit_in','deposit_out','deposit_forfeit','cash_withdraw','cash_deposit','tds_pay'].includes(x))),amount=money(),mode=pick(['cash','bank']),bankId=pick(['main','b2']),month=pick(A.FISCAL_MONTHS),pocket=mode==='cash'?'cash':bankId,cancelled=rnd(12)===0;
  const v={type,amount,mode,bankId,month,date:'2083-'+String(month).padStart(2,'0')+'-05',no:i+1,source:'internal',headId:['income','deposit_forfeit'].includes(type)?pick(['i1','i2']):pick(['e1','e2']),party:/advance/.test(type)?pick(['Ram','Hari']):pick(['Sita','Gita']),tds:type==='expense'?rnd(2)*Math.floor(amount/100):0};
  if(type==='advance_settle'){v.lines=[{headId:'e1',amount:money()},{headId:'e2',amount:money()}];v.returned=rnd(2)*money();v.extraPaid=0;v.amount=v.lines[0].amount+v.lines[1].amount+v.returned}
  if(cancelled)v.status='cancelled';vs.push(v);if(cancelled)continue;
  if(type==='income'){t[pocket]+=amount;t.inc[v.headId]+=amount}
  if(type==='expense'){t[pocket]-=amount-v.tds;t.tds+=v.tds;t.exp[v.headId]+=amount}
  if(type==='advance_issue'){t[pocket]-=amount;t.adv+=amount}
  if(type==='advance_settle'){t.exp.e1+=v.lines[0].amount;t.exp.e2+=v.lines[1].amount;t[pocket]+=v.returned;t.adv-=v.amount}
  if(type==='deposit_in'){t[pocket]+=amount;t.dep+=amount}
  if(type==='deposit_out'){t[pocket]-=amount;t.dep-=amount}
  if(type==='deposit_forfeit'){t.dep-=amount;t.inc[v.headId]+=amount}
  if(type==='cash_withdraw'){t.cash+=amount;t[bankId]-=amount}
  if(type==='cash_deposit'){t.cash-=amount;t[bankId]+=amount}
  if(type==='tds_pay'){t.tds-=amount;t[pocket]-=amount}
 }
 const b=A.balances(book,vs),tb=A.trialBalance(book,vs),bs=A.balanceSheet(book,vs),cb=A.cashBook(book,vs),year=A.periodStatement(book,vs,A.FISCAL_MONTHS);
 assert.equal(b.get('cash')??0,t.cash);assert.equal(b.get('bank:main')??0,t.main);assert.equal(b.get('bank:b2')??0,t.b2);assert.equal(-(b.get('tds')??0),t.tds);
 assert.equal(tb.dr,tb.cr,'trial balance');assert.equal(bs.assets.total,bs.liabilities.total,'balance sheet');assert.equal(bs.income,t.inc.i1+t.inc.i2);assert.equal(bs.expense,t.exp.e1+t.exp.e2);assert.equal(bs.capital,t.exp.e2);
 assert.equal(cb.cash,t.cash);assert.equal(cb.bank,t.main+t.b2);assert.equal(A.advanceRegister(book,vs).outstanding,t.adv);assert.equal(A.depositRegister(book,vs).total,t.dep);
 assert.deepEqual(year.income.map(r=>r.toDate),[t.inc.i1,t.inc.i2]);assert.deepEqual(year.expense.map(r=>r.toDate),[t.exp.e1,t.exp.e2]);assert.equal(A.budgetLedger(book,vs)[0].remaining,book.budget.e1.internal-t.exp.e1);
 let months=0;for(const m of A.FISCAL_MONTHS)months+=A.periodStatement(book,vs,[m]).expenseTotal.during;assert.equal(months,t.exp.e1+t.exp.e2,'twelve months make the year');
}
// Salary: the same rules written again in whole paisa.
const r2=n=>Math.round((n+Number.EPSILON)*100)/100,near=(a,b,why)=>assert.ok(Math.abs(a-b)<.011,why+': '+a+' / '+b);let people=0,above=0;
for(let i=0;i<3000;i++){
 const t={scale:20000+rnd(60000),gradeCount:rnd(12),gradeRate:500+rnd(1500),appType:pick(['स्थायी','करार','राहत']),bima:pick(['Yes','No']),incentive:rnd(3)*1000,ht:rnd(2)*500,local:rnd(2)*1500,mahangi:pick(['',5000,0]),epfPercent:pick([0,20]),citType:pick(['percent','amount']),citVal:pick([0,10,3000]),advanceDed:rnd(3)*1000,gender:pick(['पुरुष','महिला','महिला (छुट बाहेक)'])},months=1+rnd(4),festivalOption=pick(['festival','dress','no']);if(t.citType==='percent'&&t.citVal>100)t.citVal=5;
 const c=calculateSalary(t,{months,festivalOption,dressAmount:5000}),basic=t.scale+t.gradeCount*t.gradeRate,insured=t.bima==='Yes'&&(t.scale>30000||t.appType==='स्थायी');
 const gross=basic+(t.appType==='स्थायी'?basic*.1:0)+(insured?400:0)+t.incentive+t.ht+t.local+(t.mahangi===''?5000:t.mahangi),cut=r2(basic*t.epfPercent/100)+(t.citType==='percent'?r2(basic*t.citVal/100):t.citVal)+(insured?800:0),extra=festivalOption==='festival'?basic:festivalOption==='dress'?5000:0;
 near(c.monthlyGross,gross,'monthly pay');near(c.periodTotalDed,cut*months,'deductions');const taxable=gross*months+extra-cut*months;near(c.taxableGross,taxable,'taxable');
 // The year: 12 months, one festival and one dress allowance; tax written as the amount due at each step.
 const income=gross*12+basic+5000,fund=(cut-(insured?800:0))*12,base=income-Math.min(fund,500000,income/3)-(insured?9600:0),steps=[[4000000,665000,.29],[2500000,260000,.27],[1500000,60000,.2],[1000000,10000,.1],[0,0,.01]],[from,due,rate]=steps.find(x=>base>=x[0]),yearly=(due+(base-from)*rate)*(t.gender==='महिला'?.9:1),tax=yearly*taxable/(income-cut*12);
 assert.ok(Math.abs(c.taxAmount-tax)<.05,'tax '+c.taxAmount+' / '+tax);if(base>1000000)above++;near(c.netPayable,c.taxableGross-c.taxAmount-t.advanceDed,'net pay');people++;
}
assert.ok(above>100,'people above the first slab: '+above);
const staff=[{id:'a',scale:40000,gradeCount:2,gradeRate:1000,appType:'स्थायी',gender:'पुरुष'},{id:'b',scale:30000,appType:'करार',gender:'महिला'},{id:'c',scale:99999,included:false}],k=calculateBook({settings:{fromMonth:4,toMonth:6,festivalOption:'no',dressAmount:0},staff});near(k.totals.netPayable,k.rows[0].netPayable+k.rows[1].netPayable,'sheet total');assert.equal(k.totals.count,2);
console.log('PASS accounts: 40 books × 120 entries, up to crores, agree with a second calculation; salary: '+people+' people agree');
