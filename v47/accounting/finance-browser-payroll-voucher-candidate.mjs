import {boundedSummary} from './finance-bounded-ordinary.mjs';
// Read-only bridge for the direct Spark monthly salary records.
// Never writes a voucher, reserves quota, or certifies an official economic code.
// The caller must obtain the source records and school-specific approved chart
// through independently verified server reads before any future executor uses it.
import {PAYROLL_COMPONENTS} from './nepal-payroll-2083.mjs';
import {FUND_SCHEDULES} from './nepal-payroll-fund-report.mjs';
const deny=()=>{throw Error('तलब, बैंक प्रमाण, बजेट वा लेखा शीर्षक मिलेन।');};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const school=x=>typeof x==='string'&&/^\d{9}$/.test(x);
const ref=x=>typeof x==='string'&&x===x.trim()&&x.length>0&&x.length<=200&&!/[\u0000-\u001f]/.test(x);
const money=x=>Number.isSafeInteger(x)&&x>=0;
const add=(a,b)=>{const n=a+b;if(!money(n))deny();return n;};
const sum=a=>a.reduce(add,0);
const exact=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===[...k].sort().join(',');
const fy='2083/84';
const componentTypes=new Map(PAYROLL_COMPONENTS.filter(c=>c.id!=='grade').map(c=>[c.id,c.type]));
const mapKeys=(o,type)=>o&&Object.getPrototypeOf(o)===Object.prototype&&Object.entries(o).every(([k,v])=>componentTypes.get(k)===type&&money(v));
const scoped=(a,m)=>a?.schoolId===m.schoolId&&a.fiscalYear===m.fiscalYear&&a.monthId===m.monthId&&a.makerUid===m.makerUid&&a.approverUid===m.approverUid;
const periodStart=p=>['2083-04','2083-05','2083-06','2083-07','2083-08','2083-09','2083-10','2083-11','2083-12','2084-01','2084-02','2084-03'][p-1];
export const PAYROLL_MAPPING_REQUIRED_COLUMNS=Object.freeze(['role','accountId','economicCode','fundingSourceId','evidenceReference']);
export function projectDirectPayrollVoucher({month:m,review:r,bankEvidence:b,bankReview:br,chart}){
 if(m?.schema!=='browser-salary-month-proposal-v1'||!school(m.schoolId)||m.fiscalYear!==fy||!id(m.staffId)||!id(m.makerUid)||!id(m.approverUid)||m.makerUid===m.approverUid||!Number.isInteger(m.period)||m.period<1||m.period>12)deny();
 const base='2083-84-'+m.staffId+'-'+String(m.period).padStart(2,'0');
 if(![base,...[1,2,3].map(i=>base+'-r'+i)].includes(m.monthId)||!scoped(r,m)||r.schema!=='browser-salary-month-review-v1'||r.decision!=='approve'||!scoped(b,m)||b.schema!=='browser-salary-bank-evidence-v1'||b.evidenceId!==base||b.staffId!==m.staffId||b.period!==m.period||!ref(b.bankReference)||!scoped(br,m)||br.schema!=='browser-salary-bank-evidence-review-v1'||br.evidenceId!==base||br.decision!=='approve')deny();
 if(typeof b.depositDate!=='string'||!/^(2083-(0[4-9]|1[0-2])|2084-0[1-3])-(0[1-9]|[12][0-9]|3[0-2])$/.test(b.depositDate)||b.depositDate<periodStart(m.period)+'-01')deny();
 if(!['basePlusGradePaisa','earningPaisa','deductionPaisa','employerPaisa','grossPaisa','netPaisa','totalCostPaisa'].every(k=>money(m[k]))||!m.basePlusGradePaisa||!m.netPaisa||b.amountPaisa!==m.netPaisa||!mapKeys(m.earnings,'earning')||!mapKeys(m.deductions,'deduction')||!mapKeys(m.employer,'employerContribution'))deny();
 if(sum(Object.values(m.earnings))!==m.earningPaisa||sum(Object.values(m.deductions))!==m.deductionPaisa||sum(Object.values(m.employer))!==m.employerPaisa||add(m.basePlusGradePaisa,m.earningPaisa)!==m.grossPaisa||add(m.netPaisa,m.deductionPaisa)!==m.grossPaisa||add(m.grossPaisa,m.employerPaisa)!==m.totalCostPaisa)deny();
 // A generic salary label is insufficient: every used expense component needs
 // its own approved account/source mapping. Base+grade is indivisible here.
 if(chart?.schoolId!==m.schoolId||chart.fiscalYear!==fy||!ref(chart.classificationReference)||!ref(chart.budgetReference)||!ref(chart.accountingBasisReference)||chart.basis!=='school-cash-payment'||!Array.isArray(chart.accounts)||chart.accounts.length>150||!Array.isArray(chart.mappings)||chart.mappings.length>100||!Array.isArray(chart.budgets)||chart.budgets.length>150)deny();
 const accounts=new Map(),mappings=new Map(),budgets=new Map();
 for(const a of chart.accounts){
  if(!exact(a,['accountId','schoolId','type','active'])||!id(a.accountId)||accounts.has(a.accountId)||a.schoolId!==m.schoolId||a.active!==true||!['expense','bank','liability'].includes(a.type))deny();accounts.set(a.accountId,a);
 }
 for(const row of chart.mappings){
  if(!exact(row,PAYROLL_MAPPING_REQUIRED_COLUMNS)||!ref(row.role)||mappings.has(row.role)||!accounts.has(row.accountId)||!ref(row.evidenceReference))deny();
  const type=accounts.get(row.accountId).type;
  if(type==='expense'?(!/^[0-9]{5}$/.test(row.economicCode)||!id(row.fundingSourceId)):(row.economicCode!==null||row.fundingSourceId!==null))deny();
  mappings.set(row.role,row);
 }
 for(const budget of chart.budgets){
  if(!exact(budget,['accountId','economicCode','fundingSourceId','availablePaisa','evidenceReference'])||accounts.get(budget.accountId)?.type!=='expense'||!/^\d{5}$/.test(budget.economicCode)||!id(budget.fundingSourceId)||!money(budget.availablePaisa)||!ref(budget.evidenceReference))deny();
  const k=budget.accountId+'/'+budget.economicCode+'/'+budget.fundingSourceId;if(budgets.has(k))deny();budgets.set(k,budget.availablePaisa);
 }
 const lines=[],used=new Map();
 function line(role,type,amount){
  if(!amount)return;const a=mappings.get(role);if(!a||accounts.get(a.accountId)?.type!==type)deny();
  if(type==='expense'){
   const k=a.accountId+'/'+a.economicCode+'/'+a.fundingSourceId,n=add(used.get(k)??0,amount);if(!budgets.has(k)||n>budgets.get(k))deny();used.set(k,n);
  }
  lines.push({role,accountId:a.accountId,economicCode:a.economicCode,fundingSourceId:a.fundingSourceId,debitPaisa:type==='expense'?amount:0,creditPaisa:type==='expense'?0:amount});
 }
 line('expense:basePlusGrade','expense',m.basePlusGradePaisa);
 for(const [k,v] of Object.entries(m.earnings))line('expense:'+k,'expense',v);
 for(const [k,v] of Object.entries(m.employer))line('expense:'+k,'expense',v);
 line('bank:netSalary','bank',m.netPaisa);
 let assignedD=0,assignedE=0;
 for(const f of FUND_SCHEDULES){
  const d=sum(f.employee.map(k=>m.deductions[k]??0)),e=sum(f.employer.map(k=>m.employer[k]??0));
  if(!d&&!e)continue;
  // A generic loan/other/legacy CIT label cannot establish liability treatment.
  if(['loan','other','citLegacy'].includes(f.id))deny();
  assignedD=add(assignedD,d);assignedE=add(assignedE,e);line('payable:'+f.id,'liability',add(d,e));
 }
 if(assignedD!==m.deductionPaisa||assignedE!==m.employerPaisa||sum(lines.map(l=>l.debitPaisa))!==m.totalCostPaisa||sum(lines.map(l=>l.creditPaisa))!==m.totalCostPaisa)deny();
 return {format:'smss-direct-payroll-voucher-candidate-v1',schoolId:m.schoolId,fiscalYear:fy,monthId:m.monthId,voucherKey:base,date:b.depositDate,lines,totalDebitPaisa:m.totalCostPaisa,totalCreditPaisa:m.totalCostPaisa,bankCreditPaisa:m.netPaisa,remainingPayablesPaisa:add(m.deductionPaisa,m.employerPaisa),balanced:true,previewOnly:true,sourceRecordsIndependentlyVerified:false,officialMappingVerified:false,bankEvidenceExternallyVerified:false,postingAuthorized:false,paymentAuthorized:false,executionAllowed:false};
}

