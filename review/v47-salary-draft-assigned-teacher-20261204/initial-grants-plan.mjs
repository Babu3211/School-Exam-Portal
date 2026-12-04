// Pure initial provisioning plan; no Firebase SDK, credential or write.
// The operator supplies trusted fresh reads and exact explicitly approved pair.
const sid='300160003',fy='2083/84';
const fail=()=>{throw Error('Initial salary draft grant plan refused');};
const uid=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{6,128}$/.test(x);
const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===[...k].sort().join(',');
export function planInitialDraftGrants({approval,school,makerMember,approverMember,makerAuth,approverAuth,existingGrants,existingAssignments,existingControl}){
 if(!exact(approval,['schoolId','fiscalYear','makerUid','approverUid','purpose','confirmed'])||approval.schoolId!==sid||approval.fiscalYear!==fy||approval.purpose!=='salary-draft-only-closed' ||approval.confirmed!==true||!uid(approval.makerUid)||!uid(approval.approverUid)||approval.makerUid===approval.approverUid||school?.id!==sid||school.active!==true)fail();
 const m=approval.makerUid,h=approval.approverUid;
 const member=(v,u,roles)=>exact(v,['schoolId','uid','role','active'])&&v.schoolId===sid&&v.uid===u&&v.active===true&&roles.includes(v.role);
 if(!member(makerMember,m,['teacher','school_admin'])||!member(approverMember,h,['school_admin'])||makerAuth?.uid!==m||makerAuth.disabled!==false||approverAuth?.uid!==h||approverAuth.disabled!==false||!Array.isArray(existingGrants)||existingGrants.length!==0||!Array.isArray(existingAssignments)||existingAssignments.length!==0||existingControl!==null)fail();
 const base='schools/'+sid+'/';
 const writes=[
 {path:base+'accounting_members/'+m,data:{schoolId:sid,uid:m,role:'accountant',active:true}},
 {path:base+'accounting_members/'+h,data:{schoolId:sid,uid:h,role:'approver',active:true}},
 {path:base+'accounting_salary_draft_access/'+m,data:{schoolId:sid,fiscalYear:fy,makerUid:m,approverUid:h,active:true,schema:'salary-draft-access-v1'}},
 {path:base+'accounting_salary_full_profile_control/2083-84',data:{schoolId:sid,fiscalYear:fy,status:'closed',schema:'browser-full-salary-inbox-v1'}}];
 return {format:'smss-initial-salary-draft-grant-plan-v1',schoolId:sid,createOnly:writes,requiresFreshTransactionalReads:true,controlClosed:true,executionAllowed:false,academicRoleChanged:false,postingAuthorized:false,paymentAuthorized:false};
}
