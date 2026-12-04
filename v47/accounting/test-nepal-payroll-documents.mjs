import assert from 'node:assert/strict';
import {makePayroll2083Draft} from './nepal-payroll-2083.mjs';
import {monthlyPayrollDocuments,salarySheet,payslip,monthlyFundSheet,individualFundSheet,bankDepositSheet,bankLetterDraft} from './nepal-payroll-monthly-documents.mjs';
import {salaryDemandDraft} from './nepal-salary-demand-draft.mjs';
import {payrollCashBookDraft,payrollCashBookSheet} from './nepal-payroll-cashbook-draft.mjs';
import {payrollJournalDraft} from './nepal-payroll-journal-draft.mjs';
import {annualPayrollSummary,annualPayrollSheet} from './nepal-payroll-annual-summary.mjs';
import {FUND_SCHEDULES} from './nepal-payroll-fund-report.mjs';
import {excelWorkbook} from '../excel-workbook.mjs';
const schoolId='000000073',fiscalYear='2083/84',month='2083-04',scope={schoolId,fiscalYear},school={id:schoolId,active:true,name:'Synthetic school',address:'Synthetic address'};
const staff=[{schoolId,id:'teacher1',name:'Teacher A',active:true},{schoolId,id:'teacher2',name:'Teacher B',active:true}];
const profiles=staff.map((s,i)=>({...scope,id:'p'+i,version:1,staffId:s.id,active:true,appointment:i?'ecd':'permanent',appointmentReference:'Synthetic appointment',payDecisionReference:'Synthetic decision',fromMonth:month,toMonth:'2084-03',payBasis:'fixed',fixedPaisa:i?1700000:5000000,earnedGrades:0,incentiveEligible:false,rules:i?[]:[{componentId:'pfEmployee',method:'fixed',amountPaisa:500000,reference:'Synthetic deduction',prorate:false},{componentId:'pfEmployer',method:'fixed',amountPaisa:500000,reference:'Synthetic contribution',prorate:false},{componentId:'teacherInsuranceEmployee',method:'fixed',amountPaisa:20000,reference:'Synthetic insurance',prorate:false},{componentId:'savingsGrowthEmployee',method:'fixed',amountPaisa:100000,reference:'Synthetic savings',prorate:false}]}));
const registers=staff.map((s,i)=>{const d=makePayroll2083Draft({...scope,month,staff:s,profile:profiles[i],period:{unit:'month',fullUnits:1,paidUnits:1,reference:'Synthetic attendance'},reference:'pay-'+i,funding:[{id:'f1',type:'federal',reference:'Synthetic release',amountPaisa:i?1700000:5500000}]});return {...scope,month,staffId:s.id,profileId:profiles[i].id,profileVersion:1,appointment:profiles[i].appointment,row:d.row,funding:d.funding,postingAuthorized:false,paymentAuthorized:false,statutoryRatesVerified:false};});
const account={schoolId,active:true,bankName:'Demo Bank',branch:'Demo Branch',verificationReference:'Synthetic verified details'};
const paymentDirectory={...scope,schoolAccount:{...account,accountName:'Demo School',accountNumber:'DEMO-SCHOOL'},staffAccounts:staff.map((s,i)=>({...account,staffId:s.id,accountName:s.name,accountNumber:'00000'+(i+1)}))};
const args={...scope,month,school,staff,profiles,registers,revision:10,role:'accountant',paymentDirectory},report=patch=>monthlyPayrollDocuments({...args,...patch});
let checks=0;const eq=(a,b)=>{assert.equal(a,b);checks++},no=f=>{assert.throws(f);checks++};
const d=report();eq(d.complete,true);eq(d.totals.netPaisa,6080000);eq(d.totals.grossPaisa,6700000);eq(d.totals.deductionPaisa,620000);eq(d.totals.employerContributionPaisa,500000);eq(d.totals.totalEmployerCostPaisa,7200000);eq(d.bank.count,2);eq(d.bank.totalPaisa,d.totals.netPaisa);eq(d.paymentAuthorized,false);
const salary=salarySheet(d),banks=bankDepositSheet(d),funds=monthlyFundSheet(d);
eq(salary.rows.length,3);eq(salary.headers.includes('कर्मचारी बचत वृद्धि अवकाश कोष'),true);eq(salary.rows.at(-1)[salary.headers.indexOf('खुद पाउने')],60800);eq(banks.rows[0][5],'000001');eq(typeof banks.rows[0][5],'string');eq(banks.rows.at(-1).at(-1),60800);
eq(funds.rows.some(r=>r[2]==='कर्मचारी सञ्चयकोष'&&r[5]===10000),true);
eq(payslip(d,'teacher1').rows.find(r=>r[0]==='खुद पाउने तलब')[1],43800);
const letter=bankLetterDraft(d,{letterDate:'2083-04-30',dispatchNo:'demo-1'});
eq(letter.body.includes('60,800.00'),true);eq(letter.body.includes('DEMO-SCHOOL'),true);eq(letter.draftOnly,true);no(()=>bankLetterDraft(d,{letterDate:'wrong',dispatchNo:'x'}));
for(const x of [salary,banks,funds])eq(Buffer.from(await excelWorkbook(x.headers,x.rows,{sheetName:x.sheetName}).arrayBuffer()).subarray(0,2).toString(),'PK');
const incomplete=report({registers:registers.slice(0,1)});eq(incomplete.complete,false);eq(incomplete.missing.length,1);eq(incomplete.bank,null);no(()=>bankDepositSheet(incomplete));
const aud=report({role:'auditor'});eq(aud.bank,null);no(()=>bankLetterDraft(aud,{letterDate:'2083-04-30',dispatchNo:'x'}));eq(JSON.stringify(aud).includes('DEMO-SCHOOL'),false);
eq(report({paymentDirectory:{...paymentDirectory,staffAccounts:paymentDirectory.staffAccounts.slice(0,1)}}).bank,null);
eq(report({paymentDirectory:{...paymentDirectory,staffAccounts:paymentDirectory.staffAccounts.map(a=>({...a,accountNumber:'000001'}))}}).bank,null);
eq(report({paymentDirectory:{...paymentDirectory,schoolAccount:{...paymentDirectory.schoolAccount,schoolId:'000000074'}}}).bank,null);
no(()=>report({registers:[...registers,registers[0]]}));no(()=>report({registers:[{...registers[0],row:{...registers[0].row,netPaisa:1}},registers[1]]}));no(()=>report({registers:[{...registers[0],month:'2083-05'},registers[1]]}));
console.log('PASS '+checks+' full-month salary documents, individual payslip, bank draft, reconciliation and numeric Excel assertions');
let demandChecks=0;const deq=(a,b)=>{assert.equal(a,b);demandChecks++},dno=f=>{assert.throws(f);demandChecks++};
const budget={annualApprovedPaisa:20000000,releasedPaisa:5000000,budgetReference:'Synthetic approved annual budget'};
const demand=salaryDemandDraft(d,budget);deq(demand.headers.length,21);deq(demand.rows.every(r=>r.length===21),true);deq(demand.rows.at(-1)[19],72000);deq(demand.rows.at(-1)[15],5000);deq(demand.rows.at(-1)[14],67000);
deq(demand.metadata.some(x=>x.includes('बाँकी रु. 78000')),true);deq(demand.metadata.some(x=>x.includes('federal रु. 72000')),true);deq(demand.officialReport,false);
deq(Buffer.from(await excelWorkbook(demand.headers,demand.rows,{sheetName:demand.sheetName}).arrayBuffer()).subarray(0,2).toString(),'PK');
dno(()=>salaryDemandDraft(incomplete,budget));dno(()=>salaryDemandDraft(d,{...budget,annualApprovedPaisa:10000000}));dno(()=>salaryDemandDraft(d,{...budget,budgetReference:''}));
console.log('PASS '+demandChecks+' guide-based 21-column salary demand budget and funding reconciliation assertions');


