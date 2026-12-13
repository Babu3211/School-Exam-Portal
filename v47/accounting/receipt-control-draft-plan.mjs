// Private pure transaction plan for a synthetic receipt-control draft.
// No SDK, browser entry point, live authorization, issued receipt or ledger posting.
import {financeStoragePaths} from './finance-storage-plan.mjs';
import {reviewReceiptControl} from './receipt-control-review.mjs';
const fail=()=>{throw Error('रसिद मस्यौदाको संस्करण, जिम्मेवारी वा समीक्षा मिलेन।');};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===keys;
const copy=x=>structuredClone(x);
const text=x=>typeof x==='string'&&x===x.trim()&&x.length>0&&x.length<=160&&!/[\u0000-\u001f]/.test(x);
const flags={syntheticOnly:true,officialReceiptIssued:false,postingAuthorized:false,executionAllowed:false};
const docKeys='events,executionAllowed,fiscalYear,makerUid,officialReceiptIssued,postingAuthorized,reason,reviewerUid,revision,schoolId,status,syntheticOnly';
export function validateOld(old,scope){
 if(!exact(old,docKeys)||old.schoolId!==scope.schoolId||old.fiscalYear!==scope.fiscalYear||Object.keys(flags).some(k=>old[k]!==flags[k])||!id(old.makerUid)||!Number.isSafeInteger(old.revision)||old.revision<1||!['draft','reviewed','returned'].includes(old.status))fail();
 if(old.status==='draft'?(old.reviewerUid!==null||old.reason!==''):(!id(old.reviewerUid)||old.reviewerUid===old.makerUid||(old.status==='returned'?!text(old.reason):old.reason!=='')))fail();
 if(!Array.isArray(old.events)||old.events.length<1||old.events.length>100)fail();
 reviewReceiptControl({...scope,events:old.events});
}
export function planReceiptControlDraft({schoolId,fiscalYear,school,grant,actorUid,old=null,command,serverTime}){
 const paths=financeStoragePaths(schoolId,fiscalYear),scope={schoolId,fiscalYear};
 if(fiscalYear!=='2083/84'||school?.id!==schoolId||school.active!==true||!id(actorUid)||!exact(grant,'active,role,schoolId,uid')||grant.schoolId!==schoolId||grant.uid!==actorUid||grant.active!==true||!['accountant','approver'].includes(grant.role))fail();
 if(typeof serverTime!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(serverTime)||!Number.isFinite(Date.parse(serverTime))||new Date(serverTime).toISOString()!==serverTime)fail();
 if(!command||!Number.isSafeInteger(command.expectedRevision)||command.expectedRevision<0||command.expectedRevision>=1000||!['save','review','return'].includes(command.action))fail();
 const action=command.action;
 if(!exact(command,action==='save'?'action,events,expectedRevision':action==='review'?'action,expectedRevision':'action,expectedRevision,reason'))fail();
 if(old){validateOld(old,scope);if(old.revision!==command.expectedRevision)fail();}else if(command.expectedRevision!==0||action!=='save')fail();
 let next={...scope,...flags,revision:command.expectedRevision+1,makerUid:old?.makerUid??actorUid,reviewerUid:null,status:'draft',reason:'',events:[]};
 if(action==='save'){
  if(grant.role!=='accountant'||old&&(old.makerUid!==actorUid||old.status==='reviewed')||!Array.isArray(command.events)||command.events.length<1||command.events.length>100)fail();
  next.events=copy(command.events);
 }else{
  if(!old||grant.role!=='approver'||old.makerUid===actorUid)fail();
  next.events=copy(old.events);next.reviewerUid=actorUid;
  if(action==='review'){if(old.status!=='draft')fail();next.status='reviewed';}
  else{if(!['draft','reviewed'].includes(old.status)||!text(command.reason))fail();next.status='returned';next.reason=command.reason;}
 }
 const review=reviewReceiptControl({...scope,events:next.events});
 const draftPath=paths.year+'/receipt_control_demo/register',auditPath=paths.year+'/receipt_control_demo_audit/r'+next.revision;
 const audit={...scope,actorUid,role:grant.role,action,previousRevision:old?.revision??0,revision:next.revision,previous:old?copy(old):null,next:copy(next),at:serverTime,...flags};
 return {draft:next,totals:review.totals,changes:[{op:old?'replace':'create',path:draftPath,expectedRevision:old?.revision??null,data:next},{op:'create',path:auditPath,expectedAbsent:true,data:audit}],previewOnly:true,...flags};
}
// Pure map simulation models the transaction read-set and refuses audit collisions.
// Caller must never use this as authority to execute real Firestore writes.
export function simulateReceiptControlDraft({documents,schoolId,fiscalYear,actorUid,command,serverTime}){
 if(!(documents instanceof Map))fail();
 const p=financeStoragePaths(schoolId,fiscalYear),draftPath=p.year+'/receipt_control_demo/register';
 const plan=planReceiptControlDraft({schoolId,fiscalYear,actorUid,school:documents.get(p.school),grant:documents.get(p.grants+'/'+actorUid),old:documents.get(draftPath)??null,command,serverTime});
 for(const c of plan.changes){
  if(c.op==='create'&&documents.has(c.path)||c.op==='replace'&&documents.get(c.path)?.revision!==c.expectedRevision)fail();
 }
 const result=new Map(documents);
 for(const c of plan.changes)result.set(c.path,copy(c.data));
 return {...plan,documents:result};
}
