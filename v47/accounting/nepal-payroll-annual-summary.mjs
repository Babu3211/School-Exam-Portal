// Annual summary of approved salary records, not actual payments or tax certificate.
// A missing month is not treated as a zero-paid or unpaid month.
import {monthIndex,PAYROLL_COMPONENTS} from './nepal-payroll-2083.mjs';
const fields=['basicPaisa','allowancePaisa','grossPaisa','deductionPaisa','netPaisa','employerContributionPaisa','totalEmployerCostPaisa'];
const money=x=>Number.isSafeInteger(x)&&x>=0;
const add=(a,b)=>{const n=a+b;if(!money(n))throw Error('रकम सीमा नाघ्यो।');return n;};
const zero=()=>Object.fromEntries(fields.map(k=>[k,0]));
const months=Array.from({length:12},(_,i)=>(i<9?'2083':'2084')+'-'+String((i+3)%12+1).padStart(2,'0'));
export function annualPayrollSummary({schoolId,fiscalYear,documents}){
 if(!/^\d{9}$/.test(schoolId)||fiscalYear!=='2083/84'||!Array.isArray(documents)||documents.length>12)throw Error('आर्थिक वर्ष मिलेन।');
 const seen=new Set(),people=new Map(),totals=zero(),monthRows=[],funds=new Map();let revision=null;
 for(const d of documents){
  if(d?.format!=='smss-monthly-payroll-documents-v1'||d.schoolId!==schoolId||d.fiscalYear!==fiscalYear||d.emulatorOnly!==true||d.paymentAuthorized!==false||d.officialReport!==false||!Number.isSafeInteger(d.revision)||d.revision<0||revision!==null&&d.revision!==revision||seen.has(d.month)||!Array.isArray(d.rows)||d.rows.length>200||!Array.isArray(d.missing)||typeof d.complete!=='boolean')throw Error('मासिक अभिलेख एउटै संशोधनको हुनुपर्छ।');
  revision=d.revision;monthIndex(d.month);seen.add(d.month);
  const monthly=zero(),staffSeen=new Set();
  for(const r of d.rows){
   if(r.month!==d.month||typeof r.staffId!=='string'||typeof r.staffName!=='string'||staffSeen.has(r.staffId)||!fields.every(k=>money(r[k]))||r.grossPaisa!==r.basicPaisa+r.allowancePaisa||r.netPaisa!==r.grossPaisa-r.deductionPaisa||r.totalEmployerCostPaisa!==r.grossPaisa+r.employerContributionPaisa||!Array.isArray(r.lines))throw Error('तलब रकम मिलेन।');
   staffSeen.add(r.staffId);
   const person=people.get(r.staffId)??{staffId:r.staffId,staffName:r.staffName,months:{},amounts:{},totals:zero()};
   person.months[d.month]='approved';
   const lineTotals={earning:0,deduction:0,employerContribution:0},ids=new Set();
   for(const l of r.lines){
    const c=PAYROLL_COMPONENTS.find(c=>c.id===l.componentId);
    if(!c||c.type!==l.type||ids.has(c.id)||!money(l.amountPaisa))throw Error('तलब शीर्षक मिलेन।');
    ids.add(c.id);lineTotals[c.type]=add(lineTotals[c.type],l.amountPaisa);
    person.amounts[c.id]=add(person.amounts[c.id]??0,l.amountPaisa);
    if(c.type!=='earning')funds.set(c.id,add(funds.get(c.id)??0,l.amountPaisa));
   }
   if(lineTotals.earning!==r.allowancePaisa||lineTotals.deduction!==r.deductionPaisa||lineTotals.employerContribution!==r.employerContributionPaisa)throw Error('कट्टी वा योगदान जम्मा मिलेन।');
   for(const k of fields){monthly[k]=add(monthly[k],r[k]);person.totals[k]=add(person.totals[k],r[k]);}
   people.set(r.staffId,person);
  }
  for(const m of d.missing){
   if(typeof m.staffId!=='string'||typeof m.name!=='string'||staffSeen.has(m.staffId)||!['salary-not-approved','profile-not-approved'].includes(m.reason))throw Error('बाँकी विवरण मिलेन।');
   staffSeen.add(m.staffId);
   const person=people.get(m.staffId)??{staffId:m.staffId,staffName:m.name,months:{},amounts:{},totals:zero()};
   person.months[d.month]=m.reason;people.set(m.staffId,person);
  }
  if(d.expectedCount!==staffSeen.size||d.complete!==(staffSeen.size>0&&d.missing.length===0)||!fields.every(k=>d.totals?.[k]===monthly[k]))throw Error('मासिक जम्मा वा कर्मचारी संख्या मिलेन।');
  for(const k of fields)totals[k]=add(totals[k],monthly[k]);
  monthRows.push({month:d.month,status:d.complete?'complete':'incomplete',approvedCount:d.rows.length,expectedCount:d.expectedCount,...monthly});
 }
 return {format:'smss-annual-payroll-summary-v1',schoolId,fiscalYear,revision,months:months.map(month=>monthRows.find(x=>x.month===month)??{month,status:'not-loaded',approvedCount:null,expectedCount:null}),staff:[...people.values()].sort((a,b)=>a.staffName.localeCompare(b.staffName,'ne')||a.staffId.localeCompare(b.staffId)),totals,funds:[...funds].map(([componentId,amountPaisa])=>({componentId,name:PAYROLL_COMPONENTS.find(c=>c.id===componentId).name,amountPaisa})),complete:monthRows.length===12&&monthRows.every(x=>x.status==='complete'),emulatorOnly:true,officialReport:false,postingAuthorized:false,paymentAuthorized:false};
}
export function annualPayrollSheet(a){
 if(a?.format!=='smss-annual-payroll-summary-v1'||a.emulatorOnly!==true||a.paymentAuthorized!==false)throw Error('वार्षिक प्रतिवेदन मिलेन।');
 const active=PAYROLL_COMPONENTS.filter(c=>a.staff.some(s=>Object.hasOwn(s.amounts,c.id)));
 const status={approved:'स्वीकृत','salary-not-approved':'तलब बाँकी','profile-not-approved':'सेटिङ बाँकी'};
 return {title:'वार्षिक स्वीकृत तलब विवरण — परीक्षण मस्यौदा',headers:['नाम',...months,'मूल तलब',...active.map(c=>c.name),'कुल तलब','कुल कट्टी','खुद तलब','संस्था योगदान','कुल लागत'],rows:a.staff.map(s=>[s.staffName,...months.map(m=>status[s.months[m]]??'जानकारी छैन'),s.totals.basicPaisa/100,...active.map(c=>(s.amounts[c.id]??0)/100),s.totals.grossPaisa/100,s.totals.deductionPaisa/100,s.totals.netPaisa/100,s.totals.employerContributionPaisa/100,s.totals.totalEmployerCostPaisa/100]),sheetName:'Annual payroll draft',filename:'annual-payroll-2083-84.xlsx',metadata:['विद्यालय '+a.schoolId,'आर्थिक वर्ष '+a.fiscalYear,a.complete?'सम्पूर्ण स्वीकृत वर्ष':'अपूर्ण विवरण — भुक्तानी प्रमाण होइन','स्वीकृत खुद तलब रु. '+(a.totals.netPaisa/100).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})]};
}
