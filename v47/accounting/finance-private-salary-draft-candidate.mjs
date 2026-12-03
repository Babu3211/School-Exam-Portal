// Private salary draft persistence candidate. Not a payroll approval or ledger posting.
// Production entry is deliberately disabled until the release review changes it.
import {isDeepStrictEqual} from 'node:util';
import {validateSalaryProfilePayload} from './nepal-payroll-profile-plan.mjs';
import {v46StaffExcelRow} from '../v46-staff-excel-schema.mjs';
import {resolveStaffAppointment} from '../staff-appointment-types.mjs';
import {requirePrivateIdentityEnvironment} from './finance-private-identity-preflight.mjs';
const PROJECT='smss-exam-portal-v47';
const RELEASE_ENABLED=false;
const fail=()=>{throw Error('Private salary draft refused');};
const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===[...k].sort().join(',');
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const iso=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const text=x=>typeof x==='string'&&x.trim().length>0&&x.trim().length<=160&&!/[\u0000-\u001f\u007f]/.test(x);
function requestScope(request){
 if(!exact(request,['schoolId','fiscalYear','draftId','profile'])||!/^\d{9}$/.test(request.schoolId)||request.fiscalYear!=='2083/84'||!id(request.draftId)||!id(request.profile?.staffId)||request.profile.id!==request.draftId||Buffer.byteLength(JSON.stringify(request))>65536)fail();
 return {schoolId:request.schoolId,fiscalYear:request.fiscalYear};
}
// Pure plan, only with authoritative snapshots. An open sandbox year is not a production control.
export function planPrivateSalaryDraft({request,actorUid,school,grant,control,staff,existing,now}){
 const scope=requestScope(request),{schoolId,fiscalYear}=scope,{profile,draftId}=request;
 if(!id(actorUid)||!iso(now)||school?.id!==schoolId||school.active!==true||!exact(grant,['schoolId','uid','role','active'])||grant.schoolId!==schoolId||grant.uid!==actorUid||grant.role!=='accountant'||grant.active!==true)fail();
 if(!exact(control,['schoolId','fiscalYear','status','schema'])||control.schoolId!==schoolId||control.fiscalYear!==fiscalYear||control.status!=='open'||control.schema!=='salary-draft-intake-v1')fail();
 if(!staff||staff.schoolId!==schoolId||staff.active===false||!['कार्यरत','active','working'].includes(typeof staff.status==='string'?staff.status.trim().toLowerCase():''))fail();
 const row=v46StaffExcelRow(staff),appointment=resolveStaffAppointment(staff.appointmentType);
 if(!text(row[0])||!text(row[2])||!appointment||profile.appointment!==appointment)fail();
 validateSalaryProfilePayload(scope,{id:profile.staffId,schoolId,active:true,name:row[2].trim(),appointment},profile);
 // No copied names, bank/PAN data, or unrelated staff fields.
 const stable={...scope,draftId,staffId:profile.staffId,createdBy:actorUid,profile,status:'draft',schema:'salary-draft-intake-v1',postingAuthorized:false,paymentAuthorized:false};
 if(existing!==undefined){
  if(!exact(existing,[...Object.keys(stable),'createdAt'])||!iso(existing.createdAt)||!isDeepStrictEqual(existing,{...stable,createdAt:existing.createdAt}))fail();
  return {create:false,record:existing};
 }
 return {create:true,record:{...stable,createdAt:now}};
}
// Adapter core can be rehearsed with synthetic dependencies; no network or credentials
// are constructed here. All reads and the single create share one transaction.
async function transactPrivateSalaryDraft({db,request,actorUid,now}){
 const {schoolId,fiscalYear}=requestScope(request),root='schools/'+schoolId;
 const refs=[root,root+'/accounting_members/'+actorUid,root+'/accounting_salary_draft_control/'+fiscalYear.replace('/','-'),root+'/staff/'+request.profile.staffId,root+'/accounting_salary_drafts/'+request.draftId];
 if(!id(actorUid))fail();
 return db.runTransaction(async tx=>{
  const [s,g,c,r,d]=await tx.getAll(...refs.map(x=>db.doc(x)));
  const result=planPrivateSalaryDraft({request,actorUid,school:s.data(),grant:g.data(),control:c.data(),staff:r.data(),existing:d.data(),now:now()});
  if(result.create)tx.create(db.doc(refs[4]),result.record);
  return {format:'smss-private-salary-draft-receipt-v1',draftStored:true,alreadyStored:!result.create,approvalGranted:false,postingAuthorized:false,paymentAuthorized:false};
 },{maxAttempts:5});
}
// Only this test adapter is exported; never accept a real Firestore client.
export async function transactPrivateSalaryDraftCandidate({db,request,actorUid,now,env=process.env}){
 if(env.GCLOUD_PROJECT!=='demo-smss-v47-accounting'||env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8081'||env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9099'||db?.projectId!=='demo-smss-v47-accounting')fail();
 return transactPrivateSalaryDraft({db,request,actorUid,now});
}
export async function commitPrivateSalaryDraft({auth,db,idToken,request,env}){
 // No environment variable, HTTP request or browser can enable the candidate.
 if(!RELEASE_ENABLED)fail();
 requirePrivateIdentityEnvironment(env);
 if(auth?.app?.options?.projectId!==PROJECT||db?.projectId!==PROJECT||typeof idToken!=='string'||idToken.length>16384)fail();
 const user=await auth.verifyIdToken(idToken,true);
 if(!id(user?.uid)||user.sub!==user.uid||user.aud!==PROJECT||user.iss!=='https://securetoken.google.com/'+PROJECT||!user.firebase?.sign_in_provider||user.firebase.sign_in_provider==='anonymous'||user.firebase.tenant!==undefined)fail();
 return transactPrivateSalaryDraft({db,request,actorUid:user.uid,now:()=>new Date().toISOString()});
}
