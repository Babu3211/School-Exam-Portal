// Private production salary configuration planning candidate. No database writes.
// Never convert an emulator year, profile, audit or receipt into production evidence.
import {planSalaryDraftReview,salaryDraftDigest} from './finance-private-salary-draft-review.mjs';
import {validateSalaryProfilePayload} from './nepal-payroll-profile-plan.mjs';
import {monthIndex} from './nepal-payroll-2083.mjs';
const fail=()=>{throw Error('Production salary configuration plan refused');};
const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===[...k].sort().join(',');
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const iso=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const ref=x=>typeof x==='string'&&x===x.trim()&&x.length>0&&x.length<=160&&!/[\u0000-\u001f\u007f]/.test(x);
export function planPrivateProductionSalaryConfiguration({request,actorUid,school,approverGrant,makerGrant,control,staff,draft,decision,year,config,existingReceipt,now}){
 if(!exact(request,['schoolId','fiscalYear','draftId','expectedDigest','expectedConfigRevision'])||typeof request.schoolId!=='string'||!/^\d{9}$/.test(request.schoolId)||request.fiscalYear!=='2083/84'||!id(request.draftId)||typeof request.expectedDigest!=='string'||!/^[a-f0-9]{64}$/.test(request.expectedDigest)||!Number.isSafeInteger(request.expectedConfigRevision)||request.expectedConfigRevision<0||!id(actorUid)||!iso(now)||existingReceipt!==undefined)fail();
 const {schoolId,fiscalYear,draftId,expectedDigest,expectedConfigRevision}=request,scope={schoolId,fiscalYear};
 // Separate explicit live-configuration schema, never accept a sandbox.
 if(!exact(year,['schoolId','fiscalYear','status','mode'])||year.schoolId!==schoolId||year.fiscalYear!==fiscalYear||year.status!=='open'||year.mode!=='production-payroll-v1')fail();
 if(!exact(config,['schoolId','fiscalYear','mode','module','payrollPolicy','revision','policyEvidenceReference','backupEvidenceReference','staff','profiles'])||config.schoolId!==schoolId||config.fiscalYear!==fiscalYear||config.mode!=='production-payroll-config-v1'||config.module!=='payroll'||config.payrollPolicy!=='nepal-2083-v1'||config.revision!==expectedConfigRevision||!Number.isSafeInteger(config.revision+1)||!ref(config.policyEvidenceReference)||!ref(config.backupEvidenceReference)||!Array.isArray(config.staff)||config.staff.length>200||!Array.isArray(config.profiles)||config.profiles.length>=500)fail();
 if(decision?.decision!=='approve'||decision.reviewerUid!==actorUid||decision.draftDigest!==expectedDigest||salaryDraftDigest(draft)!==expectedDigest)fail();
 const checked=planSalaryDraftReview({request:{...scope,draftId,expectedDigest,decision:'approve',reason:decision.reason},actorUid,school,approverGrant,makerGrant,control,staff,draft,existing:decision,now});
 if(checked.create)fail();
 const matches=config.staff.filter(x=>x?.id===draft.staffId&&x.schoolId===schoolId&&x.active===true);
 if(matches.length!==1||matches[0].appointment!==draft.profile.appointment)fail();
 validateSalaryProfilePayload(scope,matches[0],draft.profile);
 const ids=new Set(),start=monthIndex(draft.profile.fromMonth),end=monthIndex(draft.profile.toMonth);
 for(const p of config.profiles){
  if(!p||p.schoolId!==schoolId||p.fiscalYear!==fiscalYear||!id(p.id)||!id(p.staffId)||ids.has(p.id)||p.active!==true||!p.approval||p.approval.recordId!==p.id||!id(p.approval.approvedBy)||!iso(p.approval.approvedAt)||p.approval.draftDigest===undefined||typeof p.approval.draftDigest!=='string'||!/^[a-f0-9]{64}$/.test(p.approval.draftDigest))fail();
  ids.add(p.id);
  const lo=monthIndex(p.fromMonth),hi=monthIndex(p.toMonth);
  if(lo>hi||p.id===draftId||p.staffId===draft.staffId&&lo<=end&&hi>=start)fail();
 }
 const approved={...draft.profile,active:true,approval:{recordId:draftId,approvedBy:actorUid,approvedAt:decision.reviewedAt,draftDigest:expectedDigest}};
 const configPatch={revision:config.revision+1,profiles:[...config.profiles,approved]};
 const receipt={...scope,draftId,draftDigest:expectedDigest,reviewerUid:actorUid,previousConfigRevision:config.revision,configRevision:configPatch.revision,at:now,schema:'production-payroll-configuration-receipt-v1',postingAuthorized:false,paymentAuthorized:false};
 // Evidence references alone are not certification. No live transaction or reader
 // is enabled by this pure plan, including no production activation authorization.
 return {configPatch,receipt,policyEvidenceVerified:false,backupEvidenceVerified:false,executionAllowed:false,postingAuthorized:false,paymentAuthorized:false};
}