// Recompute from the immutable source records on every invocation. This is
// a read-only settlement projection, not an instruction to remit funds.
export function projectDirectPayrollSettlements(input,receipts=[]){
 const salary=projectDirectPayrollVoucher(input),m=input.month;
 if(!Array.isArray(receipts)||receipts.length>14)deny();
 const byFund=new Map(),vouchers=[];
 let settled=0;
 for(const pair of receipts){
  if(!exact(pair,['evidence','review']))deny();
  const e=pair.evidence,r=pair.review;
  if(!scoped(e,m)||e.schema!=='browser-salary-fund-evidence-v1'||e.staffId!==m.staffId||e.period!==m.period||!scoped(r,m)||r.schema!=='browser-salary-fund-evidence-review-v1'||r.decision!=='approve'||r.fundId!==e.fundId||r.evidenceId!==e.evidenceId||e.evidenceId!==salary.voucherKey+'-'+e.fundId||!ref(e.remittanceReference)||byFund.has(e.fundId))deny();
  if(typeof e.depositDate!=='string'||!/^(2083-(0[4-9]|1[0-2])|2084-0[1-3])-(0[1-9]|[12][0-9]|3[0-2])$/.test(e.depositDate)||e.depositDate<salary.date)deny();
  const f=FUND_SCHEDULES.find(x=>x.id===e.fundId);
  if(!f||['loan','other','citLegacy'].includes(f.id))deny();
  const employee=sum(f.employee.map(k=>m.deductions[k]??0)),employer=sum(f.employer.map(k=>m.employer[k]??0)),amount=add(employee,employer);
  if(!amount||e.employeePaisa!==employee||e.employerPaisa!==employer||e.amountPaisa!==amount)deny();
  const liability=salary.lines.find(x=>x.role==='payable:'+f.id);
  // A distinct approved settlement bank may be configured for each fund.
  const bank=input.chart.mappings.find(x=>x.role==='bank:remit:'+f.id);
  if(!liability||liability.creditPaisa!==amount||!bank||!input.chart.accounts.some(a=>a.accountId===bank.accountId&&a.type==='bank'))deny();
  const lines=[{...liability,debitPaisa:amount,creditPaisa:0},{role:bank.role,accountId:bank.accountId,economicCode:null,fundingSourceId:null,debitPaisa:0,creditPaisa:amount}];
  byFund.set(f.id,amount);settled=add(settled,amount);
  vouchers.push({voucherKey:e.evidenceId,date:e.depositDate,fundId:f.id,lines,totalDebitPaisa:amount,totalCreditPaisa:amount,expensePaisa:0,balanced:true,previewOnly:true,postingAuthorized:false,paymentAuthorized:false});
 }
 if(settled>salary.remainingPayablesPaisa)deny();
 const outstanding=salary.lines.filter(x=>x.role.startsWith('payable:')&&!byFund.has(x.role.slice(8))).map(x=>({fundId:x.role.slice(8),accountId:x.accountId,amountPaisa:x.creditPaisa}));
 if(sum(outstanding.map(x=>x.amountPaisa))!==salary.remainingPayablesPaisa-settled)deny();
 return {format:'smss-direct-payroll-settlement-candidate-v1',schoolId:m.schoolId,fiscalYear:fy,monthId:m.monthId,salary,vouchers:vouchers.sort((a,b)=>a.date.localeCompare(b.date)||a.voucherKey.localeCompare(b.voucherKey)),outstanding,settledPaisa:settled,remainingPayablesPaisa:salary.remainingPayablesPaisa-settled,totalBankCreditPaisa:add(salary.bankCreditPaisa,settled),totalExpensePaisa:salary.totalDebitPaisa,previewOnly:true,officialMappingVerified:false,bankEvidenceExternallyVerified:false,postingAuthorized:false,paymentAuthorized:false,executionAllowed:false};
}

