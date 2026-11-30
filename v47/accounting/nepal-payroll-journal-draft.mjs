// Conceptual double-entry payroll voucher preview; NOT an official chart of
// accounts, cash-basis report, journal posting or payment authorization.
// Account roles must be mapped and approved before integration into the ledger.
import {FUND_SCHEDULES} from './nepal-payroll-fund-report.mjs';
import {monthIndex} from './nepal-payroll-2083.mjs';
const money=x=>Number.isSafeInteger(x)&&x>=0;
const add=(a,b)=>{const n=a+b;if(!money(n))throw Error('रकम सीमा नाघ्यो।');return n;};
const fail=()=>{throw Error('तलब भौचर स्रोत वा रकम मिलेन।');};
const line=(accountRole,debitPaisa,creditPaisa)=>({accountRole,debitPaisa,creditPaisa});
function voucher(id,date,description,lines){
 const clean=lines.filter(l=>l.debitPaisa||l.creditPaisa),d=clean.reduce((n,l)=>add(n,l.debitPaisa),0),c=clean.reduce((n,l)=>add(n,l.creditPaisa),0),ids=new Set(clean.map(l=>l.accountRole));
 if(clean.length<2||ids.size!==clean.length||d!==c||!d||clean.some(l=>!money(l.debitPaisa)||!money(l.creditPaisa)||!!l.debitPaisa===!!l.creditPaisa))fail();
 return {id,date,description,lines:clean,totalDebitPaisa:d,totalCreditPaisa:c,balanced:true,previewOnly:true,postingAuthorized:false};
}
const validDate=(x,month)=>typeof x==='string'&&/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[0-2])$/.test(x)&&x.slice(0,7)>=month;
export function payrollJournalDraft(d,{bankEvidence=null,fundEvidence=[]}={}){
 if(d?.format!=='smss-monthly-payroll-documents-v1'||d.emulatorOnly!==true||d.paymentAuthorized!==false||d.postingAuthorized!==false||!d.complete||!Array.isArray(d.rows)||!d.rows.length||!Array.isArray(d.funds?.totals)||!Array.isArray(fundEvidence)||fundEvidence.length>FUND_SCHEDULES.length)fail();
 monthIndex(d.month);const t=d.totals;
 if(!['grossPaisa','deductionPaisa','netPaisa','employerContributionPaisa','totalEmployerCostPaisa'].every(k=>money(t[k]))||t.grossPaisa-t.deductionPaisa!==t.netPaisa||add(t.grossPaisa,t.employerContributionPaisa)!==t.totalEmployerCostPaisa||!t.totalEmployerCostPaisa)fail();
 const funds=d.funds.totals,ids=new Set(funds.map(f=>f.fundId));
 if(ids.size!==funds.length||funds.some(f=>f.month!==d.month||!FUND_SCHEDULES.some(x=>x.id===f.fundId)||!money(f.employeePaisa)||!money(f.employerPaisa)||!money(f.totalPaisa)||!f.totalPaisa||add(f.employeePaisa,f.employerPaisa)!==f.totalPaisa)||funds.reduce((n,f)=>add(n,f.employeePaisa),0)!==t.deductionPaisa||funds.reduce((n,f)=>add(n,f.employerPaisa),0)!==t.employerContributionPaisa)fail();
 const prefix='payroll-'+d.fiscalYear.replace('/','-')+'-'+d.month;
 const scopeOK=r=>r?.schoolId===d.schoolId&&r.fiscalYear===d.fiscalYear&&r.month===d.month&&r.emulatorOnly===true&&r.postingAuthorized===false&&r.paymentAuthorized===false&&r.externallyReportedOnly===true;
 const recognition=voucher(prefix+'-recognition',null,'तलब लागत र कट्टी दायित्व (लेखा आधार पुष्टि बाँकी)',[line('salary-expense',t.grossPaisa,0),line('employer-contribution-expense',t.employerContributionPaisa,0),line('net-salary-payable',0,t.netPaisa),...funds.map(f=>line('deduction-payable:'+f.fundId,0,f.totalPaisa))]);
 const settlements=[],outstanding=[];
 if(bankEvidence&&!scopeOK(bankEvidence))fail();
 const bankApproved=bankEvidence?.status==='approved';
 if(bankApproved){
  const e=bankEvidence.evidence,s=bankEvidence.snapshot,expected=d.rows.filter(r=>r.netPaisa>0).map(r=>[r.staffId,r.netPaisa]).sort();
  if(!e||!s||!Array.isArray(s.staff)||s.count!==expected.length||s.totalPaisa!==t.netPaisa||e.confirmedPaisa!==t.netPaisa||!validDate(e.depositDate,d.month)||JSON.stringify(s.staff.map(r=>[r.staffId,r.amountPaisa]).sort())!==JSON.stringify(expected))fail();
  if(t.netPaisa)settlements.push(voucher(prefix+'-net',e.depositDate,'स्वीकृत बैंक प्रमाणमा आधारित खुद तलब फर्छ्योट',[line('net-salary-payable',t.netPaisa,0),line('bank-clearing',0,t.netPaisa)]));
 }else if(t.netPaisa)outstanding.push({accountRole:'net-salary-payable',amountPaisa:t.netPaisa,reason:'bank-evidence-not-approved'});
 const byFund=new Map();
 for(const r of fundEvidence){if(!scopeOK(r)||r.remittanceAuthorized!==false||byFund.has(r.fundId)||!ids.has(r.fundId))fail();byFund.set(r.fundId,r);}
 // Generic/internal recovery entries may require receivable adjustment rather
 // than bank payment. Keep these blocked until a verified accounting mapping.
 const unmapped=['loan','other','citLegacy'];
 for(const f of funds){
  const r=byFund.get(f.fundId),role='deduction-payable:'+f.fundId;
  if(r?.status==='approved'){
   const e=r.evidence,s=r.snapshot;
   if(!e||!s||s.fundId!==f.fundId||s.employeePaisa!==f.employeePaisa||s.employerPaisa!==f.employerPaisa||s.totalPaisa!==f.totalPaisa||e.confirmedPaisa!==f.totalPaisa||!validDate(e.depositDate,d.month))fail();
   if(unmapped.includes(f.fundId)){outstanding.push({accountRole:role,amountPaisa:f.totalPaisa,reason:'accounting-treatment-unverified'});continue;}
   settlements.push(voucher(prefix+'-fund-'+f.fundId,e.depositDate,'स्वीकृत कोष प्रमाण: '+f.fundName,[line(role,f.totalPaisa,0),line('bank-clearing',0,f.totalPaisa)]));
  }else outstanding.push({accountRole:role,amountPaisa:f.totalPaisa,reason:'fund-evidence-not-approved'});
 }
 const settledPaisa=settlements.reduce((n,v)=>add(n,v.totalDebitPaisa),0),outstandingPaisa=outstanding.reduce((n,r)=>add(n,r.amountPaisa),0);
 if(add(settledPaisa,outstandingPaisa)!==t.totalEmployerCostPaisa)fail();
 return {format:'smss-payroll-journal-preview-v1',schoolId:d.schoolId,fiscalYear:d.fiscalYear,month:d.month,revision:d.revision,recognition,settlements,outstanding,settledPaisa,outstandingPaisa,totalCostPaisa:t.totalEmployerCostPaisa,accountingBasis:'conceptual-accrual-not-verified',accountMappingVerified:false,officialReport:false,emulatorOnly:true,previewOnly:true,postingAuthorized:false,paymentAuthorized:false,blockers:['सरकारी लेखा आधार र खाता कोड स्वीकृत गर्न बाँकी','वास्तविक बैंक/कोष कारोबारसँग भौचर मिलाउन बाँकी']};
}
