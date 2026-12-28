// Offline: V47 salary formulas must equal the earlier school salary system exactly.
import assert from 'node:assert/strict';
import {bookFromBackup,backupJson,staffFromExcelRows,SALARY_EXCEL_HEADERS,staffExcelRow,cleanBook,fiscalYearKey,fiscalYearLabel} from './salary-book-store.mjs';
import {calculateSalary,calculateBook,periodMonths,periodText,periodEndDate,nepaliWords,amountInNepaliWords,epfSplit} from './salary-calc.mjs';
const window={};
// ---- Reference: earlier system's calculateTeacherSalary, copied verbatim ----
window.calculateTeacherSalary = function(t, periodMonths, festivalOption, dressAmount) {
  periodMonths = periodMonths || 3;
  festivalOption = festivalOption || 'festival';
  dressAmount = dressAmount || 5000;
  
  var gradeCount = Number(t.gradeCount) || 0;
  var gradeRate = Number(t.gradeRate) || 0;
  var scale = Number(t.scale) || 0;
  var gradeAmount = Math.round(gradeCount * gradeRate);
  var gradeInclusiveBasic = Math.round(scale + gradeAmount);
  var isPermanent = (t.appType || '').trim() === 'स्थायी';
  var hasBima = (t.bima === 'Yes' || t.bima === true) && t.scale > 30000;
  var daysWorked = Number(t.partialDays !== undefined ? t.partialDays : 30);
  var daysRatio = daysWorked / 30;
  var epfAdd = isPermanent ? Math.round(gradeInclusiveBasic * 0.10 * 100) / 100 : 0;
  var insAdd = hasBima ? 400.00 : 0;
  var incAdd = Number(t.incentive || 0);
  var ht = Number(t.ht || 0);
  var mahangi = Number(t.mahangi !== undefined ? t.mahangi : 5000);
  var local = Number(t.local || 0);
  var monthlyGrossRaw = Math.round((gradeInclusiveBasic + epfAdd + insAdd + incAdd + ht + mahangi + local) * 100) / 100;
  var monthlyGross = Math.round((monthlyGrossRaw * daysRatio) * 100) / 100;
  
  var epfDedMonthlyRaw = 0;
  var epfPercent = Number(t.epfPercent) || 0;
  if (epfPercent > 0) epfDedMonthlyRaw = Math.round((gradeInclusiveBasic * (epfPercent / 100)) * 100) / 100;
  var epfDedMonthly = Math.round((epfDedMonthlyRaw * daysRatio) * 100) / 100;
  
  var citDedMonthlyRaw = 0;
  var citVal = Number(t.citVal) || 0;
  var citType = t.citType || (citVal > 50 ? 'amount' : 'percent');
  if (citType === 'percent' && citVal > 0) citDedMonthlyRaw = Math.round((gradeInclusiveBasic * (citVal / 100)) * 100) / 100;
  else citDedMonthlyRaw = citVal;
  var citDedMonthly = Math.round((citDedMonthlyRaw * daysRatio) * 100) / 100;
  
  var insDedMonthlyRaw = hasBima ? 800.00 : 0;
  var insDedMonthly = Math.round((insDedMonthlyRaw * daysRatio) * 100) / 100;
  var periodTotalDed = Math.round(((epfDedMonthly + citDedMonthly + insDedMonthly) * periodMonths) * 100) / 100;
  
  var festivalAllowance = 0;
  if (festivalOption === 'festival') festivalAllowance = Math.round((gradeInclusiveBasic * daysRatio) * 100) / 100;
  else if (festivalOption === 'dress') festivalAllowance = dressAmount;
  
  var advanceDed = Number(t.advanceDed || 0);
  var taxableGross = Math.round(((monthlyGross * periodMonths + festivalAllowance) - periodTotalDed) * 100) / 100;
  var isFemaleWithExemption = (t.gender === 'महिला' && t.gender !== 'महिला (छुट बाहेक)');
  var taxRate = isFemaleWithExemption ? 0.0090 : 0.0100;
  var taxAmount = Math.round((taxableGross * taxRate) * 100) / 100;
  var netPayable = Math.round((taxableGross - taxAmount - advanceDed) * 100) / 100;
  
  var result = {};
  for (var k in t) result[k] = t[k];
  result.gradeAmount = gradeAmount;
  result.gradeInclusiveBasic = gradeInclusiveBasic;
  result.epfAdd = epfAdd;
  result.insAdd = insAdd;
  result.incAdd = incAdd;
  result.mahangi = mahangi;
  result.ht = ht;
  result.local = local;
  result.incentive = incAdd;
  result.monthlyGross = monthlyGross;
  result.epfDedMonthly = epfDedMonthly;
  result.citDedMonthly = citDedMonthly;
  result.insDedMonthly = insDedMonthly;
  result.periodTotalDed = periodTotalDed;
  result.festivalAllowance = festivalAllowance;
  result.taxableGross = taxableGross;
  result.taxAmount = taxAmount;
  result.advanceDed = advanceDed;
  result.netPayable = netPayable;
  result.daysWorked = daysWorked;
  result.hasBima = hasBima;
  return result;
};

