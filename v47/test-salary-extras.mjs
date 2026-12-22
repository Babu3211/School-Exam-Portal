import assert from 'node:assert/strict';
import {rankFromLevel,staffFromRegister,salaryGaps,paidConflicts,paidRecord,nextPeriod,salaryVoucherPlan,postedParts,GOVERNMENT_SCALES_2083} from './salary-extras.mjs';
import {emptyBook,cleanBook,cleanStaff,backupJson,bookFromBackup} from './salary-book-store.mjs';
import {calculateBook,periodEndDate} from './salary-calc.mjs';
import {emptyAccountBook} from './accounts-store.mjs';
import {normaliseVoucher,journalLines,advanceRegister} from './accounts-core.mjs';

for(const [text,want] of [['मा.वि. तृतीय','मा. शि. तृ.'],['माध्यमिक द्वितीय श्रेणी','मा. शि. द्वि.'],['नि.मा.वि. द्वितीय','नि. मा. शि. द्वि.'],['निम्न माध्यमिक तृतीय','नि. मा. शि. तृ.'],['प्राथमिक तृतीय','प्रा. शि. तृ.'],['प्रा.वि. प्रथम','प्रा. शि. प्र.'],['Lower Secondary Third','नि. मा. शि. तृ.'],['Secondary First','मा. शि. प्र.'],['Primary 2nd','प्रा. शि. द्वि.'],['माध्यमिक',''],['Teacher',''],['प्रधानाध्यापक',''],['',''],[undefined,'']])assert.equal(rankFromLevel(text),want,String(text));
for(const k of Object.keys(GOVERNMENT_SCALES_2083))assert.equal(rankFromLevel(k),k);
assert.equal(periodEndDate('२०८३/०८४',3),'२०८४.03.30');assert.equal(periodEndDate('2083/084',1),'2084.01.30');assert.equal(periodEndDate('२०८३/०८४',4),'२०८३.04.30');
console.log('PASS level names and Baishakh–Asar year');

const sid='11111111',reg=[
 {schoolId:sid,nameNepali:'राम थापा',nameEnglish:'Ram Thapa',levelCategory:'मा.वि. तृतीय',appointmentType:'permanent',status:'कार्यरत'},
 {schoolId:sid,name:'Sita Rai',nameNepali:'',nameEnglish:'Sita Rai',levelCategory:'Teacher',appointmentType:'relief'},
 {schoolId:sid,name:'गीता राई',position:'',appointmentType:'officeHelper'},{schoolId:sid,name:'Old One',role:'Primary Third',status:'अवकाश'},{schoolId:sid,nameNepali:'राम  थापा'}];
const book=emptyBook('२०८३/०८४');Object.assign(book.scales,GOVERNMENT_SCALES_2083);
const rows=staffFromRegister(reg,{schoolId:sid,existing:[],scales:book.scales});
assert.deepEqual(rows.map(t=>[t.name,t.rank,t.scale,t.appType,t.included]),[['राम थापा','मा. शि. तृ.',48058,'स्थायी',true],['Sita Rai','',0,'राहत',false],['गीता राई','',0,'करार',false],['Old One','प्रा. शि. तृ.',36192,'करार',false]]);
assert.equal(staffFromRegister(reg,{schoolId:sid,existing:rows,scales:book.scales}).length,0);
assert.throws(()=>staffFromRegister([{schoolId:'22222222',name:'X'}],{schoolId:sid}));
console.log('PASS school staff import: no duplicates, unknown pay stays 0 and out of the payment');

book.staff=[rows[0],cleanStaff({name:'सीता राई',rank:'प्रा. शि. तृ.',scale:36192,mahangi:5000,advanceDed:2000,account:'1',pan:'2',citVal:3,citNo:'9'})];
Object.assign(book.settings,{fromMonth:4,toMonth:6,festivalOption:'festival'});
const gaps=salaryGaps(book);assert(gaps.rows[0].missing.includes('PAN')&&gaps.rows[0].missing.includes('खाता नं.'));assert(gaps.school.includes('बैंकको नाम'));
const rec=paidRecord(book,{date:'२०८३-०६-३०',id:'pabc123'}),T=calculateBook(book).totals;
assert.equal(rec.totals.netPayable,T.netPayable);
book.settings.paid=[rec];let saved=cleanBook(book);assert.deepEqual(saved.settings.paid,[{...rec,cancelReason:''}]);
assert.deepEqual(bookFromBackup(JSON.parse(backupJson(saved,sid))).book?.settings?.paid??saved.settings.paid,saved.settings.paid);
assert.equal(paidConflicts(saved).length,2);
const next=nextPeriod(saved);assert.deepEqual([next.settings.fromMonth,next.settings.toMonth,next.settings.festivalOption,next.staff[1].advanceDed],[7,9,'no',0]);assert.deepEqual(paidConflicts(next),[]);
next.settings.festivalOption='festival';assert.equal(paidConflicts(next).length,1);
let q=next;for(const want of [[10,12],[1,3]]){q=nextPeriod(q);assert.deepEqual([q.settings.fromMonth,q.settings.toMonth],want)}assert.throws(()=>nextPeriod(q));
rec.status='cancelled';assert.deepEqual(paidConflicts({...book,settings:{...book.settings,paid:[rec]}}),[]);rec.status='paid';
assert.throws(()=>paidRecord({...book,staff:[{...book.staff[0],scale:0}]},{date:'x',id:'pabcd'}));
console.log('PASS paid periods are kept, double payment and double festival allowance are reported');

const ab=emptyAccountBook();ab.opening.advances=[{party:'सीता राई',amount:500000,note:''}];
const adv=advanceRegister(ab,[]).list,{plan,missingAdvances}=salaryVoucherPlan(rec,{date:'2083-06-30',bankId:'main',source:'local',heads:ab.heads,advances:adv});
assert.deepEqual(missingAdvances,[]);
const vs=plan.map((x,i)=>({...normaliseVoucher(x.input,{fyKey:'2083-84',heads:ab.heads,banks:ab.banks}),no:i+1,status:'active'}));
const bank=vs.flatMap(journalLines).filter(l=>l.acct==='bank:main').reduce((a,l)=>a+l.cr-l.dr,0),P=n=>Math.round(n*100);
// Bank pays the net salary plus every fund deposit; tax stays payable.
assert.equal(bank,P(rec.totals.netPayable)+P(rec.totals.epfPeriod)+P(rec.totals.citPeriod)+P(rec.totals.insPeriod));
assert.equal(vs.reduce((a,v)=>a+v.tds,0),P(rec.totals.taxAmount));
assert.equal(postedParts(rec,vs).size,plan.length);assert.equal(postedParts({id:'pabc12'},vs).size,0);
vs[0].status='cancelled';assert.equal(postedParts(rec,vs).size,plan.length-1);
assert.deepEqual(salaryVoucherPlan(rec,{date:'2083-06-30',bankId:'main',source:'local',heads:ab.heads,advances:[]}).missingAdvances,['सीता राई']);
console.log('PASS salary vouchers balance to the bank payment and are never posted twice');
