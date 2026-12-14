// Read-only login diagnosis. No account emails, UIDs, tokens or academic data logged.
import {createRequire} from 'node:module';
import {readLoginInventory} from './login-inventory-readonly.mjs';
const projectId='smss-exam-portal-v47',schoolId='300160003';
const allowedRef=process.env.GITHUB_REF==='refs/heads/smss-v47-multischool-work'||(process.env.GITHUB_REF==='refs/heads/main'&&process.env.GITHUB_EVENT_NAME==='workflow_dispatch');
if(!allowedRef||process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REPOSITORY!=='Babu3211/School-Exam-Portal'||process.env.GITHUB_WORKFLOW_REF!=='Babu3211/School-Exam-Portal/.github/workflows/v47-live-login-diagnosis.yml@'+process.env.GITHUB_REF||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Exact V47 scope required');
const key=JSON.parse(process.env.V47_TARGET_AUDIT_CREDENTIAL??'null');
delete process.env.V47_TARGET_AUDIT_CREDENTIAL;
if(key?.type!=='service_account'||key.project_id!==projectId)throw Error('Dedicated V47 credential required');
const requireAdmin=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
const {initializeApp,cert,deleteApp}=requireAdmin('firebase-admin/app');
const {getAuth}=requireAdmin('firebase-admin/auth');
const credential=cert(key);
const app=initializeApp({projectId,credential},'v47-school-login-read-only');
let stage='credential',requests=0;
try{
 const token=(await credential.getAccessToken()).access_token;
 stage='firestore_inventory';
 const {registry,profile,members,roots,requests:reads}=await readLoginInventory({token});requests=reads;
 stage='role_validation';
 const byRole={school_admin:{active:0,enabledAuth:0,missingAuth:0,disabledAuth:0},teacher:{active:0,enabledAuth:0,missingAuth:0,disabledAuth:0},viewer:{active:0,enabledAuth:0,missingAuth:0,disabledAuth:0}};
 let malformed=0,inactive=0,rootActive=0,rootWithoutSchoolAdmin=0,rootWithSchoolAdmin=0;
 const memberMap=new Map(),active=[];
 for(const row of members){
  const m=row.data;if(m.schoolId!==schoolId||m.uid!==row.id||!Object.hasOwn(byRole,m.role)||typeof m.active!=='boolean'){malformed++;continue}
  memberMap.set(row.id,m);
  if(!m.active){inactive++;continue}
  byRole[m.role].active++;active.push(row.id);
 }
 stage='auth_batch';
 if(active.length){
  const result=await getAuth(app).getUsers(active.map(uid=>({uid})));
  const expected=new Set(active),found=new Map();
  for(const u of result.users){if(!expected.has(u.uid)||found.has(u.uid))throw Error('Invalid Auth response');found.set(u.uid,u.disabled?'disabledAuth':'enabledAuth')}
  for(const u of result.notFound){if(!expected.has(u.uid)||found.has(u.uid))throw Error('Invalid Auth response');found.set(u.uid,'missingAuth')}
  if(found.size!==active.length)throw Error('Incomplete Auth response');
  for(const uid of active)byRole[memberMap.get(uid).role][found.get(uid)]++;
 }
 for(const row of roots){if(row.data.active!==true)continue;rootActive++;const m=memberMap.get(row.id);if(m?.active===true&&m.role==='school_admin')rootWithSchoolAdmin++;else rootWithoutSchoolAdmin++}
 console.log('V47 LOGIN AUDIT (aggregate only): '+JSON.stringify({registryExists:!!registry,registryValid:true,profileExists:!!profile,profileScopeValid:!profile||profile.data.schoolId===schoolId,byRole,malformed,inactive,rootActive,rootWithSchoolAdmin,rootWithoutSchoolAdmin,firestoreRequests:requests,authBatchRequests:active.length?1:0,writeAuthorized:false}));
 console.log('ZERO WRITES; inventory prerequisites only, not live sign-in acceptance');
}catch(e){
 const category=e?.code===8||e?.code==='8'||e?.code==='auth/too-many-requests'?'RATE_OR_QUOTA_LIMIT':'AUDIT_INCOMPLETE';
 console.error('V47 LOGIN AUDIT STOPPED: '+JSON.stringify(e?.audit??{stage,requests,category}));
 console.error('ZERO WRITES; no automatic retry; inspect quota or permissions before another audit');
 process.exitCode=1;
}
finally{await deleteApp(app)}