let annualChecks=0;const aeq=(a,b)=>{assert.equal(a,b);annualChecks++},ano=f=>{assert.throws(f);annualChecks++};
const documents=[d,{...incomplete,month:'2083-05',rows:incomplete.rows.map(r=>({...r,month:'2083-05'}))}];
const annual=annualPayrollSummary({...scope,documents});
aeq(annual.complete,false);aeq(annual.months.length,12);aeq(annual.months[0].status,'complete');aeq(annual.months[1].status,'incomplete');aeq(annual.months[2].status,'not-loaded');aeq(annual.totals.netPaisa,10460000);
aeq(annual.staff.find(s=>s.staffId==='teacher2').months['2083-05'],'salary-not-approved');aeq(annual.staff.find(s=>s.staffId==='teacher1').totals.netPaisa,8760000);aeq(annual.funds.find(x=>x.componentId==='pfEmployee').amountPaisa,1000000);aeq(annual.paymentAuthorized,false);
const sheet=annualPayrollSheet(annual);aeq(sheet.rows.length,2);aeq(sheet.rows.every(r=>r.length===sheet.headers.length),true);aeq(Buffer.from(await excelWorkbook(sheet.headers,sheet.rows,{sheetName:sheet.sheetName}).arrayBuffer()).subarray(0,2).toString(),'PK');
ano(()=>annualPayrollSummary({...scope,documents:[d,d]}));ano(()=>annualPayrollSummary({...scope,documents:[d,{...documents[1],revision:11}]}));ano(()=>annualPayrollSummary({...scope,documents:[{...d,totals:{...d.totals,netPaisa:1}}]}));ano(()=>annualPayrollSummary({...scope,documents:[{...d,schoolId:'000000074'}]}));
const yearDocs=Array.from({length:12},(_,i)=>{const month=(i<9?'2083':'2084')+'-'+String((i+3)%12+1).padStart(2,'0');return {...d,month,rows:d.rows.map(r=>({...r,month}))};});
const full=annualPayrollSummary({...scope,documents:yearDocs});aeq(full.complete,true);aeq(full.totals.netPaisa,72960000);
console.log('PASS '+annualChecks+' annual approved salary, missing months, fund totals and XLSX assertions');

