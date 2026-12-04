// School Accounting Manual 2076, printed pages 107–109: payment voucher
// recognizes total payroll cost, credits deductions and net bank payment;
// subsequent remittances debit deductions, not salary expense again.
// Adapted preview only; no official account codes, actual posting or balances.
export const SCHOOL_PAYROLL_MANUAL='https://old.cehrd.gov.np/file_data/mediacenter_files/media_file-25-1724363115.pdf';
const fail=()=>{throw Error('बैंक नगदी किताब मस्यौदा मिलेन।');};
const money=x=>Number.isSafeInteger(x)&&x>=0;
const sum=(a,b)=>{const x=a+b;if(!money(x))fail();return x;};
export function payrollCashBookDraft(j){
 if(j?.format!=='smss-payroll-journal-preview-v1'||j.emulatorOnly!==true||j.postingAuthorized!==false||j.paymentAuthorized!==false||j.accountMappingVerified!==false||!Array.isArray(j.recognition?.lines)||!Array.isArray(j.settlements)||!Array.isArray(j.outstanding))fail();
 const check=v=>{
  if(!v?.balanced||v.postingAuthorized!==false||!Array.isArray(v.lines)||new Set(v.lines.map(l=>l.accountRole)).size!==v.lines.length||v.lines.some(l=>!money(l.debitPaisa)||!money(l.creditPaisa)||!!l.debitPaisa===!!l.creditPaisa))fail();
  const d=v.lines.reduce((n,l)=>sum(n,l.debitPaisa),0),c=v.lines.reduce((n,l)=>sum(n,l.creditPaisa),0);
  if(!d||d!==c||d!==v.totalDebitPaisa||c!==v.totalCreditPaisa)fail();
 };
 check(j.recognition);j.settlements.forEach(check);
 const net=j.settlements.find(v=>v.id.endsWith('-net')),funds=j.settlements.filter(v=>!v.id.endsWith('-net'));
 if(new Set(j.settlements.map(v=>v.id)).size!==j.settlements.length||j.settlements.reduce((n,v)=>sum(n,v.totalCreditPaisa),0)!==j.settledPaisa||sum(j.settledPaisa,j.outstandingPaisa)!==j.totalCostPaisa||j.recognition.totalDebitPaisa!==j.totalCostPaisa)fail();
 // Every settlement must clear one original payable exactly once. A balanced
 // voucher alone cannot establish this: it may debit a second expense or a
 // different fund and still pass arithmetic checks.
 const prefix='payroll-'+j.fiscalYear.replace('/','-')+'-'+j.month;
 if(j.recognition.id!==prefix+'-recognition'||j.recognition.date!==null)fail();
 const liabilities=new Map();
 for(const l of j.recognition.lines){
  if(l.debitPaisa){if(!['salary-expense','employer-contribution-expense'].includes(l.accountRole))fail();}
  else{
   if(l.accountRole!=='net-salary-payable'&&!/^deduction-payable:[a-zA-Z0-9]+$/.test(l.accountRole))fail();
   liabilities.set(l.accountRole,l.creditPaisa);
  }
 }
 const cleared=new Set();
 for(const v of j.settlements){
  const debit=v.lines.find(l=>l.debitPaisa),credit=v.lines.find(l=>l.creditPaisa);
  if(v.lines.length!==2||!debit||credit?.accountRole!=='bank-clearing'||liabilities.get(debit.accountRole)!==debit.debitPaisa||cleared.has(debit.accountRole))fail();
  const expectedId=debit.accountRole==='net-salary-payable'?prefix+'-net':prefix+'-fund-'+debit.accountRole.slice('deduction-payable:'.length);
  if(v.id!==expectedId||typeof v.date!=='string'||!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[0-2])$/.test(v.date)||v.date.slice(0,7)<j.month)fail();
  cleared.add(debit.accountRole);
 }
 let outstandingTotal=0;
 for(const r of j.outstanding){
  if(!r||cleared.has(r.accountRole)||liabilities.get(r.accountRole)!==r.amountPaisa||!r.amountPaisa)fail();
  cleared.add(r.accountRole);outstandingTotal=sum(outstandingTotal,r.amountPaisa);
 }
 if(cleared.size!==liabilities.size||outstandingTotal!==j.outstandingPaisa)fail();
 // Do not assign a fictitious payment date if net is zero or not evidenced.
 // Earlier fund payments require manual treatment, not a fabricated chronology.
 const blocked=!net||funds.some(v=>v.date<net.date);
 const vouchers=[],bankRows=[];
 if(!blocked){
  const payable=j.recognition.lines.find(l=>l.accountRole==='net-salary-payable');
  if(!payable||net.lines.length!==2||net.totalDebitPaisa!==payable.creditPaisa||!net.lines.some(l=>l.accountRole==='net-salary-payable'&&l.debitPaisa===payable.creditPaisa)||!net.lines.some(l=>l.accountRole==='bank-clearing'&&l.creditPaisa===payable.creditPaisa))fail();
  const first={...j.recognition,id:j.recognition.id.replace(/-recognition$/,'-payment'),date:net.date,description:'तलब खर्च, कट्टी र खुद बैंक भुक्तानी',lines:j.recognition.lines.map(l=>l.accountRole==='net-salary-payable'?{...l,accountRole:'bank-clearing'}:l)};
  check(first);vouchers.push(first,...funds);
  for(const v of vouchers){
   const b=v.lines.filter(l=>l.accountRole==='bank-clearing');if(b.length!==1||!b[0].creditPaisa)fail();
   const expensePaisa=v.lines.filter(l=>l.accountRole.endsWith('-expense')).reduce((n,l)=>sum(n,l.debitPaisa),0);
   const deductionCreditPaisa=v.lines.filter(l=>l.accountRole.startsWith('deduction-payable:')).reduce((n,l)=>sum(n,l.creditPaisa),0);
   const deductionDebitPaisa=v.lines.filter(l=>l.accountRole.startsWith('deduction-payable:')).reduce((n,l)=>sum(n,l.debitPaisa),0);
   if(sum(expensePaisa,deductionDebitPaisa)!==sum(b[0].creditPaisa,deductionCreditPaisa))fail();
   bankRows.push({voucherId:v.id,date:v.date,transactionMonth:v.date.slice(0,7),description:v.description,expensePaisa,deductionCreditPaisa,deductionDebitPaisa,withdrawalPaisa:b[0].creditPaisa});
  }
  // Recognition precedes remittance on the same date, even when IDs sort otherwise.
  bankRows.sort((a,b)=>a.date.localeCompare(b.date)||Number(b.voucherId===first.id)-Number(a.voucherId===first.id)||a.voucherId.localeCompare(b.voucherId));
 }
 const bankOutflowPaisa=bankRows.reduce((n,r)=>sum(n,r.withdrawalPaisa),0);
 if(!blocked&&bankOutflowPaisa!==j.settledPaisa)fail();
 const totals=bankRows.reduce((t,r)=>({expensePaisa:sum(t.expensePaisa,r.expensePaisa),deductionCreditPaisa:sum(t.deductionCreditPaisa,r.deductionCreditPaisa),deductionDebitPaisa:sum(t.deductionDebitPaisa,r.deductionDebitPaisa)}),{expensePaisa:0,deductionCreditPaisa:0,deductionDebitPaisa:0});
 if(!blocked&&(totals.expensePaisa!==j.totalCostPaisa||totals.deductionCreditPaisa-totals.deductionDebitPaisa!==j.outstandingPaisa))fail();
 return {format:'smss-payroll-cashbook-preview-v1',schoolId:j.schoolId,fiscalYear:j.fiscalYear,month:j.month,revision:j.revision,role:j.role,schoolName:j.schoolName,schoolAddress:j.schoolAddress,monthName:j.monthName,vouchers,bankRows,bankOutflowPaisa,totals,totalCostPaisa:j.totalCostPaisa,outstandingPaisa:j.outstandingPaisa,blocked,blocker:blocked?'खुद तलब प्रमाण वा दाखिलाको मिति क्रम पुष्टि आवश्यक छ।':'',source:SCHOOL_PAYROLL_MANUAL,accountMappingVerified:false,officialReport:false,emulatorOnly:true,previewOnly:true,postingAuthorized:false,paymentAuthorized:false};
}
export function payrollCashBookSheet(d){
 if(d?.format!=='smss-payroll-cashbook-preview-v1'||d.postingAuthorized!==false||d.paymentAuthorized!==false||d.blocked)fail();
 return {title:'तलब बैंक नगदी किताब — परीक्षण मस्यौदा',headers:['मिति','भौचर मस्यौदा सन्दर्भ','विवरण','तलब लागत रु.','कट्टी क्रेडिट रु.','कट्टी दाखिला डेबिट रु.','बैंक भुक्तानी रु.'],rows:[...d.bankRows.map(r=>[r.date,r.voucherId,r.description,r.expensePaisa/100,r.deductionCreditPaisa/100,r.deductionDebitPaisa/100,r.withdrawalPaisa/100]),['','','जम्मा',d.totals.expensePaisa/100,d.totals.deductionCreditPaisa/100,d.totals.deductionDebitPaisa/100,d.bankOutflowPaisa/100]],metadata:['दिग्दर्शन २०७६, पृष्ठ १०७–१०९ को उदाहरणमा आधारित।','छानिएको तलब महिनाका प्रमाण; कारोबार मिति अर्को महिनामा पनि हुन सक्छ।','स्वीकृत प्रमाणको बैंक निकास मात्र; सुरु/अन्तिम बैंक मौज्दात होइन।','तलब खर्च र कट्टी दाखिला दोहोरो खर्च होइन।','खाता कोड र वास्तविक भौचर नम्बर पुष्टि बाँकी।'],sheetName:'Payroll bank draft',filename:'payroll-bank-draft-'+d.month+'.xlsx'};
}