// ---- end reference ----
const ref=window.calculateTeacherSalary;
let seed=7;const rnd=()=>(seed=(seed*1103515245+12345)%2147483648)/2147483648;
const pick=a=>a[Math.floor(rnd()*a.length)];
const keys=['gradeAmount','gradeInclusiveBasic','epfAdd','insAdd','incAdd','mahangi','ht','local','incentive','monthlyGross','epfDedMonthly','citDedMonthly','insDedMonthly','periodTotalDed','festivalAllowance','taxableGross','taxAmount','advanceDed','netPayable','daysWorked','hasBima'];
let cases=0,higher=0;
for(let i=0;i<5000;i++){
 const t={scale:pick([0,26000,36199,38203,48058,53610,61830,30000,30001]),gradeCount:Math.floor(rnd()*12),gradeRate:pick([0,867,1206,1273,1602,1787,2061]),
  appType:pick(['स्थायी','अस्थायी','अस्थायी (करार)','करार',' स्थायी ']),bima:pick(['Yes','No',true]),
  gender:pick(['पुरुष','महिला','महिला (छुट बाहेक)']),epfPercent:pick([0,10,20,33]),citVal:pick([0,5,10,50,51,1500,3000]),
  citType:pick([undefined,'percent','amount']),incentive:pick([0,500,4806.6]),ht:pick([0,1000,3000]),local:pick([0,2000]),
  mahangi:pick([undefined,0,5000,2000]),advanceDed:pick([0,0,1000,2500.5]),partialDays:pick([undefined,30,30,15,1,29])};
 const months=pick([1,2,3,4,6,12]),fest=pick(['festival','dress','no']),dress=pick([5000,7000]);
 const a=ref({...t},months,fest,dress),b=calculateSalary({...t},{months,festivalOption:fest,dressAmount:dress});
 // Changed on purpose, 2083-09-13: insurance for every permanent teacher, and the year's tax slabs instead of a flat 1%.
 if(t.appType.trim()==='स्थायी'&&t.scale<=30000&&t.bima!=='No'){assert.equal(b.insDedMonthly,Math.round(800*(t.partialDays??30)/30*100)/100);continue}
 const flat=b.year.taxable<=1000000&&(b.taxRate===.01||b.taxRate===.009);if(!flat)higher++;
 for(const k of keys)if(flat||!['taxAmount','netPayable'].includes(k))assert.equal(b[k],a[k],k+' differs for '+JSON.stringify({t,months,fest}));
 cases++;
}
assert.ok(cases>4000&&higher>100&&higher<cases/2,'flat '+cases+', higher '+higher);
assert.equal(periodMonths(4,6),3);assert.equal(periodMonths(10,3),6);assert.equal(periodMonths(5,5),1);assert.equal(periodMonths(1,12),12);
assert.equal(periodText(4,6),'साउन देखि असोज सम्म');assert.equal(periodText(7,7),'कात्तिक महिना');
assert.equal(periodEndDate('२०८३/०८४',6),'२०८३.06.30');
assert.equal(nepaliWords(0),'शून्य');assert.equal(nepaliWords(99),'उनन्सय');assert.equal(nepaliWords(100),'एक सय');
assert.equal(nepaliWords(1234567),'बाह्र लाख चौंतीस हजार पाँच सय सतसट्ठी');
assert.equal(nepaliWords(6555604),'पैंसट्ठी लाख पचपन्न हजार छ सय चार');
assert.equal(nepaliWords(123456789),'बाह्र करोड चौंतीस लाख छपन्न हजार सात सय उनान्नब्बे');
assert.equal(amountInNepaliWords(6555604.56),'रुपैयाँ पैंसट्ठी लाख पचपन्न हजार छ सय चार र पैसा छपन्न मात्र');
assert.equal(amountInNepaliWords(1000),'रुपैयाँ एक हजार मात्र');
assert.deepEqual(epfSplit(10721.5),{total:10721.5,employee:5360.75,employer:5360.75});
assert.deepEqual(epfSplit(0.03),{total:0.03,employee:0.02,employer:0.01});
const book={settings:{fromMonth:4,toMonth:6,festivalOption:'festival',dressAmount:5000},staff:[{scale:48058,gradeCount:2,gradeRate:1602,appType:'स्थायी',epfPercent:20,gender:'महिला'},{scale:26000,included:false}]};
const c=calculateBook(book);assert.equal(c.months,3);assert.equal(c.totals.count,1);assert.equal(c.totals.netPayable,c.rows[0].netPayable);
// Earlier system's JSON backup (appData) imports without retyping; totals stay identical.
const old={version:'x',schoolData:{name:'श्री नमुना मा.वि.',nameEn:'Namuna',address:'धादिङ',bankName:'बैंक',bankBranch:'शाखा',bankAddress:'ठेगाना',patraSankhya:'२०८३/०८४',chalanNumber:'5',logoData:'data:image/png;base64,AAAA',teachers:[
 {id:1717000000001,name:'राम',nameEn:'RAM',rank:'मा. शि. प्र.',post:'शिक्षक',gender:'पुरुष',appType:'स्थायी',scale:61830,gradeCount:'4',gradeRate:2061,bima:'Yes',epfPercent:10,citVal:1500,citType:'amount',mahangi:5000,ht:3000,advanceDed:500,partialDays:25,account:'011'},
 {id:1717000000002,name:'सीता',gender:'महिला',appType:'अस्थायी (करार)',scale:53610,gradeCount:0,gradeRate:1787,bima:'No',epfPercent:0,citVal:5}]},
 salarySettingsData:{'मा. शि. प्र.':{basic:61830,gradeRate:2061},'अन्य':{basic:0,gradeRate:0}},settings:{fiscalYear:'२०८३/०८४',fromMonth:'4',toMonth:'6',festivalOption:'dress',dressAmount:7000}};
