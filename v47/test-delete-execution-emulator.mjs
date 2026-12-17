// Real Admin SDK Delete HTTP integration against the local Firestore emulator only.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {randomBytes} from 'node:crypto';
import {previewPermanentDelete} from '../src/v47/delete-review-service.mjs';
import {createV47NodeDeleteExecuteHandler} from '../src/v47/node-delete-execute-handler.mjs';

const projectId='smss-v47-emulator-tests',schoolId='44331130',actorUid='delete_admin',teacherUid='teacher_leave';
if(process.env.V47_REQUIRE_DELETE_EMULATOR!=='true'){
 console.log('SKIP permanent Delete Admin SDK HTTP integration outside local emulator workflow');
}else{
 if(process.env.GCLOUD_PROJECT!==projectId||process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8187')throw Error('Exact local Firestore emulator required');
 const require=createRequire(new URL('../v47-runtime/package.json',import.meta.url));
 const {initializeApp,deleteApp}=require('firebase-admin/app');
 const {getFirestore}=require('firebase-admin/firestore');
 const app=initializeApp({projectId},'delete-execution-emulator'),db=getFirestore(app);
 const root='schools/'+schoolId,schoolRef=db.doc(root),key=randomBytes(32).toString('hex');
 const auth={verifyIdToken:async(token,revoked)=>{assert.equal(revoked,true);if(token!=='fixture-delete-token')throw Error('Invalid fixture token');return {uid:actorUid}}};
 const handler=createV47NodeDeleteExecuteHandler({auth,firestore:db,deleteExecutionEnabled:true,backupKey:key});
 const server=createServer((req,res)=>void handler(req,res));
 const doc=path=>db.doc(root+'/'+path);
 const put=async(path,data)=>doc(path).set({schoolId,...data});
 try{
  await schoolRef.set({id:schoolId,active:true,academicWriteFrozen:false});
  await put('members/'+actorUid,{uid:actorUid,role:'school_admin',active:true});
  await put('members/'+teacherUid,{uid:teacherUid,role:'teacher',active:true});
  await put('students/ram',{name:'Ram',class:'5',active:true});
  await put('students/sita',{name:'Sita',class:'5',active:true});
  await put('class_roster_manifests/5',{classId:'5',version:1,ids:['ram','sita'],names:{ram:'Ram',sita:'Sita'}});
  await put('marks/ram_math',{classId:'5',subjectId:'math',studentId:'ram',examId:'1st',obtainedMarks:18});
  await put('subject_assignments/ram:math',{studentId:'ram',subjectId:'math',class:'5',active:true});
  await put('attendance/2083-01-01_ram',{class:'5',studentId:'ram',date:'2083-01-01',present:true});
  await put('subject_assignments/sita:math',{studentId:'sita',subjectId:'math',class:'5',active:true});
  await put('subject_attendance/5/subjects/math/days/2083-01-02/students/sita',{classId:'5',subjectId:'math',studentId:'sita',date:'2083-01-02',status:'present',remark:'',revision:1,updatedBy:actorUid});
  await put('subject_attendance/5/subjects/math/days/2083-01-01/students/ram',{classId:'5',subjectId:'math',studentId:'ram',date:'2083-01-01',status:'present',remark:'',revision:1,updatedBy:actorUid});
  await put('subjects/math',{class:'5',name:'Mathematics',active:true});
  await put('subjects/nepali',{class:'5',name:'Nepali',active:true});
  await put('mark_settings/5_math_1st',{id:'5_math_1st',classId:'5',subjectId:'math',examId:'1st',theoryFullMarks:50,practicalFullMarks:0});
  await put('mark_settings/5_math_2nd',{id:'5_math_2nd',classId:'5',subjectId:'math',examId:'2nd',theoryFullMarks:50,practicalFullMarks:0});
  await put('mark_settings/5_math_final',{id:'5_math_final',classId:'5',subjectId:'math',examId:'final',theoryFullMarks:50,practicalFullMarks:0});
  await put('marks/sita_math',{classId:'5',subjectId:'math',studentId:'sita',examId:'1st',obtainedMarks:35});
  await put('component_marks/sita_math_written',{classId:'5',subjectId:'math',studentId:'sita',examId:'1st',componentKey:'written',obtainedMarks:35});
  const preserve={classId:'5',subjectId:'nepali',studentId:'sita',examId:'1st',obtainedMarks:42,createdBy:teacherUid};
  await put('marks/sita_nepali',preserve);
  await put('staff/staff1',{nameEnglish:'Former Teacher',authUid:teacherUid});
  await put('user_roles/'+teacherUid,{uid:teacherUid,roles:['subject_teacher'],active:true});
  await put('teacher_assignments/'+[schoolId,teacherUid,'5','math'].join(':'),{uid:teacherUid,classId:'5',subjectId:'math',active:true});
  await put('teacher_assignments/'+[schoolId,teacherUid,'5','nepali'].join(':'),{uid:teacherUid,classId:'5',subjectId:'nepali',active:true});
  // Cross the 400-write transaction boundary to verify the locked, resumable batch executor.
  const bulkMarks=db.batch();
  for(let i=0;i<405;i++)bulkMarks.create(doc('marks/math_bulk_'+String(i).padStart(3,'0')),{schoolId,classId:'5',subjectId:'math',studentId:'sita',examId:'1st',obtainedMarks:i%50});
  await bulkMarks.commit();
  await put('marks/math_large_1',{classId:'5',subjectId:'math',studentId:'sita',examId:'2nd',obtainedMarks:21,notes:'x'.repeat(300000)});
  await put('marks/math_large_2',{classId:'5',subjectId:'math',studentId:'sita',examId:'final',obtainedMarks:22,notes:'y'.repeat(300000)});

  server.listen(0,'127.0.0.1');await once(server,'listening');
  const url='http://127.0.0.1:'+server.address().port+'/api/v47/delete/execute';
  const execute=async(kind,targetId,confirmation)=>{
   const review=await previewPermanentDelete({auth,firestore:db,idToken:'fixture-delete-token',schoolId,kind,targetId,deleteExecutionEnabled:true});
   assert.deepEqual(review.blockers,[],kind+' preview must be complete for fixture');
   assert.ok(review.candidateCounts?.delete>0);
   const response=await fetch(url,{method:'POST',headers:{authorization:'Bearer fixture-delete-token','content-type':'application/json'},body:JSON.stringify({schoolId,kind,targetId,reviewFingerprint:review.reviewFingerprint,confirmation})});
   const result=await response.json();
   assert.equal(response.status,200,JSON.stringify(result));
   assert.equal(result.committed,true);assert.equal(result.verified,true);
   const savedBackup=await db.collection('_v47_delete_backups').doc(result.backupId).get();assert.ok(savedBackup.exists,'Encrypted pre-delete backup must be persisted');
   const operation=await db.collection('_v47_delete_operations').doc(result.operationId).get();assert.equal(operation.data().state,'verified');assert.equal(operation.data().completedMutations,operation.data().totalMutations);
   const school=(await schoolRef.get()).data();
   assert.equal(school.academicWriteFrozen,false,'Successful Delete must release school lock');
   assert.equal(school.deleteOperationLock,null);
   return result;
  };

  const student=await execute('student','ram','DELETE '+schoolId+'/ram');
  assert.equal(student.deleted,5,'Student row, marks, subject assignment, daily attendance and subject attendance are deleted');
  assert.equal((await doc('students/ram').get()).exists,false);
  assert.equal((await doc('marks/ram_math').get()).exists,false);
  assert.equal((await doc('attendance/2083-01-01_ram').get()).exists,false);
  assert.equal((await doc('subject_attendance/5/subjects/math/days/2083-01-01/students/ram').get()).exists,false);
  assert.equal((await doc('subject_assignments/ram:math').get()).exists,false);
  assert.deepEqual((await doc('class_roster_manifests/5').get()).data().ids,['sita']);
  assert.equal((await doc('students/sita').get()).exists,true);

  const subject=await execute('subject','math','DELETE SUBJECT '+schoolId+'/math');
  const subjectBackup=await db.collection('_v47_delete_backups').doc(subject.backupId).get();
  assert.ok(subjectBackup.data().chunkCount>=2,'Large Subject backup must be split into Firestore-safe encrypted chunks');
  assert.equal((await subjectBackup.ref.collection('chunks').get()).size,subjectBackup.data().chunkCount);
  assert.equal((await doc('subjects/math').get()).exists,false);
  for(const term of ['1st','2nd','final'])assert.equal((await doc('mark_settings/5_math_'+term).get()).exists,false,'Every Term setting for the subject must be deleted');
  assert.equal((await doc('marks/sita_math').get()).exists,false);
  assert.equal((await doc('component_marks/sita_math_written').get()).exists,false);
  assert.equal((await doc('subject_assignments/sita:math').get()).exists,false);
  assert.equal((await doc('subject_attendance/5/subjects/math/days/2083-01-02/students/sita').get()).exists,false);
  assert.equal((await doc('teacher_assignments/'+[schoolId,teacherUid,'5','math'].join(':')).get()).exists,false);
  assert.equal((await doc('subjects/nepali').get()).exists,true);
  assert.ok(subject.deleted>400,'Subject deletion must safely span multiple 400-write transactions');
  assert.equal((await db.collection('schools').doc(schoolId).collection('marks').where('subjectId','==','math').get()).size,0,'All 405 bulk subject mark rows must be deleted');

  const before=(await doc('marks/sita_nepali').get()).data();
  const staff=await execute('staff','staff1','DELETE STAFF '+schoolId+'/staff1');
  assert.equal((await doc('staff/staff1').get()).exists,false);
  assert.equal((await doc('members/'+teacherUid).get()).exists,false);
  assert.equal((await doc('user_roles/'+teacherUid).get()).exists,false,'Verified school-scoped legacy user role must be removed');
  assert.equal((await doc('teacher_assignments/'+[schoolId,teacherUid,'5','nepali'].join(':')).get()).exists,false);
  assert.deepEqual((await doc('marks/sita_nepali').get()).data(),before,'Teacher-authored academic record must remain byte-for-byte unchanged');
  assert.equal((await doc('members/'+actorUid).get()).exists,true,'Deleting staff must preserve the Admin membership');
  console.log('PASS real Admin SDK Delete HTTP emulator: Student cascade, Subject all-term settings/marks cascade, Staff membership cleanup, teacher academic history preservation, encrypted backups and lock release');
 }finally{
  server.close();await once(server,'close').catch(()=>{});
  await deleteApp(app);
 }
}
