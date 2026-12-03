// Offline validation of the activated salary configuration evidence subset.
// Does not capture an actual database, certify a full backup or restore anything.
import {productionPayrollPaths,verifyProductionMonthlyProfile} from './finance-private-production-monthly-roster.mjs';
import {validateSalaryProfilePayload} from './nepal-payroll-profile-plan.mjs';
import {monthIndex} from './nepal-payroll-2083.mjs';
const fail=()=>{throw Error('Production salary evidence backup refused');};
const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===[...k].sort().join(',');
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const ref=x=>typeof x==='string'&&x===x.trim()&&x.length>0&&x.length<=160&&!/[\u0000-\u001f\u007f]/.test(x);
export function validateActivatedSalaryEvidenceBackup({schoolId,fiscalYear,documents}){
 const paths=productionPayrollPaths(schoolId,fiscalYear),scope={schoolId,fiscalYear};
 if(!(documents instanceof Map)||documents.size<2||documents.size>1502)fail();
 const year=documents.get(paths.year),config=documents.get(paths.config);
 if(!exact(year,['schoolId','fiscalYear','status','mode'])||year.schoolId!==schoolId||year.fiscalYear!==fiscalYear||!['open','closed'].includes(year.status)||year.mode!=='production-payroll-v1')fail();
 if(!exact(config,['schoolId','fiscalYear','mode','module','payrollPolicy','revision','policyEvidenceReference','backupEvidenceReference','staff','profiles'])||config.schoolId!==schoolId||config.fiscalYear!==fiscalYear||config.mode!=='production-payroll-config-v1'||config.module!=='payroll'||config.payrollPolicy!=='nepal-2083-v1'||!ref(config.policyEvidenceReference)||!ref(config.backupEvidenceReference)||!Array.isArray(config.staff)||config.staff.length>200||!Array.isArray(config.profiles)||config.profiles.length>500||config.revision!==config.profiles.length||Buffer.byteLength(JSON.stringify(config))>524288)fail();
 const staff=new Map(),ids=new Set(),revisions=new Set(),periods=new Map(),expected=new Set([paths.year,paths.config]);
 for(const s of config.staff){if(!id(s?.id)||s.schoolId!==schoolId||staff.has(s.id)||typeof s.active!=='boolean'||typeof s.name!=='string'||!s.name.trim())fail();staff.set(s.id,s);}
 for(const p of config.profiles){
  if(!id(p?.id)||ids.has(p.id)||!id(p.staffId)||p.schoolId!==schoolId||p.fiscalYear!==fiscalYear||p.version!==1||p.active!==true||!exact(p.approval,['recordId','approvedBy','approvedAt','draftDigest'])||p.approval.recordId!==p.id||!id(p.approval.approvedBy))fail();
  ids.add(p.id);
  const s=staff.get(p.staffId);if(!s)fail();
  const {active,approval,...payload}=p;
  // Historical payload validation does not assert present-day employment.
  validateSalaryProfilePayload(scope,{...s,active:true,appointment:p.appointment},payload);
  const lo=monthIndex(p.fromMonth),hi=monthIndex(p.toMonth),prior=periods.get(p.staffId)??[];
  if(lo>hi||prior.some(([a,b])=>lo<=b&&hi>=a))fail();prior.push([lo,hi]);periods.set(p.staffId,prior);
  const keys=[paths.drafts+'/'+p.id,paths.reviews+'/'+p.id,paths.receipts+'/'+p.id];
  for(const k of keys)expected.add(k);
  const [draft,decision,receipt]=keys.map(k=>documents.get(k));
  verifyProductionMonthlyProfile({profile:p,draft,decision,receipt,revision:config.revision});
  if(revisions.has(receipt.configRevision))fail();revisions.add(receipt.configRevision);
 }
 if(documents.size!==expected.size||[...documents.keys()].some(k=>!expected.has(k)))fail();
 // This proposed schema increments once per activation and has no other revision writers.
 for(let i=1;i<=config.revision;i++)if(!revisions.has(i))fail();
 return {format:'smss-activated-salary-evidence-backup-review-v1',documentCount:documents.size,activatedProfileCount:ids.size,revision:config.revision,activatedEvidenceReconciled:true,pendingDraftsIncluded:false,completeCaptureVerified:false,actualRestoreVerified:false,policyEvidenceVerified:false,executionAllowed:false,postingAuthorized:false,paymentAuthorized:false};
}

const format='smss-activated-salary-evidence-synthetic-v1',maxBytes=32000000;
export function makeActivatedSalaryEvidenceRehearsal({schoolId,fiscalYear,documents}){
 validateActivatedSalaryEvidenceBackup({schoolId,fiscalYear,documents});
 const text=JSON.stringify({format,schoolId,fiscalYear,syntheticOnly:true,documents:[...documents]});
 if(Buffer.byteLength(text)>maxBytes)fail();return text;
}
export function previewActivatedSalaryEvidenceRecovery({schoolId,fiscalYear,backupText,targetDocuments}){
 productionPayrollPaths(schoolId,fiscalYear);
 // Require an explicitly empty target inventory, not an unknown target.
 if(!(targetDocuments instanceof Map)||targetDocuments.size!==0||typeof backupText!=='string'||Buffer.byteLength(backupText)>maxBytes)fail();
 const b=JSON.parse(backupText);
 if(!exact(b,['format','schoolId','fiscalYear','syntheticOnly','documents'])||b.format!==format||b.schoolId!==schoolId||b.fiscalYear!==fiscalYear||b.syntheticOnly!==true||!Array.isArray(b.documents)||b.documents.length>1502)fail();
 if(b.documents.some(x=>!Array.isArray(x)||x.length!==2||typeof x[0]!=='string'))fail();
 const documents=new Map(b.documents);
 if(documents.size!==b.documents.length)fail();
 return {...validateActivatedSalaryEvidenceBackup({schoolId,fiscalYear,documents}),syntheticOnly:true,emptyTargetInventorySupplied:true,actualTargetVerified:false};
}
