// Read-only login diagnosis. No account emails, UIDs, tokens or academic data logged.
import {createRequire} from 'node:module';
const projectId='smss-exam-portal-v47',schoolId='300160003';
if(process.env.GITHUB_REF!=='refs/heads/smss-v47-multischool-work'||process.env.GITHUB_REPOSITORY!=='Babu3211/School-Exam-Portal'||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Exact V47 scope required');
const key=JSON.parse(process.env.V47_TARGET_AUDIT_CREDENTIAL??'null');
delete process.env.V47_TARGET_AUDIT_CREDENTIAL;
if(key?.type!=='service_account'||key.project_id!==projectId)throw Error('Dedicated V47 credential required');
const requireAdmin=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
const {initializeApp,cert,deleteApp}=requireAdmin('firebase-admin/app');
const {getFirestore}=requireAdmin('firebase-admin/firestore');
const {getAuth}=requireAdmin('firebase-admin/auth');
const app=initializeApp({projectId,credential:cert(key)},'v47-school-login-read-only');
try{
 const db=getFirestore(app),auth=getAuth(app),ref=db.doc('schools/'+schoolId);
 if(db.projectId!==projectId)throw Error('Wrong project');
 const [school,members,roots,profile]=await Promise.all([ref.get(),ref.collection('members').limit(101).get(),db.collection('v47_super_admins').limit(21).get(),ref.collection('school_settings').doc('profile').get()]);
 if(members.size>100||roots.size>20)throw Error('Inventory limit');
 const d=school.data(),registryValid=d?.id===schoolId&&d.active===true;
 const byRole={school_admin:{active:0,enabledAuth:0,missingAuth:0,disabledAuth:0},teacher:{active:0,enabledAuth:0,missingAuth:0,disabledAuth:0},viewer:{active:0,enabledAuth:0,missingAuth:0,disabledAuth:0}};
 let malformed=0,inactive=0,rootActive=0,rootWithoutSchoolAdmin=0,rootWithSchoolAdmin=0;
 const memberMap=new Map();
 for(const row of members.docs){
  const m=row.data();if(m.schoolId!==schoolId||m.uid!==row.id||!Object.hasOwn(byRole,m.role)||typeof m.active!=='boolean'){malformed++;continue}
  memberMap.set(row.id,m);
  if(!m.active){inactive++;continue}
  const stats=byRole[m.role];stats.active++;
  try{const u=await auth.getUser(row.id);stats[u.disabled?'disabledAuth':'enabledAuth']++}catch(e){if(e.code==='auth/user-not-found')stats.missingAuth++;else throw e}
 }
 for(const row of roots.docs){if(row.data().active!==true)continue;rootActive++;const m=memberMap.get(row.id);if(m?.active===true&&m.role==='school_admin')rootWithSchoolAdmin++;else rootWithoutSchoolAdmin++}
 console.log('V47 LOGIN AUDIT (aggregate only): '+JSON.stringify({registryExists:school.exists,registryValid,profileExists:profile.exists,profileScopeValid:!profile.exists||profile.data()?.schoolId===schoolId,byRole,malformed,inactive,rootActive,rootWithSchoolAdmin,rootWithoutSchoolAdmin,writeAuthorized:false}));
 console.log('ZERO WRITES; no Auth account changes or private identifiers logged');
}catch(e){console.error('Login audit stopped: '+String(e?.code??'guard').replace(/[^A-Za-z0-9_/-]/g,'').slice(0,60));process.exitCode=1}
finally{await deleteApp(app)}
