// Read-only post-activation inventory. No identities or private names logged.
import {createRequire} from 'node:module';
import {prepareNamedRosterBootstrap} from '../named-roster-bootstrap.mjs';
import {sameMarkJson} from '../mark-json-equality.mjs';
const projectId='smss-exam-portal-v47',schoolId='300160003';
if(process.env.GITHUB_REF!=='refs/heads/smss-v47-multischool-work'||process.env.GITHUB_REPOSITORY!=='Babu3211/School-Exam-Portal'||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Exact V47 project required');
const raw=process.env.V47_TARGET_AUDIT_CREDENTIAL;delete process.env.V47_TARGET_AUDIT_CREDENTIAL;
const key=JSON.parse(raw??'null');
if(key?.type!=='service_account'||key.project_id!==projectId)throw Error('Dedicated V47 credential required');
const requireAdmin=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
const {initializeApp,cert,deleteApp}=requireAdmin('firebase-admin/app');
const {getFirestore}=requireAdmin('firebase-admin/firestore');
const app=initializeApp({projectId,credential:cert(key)},'v47-ready-roster-audit');
try{
 const db=getFirestore(app),registry=db.doc('schools/'+schoolId);
 if(db.projectId!==projectId)throw Error('Wrong project');
 const result=await db.runTransaction(async tx=>{
  const school=await tx.get(registry);
  if(!school.exists||school.data()?.id!==schoolId||school.data()?.active!==true||school.data()?.rosterManifestMode!=='ready')throw Error('Ready registry required');
  const [students,manifests]=await Promise.all([tx.get(registry.collection('students').limit(2001)),tx.get(registry.collection('class_roster_manifests').limit(16))]);
  const expected=prepareNamedRosterBootstrap({schoolId,students:students.docs.map(d=>({id:d.id,fields:d.data()}))});
  if(manifests.size!==expected.length)throw Error('Wrong manifest count');
  const rows=new Map(manifests.docs.map(d=>[d.id,d.data()]));
  for(const m of expected){
   const a=rows.get(m.classId);
   if(!a||!Number.isSafeInteger(a.version)||a.version<1||Object.keys(a).some(k=>!['schoolId','classId','version','ids','names','lastAdded','lastRenamed'].includes(k))||!sameMarkJson({schoolId:a.schoolId,classId:a.classId,version:1,ids:a.ids,names:a.names},m))throw Error('Roster mismatch; no repair attempted');
  }
  const schoolData=school.data();\n  return {schoolId,mode:'ready',students:students.size,classes:expected.length,byClass:expected.map(m=>({classId:m.classId,students:m.ids.length})),exactRosterMatch:true,consistentSnapshot:true,teacherDirectLedger:{sharedLedgerEnabled:schoolData.sparkReviewedClassSavesEnabled===true,assignedTeacherEnabled:schoolData.sparkAssignedTeacherInternalSaveEnabled===true,academicWriteFrozen:schoolData.academicWriteFrozen===true},writeAuthorized:false};
 },{readOnly:true});
 console.log('LIVE READY ROSTER AUDIT: '+JSON.stringify(result));
 console.log('READ ONLY TRANSACTION; ZERO WRITES; NO PRIVATE IDENTITIES OR NAMES');
}catch(e){console.error('Ready roster audit stopped: '+String(e?.code??'guard').replace(/[^A-Za-z0-9_-]/g,'').slice(0,60));process.exitCode=1}
finally{await deleteApp(app)}
