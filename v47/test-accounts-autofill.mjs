// The forms fill themselves from the portal's own records; what a person wrote always stays.
import assert from 'node:assert/strict';
import {normaliseVoucher,bankReconciliation} from './accounts-core.mjs';
import {emptyAccountBook,cleanAccountBook} from './accounts-store.mjs';
import {cleanStock} from './accounts-stock.mjs';
import {buildReport} from './accounts-reports.mjs';
import {budgetForm} from './accounts-registers.mjs';
import {applyBudgetChange,budgetHistory,newRow,sameSheet,fillRow,bringCash,bringBudget,bringPupils,assetKind} from './accounts-autofill.mjs';
const raw=emptyAccountBook();raw.school={...raw.school,address:'धादिङ',budgetSub:'350',accountant:'लेखापाल'};raw.banks=[{id:'main',name:'क',branch:'',accountNo:'1'},{id:'dep',name:'ख',branch:'',accountNo:'2',deposit:true}];
raw.budget={e_misc:{federal:100000},e_books:{local:50000}};raw.opening={cash:20000,banks:{main:1000000,dep:0},advances:[],deposits:[],tds:0};
let book=cleanAccountBook(raw);const m=c=>c.money,opt=()=>({fyKey:'2083-84',heads:book.heads,banks:book.banks});
// Budget changes: the final budget moves, the first allocation stays, and undoing gives back the same budget.
const before=structuredClone(book.budget),list=[{kind:'add',head:'e_misc',source:'federal',amount:30000},{kind:'cut',head:'e_books',source:'local',amount:5000},{kind:'head',fromHead:'e_misc',head:'e_books',source:'federal',amount:20000},{kind:'source',head:'e_books',fromSource:'local',source:'internal',amount:15000}].map((c,i)=>({id:'c'+i,date:'2083-06-01',note:'',...c}));
for(const c of list){book.budget=applyBudgetChange(book,c);book.heads.changes=[...(book.heads.changes??[]),c]}
assert.deepEqual(budgetHistory(book,'e_misc'),{first:100000,added:30000,moved:-20000,sourced:0,final:110000});assert.deepEqual(budgetHistory(book,'e_books'),{first:50000,added:-5000,moved:20000,sourced:0,final:65000});
assert.deepEqual(cleanAccountBook(book).heads.changes,list);assert.throws(()=>applyBudgetChange(book,{...list[1],amount:1e9}),/बजेट छैन/);assert.throws(()=>applyBudgetChange(book,{...list[2],fromHead:'e_books'}),/एउटै/);
const f13=buildReport('budget',{book,vouchers:[]});assert.deepEqual(f13.rows.slice(1,6).map(r=>m(r[4])),[150000,25000,0,0,175000]);
const undo=structuredClone(book);for(const c of [...list].reverse())undo.budget=applyBudgetChange(undo,c,-1);const flat=b=>JSON.stringify(Object.entries(b).map(([k,v])=>[k,Object.entries(v).filter(x=>x[1])]));assert.equal(flat(undo.budget),flat(before));
// Vouchers: an advance for a known head stands on that head in form 14 and carries post and head in form 15.
let no=0;const add=x=>{const v=normaliseVoucher({date:'2083-05-10',bankId:'main',source:'local',...x},opt());return {...v,id:'v'+(++no),no,status:'active',cleared:false}};
const vs=[add({type:'advance_issue',party:'Ram',amount:'100',forHead:'e_misc'}),add({type:'advance_issue',party:'Sita',amount:'50',forHead:'junk'}),add({type:'deposit_in',party:'फर्म',amount:'500',bankId:'dep'}),add({type:'expense',headId:'e_misc',amount:'40',mode:'cash',party:'पसल'}),add({type:'income',headId:'i_other',amount:'25',mode:'cash',party:'हरि'})];
assert.equal(vs[1].forHead,undefined);const f14=buildReport('faatwari',{book,vouchers:vs});assert.deepEqual(f14.rows.find(r=>r[1]==='विविध खर्च').slice(6,8).map(m),[14000,10000]);assert.equal(m(f14.rows.at(-1)[7]),15000);
const f15=buildReport('advance_pending',{book,vouchers:vs,posts:new Map([['ram','शिक्षक']])}).rows.find(r=>r[3]==='Ram');assert.deepEqual([f15[4],f15[6]],['शिक्षक','22711']);
// Form 21: the bank's side comes from the statement of the deposit account.
const last=r=>r.rows.slice(-3).map(x=>x[1]);let f21=buildReport('deposit_statement',{book,vouchers:vs,statements:{dep:50000}});assert.deepEqual([m(last(f21)[0]),m(last(f21)[1]),last(f21)[2]],[50000,0,'फरक छैन']);
f21=buildReport('deposit_statement',{book,vouchers:vs,statements:{dep:0}});assert.equal(m(last(f21)[1]),50000);assert.match(last(f21)[2],/जम्मा हुन बाँकी/);assert.deepEqual(last(buildReport('deposit_statement',{book,vouchers:vs,statements:{}})),['','','']);
// Last year's unpaid cheque explains the difference, once that year was compared with the bank.
const old=[{...vs[3],mode:'bank',bankId:'main',cleared:true},{...vs[3],id:'x',mode:'bank',bankId:'main',cleared:false}],rec=older=>bankReconciliation(book,[],{bankId:'main',statementBalance:1004000,uptoMonth:3,older}).difference;
assert.equal(rec(old),0);assert.equal(rec([]),4000);assert.equal(rec([old[1]]),4000);
// Forms 1 and 27: amounts of earlier years typed once.
book.heads.expense.find(h=>h.id==='e_misc').past={before:100,budget:200,actual:300};book=cleanAccountBook(book);const f1=budgetForm(book).rows.find(r=>r[6]==='विविध खर्च');assert.deepEqual(f1.slice(7,10).map(m),[100,200,110000]);
assert.equal(m(buildReport('ie_year',{book,vouchers:vs}).rows.find(r=>r[1]==='विविध खर्च')[5]),300);
// Stock: findings of the committee and property in the balance sheet; both sides stay equal.
const stock=cleanStock({items:[{id:'a',name:'डेस्क',unit:'थान',kind:'nonconsumable',openingQty:10000,openingRate:100000,code:'11',spec:'काठ',check:{bad:1000,idle:2000,repair:2000}},{id:'b',name:'कागज',unit:'रिम',kind:'consumable',openingQty:5000,openingRate:100}],moves:[{id:'m1',no:1,type:'writeoff',itemId:'a',qty:1000,date:'2083-06-01',month:6,status:'active'}],inspection:{a:9000}});
assert.equal(assetKind(stock.items[0]),'furniture');const f37=buildReport('stock_inspection',{book,vouchers:[],stock}).rows;assert.deepEqual(f37[0].slice(7,9),['8','1']);assert.deepEqual(f37[0].slice(12,19),['7','2','2','0','0','0','9']);assert.deepEqual(f37[1].slice(12,19),Array(7).fill(''));
const f28=buildReport('balance_sheet',{book,vouchers:vs,stock,land:[{acquired:'2050-01-01',landCost:700,buildingCost:300},{acquired:'2083-07-01',landCost:9,buildingCost:0}],yearStart:'2083-04-01'}),of=n=>f28.rows.find(r=>r[3]===n).slice(4).map(m);
assert.deepEqual([of('जग्गा'),of('भवन'),of('फर्निचर')],[[700,700],[300,300],[1000000,900000]]);assert.deepEqual([m(f28.foot[1]),m(f28.foot[2])],[m(f28.foot[4]),m(f28.foot[5])]);
// Registers fill from staff, stock and each other, and never write over what is there.
const staff=[{name:'राम',post:'शिक्षक',code:'77'}],registers={f22:{rows:[{number:'3',staffName:'राम',position:'शिक्षक',staffCode:'77',purpose:'तालिम',start:'2083-05-01',end:'2083-05-03',destination:'गजुरी',mode:'सार्वजनिक',advance:5000}]},f29:{rows:[{number:'4',item:'डेस्क',qty:2},{number:'4',item:'कागज',qty:5}]},f39:{rows:[{number:'6',body:'पालिका',amount:900,period:'पहिलो',bank:'क',account:'1',code:'22711'}]}},env={registers,staff,stock,book};
const fill=(form,row,key,rows=[row])=>fillRow(form,row,key,{...env,rows});
assert.deepEqual(fill('f22',{staffName:' राम ',position:'लेखापाल'},'staffName'),{staffName:' राम ',position:'लेखापाल',staffCode:'77'});assert.deepEqual(fill('f22',{staffName:''},'staffName'),{staffName:''});
const trip=fill('f23',{orderNo:'3'},'orderNo');assert.deepEqual([trip.staffName,trip.days,trip.advance,trip.fromPlace,trip.toPlace],['राम',3,5000,'धादिङ','गजुरी']);assert.equal(fill('f23',{orderNo:'3'},'orderNo',[trip]).advance,undefined);
const o1=fill('f30',{number:'1',demandNo:'4'},'demandNo');assert.deepEqual([o1.item,o1.unit,o1.qty,o1.rate,o1.code],['डेस्क','थान',2,100000,'11']);assert.equal(fill('f30',{demandNo:'4'},'demandNo',[o1]).item,'कागज');
assert.equal(fill('f35',{item:'डेस्क',qty:2},'item').value,200000);const letter=fill('f40',{demandNo:'6'},'demandNo');assert.deepEqual([letter.amount,letter.head,letter.bankRef],[900,'विविध खर्च','क — 1']);
const f4=fill('f4',{inFrom:'101',inTo:'200',outFrom:'101',outTo:'150'},'outTo');assert.deepEqual([f4.inCount,f4.outCount,f4.balFrom,f4.balTo,f4.balCount],[100,50,'151','200',50]);
assert.equal(newRow('f29',[{number:'४'}],{today:'2083-09-13',book}).number,'5');assert.ok(!('number' in newRow('f38',[],{book})));assert.deepEqual(sameSheet('f30',{number:'1',supplier:'क',item:'डेस्क'}),{supplier:'क',number:'1'});
// Whole registers: bringing twice adds nothing twice and keeps what was typed.
let cash=bringCash([{id:'mine',date:'2083-05-11',paid:5}],book,vs);assert.deepEqual(cash.map(r=>[r.id,r.received??0,r.paid??0]),[['cash_open',20000,0],['cash_v4',0,4000],['cash_v5',2500,0],['mine',0,5]]);cash[1].purpose='चिया';assert.deepEqual(bringCash(cash,book,vs),cash);assert.ok(!bringCash(cash,book,vs.map(v=>({...v,status:v.id==='v4'?'cancelled':v.status}))).some(r=>r.id==='cash_v4'));
const f38=bringBudget([],book);assert.equal(f38.reduce((a,r)=>a+r.federal+r.province+r.local+r.other,0),175000);assert.equal(bringBudget(f38,book).length,f38.length);
const pupils=bringPupils([{id:'x',cls:'5'}],'6',[{id:'p1',roll:1,name:'हरि'},{id:'p2',roll:2,name:'गीता'},{id:'p3',roll:3,name:'गीता'}],[...vs,{...vs[4],party:'गीता'}]);assert.equal(pupils.length,4);assert.equal(pupils[1].m5,2500);assert.ok(!pupils[2].m5);assert.deepEqual(bringPupils(pupils,'6',[{id:'p1',roll:1,name:'हरि'}],vs).length,4);
console.log('PASS forms fill themselves: budget changes, earlier years, advances, deposits, property, inspection, registers; typed work stays');
