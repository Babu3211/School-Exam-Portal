// Private read-only reconciliation of an exact attempted salary command.
// A missing receipt is not authorization to retry; current scope must still pass.
import {verifyPrivateFinanceActor} from './finance-private-write-boundary.mjs';
import {validatePrivateSalaryCommand} from './finance-private-salary-command.mjs';
import {planPrivateSalaryDraft} from './finance-private-salary-draft-candidate.mjs';
import {planSalaryDraftReview} from './finance-private-salary-draft-review.mjs';
const fail=()=>{throw Error('Private salary receipt check refused');};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
export async function inspectPrivateSalaryReceipt({auth,db,input,env}){
 const {action,idToken,request}=validatePrivateSalaryCommand(input);
 const actor=await verifyPrivateFinanceActor({auth,db,idToken,env});
 const {schoolId,fiscalYear,draftId}=request;
 if(typeof schoolId!=='string'||!/^\d{9}$/.test(schoolId)||fiscalYear!=='2083/84'||!id(draftId))fail();
 const root='schools/'+schoolId,control=root+'/accounting_salary_draft_control/2083-84',draftPath=root+'/accounting_salary_drafts/'+draftId;
 return db.runTransaction(async tx=>{
  const get=async paths=>tx.getAll(...paths.map(p=>db.doc(p)));
  const [s,g,c,d]=await get([root,root+'/accounting_members/'+actor.uid,control,draftPath]);
  const now=new Date().toISOString();
  let result;
  if(action==='save-draft'){
   if(!id(request.profile?.staffId))fail();
   const [staff]=await get([root+'/staff/'+request.profile.staffId]);
   result=planPrivateSalaryDraft({request,actorUid:actor.uid,school:s.data(),grant:g.data(),control:c.data(),staff:staff.data(),existing:d.data(),now});
  }else{
   const draft=d.data();
   if(!id(draft?.createdBy)||!id(draft?.staffId))fail();
   const [m,staff,decision]=await get([root+'/accounting_members/'+draft.createdBy,root+'/staff/'+draft.staffId,root+'/accounting_salary_draft_reviews/'+draftId]);
   result=planSalaryDraftReview({request,actorUid:actor.uid,school:s.data(),approverGrant:g.data(),makerGrant:m.data(),control:c.data(),staff:staff.data(),draft,existing:decision.data(),now});
  }
  return {format:'smss-private-salary-receipt-check-v1',action,receiptStatus:result.create?'not_found_at_snapshot':'exact_match',readOnly:true,retryAuthorized:false,postingAuthorized:false,paymentAuthorized:false};
 },{readOnly:true});
}
