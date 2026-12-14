import assert from 'node:assert/strict';
import {projectDirectPayrollVoucher as project,projectDirectPayrollSettlements as settle,projectDirectPayrollBatch as batch,projectDirectPayrollCommonLedger as common} from './finance-browser-payroll-voucher-candidate.mjs';
const schoolId='000000001',fiscalYear='2083/84',monthId='2083-84-staff-01-r1',scope={schoolId,fiscalYear,monthId,makerUid:'maker',approverUid:'reviewer'};
const month={...scope,schema:'browser-salary-month-proposal-v1',staffId:'staff',period:1,basePlusGradePaisa:3000000,earnings:{dearness:100000},deductions:{tax:10000,pfEmployee:300000},employer:{pfEmployer:300000},earningPaisa:100000,deductionPaisa:310000,employerPaisa:300000,grossPaisa:3100000,netPaisa:2790000,totalCostPaisa:3400000};
const review={...scope,schema:'browser-salary-month-review-v1',decision:'approve'},bankEvidence={...scope,schema:'browser-salary-bank-evidence-v1',evidenceId:'2083-84-staff-01',staffId:'staff',period:1,amountPaisa:2790000,depositDate:'2083-04-30',bankReference:'synthetic bank reference'},bankReview={...scope,schema:'browser-salary-bank-evidence-review-v1',evidenceId:bankEvidence.evidenceId,decision:'approve'};
const accounts=[['salary','expense'],['bank','bank'],['epf','liability'],['tax','liability']].map(([accountId,type])=>({schoolId,accountId,type,active:true}));
const row=(role,accountId,economicCode=null,fundingSourceId=null)=>({role,accountId,economicCode,fundingSourceId,evidenceReference:'Synthetic mapping evidence'});
// Arbitrary fixture codes, intentionally not official classification.
const chart={schoolId,fiscalYear,classificationReference:'Synthetic classification',budgetReference:'Synthetic budget',accountingBasisReference:'Synthetic basis',basis:'school-cash-payment',accounts,mappings:[row('expense:basePlusGrade','salary','00001','grant'),row('expense:dearness','salary','00002','grant'),row('expense:pfEmployer','salary','00003','grant'),row('bank:netSalary','bank'),row('payable:epf','epf'),row('payable:tax','tax')],budgets:['00001','00002','00003'].map(economicCode=>({accountId:'salary',economicCode,fundingSourceId:'grant',availablePaisa:3000000,evidenceReference:'Synthetic budget row'}))};
const input={month,review,bankEvidence,bankReview,chart},original=structuredClone(input),p=project(input);
assert.equal(p.totalDebitPaisa,3400000);assert.equal(p.totalCreditPaisa,3400000);assert.equal(p.bankCreditPaisa,2790000);assert.equal(p.remainingPayablesPaisa,610000);assert.equal(p.lines.length,6);assert.equal(p.voucherKey,'2083-84-staff-01');assert.equal(p.postingAuthorized,false);assert.equal(p.officialMappingVerified,false);assert.deepEqual(input,original);
const no=change=>assert.throws(()=>project({...input,...change}));
no({review:{...review,decision:'return'}});no({bankReview:{...bankReview,decision:'return'}});no({bankReview:{...bankReview,schoolId:'000000002'}});no({bankEvidence:{...bankEvidence,amountPaisa:1}});no({bankEvidence:{...bankEvidence,depositDate:'2083-03-30'}});no({bankEvidence:{...bankEvidence,evidenceId:monthId}});no({month:{...month,netPaisa:1}});no({month:{...month,earnings:{grade:100000}}});no({month:{...month,deductions:{tax:10000,loan:300000}}});no({chart:{...chart,mappings:chart.mappings.filter(x=>x.role!=='expense:dearness')}});no({chart:{...chart,budgets:chart.budgets.slice(1)}});no({chart:{...chart,budgets:chart.budgets.map(x=>({...x,availablePaisa:1}))}});no({chart:{...chart,classificationReference:''}});no({chart:{...chart,accounts:accounts.map(x=>({...x,schoolId:'000000002'}))}});no({chart:{...chart,mappings:[...chart.mappings,chart.mappings[0]]}});no({chart:{...chart,mappings:chart.mappings.map(x=>x.role==='payable:epf'?{...x,accountId:'bank'}:x)}});no({chart:{...chart,mappings:chart.mappings.map(x=>x.role==='expense:dearness'?{...x,economicCode:'abc'}:x)}});
const shared={...chart,mappings:chart.mappings.map(x=>x.role==='expense:dearness'?{...x,economicCode:'00001'}:x)};no({chart:shared});
assert.equal(project({...input,chart:{...shared,budgets:shared.budgets.map(x=>x.economicCode==='00001'?{...x,availablePaisa:3100000}:x)}}).balanced,true);
console.log('PASS direct payroll voucher candidate: approved revision and bank evidence, component-level account/funding mapping, shared budget, balanced debits/credits, unsafe mappings refused; NO POSTING');

