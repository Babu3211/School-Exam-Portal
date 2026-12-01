// Manual owner-approved settings-only action. No marks, Auth, or rules writes.
import {createRequire} from 'node:module';
import {reviewClass2EquivalentSettings} from './review-class2-equivalent-settings.mjs';
const schoolId='300160003',sourceProject='exam-portal-smss-95016',targetProject='smss-exam-portal-v47';
const digest='473d2c9578cd6ef8f7aad33364d57a4f1d9bafbe90f8c78de207895deff2e025';
const approval='CREATE CLASS 2 SEROFERO 33 132';
if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REPOSITORY!=='Babu3211/School-Exam-Portal'||process.env.GITHUB_REF!=='refs/heads/smss-v47-multischool-work'||process.env.GITHUB_EVENT_NAME!=='workflow_dispatch'||process.env.GITHUB_WORKFLOW_REF!=='Babu3211/School-Exam-Portal/.github/workflows/v47-create-class2-settings.yml@refs/heads/smss-v47-multischool-work'||process.env.APPROVAL!==approval||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Exact manual settings approval required');
const requireAdmin=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
const {initializeApp,cert,deleteApp}=requireAdmin('firebase-admin/app');
const {getFirestore}=requireAdmin('firebase-admin/firestore');
const apps=[];
const fields=['schoolId','classGroup','className','subject','components','totalFullMarks','classId','subjectId','examId','active','id','term','examName'];
try{
 function init(env,project){
  const raw=process.env[env];delete process.env[env];const key=JSON.parse(raw??'null');
  if(key?.type!=='service_account'||key.project_id!==project)throw Error('Wrong credential');
  const app=initializeApp({projectId:project,credential:cert(key)},project);apps.push(app);return getFirestore(app);
 }
 const source=init('SOURCE_KEY',sourceProject),target=init('TARGET_KEY',targetProject);
 const list=async(tx,q,cap)=>{const s=await tx.get(q.limit(cap+1));if(s.size>cap)throw Error('Inventory cap');return s.docs.map(d=>({id:d.id,fields:d.data()}))};
 const original=await source.runTransaction(async tx=>{
  const ids=await list(tx,source.collection('school_settings').select('iemisCode'),20);
  if(ids.filter(r=>String(r.fields.iemisCode)===schoolId).length!==1)throw Error('Wrong source school');
  return list(tx,source.collection('mark_settings').select(...fields),150);
 },{readOnly:true});
 const root=target.doc('schools/'+schoolId);
 const result=await target.runTransaction(async tx=>{
  const school=await tx.get(root);
  if(!school.exists||school.data().id!==schoolId||school.data().active!==true||school.data().rosterManifestMode!=='ready')throw Error('Target not ready');
  const subjects=await list(tx,root.collection('subjects').select('schoolId','class','name','active'),250);
  const settings=await list(tx,root.collection('mark_settings').select(...fields),250);
  const review=reviewClass2EquivalentSettings({subjects,settings,sourceSettings:original});
  if(review.digest!==digest)throw Error('Reviewed configuration changed');
  // One create only; the original bilingual settings remain intact.
  tx.create(root.collection('mark_settings').doc(review.prepared.id),review.prepared);
  return review.summary;
 });
 console.log('CLASS 2 SETTINGS CREATED: '+JSON.stringify({...result,created:1,publicationAuthorized:false,v46Writes:0,marksWrites:0}));
}catch(e){console.error('Class 2 operation stopped: '+String(e?.code??'scope or configuration guard').replace(/[^a-zA-Z0-9 _-]/g,'').slice(0,80));process.exitCode=1}
finally{await Promise.all(apps.map(deleteApp))}
