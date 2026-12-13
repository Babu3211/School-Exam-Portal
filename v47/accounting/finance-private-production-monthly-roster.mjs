// Proposed production payroll roster reader, NOT exposed by a route.
// Separate payroll-year tree avoids replacing the existing accounting year.
import {isDeepStrictEqual} from 'node:util';
import {monthIndex} from './nepal-payroll-2083.mjs';
import {salaryDraftDigest} from './finance-private-salary-draft-review.mjs';
import {verifyPrivateFinanceActor} from './finance-private-write-boundary.mjs';
const fail=()=>{throw Error('Private monthly payroll roster refused');};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===[...k].sort().join(',');
const iso=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const sha=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const bounded=x=>Buffer.byteLength(JSON.stringify(x),'utf8')<=524288;
export function productionPayrollPaths(schoolId,fiscalYear){
 if(typeof schoolId!=='string'||!/^\d{9}$/.test(schoolId)||fiscalYear!=='2083/84')fail();
 const school='schools/'+schoolId,year=school+'/accounting_payroll_years/2083-84';
 return {school,year,config:year+'/configuration/current',receipts:year+'/activation_receipts',drafts:school+'/accounting_salary_drafts',reviews:school+'/accounting_salary_draft_reviews',grants:school+'/accounting_members'};
}
export function selectProductionMonthlyRoster({request,actorUid,school,grant,year,config}){
 if(!exact(request,['schoolId','fiscalYear','month','expectedRevision','after','pageSize'])||!id(actorUid)||!Number.isSafeInteger(request.expectedRevision)||request.expectedRevision<0||!Number.isInteger(request.pageSize)||request.pageSize<1||request.pageSize>25||request.after!==null&&!id(request.after))fail();
 const {schoolId,fiscalYear,month,expectedRevision,after,pageSize}=request;productionPayrollPaths(schoolId,fiscalYear);const i=monthIndex(month);
 if(school?.id!==schoolId||school.active!==true||!exact(grant,['schoolId','uid','role','active'])||grant.schoolId!==schoolId||grant.uid!==actorUid||grant.active!==true||grant.role!=='accountant')fail();
 if(!exact(year,['schoolId','fiscalYear','status','mode'])||year.schoolId!==schoolId||year.fiscalYear!==fiscalYear||year.status!=='open'||year.mode!=='production-payroll-v1')fail();
 if(!exact(config,['schoolId','fiscalYear','mode','module','payrollPolicy','revision','policyEvidenceReference','backupEvidenceReference','staff','profiles'])||config.schoolId!==schoolId||config.fiscalYear!==fiscalYear||config.mode!=='production-payroll-config-v1'||config.module!=='payroll'||config.payrollPolicy!=='nepal-2083-v1'||config.revision!==expectedRevision||typeof config.policyEvidenceReference!=='string'||!config.policyEvidenceReference.trim()||typeof config.backupEvidenceReference!=='string'||!config.backupEvidenceReference.trim()||!Array.isArray(config.staff)||config.staff.length>200||!Array.isArray(config.profiles)||config.profiles.length>500||!bounded(config))fail();
 const staff=new Map(),ids=new Set(),periods=new Map(),rows=[];
 for(const s of config.staff){if(!id(s?.id)||s.schoolId!==schoolId||staff.has(s.id)||typeof s.active!=='boolean')fail();staff.set(s.id,s);}
 for(const p of config.profiles){
  if(!id(p?.id)||!id(p.staffId)||ids.has(p.id)||p.schoolId!==schoolId||p.fiscalYear!==fiscalYear||p.version!==1||p.active!==true||!exact(p.approval,['recordId','approvedBy','approvedAt','draftDigest'])||p.approval.recordId!==p.id||!id(p.approval.approvedBy)||!iso(p.approval.approvedAt)||!sha(p.approval.draftDigest))fail();
  ids.add(p.id);const lo=monthIndex(p.fromMonth),hi=monthIndex(p.toMonth),prior=periods.get(p.staffId)??[];
  if(lo>hi||prior.some(([a,b])=>lo<=b&&hi>=a))fail();
  prior.push([lo,hi]);periods.set(p.staffId,prior);
  const s=staff.get(p.staffId);if(!s)fail();
  if(s.active&&lo<=i&&hi>=i){if(s.appointment!==p.appointment||typeof s.name!=='string'||!s.name.trim())fail();rows.push(p);}
 }
 rows.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 if(after!==null&&!rows.some(p=>p.id===after))fail();
 const rest=after===null?rows:rows.filter(p=>p.id>after),selected=rest.slice(0,pageSize);
 return {selected,nextAfter:rest.length>pageSize?selected.at(-1).id:null,staff};
}
export function verifyProductionMonthlyProfile({profile,draft,decision,receipt,revision}){
 const {active,approval,...payload}=profile;
 if(!draft||draft.schema!=='salary-draft-intake-v1'||draft.status!=='draft'||draft.schoolId!==profile.schoolId||draft.fiscalYear!==profile.fiscalYear||draft.draftId!==profile.id||draft.staffId!==profile.staffId||!id(draft.createdBy)||!iso(draft.createdAt)||draft.postingAuthorized!==false||draft.paymentAuthorized!==false||!isDeepStrictEqual(draft.profile,payload)||salaryDraftDigest(draft)!==approval.draftDigest)fail();
 if(!decision||decision.schema!=='salary-draft-review-v1'||decision.schoolId!==profile.schoolId||decision.fiscalYear!==profile.fiscalYear||decision.draftId!==profile.id||decision.staffId!==profile.staffId||decision.makerUid!==draft.createdBy||decision.reviewerUid!==approval.approvedBy||decision.reviewerUid===draft.createdBy||decision.draftDigest!==approval.draftDigest||decision.decision!=='approve'||decision.reviewedAt!==approval.approvedAt||decision.reviewedAt<draft.createdAt||decision.profileActivated!==false||decision.postingAuthorized!==false||decision.paymentAuthorized!==false)fail();
 if(!exact(receipt,['schoolId','fiscalYear','draftId','draftDigest','reviewerUid','previousConfigRevision','configRevision','at','schema','postingAuthorized','paymentAuthorized'])||receipt.schema!=='production-payroll-configuration-receipt-v1'||receipt.schoolId!==profile.schoolId||receipt.fiscalYear!==profile.fiscalYear||receipt.draftId!==profile.id||receipt.draftDigest!==approval.draftDigest||receipt.reviewerUid!==approval.approvedBy||!Number.isSafeInteger(receipt.previousConfigRevision)||receipt.previousConfigRevision<0||receipt.configRevision!==receipt.previousConfigRevision+1||receipt.configRevision>revision||!iso(receipt.at)||receipt.at<decision.reviewedAt||receipt.postingAuthorized!==false||receipt.paymentAuthorized!==false)fail();
 return true;
}
export async function readPrivateProductionMonthlyRoster({auth,db,idToken,request,env}){
 const actor=await verifyPrivateFinanceActor({auth,db,idToken,env});
 const p=productionPayrollPaths(request?.schoolId,request?.fiscalYear);
 return db.runTransaction(async tx=>{
  const [s,g,y,c]=await tx.getAll(...[p.school,p.grants+'/'+actor.uid,p.year,p.config].map(x=>db.doc(x)));
  const config=c.data(),selection=selectProductionMonthlyRoster({request,actorUid:actor.uid,school:s.data(),grant:g.data(),year:y.data(),config});
  const refs=selection.selected.flatMap(row=>[p.drafts+'/'+row.id,p.reviews+'/'+row.id,p.receipts+'/'+row.id]);
  const proof=refs.length?await tx.getAll(...refs.map(x=>db.doc(x))):[];
  const rows=selection.selected.map((profile,i)=>{
   verifyProductionMonthlyProfile({profile,draft:proof[i*3].data(),decision:proof[i*3+1].data(),receipt:proof[i*3+2].data(),revision:config.revision});
   return {id:profile.id,version:profile.version,staffId:profile.staffId,appointment:profile.appointment,name:selection.staff.get(profile.staffId).name};
  });
  return {format:'smss-private-production-monthly-roster-v1',revision:config.revision,month:request.month,rows,nextAfter:selection.nextAfter,readOnly:true,policyEvidenceVerified:false,backupEvidenceVerified:false,executionAllowed:false,postingAuthorized:false,paymentAuthorized:false};
 },{readOnly:true});
}
