// Synthetic payroll posting lifecycle planner; NOT an executor.
// The ordinary ledger remains untouched. The overlay is bound to an exact
// ordinary-year snapshot and chart. A future trusted transaction must read
// all state from private storage and separately authenticate the reviewer.
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {projectPayrollLedger} from './nepal-payroll-ledger-bridge.mjs';
import {payrollCashBookDraft} from './nepal-payroll-cashbook-draft.mjs';
const deny=()=>{throw Error('Synthetic payroll posting lifecycle mismatch');};
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const digest=v=>createHash('sha256').update(JSON.stringify(canonical(v))).digest('hex');
const fields=['format','schoolId','fiscalYear','month','emulatorOnly','postingAuthorized','paymentAuthorized','accountMappingVerified','totalCostPaisa','recognition','settlements','outstanding','settledPaisa','outstandingPaisa'];
const pick=(o,ks)=>Object.fromEntries(ks.map(k=>[k,o[k]]));
function journalCopy(j){
 // Explicitly omit employee, bank directory and evidence reference details.
 const v=x=>({...pick(x,['id','date','description','balanced','postingAuthorized','totalDebitPaisa','totalCreditPaisa']),lines:x.lines.map(l=>pick(l,['accountRole','debitPaisa','creditPaisa']))});
 const k={...pick(j,fields),recognition:v(j.recognition),settlements:j.settlements.map(v).sort((a,b)=>a.id.localeCompare(b.id)),outstanding:j.outstanding.map(x=>pick(x,['accountRole','amountPaisa'])).sort((a,b)=>a.accountRole.localeCompare(b.accountRole))};
 // Description is fixed by role, not copied from external evidence.
 k.recognition.description='Payroll recognition';
 for(const s of k.settlements)s.description='Payroll settlement';
 if(payrollCashBookDraft(k).blocked)deny();
 return k;
}
function stateOf({year,mapping,journals,revision}){
 const p=projectPayrollLedger({year,mapping,journals});
 const vouchers=journals.flatMap(j=>payrollCashBookDraft(j).vouchers).sort((a,b)=>a.date.localeCompare(b.date)||Number(b.id.endsWith('-payment'))-Number(a.id.endsWith('-payment'))||a.id.localeCompare(b.id));
 return {format:'smss-payroll-posting-rehearsal-state-v1',schoolId:year.schoolId,fiscalYear:year.fiscalYear,baseDigest:digest(year),mappingDigest:digest(mapping),revision,journals,voucherIds:vouchers.map(v=>v.id),lastDate:vouchers.at(-1).date,totals:{expensePaisa:p.payrollExpensePaisa,bankOutflowPaisa:p.payrollBankOutflowPaisa,outstandingPaisa:p.outstandingPaisa,projectedCashBankPaisa:p.summary.cashBankPaisa,trialBalance:p.trialBalance},syntheticOnly:true,postingAuthorized:false,paymentAuthorized:false,executionAllowed:false};
}
export function planPayrollPostingRehearsal({year,mapping,prior=null,journal,expectedRevision}){
 if(!year||!mapping||!journal||!Number.isSafeInteger(expectedRevision)||expectedRevision<0||expectedRevision>=Number.MAX_SAFE_INTEGER)deny();
 if(journal.schoolId!==year.schoolId||journal.fiscalYear!==year.fiscalYear)deny();
 const nextJournal=journalCopy(journal);
 const nextDraft=payrollCashBookDraft(nextJournal);
 let journals=[],old=null,oldIds=new Set();
 if(prior===null){if(expectedRevision!==0)deny();}
 else{
  if(prior.revision!==expectedRevision||expectedRevision<1||!Array.isArray(prior.journals)||!prior.journals.length||prior.journals.length>12)deny();
  journals=prior.journals.map(journalCopy);
  const verified=stateOf({year,mapping,journals,revision:expectedRevision});
  if(!isDeepStrictEqual(prior,verified))deny();
  old=journals.find(j=>j.month===nextJournal.month)??null;
  oldIds=new Set(prior.voucherIds);
  if(old){
   if(!isDeepStrictEqual(old.recognition,nextJournal.recognition)||old.totalCostPaisa!==nextJournal.totalCostPaisa)deny();
   for(const s of old.settlements)if(!isDeepStrictEqual(s,nextJournal.settlements.find(v=>v.id===s.id)))deny();
  }
 }
 const fresh=nextDraft.vouchers.filter(v=>!oldIds.has(v.id));
 if(!fresh.length||fresh.some(v=>prior&&v.date<prior.lastDate))deny();
 if(old&&fresh.some(v=>v.id.endsWith('-payment')))deny();
 if(!old&&!fresh.some(v=>v.id.endsWith('-payment')))deny();
 journals=[...journals.filter(j=>j.month!==nextJournal.month),nextJournal].sort((a,b)=>a.month.localeCompare(b.month));
 const state=stateOf({year,mapping,journals,revision:expectedRevision+1});
 const expenseDelta=state.totals.expensePaisa-(prior?.totals.expensePaisa??0),bankDelta=state.totals.bankOutflowPaisa-(prior?.totals.bankOutflowPaisa??0),liabilityDelta=state.totals.outstandingPaisa-(prior?.totals.outstandingPaisa??0);
 if(expenseDelta<0||bankDelta<=0||expenseDelta!==bankDelta+liabilityDelta||old&&expenseDelta!==0)deny();
 return {state,addedVoucherIds:fresh.map(v=>v.id).sort(),expenseDeltaPaisa:expenseDelta,bankDeltaPaisa:bankDelta,liabilityDeltaPaisa:liabilityDelta,baseLedgerUnchanged:true,syntheticOnly:true,postingAuthorized:false,paymentAuthorized:false,executionAllowed:false};
}
