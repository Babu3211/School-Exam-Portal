// Bounded ledger core backup validation, synthetic only. Reconstruct every
// audit transition and compare all records, references, totals and subledgers.
// Not a full-year production backup: auxiliary payroll/inventory and private
// operator receipts are separate; reject rather than silently discard them.
import {isDeepStrictEqual} from 'node:util';
import {financeStoragePaths} from './finance-storage-plan.mjs';
import {initializeBoundedYear,planBoundedOrdinary,boundedSummary} from './finance-bounded-ordinary.mjs';
import {subledgerTarget} from './finance-bounded-subledger.mjs';
const fail=()=>{throw Error('Bounded accounting backup replay mismatch');};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const maxDocs=12000,maxBytes=16000000;
export function validateBoundedLedgerBackup({schoolId,fiscalYear,documents}){
 const scope={schoolId,fiscalYear},p=financeStoragePaths(schoolId,fiscalYear);
 if(!(documents instanceof Map)||documents.size>maxDocs)fail();
 const saved=documents.get(p.year);
 if(saved?.schoolId!==schoolId||saved.fiscalYear!==fiscalYear||saved.status!=='open'||!['bounded-ordinary-sandbox-v1','bounded-subledger-sandbox-v1'].includes(saved.mode)||!Number.isSafeInteger(saved.revision)||saved.revision<0||saved.revision>10000)fail();
 let year=initializeBoundedYear({...scope,asOf:saved.asOf,accounts:saved.accounts,opening:saved.opening,budgets:saved.budgets,parties:saved.mode==='bounded-subledger-sandbox-v1'?saved.parties:null});
 const audits=[];
 for(const [path,value] of documents){
  if(path===p.year)continue;
  if(typeof path!=='string'||value?.schoolId!==schoolId||value.fiscalYear!==fiscalYear)fail();
  const root=[p.records,p.references,p.audit,p.year+'/subledgers'].find(r=>path.startsWith(r+'/'));
  if(!root||!path.slice(root.length+1)||path.slice(root.length+1).includes('/'))fail();
  if(root===p.audit){if(!id(value.recordId)||!Number.isSafeInteger(value.revision)||path!==p.audit+'/'+value.recordId+'-r'+value.revision||!Number.isSafeInteger(value.yearRevision))fail();audits.push([path,value]);}
 }
 if(audits.length!==saved.revision)fail();
 audits.sort((a,b)=>a[1].yearRevision-b[1].yearRevision);
 const rebuilt=new Map([[p.year,year]]),school={id:schoolId,active:true};
 for(const [i,[path,a]] of audits.entries()){
  if(a.yearRevision!==i+1||!id(a.actorUid)||!['accountant','approver'].includes(a.role))fail();
  const old=rebuilt.get(p.records+'/'+a.recordId)??null;
  const source=['create','edit'].includes(a.action)?a.nextSource:old?.source;
  const target=year.mode==='bounded-subledger-sandbox-v1'&&a.action!=='return'?subledgerTarget(source):null;
  const linked=target?rebuilt.get(p.year+'/subledgers/'+target.key)??null:null;
  const grant={schoolId,uid:a.actorUid,role:a.role,active:true};
  const plan=planBoundedOrdinary({...scope,school,grant,actorUid:a.actorUid,year,old,linked,command:{action:a.action,recordId:a.recordId,expectedRevision:old?.revision??0,expectedYearRevision:year.revision,reason:a.reason,...(['create','edit'].includes(a.action)?{source}:{})},serverTime:a.at});
  if(!isDeepStrictEqual(plan.changes.find(c=>c.path===path)?.data,a))fail();
  if(plan.previousReferencePath){const r=rebuilt.get(plan.previousReferencePath);if(r?.recordId!==a.recordId||r.reference!==old.source.data.reference)fail();}
  for(const c of plan.changes){
   if(c.op==='create'){if(rebuilt.has(c.path))fail();rebuilt.set(c.path,c.data);}
   else if(c.op==='replace'){if(!rebuilt.has(c.path))fail();rebuilt.set(c.path,c.data);}
   else if(c.op==='delete-reference'){if(rebuilt.get(c.path)?.recordId!==c.expectedRecordId)fail();rebuilt.delete(c.path);}
   else fail();
  }
  year=plan.year;
 }
 if(rebuilt.size!==documents.size||[...rebuilt].some(([path,v])=>!isDeepStrictEqual(v,documents.get(path))))fail();
 return {format:'smss-bounded-ledger-backup-review-v1',mode:saved.mode,documentCount:rebuilt.size,recordCount:year.recordCount,auditCount:audits.length,summary:boundedSummary(year),historyReplayed:true,syntheticOnly:true,scopeCompleteForLedgerCore:true,auxiliaryIncluded:false,privateReceiptsIncluded:false,fullProductionBackupVerified:false,actualRestoreVerified:false,executionAllowed:false,postingAuthorized:false};
}
export function makeBoundedLedgerBackup(input){
 validateBoundedLedgerBackup(input);
 const {schoolId,fiscalYear,documents}=input;
 const text=JSON.stringify({format:'smss-bounded-ledger-core-sandbox-v1',schoolId,fiscalYear,syntheticOnly:true,documents:[...documents]});
 if(Buffer.byteLength(text)>maxBytes)fail();return text;
}
export function previewBoundedLedgerRestore({schoolId,fiscalYear,backupText,targetDocuments}){
 const p=financeStoragePaths(schoolId,fiscalYear);
 if(!(targetDocuments instanceof Map)||[...targetDocuments.keys()].some(path=>path===p.year||path.startsWith(p.year+'/'))||typeof backupText!=='string'||Buffer.byteLength(backupText)>maxBytes)fail();
 const x=JSON.parse(backupText);
 if(x?.format!=='smss-bounded-ledger-core-sandbox-v1'||x.schoolId!==schoolId||x.fiscalYear!==fiscalYear||x.syntheticOnly!==true||!Array.isArray(x.documents)||x.documents.some(r=>!Array.isArray(r)||r.length!==2||typeof r[0]!=='string'))fail();
 const documents=new Map(x.documents);if(documents.size!==x.documents.length)fail();
 return validateBoundedLedgerBackup({schoolId,fiscalYear,documents});
}
