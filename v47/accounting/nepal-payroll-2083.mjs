// FY 2083/84 teacher payroll reference and configurable policy preview.
// Source: MoF circular 2083-04-20, cabinet 2083-04-06, effective 2083-04-01.
// Annex 7 visually checked in the signed circular PDF mirrored by Synergy FM.
// No automatic statutory eligibility, live activation, remittance or payment.
import {previewPayroll} from './payroll-preview.mjs';
export const NEPAL_PAYROLL_2083_SOURCE=Object.freeze({
 fiscalYear:'2083/84',effectiveMonth:'2083-04',circularDate:'2083-04-20',
 officialUrl:'https://mof.gov.np/content/1789/salary-of-/',
 mirrorArticle:'https://synergyfm.com.np/news-details/18459/2026-08-06',
 annex:'7',pdfPage:11,incentiveBasisPoints:1000,
 taxSource:'https://ird.gov.np/content/13609/',
 educationSource:'https://cehrd.gov.np/content/15834/program-implementation-procedures-for-the-year-2083-84/'
});
export const TEACHER_SCALE_2083=Object.freeze([
 ['secondary-1','माध्यमिक प्रथम',62466,6,2082,74958],
 ['secondary-2','माध्यमिक द्वितीय',53611,8,1787,67907],
 ['secondary-3','माध्यमिक तृतीय',48058,8,1602,60874],
 ['lower-secondary-1','निम्न माध्यमिक प्रथम',50448,8,1682,63904],
 ['lower-secondary-2','निम्न माध्यमिक द्वितीय',48058,8,1602,60874],
 ['lower-secondary-3','निम्न माध्यमिक तृतीय',38203,8,1273,48387],
 ['primary-1','प्राथमिक एसएलसी उत्तीर्ण प्रथम',48058,8,1602,60874],
 ['primary-2','प्राथमिक एसएलसी उत्तीर्ण द्वितीय',38203,8,1273,48387],
 ['primary-3','प्राथमिक एसएलसी उत्तीर्ण तृतीय',36192,6,1206,43428],
 ['primary-legacy-2','प्राथमिक दुई विषयसम्म एसएलसी अनुत्तीर्ण',30373,6,1012,36445],
 ['primary-legacy-more','प्राथमिक दुई विषयभन्दा बढी एसएलसी अनुत्तीर्ण',28690,6,956,34426]
].map(([id,name,base,maxGrades,grade,max])=>Object.freeze({id,name,basePaisa:base*100,maxGrades,gradePaisa:grade*100,maxPaisa:max*100})));
// Accept the abbreviated designations used by the reference school salary
// system, but only where the tier and class are explicitly identified.
const scaleAliases=[
 ['secondary-1','मा. शि. प्र.','माध्यमिक प्रथम श्रेणी','Secondary First'],
 ['secondary-2','मा. शि. द्वि.','माध्यमिक द्वितीय श्रेणी','Secondary Second'],
 ['secondary-3','मा. शि. त्र.','माध्यमिक तृतीय श्रेणी','Secondary Third'],
 ['lower-secondary-1','नि. मा. शि. प्र.','निम्न माध्यमिक प्रथम श्रेणी','Lower Secondary First'],
 ['lower-secondary-2','नि. मा. शि. द्वि.','निम्न माध्यमिक द्वितीय श्रेणी','Lower Secondary Second'],
 ['lower-secondary-3','नि. मा. शि. त्र.','निम्न माध्यमिक तृतीय श्रेणी','Lower Secondary Third'],
 ['primary-1','प्रा. शि. प्र.','प्राथमिक प्रथम श्रेणी','Primary First'],
 ['primary-2','प्रा. शि. द्वि.','प्राथमिक द्वितीय श्रेणी','Primary Second'],
 ['primary-3','प्रा. शि. त्र.','प्राथमिक तृतीय श्रेणी','Primary Third']
];
const normalizeScale=v=>typeof v==='string'?v.normalize('NFKC').trim().toLowerCase().replace(/[\s.।]+/g,''):'';
export function resolveTeacherScale2083(...designations){
 const matches=TEACHER_SCALE_2083.filter(s=>{const aliases=scaleAliases.find(r=>r[0]===s.id)?.slice(1)??[];return designations.some(v=>[s.id,s.name,...aliases].some(x=>normalizeScale(v)===normalizeScale(x)));});
 return matches.length===1?matches[0].id:null;
}
// Informational grant references only, never automatic salary defaults.
// The 2083-05-03 decision and implementation coverage differ in reports.
// Require the school's applicable official grant-release letter for fixed pay.
export const GRANT_REFERENCE_2083=Object.freeze({
 decisionDate:'2083-05-03',
 sources:Object.freeze(['https://radionepalonline.com/2026/08/19/728428.html','https://gorkhapatraonline.com/index.php/news/219085','https://www.nuwakotpukar.com/2026/08/24/3699/','https://www.edusawal.com/detail/5295']),
 teachingGrant:Object.freeze([{level:'secondary-9-10',reportedMonthlyPaisa:4805800},{level:'basic-6-8',reportedMonthlyPaisa:3820300}].map(Object.freeze)),
 support:Object.freeze([{appointment:'ecd',reportedDecisionPaisa:1700000,reportedAlternativePaisa:1500000},{appointment:'schoolAssistant',reportedDecisionPaisa:2000000,reportedAlternativePaisa:1800000},{appointment:'officeHelper',reportedDecisionPaisa:1500000,reportedAlternativePaisa:1300000}].map(Object.freeze)),
 requiresVerifiedRelease:true,automaticApplication:false
});
import {APPOINTMENT_TYPES} from '../staff-appointment-types.mjs';
export {APPOINTMENT_TYPES};
export const PAYROLL_COMPONENTS=Object.freeze([
 ['grade','ग्रेड','earning'],['incentive','प्रोत्साहन भत्ता','earning'],['dearness','महँगी भत्ता','earning'],
 ['headship','प्रधानाध्यापक भत्ता','earning'],['local','स्थानीय/दुर्गम भत्ता','earning'],['festival','चाडपर्व खर्च','earning'],
 ['dress','पोशाक','earning'],['technical','प्राविधिक सुविधा','earning'],['arrears','बक्यौता','earning'],
 ['municipalTopup','पालिका थप तलब','earning'],['provinceTopup','प्रदेश थप तलब','earning'],['schoolTopup','विद्यालय स्रोत थप तलब','earning'],
 ['otherEarning','अन्य आय','earning'],['tax','पारिश्रमिक कर','deduction'],['pfEmployee','सञ्चयकोष कर्मचारी','deduction'],
 ['pensionEmployee','योगदानमा आधारित निवृत्तभरण कर्मचारी','deduction'],['ssfEmployee','सामाजिक सुरक्षा कर्मचारी','deduction'],
 ['cit','नागरिक लगानी कोष (पुरानो सामान्य शीर्षक)','deduction'],['savingsGrowthEmployee','कर्मचारी बचत वृद्धि अवकाश कोष','deduction'],['citPensionEmployee','नागरिक पेन्सन योजना','deduction'],['teacherInsuranceEmployee','शिक्षक सावधिक जीवन बीमा','deduction'],['insuranceEmployee','अन्य बीमा कर्मचारी','deduction'],['healthInsuranceEmployee','स्वास्थ्य बीमा कर्मचारी','deduction'],['accidentInsuranceEmployee','दुर्घटना बीमा कर्मचारी','deduction'],['loan','ऋण/पेश्की असुली','deduction'],['pfLoan','सञ्चयकोष ऋण असुली','deduction'],['citLoan','नागरिक लगानी कोष ऋण असुली','deduction'],['ssfLoan','सामाजिक सुरक्षा कोष ऋण असुली','deduction'],
 ['otherDeduction','अन्य कट्टी','deduction'],['pfEmployer','सञ्चयकोष संस्था','employerContribution'],
 ['pensionEmployer','निवृत्तभरण संस्था','employerContribution'],['ssfEmployer','सामाजिक सुरक्षा संस्था','employerContribution'],
 ['insuranceEmployer','अन्य बीमा संस्था','employerContribution'],['teacherInsuranceEmployer','शिक्षक सावधिक जीवन बीमा सरकारी योगदान','employerContribution'],['savingsGrowthEmployer','बचत वृद्धि संस्थागत योगदान','employerContribution'],['citPensionEmployer','नागरिक पेन्सन संस्थागत योगदान','employerContribution'],['healthInsuranceEmployer','स्वास्थ्य बीमा संस्था','employerContribution'],['accidentInsuranceEmployer','दुर्घटना बीमा संस्था','employerContribution'],['gratuityEmployer','उपदान कोष योगदान','employerContribution'],['otherEmployer','अन्य संस्थागत योगदान','employerContribution']
].map(([id,name,type])=>Object.freeze({id,name,type})));
export const FUNDING_TYPES=Object.freeze(['federal','province','municipal','school','grant','other']);
const money=x=>Number.isSafeInteger(x)&&x>=0;
const validId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const evidence=x=>typeof x==='string'&&x.trim().length>0&&x.length<=300;
const fail=m=>{throw Error(m)};
const add=(a,b)=>{const n=a+b;if(!money(n))fail('रकम सीमा नाघ्यो।');return n};
function roundedRatio(p,n,d){if(!money(p)||!money(n)||!Number.isSafeInteger(d)||d<=0)fail('गणना विवरण मिलेन।');const x=Number((BigInt(p)*BigInt(n)+BigInt(Math.floor(d/2)))/BigInt(d));if(!money(x))fail('रकम सीमा नाघ्यो।');return x;}
export function monthIndex(month){
 if(typeof month!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))fail('महिना मिलेन।');
 const [y,m]=month.split('-').map(Number);const i=(y-2083)*12+m-4;if(i<0||i>11)fail('२०८३/८४ को महिना आवश्यक छ।');return i;
}
export function makePayroll2083Draft({schoolId,fiscalYear,month,staff,profile,period,reference,adjustments=[],funding=[],requireFunding=true,sampleScaleOverride=null}){
 if(!/^\d{9}$/.test(schoolId)||fiscalYear!=='2083/84'||staff?.schoolId!==schoolId||staff.active!==true||!validId(staff.id)||profile?.schoolId!==schoolId||profile.fiscalYear!==fiscalYear||profile.staffId!==staff.id||!validId(profile.id)||!Number.isSafeInteger(profile.version)||profile.version<1||!Object.hasOwn(APPOINTMENT_TYPES,profile.appointment)||!evidence(profile.appointmentReference)||!evidence(profile.payDecisionReference)||!evidence(reference))fail('नियुक्ति र तलब निर्णय आवश्यक छ।');
 const i=monthIndex(month),start=monthIndex(profile.fromMonth),end=monthIndex(profile.toMonth);
 if(i<start||i>end||start>end)fail('तलब सेटिङ यो महिनामा लागू छैन।');
 let base,grade=0;
 if(profile.payBasis==='annex7'){
  const official=TEACHER_SCALE_2083.find(x=>x.id===profile.scaleId);
  if(sampleScaleOverride!==null&&(schoolId!=='000000000'||requireFunding!==false||!official||sampleScaleOverride.id!==official.id||!money(sampleScaleOverride.basePaisa)||sampleScaleOverride.basePaisa<=0||!money(sampleScaleOverride.gradePaisa)||!Number.isInteger(sampleScaleOverride.maxGrades)||sampleScaleOverride.maxGrades<0||sampleScaleOverride.maxGrades>30||!evidence(sampleScaleOverride.reference)||!money(sampleScaleOverride.basePaisa+sampleScaleOverride.gradePaisa*sampleScaleOverride.maxGrades)))fail('नमुना तलबमान मिलेन।');
  const scale=sampleScaleOverride??official;
  if(!scale||!Number.isInteger(profile.earnedGrades)||profile.earnedGrades<0||profile.earnedGrades>scale.maxGrades||!evidence(profile.scaleEligibilityReference))fail('तलबमान, ग्रेड र लागू हुने प्रमाण मिलेन।');
  base=scale.basePaisa;grade=scale.gradePaisa*profile.earnedGrades;
 }else if(profile.payBasis==='fixed'){
  if(sampleScaleOverride!==null)fail('निश्चित तलबमा सरकारी तलबमान संशोधन लागू हुँदैन।');
  if(!money(profile.fixedPaisa)||profile.fixedPaisa===0||profile.earnedGrades!==0)fail('स्वीकृत निश्चित तलब मिलेन।');base=profile.fixedPaisa;
 }else fail('तलब आधार मिलेन।');
 const full=period?.fullUnits,paid=period?.paidUnits;
 if(!Number.isSafeInteger(full)||full<1||full>10000||!money(paid)||paid>full||!evidence(period.reference)||!['days','hours','month'].includes(period.unit)||period.unit==='month'&&full!==1)fail('स्वीकृत हाजिरी/भुक्तानी अवधि मिलेन।');
 const pr=p=>roundedRatio(p,paid,full),basicPaisa=pr(base),gradePaid=pr(grade),components=PAYROLL_COMPONENTS.map(c=>({...c,schoolId,fiscalYear,active:true})),lines=[];
 const put=(componentId,amountPaisa)=>{if(!money(amountPaisa))fail('रकम मिलेन।');if(amountPaisa)lines.push({componentId,amountPaisa});};
 put('grade',gradePaid);
 if(profile.incentiveEligible===true){if(profile.payBasis!=='annex7'||!evidence(profile.incentiveReference))fail('प्रोत्साहन भत्ताको लागू हुने प्रमाण आवश्यक छ।');put('incentive',pr(roundedRatio(base,1000,10000)));}
 else if(profile.incentiveEligible!==false)fail('प्रोत्साहन भत्ता लागू हुने/नहुने स्पष्ट गर्नुहोस्।');
 if(!Array.isArray(profile.rules)||profile.rules.length>40||!Array.isArray(adjustments)||adjustments.length>20)fail('तलब शीर्षक मिलेन।');
 const used=new Set(['grade','incentive']);
 for(const [rule,monthlyAdjustment] of [...profile.rules.map(r=>[r,false]),...adjustments.map(r=>[r,true])]){
  const c=components.find(c=>c.id===rule?.componentId);
  if(!c||!evidence(rule.reference)||!['fixed','rate'].includes(rule.method)||typeof rule.prorate!=='boolean')fail('शीर्षक दोहोरियो वा प्रमाण/दर मिलेन।');
  if(rule.month!==undefined){monthIndex(rule.month);if(rule.month!==month){if(monthlyAdjustment)fail('एकपटकको सुविधा गलत महिना।');continue;}}
  if(used.has(c.id))fail('शीर्षक दोहोरियो।');used.add(c.id);
  let amount;
  if(rule.method==='fixed')amount=rule.amountPaisa;
  else{
   if(!Number.isInteger(rule.basisPoints)||rule.basisPoints<0||rule.basisPoints>10000||!['base','basePlusGrade'].includes(rule.basis)||c.id==='tax')fail('कट्टी/भत्ता दर मिलेन।');
   amount=roundedRatio(rule.basis==='base'?base:add(base,grade),rule.basisPoints,10000);
  }
  if(!money(amount))fail('तलब रकम मिलेन।');put(c.id,rule.prorate?pr(amount):amount);
 }
 if(used.has('cit')&&used.has('savingsGrowthEmployee'))fail('पुरानो सामान्य नागरिक लगानी कोष र बचत वृद्धि एउटै कट्टीका लागि दोहोर्याउन मिल्दैन।');
 const entry={schoolId,fiscalYear,month,staffId:staff.id,reference,basicPaisa,lines};
 const p=previewPayroll({schoolId,fiscalYear,month,staff:[staff],components,entries:[entry]}),row=p.rows[0];
 if(requireFunding!==true&&requireFunding!==false)fail('बजेट परीक्षण मिलेन।');
 if(requireFunding&&(!Array.isArray(funding)||funding.length<1||funding.length>20||new Set(funding.map(x=>x?.id)).size!==funding.length||funding.some(x=>!validId(x?.id)||!FUNDING_TYPES.includes(x.type)||!evidence(x.reference)||!money(x.amountPaisa))||funding.reduce((n,x)=>add(n,x.amountPaisa),0)!==row.totalEmployerCostPaisa))fail('स्रोतगत बजेट जम्मा कुल तलब लागतसँग मिल्नुपर्छ।');
 if(!requireFunding&&(!Array.isArray(funding)||funding.length!==0))fail('सेटिङ परीक्षणमा रकम स्रोत आवश्यक छैन।');
 return {entry,row,components,profileId:profile.id,profileVersion:profile.version,appointment:profile.appointment,period:{...period},funding:funding.map(x=>({...x})),previewOnly:true,postingAuthorized:false,paymentAuthorized:false,statutoryRatesVerified:false};
}
// Citizen Budget 2083/84 published marginal bands, simple resident taxable-income
// illustration only. The first-band exemption must be explicitly supplied from
// verified eligibility. No automatic taxable-income or withholding assessment.
export function estimateResidentTax2083({annualTaxablePaisa,firstBandExempt,eligibilityReference}){
 if(!money(annualTaxablePaisa)||typeof firstBandExempt!=='boolean'||!evidence(eligibilityReference))fail('करयोग्य आय र छुटको प्रमाण आवश्यक छ।');
 const limits=[1000000,1500000,2500000,4000000].map(x=>x*100),rates=[firstBandExempt?0:100,1000,2000,2700,2900];
 let prior=0,taxPaisa=0;const bands=[];
 for(let i=0;i<rates.length;i++){const upper=limits[i]??annualTaxablePaisa,amount=Math.max(0,Math.min(annualTaxablePaisa,upper)-prior),tax=roundedRatio(amount,rates[i],10000);bands.push({amountPaisa:amount,basisPoints:rates[i],taxPaisa:tax});taxPaisa=add(taxPaisa,tax);prior=upper;}
 return {fiscalYear:'2083/84',annualTaxablePaisa,taxPaisa,bands,previewOnly:true,statutoryRatesVerified:false,withholdingAuthorized:false};
}