let journalChecks=0;const jeq=(a,b)=>{assert.equal(a,b);journalChecks++},jno=f=>{assert.throws(f);journalChecks++};
const jScope={...scope,month,emulatorOnly:true,postingAuthorized:false,paymentAuthorized:false,externallyReportedOnly:true,status:'approved'};
const jb={...jScope,evidence:{depositDate:'2083-04-30',confirmedPaisa:d.totals.netPaisa},snapshot:{totalPaisa:d.totals.netPaisa,count:2,staff:d.rows.map(r=>({staffId:r.staffId,amountPaisa:r.netPaisa}))}};
const jf=d.funds.totals.map(f=>({...jScope,fundId:f.fundId,remittanceAuthorized:false,evidence:{depositDate:'2083-04-30',confirmedPaisa:f.totalPaisa},snapshot:f}));
const unpaid=payrollJournalDraft(d);jeq(unpaid.recognition.totalDebitPaisa,7200000);jeq(unpaid.recognition.totalCreditPaisa,7200000);jeq(unpaid.outstandingPaisa,7200000);jeq(unpaid.settlements.length,0);
const partial=payrollJournalDraft(d,{bankEvidence:jb});jeq(partial.settledPaisa,6080000);jeq(partial.outstandingPaisa,1120000);
const settled=payrollJournalDraft(d,{bankEvidence:jb,fundEvidence:jf});jeq(settled.settledPaisa,7200000);jeq(settled.outstandingPaisa,0);jeq(settled.settlements.length,4);jeq(settled.postingAuthorized,false);jeq(settled.accountMappingVerified,false);jeq(new Set([settled.recognition,...settled.settlements].map(v=>v.id)).size,5);
jno(()=>payrollJournalDraft(incomplete));jno(()=>payrollJournalDraft(d,{bankEvidence:{...jb,evidence:{...jb.evidence,confirmedPaisa:1}}}));jno(()=>payrollJournalDraft(d,{fundEvidence:[jf[0],jf[0]]}));jno(()=>payrollJournalDraft(d,{fundEvidence:[{...jf[0],schoolId:'000000074'}]}));
jeq(payrollJournalDraft(d,{bankEvidence:{...jb,status:'submitted'}}).settledPaisa,0);
console.log('PASS '+journalChecks+' payroll balanced journal preview, evidence, outstanding liability and duplicate prevention assertions');