const imported=bookFromBackup(JSON.stringify(old));
assert.equal(imported.staff.length,2);assert.equal(imported.staff[0].id,'st_1717000000001');assert.equal(imported.bank.bankName,'बैंक');assert.equal(imported.school.name,'श्री नमुना मा.वि.');
assert.equal(imported.settings.festivalOption,'dress');assert.equal(imported.settings.fromMonth,4);assert.ok(!('अन्य' in imported.scales));
for(const [i,t] of old.schoolData.teachers.entries())assert.equal(calculateSalary(imported.staff[i],{months:3,festivalOption:'dress',dressAmount:7000}).netPayable,ref({...t},3,'dress',7000).netPayable);
assert.deepEqual(bookFromBackup(backupJson(imported,'300160003')),imported);
assert.throws(()=>bookFromBackup('{"a":1}'),/चिनिएन/);
// Same 26-column Teacher_Master Excel as the earlier system.
assert.equal(SALARY_EXCEL_HEADERS.length,26);
const rows=[[...SALARY_EXCEL_HEADERS],["बिना लामा","BINA LAMA","M.BS","मा. शि. द्वि.","शिक्षक","महिला","अस्थायी (करार)","2080","","","","53610","0","1787","No","","5000","0","0","0","64286498","10","","0","306601407","111017"],Array(26).fill('')];
const xs=staffFromExcelRows(rows);assert.equal(xs.length,1);assert.equal(xs[0].scale,53610);assert.equal(xs[0].epfPercent,10);assert.equal(xs[0].account,'111017');
assert.equal(staffExcelRow(xs[0]).length,26);assert.deepEqual(staffFromExcelRows([SALARY_EXCEL_HEADERS,staffExcelRow(xs[0])]).map(({id,...t})=>t),xs.map(({id,...t})=>t));
assert.equal(fiscalYearKey('२०८३/०८४'),'2083-84');assert.equal(fiscalYearKey('2099/100'),'2099-00');assert.throws(()=>fiscalYearKey('2083/85'));assert.equal(fiscalYearLabel('2083-84'),'२०८३/०८४');
assert.throws(()=>cleanBook({staff:Array(201).fill({name:'x'})}),/२००/);
console.log('PASS earlier-system backup and 26-column Excel import, V47 backup round trip');
console.log('V47 salary formulas equal the earlier system for '+cases+' random cases; period, Nepali words and EPF split passed.');

