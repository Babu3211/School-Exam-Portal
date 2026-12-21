// Offline: V47 school accounts core (2076 manual) — every report must agree with the journal.
import assert from 'node:assert/strict';
import {REPORTS,AUDIT_PACKET,buildReport,cellValue} from './accounts-reports.mjs';
import {DEFAULT_INCOME_HEADS,DEFAULT_EXPENSE_HEADS,normaliseVoucher,journalLines,trialBalance,cashBook,headMatrix,periodStatement,budgetLedger,advanceRegister,depositRegister,bankReconciliation,balanceSheet,parseBsDate,toPaisa,QUARTERS} from './accounts-core.mjs';
const fyKey='2083-84';
const book={heads:{income:[...DEFAULT_INCOME_HEADS],expense:[...DEFAULT_EXPENSE_HEADS]},banks:[{id:'main',name:'राष्ट्रिय वाणिज्य बैंक',accountNo:'0110'}],
 opening:{cash:500000,banks:{main:10000000},advances:[{party:'हरि',amount:200000}],deposits:[{party:'ABC Suppliers',amount:300000}],tds:15000},
 budget:{e_stationery:{internal:5000000},e_salary:{federal:100000000},e_building:{local:20000000}},incomeEstimate:{i_grant_cur:{federal:100000000}}};