let cashChecks=0;const ceq=(a,b)=>{assert.equal(a,b);cashChecks++},cno=f=>{assert.throws(f);cashChecks++};
const cb=payrollCashBookDraft(settled);ceq(cb.blocked,false);ceq(cb.vouchers.length,4);ceq(cb.bankRows.length,4);ceq(cb.bankOutflowPaisa,7200000);ceq(cb.vouchers[0].totalDebitPaisa,7200000);ceq(cb.vouchers[0].lines.find(l=>l.accountRole==='bank-clearing').creditPaisa,6080000);ceq(cb.vouchers.slice(1).some(v=>v.lines.some(l=>l.accountRole.endsWith('-expense'))),false);ceq(cb.postingAuthorized,false);
const cpartial=payrollCashBookDraft(partial);ceq(cpartial.bankOutflowPaisa,6080000);ceq(cpartial.outstandingPaisa,1120000);ceq(payrollCashBookDraft(unpaid).blocked,true);cno(()=>payrollCashBookSheet(payrollCashBookDraft(unpaid)));
const early=payrollJournalDraft(d,{bankEvidence:{...jb,evidence:{...jb.evidence,depositDate:'2083-05-01'}},fundEvidence:jf});ceq(payrollCashBookDraft(early).blocked,true);
const cs=payrollCashBookSheet(cb);ceq(cs.rows.at(-1).at(-1),72000);ceq(Buffer.from(await excelWorkbook(cs.headers,cs.rows,{sheetName:cs.sheetName}).arrayBuffer()).subarray(0,2).toString(),'PK');
// Balanced but semantically invalid vouchers must never appear in the cashbook.
const mutateCash=(fn)=>{const x=structuredClone(settled);fn(x);return x;};
cno(()=>payrollCashBookDraft(mutateCash(x=>{const v=x.settlements[1];v.lines.find(l=>l.debitPaisa).accountRole='salary-expense';})));
cno(()=>payrollCashBookDraft(mutateCash(x=>{const v=x.settlements[1];v.lines.find(l=>l.debitPaisa).accountRole='deduction-payable:unknown';})));
cno(()=>payrollCashBookDraft(mutateCash(x=>{x.settlements[1].id+='-duplicate';})));
cno(()=>payrollCashBookDraft(mutateCash(x=>{x.settlements[1].date='invalid';})));
cno(()=>payrollCashBookDraft(mutateCash(x=>{const a=x.settlements[1],b=x.settlements[2];b.lines.find(l=>l.debitPaisa).accountRole=a.lines.find(l=>l.debitPaisa).accountRole;})));
cno(()=>payrollCashBookDraft({...partial,outstanding:[]}));
cno(()=>payrollCashBookDraft({...partial,outstanding:[...partial.outstanding,partial.outstanding[0]]}));
cno(()=>payrollCashBookDraft(mutateCash(x=>{x.recognition.lines.find(l=>l.debitPaisa).accountRole='unverified-expense';})));
// Expense and withholding movements must reconcile independently of bank outflow.
ceq(cb.bankRows[0].voucherId.endsWith('-payment'),true);
ceq(cb.bankRows[0].expensePaisa,7200000);
ceq(cb.bankRows[0].deductionCreditPaisa,1120000);
ceq(cb.bankRows[0].withdrawalPaisa,6080000);
ceq(cb.bankRows.slice(1).every(r=>r.expensePaisa===0&&r.deductionCreditPaisa===0&&r.deductionDebitPaisa===r.withdrawalPaisa),true);
ceq(cb.totals.expensePaisa,7200000);
ceq(cb.totals.deductionCreditPaisa,1120000);
ceq(cb.totals.deductionDebitPaisa,1120000);
ceq(cpartial.totals.deductionDebitPaisa,0);
ceq(cpartial.totals.deductionCreditPaisa-cpartial.totals.deductionDebitPaisa,1120000);
ceq(cs.headers.length,7);
ceq(cs.rows.every(r=>r.length===7),true);
ceq(cs.rows.at(-1)[3],72000);
const laterFund=payrollJournalDraft(d,{bankEvidence:jb,fundEvidence:jf.map((f,i)=>i?f:{...f,evidence:{...f.evidence,depositDate:'2083-05-01'}})});
const laterCash=payrollCashBookDraft(laterFund);
ceq(laterCash.bankRows.at(-1).transactionMonth,'2083-05');
ceq(laterCash.bankRows.at(-1).expensePaisa,0);
console.log('PASS '+cashChecks+' manual-based payroll bank cashbook, no double expense and XLSX assertions');

