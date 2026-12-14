// Bridge reviewed immutable salary drafts into the existing sandbox payroll profile
// lifecycle. Local emulator only. No production profile activation or payment.
import {isDeepStrictEqual} from 'node:util';
import {planSalaryDraftReview,salaryDraftDigest} from './finance-private-salary-draft-review.mjs';
import {planSalaryProfileTransition} from './nepal-payroll-profile-plan.mjs';
import {verifyFinanceEmulatorToken} from './finance-auth-transaction-emulator.mjs';
import {financeStoragePaths} from './finance-storage-plan.mjs';
const fail=()=>{throw Error('Reviewed salary draft activation rehearsal refused');};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===[...k].sort().join(',');
function scopeOf(request){
 if(!exact(request,['schoolId','fiscalYear','draftId','expectedDigest','expectedConfigRevision'])||!/^\d{9}$/.test(request.schoolId)||request.fiscalYear!=='2083/84'||!id(request.draftId)||typeof request.expectedDigest!=='string'||!/^[a-f0-9]{64}$/.test(request.expectedDigest)||!Number.isSafeInteger(request.expectedConfigRevision)||request.expectedConfigRevision<0)fail();
 return {schoolId:request.schoolId,fiscalYear:request.fiscalYear};
}
export function planReviewedSalaryActivation({request,actorUid,school,approverGrant,makerGrant,control,staff,draft,decision,year,config,existingProfile,now}){
 const scope=scopeOf(request),{schoolId}=scope;
 if(existingProfile!==undefined||config?.revision!==request.expectedConfigRevision||decision?.decision!=='approve'||decision.reviewerUid!==actorUid||decision.draftDigest!==request.expectedDigest||salaryDraftDigest(draft)!==request.expectedDigest)fail();
 const checked=planSalaryDraftReview({request:{...scope,draftId:request.draftId,expectedDigest:request.expectedDigest,decision:'approve',reason:decision.reason},actorUid,school,approverGrant,makerGrant,control,staff,draft,existing:decision,now});
 if(checked.create)fail();
 // Exact record identity; the existing payroll configuration remains authoritative
 // for monthly eligibility and rejects overlapping approved profile periods.
 const matching=config.staff?.filter(x=>x.id===draft.staffId&&x.schoolId===schoolId&&x.active===true);
 if(matching?.length!==1)fail();
 const base={school,year};
 const req={...scope,recordId:request.draftId};
 const create=planSalaryProfileTransition({...base,actorUid:draft.createdBy,grant:makerGrant,config,old:undefined,request:{...req,action:'create',expectedRevision:0,profile:draft.profile},now:draft.createdAt});
 const submitted=planSalaryProfileTransition({...base,actorUid:draft.createdBy,grant:makerGrant,config:{...config,...create.configPatch},old:create.record,request:{...req,action:'submit',expectedRevision:1},now:draft.createdAt});
 const approved=planSalaryProfileTransition({...base,actorUid,grant:approverGrant,config:{...config,...submitted.configPatch},old:submitted.record,request:{...req,action:'approve',expectedRevision:2,reason:decision.reason},now:decision.reviewedAt});
 const receipt={...scope,draftId:request.draftId,draftDigest:request.expectedDigest,reviewerUid:actorUid,profileRevision:approved.record.revision,previousConfigRevision:config.revision,configRevision:approved.configPatch.revision,at:now,syntheticOnly:true,postingAuthorized:false,paymentAuthorized:false};
 return {record:approved.record,configPatch:approved.configPatch,audits:[create,submitted,approved].map(x=>({id:x.auditId,data:x.audit})),receipt,emulatorOnly:true};
}
export async function activateReviewedSalaryEmulator({auth,db,idToken,request}){
 const actor=await verifyFinanceEmulatorToken({auth,db,idToken});
 const scope=scopeOf(request),p=financeStoragePaths(scope.schoolId,scope.fiscalYear),root=p.year+'/auxiliary/payroll';
 const recordPath=root+'/profile_reviews/'+request.draftId,receiptPath=p.school+'/accounting_salary_draft_activation_receipts/'+request.draftId;
 const draftPath=p.school+'/accounting_salary_drafts/'+request.draftId,decisionPath=p.school+'/accounting_salary_draft_reviews/'+request.draftId;
 return db.runTransaction(async tx=>{
  const [s,g,c,d,e,y,cfg,old,receipt]=await tx.getAll(...[p.school,p.grants+'/'+actor.uid,p.school+'/accounting_salary_draft_control/'+scope.fiscalYear.replace('/','-'),draftPath,decisionPath,p.year,root,recordPath,receiptPath].map(k=>db.doc(k)));
  const draft=d.data();if(!id(draft?.createdBy)||!id(draft?.staffId)||receipt.exists)fail();
  const [m,r]=await tx.getAll(db.doc(p.grants+'/'+draft.createdBy),db.doc(p.school+'/staff/'+draft.staffId));
  const plan=planReviewedSalaryActivation({request,actorUid:actor.uid,school:s.data(),approverGrant:g.data(),makerGrant:m.data(),control:c.data(),staff:r.data(),draft,decision:e.data(),year:y.data(),config:cfg.data(),existingProfile:old.data(),now:new Date().toISOString()});
  const audits=plan.audits.map(a=>db.doc(root+'/profile_audit/'+a.id));
  if((await tx.getAll(...audits)).some(a=>a.exists))fail();
  tx.update(db.doc(root),plan.configPatch);tx.create(db.doc(recordPath),plan.record);for(let i=0;i<audits.length;i++)tx.create(audits[i],plan.audits[i].data);tx.create(db.doc(receiptPath),plan.receipt);
  return {format:'smss-reviewed-salary-activation-rehearsal-v1',profileActivatedInEmulator:true,configRevision:plan.configPatch.revision,postingAuthorized:false,paymentAuthorized:false,emulatorOnly:true};
 },{maxAttempts:5});
}