const settlementInput={...input,chart:{...chart,mappings:[...chart.mappings,row('bank:remit:epf','bank'),row('bank:remit:tax','bank')]}};
const evidence=(fundId,employeePaisa,employerPaisa)=>({...scope,schema:'browser-salary-fund-evidence-v1',evidenceId:'2083-84-staff-01-'+fundId,staffId:'staff',period:1,fundId,employeePaisa,employerPaisa,amountPaisa:employeePaisa+employerPaisa,remittanceReference:'Synthetic remittance',depositDate:'2083-05-02'});
const pair=e=>({evidence:e,review:{...scope,schema:'browser-salary-fund-evidence-review-v1',fundId:e.fundId,evidenceId:e.evidenceId,decision:'approve'}});
const epf=pair(evidence('epf',300000,300000)),tax=pair(evidence('tax',10000,0));
const initial=settle(settlementInput);assert.equal(initial.remainingPayablesPaisa,610000);assert.equal(initial.vouchers.length,0);
const partial=settle(settlementInput,[epf]);assert.equal(partial.remainingPayablesPaisa,10000);assert.equal(partial.settledPaisa,600000);assert.equal(partial.totalExpensePaisa,3400000);assert.equal(partial.totalBankCreditPaisa,3390000);assert.deepEqual(partial.outstanding,[{fundId:'tax',accountId:'tax',amountPaisa:10000}]);assert.equal(partial.vouchers[0].lines[0].debitPaisa,600000);assert.equal(partial.vouchers[0].expensePaisa,0);
const complete=settle(settlementInput,[tax,epf]);assert.equal(complete.remainingPayablesPaisa,0);assert.equal(complete.totalBankCreditPaisa,3400000);assert.equal(complete.totalExpensePaisa,3400000);assert.equal(complete.postingAuthorized,false);
assert.deepEqual(complete,settle(settlementInput,[epf,tax]));
assert.throws(()=>settle(input,[epf]));assert.throws(()=>settle(settlementInput,[epf,epf]));assert.throws(()=>settle(settlementInput,[{...epf,evidence:{...epf.evidence,employeePaisa:299999,employerPaisa:300001}}]));assert.throws(()=>settle(settlementInput,[{...epf,evidence:{...epf.evidence,depositDate:'2083-04-29'}}]));assert.throws(()=>settle(settlementInput,[{...epf,review:{...epf.review,decision:'return'}}]));assert.throws(()=>settle(settlementInput,[{...epf,review:{...epf.review,schoolId:'000000002'}}]));assert.throws(()=>settle(settlementInput,[{...epf,evidence:{...epf.evidence,monthId:'2083-84-staff-01'}}]));
console.log('PASS direct payroll fund settlement candidate: exact separate contributions, approved evidence, deterministic unique vouchers, outstanding reconciliation, no duplicate expense or posting');

