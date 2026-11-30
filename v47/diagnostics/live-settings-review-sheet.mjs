// Bounded V47 subject/settings metadata only. No student, marks, Auth,
// drafts or roster reads; no database writes. Independent V46 parity pending.
import {createRequire} from 'node:module';
import {unresolvedFirstTermSettings} from './first-term-settings-proposal.mjs';
const projectId='smss-exam-portal-v47',schoolId='300160003';
if(process.env.GITHUB_REF!=='refs/heads/smss-v47-multischool-work'||process.env.GITHUB_REPOSITORY!=='Babu3211/School-Exam-Portal'||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Exact V47 scope required');
const raw=process.env.V47_TARGET_AUDIT_CREDENTIAL;delete process.env.V47_TARGET_AUDIT_CREDENTIAL;
const key=JSON.parse(raw??'null');
if(key?.type!=='service_account'||key.project_id!==projectId)throw Error('Dedicated V47 credential required');
const requireAdmin=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
const {initializeApp,cert,deleteApp}=requireAdmin('firebase-admin/app');
const {getFirestore}=requireAdmin('firebase-admin/firestore');
const app=initializeApp({projectId,credential:cert(key)},'v47-settings-review-sheet');
try{
 const db=getFirestore(app),registry=db.doc('schools/'+schoolId);
 if(db.projectId!==projectId)throw Error('Wrong project');
 const sheet=await db.runTransaction(async tx=>{
  const school=await tx.get(registry);
  if(!school.exists||school.data()?.id!==schoolId||school.data()?.active!==true)throw Error('Active school required');
  const list=async(name,cap,fields)=>{
   const snap=await tx.get(registry.collection(name).limit(cap+1).select(...fields));
   if(snap.size>cap)throw Error('Inventory cap');
   return snap.docs.map(d=>({id:d.id,fields:d.data()}));
  };
  const [subjects,settings]=await Promise.all([list('subjects',1000,['schoolId','class','name','active']),list('mark_settings',4000,['schoolId','id','classId','subjectId','examId','active','components','classGroup','className','subject','totalFullMarks','term','examName'])]);
  return unresolvedFirstTermSettings({schoolId,subjects,settings});
 },{readOnly:true});
 console.log('UNRESOLVED SETTINGS REVIEW: '+JSON.stringify({...sheet,rows:undefined}));
 for(const row of sheet.rows)console.log('UNRESOLVED SUBJECT: '+JSON.stringify(row));
 console.log('ZERO WRITES; NO STUDENT OR MARK READS; V46 SOURCE COMPARISON AND APPROVAL PENDING');
}catch(e){console.error('Settings review stopped: '+String(e?.code??'guard').replace(/[^A-Za-z0-9_-]/g,'').slice(0,60));process.exitCode=1}
finally{await deleteApp(app)}