let individualChecks=0;const ieq=(a,b)=>{assert.equal(a,b);individualChecks++},ino=f=>{assert.throws(f);individualChecks++};
const individual=FUND_SCHEDULES.map(f=>individualFundSheet(d,f.id));
ieq(individual.length,17);ieq(new Set(individual.map(x=>x.filename)).size,17);
ieq(individual.reduce((n,x)=>n+x.employeePaisa,0),d.totals.deductionPaisa);
ieq(individual.reduce((n,x)=>n+x.employerPaisa,0),d.totals.employerContributionPaisa);
for(const x of individual){ieq(x.officialImportVerified,false);ieq(x.uploadReady,false);ieq(x.rows.every(r=>r.length===x.headers.length),true);ieq(Buffer.from(await excelWorkbook(x.headers,x.rows,{sheetName:x.sheetName}).arrayBuffer()).subarray(0,2).toString(),'PK');}
const epf=individual.find(x=>x.fundId==='epf');ieq(epf.rows[0][3],'');ieq(epf.rows[0][6],10000);
ieq(individual.find(x=>x.fundId==='teacherInsurance').totalPaisa,20000);ieq(individual.find(x=>x.fundId==='savingsGrowth').totalPaisa,100000);
ieq(individual.find(x=>x.fundId==='ssf').headers.includes('Basic Salary + Grade (रु.)'),true);
ieq(individual.find(x=>x.fundId==='tax').headers.includes('TDS रकम रु.'),true);
ino(()=>individualFundSheet(incomplete,'epf'));ino(()=>individualFundSheet(d,'unknown'));ino(()=>individualFundSheet({...d,funds:{...d.funds,totals:[]}},'epf'));
ino(()=>individualFundSheet({...d,funds:{...d.funds,rows:d.funds.rows.map(r=>r.fundId==='epf'?{...r,totalPaisa:1}:r)}},'epf'));
console.log('PASS '+individualChecks+' individual fund working-sheet isolation, reconciliation, draft guards and XLSX assertions');

