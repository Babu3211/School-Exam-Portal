// Exact first-school draft-only opening; independent of financial approval/posting.
import {project,schoolId,year,control,controlPath} from './prepare-salary-pilot-guards.mjs';
const fail=()=>{throw Error('Salary draft opening refused: scope, role or evidence changed');};
const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===k;
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const branch='refs/heads/smss-v47-multischool-work';
export function assertOpenContext(e){
 if(e.GITHUB_ACTIONS!=='true'||e.GITHUB_REPOSITORY!=='Babu3211/School-Exam-Portal'||e.GITHUB_REF!==branch||e.GITHUB_WORKFLOW_REF!=='Babu3211/School-Exam-Portal/.github/workflows/v47-open-reviewed-salary-pilot.yml@'+branch||e.GITHUB_EVENT_NAME!=='workflow_dispatch'||e.GITHUB_RUN_ATTEMPT!=='1'||!/^[a-f0-9]{40}$/.test(e.GITHUB_SHA??'')||e.V47_OPEN_APPROVAL!=='OPEN SALARY DRAFT PILOT 300160003 '+e.GITHUB_SHA||e.V47_EVIDENCE!=='BACKUP QUOTA HOSTED ROLE ACCEPTANCE VERIFIED'||e.FIRESTORE_EMULATOR_HOST||e.FIREBASE_AUTH_EMULATOR_HOST)fail();
}
export function assertPilotOpening({school,controls,grants,assignments,members,authUsers,drafts}){
 if(school?.id!==schoolId||school.active!==true||![controls,grants,assignments,members,authUsers,drafts].every(Array.isArray)||controls.length!==1||drafts.length!==0||[grants,assignments,members,authUsers].some(a=>a.length>100))fail();
 const c=controls[0];if(c.path!==controlPath||!exact(c.data,'fiscalYear,schema,schoolId,status')||Object.keys(control).some(k=>c.data[k]!==control[k]))fail();
 const map=(rows,collection)=>{const m=new Map();for(const row of rows){if(!id(row.id)||m.has(row.id)||row.path!=='schools/'+schoolId+'/'+collection+'/'+row.id)fail();m.set(row.id,row.data);}return m;};
 const g=map(grants,'accounting_members'),a=map(assignments,'accounting_salary_draft_access'),m=map(members,'members');
 const auth=new Map();for(const u of authUsers){if(!id(u.uid)||auth.has(u.uid)||typeof u.disabled!=='boolean')fail();auth.set(u.uid,u.disabled);}
 const validMember=(uid,roles)=>{const v=m.get(uid);return exact(v,'active,role,schoolId,uid')&&v.uid===uid&&v.schoolId===schoolId&&v.active===true&&roles.includes(v.role)&&auth.get(uid)===false;};
 const makers=[],reviewers=[];
 for(const [uid,v] of g){if(!exact(v,'active,role,schoolId,uid')||v.uid!==uid||v.schoolId!==schoolId||typeof v.active!=='boolean'||!['accountant','approver','auditor'].includes(v.role))fail();if(!v.active)continue;
 if(v.role==='accountant'){if(!validMember(uid,['teacher']))fail();makers.push(uid);}
 else if(v.role==='approver'){if(!validMember(uid,['school_admin']))fail();reviewers.push(uid);}
 else if(!validMember(uid,['teacher','viewer']))fail();}
 // Start with one distinct pair; expansion after pilot review is separate.
 if(makers.length!==1||reviewers.length!==1||makers[0]===reviewers[0])fail();
 let active=0;
 for(const [uid,v] of a){if(!exact(v,'active,approverUid,fiscalYear,makerUid,schema,schoolId')||v.schoolId!==schoolId||v.fiscalYear!==year||v.schema!=='salary-draft-access-v1'||v.makerUid!==uid||!id(v.approverUid)||v.approverUid===uid||typeof v.active!=='boolean')fail();if(v.active){if(uid!==makers[0]||v.approverUid!==reviewers[0])fail();active++;}}
 if(active!==1)fail();
 return {status:'open',validPairs:1,officialApproval:false,postingAuthorized:false,paymentAuthorized:false};
}
