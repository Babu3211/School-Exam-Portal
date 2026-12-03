// Immutable salary draft review candidate. No activation, payment or ledger posting.
import {isDeepStrictEqual} from 'node:util';
import {createHash} from 'node:crypto';
import {planPrivateSalaryDraft} from './finance-private-salary-draft-candidate.mjs';
import {verifyFinanceEmulatorToken} from './finance-auth-transaction-emulator.mjs';
import {requirePrivateFinanceWriteRelease,verifyPrivateFinanceActor} from './finance-private-write-boundary.mjs';
const fail=()=>{throw Error('Private salary draft review refused');};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const exact=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===[...k].sort().join(',');
const iso=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
function canonical(x){
 if(x===null||typeof x==='boolean'||typeof x==='string'||Number.isSafeInteger(x))return x;
 if(Array.isArray(x))return x.map(canonical);
 if(x&&Object.getPrototypeOf(x)===Object.prototype)return Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])]));
 fail();
}
export function salaryDraftDigest(draft){return createHash('sha256').update(JSON.stringify(canonical(draft))).digest('hex');}
function scopeOf(request){
 if(!exact(request,['schoolId','fiscalYear','draftId','expectedDigest','decision','reason'])||!/^\d{9}$/.test(request.schoolId)||request.fiscalYear!=='2083/84'||!id(request.draftId)||typeof request.expectedDigest!=='string'||!/^[a-f0-9]{64}$/.test(request.expectedDigest)||!['approve','return'].includes(request.decision)||typeof request.reason!=='string'||request.reason!==request.reason.trim()||request.reason.length>300||/[\u0000-\u001f]/.test(request.reason)||request.decision==='return'&&!request.reason)fail();
 return {schoolId:request.schoolId,fiscalYear:request.fiscalYear};
}
export function planSalaryDraftReview({request,actorUid,school,approverGrant,makerGrant,control,staff,draft,existing,now}){
 const scope=scopeOf(request),{schoolId}=scope;
 if(!id(actorUid)||!id(draft?.createdBy)||actorUid===draft.createdBy||!iso(now)||!iso(draft.createdAt)||draft.createdAt>now||!exact(approverGrant,['schoolId','uid','role','active'])||approverGrant.schoolId!==schoolId||approverGrant.uid!==actorUid||approverGrant.role!=='approver'||approverGrant.active!==true)fail();
 // Revalidate the entire immutable draft against authoritative current staff and grants.
 const checked=planPrivateSalaryDraft({request:{...scope,draftId:request.draftId,profile:draft.profile},actorUid:draft.createdBy,school,grant:makerGrant,control,staff,existing:draft,now});
 if(checked.create||salaryDraftDigest(draft)!==request.expectedDigest)fail();
 const record={...scope,draftId:request.draftId,staffId:draft.staffId,makerUid:draft.createdBy,reviewerUid:actorUid,draftDigest:request.expectedDigest,decision:request.decision,reason:request.reason,schema:'salary-draft-review-v1',profileActivated:false,postingAuthorized:false,paymentAuthorized:false};
 if(existing!==undefined){
  if(!iso(existing.reviewedAt)||existing.reviewedAt<draft.createdAt||existing.reviewedAt>now||!isDeepStrictEqual(existing,{...record,reviewedAt:existing.reviewedAt}))fail();
  return {create:false,record:existing};
 }
 return {create:true,record:{...record,reviewedAt:now}};
}
async function transactSalaryDraftReview({db,actor,request,emulatorOnly}){
 const {schoolId,fiscalYear}=scopeOf(request),root='schools/'+schoolId,draftPath=root+'/accounting_salary_drafts/'+request.draftId,decisionPath=root+'/accounting_salary_draft_reviews/'+request.draftId;
 return db.runTransaction(async tx=>{
  const [s,a,c,d,e]=await tx.getAll(...[root,root+'/accounting_members/'+actor.uid,root+'/accounting_salary_draft_control/'+fiscalYear.replace('/','-'),draftPath,decisionPath].map(p=>db.doc(p)));
  const draft=d.data();
  if(!id(draft?.staffId)||!id(draft?.createdBy))fail();
  const [m,r]=await tx.getAll(db.doc(root+'/accounting_members/'+draft.createdBy),db.doc(root+'/staff/'+draft.staffId));
  const result=planSalaryDraftReview({request,actorUid:actor.uid,school:s.data(),approverGrant:a.data(),makerGrant:m.data(),control:c.data(),staff:r.data(),draft,existing:e.data(),now:new Date().toISOString()});
  if(result.create)tx.create(db.doc(decisionPath),result.record);
  return {format:'smss-salary-draft-review-receipt-v1',reviewRecorded:true,alreadyRecorded:!result.create,profileActivated:false,postingAuthorized:false,paymentAuthorized:false,emulatorOnly};
 },{maxAttempts:5});
}

export async function reviewSalaryDraftEmulator({auth,db,idToken,request}){
 const actor=await verifyFinanceEmulatorToken({auth,db,idToken});
 return transactSalaryDraftReview({db,actor,request,emulatorOnly:true});
}
// Production-targeted adapter is hard-disabled pending independent release review.
export async function commitPrivateSalaryDraftReview({auth,db,idToken,request,env}){
 requirePrivateFinanceWriteRelease(env);
 const actor=await verifyPrivateFinanceActor({auth,db,idToken,env});
 return transactSalaryDraftReview({db,actor,request,emulatorOnly:false});
}