// A single school-wide budget/bank snapshot for a bounded selected payroll batch.
// Never treats each staff member as having a separate copy of the same budget.
export function projectDirectPayrollBatch({chart,bankBalances,entries,asOf}){
 if(!Array.isArray(entries)||entries.length<1||entries.length>100||!Array.isArray(bankBalances)||bankBalances.length>150||typeof asOf!=='string'||!/^(2083-(0[4-9]|1[0-2])|2084-0[1-3])-(0[1-9]|[12][0-9]|3[0-2])$/.test(asOf))deny();
 const bank=new Map(),budget=new Map(),seen=new Set(),vouchers=[],outstanding=[];
 // Validate the common chart even before processing bank balances.
 const projects=entries.map(entry=>{
  if(!exact(entry,['month','review','bankEvidence','bankReview','receipts']))deny();
  return projectDirectPayrollSettlements({month:entry.month,review:entry.review,bankEvidence:entry.bankEvidence,bankReview:entry.bankReview,chart},entry.receipts);
 });
 for(const row of bankBalances){
  if(!exact(row,['accountId','availablePaisa','evidenceReference'])||!chart.accounts.some(a=>a.accountId===row.accountId&&a.type==='bank')||bank.has(row.accountId)||!money(row.availablePaisa)||!ref(row.evidenceReference))deny();
  bank.set(row.accountId,{...row,remainingPaisa:row.availablePaisa,usedPaisa:0});
 }
 for(const row of chart.budgets){
  const key=row.accountId+'/'+row.economicCode+'/'+row.fundingSourceId;
  budget.set(key,{...row,remainingPaisa:row.availablePaisa,usedPaisa:0});
 }
 let totalExpensePaisa=0,totalBankCreditPaisa=0,remainingPayablesPaisa=0;
 for(const p of projects){
  // Same staff/month, even a different corrected revision, is one obligation.
  if(seen.has(p.salary.voucherKey))deny();seen.add(p.salary.voucherKey);
  totalExpensePaisa=add(totalExpensePaisa,p.totalExpensePaisa);
  totalBankCreditPaisa=add(totalBankCreditPaisa,p.totalBankCreditPaisa);
  remainingPayablesPaisa=add(remainingPayablesPaisa,p.remainingPayablesPaisa);
  vouchers.push({...p.salary,kind:'salary'},...p.vouchers.map(v=>({...v,kind:'settlement',monthId:p.monthId})));
  outstanding.push(...p.outstanding.map(x=>({...x,monthId:p.monthId})));
 }
 vouchers.sort((a,b)=>a.date.localeCompare(b.date)||Number(b.kind==='salary')-Number(a.kind==='salary')||a.voucherKey.localeCompare(b.voucherKey));
 const ids=new Set();
 for(const v of vouchers){
  if(ids.has(v.voucherKey)||v.date>asOf)deny();ids.add(v.voucherKey);
  if(v.totalDebitPaisa!==v.totalCreditPaisa)deny();
  for(const line of v.lines){
   if(line.role.startsWith('expense:')){
    const row=budget.get(line.accountId+'/'+line.economicCode+'/'+line.fundingSourceId);
    if(!row||line.debitPaisa>row.remainingPaisa||line.creditPaisa)deny();
    row.remainingPaisa-=line.debitPaisa;row.usedPaisa=add(row.usedPaisa,line.debitPaisa);
   }else if(line.role.startsWith('bank:')){
    const row=bank.get(line.accountId);
    if(!row||line.creditPaisa>row.remainingPaisa||line.debitPaisa)deny();
    row.remainingPaisa-=line.creditPaisa;row.usedPaisa=add(row.usedPaisa,line.creditPaisa);
   }
  }
 }
 if(totalExpensePaisa!==add(totalBankCreditPaisa,remainingPayablesPaisa)||sum([...bank.values()].map(x=>x.usedPaisa))!==totalBankCreditPaisa||sum([...budget.values()].map(x=>x.usedPaisa))!==totalExpensePaisa||sum(outstanding.map(x=>x.amountPaisa))!==remainingPayablesPaisa)deny();
 return {format:'smss-direct-payroll-batch-candidate-v1',schoolId:chart.schoolId,fiscalYear:chart.fiscalYear,asOf,staffPeriods:entries.length,vouchers,budgets:[...budget.values()],bankBalances:[...bank.values()],outstanding,totalExpensePaisa,totalBankCreditPaisa,remainingPayablesPaisa,balanced:true,previewOnly:true,officialMappingVerified:false,bankBalanceIndependentlyVerified:false,sourceRecordsIndependentlyVerified:false,postingAuthorized:false,paymentAuthorized:false,executionAllowed:false};
}

