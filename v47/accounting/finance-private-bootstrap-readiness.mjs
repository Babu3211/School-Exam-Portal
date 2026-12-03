// Read-only production bootstrap readiness. No permission or control writes.
import {requirePrivateIdentityEnvironment} from './finance-private-identity-preflight.mjs';
const project='smss-exam-portal-v47';
const fail=()=>{throw Error('Private finance bootstrap check refused');};
const exact=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===[...k].sort().join(',');
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const token=x=>typeof x==='string'&&x.length<=16384&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(x);
export async function inspectFinanceBootstrap({auth,db,input,env}){
 requirePrivateIdentityEnvironment(env);
 if(auth?.app?.options?.projectId!==project||db?.projectId!==project||!exact(input,['schoolId','fiscalYear','makerToken','approverToken'])||typeof input.schoolId!=='string'||!/^\d{9}$/.test(input.schoolId)||input.fiscalYear!=='2083/84'||!token(input.makerToken)||!token(input.approverToken)||input.makerToken===input.approverToken)fail();
 const {schoolId,fiscalYear}=input,root='schools/'+schoolId;
 const [m,a]=await Promise.all([auth.verifyIdToken(input.makerToken,true),auth.verifyIdToken(input.approverToken,true)]);
 const valid=u=>id(u?.uid)&&u.sub===u.uid&&u.aud===project&&u.iss==='https://securetoken.google.com/'+project&&typeof u.firebase?.sign_in_provider==='string'&&u.firebase.sign_in_provider.length>0&&u.firebase.sign_in_provider!=='anonymous'&&u.firebase.tenant===undefined;
 if(!valid(m)||!valid(a)||m.uid===a.uid)fail();
 const paths=[root,root+'/members/'+m.uid,root+'/members/'+a.uid,root+'/accounting_members/'+m.uid,root+'/accounting_members/'+a.uid,root+'/accounting_salary_draft_control/'+fiscalYear.replace('/','-')];
 return db.runTransaction(async tx=>{
  const [s,mm,am,mg,ag,c]=await tx.getAll(...paths.map(p=>db.doc(p)));
  const school=s.data();
  const member=(snap,user,roles)=>{const v=snap.data();return exact(v,['uid','schoolId','role','active'])&&v.uid===user.uid&&v.schoolId===schoolId&&v.active===true&&roles.includes(v.role);};
  // Conservative initial setup policy: an existing active school member for
  // the maker and an active school administrator for the independent checker.
  if(school?.id!==schoolId||school.active!==true||!member(mm,m,['teacher','school_admin'])||!member(am,a,['school_admin']))fail();
  const grant=(snap,user,role)=>{
   if(!snap.exists)return 'missing';
   const v=snap.data();
   return exact(v,['schoolId','uid','role','active'])&&v.schoolId===schoolId&&v.uid===user.uid&&v.role===role&&v.active===true?'matches':'review_required';
  };
  const control=()=>{
   if(!c.exists)return 'missing';
   const v=c.data();
   if(!exact(v,['schoolId','fiscalYear','status','schema'])||v.schoolId!==schoolId||v.fiscalYear!==fiscalYear||v.schema!=='salary-draft-intake-v1'||!['open','closed'].includes(v.status))return 'review_required';
   return v.status==='open'?'open':'closed';
  };
  return {format:'smss-finance-bootstrap-readiness-v1',projectId:project,distinctVerifiedIdentities:true,schoolMembershipVerified:true,makerGrant:grant(mg,m,'accountant'),approverGrant:grant(ag,a,'approver'),salaryDraftControl:control(),productionReady:false,writeAuthorized:false,postingAuthorized:false};
 },{readOnly:true});
}