import {bankLetterDocx} from './nepal-payroll-monthly-documents.mjs';
const wordOptions={letterDate:'2083-04-30',dispatchNo:'Demo & <1>'},word=bankLetterDocx(d,wordOptions),zip=Buffer.from(await word.blob.arrayBuffer());
assert.equal(word.filename,'bank-letter-draft-2083-04.docx');assert.equal(word.paymentAuthorized,false);assert.equal(zip.subarray(0,2).toString(),'PK');
const zipText=zip.toString('utf8');for(const token of ['word/document.xml','wordprocessingml.document.main+xml','DEMO-SCHOOL','000001','60,800.00','Demo &amp; &lt;1&gt;','परीक्षण मस्यौदा','<w:tblHeader/>'])assert.ok(zipText.includes(token),token);
assert.throws(()=>bankLetterDocx(incomplete,wordOptions));assert.throws(()=>bankLetterDocx(aud,wordOptions));assert.throws(()=>bankLetterDocx({...d,bank:{...d.bank,totalPaisa:1}},wordOptions));assert.throws(()=>bankLetterDocx({...d,bank:{...d.bank,payments:d.bank.payments.map(r=>({...r,amountPaisa:1}))}},wordOptions));
console.log('PASS bank letter real DOCX package, escaped text, account zeros, matching total, draft label and incomplete/auditor denial');

import {selectedPayrollBatch} from './nepal-payroll-monthly-documents.mjs';
const secondMonth='2083-05',second=report({month:secondMonth,registers:registers.map(r=>({...r,month:secondMonth}))});
const batchArgs={...scope,months:[month,secondMonth],staffIds:['teacher1'],documents:[d,second]};
const batch=selectedPayrollBatch(batchArgs);
eq(batch.format,'smss-selected-payroll-batch-v1');eq(batch.rows.length,1);eq(batch.totals.netPaisa,8760000);eq(batch.bank.totalPaisa,8760000);eq(batch.bank.payments[0].accountNumber,'000001');eq(batch.rows[0].monthly.length,2);eq(batch.paymentAuthorized,false);
eq(selectedPayrollBatch({...batchArgs,staffIds:['teacher1','teacher2']}).totals.netPaisa,12160000);
no(()=>selectedPayrollBatch({...batchArgs,months:[month,month]}));
no(()=>selectedPayrollBatch({...batchArgs,staffIds:['teacher1','teacher1']}));
no(()=>selectedPayrollBatch({...batchArgs,staffIds:['foreign']}));
no(()=>selectedPayrollBatch({...batchArgs,documents:[d,{...second,revision:11}]}));
no(()=>selectedPayrollBatch({...batchArgs,documents:[d,{...second,schoolId:'000000074'}]}));
no(()=>selectedPayrollBatch({...batchArgs,documents:[d,{...second,role:'approver'}]}));
no(()=>selectedPayrollBatch({...batchArgs,documents:[d,{...incomplete,month:secondMonth,rows:incomplete.rows.map(r=>({...r,month:secondMonth}))}],staffIds:['teacher2']}));
const accountChanged=structuredClone(second);accountChanged.bank.payments[0].accountNumber='NEW0001';const changedBatch=selectedPayrollBatch({...batchArgs,documents:[d,accountChanged]});eq(changedBatch.bank,null);eq(changedBatch.totals.netPaisa,8760000);eq(changedBatch.bankBlocker.includes('खाता परिवर्तन'),true);
const wrongTotal=structuredClone(second);wrongTotal.bank.totalPaisa=1;no(()=>selectedPayrollBatch({...batchArgs,documents:[d,wrongTotal]}));
const auditBatch=selectedPayrollBatch({...batchArgs,documents:[aud,report({role:'auditor',month:secondMonth,registers:registers.map(r=>({...r,month:secondMonth}))})]});eq(auditBatch.bank,null);eq(JSON.stringify(auditBatch).includes('DEMO-SCHOOL'),false);
no(()=>salarySheet(batch));no(()=>bankDepositSheet(batch));console.log('PASS selected monthly payroll batch: exact selected net, duplicate and scope denial, same revision and verified accounts, no monthly posting reuse');

