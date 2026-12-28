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
for(const r of REPORTS)for(const [period,value] of [['month',4],['month',3],['quarter',2],['range','5-7'],['year',null]]){
 const t=buildReport(r.id,{book,vouchers:withHistory,period,value,statementBalance:100});
 assert.ok(t.headers.length>0,r.id);for(const row of [...t.rows,...(t.foot?[t.foot]:[])]){assert.equal(row.length,t.headers.length,r.id+' columns');row.map(cellValue)}
}
const tr=buildReport('trial',{book,vouchers:all,period:'month',value:3});assert.equal(cellValue(tr.foot[1]),cellValue(tr.foot[2]));
const bsr=buildReport('balance_sheet',{book,vouchers:all});assert.equal(cellValue(bsr.foot[1]),cellValue(bsr.foot[4]));assert.equal(cellValue(bsr.foot[2]),cellValue(bsr.foot[5]));
const cbr=buildReport('cashbook',{book,vouchers:all,period:'month',value:5});{ // Form 12: every line and every total is (4 + 6) - (5 + 7); a month starts where the one before it ended
 const n=c=>c?.money??0,money=r=>n(r[3])+n(r[5])-n(r[4])-n(r[6]);let run=0,last=null;assert.equal(cbr.headers.length,18);
 for(const value of [4,5,6]){const t=buildReport('cashbook',{book,vouchers:all,period:'month',value});if(last)assert.deepEqual(t.rows.at(-1).slice(3,8).map(n),last.slice(3,8).map(n));
  for(const r of t.rows)if(!r.total&&r[8]!==undefined&&typeof r[8]==='object'){run+=money(r);assert.equal(n(r[8]),run)}for(const r of [...t.rows.filter(r=>r.total),t.foot])assert.equal(n(r[8]),money(r));last=t.foot}
 assert.equal(n(buildReport('cashbook',{book,vouchers:all,period:'year'}).foot[8]),cb.cash+cb.bank);
}
{ // The manual's own arithmetic on forms 6, 7, 10, 11, 13, 14, 15, 16, 19 and 28
 const rep=(id,o={})=>buildReport(id,{book,vouchers:all,period:'year',...o}),m=c=>c.money,incomeAll=headMatrix(book,all,'income').reduce((a,r)=>a+r.total,0),spent=exp.reduce((a,r)=>a+r.total,0);
 for(const [id,n] of [['income_month',15],['expense_month',15],['income_year',16],['expense_year',16]]){const t=rep(id);assert.equal(t.headers.length,n,id);assert.equal(m(t.foot.at(-1)),id.startsWith('income')?incomeAll:spent);
  for(const r of [...t.rows,t.foot])assert.equal(r.slice(n===15?5:3,-1).reduce((a,c)=>a+m(c),0),m(r.at(-1)),id)}
 const col=t=>Object.fromEntries(t.headers.map((h,i)=>[h.split(' — ').at(-1),i])),e10=rep('expense_month'),at=col(e10);assert.equal(m(e10.foot[at['सशर्त चालु अनुदान']]),30000000);assert.equal(m(e10.foot[at['स्थानीय तहको आन्तरिक स्रोतबाट प्राप्त अनुदान']]),10000000);
 const releases=[{number:'1',date:'2083-05-02',code:'21111',letter:'पत्र १',amount:900000},{number:'2',date:'2083-06-02',code:'999',amount:100}],f14=rep('faatwari',{period:'month',value:5,releases});
 assert.ok(f14.rows.at(-1).total);for(const r of f14.rows){const c=r.slice(2).map(m);assert.equal(c[4],c[2]+c[3]);assert.equal(c[6],c[4]-c[5]);assert.equal(c[7],c[0]-c[4])}
 assert.equal(m(f14.rows.at(-1)[3]),900000);assert.equal(m(rep('faatwari',{releases}).rows.at(-1)[3]),900100);
 const mid=rep('faatwari',{vouchers:all.filter(v=>v.no<=5),period:'month',value:5});assert.equal(m(mid.rows.at(-1)[7]),2000000);
 const f13=rep('budget',{period:'month',value:5,releases}),row=n=>f13.rows.find(r=>r[3]===n);assert.equal(m(row('जम्मा निकासा')[4]),900000);assert.equal(m(row('जम्मा खर्च')[4]),m(row('अघिल्लो महिनासम्मको खर्च')[4])+1500000);assert.equal(m(f13.foot[4]),125000000-m(row('जम्मा खर्च')[4]));assert.equal(f13.foot.slice(5).reduce((a,c)=>a+m(c),0),m(f13.foot[4]));
 const f15=rep('advance_pending',{vouchers:all.filter(v=>v.no<=5),period:'month',value:5,asOf:'2083-05-30'});assert.equal(f15.headers.length,17);assert.deepEqual([7,9,10,12,13,14,15].map(i=>m(f15.foot[i])),[2000000,0,0,200000,2000000,200000,2200000]);
 const f16=rep('bankrec',{vouchers:all.map(v=>({...v,cleared:v.chequeNo!=='111'})),statementBalance:cb.bank+29700000}),by=k=>m(f16.rows.find(r=>r[0]===k&&!r.section&&r[4]!=='')[4]);assert.equal(by('क'),cb.bank);assert.equal(by('घ'),cb.bank+29700000);assert.equal(by('च'),0);
 const f19=rep('deposit_goshwara');assert.equal(f19.rows.length,dep.list.length);for(const r of [...f19.rows,f19.foot]){const c=r.slice(3,8).map(m);assert.equal(c[3],c[1]+c[2]);assert.equal(c[4],c[0]-c[3])}assert.equal(m(f19.foot[7]),dep.total);
 assert.equal(m(rep('balance_sheet').rows.find(r=>r[3]==='भवन')[5]),10000000);
 // Form 20 agrees with form 19; form 21 runs from month to month; forms 25 to 27 leave income less spending
 const f20=rep('deposit_personal');assert.equal(f20.headers.length,11);assert.equal(f20.rows.filter(r=>r.total).reduce((a,r)=>a+m(r[9]),0),dep.total);
 let open=null;for(const value of [4,5,6,7]){const f21=rep('deposit_statement',{period:'month',value}),v=f21.rows.filter(r=>typeof r[1]==='object').map(r=>m(r[1]));assert.equal(v[2]-v[5],v[8]);assert.equal(v[6]+v[7],v[8]);if(open!=null)assert.equal(v[0],open);open=v[8]}assert.equal(open,dep.total);
 for(const [id,o] of [['ie_month',{period:'month',value:5}],['ie_quarter',{period:'quarter',value:1}],['ie_year',{}],['ie_year',{lastYear:{book,vouchers:all}}]]){const t=rep(id,o),s=t.rows.at(-1);assert.equal(t.headers.length,13);
  if(id==='ie_year'){assert.equal(m(s[4]),spent);assert.equal(m(s[10]),incomeAll);if(o.lastYear)assert.deepEqual([m(s[5]),m(s[11])],[spent,incomeAll])}else{assert.equal(m(s[5]),m(s[3])+m(s[4]));assert.equal(m(s[11]),m(s[9])+m(s[10]));assert.equal(m(t.foot[12]),m(s[11])-m(s[5]))}}
}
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
{ // Goods received carry VAT and other cost (form 31); form 32 is the durable goods, form 33 the used-up ones
 const s2={...stock,items:[cleanItem({...items[0],spec:'नीलो'}),items[1]],moves:[...stock.moves,M({type:'in',itemId:'pen',date:'2083-07-01',qty:'10',rate:'10',vat:'13',other:'7'})]},c=x=>x.money;assert.equal(s2.items[0].spec,'नीलो');assert.equal('maker' in s2.items[0],false);
 const f31=buildReport('stock_receipts',{book,vouchers:all,stock:s2,period:'month',value:7}).rows[0];assert.deepEqual([11,12,13,14,15].map(i=>c(f31[i])),[10000,1300,11300,700,12000]);assert.equal(itemLedger(s2,'pen').value,pl.value+12000);
 const f36=buildReport('stock_annual',{book,vouchers:all,stock:s2,period:'year'});assert.equal(c(f36.foot[7]),annualStatement(s2).reduce((a,r)=>a+r.value,0));
 const f32=buildReport('stock_nonconsumable',{book,vouchers:all,stock:s2,period:'year'}),f33=buildReport('stock_consumable',{book,vouchers:all,stock:s2,period:'year'});assert.deepEqual([f32.form,f32.headers.length,f33.form,f33.headers.length],['फा. ३२',17,'फा. ३३',12]);assert.match(f32.rows[0][0],/डेस्क/);assert.match(f33.rows[0][0],/कलम/);
 const f37=buildReport('stock_inspection',{book,vouchers:all,stock,period:'year'});assert.equal(f37.headers.length,20);assert.equal(f37.rows[0][9],'1');
}
console.log('PASS V47 stock registers (forms 31–33, 36, 37)');
// other manual forms and the full 40-form map
const {REGISTER_FORMS,cleanRegisterRow,computedRows,registerTable,budgetForm,salaryDemandForm,registerSheet,MANUAL_FORMS}=await import('./accounts-registers.mjs');
assert.deepEqual(MANUAL_FORMS.map(f=>f[0]),Array.from({length:40},(_,i)=>i+1));
const tb23=[cleanRegisterRow('f23',{staffName:'राम',fare:'1500',days:'3',rate:'800',misc:'200'},fyKey)];assert.equal(computedRows('f23',tb23)[0].total,150000+240000+20000);
const pc=[{received:500000,paid:0},{received:0,paid:120000}].map(r=>cleanRegisterRow('f24',{...r,detail:'x'},fyKey));assert.equal(computedRows('f24',pc).at(-1).balance,380000);
assert.throws(()=>cleanRegisterRow('f29',{},fyKey),/खाली/);assert.throws(()=>cleanRegisterRow('f29',{qty:'abc',item:'x'},fyKey),/संख्या/);
for(const id of Object.keys(REGISTER_FORMS)){const t=registerTable(id,[cleanRegisterRow(id,{[REGISTER_FORMS[id].cols[0].key]:REGISTER_FORMS[id].cols[0].type==='date'?'2083-04-01':'1'},fyKey)]);for(const row of [...t.rows,...(t.foot?[t.foot]:[])])assert.equal(row.length,t.headers.length,id)}
const f1=budgetForm(book);assert.equal(f1.headers.length,11);assert.equal(f1.rows.length,3);assert.deepEqual([f1.foot[4].money,f1.foot[9].money],[100000000,125000000]);for(const r of f1.rows)assert.equal(r.length,f1.headers.length);
const {calculateBook}=await import('./salary-calc.mjs');const sc=calculateBook({settings:{fromMonth:4,toMonth:6,festivalOption:'festival',dressAmount:5000},staff:[{name:'क',scale:48058,gradeCount:2,gradeRate:1602,appType:'स्थायी',epfPercent:10}]});
const f2=salaryDemandForm(sc,sc.months);assert.equal(f2.rows[0].length,f2.headers.length);assert.equal(f2.rows[0][6].money,48058*3*100);
assert.equal(f2.headers.length,21);assert.equal(f2.rows[0][19].money,Math.round((sc.included[0].monthlyGross*3+sc.included[0].festivalAllowance)*100));
{ // Form 1 with the two years before: actual figures and revised estimate, matched by code
 const old={book:{...book,budget:{e_stationery:{internal:700}},incomeEstimate:{}},vouchers:all},t=budgetForm(book,{last:old,before:old}),r=t.rows.find(r=>r[5]==='22311');assert.deepEqual([r[7].money,r[8].money,r[9].money],[1750050,700,5000000]);
 // Purchase order: rows with the same number make one sheet, VAT and grand total below
 const po=[['1','500',65],['2','250',0],['1','100',13]].map(([number,rate,vat])=>cleanRegisterRow('f30',{number,supplier:'पसल',item:'मेच',qty:'2',rate,vat:vat*100},fyKey)),s=registerSheet('f30',po,0);
 assert.equal(s.table.rows.length,4);assert.equal(s.table.foot[7].money,(1200+78)*100);for(const r of [...s.table.rows,s.table.foot])assert.equal(r.length,s.table.headers.length);
 // Fields filled before this layout are still there
 assert.equal(cleanRegisterRow('f34',{building:'भवन',kitta:'१२',buildingCost:'100'},fyKey).building,'भवन');
}
for(const [id,f] of Object.entries(REGISTER_FORMS))if(f.doc){for(const k of [f.doc.by,...f.doc.head,...f.doc.cols,...(f.doc.sum??[])])assert.ok(f.cols.some(c=>c.key===k),id+' '+k);
 const row=cleanRegisterRow(id,Object.fromEntries(f.cols.filter(c=>c.type!=='calc'&&c.type!=='blank').map(c=>[c.key,c.type==='date'?'2083-04-01':'1'])),fyKey),s=registerSheet(id,[row,row],0,{fy:'२०८३/०८४',bank:{}});
 if(s.table)for(const r of [...s.table.rows,...(s.table.foot?[s.table.foot]:[])])assert.equal(r.length,s.table.headers.length,id);assert.doesNotMatch(s.text,/undefined|NaN/)}
