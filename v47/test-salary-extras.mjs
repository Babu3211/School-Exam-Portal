import {nepaliName} from './nepali-name.mjs';
import assert from 'node:assert/strict';
import {rankFromLevel,staffFromRegister,withNepaliNames,registerNames,syncStaff,salaryGaps,paidConflicts,paidRecord,nextPeriod,salaryVoucherPlan,postedParts,GOVERNMENT_SCALES_2083} from './salary-extras.mjs';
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
assert.deepEqual(rows.map(t=>[t.name,t.rank,t.scale,t.appType,t.included]),[['राम थापा','मा. शि. तृ.',48058,'स्थायी',true],['सीता राई','',0,'राहत',false],['गीता राई','',0,'करार',false],[nepaliName('Old One'),'प्रा. शि. तृ.',36192,'करार',false]]);
assert.deepEqual(rows.map(t=>t.incentive),[4805.8,0,0,0]);// permanent only, 10% of the scale without grade
assert.equal(staffFromRegister(reg,{schoolId:sid,existing:rows,scales:book.scales}).length,0);
assert.throws(()=>staffFromRegister([{schoolId:'22222222',name:'X'}],{schoolId:sid}));
assert.deepEqual([rows[1].nameEn,registerNames(reg[1]).made,registerNames(reg[0]).made],['Sita Rai',true,false]);
// Rows brought in before a Nepali name existed get it; a Nepali name the school wrote stays.
{
 const old=[{name:'Ram Thapa',nameEn:'Ram Thapa'},{name:'Sita Rai',nameEn:''},{name:'सिता राइ',nameEn:'Sita Rai'},{name:'Hari B.K.',nameEn:''},{name:'गीता राई',nameEn:''}].map(cleanStaff);
 const n=withNepaliNames(old,[{schoolId:sid,nameNepali:'राम थापामगर',nameEnglish:'Ram Thapa'},reg[1]]);
 assert.deepEqual(n.staff.map(t=>[t.name,t.nameEn]),[['राम थापामगर','Ram Thapa'],['सीता राई','Sita Rai'],['सिता राइ','Sita Rai'],['हरि वि.क.','Hari B.K.'],['गीता राई','']]);
 assert.deepEqual([n.changed,n.made],[3,['सीता राई','हरि वि.क.']]);
 assert.deepEqual(n.staff.map(({name,nameEn,...rest})=>rest),old.map(({name,nameEn,...rest})=>rest));// only names change
 assert.equal(withNepaliNames(n.staff,reg).staff[2].name,'सिता राइ');
 // A name corrected later in Staff replaces the one that was only made from the English.
 assert.equal(withNepaliNames([cleanStaff({name:'सीता राई',nameEn:'Sita Rai'})],[{nameNepali:'सिता राई',nameEnglish:'Sita Rai'}]).staff[0].name,'सिता राई');
}
// The salary list follows Teacher/Staff by itself, joined by the record's id.
{
 const people=[{...reg[0],id:'a'},{...reg[1],id:'b'},{...reg[2],id:'c'}],start=()=>{const b=emptyBook('२०८३/०८४');Object.assign(b.scales,GOVERNMENT_SCALES_2083);return b};
 const apply=(b,r)=>cleanBook({...b,staff:r.staff,settings:{...b.settings,staffSynced:true}});
 let b=start(),r=syncStaff(b,people,{schoolId:sid});assert.deepEqual(r.added.map(t=>[t.name,t.regId,t.included]),[['राम थापा','a',true],['सीता राई','b',false],['गीता राई','c',false]]);assert.deepEqual(r.made,['सीता राई']);
 b=apply(b,r);assert.equal(b.staff[0].regId,'a');assert.equal(syncStaff(b,people,{schoolId:sid}).changed,false);// nothing new: nothing to save
 // Pay details stay; a name corrected in Teacher/Staff follows and never makes a second row.
 b.staff[0].account='99';b.staff[0].name='राम थापा (स्थायी)';assert.equal(syncStaff(b,people,{schoolId:sid}).staff[0].name,'राम थापा (स्थायी)');
 r=syncStaff(b,[{...people[0],nameNepali:'रामु थापा',nameEnglish:'Ramu Thapa'},...people.slice(1)],{schoolId:sid});assert.deepEqual([r.staff.length,r.staff[0].name,r.staff[0].nameEn,r.staff[0].account],[3,'रामु थापा','Ramu Thapa','99']);
 // Taken out of the salary list: stays out. A namesake is shown but not paid until checked.
 r=syncStaff({...b,staff:b.staff.slice(1),settings:{...b.settings,removedStaff:['a']}},people,{schoolId:sid});assert.deepEqual([r.changed,r.staff.length],[false,2]);
 r=syncStaff(b,[...people,{...people[0],id:'d'}],{schoolId:sid});assert.deepEqual([r.added.length,r.added[0].included,r.check],[1,false,['राम थापा']]);
 r=syncStaff(b,[...people,{schoolId:sid,id:'e',nameNepali:'हरि राई',nameEnglish:'Hari Rai',levelCategory:'प्रा.वि. तृतीय',appointmentType:'permanent'}],{schoolId:sid});assert.deepEqual([r.added[0].included,r.check],[true,[]]);
 // A list made before this link: rows join by name, anyone unmatched waits for the Admin.
 b=start();b.staff=[cleanStaff({name:'Ram Thapa',account:'5',scale:1}),cleanStaff({name:'सीता कु. राई'})];
 r=syncStaff(b,people.slice(0,2).concat({...people[0],id:'f',nameNepali:'श्याम राई',nameEnglish:'Shyam Rai'}),{schoolId:sid});
 assert.deepEqual(r.staff.map(t=>[t.name,t.regId??'',t.included]),[['राम थापा','a',true],['सीता कु. राई','',true],['सीता राई','b',false],['श्याम राई','f',false]]);assert.equal(r.staff[0].account,'5');assert.equal(r.check.length,2);
 assert.throws(()=>syncStaff(b,[{...people[0],schoolId:'22222222'}],{schoolId:sid}));
}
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
// An advance written in English is still found after the salary list turned to Nepali.
assert.deepEqual(salaryVoucherPlan({...rec,rows:rec.rows.map(r=>r.adv?{...r,nameEn:'Sita Rai'}:r)},{date:'2083-06-30',bankId:'main',source:'local',heads:ab.heads,advances:adv.map(a=>({...a,party:'SITA RAI'}))}).missingAdvances,[]);
const vs=plan.map((x,i)=>({...normaliseVoucher(x.input,{fyKey:'2083-84',heads:ab.heads,banks:ab.banks}),no:i+1,status:'active'}));
const bank=vs.flatMap(journalLines).filter(l=>l.acct==='bank:main').reduce((a,l)=>a+l.cr-l.dr,0),P=n=>Math.round(n*100);
// Bank pays the net salary plus every fund deposit; tax stays payable.
assert.equal(bank,P(rec.totals.netPayable)+P(rec.totals.epfPeriod)+P(rec.totals.citPeriod)+P(rec.totals.insPeriod));
assert.equal(vs.reduce((a,v)=>a+v.tds,0),P(rec.totals.taxAmount));
assert.equal(postedParts(rec,vs).size,plan.length);assert.equal(postedParts({id:'pabc12'},vs).size,0);
{// The social security fund deposit has its own entry, and the bank still pays exactly net pay plus deposits.
 const b=cleanBook({...book,settings:{...book.settings,paid:[]},staff:[{name:'क',nameEn:'K',scale:20000,appType:'निजी स्रोत',mahangi:0,ssf:'Yes',ssfNo:'9'}]}),r=paidRecord(b,{date:'2083-06-30',id:'pssf01'}),x=salaryVoucherPlan(r,{date:'2083-06-30',bankId:'main',source:'local',heads:ab.heads}).plan;
 assert.ok(r.totals.ssfPeriod>0);assert.equal(x.find(e=>e.part==='ssf').input.amount,P(r.totals.ssfPeriod));assert.equal(x.reduce((a,e)=>a+e.input.amount-(e.input.tds||0),0),P(r.totals.netPayable)+P(r.totals.ssfPeriod));
 assert.equal(cleanBook({...b,settings:{...b.settings,paid:[r]}}).settings.paid[0].totals.ssfPeriod,r.totals.ssfPeriod);
}
vs[0].status='cancelled';assert.equal(postedParts(rec,vs).size,plan.length-1);
assert.deepEqual(salaryVoucherPlan(rec,{date:'2083-06-30',bankId:'main',source:'local',heads:ab.heads,advances:[]}).missingAdvances,['सीता राई']);
console.log('PASS salary vouchers balance to the bank payment and are never posted twice');

