import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {sealBoundedLedgerBackup,previewEncryptedBoundedLedgerRestore,previewEncryptedFinanceSandboxRestore} from './finance-encrypted-backup-preview.mjs';
import {initializeBoundedYear,planBoundedOrdinary} from './finance-bounded-ordinary.mjs';
import {subledgerTarget} from './finance-bounded-subledger.mjs';
import {financeStoragePaths} from './finance-storage-plan.mjs';
import {validateBoundedLedgerBackup,makeBoundedLedgerBackup,previewBoundedLedgerRestore} from './finance-bounded-backup-preview.mjs';
const schoolId='000000095',fiscalYear='2083/84',scope={schoolId,fiscalYear},p=financeStoragePaths(schoolId,fiscalYear),school={id:schoolId,active:true};
const accounts=[['bank','bank'],['grant','income'],['expense','expense'],['advance','advance'],['deposit','deposit']].map(([id,type])=>({schoolId,id,name:id,type,active:true}));
const parties=[{schoolId,id:'staff1',name:'Synthetic Staff',type:'staff',active:true},{schoolId,id:'org1',name:'Synthetic Organization',type:'organization',active:true}];
const initial=initializeBoundedYear({...scope,asOf:'2083-04-30',accounts,parties,budgets:[{...scope,accountId:'expense',approvedPaisa:1000000}]});
const documents=new Map([[p.year,initial]]);
const source=(type,id,kind,date,fields)=>({type,data:{...scope,id,kind,date,description:'Synthetic',reference:id,cashAccountId:'bank',...fields}});
const inc=source('transaction','income1','income','2083-04-01',{amount:'10000',otherAccountId:'grant'});
const adv=source('advance','adv1','issue','2083-04-02',{partyId:'staff1',advanceAccountId:'advance',expenseAccountId:'expense',amountPaisa:200000});
const dep=source('deposit','dep1','receive','2083-04-03',{partyId:'org1',depositAccountId:'deposit',amountPaisa:300000});
const settle=source('advance','settle1','settle','2083-04-04',{partyId:'staff1',advanceId:'adv1',advanceAccountId:'advance',expenseAccountId:'expense',expensePaisa:100000,refundPaisa:50000,billReference:'bill-1'});
const refund=source('deposit','refund1','refund','2083-04-05',{partyId:'org1',depositId:'dep1',depositAccountId:'deposit',amountPaisa:100000});
function run(action,recordId,source,reason=''){
 const year=documents.get(p.year),old=documents.get(p.records+'/'+recordId)??null,actorUid=['approve','return'].includes(action)?'head':'maker',grant={schoolId,uid:actorUid,role:actorUid==='head'?'approver':'accountant',active:true};
 const target=action==='return'?null:subledgerTarget(source??old?.source);
 const linked=target?documents.get(p.year+'/subledgers/'+target.key)??null:null;
 const plan=planBoundedOrdinary({...scope,school,grant,actorUid,year,old,linked,command:{action,recordId,expectedRevision:old?.revision??0,expectedYearRevision:year.revision,reason,...(source?{source}:{})},serverTime:'2026-12-01T00:00:00.000Z'});
 for(const c of plan.changes){if(c.op==='delete-reference')documents.delete(c.path);else documents.set(c.path,c.data);}
}
for(const s of [inc,adv,dep,settle,refund]){run('create',s.data.id,s);run('submit',s.data.id);run('approve',s.data.id);}
const draft=source('transaction','pending','expense','2083-04-06',{amount:'100',otherAccountId:'expense'});
run('create','pending',draft);run('submit','pending');run('return','pending',undefined,'Synthetic correction');run('edit','pending',{...draft,data:{...draft.data,reference:'pending-corrected'}});
const input={...scope,documents},original=structuredClone(documents);
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++},no=f=>{assert.throws(f);n++};
const r=validateBoundedLedgerBackup(input);
eq(r.recordCount,6);eq(r.auditCount,19);eq(r.summary.incomePaisa,1000000);eq(r.summary.expensePaisa,100000);eq(r.summary.advancePaisa,50000);eq(r.summary.depositPaisa,200000);eq(r.summary.cashBankPaisa,1050000);eq(r.summary.trialBalance.balanced,true);eq(r.historyReplayed,true);eq(r.auxiliaryIncluded,false);eq(r.actualRestoreVerified,false);eq(r.executionAllowed,false);
const backupText=makeBoundedLedgerBackup(input),targetDocuments=new Map([['schools/111111111/accounting_years/2083-84',{marker:'untouched'}]]),args={...scope,backupText,targetDocuments};
eq(previewBoundedLedgerRestore(args),r);eq(targetDocuments.size,1);eq(documents,original);
const bad=fn=>{const d=structuredClone(documents);fn(d);return {...scope,documents:d};};
no(()=>validateBoundedLedgerBackup(bad(d=>d.delete(p.audit+'/income1-r1'))));
no(()=>validateBoundedLedgerBackup(bad(d=>d.get(p.audit+'/income1-r3').actorUid='maker')));
no(()=>validateBoundedLedgerBackup(bad(d=>d.get(p.audit+'/income1-r3').yearRevision=2)));
no(()=>validateBoundedLedgerBackup(bad(d=>d.get(p.records+'/income1').source.data.amount='999')));
no(()=>validateBoundedLedgerBackup(bad(d=>d.get(p.year).totals[0].debitPaisa++)));
no(()=>validateBoundedLedgerBackup(bad(d=>d.get(p.year+'/subledgers/advance-adv1').outstandingPaisa++)));
no(()=>validateBoundedLedgerBackup(bad(d=>d.delete(p.references+'/ref-pending-corrected'))));
no(()=>validateBoundedLedgerBackup(bad(d=>d.set(p.references+'/ref-pending',{...scope,recordId:'pending',reference:'pending'}))));
no(()=>validateBoundedLedgerBackup(bad(d=>d.set(p.year+'/auxiliary/payroll',{...scope}))));
no(()=>validateBoundedLedgerBackup(bad(d=>d.set(p.year+'/private_operator_receipts/test',{...scope}))));
no(()=>previewBoundedLedgerRestore({...args,schoolId:'111111111'}));no(()=>previewBoundedLedgerRestore({...args,targetDocuments:documents}));
no(()=>previewBoundedLedgerRestore({...args,backupText:JSON.stringify({...JSON.parse(backupText),documents:[...JSON.parse(backupText).documents,JSON.parse(backupText).documents[0]]})}));
console.log('PASS '+n+' bounded ledger backup replay, advance/deposit reconciliation, audit/reference integrity and no-overwrite assertions');