console.log('PASS all 40 forms of the 2076 manual are mapped; registers, budget (फा. १) and salary demand (फा. २)');
console.log('PASS V47 accounts core: balanced journal, cash book, trial balance, balance sheet, budget, advances, deposits, bank reconciliation');
// गोश्वारा भौचर in the school's Excel layout: eleven columns, balanced, one or several entries on one form
const {voucherForm,voucherRows}=await import('./accounts-voucher.mjs');
const {openAdvances,missingOfficialHeads}=await import('./accounts-core.mjs');
const formBook={...book,school:{name:'परीक्षण विद्यालय',address:'धादिङ',code:'1',province:'',budgetSub:'',accountant:'',headTeacher:'',smcChair:''}};
const spans=html=>[...html.matchAll(/<tr[^>]*>(.*?)<\/tr>/gs)].map(m=>[...m[1].matchAll(/<t[dh]([^>]*)>/g)].reduce((n,c)=>n+Number(/colspan="(\d+)"/.exec(c[1])?.[1]??1),0));
for(const v of all){const html=voucherForm(formBook,[v],'२०८३/०८४');assert.ok(spans(html).every(n=>n===11),v.type);assert.match(html,/गोश्वारा भौचर/);assert.equal(/रद्द भौचर/.test(html),v.status==='cancelled')}
const incomes=['100','250.50'].map((amount,i)=>V({type:'income',date:'2083-04-0'+(i+1),headId:'i_edu',amount,mode:'bank',narration:'कक्षा '+i}));
const joined=voucherRows(formBook,incomes);assert.equal(joined.length,3);assert.equal(joined[0].dr,35050);assert.deepEqual(joined.slice(1).map(r=>r.cr),[10000,25050]);
assert.ok(spans(voucherForm(formBook,incomes,'')).every(n=>n===11));
// Unsafe text never becomes markup
assert.doesNotMatch(voucherForm(formBook,[V({type:'expense',date:'2083-04-01',headId:'e_misc',amount:'1',party:'<img src=x>'})],''),/<img/);
// Advances: oldest cleared first, due date splits overdue from not yet due
const late=[V({type:'advance_issue',date:'2083-04-01',party:'गीता',amount:'1000',dueDate:'2083-05-01'}),V({type:'advance_issue',date:'2083-06-01',party:'गीता',amount:'500',dueDate:'2083-09-01'}),V({type:'advance_settle',date:'2083-06-02',party:'गीता',lines:[{headId:'e_misc',amount:'400'}]})];
assert.deepEqual(openAdvances({...book,opening:{}},late,'2083-08-01').map(x=>[x.amount,x.overdue]),[[60000,true],[50000,false]]);
assert.throws(()=>V({type:'advance_issue',date:'2083-04-05',party:'क',amount:'1',dueDate:'2083-04-01'}),/अन्तिम मिति/);
// Official heads: only missing codes are added
const add=missingOfficialHeads(book.heads);assert.ok(add.expense.length>30&&!add.expense.some(h=>h.code==='21111'));
const full={income:[...book.heads.income,...add.income],expense:[...book.heads.expense,...add.expense]};assert.deepEqual(missingOfficialHeads(full),{income:[],expense:[]});
for(const k of ['income','expense'])assert.equal(new Set(full[k].map(h=>h.id)).size,full[k].length);
// Monthly summary and daily list agree with the cash book; a month range agrees with the year
const cs=buildReport('cash_summary',{book,vouchers:all});assert.equal(cs.rows.at(-1)[4].money,cb.cash);assert.equal(cs.rows.at(-1)[7].money,cb.bank);
assert.deepEqual(buildReport('ie_range',{book,vouchers:all,period:'range',value:'4-3'}).foot[12],buildReport('ie_year',{book,vouchers:all}).foot[12]);
assert.equal(buildReport('head_month',{book,vouchers:all,headId:'e_stationery'}).foot[2].money,1750050);
console.log('PASS गोश्वारा भौचर in the school Excel layout, combined entries, due dates, official heads, daily and monthly summaries');
// Plain-language help covers every report and register; tax suggestions follow the listed rates
{
 const {REPORT_HELP,REGISTER_HELP,YEAR_DUTIES,BLANK_FORMS,taxToHold}=await import('./accounts-guide.mjs'),{REPORTS:all40}=await import('./accounts-reports.mjs');
 assert.deepEqual(Object.keys(REPORT_HELP).sort(),all40.map(r=>r.id).sort());
 assert.deepEqual(Object.keys(REGISTER_HELP).sort(),['f1','f2',...Object.keys(REGISTER_FORMS)].sort());
 assert.ok(Object.keys(YEAR_DUTIES).every(m=>+m>=1&&+m<=12));assert.ok(Object.values(BLANK_FORMS).every(f=>f.headers.length>8));
 const tds=(...a)=>taxToHold(...a).tds;
 assert.equal(tds('none',1e6,false),0);assert.equal(tds('service',1130000,true),15000);assert.equal(tds('service',1000000,false),150000);
 assert.equal(tds('goods',5000000,false),0);assert.equal(tds('goods',5650000,true),0);assert.equal(tds('goods',6000000,false),90000);
 assert.equal(tds('rent',1000000,false),100000);assert.equal(tds('vehicle',1000000,false),25000);assert.equal(tds('allowance',1000000,false),150000);
 assert.throws(()=>taxToHold('x',1,false),/प्रकार/);
 console.log('PASS accounts guide: every report and register explained, duties, tax held back');
}