const commonChart={...settlementInput.chart,budgets:chart.budgets.map(x=>({...x,availablePaisa:x.availablePaisa*2}))};
const entry={month,review,bankEvidence,bankReview,receipts:[epf,tax]};
const secondId='2083-84-staff2-01',secondScope={...scope,monthId:secondId};
const second={month:{...month,...secondScope,staffId:'staff2'},review:{...review,...secondScope},bankEvidence:{...bankEvidence,...secondScope,staffId:'staff2',evidenceId:secondId},bankReview:{...bankReview,...secondScope,evidenceId:secondId},receipts:[]};
const batchInput={chart:commonChart,bankBalances:[{accountId:'bank',availablePaisa:6190000,evidenceReference:'Synthetic shared balance'}],entries:[entry,second],asOf:'2083-05-02'};
const before=structuredClone(batchInput),result=batch(batchInput);
assert.equal(result.staffPeriods,2);assert.equal(result.totalExpensePaisa,6800000);assert.equal(result.totalBankCreditPaisa,6190000);assert.equal(result.remainingPayablesPaisa,610000);assert.equal(result.bankBalances[0].remainingPaisa,0);assert.equal(result.budgets.find(b=>b.economicCode==='00001').remainingPaisa,0);assert.equal(result.vouchers.length,4);assert.equal(result.postingAuthorized,false);assert.deepEqual(batchInput,before);
assert.throws(()=>batch({...batchInput,chart:settlementInput.chart})); // each row fits but combined exceeds budget
assert.throws(()=>batch({...batchInput,bankBalances:[{...batchInput.bankBalances[0],availablePaisa:6189999}]}));
assert.throws(()=>batch({...batchInput,entries:[entry,entry]}));
assert.throws(()=>batch({...batchInput,entries:[entry,{...entry,month:{...month,monthId:'2083-84-staff-01-r2'}}]}));
assert.throws(()=>batch({...batchInput,bankBalances:[]}));
assert.throws(()=>batch({...batchInput,asOf:'2083-04-30'}));
assert.throws(()=>batch({...batchInput,bankBalances:[...batchInput.bankBalances,...batchInput.bankBalances]}));
assert.throws(()=>batch({...batchInput,entries:Array(101).fill(entry)}));
console.log('PASS selected multi-staff direct payroll batch shares actual supplied budget and bank snapshot, preserves unsettled liability and denies cumulative overspend; preview only');

import {initializeBoundedYear} from './finance-bounded-ordinary.mjs';
const ordinaryAccounts=[['bank','bank'],['salary','expense'],['epf','liability'],['tax','liability'],['capital','equity'],['grantIncome','income']].map(([id,type])=>({id,type,name:id,schoolId,active:true}));
const opening=[{schoolId,fiscalYear,accountId:'bank',debitPaisa:6090000,creditPaisa:0},{schoolId,fiscalYear,accountId:'capital',debitPaisa:0,creditPaisa:6090000}];
const y=initializeBoundedYear({schoolId,fiscalYear,asOf:'2083-05-02',accounts:ordinaryAccounts,opening,budgets:[{schoolId,fiscalYear,accountId:'salary',approvedPaisa:6900000}]});
const ordinaryYear={...y,revision:2,recordCount:2,approvedCount:2,lastApprovedDate:'2083-04-01',totals:y.totals.map(t=>({...t,debitPaisa:t.accountId==='bank'?200000:t.accountId==='salary'?100000:0,creditPaisa:t.accountId==='bank'?100000:t.accountId==='grantIncome'?200000:0}))};
const mappedChart={...commonChart,budgets:commonChart.budgets.map(x=>({...x,availablePaisa:{'00001':6000000,'00002':200000,'00003':600000}[x.economicCode]}))};
const sharedInput={year:ordinaryYear,chart:mappedChart,entries:[entry,second]},sharedBefore=structuredClone(sharedInput),combined=common(sharedInput);
assert.equal(combined.summary.incomePaisa,200000);assert.equal(combined.summary.expensePaisa,6900000);assert.equal(combined.summary.cashBankPaisa,0);assert.equal(combined.summary.payrollOutstandingPaisa,610000);assert.equal(combined.trialBalance.debitPaisa,6900000);assert.equal(combined.trialBalance.creditPaisa,6900000);assert.equal(combined.budget[0].remainingPaisa,0);assert.equal(combined.ledger.find(r=>r.accountId==='epf').closingCreditPaisa,600000);assert.equal(combined.ledger.find(r=>r.accountId==='tax').closingCreditPaisa,10000);assert.equal(combined.bankMovements.at(-1).balancePaisa,0);assert.equal(combined.postingAuthorized,false);assert.deepEqual(sharedInput,sharedBefore);
assert.throws(()=>common({...sharedInput,chart:commonChart}));
assert.throws(()=>common({...sharedInput,year:{...ordinaryYear,lastApprovedDate:'2083-05-01'}}));
assert.throws(()=>common({...sharedInput,chart:{...mappedChart,schoolId:'000000002'}}));
assert.throws(()=>common({...sharedInput,entries:[entry,entry]}));
assert.throws(()=>common({...sharedInput,year:{...ordinaryYear,budgets:[{...ordinaryYear.budgets[0],approvedPaisa:6899999}]}}));
console.log('PASS ordinary and direct payroll common ledger: one remaining bank and budget, balanced trial, ordinary totals retained, unpaid fund liability, no writes');