const privateKey=randomBytes(32).toString('hex'),sealed=sealBoundedLedgerBackup({...input,privateKey}),second=sealBoundedLedgerBackup({...input,privateKey}),encryptedArgs={...scope,envelope:sealed,privateKey,targetDocuments};
const er=previewEncryptedBoundedLedgerRestore(encryptedArgs);
eq(er.summary,r.summary);eq(er.historyReplayed,true);eq(er.encryptedEnvelopeVerified,true);eq(er.auxiliaryIncluded,false);eq(er.fullProductionBackupVerified,false);eq(er.actualRestoreVerified,false);eq(er.executionAllowed,false);
eq(sealed.includes(schoolId),false);eq(sealed.includes('pending-corrected'),false);eq(sealed.includes(privateKey),false);eq(JSON.parse(sealed).iv===JSON.parse(second).iv,false);
eq(previewEncryptedBoundedLedgerRestore({...encryptedArgs,envelope:second}),er);
no(()=>previewEncryptedBoundedLedgerRestore({...encryptedArgs,privateKey:randomBytes(32).toString('hex')}));
no(()=>previewEncryptedBoundedLedgerRestore({...encryptedArgs,schoolId:'111111111'}));
no(()=>previewEncryptedBoundedLedgerRestore({...encryptedArgs,fiscalYear:'2084/85'}));
no(()=>previewEncryptedBoundedLedgerRestore({...encryptedArgs,targetDocuments:documents}));
no(()=>previewEncryptedFinanceSandboxRestore(encryptedArgs));
no(()=>previewEncryptedFinanceSandboxRestore({...encryptedArgs,envelope:JSON.stringify({...JSON.parse(sealed),format:'smss-encrypted-sandbox-backup-v1'})}));
for(const field of ['iv','tag','ciphertext']){
 const e=JSON.parse(sealed),b=Buffer.from(e[field],'base64');b[0]^=1;e[field]=b.toString('base64');
 no(()=>previewEncryptedBoundedLedgerRestore({...encryptedArgs,envelope:JSON.stringify(e)}));
}
no(()=>sealBoundedLedgerBackup({...bad(d=>d.get(p.year).totals[0].debitPaisa++),privateKey}));
no(()=>sealBoundedLedgerBackup({...bad(d=>d.set(p.year+'/auxiliary/payroll',{...scope})),privateKey}));
eq(targetDocuments.size,1);eq(documents,original);
console.log('PASS '+n+' bounded ledger replay and authenticated encryption assertions (cumulative)');
