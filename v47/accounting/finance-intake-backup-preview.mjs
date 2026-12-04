// Synthetic evidence + ordinary ledger backup. No live reads or writes.
// Capture must normalize Firestore timestamps losslessly to {seconds,nanoseconds}.
// Ledger receipt timestamps use the same millisecond truncation as the emulator.
import {isDeepStrictEqual} from 'node:util';
import {financeStoragePaths} from './finance-storage-plan.mjs';
import {validateBoundedLedgerBackup} from './finance-bounded-backup-preview.mjs';
const format='smss-intake-ledger-backup-v1',maxDocs=12000,maxBytes=32000000;
const fail=()=>{throw Error('Private intake backup evidence mismatch');};
const exact=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===[...k].sort().join(',');
const uid=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const pid=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x);
const iso=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const stamp=x=>{
 if(!exact(x,['seconds','nanoseconds'])||!Number.isSafeInteger(x.seconds)||!Number.isInteger(x.nanoseconds)||x.nanoseconds<0||x.nanoseconds>=1e9)fail();
 const t=new Date(x.seconds*1000+Math.floor(x.nanoseconds/1e6));if(!Number.isFinite(t.getTime()))fail();return t.toISOString();
};
const before=(a,b)=>a.seconds<b.seconds||a.seconds===b.seconds&&a.nanoseconds<=b.nanoseconds;
const common=['schoolId','fiscalYear','packetId','makerUid','approverUid','createdAt'];
const same=(a,b)=>common.filter(k=>k!=='createdAt').every(k=>a[k]===b[k]);
function validSource(s){
 return exact(s,['kind','amountPaisa','date','reference','cashAccountId','otherAccountId','description'])&&['income','expense'].includes(s.kind)&&Number.isSafeInteger(s.amountPaisa)&&s.amountPaisa>0&&s.amountPaisa<=1000000000000&&typeof s.date==='string'&&/^(2083-(0[4-9]|1[0-2])|2084-0[1-3])-(0[1-9]|[12][0-9]|3[0-2])$/.test(s.date)&&typeof s.reference==='string'&&s.reference.length>0&&s.reference.length<=100&&typeof s.description==='string'&&s.description.length>0&&s.description.length<=300&&uid(s.cashAccountId)&&uid(s.otherAccountId)&&s.cashAccountId!==s.otherAccountId;
}
export function validateIntakeLedgerBackup({schoolId,fiscalYear,documents}){
 const scope={schoolId,fiscalYear},p=financeStoragePaths(schoolId,fiscalYear);
 if(fiscalYear!=='2083/84'||!(documents instanceof Map)||documents.size>maxDocs)fail();
 const proposal=p.school+'/accounting_intake/',decision=p.school+'/accounting_intake_decisions/',receipt=p.year+'/intake_rehearsal_receipts/';
 const ledger=new Map(),packets=new Map(),decisions=new Map(),receipts=new Map();
 for(const [path,v] of documents){
  if(typeof path!=='string'||v?.schoolId!==schoolId||v.fiscalYear!==fiscalYear)fail();
  const roots=[[proposal,packets],[decision,decisions],[receipt,receipts]],hit=roots.find(([root])=>path.startsWith(root));
  if(hit){const id=path.slice(hit[0].length);if(!pid(id)||v.packetId!==id)fail();hit[1].set(id,v);}
  else ledger.set(path,v);
 }
 const review=validateBoundedLedgerBackup({...scope,documents:ledger});
 if(review.mode!=='bounded-ordinary-sandbox-v1')fail();
 for(const p of packets.values()){
  if(!exact(p,[...common,'source','schema'])||p.schema!=='ordinary-intake-candidate-v1'||!uid(p.makerUid)||!uid(p.approverUid)||p.makerUid===p.approverUid||!validSource(p.source))fail();
  stamp(p.createdAt);
 }
 for(const [id,d] of decisions){
  const p=packets.get(id);if(!p||!exact(d,[...common,'decision'])||!same(p,d)||!['approve','reject'].includes(d.decision))fail();
  stamp(d.createdAt);if(!before(p.createdAt,d.createdAt))fail();
 }
 const seen=new Set();
 for(const [id,r] of receipts){
  const packet=packets.get(id),d=decisions.get(id),recordId='intake-'+id,rec=ledger.get(p.records+'/'+recordId);
  if(!packet||d?.decision!=='approve'||!exact(r,['schoolId','fiscalYear','packetId','recordId','makerUid','approverUid','previousYearRevision','yearRevision','decisionAt','rehearsedAt','syntheticOnly','postingAuthorized'])||!same(r,packet)||r.recordId!==recordId||r.syntheticOnly!==true||r.postingAuthorized!==false||!Number.isSafeInteger(r.previousYearRevision)||r.previousYearRevision<0||r.yearRevision!==r.previousYearRevision+3||r.decisionAt!==stamp(d.createdAt)||!iso(r.rehearsedAt)||r.rehearsedAt<r.decisionAt||Date.parse(r.rehearsedAt)-Date.parse(r.decisionAt)>=86400000||seen.has(r.yearRevision))fail();
  seen.add(r.yearRevision);
  const s=packet.source,amount=Math.floor(s.amountPaisa/100)+'.'+String(s.amountPaisa%100).padStart(2,'0');
  const {amountPaisa,...rest}=s,expected={type:'transaction',data:{...scope,id:recordId,...rest,amount}};
  if(rec?.status!=='approved'||rec.revision!==3||rec.createdBy!==packet.makerUid||rec.submittedBy!==packet.makerUid||!isDeepStrictEqual(rec.source,expected))fail();
  for(let i=0;i<3;i++){
   const a=ledger.get(p.audit+'/'+recordId+'-r'+(i+1));
   if(a?.action!==['create','submit','approve'][i]||a.actorUid!==(i===2?packet.approverUid:packet.makerUid)||a.at!==(i===2?stamp(d.createdAt):stamp(packet.createdAt))||a.yearRevision!==r.previousYearRevision+i+1||!isDeepStrictEqual(a.nextSource,expected))fail();
  }
 }
 // Reserve the intake- record prefix in this candidate backup contract:
 // every posted intake record needs its original packet, decision and receipt.
 for(const [path,r] of ledger)if(path.startsWith(p.records+'/intake-')&&(!pid(r.id.slice(7))||!receipts.has(r.id.slice(7))))fail();
 return {...review,format:'smss-intake-ledger-backup-review-v1',documentCount:documents.size,proposalCount:packets.size,decisionCount:decisions.size,receiptCount:receipts.size,pendingDecisionCount:packets.size-decisions.size,approvedNotPostedCount:[...decisions].filter(([id,d])=>d.decision==='approve'&&!receipts.has(id)).length,privateReceiptsIncluded:true,proposalDecisionEvidenceIncluded:true,actualCaptureCompletenessVerified:false,approvalIdentityVerified:false,fullProductionBackupVerified:false,actualRestoreVerified:false,executionAllowed:false,postingAuthorized:false};
}
export function makeIntakeLedgerBackup(input){
 validateIntakeLedgerBackup(input);
 const {schoolId,fiscalYear,documents}=input;
 const text=JSON.stringify({format,schoolId,fiscalYear,syntheticOnly:true,documents:[...documents]});
 if(Buffer.byteLength(text)>maxBytes)fail();return text;
}
export function previewIntakeLedgerRestore({schoolId,fiscalYear,backupText,targetDocuments}){
 const p=financeStoragePaths(schoolId,fiscalYear);
 if(!(targetDocuments instanceof Map)||[...targetDocuments.keys()].some(path=>path===p.year||path.startsWith(p.year+'/')||path.startsWith(p.school+'/accounting_intake/')||path.startsWith(p.school+'/accounting_intake_decisions/'))||typeof backupText!=='string'||Buffer.byteLength(backupText)>maxBytes)fail();
 const x=JSON.parse(backupText);
 if(!exact(x,['format','schoolId','fiscalYear','syntheticOnly','documents'])||x.format!==format||x.schoolId!==schoolId||x.fiscalYear!==fiscalYear||x.syntheticOnly!==true||!Array.isArray(x.documents)||x.documents.some(r=>!Array.isArray(r)||r.length!==2||typeof r[0]!=='string'))fail();
 const documents=new Map(x.documents);if(documents.size!==x.documents.length)fail();
 return validateIntakeLedgerBackup({schoolId,fiscalYear,documents});
}