let no=0;const V=x=>({...normaliseVoucher(x,{fyKey,heads:book.heads,banks:book.banks}),no:++no,status:'active'});
const vs=[
 V({type:'income',date:'२०८३-०४-०५',headId:'i_grant_cur',source:'federal',amount:'500000',mode:'bank',party:'नगरपालिका'}),
 V({type:'expense',date:'2083-04-10',headId:'e_salary',source:'federal',amount:'300000',tds:'3000',mode:'bank',party:'शिक्षक तलब',chequeNo:'111'}),
 V({type:'cash_withdraw',date:'2083-04-11',amount:'10000'}),
 V({type:'expense',date:'2083-04-12',headId:'e_stationery',source:'internal',amount:'2500.50',mode:'cash',party:'पसल'}),
 V({type:'advance_issue',date:'2083-05-01',party:'सीता',amount:'20000',mode:'bank'}),
 V({type:'advance_settle',date:'2083-05-20',party:'सीता',lines:[{headId:'e_stationery',amount:'15000'}],returned:'5000',mode:'cash'}),
 V({type:'advance_settle',date:'2083-06-02',party:'हरि',lines:[{headId:'e_misc',amount:'2000'}],returned:'0',mode:'bank'}),
 V({type:'deposit_in',date:'2083-06-03',party:'XYZ Builders',amount:'50000',mode:'bank'}),
 V({type:'deposit_out',date:'2083-06-04',party:'abc suppliers',amount:'3000',mode:'bank'}),
 V({type:'tds_pay',date:'2083-06-05',amount:'3000'}),
 V({type:'expense',date:'2084-01-15',headId:'e_building',source:'local',amount:'100000',mode:'bank'})
];
const cancelled={...V({type:'expense',date:'2083-07-01',headId:'e_misc',amount:'99999',mode:'bank'}),status:'cancelled'};
const all=[...vs,cancelled];
// validation
assert.throws(()=>normaliseVoucher({type:'expense',date:'2082-03-01',headId:'e_misc',amount:'1'},{fyKey,heads:book.heads,banks:book.banks}),/आर्थिक वर्ष/);
assert.throws(()=>normaliseVoucher({type:'expense',date:'2083-04-01',headId:'nope',amount:'1'},{fyKey,heads:book.heads,banks:book.banks}),/शीर्षक/);
assert.throws(()=>normaliseVoucher({type:'expense',date:'2083-04-01',headId:'e_misc',amount:'10',tds:'11'},{fyKey,heads:book.heads,banks:book.banks}),/कर कट्टी/);
assert.throws(()=>toPaisa('12.345'));assert.equal(toPaisa('१,२३४.५'),123450);
assert.deepEqual(parseBsDate('२०८४-३-३२',fyKey),{date:'2084-03-32',month:3});
for(const v of vs){const L=journalLines(v);assert.equal(L.reduce((a,l)=>a+l.dr,0),L.reduce((a,l)=>a+l.cr,0))}
// trial balance balances
const tb=trialBalance(book,all);assert.equal(tb.dr,tb.cr);assert.ok(tb.dr>0);
// cash book running balances equal ledger balances
const cb=cashBook(book,all);
assert.equal(cb.cash,500000+1000000-250050+500000);   // opening + withdraw - stationery + returned
assert.equal(cb.bank,10000000+50000000-29700000-1000000-2000000+5000000-300000-300000-10000000);
const bs=balanceSheet(book,all);assert.equal(bs.assets.total,bs.liabilities.total);assert.equal(bs.assets.cash,cb.cash);assert.equal(bs.assets.bank,cb.bank);
assert.equal(bs.capital,10000000);
// advances: Hari 2000 prior → 0 after settle 2000? opening 2000.00 (200000 paisa), settled 2000 → 0
const adv=advanceRegister(book,all);assert.equal(adv.list.find(a=>a.party==='हरि').balance,0);assert.equal(adv.list.find(a=>a.party==='सीता').balance,0);assert.equal(adv.outstanding,bs.assets.advances);
const dep=depositRegister(book,all);assert.equal(dep.total,bs.liabilities.deposits);assert.equal(dep.list.find(d=>d.key==='abc suppliers').balance,0);
// registers & budget
const exp=headMatrix(book,all,'expense');assert.equal(exp.find(r=>r.head.id==='e_stationery').total,250050+1500000);assert.equal(exp.find(r=>r.head.id==='e_misc').total,200000); // cancelled excluded
const bl=budgetLedger(book,all).find(r=>r.head.id==='e_stationery');assert.equal(bl.remaining,5000000-1750050);
const q1=periodStatement(book,all,QUARTERS[0].months);assert.equal(q1.expenseTotal.toDate,exp.reduce((a,r)=>a+r.total,0)-10000000);
const year=periodStatement(book,all,[4,5,6,7,8,9,10,11,12,1,2,3]);assert.equal(year.incomeTotal.toDate-year.expenseTotal.toDate,bs.liabilities.surplus);
const m5=periodStatement(book,all,[5]);assert.equal(m5.expense.find(r=>r.head.id==='e_stationery').before,250050);assert.equal(m5.expense.find(r=>r.head.id==='e_stationery').during,1500000);
// bank reconciliation
const unc=vs.find(v=>v.chequeNo==='111');const rec=bankReconciliation(book,all.map(v=>v===unc?v:{...v,cleared:true}),{bankId:'main',statementBalance:cb.bank+29700000,uptoMonth:3});
assert.equal(rec.outSum,29700000);assert.equal(rec.difference,0);
// every report renders for every period, money cells are numbers, Excel cells flat
const withHistory=all.map(v=>({...v,history:[{at:Date.now(),by:'admin',action:'create'}]}));withHistory[1].history.push({at:Date.now(),by:'admin',action:'edit',note:'बिल',before:{date:'2083-04-10',amount:1,party:'x'}});
for(const r of REPORTS)for(const [period,value] of [['month',4],['month',3],['quarter',2],['year',null]]){
 const t=buildReport(r.id,{book,vouchers:withHistory,period,value,statementBalance:100});
 assert.ok(t.headers.length>0,r.id);for(const row of [...t.rows,...(t.foot?[t.foot]:[])]){assert.equal(row.length,t.headers.length,r.id+' columns');row.map(cellValue)}
}
const tr=buildReport('trial',{book,vouchers:all,period:'month',value:3});assert.equal(cellValue(tr.foot[1]),cellValue(tr.foot[2]));
const bsr=buildReport('balance_sheet',{book,vouchers:all});assert.equal(cellValue(bsr.foot[1]),cellValue(bsr.foot[3]));
const cbr=buildReport('cashbook',{book,vouchers:all,period:'month',value:5});assert.equal(cellValue(cbr.rows[0][5]),cellValue(buildReport('cashbook',{book,vouchers:all,period:'month',value:4}).foot[5]));
assert.ok(AUDIT_PACKET.every(id=>REPORTS.some(r=>r.id===id)));
// stock registers: average cost, no negative stock, annual statement and inspection
const {cleanItem,normaliseMove,itemLedger,annualStatement,inspection,toQty}=await import('./accounts-stock.mjs');
const items=[cleanItem({id:'pen',name:'कलम',unit:'वटा',openingQty:'10',openingRate:'10'}),cleanItem({id:'desk',name:'डेस्क',unit:'थान',kind:'nonconsumable'})];
let mn=0;const M=x=>({...normaliseMove(x,{fyKey,items}),no:++mn,id:'m'+mn,status:'active'});
const stock={items,moves:[M({type:'in',itemId:'pen',date:'2083-04-05',qty:'20',rate:'13'}),M({type:'out',itemId:'pen',date:'2083-05-01',qty:'15',party:'कक्षा ५'}),M({type:'in',itemId:'desk',date:'2083-06-01',qty:'4',rate:'5000'})],inspection:{pen:toQty('14')}};
const pl=itemLedger(stock,'pen');assert.equal(pl.qty,15000);assert.equal(pl.value,(10*1000+20*1300)-Math.round((36000)*15/30));
const an=annualStatement(stock);assert.equal(an.find(r=>r.item.id==='desk').value,2000000);
assert.equal(inspection(stock).find(r=>r.item.id==='pen').diff,-1000);
assert.throws(()=>itemLedger({...stock,moves:[...stock.moves,M({type:'out',itemId:'desk',date:'2083-06-02',qty:'5'})]},'desk'),/मौज्दातभन्दा बढी/);
for(const id of ['stock_receipts','stock_consumable','stock_nonconsumable','stock_annual','stock_inspection']){const t=buildReport(id,{book,vouchers:all,stock,period:'year'});for(const row of [...t.rows,...(t.foot?[t.foot]:[])])assert.equal(row.length,t.headers.length,id)}
console.log('PASS V47 stock registers (forms 31–33, 36, 37)');
// other manual forms and the full 40-form map
const {REGISTER_FORMS,cleanRegisterRow,computedRows,registerTable,budgetForm,salaryDemandForm,MANUAL_FORMS}=await import('./accounts-registers.mjs');
assert.deepEqual(MANUAL_FORMS.map(f=>f[0]),Array.from({length:40},(_,i)=>i+1));
const tb23=[cleanRegisterRow('f23',{staffName:'राम',fare:'1500',days:'3',rate:'800',misc:'200'},fyKey)];assert.equal(computedRows('f23',tb23)[0].total,150000+240000+20000);
const pc=[{received:500000,paid:0},{received:0,paid:120000}].map(r=>cleanRegisterRow('f24',{...r,detail:'x'},fyKey));assert.equal(computedRows('f24',pc).at(-1).balance,380000);
assert.throws(()=>cleanRegisterRow('f29',{},fyKey),/खाली/);assert.throws(()=>cleanRegisterRow('f29',{qty:'abc',item:'x'},fyKey),/संख्या/);
for(const id of Object.keys(REGISTER_FORMS)){const t=registerTable(id,[cleanRegisterRow(id,{[REGISTER_FORMS[id].cols[0].key]:REGISTER_FORMS[id].cols[0].type==='date'?'2083-04-01':'1'},fyKey)]);for(const row of [...t.rows,...(t.foot?[t.foot]:[])])assert.equal(row.length,t.headers.length,id)}
const f1=budgetForm(book);assert.ok(f1.rows.length>=4);for(const r of f1.rows)assert.equal(r.length,f1.headers.length);
const {calculateBook}=await import('./salary-calc.mjs');const sc=calculateBook({settings:{fromMonth:4,toMonth:6,festivalOption:'festival',dressAmount:5000},staff:[{name:'क',scale:48058,gradeCount:2,gradeRate:1602,appType:'स्थायी',epfPercent:10}]});
const f2=salaryDemandForm(sc,sc.months);assert.equal(f2.rows[0].length,f2.headers.length);assert.equal(f2.rows[0][5].money,48058*3*100);
console.log('PASS all 40 forms of the 2076 manual are mapped; registers, budget (फा. १) and salary demand (फा. २)');
console.log('PASS V47 accounts core: balanced journal, cash book, trial balance, balance sheet, budget, advances, deposits, bank reconciliation');
