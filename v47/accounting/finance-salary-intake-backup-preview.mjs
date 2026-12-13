// Offline reconciliation of the new synthetic salary intake evidence.
// Does not establish historical identity or authorize any restore.
import {isDeepStrictEqual} from 'node:util';
import {salaryDraftDigest} from './finance-private-salary-draft-review.mjs';
import {validateSalaryProfileBackup} from './finance-salary-profile-backup-preview.mjs';
import {validateSalaryProfilePayload} from './nepal-payroll-profile-plan.mjs';
import {financeStoragePaths} from './finance-storage-plan.mjs';
const fail=()=>{throw Error('Salary intake backup reconciliation failed');};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===[...k].sort().join(',');
const iso=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const rev=x=>Number.isSafeInteger(x)&&x>=0;
const draftFields=['schoolId','fiscalYear','draftId','staffId','createdBy','profile','status','schema','postingAuthorized','paymentAuthorized','createdAt'];
const reviewFields=['schoolId','fiscalYear','draftId','staffId','makerUid','reviewerUid','draftDigest','decision','reason','schema','profileActivated','postingAuthorized','paymentAuthorized','reviewedAt'];
const receiptFields=['schoolId','fiscalYear','draftId','draftDigest','reviewerUid','profileRevision','previousConfigRevision','configRevision','at','syntheticOnly','postingAuthorized','paymentAuthorized'];
export function validateSalaryIntakeBackup({schoolId,fiscalYear,config,profileDocuments,intakeDocuments}){
 const scope={schoolId,fiscalYear},p=financeStoragePaths(schoolId,fiscalYear),root=p.year+'/auxiliary/payroll';
 const profiles=validateSalaryProfileBackup({...scope,config,documents:profileDocuments});
 if(!(intakeDocuments instanceof Map)||intakeDocuments.size>3000)fail();
 const types=['accounting_salary_drafts','accounting_salary_draft_reviews','accounting_salary_draft_activation_receipts'];
 const groups=types.map(()=>new Map()),scoped=x=>x?.schoolId===schoolId&&x.fiscalYear===fiscalYear;
 for(const [path,value] of intakeDocuments){
  if(typeof path!=='string'||!path.startsWith(p.school+'/')||!scoped(value))fail();
  const [collection,key,...extra]=path.slice(p.school.length+1).split('/'),index=types.indexOf(collection);
  if(index<0||extra.length||!id(key)||value.draftId!==key)fail();
  groups[index].set(key,value);
 }
 const [drafts,reviews,receipts]=groups,usedRevisions=new Set();
 for(const [key,d] of drafts){
  if(!exact(d,draftFields)||d.status!=='draft'||d.schema!=='salary-draft-intake-v1'||d.postingAuthorized!==false||d.paymentAuthorized!==false||!id(d.createdBy)||!id(d.staffId)||!iso(d.createdAt)||!scoped(d.profile)||d.profile.id!==key||d.profile.staffId!==d.staffId)fail();
  // Historical draft evidence may outlive the staff roster; this validates
  // the stored payroll payload only, not current employment or eligibility.
  validateSalaryProfilePayload(scope,{id:d.staffId,schoolId,active:true,name:'Historical payroll validation only'},d.profile);
  const v=reviews.get(key),r=receipts.get(key),profile=profileDocuments.get(root+'/profile_reviews/'+key);
  if(!v){if(r||profile)fail();continue;}
  if(!exact(v,reviewFields)||v.staffId!==d.staffId||v.makerUid!==d.createdBy||!id(v.reviewerUid)||v.reviewerUid===d.createdBy||v.draftDigest!==salaryDraftDigest(d)||!['approve','return'].includes(v.decision)||typeof v.reason!=='string'||v.reason!==v.reason.trim()||v.reason.length>300||/[\u0000-\u001f]/.test(v.reason)||v.decision==='return'&&!v.reason||v.schema!=='salary-draft-review-v1'||v.profileActivated!==false||v.postingAuthorized!==false||v.paymentAuthorized!==false||!iso(v.reviewedAt)||v.reviewedAt<d.createdAt)fail();
  if(!r){if(profile)fail();continue;}
  if(!exact(r,receiptFields)||v.decision!=='approve'||r.draftDigest!==v.draftDigest||r.reviewerUid!==v.reviewerUid||r.profileRevision!==3||!rev(r.previousConfigRevision)||!rev(r.configRevision)||r.configRevision!==r.previousConfigRevision+3||r.configRevision>config.revision||!iso(r.at)||r.at<v.reviewedAt||r.syntheticOnly!==true||r.postingAuthorized!==false||r.paymentAuthorized!==false)fail();
  for(let n=r.previousConfigRevision+1;n<=r.configRevision;n++){if(usedRevisions.has(n))fail();usedRevisions.add(n);}
  if(profile?.status!=='approved'||profile.revision!==3||profile.createdBy!==d.createdBy||!isDeepStrictEqual(profile.profile,d.profile)||profile.reason!==v.reason)fail();
  const [a,b,c]=[1,2,3].map(n=>profileDocuments.get(root+'/profile_audit/'+key+'-r'+n));
  if(a?.action!=='create'||b?.action!=='submit'||c?.action!=='approve'||a.at!==d.createdAt||b.at!==d.createdAt||c.at!==v.reviewedAt||a.actorUid!==d.createdBy||b.actorUid!==d.createdBy||c.actorUid!==v.reviewerUid)fail();
 }
 for(const key of reviews.keys())if(!drafts.has(key))fail();
 for(const key of receipts.keys())if(!reviews.has(key))fail();
 return {format:'smss-salary-intake-backup-review-v1',draftCount:drafts.size,reviewCount:reviews.size,activationCount:receipts.size,profileAuditCount:profiles.auditCount,syntheticOnly:true,historicalIdentityVerified:false,completeCaptureVerified:false,actualRestoreVerified:false,executionAllowed:false,postingAuthorized:false,paymentAuthorized:false};
}