// Salary types: the table fills the staff row; standard rows can be refreshed without losing the school's own.
{
 const {withStandardScales,scaleGroups,staffFromType}=await import('./salary-extras.mjs');
 const {DEFAULT_SCALES,APPOINTMENT_TYPES,MAX_SCALES,SCALE_SOURCES}=await import('./salary-calc.mjs');
 for(const [k,v] of Object.entries(GOVERNMENT_SCALES_2083))assert.deepEqual([DEFAULT_SCALES[k].basic,DEFAULT_SCALES[k].gradeRate],[v.basic,v.gradeRate],k);
 for(const v of Object.values(DEFAULT_SCALES))assert(!v.appType||APPOINTMENT_TYPES.includes(v.appType),v.appType);
 assert.deepEqual(cleanBook(emptyBook()).scales,emptyBook().scales);
 assert.deepEqual(cleanBook({scales:{'मा. शि. प्र.':{basic:1,gradeRate:2}}}).scales,{'मा. शि. प्र.':{basic:1,gradeRate:2}});// older books unchanged
 const mine=withStandardScales({'मा. शि. प्र.':{basic:1,gradeRate:2},'मेरो':{basic:9,gradeRate:0},'नगरपालिका शिक्षक (कक्षा ६–८)':{basic:25000,gradeRate:0},'श्रेणीविहिन':{basic:27000,gradeRate:0}});
 assert.deepEqual([mine['मा. शि. प्र.'].basic,mine['मेरो'].basic,mine['नगरपालिका शिक्षक (कक्षा ६–८)'].basic,mine['श्रेणीविहिन'].basic],[62466,9,25000,27000]);
 assert.throws(()=>withStandardScales(Object.fromEntries(Array.from({length:MAX_SCALES},(_,i)=>['x'+i,{basic:1,gradeRate:0}]))),/१५०/);
 const sorted=Object.fromEntries(Object.entries(mine).sort((a,b)=>a[0]<b[0]?-1:1));assert.deepEqual(scaleGroups(sorted),scaleGroups(mine));
 assert.equal(scaleGroups(mine).flatMap(g=>g.rows).length,Object.keys(mine).length);assert.equal(scaleGroups(mine)[0].rows[0][0],'मा. शि. प्र.');
 const all=emptyBook().scales;assert.deepEqual([...new Set(scaleGroups(all).map(g=>g.source))],[...SCALE_SOURCES]);
 for(const k of SCALE_SOURCES)assert(scaleGroups(all,k).every(g=>g.source===k)&&scaleGroups(all,k).length);
 for(const k of Object.keys(all))assert(k.length<=60&&k===k.trim(),k);
 // Stored within the 40 rows the live Rules allow, and read back as one table.
 const {bookForStorage}=await import('./salary-book-store.mjs'),clean=cleanBook({...emptyBook(),scales:{...all,'मेरो प्रकार':{basic:9,gradeRate:0}}}),stored=bookForStorage(clean);
 assert.equal(Object.keys(stored.scales).length,40);assert.deepEqual(cleanBook(stored),clean);assert.equal('moreScales' in clean.settings,false);
 const head=staffFromType({post:'प्रधानाध्यापक',gradeCount:3,account:'1'},'मा. शि. द्वि.',DEFAULT_SCALES['मा. शि. द्वि.']);
 assert.deepEqual([head.post,head.gradeCount,head.scale,head.epfPercent,head.incentive,head.account],['प्रधानाध्यापक',3,53611,20,5361.1,'1']);
 const relief=staffFromType({incentive:3820.3},'राहत नि. मा. शि. तृ.',DEFAULT_SCALES['राहत नि. मा. शि. तृ.']);assert.deepEqual([relief.incentive,relief.mahangi],[0,5000]);
 for(const [k,v] of Object.entries(DEFAULT_SCALES))assert.equal((v.incentivePct??0)>0,v.appType==='स्थायी',k);
 const {incentivePct}=await import('./salary-extras.mjs');
 assert.deepEqual([incentivePct(all,'प्रा. शि. तृ.','स्थायी'),incentivePct(all,'प्रा. शि. तृ.','राहत'),incentivePct({'प्रा. शि. तृ.':{basic:1,gradeRate:1}},'प्रा. शि. तृ.','राहत'),incentivePct({x:{appType:'राहत',incentivePct:5}},'x','राहत')],[10,0,0,5]);
 const helper=staffFromType({gradeCount:3,mahangi:5000},'विद्यालय सहयोगी',DEFAULT_SCALES['विद्यालय सहयोगी']);
 assert.deepEqual([helper.post,helper.gradeCount,helper.scale,helper.mahangi,helper.epfPercent],['कार्यालय सहयोगी',0,15000,0,0]);
 console.log('PASS salary types fill the staff row; standard rates refresh without losing school rows');
}