import {directCommonLedgerReports,directCommonLedgerWorkbook} from './finance-browser-common-ledger-reports.mjs';
const reportSet=directCommonLedgerReports(sharedInput),rr=reportSet.reports;
assert.equal(Object.keys(rr).length,9);
assert.deepEqual(rr.monthly.rows,[['2083-04',0,68000,55800,12200,0,0,55800,12200],['2083-05',12200,0,0,0,6100,6100,6100,6100]]);
assert.deepEqual(directCommonLedgerReports({...sharedInput,entries:[second,entry]}).reports.monthly.rows,rr.monthly.rows);
assert.deepEqual(directCommonLedgerReports({...sharedInput,entries:[{...entry,receipts:[]},second]}).reports.monthly.rows,[['2083-04',0,68000,55800,12200,0,0,55800,12200]]);
assert.ok(rr.monthly.metadata.at(-1).includes('पूर्ण विद्यालयको मासिक आय व्यय होइन'));
assert.deepEqual(rr.trial.rows.at(-1),['','जम्मा',69000,69000]);
assert.deepEqual(rr.budget.rows[0],['salary',69000,1000,68000,0]);
assert.deepEqual(rr.bank.rows.at(-1).slice(-2),[100,0]);
assert.equal(rr.vouchers.rows.reduce((n,r)=>n+Math.round(r[8]*100),0),7410000);
assert.equal(rr.vouchers.rows.reduce((n,r)=>n+Math.round(r[9]*100),0),7410000);
assert.equal(rr.outstanding.rows.reduce((n,r)=>n+Math.round(r[3]*100),0),610000);
assert.ok(Object.values(rr).every(r=>r.rows.every(row=>row.length===r.headers.length)&&r.metadata[0].includes('आधिकारिक होइन')&&r.filename.endsWith('.xlsx')));
assert.equal(reportSet.postingAuthorized,false);assert.equal(reportSet.officialReport,false);assert.deepEqual(sharedInput,sharedBefore);
console.log('PASS nine common-ledger report descriptors, numeric rupee totals and preview labels; no export execution or posting');

for(const key of Object.keys(rr)){
 const x=directCommonLedgerWorkbook(sharedInput,key),bytes=new Uint8Array(await x.blob.arrayBuffer()),xml=new TextDecoder().decode(bytes);
 assert.deepEqual([...bytes.slice(0,4)],[80,75,3,4]);
 assert.ok(x.filename.startsWith('preview-common-')&&x.filename.endsWith('.xlsx'));
 assert.equal(x.blob.type,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
 assert.ok(xml.includes('xl/worksheets/sheet1.xml')&&xml.includes('आधिकारिक होइन')&&xml.includes('t="inlineStr"'));
 assert.equal(x.officialReport,false);assert.equal(x.postingAuthorized,false);
 if(key==='monthly')assert.ok(xml.includes('2083-04')&&xml.includes('2083-05')&&xml.includes('<v>12200</v>')&&xml.includes('<v>6100</v>'));
 if(key==='trial')assert.ok(xml.includes('<v>69000</v>'));
 if(key==='funding')assert.ok(xml.includes('00001')&&!xml.includes('<v>00001</v>'));
}
assert.throws(()=>directCommonLedgerWorkbook(sharedInput,'__proto__'));
assert.throws(()=>directCommonLedgerWorkbook({...sharedInput,entries:[entry,entry]},'trial'));
console.log('PASS nine common ledger real OOXML workbooks, numeric values, text code preservation and mandatory preview label');
