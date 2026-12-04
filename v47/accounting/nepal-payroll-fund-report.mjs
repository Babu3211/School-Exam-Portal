// Payroll deduction schedules, not a fund balance, payment or remittance instruction.
// Legal references are informational; actual eligibility and contribution basis
// must be verified in the school's approved salary profile.
export const FUND_SCHEDULES=Object.freeze([
 {id:'epf',name:'कर्मचारी सञ्चयकोष',employee:['pfEmployee'],employer:['pfEmployer'],reference:'https://epf.org.np/np/service/regular-contribution/'},
 {id:'teacherInsurance',name:'शिक्षक सावधिक जीवन बीमा',employee:['teacherInsuranceEmployee'],employer:['teacherInsuranceEmployer'],reference:'https://www.nlk.org.np/faq'},
 {id:'savingsGrowth',name:'कर्मचारी बचत वृद्धि अवकाश कोष',employee:['savingsGrowthEmployee'],employer:['savingsGrowthEmployer'],reference:'https://www.nlk.org.np/program/retirement-fund-KBB'},
 {id:'citLegacy',name:'नागरिक लगानी कोष — पुरानो सामान्य शीर्षक',employee:['cit'],employer:[]},
 {id:'citPension',name:'नागरिक पेन्सन योजना',employee:['citPensionEmployee'],employer:['citPensionEmployer'],reference:'https://nlk.org.np/content/working-procedure'},
 {id:'pension',name:'योगदानमा आधारित निवृत्तभरण',employee:['pensionEmployee'],employer:['pensionEmployer']},
 {id:'ssf',name:'सामाजिक सुरक्षा कोष',employee:['ssfEmployee'],employer:['ssfEmployer'],reference:'https://ssf.gov.np/services/fund-allocation-of-schemes'},
 {id:'insurance',name:'अन्य बीमा',employee:['insuranceEmployee'],employer:['insuranceEmployer']},
 {id:'health',name:'स्वास्थ्य बीमा',employee:['healthInsuranceEmployee'],employer:['healthInsuranceEmployer']},
 {id:'accident',name:'दुर्घटना बीमा',employee:['accidentInsuranceEmployee'],employer:['accidentInsuranceEmployer']},
 {id:'gratuity',name:'उपदान कोष',employee:[],employer:['gratuityEmployer']},
 {id:'epfLoan',name:'सञ्चयकोष ऋण असुली',employee:['pfLoan'],employer:[]},
 {id:'citLoan',name:'नागरिक लगानी कोष ऋण असुली',employee:['citLoan'],employer:[]},
 {id:'ssfLoan',name:'सामाजिक सुरक्षा कोष ऋण असुली',employee:['ssfLoan'],employer:[]},
 {id:'tax',name:'पारिश्रमिक कर',employee:['tax'],employer:[]},
 {id:'loan',name:'अन्य ऋण/पेश्की असुली',employee:['loan'],employer:[]},
 {id:'other',name:'अन्य कट्टी र योगदान',employee:['otherDeduction'],employer:['otherEmployer']}
].map(x=>Object.freeze({...x,employee:Object.freeze(x.employee),employer:Object.freeze(x.employer)})));
const validMoney=x=>Number.isSafeInteger(x)&&x>=0;
const plus=(a,b)=>{const n=a+b;if(!validMoney(n))throw Error('रकम सीमा नाघ्यो।');return n;};
export function payrollFundPage(page){
 if(!page||page.format!=='smss-auxiliary-page-v1'||page.module!=='payroll'||page.view!=='register'||page.emulatorOnly!==true||page.postingAuthorized!==false||page.paymentAuthorized!==false||!Array.isArray(page.rows)||page.rows.length>50)throw Error('स्वीकृत तलब रिपोर्ट आवश्यक छ।');
 const rows=[],totals=new Map(),seen=new Set();
 for(const r of page.rows){
  if(typeof r.staffId!=='string'||typeof r.staffName!=='string'||!/^\d{4}-\d{2}$/.test(r.month)||seen.has(r.month+'_'+r.staffId)||!Array.isArray(r.lines)||!validMoney(r.deductionPaisa)||!validMoney(r.employerContributionPaisa))throw Error('तलब अभिलेख मिलेन।');
  seen.add(r.month+'_'+r.staffId);let d=0,e=0;const used=new Set();
  for(const l of r.lines){if(!l||typeof l.componentId!=='string'||used.has(l.componentId)||!validMoney(l.amountPaisa)||!['earning','deduction','employerContribution'].includes(l.type))throw Error('कट्टी विवरण मिलेन।');used.add(l.componentId);if(l.type==='deduction')d=plus(d,l.amountPaisa);if(l.type==='employerContribution')e=plus(e,l.amountPaisa);}
  if(d!==r.deductionPaisa||e!==r.employerContributionPaisa)throw Error('कट्टी जम्मा मिलेन।');
  for(const l of r.lines.filter(x=>x.type!=='earning'))if(!FUND_SCHEDULES.some(s=>(l.type==='deduction'?s.employee:s.employer).includes(l.componentId)))throw Error('अज्ञात कट्टी शीर्षक।');
  for(const s of FUND_SCHEDULES){
   const sum=(ids,type)=>r.lines.filter(l=>ids.includes(l.componentId)&&l.type===type).reduce((n,l)=>plus(n,l.amountPaisa),0);
   const employeePaisa=sum(s.employee,'deduction'),employerPaisa=sum(s.employer,'employerContribution');
   if(!employeePaisa&&!employerPaisa)continue;
   const totalPaisa=plus(employeePaisa,employerPaisa),key=r.month+'_'+s.id,t=totals.get(key)??{month:r.month,fundId:s.id,fundName:s.name,employeePaisa:0,employerPaisa:0,totalPaisa:0};
   rows.push({month:r.month,staffId:r.staffId,staffName:r.staffName,fundId:s.id,fundName:s.name,employeePaisa,employerPaisa,totalPaisa});
   totals.set(key,{...t,employeePaisa:plus(t.employeePaisa,employeePaisa),employerPaisa:plus(t.employerPaisa,employerPaisa),totalPaisa:plus(t.totalPaisa,totalPaisa)});
  }
 }
 return {rows,totals:[...totals.values()],pageOnly:true,postingAuthorized:false,paymentAuthorized:false,remittanceAuthorized:false};
}
export function payrollFundExcelPage(page){
 const r=payrollFundPage(page),prefix=['परीक्षण — हालको पृष्ठ मात्र; रकम दाखिला भएको होइन',page.schoolId,page.fiscalYear];
 return {headers:['स्थिति','विद्यालय','आर्थिक वर्ष','महिना','प्रकार','कर्मचारी','कोष','कर्मचारी कट्टी रु.','संस्था योगदान रु.','जम्मा रु.'],rows:[...r.rows.map(x=>[...prefix,x.month,'व्यक्तिगत',x.staffName,x.fundName,x.employeePaisa/100,x.employerPaisa/100,x.totalPaisa/100]),...r.totals.map(x=>[...prefix,x.month,'पृष्ठ जम्मा','',x.fundName,x.employeePaisa/100,x.employerPaisa/100,x.totalPaisa/100])],sheetName:'Fund deductions page',filename:'payroll-funds-page-'+page.fiscalYear.replace('/','-')+'.xlsx'};
}
