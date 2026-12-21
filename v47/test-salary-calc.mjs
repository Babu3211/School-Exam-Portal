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
let cases=0;
for(let i=0;i<5000;i++){
 const t={scale:pick([0,26000,36199,38203,48058,53610,61830,30000,30001]),gradeCount:Math.floor(rnd()*12),gradeRate:pick([0,867,1206,1273,1602,1787,2061]),
  appType:pick(['स्थायी','अस्थायी','अस्थायी (करार)','करार',' स्थायी ']),bima:pick(['Yes','No',true]),
  gender:pick(['पुरुष','महिला','महिला (छुट बाहेक)']),epfPercent:pick([0,10,20,33]),citVal:pick([0,5,10,50,51,1500,3000]),
  citType:pick([undefined,'percent','amount']),incentive:pick([0,500,4806.6]),ht:pick([0,1000,3000]),local:pick([0,2000]),
  mahangi:pick([undefined,0,5000,2000]),advanceDed:pick([0,0,1000,2500.5]),partialDays:pick([undefined,30,30,15,1,29])};
 const months=pick([1,2,3,4,6,12]),fest=pick(['festival','dress','no']),dress=pick([5000,7000]);
 const a=ref({...t},months,fest,dress),b=calculateSalary({...t},{months,festivalOption:fest,dressAmount:dress});
 for(const k of keys)assert.equal(b[k],a[k],k+' differs for '+JSON.stringify({t,months,fest}));
 cases++;
}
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
