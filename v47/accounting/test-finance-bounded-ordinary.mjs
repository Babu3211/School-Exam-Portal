import assert from 'node:assert/strict';
import {initializeBoundedYear,planBoundedOrdinary,boundedSummary} from './finance-bounded-ordinary.mjs';
const schoolId='000000041',fiscalYear='2083/84',scope={schoolId,fiscalYear},school={id:schoolId,active:true};
const accounts=[['bank','bank'],['cash','cash'],['grant','income'],['expense','expense']].map(([id,type])=>({schoolId,id,name:id,type,active:true}));
let year=initializeBoundedYear({...scope,asOf:'2084-03-30',accounts,budgets:[{...scope,accountId:'expense',approvedPaisa:10000000}]});
const records=new Map(),references=new Map(),audit=new Map();
let n=0;const ok=x=>{assert.ok(x);n++},reject=f=>{assert.throws(f);n++};
function source(id,kind='income',amount='100',date='2083-04-01',cashAccountId='bank',reference=id){return {type:'transaction',data:{...scope,id,date,kind,description:'नमुना',reference,amount,cashAccountId,otherAccountId:kind==='income'?'grant':'expense'}}}
function plan(action,id,src,actorUid=action==='approve'?'head':'maker',overrides={}){
 return planBoundedOrdinary({...scope,school,grant:{schoolId,uid:actorUid,role:actorUid==='head'?'approver':'accountant',active:true},actorUid,year,old:records.get(id)??null,command:{action,recordId:id,expectedRevision:records.get(id)?.revision??0,expectedYearRevision:year.revision,...(src?{source:src}:{})},serverTime:'2026-11-30T00:00:00.000Z',...overrides});
}
function apply(p){
 // Test only: model exact document preconditions without a full scan.
 const old=records.get(p.record.id);
 if(p.previousReferencePath&&references.get(p.previousReferencePath)!==p.record.id)throw Error('Index mismatch');
 if(p.referencePath!==p.previousReferencePath&&references.has(p.referencePath))throw Error('Duplicate reference');
 const auditPath=p.changes.find(c=>c.path.includes('/audit/')).path;
 if(audit.has(auditPath))throw Error('Audit collision');
 if(p.previousReferencePath&&p.previousReferencePath!==p.referencePath)references.delete(p.previousReferencePath);
 references.set(p.referencePath,p.record.id);records.set(p.record.id,p.record);audit.set(auditPath,true);year=p.year;
}
const process=(id,src)=>{apply(plan('create',id,src));apply(plan('submit',id));apply(plan('approve',id));};
for(let i=0;i<1000;i++)process('income-'+i,source('income-'+i));
ok(year.recordCount===1000);ok(year.approvedCount===1000);ok(year.revision===3000);ok(audit.size===3000);ok(references.size===1000);ok(boundedSummary(year).incomePaisa===10000000);ok(boundedSummary(year).cashBankPaisa===10000000);
process('expense-1',source('expense-1','expense','250','2083-04-02'));
ok(boundedSummary(year).expensePaisa===25000);ok(boundedSummary(year).cashBankPaisa===9975000);ok(boundedSummary(year).trialBalance.balanced);
reject(()=>apply(plan('create','duplicate',source('duplicate','income','1','2083-04-03','bank','income-0'))));
ok(!records.has('duplicate'));ok(year.revision===3003);
reject(()=>plan('create','bad',source('bad','income','0')));
reject(()=>plan('create','wrong',source('wrong'),undefined,{school:{id:'000000042',active:true}}));
reject(()=>plan('create','wrong',source('wrong'),undefined,{year:{...year,schoolId:'000000042'}}));
apply(plan('create','backdated',source('backdated')));apply(plan('submit','backdated'));reject(()=>plan('approve','backdated'));
apply(plan('create','cash-over',source('cash-over','expense','1','2083-04-03','cash')));apply(plan('submit','cash-over'));reject(()=>plan('approve','cash-over'));
apply(plan('create','budget-over',source('budget-over','expense','100001','2083-04-03')));apply(plan('submit','budget-over'));reject(()=>plan('approve','budget-over'));
reject(()=>plan('edit','income-0',source('income-0')));
reject(()=>boundedSummary({...year,totals:year.totals.map(t=>t.accountId==='grant'?{...t,creditPaisa:t.creditPaisa+1}:t)}));
ok(boundedSummary(year).voucherCount===1001);ok(boundedSummary(year).incomePaisa===10000000);
console.log('PASS '+n+' bounded ordinary voucher assertions across 1000 approved income transactions');