// Reconcile ordinary ledger snapshot and selected direct payroll on one chart.
// Bounded snapshot is not a trusted production journal or completeness proof.
export function projectDirectPayrollCommonLedger({year,chart,entries}){
 const ordinary=boundedSummary(year);
 if(year.fiscalYear!==fy||chart?.schoolId!==year.schoolId||chart.fiscalYear!==year.fiscalYear||!Array.isArray(chart.accounts)||!Array.isArray(chart.budgets))deny();
 const rows=new Map(year.accounts.map(a=>{
  const t=year.totals.find(x=>x.accountId===a.id),o=year.opening.find(x=>x.accountId===a.id);
  return [a.id,{accountId:a.id,name:a.name,type:a.type,openingDebitPaisa:o?.debitPaisa??0,openingCreditPaisa:o?.creditPaisa??0,ordinaryDebitPaisa:t.debitPaisa,ordinaryCreditPaisa:t.creditPaisa,payrollDebitPaisa:0,payrollCreditPaisa:0}];
 }));
 const balance=r=>add(add(r.openingDebitPaisa,r.ordinaryDebitPaisa),r.payrollDebitPaisa)-add(add(r.openingCreditPaisa,r.ordinaryCreditPaisa),r.payrollCreditPaisa);
 for(const a of chart.accounts){
  const actual=year.accounts.find(x=>x.id===a.accountId);
  if(actual?.schoolId!==year.schoolId||actual.active!==true||actual.type!==a.type)deny();
 }
 const budgetTotals=new Map();
 for(const b of chart.budgets)budgetTotals.set(b.accountId,add(budgetTotals.get(b.accountId)??0,b.availablePaisa));
 for(const [accountId,available] of budgetTotals){
  const r=rows.get(accountId),approved=year.budgets.find(x=>x.accountId===accountId);
  if(r?.type!=='expense'||!approved||available>approved.approvedPaisa-r.ordinaryDebitPaisa)deny();
 }
 const bankBalances=chart.accounts.filter(a=>a.type==='bank').map(a=>({accountId:a.accountId,availablePaisa:balance(rows.get(a.accountId)),evidenceReference:'Supplied ordinary snapshot, not independently verified'}));
 const batch=projectDirectPayrollBatch({chart,bankBalances,entries,asOf:year.asOf});
 const bankMovements=[];
 for(const v of batch.vouchers){
  if(year.lastApprovedDate&&v.date<year.lastApprovedDate)deny();
  for(const l of v.lines){
   const r=rows.get(l.accountId);if(!r)deny();
   r.payrollDebitPaisa=add(r.payrollDebitPaisa,l.debitPaisa);r.payrollCreditPaisa=add(r.payrollCreditPaisa,l.creditPaisa);
   if(r.type==='bank'){
    const remaining=balance(r);if(remaining<0)deny();
    bankMovements.push({voucherKey:v.voucherKey,accountId:r.accountId,date:v.date,withdrawalPaisa:l.creditPaisa,balancePaisa:remaining});
   }else if(r.type==='expense'){
    const b=year.budgets.find(x=>x.accountId===r.accountId);
    if(!b||add(r.ordinaryDebitPaisa,r.payrollDebitPaisa)>b.approvedPaisa||r.payrollCreditPaisa)deny();
   }else if(r.type==='liability'){
    if(balance(r)>0)deny();
   }else deny();
  }
 }
 const ledger=[...rows.values()].map(r=>({...r,debitPaisa:add(r.ordinaryDebitPaisa,r.payrollDebitPaisa),creditPaisa:add(r.ordinaryCreditPaisa,r.payrollCreditPaisa),closingDebitPaisa:Math.max(0,balance(r)),closingCreditPaisa:Math.max(0,-balance(r))}));
 const debitPaisa=sum(ledger.map(r=>r.closingDebitPaisa)),creditPaisa=sum(ledger.map(r=>r.closingCreditPaisa));
 const cashBankPaisa=sum(ledger.filter(r=>['cash','bank'].includes(r.type)).map(r=>r.closingDebitPaisa));
 const expensePaisa=sum(ledger.filter(r=>r.type==='expense').map(r=>r.debitPaisa));
 if(debitPaisa!==creditPaisa||cashBankPaisa!==ordinary.cashBankPaisa-batch.totalBankCreditPaisa||expensePaisa!==add(ordinary.expensePaisa,batch.totalExpensePaisa))deny();
 return {format:'smss-direct-payroll-common-ledger-preview-v1',schoolId:year.schoolId,fiscalYear:year.fiscalYear,asOf:year.asOf,ordinaryRevision:year.revision,ordinaryVoucherCount:year.approvedCount,payrollVoucherCount:batch.vouchers.length,ledger,bankMovements,budget:year.budgets.map(b=>({...b,ordinaryExpensePaisa:rows.get(b.accountId).ordinaryDebitPaisa,payrollExpensePaisa:rows.get(b.accountId).payrollDebitPaisa,remainingPaisa:b.approvedPaisa-add(rows.get(b.accountId).ordinaryDebitPaisa,rows.get(b.accountId).payrollDebitPaisa)})),batch,summary:{incomePaisa:ordinary.incomePaisa,expensePaisa,cashBankPaisa,payrollOutstandingPaisa:batch.remainingPayablesPaisa,advancePaisa:ordinary.advancePaisa,depositPaisa:ordinary.depositPaisa},trialBalance:{debitPaisa,creditPaisa,balanced:true},previewOnly:true,officialReport:false,sourceCompletenessVerified:false,postingAuthorized:false,paymentAuthorized:false,executionAllowed:false};
}