// The year's tax, against the Inland Revenue Department's table for 2083/84 and by hand.
{
 const {yearTax}=await import('./salary-calc.mjs');const tax=(income,o={})=>yearTax({income,...o});
 for(const [income,due] of [[0,0],[1000000,10000],[1500000,60000],[2500000,260000],[4000000,665000],[6000000,1245000]])assert.equal(tax(income).tax,due);
 assert.equal(tax(6000000,{noSst:true}).tax,1235000);assert.equal(tax(1500000,{female:true}).tax,54000);
 // Retirement contributions: the lowest of what was paid, Rs 5 lakh and a third of the income; life insurance up to Rs 40,000.
 assert.equal(tax(1200000,{retirement:300000}).taxable,900000);assert.equal(tax(900000,{retirement:400000}).taxable,600000);assert.equal(tax(3000000,{retirement:800000}).taxable,2500000);assert.equal(tax(900000,{insurance:60000,otherRelief:10000}).taxable,850000);
 // A first class secondary teacher with 8 grades: 62,466 + 16,656 = 79,122 basic.
 const t={scale:62466,gradeCount:8,gradeRate:2082,appType:'स्थायी',bima:'Yes',epfPercent:20,mahangi:5000,incentive:6246.6,gender:'पुरुष'},c=calculateSalary(t,{months:1,festivalOption:'no'});
 const income=(79122+7912.2+400+5000+6246.6)*12+79122+5000,taxable=income-15824.4*12-9600,due=10000+(taxable-1000000)*.1;
 assert.equal(c.year.taxable,Math.round(taxable*100)/100);assert.equal(c.year.tax,Math.round(due*100)/100);
 assert.ok(Math.abs(c.taxAmount-due*c.taxableGross/taxable)<.02);
 // Twelve months with one festival and one dress allowance add up to the year's tax.
 const all=calculateSalary(t,{months:10,festivalOption:'no'}).taxAmount+calculateSalary(t,{months:1,festivalOption:'festival'}).taxAmount+calculateSalary(t,{months:1,festivalOption:'dress'}).taxAmount;assert.ok(Math.abs(all-due)<.05,all+' '+due);
 // Social security fund: 20% added, 31% deposited, no 1% tax; contributory pension: no 1% tax either.
 const s=calculateSalary({scale:20000,appType:'निजी स्रोत',mahangi:0,ssf:'Yes'},{months:2,festivalOption:'no'});assert.deepEqual([s.monthlyGross,s.ssfDedMonthly,s.ssfPeriod,s.taxAmount,s.netPayable],[24000,6200,12400,0,35600]);
 assert.equal(calculateSalary({...t,scale:38203,noSst:'Yes'}).taxAmount,0);
 const {cleanStaff}=await import('./salary-book-store.mjs');const kept=cleanStaff({name:'क',ssf:'Yes',ssfNo:'१२',noSst:'Yes',taxFree:'५०००'});assert.deepEqual([kept.ssf,kept.ssfNo,kept.noSst,kept.taxFree],['Yes','१२','Yes',5000]);assert.deepEqual(cleanStaff(kept),kept);assert.equal('ssf' in cleanStaff({name:'क',ssf:'',noSst:'',taxFree:''}),false);
 // After a promotion the whole year counts, month by month, and every period uses the same rate.
 const book=(from,to)=>calculateBook({settings:{fromMonth:from,toMonth:to,festivalOption:'no',dressAmount:5000},staff:[{...t,rateHistory:[{month:9,day:16,rank:'क',scale:53611,gradeCount:8,gradeRate:1787,incentive:5361.1}]}]}).rows[0];
 assert.equal(book(4,4).taxRate,book(10,3).taxRate);assert.ok(book(4,4).year.taxable<c.year.taxable&&book(4,4).taxRate<c.taxRate);
 console.log('PASS tax of the year: slabs, limits, women, social security fund, promotion');
}

