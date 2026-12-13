// Local synthetic private receipt and payroll overlay review only.
// Replays payroll approval sequence from reconciled current payroll sources.
// Mapping must be supplied separately; it was not persisted in the old overlay.
// Approval digests are structural evidence, not independently verified HMACs.
// Cannot establish which ordinary approvals originally required a private receipt.
import {isDeepStrictEqual} from 'node:util';
import {financeStoragePaths} from './finance-storage-plan.mjs';
import {validateUnifiedYearCoreBackup} from './finance-unified-year-core-backup-preview.mjs';
import {monthlyPayrollDocuments} from './nepal-payroll-monthly-documents.mjs';
import {payrollJournalDraft} from './nepal-payroll-journal-draft.mjs';
import {planPayrollPostingRehearsal} from './nepal-payroll-posting-rehearsal.mjs';
const fail=()=>{throw Error('Private accounting receipt backup reconciliation failed');};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const hex=(x,n)=>typeof x==='string'&&x.length===n&&/^[a-f0-9]+$/.test(x);
const iso=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const exact=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===[...k].sort().join(',');
export function validatePrivatePostingBackup({schoolId,fiscalYear,coreDocuments,documents,mapping}){
 const scope={schoolId,fiscalYear},p=financeStoragePaths(schoolId,fiscalYear),root=p.year+'/auxiliary/payroll',statePath=p.year+'/payroll_posting_rehearsal/state',receipts=p.year+'/payroll_posting_receipts',ordinary=p.year+'/private_operator_receipts';
 const core=validateUnifiedYearCoreBackup({...scope,documents:coreDocuments}),year=coreDocuments.get(p.year),config=coreDocuments.get(root);
 if(!(documents instanceof Map)||documents.size>12000||!Array.isArray(mapping)||mapping.length>20||mapping.some(m=>!exact(m,['role','accountId'])))fail();
 const digests=new Set(),ordinaryRevisions=new Set(),payrollReceipts=new Map();
 let ordinaryCount=0;
 for(const [path,r] of documents){
  if(typeof path!=='string'||r?.schoolId!==schoolId||r.fiscalYear!==fiscalYear||r.syntheticOnly!==true||r.postingAuthorized!==false)fail();
  if(path===statePath)continue;
  if(!hex(r.approvalDigest,64)||!hex(r.reviewedCommit,40)||!iso(r.at)||digests.has(r.approvalDigest))fail();digests.add(r.approvalDigest);
  if(path.startsWith(ordinary+'/')){
   if(!exact(r,['schoolId','fiscalYear','recordId','previousRevision','recordRevision','yearRevision','approvalDigest','reviewedCommit','at','syntheticOnly','postingAuthorized'])||!id(r.recordId)||!Number.isSafeInteger(r.previousRevision)||r.previousRevision<2||r.recordRevision!==r.previousRevision+1||path!==ordinary+'/'+r.recordId+'-r'+r.previousRevision||ordinaryRevisions.has(r.yearRevision))fail();
   const audit=coreDocuments.get(p.audit+'/'+r.recordId+'-r'+r.recordRevision),record=coreDocuments.get(p.records+'/'+r.recordId);
   if(!audit||audit.action!=='approve'||audit.previousStatus!=='submitted'||audit.nextStatus!=='approved'||audit.previousSource?.type!=='transaction'||audit.yearRevision!==r.yearRevision||audit.at!==r.at||record?.status!=='approved'||record.revision!==r.recordRevision)fail();
   ordinaryRevisions.add(r.yearRevision);ordinaryCount++;
  }else if(path.startsWith(receipts+'/')){
   if(!exact(r,['schoolId','fiscalYear','month','revision','approvalDigest','makerUid','approverUid','reviewedCommit','at','addedVoucherIds','syntheticOnly','postingAuthorized'])||!Number.isSafeInteger(r.revision)||r.revision<1||r.revision>216||path!==receipts+'/r'+r.revision||!id(r.makerUid)||!id(r.approverUid)||r.makerUid===r.approverUid||!Array.isArray(r.addedVoucherIds)||!r.addedVoucherIds.length||r.addedVoucherIds.some(x=>typeof x!=='string')||new Set(r.addedVoucherIds).size!==r.addedVoucherIds.length)fail();
   payrollReceipts.set(r.revision,r);
  }else fail();
 }
 const stored=documents.get(statePath);
 if(!stored||stored.revision!==payrollReceipts.size||stored.revision<1||year.mode!=='bounded-ordinary-sandbox-v1')fail();
 const registers=[...coreDocuments].filter(([k])=>k.startsWith(root+'/registers/')).map(([,v])=>v);
 const mapped={...scope,syntheticOnly:true,officialMappingVerified:false,rows:mapping};
 const posted=new Set();let prior=null,lastAt='';
 for(let revision=1;revision<=stored.revision;revision++){
  const r=payrollReceipts.get(revision);if(!r||r.at<lastAt)fail();
  for(const key of r.addedVoucherIds){if(posted.has(key))fail();posted.add(key);}
  const month=r.month,prefix='payroll-'+fiscalYear.replace('/','-')+'-'+month;
  if(!posted.has(prefix+'-payment'))fail();
  const bank=coreDocuments.get(root+'/bank_evidence/'+month);if(bank?.status!=='approved')fail();
  const funds=[...coreDocuments].filter(([k,v])=>k.startsWith(root+'/fund_evidence/')&&v.month===month&&v.status==='approved'&&posted.has(prefix+'-fund-'+v.fundId)).map(([,v])=>v);
  const d=monthlyPayrollDocuments({...scope,month,staff:config.staff,profiles:config.profiles,registers:registers.filter(v=>v.month===month),school:{id:schoolId,active:true},revision:config.revision,role:'approver'});
  const journal=payrollJournalDraft(d,{bankEvidence:bank,fundEvidence:funds});
  const plan=planPayrollPostingRehearsal({year,mapping:mapped,prior,journal,expectedRevision:revision-1});
  if(!isDeepStrictEqual(plan.addedVoucherIds,r.addedVoucherIds))fail();
  prior=plan.state;lastAt=r.at;
 }
 if(!isDeepStrictEqual(prior,stored)||posted.size!==stored.voucherIds.length)fail();
 return {format:'smss-private-posting-backup-review-v1',coreDocumentCount:core.documentCount,documentCount:documents.size,ordinaryReceiptCount:ordinaryCount,payrollReceiptCount:payrollReceipts.size,overlayReplayed:true,totals:stored.totals,syntheticOnly:true,approvalMacVerified:false,ordinaryReceiptCompletenessVerified:false,officialMappingVerified:false,fullProductionBackupVerified:false,actualRestoreVerified:false,executionAllowed:false,postingAuthorized:false,paymentAuthorized:false};
}