import {selectedPayrollSalarySheet,selectedPayrollBankSheet} from './nepal-payroll-monthly-documents.mjs';
const batchSalary=selectedPayrollSalarySheet(batch),batchBank=selectedPayrollBankSheet(batch);
eq(batchSalary.rows.at(-1)[batchSalary.headers.indexOf('खुद पाउने')],87600);eq(batchBank.rows.at(-1)[4],87600);eq(batchBank.rows[0][3],'000001');eq(batchSalary.headers.includes('कर्मचारी बचत वृद्धि अवकाश कोष'),true);eq(batchBank.headers.length,6);no(()=>selectedPayrollBankSheet(auditBatch));no(()=>selectedPayrollBankSheet({...batch,bank:{...batch.bank,totalPaisa:1}}));eq(Buffer.from(await excelWorkbook(batchSalary.headers,batchSalary.rows,{sheetName:batchSalary.sheetName}).arrayBuffer()).subarray(0,2).toString(),'PK');console.log('PASS selected approved salary and bank Excel projections, component preservation and exact paisa reconciliation');

import {selectedPayrollBankLetter,selectedPayrollBankLetterDocx} from './nepal-payroll-monthly-documents.mjs';const chosenLetter=selectedPayrollBankLetter(batch,wordOptions);eq(chosenLetter.sheet.rows.at(-1)[4],87600);eq(chosenLetter.sheet.rows.length,2);eq(chosenLetter.draftOnly,true);eq(chosenLetter.amountWords,'सतासी हजार छ सय मात्र');assert.ok(chosenLetter.body.includes(chosenLetter.amountWords));eq(chosenLetter.signatures.join('/'),'लेखापाल/प्रधानाध्यापक');const chosenDoc=selectedPayrollBankLetterDocx(batch,wordOptions),chosenXml=Buffer.from(await chosenDoc.blob.arrayBuffer()).toString('utf8');eq(chosenDoc.paymentAuthorized,false);for(const term of ['87,600.00','000001','लेखापाल','प्रधानाध्यापक','परीक्षण मस्यौदा'])assert.ok(chosenXml.includes(term),term);no(()=>selectedPayrollBankLetter(auditBatch,wordOptions));no(()=>selectedPayrollBankLetter({...batch,bank:null},wordOptions));no(()=>selectedPayrollBankLetter(batch,{...wordOptions,letterDate:''}));console.log('PASS selected approved bank letter exact period total, verified bank only and draft Word');

const changedSchool=structuredClone(second);changedSchool.bank.schoolAccount.accountNumber='NEW9999';const changedSchoolBatch=selectedPayrollBatch({...batchArgs,documents:[d,changedSchool]});eq(changedSchoolBatch.bank,null);eq(selectedPayrollSalarySheet(changedSchoolBatch).rows.at(-1)[batchSalary.headers.indexOf('खुद पाउने')],87600);no(()=>selectedPayrollBankSheet(changedBatch));no(()=>selectedPayrollBankLetter(changedSchoolBatch,wordOptions));console.log('PASS account changes preserve salary receipt but block bank exports; corrupted totals still fail');

const blankAddressLetter=selectedPayrollBankLetter({...batch,schoolAddress:''},wordOptions);eq(blankAddressLetter.schoolAddress,'');assert.ok(blankAddressLetter.metadata[0].includes('ठेगाना उपलब्ध छैन'));eq(blankAddressLetter.sheet.rows.at(-1)[4],87600);const blankAddressDoc=await selectedPayrollBankLetterDocx({...batch,schoolAddress:''},wordOptions).blob.arrayBuffer();assert.ok(Buffer.from(blankAddressDoc).toString('utf8').includes('ठेगाना उपलब्ध छैन'));no(()=>selectedPayrollBankLetter({...batch,schoolAddress:null},wordOptions));console.log('PASS missing school address remains blank, explicit review notice and exact bank draft amount');