// Promotion inside a month: old rate up to the day before, new rate from that day, 30-day months.
{
 const {rateTimeline,withRateTimeline,monthRates}=await import('./salary-calc.mjs');
 const {cleanStaff}=await import('./salary-book-store.mjs');
 const old={rank:'प्रा. शि. तृ.',scale:36192,gradeCount:2,gradeRate:1206,incentive:3619.2},now={rank:'प्रा. शि. द्वि.',scale:38203,gradeCount:0,gradeRate:1273,incentive:3820.3};
 const base={name:'क',appType:'स्थायी',gender:'पुरुष',bima:'Yes',epfPercent:20,citVal:1500,citType:'amount',mahangi:5000};
 const settings=(fromMonth,toMonth,festivalOption='no')=>({fromMonth,toMonth,festivalOption,dressAmount:5000}),run=(t,...s)=>calculateBook({settings:settings(...s),staff:[t]}).rows[0];
 const r=n=>Math.round(n*100)/100,promoted=(...dates)=>cleanStaff(withRateTimeline({...base,...old},{start:old,changes:dates.map(([month,day,x=now])=>({month,day,...x}))}));
 const t=promoted([5,6]);
 assert.deepEqual([t.rank,t.scale,t.rateHistory.length,t.rateHistory[0].scale],[now.rank,38203,1,36192]);
 assert.deepEqual(monthRates(t,4).map(p=>[p.days,p.rate.scale]),[[30,36192]]);
 assert.deepEqual(monthRates(t,5).map(p=>[p.days,p.rate.scale]),[[5,36192],[25,38203]]);
 assert.deepEqual(monthRates(t,3).map(p=>[p.days,p.rate.scale]),[[30,38203]]);// Asar is the end of the fiscal year
 const one=run(t,5,5);
 assert.equal(r(one.gradeInclusiveBasic),r((36192+2412)*5/30+38203*25/30));
 assert.equal(one.epfPeriod,r(((36192+2412)*5/30+38203*25/30)*0.2));
 assert.equal(one.citPeriod,1500);assert.equal(one.insPeriod,800);
 // A whole month at one rate, before or after, equals the ordinary calculation.
 const plain=(x,...s)=>run(cleanStaff({...base,...x}),...s);
 for(const [m,x] of [[4,old],[6,now]])for(const k of ['monthlyGross','periodTotalDed','taxableGross','taxAmount','netPayable','rank'])assert.equal(run(t,m,m)[k],plain(x,m,m)[k],m+k);
 // The period is the sum of its months; festival allowance follows the rate at the end of the period.
 const three=run(t,4,6),sum=[4,5,6].reduce((a,m)=>a+run(t,m,m).taxableGross,0);
 assert.equal(three.taxableGross,r(sum));assert.equal(run(t,4,6,'festival').festivalAllowance,38203);
 assert.deepEqual(three.rateSplit.segments.map(s=>[s.days,s.from.month,s.from.day]),[[35,4,1],[55,5,6]]);
 for(let day=1;day<=32;day++)for(const [from,to] of [[5,5],[4,6],[10,3]]){const x=run(promoted([5,day]),from,to);assert.equal(x.citPeriod,1500*periodMonths(from,to));assert.equal(x.netPayable,r(x.taxableGross-x.taxAmount));assert.equal((x.rateSplit?.segments??[{days:30*periodMonths(from,to)}]).reduce((a,s)=>a+s.days,0),30*periodMonths(from,to))}
 assert.equal(run(promoted([5,1]),5,5).netPayable,plain(now,5,5).netPayable);
 // Two changes in one month, days worked and round trip.
 const third={rank:'प्रा. शि. प्र.',scale:48058,gradeCount:0,gradeRate:1602,incentive:0},two=promoted([5,21,third],[5,6]);
 assert.deepEqual(monthRates(two,5).map(p=>[p.days,p.rate.scale]),[[5,36192],[15,38203],[10,48058]]);
 assert.equal(run({...t,partialDays:15},5,5).citPeriod,750);
 assert.deepEqual(withRateTimeline(t,rateTimeline(t)),t);assert.deepEqual(cleanStaff(t),t);
 assert.equal('rateHistory' in withRateTimeline(t,{start:old,changes:[]}),false);assert.equal(withRateTimeline(t,{start:old,changes:[]}).scale,36192);
 assert.equal('rateHistory' in cleanStaff(base),false);
 assert.throws(()=>promoted([5,6],[5,6]),/एउटै मिति/);
 console.log('PASS promotion inside a month: split by date, exact month sums, unchanged pay before and after');
}
