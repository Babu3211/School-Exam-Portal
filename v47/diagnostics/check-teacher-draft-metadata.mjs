// Exact school-only read-only snapshot. Only projected metadata fetched.
import {createRequire} from 'node:module';
import {planTeacherDraftMetadata,summarizeTeacherDraftMetadata,teacherSettingsReadPlan,summarizeTeacherSettingsReadiness} from './teacher-draft-metadata-audit.mjs';
const projectId='smss-exam-portal-v47',schoolId='300160003';
if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REPOSITORY!=='Babu3211/School-Exam-Portal'||process.env.GITHUB_REF!=='refs/heads/smss-v47-multischool-work'||process.env.GITHUB_WORKFLOW_REF!=='Babu3211/School-Exam-Portal/.github/workflows/v47-teacher-draft-metadata.yml@refs/heads/smss-v47-multischool-work'||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Exact V47 metadata workflow required');
const raw=process.env.V47_TARGET_AUDIT_CREDENTIAL;delete process.env.V47_TARGET_AUDIT_CREDENTIAL;
const key=JSON.parse(raw??'null');if(key?.type!=='service_account'||key.project_id!==projectId)throw Error('Dedicated V47 credential required');
const requireAdmin=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
const {initializeApp,cert,deleteApp}=requireAdmin('firebase-admin/app'),{getFirestore}=requireAdmin('firebase-admin/firestore');
const app=initializeApp({projectId,credential:cert(key)},'v47-teacher-draft-metadata');
try{
 const db=getFirestore(app),root=db.doc('schools/'+schoolId);
 if(db.projectId!==projectId)throw Error('Wrong project');
 const result=await db.runTransaction(async tx=>{
  const school=await tx.get(root);
  if(!school.exists||school.data()?.id!==schoolId||school.data()?.active!==true||school.data()?.rosterManifestMode!=='ready')throw Error('Ready school required');
  const list=async(name,cap,fields)=>{
   const snap=await tx.get(root.collection(name).limit(cap+1).select(...fields));
   if(snap.size>cap)throw Error('Inventory cap');
   return snap.docs.map(d=>({id:d.id,fields:d.data()}));
  };
  const [assignments,members,subjects,manifests]=await Promise.all([
   list('teacher_assignments',200,['schoolId','uid','classId','subjectId','active']),
   list('members',300,['schoolId','uid','role','active']),
   list('subjects',1000,['schoolId','class','active']),
   list('class_roster_manifests',15,['schoolId','classId','ids'])
  ]);
  const plan=planTeacherDraftMetadata({schoolId,school:school.data(),assignments,members,subjects,manifests});
  const responses=[];
  // Bounded batches use the actual named paths, not a collection-group query.
  // Projection expressly excludes entries and obtained marks.
  for(let i=0;i<plan.rows.length;i+=100){
   const docs=plan.rows.slice(i,i+100).map(row=>db.doc(row.path));
   const snapshots=await tx.getAll(...docs,{fieldMask:['format','state','schoolId','classId','subjectId','examId','settingsId','updatedBy','revision','rosterCount']});
   for(const snap of snapshots)responses.push({path:snap.ref.path,fields:snap.exists?snap.data():null});
  }
  const settingResponses=[],settingPlan=teacherSettingsReadPlan(plan);
  for(let i=0;i<settingPlan.length;i+=100){
   const docs=settingPlan.slice(i,i+100).map(row=>db.doc(row.path));
   const snapshots=await tx.getAll(...docs,{fieldMask:['id','schoolId','classId','subjectId','examId','active','components']});
   for(const snap of snapshots)settingResponses.push({path:snap.ref.path,fields:snap.exists?snap.data():null});
  }
  return {...summarizeTeacherDraftMetadata(plan,responses),settingsReadiness:summarizeTeacherSettingsReadiness(plan,settingResponses)};
 },{readOnly:true});
 console.log('TEACHER DRAFT METADATA AGGREGATE: '+JSON.stringify(result));
 console.log('READ ONLY; ZERO WRITES; NO STUDENT MARKS OR IDENTITIES LOGGED; METADATA DOES NOT PROVE COMPLETE OR REVIEWED DRAFT');
}catch(e){console.error('Teacher metadata audit stopped: '+String(e?.code??'guard').replace(/[^A-Za-z0-9_-]/g,'').slice(0,60));process.exitCode=1}
finally{await deleteApp(app)}
