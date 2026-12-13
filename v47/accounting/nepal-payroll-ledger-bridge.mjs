// Read-only bridge from approved-evidence payroll drafts to a bounded ordinary
// ledger snapshot. Synthetic account mappings only; never stores or posts data.
// The ordinary ledger continues to reject payroll liability movements.
import {boundedSummary} from './finance-bounded-ordinary.mjs';
import {payrollCashBookDraft} from './nepal-payroll-cashbook-draft.mjs';
import {FUND_SCHEDULES} from './nepal-payroll-fund-report.mjs';
const fail=()=>{throw Error('तलब र लेखा खाता मिलेन।');};
const money=x=>Number.isSafeInteger(x)&&x>=0;
const add=(a,b)=>{const n=a+b;if(!money(n))fail();return n;};
const dateOK=(x,fy)=>typeof x==='string'&&/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[0-2])$/.test(x)&&((x.slice(0,4)===fy.slice(0,4)&&x.slice(5,7)>='04')||(x.slice(0,4)===String(Number(fy.slice(0,4))+1)&&x.slice(5,7)<='03'));
const roleType=r=>r==='bank-clearing'?'bank':['salary-expense','employer-contribution-expense'].includes(r)?'expense':FUND_SCHEDULES.some(f=>r==='deduction-payable:'+f.id)?'liability':null;
export function projectPayrollLedger({year,journals,mapping}){
 const base=boundedSummary(year),{schoolId,fiscalYear,asOf}=year;
 if(fiscalYear!=='2083/84'||!Array.isArray(journals)||!journals.length||journals.length>12||mapping?.schoolId!==schoolId||mapping.fiscalYear!==fiscalYear||mapping.syntheticOnly!==true||mapping.officialMappingVerified!==false||!Array.isArray(mapping.rows)||mapping.rows.length>FUND_SCHEDULES.length+3)fail();
 const accounts=new Map(year.accounts.map(a=>[a.id,a])),roles=new Map(),usedAccounts=new Set();
 for(const m of mapping.rows){
  const a=accounts.get(m?.accountId),type=roleType(m?.role);
  if(!type||roles.has(m.role)||usedAccounts.has(m.accountId)||a?.type!==type||a.schoolId!==schoolId||a.active!==true)fail();
  roles.set(m.role,m.accountId);usedAccounts.add(m.accountId);
 }
 const months=new Set(),ids=new Set(),vouchers=[];
 for(const j of journals){
  if(j?.schoolId!==schoolId||j.fiscalYear!==fiscalYear||months.has(j.month)||!dateOK(j.month+'-01',fiscalYear))fail();
  months.add(j.month);const draft=payrollCashBookDraft(j);
  if(draft.blocked)fail();
  for(const v of draft.vouchers){
   if(ids.has(v.id)||!dateOK(v.date,fiscalYear)||v.date>asOf||year.lastApprovedDate&&v.date<year.lastApprovedDate)fail();
   ids.add(v.id);vouchers.push({...v,payrollMonth:j.month,lines:v.lines.map(l=>{
    const accountId=roles.get(l.accountRole);if(!accountId)fail();return {...l,accountId};
   })});
  }
 }
 vouchers.sort((a,b)=>a.date.localeCompare(b.date)||Number(b.id.endsWith('-payment'))-Number(a.id.endsWith('-payment'))||a.id.localeCompare(b.id));
 const ledger=new Map(year.totals.map(t=>{
  const a=accounts.get(t.accountId),o=year.opening.find(o=>o.accountId===t.accountId);
  return [t.accountId,{...t,name:a.name,type:a.type,openingDebitPaisa:o?.debitPaisa??0,openingCreditPaisa:o?.creditPaisa??0,payrollDebitPaisa:0,payrollCreditPaisa:0}];
 }));
 const balance=r=>add(r.openingDebitPaisa,r.debitPaisa)-add(r.openingCreditPaisa,r.creditPaisa);
 // Track each payroll month's withholding separately, never use another
 // month's liability or opening balances to cover a missing payment.
 const payables=new Map(),monthly=new Map(),bankRows=[],monthlyAccounts=new Map();
 let payrollExpensePaisa=0,payrollBankOutflowPaisa=0;
 for(const v of vouchers){
  const month=v.date.slice(0,7),m=monthly.get(month)??{month,expensePaisa:0,bankOutflowPaisa:0,deductionCreditPaisa:0,deductionDebitPaisa:0};
  for(const l of v.lines){
   const r=ledger.get(l.accountId);if(!r)fail();
   r.debitPaisa=add(r.debitPaisa,l.debitPaisa);r.creditPaisa=add(r.creditPaisa,l.creditPaisa);
   r.payrollDebitPaisa=add(r.payrollDebitPaisa,l.debitPaisa);r.payrollCreditPaisa=add(r.payrollCreditPaisa,l.creditPaisa);
   const k=month+'|'+r.accountId,ma=monthlyAccounts.get(k)??{month,accountId:r.accountId,name:r.name,type:r.type,debitPaisa:0,creditPaisa:0};
   ma.debitPaisa=add(ma.debitPaisa,l.debitPaisa);ma.creditPaisa=add(ma.creditPaisa,l.creditPaisa);monthlyAccounts.set(k,ma);
   if(r.type==='expense'){
    const budget=year.budgets.find(b=>b.accountId===r.accountId);
    if(!budget||r.debitPaisa>budget.approvedPaisa||l.creditPaisa)fail();
    m.expensePaisa=add(m.expensePaisa,l.debitPaisa);payrollExpensePaisa=add(payrollExpensePaisa,l.debitPaisa);
   }else if(r.type==='bank'){
    if(balance(r)<0||l.debitPaisa)fail();
    m.bankOutflowPaisa=add(m.bankOutflowPaisa,l.creditPaisa);payrollBankOutflowPaisa=add(payrollBankOutflowPaisa,l.creditPaisa);
    bankRows.push({date:v.date,payrollMonth:v.payrollMonth,voucherId:v.id,accountId:r.accountId,withdrawalPaisa:l.creditPaisa,balancePaisa:balance(r)});
   }else if(r.type==='liability'){
    const key=v.payrollMonth+'|'+l.accountRole;
    const remaining=add(payables.get(key)??0,l.creditPaisa)-l.debitPaisa;
    if(remaining<0||balance(r)>0)fail();payables.set(key,remaining);
    m.deductionCreditPaisa=add(m.deductionCreditPaisa,l.creditPaisa);
    m.deductionDebitPaisa=add(m.deductionDebitPaisa,l.debitPaisa);
   }else fail();
  }
  monthly.set(month,m);
 }
 const rows=[...ledger.values()].map(r=>({...r,closingDebitPaisa:Math.max(0,balance(r)),closingCreditPaisa:Math.max(0,-balance(r))}));
 const debitPaisa=rows.reduce((n,r)=>add(n,r.closingDebitPaisa),0),creditPaisa=rows.reduce((n,r)=>add(n,r.closingCreditPaisa),0);
 const outstandingPaisa=[...payables.values()].reduce(add,0);
 const totalExpected=journals.reduce((n,j)=>add(n,j.outstandingPaisa),0);
 if(debitPaisa!==creditPaisa||outstandingPaisa!==totalExpected||payrollExpensePaisa!==add(payrollBankOutflowPaisa,outstandingPaisa))fail();
 return {schoolId,fiscalYear,asOf,baseRevision:year.revision,payrollMonths:[...months].sort(),ledger:rows,bankRows,monthly:[...monthly.values()],monthlyAccounts:[...monthlyAccounts.values()],budget:year.budgets.map(b=>({...b,baseExpensePaisa:ledger.get(b.accountId).debitPaisa-ledger.get(b.accountId).payrollDebitPaisa,payrollExpensePaisa:ledger.get(b.accountId).payrollDebitPaisa,expensePaisa:ledger.get(b.accountId).debitPaisa,remainingPaisa:b.approvedPaisa-ledger.get(b.accountId).debitPaisa})),payrollExpensePaisa,payrollBankOutflowPaisa,outstandingPaisa,summary:{expensePaisa:add(base.expensePaisa,payrollExpensePaisa),cashBankPaisa:base.cashBankPaisa-payrollBankOutflowPaisa},trialBalance:{debitPaisa,creditPaisa,balanced:true},previewOnly:true,syntheticOnly:true,officialReport:false,accountMappingVerified:false,postingAuthorized:false,paymentAuthorized:false,executionAllowed:false};
}