const format='smss-salary-intake-backup-v1',maxBytes=32000000;
const collections=['accounting_salary_draft_control','accounting_salary_drafts','accounting_salary_draft_reviews','accounting_salary_draft_activation_receipts'];
function backupScope(schoolId,fiscalYear){
 const p=financeStoragePaths(schoolId,fiscalYear),root=p.year+'/auxiliary/payroll';
 return {p,root,control:p.school+'/accounting_salary_draft_control/'+fiscalYear.replace('/','-')};
}
function reviewDocuments({schoolId,fiscalYear,documents}){
 const {p,root,control}=backupScope(schoolId,fiscalYear);
 if(!(documents instanceof Map)||documents.size>23002)fail();
 const state=documents.get(control);
 if(!exact(state,['schoolId','fiscalYear','status','schema'])||state.schoolId!==schoolId||state.fiscalYear!==fiscalYear||!['open','closed'].includes(state.status)||state.schema!=='salary-draft-intake-v1')fail();
 const config=documents.get(root),profileDocuments=new Map(),intakeDocuments=new Map();
 for(const [path,value] of documents){
  if(typeof path!=='string')fail();
  if(path===root||path===control)continue;
  if(path.startsWith(root+'/'))profileDocuments.set(path,value);
  else if(collections.slice(1).some(n=>path.startsWith(p.school+'/'+n+'/')))intakeDocuments.set(path,value);
  else fail();
 }
 return {...validateSalaryIntakeBackup({schoolId,fiscalYear,config,profileDocuments,intakeDocuments}),documentCount:documents.size,controlIncluded:true};
}
export function makeSalaryIntakeBackup(input){
 reviewDocuments(input);
 const {schoolId,fiscalYear,documents}=input;
 const text=JSON.stringify({format,schoolId,fiscalYear,syntheticOnly:true,documents:[...documents]});
 if(Buffer.byteLength(text)>maxBytes)fail();return text;
}
export function previewSalaryIntakeRestore({schoolId,fiscalYear,backupText,targetDocuments}){
 const {p,root}=backupScope(schoolId,fiscalYear);
 if(!(targetDocuments instanceof Map)||[...targetDocuments.keys()].some(path=>typeof path!=='string'||path===root||path.startsWith(root+'/')||collections.some(n=>path.startsWith(p.school+'/'+n+'/')))||typeof backupText!=='string'||Buffer.byteLength(backupText)>maxBytes)fail();
 const x=JSON.parse(backupText);
 if(!exact(x,['format','schoolId','fiscalYear','syntheticOnly','documents'])||x.format!==format||x.schoolId!==schoolId||x.fiscalYear!==fiscalYear||x.syntheticOnly!==true||!Array.isArray(x.documents)||x.documents.length>23002||x.documents.some(v=>!Array.isArray(v)||v.length!==2||typeof v[0]!=='string'))fail();
 const documents=new Map(x.documents);if(documents.size!==x.documents.length)fail();
 return reviewDocuments({schoolId,fiscalYear,documents});
}
