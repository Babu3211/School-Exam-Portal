// Fixed-school, read-only production finance readiness evidence. No private identifiers in output.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const project='smss-exam-portal-v47',schoolId='300160003',fy='2083/84';
const expectedRules='1933b4ed308e780b5c63db5fa2717395a40d29f3',candidateRules='69f20aff0abae49a3aee137bd9b758122733c3d8';
const exact=(o,ks)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===[...ks].sort().join(',');
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const deny=()=>{throw Error('Read-only finance scope refused');};
export function summarizeFinanceReadiness({registry,members,authUsers,grants,assignments,control}){
 if(registry?.id!==schoolId||registry.active!==true||![members,authUsers,grants,assignments].every(Array.isArray)||[members,authUsers,grants,assignments].some(x=>x.length>100))deny();
 const unique=rows=>{if(rows.some(x=>!id(x?.id))||new Set(rows.map(x=>x.id)).size!==rows.length)deny();return new Map(rows.map(x=>[x.id,x.data]));};
 const m=unique(members),g=unique(grants),a=unique(assignments);
 if(authUsers.some(x=>!id(x?.uid)||typeof x.disabled!=='boolean')||new Set(authUsers.map(x=>x.uid)).size!==authUsers.length)deny();
 const auth=new Map(authUsers.map(x=>[x.uid,x.disabled]));
 const enabledMember=(uid,roles)=>{const x=m.get(uid);return exact(x,['schoolId','uid','role','active'])&&x.schoolId===schoolId&&x.uid===uid&&roles.includes(x.role)&&x.active===true&&auth.get(uid)===false;};
 const enabledAdmin=uid=>enabledMember(uid,['school_admin']),enabledMaker=uid=>enabledMember(uid,['teacher','school_admin']);
 const validGrant=(uid,role)=>{const x=g.get(uid);return exact(x,['schoolId','uid','role','active'])&&x.schoolId===schoolId&&x.uid===uid&&x.role===role&&x.active===true;};
 const admins=[...m.keys()].filter(enabledAdmin);
 const teachers=[...m.keys()].filter(u=>enabledMember(u,['teacher'])),makers=[...admins,...teachers];
 const validAccountants=makers.filter(u=>validGrant(u,'accountant')),validApprovers=admins.filter(u=>validGrant(u,'approver'));
 let validAssignments=0,invalidOrInactiveAssignments=0;
 for(const [uid,x] of a){
  if(exact(x,['schoolId','fiscalYear','makerUid','approverUid','active','schema'])&&x.schoolId===schoolId&&x.fiscalYear===fy&&x.makerUid===uid&&x.schema==='salary-draft-access-v1'&&x.active===true&&id(x.approverUid)&&uid!==x.approverUid&&enabledMaker(uid)&&enabledAdmin(x.approverUid)&&validGrant(uid,'accountant')&&validGrant(x.approverUid,'approver'))validAssignments++;
  else invalidOrInactiveAssignments++;
 }
 let controlStatus='absent';if(control!==undefined&&control!==null)controlStatus=exact(control,['schoolId','fiscalYear','status','schema'])&&control.schoolId===schoolId&&control.fiscalYear===fy&&control.schema==='browser-full-salary-inbox-v1'&&['open','closed'].includes(control.status)?control.status:'invalid';
 return {enabledExistingSchoolAdmins:admins.length,enabledExistingTeachers:teachers.length,distinctAdminPairPossible:admins.length>=2,teacherAdminPairPossible:teachers.length>0&&admins.length>0,distinctMakerApproverPairPossible:admins.length>0&&makers.length>=2,financeGrantRecords:g.size,eligibleAccountants:validAccountants.length,eligibleApprovers:validApprovers.length,validAssignments,invalidOrInactiveAssignments,controlStatus,existingDraftModeProvisioned:validAssignments>0&&controlStatus==='open',adminManagesFinanceResponsibilities:true,schoolControlActivationRequired:true,serverFinancialValidation:false,postingAuthorized:false,paymentAuthorized:false};
}
function selfTest(){
 const member=(uid,role='school_admin',active=true)=>({id:uid,data:{schoolId,uid,role,active}});
 const grant=(uid,role)=>({id:uid,data:{schoolId,uid,role,active:true}});
 const control={schoolId,fiscalYear:fy,status:'closed',schema:'browser-full-salary-inbox-v1'};
 const inputs={registry:{id:schoolId,active:true},members:[member('maker'),member('head'),member('other','teacher'),member('disabled')],authUsers:[{uid:'maker',disabled:false},{uid:'head',disabled:false},{uid:'other',disabled:false},{uid:'disabled',disabled:true}],grants:[grant('maker','accountant'),grant('head','approver')],assignments:[{id:'maker',data:{schoolId,fiscalYear:fy,makerUid:'maker',approverUid:'head',active:true,schema:'salary-draft-access-v1'}}],control};
 const r=summarizeFinanceReadiness(inputs);assert.equal(r.enabledExistingSchoolAdmins,2);assert.equal(r.enabledExistingTeachers,1);assert.equal(r.teacherAdminPairPossible,true);assert.equal(r.validAssignments,1);assert.equal(r.existingDraftModeProvisioned,false);
 assert.equal(summarizeFinanceReadiness({...inputs,control:{...control,status:'open'}}).existingDraftModeProvisioned,true);
 assert.equal(summarizeFinanceReadiness({...inputs,authUsers:inputs.authUsers.filter(x=>x.uid!=='head')}).validAssignments,0);
 assert.equal(summarizeFinanceReadiness({...inputs,assignments:[{...inputs.assignments[0],data:{...inputs.assignments[0].data,approverUid:'maker'}}]}).validAssignments,0);
 const teacherInput={...inputs,members:[member('maker','teacher'),member('head')],authUsers:[{uid:'maker',disabled:false},{uid:'head',disabled:false}]};const teacherResult=summarizeFinanceReadiness(teacherInput);assert.equal(teacherResult.enabledExistingSchoolAdmins,1);assert.equal(teacherResult.teacherAdminPairPossible,true);assert.equal(teacherResult.distinctAdminPairPossible,false);assert.equal(teacherResult.validAssignments,1);assert.equal(summarizeFinanceReadiness({...teacherInput,members:[member('maker','viewer'),member('head')]}).validAssignments,0);
 assert.throws(()=>summarizeFinanceReadiness({...inputs,registry:{id:'000000001',active:true}}));
 assert.throws(()=>summarizeFinanceReadiness({...inputs,members:[...inputs.members,inputs.members[0]]}));
 console.log('PASS bounded finance activation evidence, distinct enabled admins, assignment and control checks');
}
async function live(){
 const ref='refs/heads/smss-v47-multischool-work';
 if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REPOSITORY!== 'Babu3211/School-Exam-Portal'||process.env.GITHUB_REF!==ref||process.env.GITHUB_WORKFLOW_REF!=='Babu3211/School-Exam-Portal/.github/workflows/v47-finance-activation-readiness.yml@'+ref||!['push','workflow_dispatch'].includes(process.env.GITHUB_EVENT_NAME)||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)deny();
 const key=JSON.parse(readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS,'utf8'));if(key.type!=='service_account'||key.project_id!==project)deny();
 const req=createRequire(new URL('../../v47-runtime/package.json',import.meta.url)),{cert,initializeApp,deleteApp}=req('firebase-admin/app'),{getFirestore}=req('firebase-admin/firestore'),{getAuth}=req('firebase-admin/auth');
 const credential=cert(key),app=initializeApp({credential,projectId:project},'v47-finance-read-only');
 try{
  const {access_token}=await credential.getAccessToken();
  const get=async path=>{const r=await fetch('https://firebaserules.googleapis.com/v1/'+path,{method:'GET',headers:{Authorization:'Bearer '+access_token},redirect:'error',signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('Rules metadata unavailable HTTP '+r.status);return r.json();};
  const release=await get('projects/'+project+'/releases/cloud.firestore');
  if(!release.rulesetName?.startsWith('projects/'+project+'/rulesets/'))deny();
  const rules=await get(release.rulesetName),source=rules.source?.files;
  if(source?.length!==1||typeof source[0].content!=='string')deny();
  const bytes=Buffer.from(source[0].content),blob=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
  console.log('FINANCE RULES STATUS: '+JSON.stringify({liveBlob:blob,academicBaseMatches:blob===expectedRules,draftCandidateMatches:blob===candidateRules}));
  // No changes to index configuration, IAM, billing or school records.
  const fieldName='projects/'+project+'/databases/(default)/collectionGroups/accounting_salary_full_profile_inbox/fields/profileJson';
  let fieldStatus='unverified',fieldHttp=null;
  try{
   const response=await fetch('https://firestore.googleapis.com/v1/'+fieldName,{method:'GET',headers:{Authorization:'Bearer '+access_token},redirect:'error',signal:AbortSignal.timeout(20000)});
   fieldHttp=response.status;
   if(response.ok){const f=await response.json(),c=f?.indexConfig;fieldStatus=f.name===fieldName&&c&&c.usesAncestorConfig!==true&&c.reverting!==true&&Array.isArray(c.indexes??[])&&(c.indexes??[]).length===0?'exempt':'not-exempt-or-not-ready';}
   else fieldStatus=response.status===404?'not-configured':'unverified';
  }catch{}
  const db=getFirestore(app);
  let controls={status:'unverified'};
  try{const result=await db.collectionGroup('accounting_salary_full_profile_control').limit(16).get();const documents=result.docs.map(d=>({path:d.ref.path,data:d.data()}));const valid=documents.every(x=>x.path==='schools/'+schoolId+'/accounting_salary_full_profile_control/2083-84'&&exact(x.data,['schoolId','fiscalYear','status','schema'])&&x.data.schoolId===schoolId&&x.data.fiscalYear===fy&&x.data.status==='closed'&&x.data.schema==='browser-full-salary-inbox-v1');controls={status:documents.length<=1&&valid?'closed-or-absent':'not-ready',count:documents.length,capped:documents.length===16};}catch{}
  console.log('FINANCE ACTIVATION PREFLIGHT: '+JSON.stringify({fieldStatus,fieldHttp,controls,backupVerified:false,quotaVerified:false}));
  const root=db.collection('schools').doc(schoolId),registry=(await root.get()).data();
  if(registry?.id!==schoolId||registry.active!==true)deny();
  const readRows=async name=>{const snap=await root.collection(name).limit(101).get();if(snap.size>100)deny();return snap.docs.map(d=>({id:d.id,data:d.data()}));};
  const [members,grants,assignments,controlSnap]=await Promise.all([readRows('members'),readRows('accounting_members'),readRows('accounting_salary_draft_access'),root.collection('accounting_salary_full_profile_control').doc('2083-84').get()]);
  const active=members.filter(x=>['school_admin','teacher'].includes(x.data?.role)&&x.data.active===true&&x.data.uid===x.id&&x.data.schoolId===schoolId&&id(x.id));
  const users=active.length?(await getAuth(app).getUsers(active.map(x=>({uid:x.id})))).users:[];
  const result=summarizeFinanceReadiness({registry,members,authUsers:users.map(u=>({uid:u.uid,disabled:u.disabled})),grants,assignments,control:controlSnap.data()});
  console.log('FINANCE ACTIVATION EVIDENCE: '+JSON.stringify(result));
  console.log('Read-only evidence only. No identity names, account IDs, salary details, grant writes, activation or billing changes. Backup and quota evidence separate.');
 }finally{await deleteApp(app);}
}
if(process.argv[2]==='--self-test'&&process.argv.length===3)selfTest();
else if(process.argv.length===2)try{await live();}catch(e){console.error('Finance readiness blocked: '+String(e?.code??'guard').replace(/[^A-Za-z0-9_-]/g,'').slice(0,60));process.exitCode=1;}
else deny();
