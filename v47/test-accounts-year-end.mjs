// Year-end statements and social audit forms: every figure comes from the same vouchers, so all of them must agree.
import assert from 'node:assert/strict';
import {normaliseVoucher,balanceSheet,balances,advanceRegister,depositRegister} from './accounts-core.mjs';
import {emptyAccountBook,cleanAccountBook,cleanAudit,carryAudit,saveAudit} from './accounts-store.mjs';
import {cleanStock} from './accounts-stock.mjs';
import {buildReport,AUDIT_PACKET} from './accounts-reports.mjs';
import {accountChecks,assetRegister,groupOf,policyDoc,letterDoc,berujuTotals} from './accounts-year-end.mjs';
import {socialOne,socialTwo,socialScore,suggestedMarks,SOCIAL_MARKS,coreAverage,classTable} from './accounts-social-audit.mjs';
import {subjectSum} from './accounts-school-facts.mjs';
import {blankReport} from './accounts-blank.mjs';
const m=c=>c?.money??0;let seed=7;const rnd=n=>(seed=(seed*1103515245+12345)%2147483648)%n;
function makeBook(opening){const b=emptyAccountBook();b.school.name='परीक्षण विद्यालय';b.banks=[{id:'main',name:'क',branch:'',accountNo:'1'},{id:'dep',name:'ख',branch:'',accountNo:'2',deposit:true}];b.opening=opening;b.budget={e_salary:{federal:9e6},e_furniture:{federal:3e6},e_misc:{internal:2e6}};b.incomeEstimate={i_grant_cur:{federal:9e6},i_edu:{internal:3e6}};return cleanAccountBook(b)}
function makeVouchers(book,fy,count){
 const y=+fy.slice(0,4),out=[],left={};for(const k of ['advances','deposits'])for(const a of book.opening[k])left[k+a.party]=(left[k+a.party]??0)+a.amount;let no=0;const who=['राम','सीता','फर्म'];
 for(let i=0;i<count;i++){const mo=[4,5,6,7,8,9,10,11,12,1,2,3][Math.floor(i*12/count)],date=(mo>=4?y:y+1)+'-'+String(mo).padStart(2,'0')+'-'+String(1+rnd(28)).padStart(2,'0'),amount=(rnd(90000)+1000)*100+rnd(100),kind=rnd(11),src=['federal','local','internal','org','donation','equal','other','province'][rnd(8)],bankId=['main','dep'][rnd(2)],mode=rnd(3)?'bank':'cash';
  const h=(l,k=rnd(l.length))=>l[k].id,x=[{type:'income',headId:h(book.heads.income)},{type:'income',headId:'i_grant_cur',source:'federal'},{type:'expense',headId:h(book.heads.expense),tds:Math.round(amount/50),activityCode:rnd(2)?'२.७.११.१':''},{type:'expense',headId:'e_furniture'},{type:'advance_issue',party:who[rnd(3)]},{type:'advance_settle',party:who[rnd(3)],lines:[{headId:'e_misc',amount:Math.round(amount/3)}],returned:100},{type:'deposit_in',party:who[rnd(3)]},{type:'deposit_out',party:who[rnd(3)],amount:Math.round(amount/4)},{type:'deposit_forfeit',party:who[rnd(3)],headId:'i_other',amount:Math.round(amount/9)},{type:'bank_transfer',bankId:'main',toBankId:'dep'},{type:'tds_pay',amount:Math.round(amount/60)}][kind];
  const name=x.party,k=(kind<6?'advances':'deposits')+name,cancelled=!rnd(20);if(kind===5){const have=left[k]??0,use=Math.min(have,Math.round(amount/3)+100);if(use<200)continue;x.returned=100;x.lines[0].amount=use-100;if(!cancelled)left[k]-=use}if([7,8].includes(kind)){const use=Math.min(left[k]??0,x.amount);if(use<100)continue;x.amount=use;if(!cancelled)left[k]-=use}if([4,6].includes(kind)&&!cancelled)left[k]=(left[k]??0)+amount;
  const v=normaliseVoucher({date,amount,bankId,mode,source:src,...x},{fyKey:fy,heads:book.heads,banks:book.banks});out.push({...v,id:'v'+(++no),no,status:cancelled?'cancelled':'active',cancelReason:'x',cleared:true,clearedTo:true})}
 return out;
}
const stock=cleanStock({items:[{id:'d',name:'डेस्क',unit:'थान',kind:'nonconsumable',openingQty:40000,openingRate:562500,bought:'2080-04-05'},{id:'p',name:'कागज',unit:'रिम',openingQty:5000,openingRate:50000}],moves:[{id:'m1',no:1,type:'in',itemId:'d',date:'2081-04-02',month:4,qty:30000,rate:565000,status:'active'}]});
let books=0;
for(let i=0;i<30;i++){
 const old=makeBook({cash:2e9+rnd(1e7),banks:{main:2e9+rnd(1e8),dep:2e9+rnd(1e7)},advances:[{party:'राम',amount:5e5,note:''}],deposits:[{party:'फर्म',amount:3e5,note:''}],tds:1e8}),oldV=makeVouchers(old,'2082-83',60+rnd(60)),bal=balances(old,oldV);
 // Carried forward as the page does it.
 const adv=advanceRegister(old,oldV).list,dep=depositRegister(old,oldV).list;if([bal.get('cash')??0,bal.get('bank:main')??0,bal.get('bank:dep')??0,-(bal.get('tds')??0),...adv.map(a=>a.balance),...dep.map(d=>d.balance)].some(n=>n<0))assert.fail('the sample year went below zero');
 const book=makeBook({cash:bal.get('cash')??0,banks:{main:bal.get('bank:main')??0,dep:bal.get('bank:dep')??0},advances:adv.filter(a=>a.balance).map(a=>({party:a.party,amount:a.balance})),deposits:dep.filter(a=>a.balance).map(a=>({party:a.party,amount:a.balance})),tds:-(bal.get('tds')??0)}),vouchers=makeVouchers(book,'2083-84',120),lastYear={book:old,vouchers:oldV};
 const statements={main:balances(book,vouchers).get('bank:main')??0,dep:balances(book,vouchers).get('bank:dep')??0},x={book,vouchers,stock,land:[],yearStart:'2083-04-01',lastYear},build=(id,o={})=>buildReport(id,{...x,period:'year',statements,...o});
 const list=accountChecks({...x,statements,build}),bad=list.filter(c=>c.state==='bad');assert.deepEqual(bad.map(c=>[c.name,c.pairs,c.items]),[]);assert.ok(list.length>=14);books++;
 // The social audit's money table is form 27 by source.
 const one=socialOne({...x,schoolYear:2083}),money=one.blocks.find(b=>b.h.startsWith('ज.')).table,b=balanceSheet(book,vouchers);assert.equal(m(money.foot[2]),b.income);assert.equal(m(money.foot[3]),b.expense);
 // Last year's column is last year's own statement.
 if(lastYear){const now=buildReport('npsas',{...x,period:'year'}),was=buildReport('npsas',{book:old,vouchers:oldV,period:'year',stock});for(const mark of ['क)','ख)','ग)','घ)','ङ)']){const at=t=>t.rows.find(r=>String(r[1]).startsWith(mark));assert.equal(m(at(now)[4]),m(at(was)[3]),mark)}}
 const act=buildReport('npsas_activity',{...x,period:'year'}).rows.filter(r=>r.total);assert.deepEqual(act.map(r=>m(r[3])),[b.income,b.expense]);
 // A figure that does not agree is caught.
 if(!i){const wrong=accountChecks({...x,statements:{...statements,main:statements.main+500},build:(id,o)=>{const t=build(id,{statements:{...statements,main:statements.main+500},...o});if(id==='income_year')t.foot[t.foot.length-1]={money:1};return t}});assert.deepEqual(wrong.filter(c=>c.state==='bad').map(c=>c.name),['वर्षभरको आम्दानी','बैंक हिसाब मिलान (फा. १६)'])}
}
assert.equal(books,30);
// Groups follow the code; a head without one goes to the last group of its kind.
assert.deepEqual([['13312','income'],['','income'],['15111','income']].map(([code,k])=>groupOf({code},k)),['३.१','३.२','३.३']);assert.deepEqual([['21111'],['22411'],['28142'],['25111']].map(([code])=>groupOf({code,kind:'recurrent'},'expense')),['४.१.१','४.१.२','४.१.५','४.१.५']);assert.deepEqual(['31112','31115','31122','31134','31159','31411',''].map(code=>groupOf({code,kind:'capital'},'expense')),['४.२.१','४.२.१','४.२.२','४.२.३','४.२.३','४.३.१','४.२.३']);
{ // The Institute's own example, bought 2080/4 and 2081/4, looked at in 2081/82: chairs 225000 at 25%, bike 150000 at 20%, a building paid in 2081/10.
 const r=assetRegister({stock,land:[{buildingCost:387000000,built:'2080-04-01',building:'भवन'},{landCost:5e7}],yearStart:'2081-04-01'}),chair=r.find(x=>x.name==='डेस्क');
 assert.deepEqual([chair.open,chair.left,chair.cost,chair.now,chair.before,chair.year],[22500000,16875000,16950000,33825000,5625000,8456250]);const house=r.find(x=>x.name==='भवन');assert.deepEqual([house.left,house.before],[367650000,19350000]);const land=r.find(x=>x.kind==='land');assert.deepEqual([land.year,land.net],[0,5e7]);
 for(const x of r){assert.equal(x.now,x.left+x.cost-x.out);assert.equal(x.all,x.before+x.year);assert.equal(x.net,x.now-x.year)}
 const late=assetRegister({stock:{items:[],moves:[]},land:[{buildingCost:5000000,built:'2081-10-01'}],yearStart:'2081-04-01'})[0];assert.deepEqual([late.cost,late.year],[5000000,125000]);
}
// Social audit: a hundred marks as the standard divides them; nothing counts before the committee gives it.
assert.deepEqual(SOCIAL_MARKS.map(g=>g[2].reduce((a,l)=>a+l[2],0)),[10,10,10,8,22,10,15,15]);const every=Object.fromEntries(SOCIAL_MARKS.flatMap(g=>g[2]).map(l=>['m_'+l[0],String(l[2])]));assert.deepEqual(socialScore(every),{got:100,full:100,left:0});assert.equal(socialScore({m_1a:'९'}).got,4);
const book=makeBook({cash:0,banks:{main:0,dep:0},advances:[],deposits:[],tds:0});book.school.audit=cleanAudit({beruju:[{id:'q1',year:'२०८२/०८३',detail:'बिल नभएको',amount:100000,settled:40000},{id:'q2',detail:'मिलेको',amount:500,settled:900},{detail:'',amount:0}],social:{g1_days:'२२५ दिन',p_q1_name:'क',bad_key$:'x'},text:{auditor:'लेखापरीक्षक क',payable:'तलब'}});
assert.deepEqual(berujuTotals(book.school.audit.beruju),{count:2,amount:100500,settled:40500,left:60000,percent:40.3});assert.deepEqual(Object.keys(book.school.audit.social),['g1_days','p_q1_name']);assert.deepEqual(cleanAccountBook(book).school.audit,book.school.audit);
assert.deepEqual(carryAudit(book.school.audit),{beruju:[book.school.audit.beruju[0]],text:{auditor:'लेखापरीक्षक क'},social:{p_q1_name:'क'}});assert.equal(carryAudit(undefined),null);assert.equal('audit' in cleanAccountBook(emptyAccountBook()).school,false);
const marks={8:{subjects:[{name:'Nepali',got:50,full:100},{name:'English',got:60,full:100},{name:'Science & Tech.',got:85,full:100},{name:'Social Studies',got:0,full:100}],got:195,full:400}};assert.deepEqual(coreAverage(marks),{classId:'8',percent:65});
const x={book,vouchers:[],stock,land:[],yearStart:'2083-04-01',schoolYear:2083,accountYears:2,fyLabel:'२०८३/०८४',facts:{students:[{class:'1',gender:'Female',dob:'2078-01-01'},{class:'1',gender:'M',dob:'2079-02-01'},{class:'2',gender:'M',dob:'२०७४/०५/०१'},{class:'LKG',gender:'F'},{class:'2'}],days:96,marks}},tips=suggestedMarks(x);
assert.deepEqual(Object.fromEntries(Object.entries(tips).map(([k,v])=>[k,v[0]])),{'5b':2,'5c':1,'5d':12,'6a':2});const c=classTable(x.facts.students,2083);assert.deepEqual([c[0].all,c[1].girls,c[1].under,c[1].over,c[2].over,c[2].unknown],[1,1,1,0,1,1]);
const docs=[socialOne(x),socialTwo(x),policyDoc(x),letterDoc(x)],keys=docs.map(d=>{const found=[];JSON.stringify(d,(k,v)=>{if(v&&typeof v==='object'&&v.k)found.push(v.k);return v});return found});for(const k of keys)assert.equal(new Set(k).size,k.length);for(const k of [...keys[0],...keys[1]])assert.match(k,/^[A-Za-z0-9_]{1,40}$/);assert.equal(new Set([...keys[0],...keys[1]]).size,keys[0].length+keys[1].length);
assert.equal(JSON.stringify(docs).match(/undefined|NaN/),null);assert.equal(docs[1].blocks[4].table.foot[3],'१००');
assert.deepEqual(subjectSum({components:[{key:'count'},{key:'obtained'}],draft:{entries:[{values:{count:10,obtained:30}},{isAbsent:true,values:null}]}}),{got:30,full:40});assert.deepEqual(subjectSum({components:[{key:'th',fullMarks:75},{key:'in',fullMarks:25}],draft:{entries:[{values:{th:40,in:20}}]}}),{got:60,full:100});
// Saving changes only what was typed; a list somebody else changed is refused.
{let doc={schoolId:'12345',fiscalYear:'2083-84',version:3,book:structuredClone(book)};const api={doc:()=>'r',serverTimestamp:()=>0,runTransaction:(_,f)=>f({get:async()=>({exists:()=>true,data:()=>doc}),set:(_,d)=>{doc=d}})},at={db:0,api,auth:{currentUser:{uid:'u'}},schoolId:'12345',fy:'2083-84'};
 const r=await saveAudit({...at,social:{g1_days:null,g2_days:'१९०'}});assert.equal(r.version,4);assert.deepEqual(doc.book.school.audit.social,{p_q1_name:'क',g2_days:'१९०'});assert.equal(doc.book.school.audit.beruju.length,2);assert.equal(doc.book.school.name,book.school.name);
 await assert.rejects(saveAudit({...at,beruju:[],was:[]}),{code:'smss/accounts-conflict'});await saveAudit({...at,beruju:[],was:book.school.audit.beruju});assert.equal(doc.book.school.audit.beruju,undefined)}
for(const id of AUDIT_PACKET.filter(id=>/^npsas|asset|beruju/.test(id))){const t=blankReport(id,book);for(const r of [...t.rows,...(t.foot?[t.foot]:[])]){assert.equal(r.length,t.headers.length,id);assert.ok(r.every(c=>typeof c!=='object'),id)}}
console.log('PASS year-end: 30 pairs of years, all statements agree; assets as in the model; findings, letter, policies and both social audit schedules');
