// Actual Admin SDK traversal and transaction; synthetic authorization adapter
// only. No production data or credentials. Ordinary offline runner skips.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {reviewAdminSdkDeleteRehearsal,executeAdminSdkDeleteRehearsal,restoreAdminSdkDeleteRehearsal} from '../src/v47/admin-sdk-delete-rehearsal.mjs';
const projectId='smss-v47-emulator-tests',schoolId='44331122',foreign='44331123',actorUid='delete_admin',teacherUid='teacher_leave';
if(process.env.V47_REQUIRE_DELETE_EMULATOR!=='true'){
 console.log('SKIP local Admin SDK deletion execution in ordinary unit runner');
}else{
 if(process.env.GCLOUD_PROJECT!==projectId||process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8187')throw Error('Exact local emulator required');
 const require=createRequire(new URL('../v47-runtime/package.json',import.meta.url));
 const {initializeApp,deleteApp}=require('firebase-admin/app'),{getFirestore,Timestamp}=require('firebase-admin/firestore');
 const {once}=await import('node:events');
 const {createV47ApiServer}=await import('../src/v47/node-api-server.mjs');
 const privateDir=await mkdtemp(join(tmpdir(),'v47-delete-')),key=randomBytes(32);
 const backup=name=>({file:join(privateDir,name),key,makeTimestamp:(s,n)=>new Timestamp(s,n)});
 const app=initializeApp({projectId},'delete-rehearsal'),db=getFirestore(app),root='schools/'+schoolId,other='schools/'+foreign;
 const r=p=>db.doc(root+'/'+p),record=(p,data)=>[r(p),{schoolId,...data}];
 const auth={verifyIdToken:async(token,revoked)=>{assert.equal(revoked,true);if(token!=='fixture-token')throw Error('Invalid synthetic token');return {uid:actorUid}}};
 const args={firestore:db,auth,idToken:'fixture-token',schoolId,kind:'student',targetId:'ram'},theme='a'.repeat(64);
 const worksheet=(uid,student)=>({teacherUid:uid,classId:'5',subjectId:'math',studentId:student,themeId:theme,format:'smss-v47-primary-math-draft-v1',ratings:'1234',date:'2083-01-01',revision:1});
 const ramDraft='admin_assessment_drafts/'+actorUid+'/classes/5/subjects/math/students/ram/themes/'+theme;
 const sitaDraft='teacher_assessment_drafts/'+teacherUid+'/classes/5/subjects/math/students/sita/themes/'+theme;
 const duty='teacher_assignments/'+[schoolId,teacherUid,'5','math'].join(':');
 const fixtures=[
  record('members/'+actorUid,{uid:actorUid,role:'school_admin',active:true}),
  record('members/'+teacherUid,{uid:teacherUid,role:'teacher',active:true}),
  record('staff/staff1',{nameEnglish:'Former Teacher',authUid:teacherUid}),
  record(duty,{uid:teacherUid,classId:'5',subjectId:'math',active:true}),
  record('students/ram',{name:'Ram',class:'5',active:true,updatedAt:new Timestamp(1700000000,123456000)}),
  record('students/sita',{name:'Sita',class:'5',active:true}),
  record('marks/ram_math',{studentId:'ram',class:'5',subjectId:'math',theory:30}),
  record('marks/sita_math',{studentId:'sita',class:'5',subjectId:'math',theory:40,createdBy:teacherUid}),
  record('attendance/2026-12-01_ram',{studentId:'ram',class:'5',date:'2026-12-01',present:true}),
  record('attendance/2026-12-01_sita',{studentId:'sita',class:'5',date:'2026-12-01',present:true}),
  record('class_roster_manifests/5',{classId:'5',version:1,ids:['ram','sita'],names:{ram:'Ram',sita:'Sita'}}),
  record(ramDraft,worksheet(actorUid,'ram')),
  record(sitaDraft,worksheet(teacherUid,'sita'))
 ];
 try{
  await db.doc(root).create({id:schoolId,active:true,academicWriteFrozen:true});
  await db.doc(other).create({id:foreign,active:true});
  await db.doc(other+'/students/ram').create({schoolId:foreign,name:'Foreign Ram',class:'5'});
  const b=db.batch();for(const [ref,data] of fixtures)b.create(ref,data);await b.commit();
  const confirmation='DELETE '+schoolId+'/ram',first=await reviewAdminSdkDeleteRehearsal(args);
  assert.equal(first.deleteCount,4);assert.equal(first.replaceCount,1);
  await assert.rejects(executeAdminSdkDeleteRehearsal({...args,reviewDigest:first.digest,confirmation:'Cancel'}),/confirmation/);
  await r('students/sita').update({name:'Sita updated'});
  await assert.rejects(executeAdminSdkDeleteRehearsal({...args,reviewDigest:first.digest,confirmation}),/Stale/);
  assert.equal((await r('students/ram').get()).exists,true);
  await r('students/sita').update({name:'Sita'});
  await r('unknown_legacy/one').create({schoolId,studentId:'ram'});
  await assert.rejects(reviewAdminSdkDeleteRehearsal(args),/blockers/);
  await r('unknown_legacy/one').delete();
  await db.doc(root).update({academicWriteFrozen:false});
  await assert.rejects(reviewAdminSdkDeleteRehearsal(args),/Frozen/);
  await db.doc(root).update({academicWriteFrozen:true});
  const review=await reviewAdminSdkDeleteRehearsal(args);
  await assert.rejects(executeAdminSdkDeleteRehearsal({...args,reviewDigest:review.digest,confirmation}),/backup/);
  const ramBackup=backup('ram.enc');
  const result=await executeAdminSdkDeleteRehearsal({...args,reviewDigest:review.digest,confirmation,backup:ramBackup});
  assert.deepEqual(result,{fixtureOnly:true,committed:true,verified:true,deleteCount:4,replaceCount:1,productionAuthorized:false});
  for(const p of ['students/ram','marks/ram_math','attendance/2026-12-01_ram',ramDraft])assert.equal((await r(p).get()).exists,false);
  assert.deepEqual((await r('class_roster_manifests/5').get()).data().ids,['sita']);
  assert.equal((await db.doc(other+'/students/ram').get()).exists,true);
  const restoreArgs={...args,reviewDigest:review.digest,confirmation:'RESTORE '+schoolId+'/student/ram',backup:ramBackup};
  await r('class_roster_manifests/5').update({version:99});
  await assert.rejects(restoreAdminSdkDeleteRehearsal(restoreArgs),/post-image changed/);
  assert.equal((await r('students/ram').get()).exists,false);
  await r('class_roster_manifests/5').update({version:2});
  const restored=await restoreAdminSdkDeleteRehearsal(restoreArgs);
  assert.deepEqual(restored,{fixtureOnly:true,committed:true,verified:true,restoredCount:5,productionAuthorized:false});
  assert.equal((await r('students/ram').get()).data().updatedAt.nanoseconds,123456000);
  assert.deepEqual((await r('class_roster_manifests/5').get()).data().ids,['ram','sita']);
  const again=await reviewAdminSdkDeleteRehearsal(args);
  assert.equal((await executeAdminSdkDeleteRehearsal({...args,reviewDigest:again.digest,confirmation,backup:backup('ram-again.enc')})).verified,true);
  const preserve=await Promise.all(['marks/sita_math','attendance/2026-12-01_sita',sitaDraft].map(async p=>[p,(await r(p).get()).data()]));
  const staff={...args,kind:'staff',targetId:'staff1'},staffReview=await reviewAdminSdkDeleteRehearsal(staff);
  const departed=await executeAdminSdkDeleteRehearsal({...staff,reviewDigest:staffReview.digest,confirmation:'DELETE STAFF '+schoolId+'/staff1',backup:backup('staff.enc')});
  assert.equal(departed.verified,true);assert.equal(departed.deleteCount,3);
  for(const p of ['staff/staff1','members/'+teacherUid,duty])assert.equal((await r(p).get()).exists,false);
  for(const [p,d] of preserve)assert.deepEqual((await r(p).get()).data(),d);
  assert.equal((await db.doc(other+'/students/ram').get()).exists,true);
  // Match the owner's current case: Class 3 Science has no academic
  // dependencies; Computer Science and Science in other classes must remain.
  const science={schoolId,class:'3',name:'Science',active:true,creditHour:4,theoryFullMarks:50,practicalFullMarks:0};
  const computer={...science,name:'Computer Science'},upper={...science,class:'4'};
  const otherScience={...science,schoolId:foreign};
  await r('subjects/science3').create(science);
  await r('subjects/computer3').create(computer);
  await r('subjects/science4').create(upper);
  await db.doc(other+'/subjects/science3').create(otherScience);
  const sub={...args,kind:'subject',targetId:'science3'},subConfirmation='DELETE SUBJECT '+schoolId+'/science3';
  const subReview=await reviewAdminSdkDeleteRehearsal(sub);
  assert.equal(subReview.deleteCount,1);assert.equal(subReview.replaceCount,0);
  // Detect an actual dependency created after review; never commit a stale plan.
  await r('marks/science3_mark').create({schoolId,class:'3',subjectId:'science3',studentId:'synthetic3',theory:25});
  await assert.rejects(executeAdminSdkDeleteRehearsal({...sub,reviewDigest:subReview.digest,confirmation:subConfirmation,backup:backup('stale-science.enc')}),/Stale/);
  assert.equal((await r('subjects/science3').get()).exists,true);
  assert.equal((await r('marks/science3_mark').get()).exists,true);
  // Exercise a subject cascade with a real dependent row, then restore both.
  const linked=await reviewAdminSdkDeleteRehearsal(sub),subBackup=backup('science-linked.enc');
  assert.equal(linked.deleteCount,2);
  assert.equal((await executeAdminSdkDeleteRehearsal({...sub,reviewDigest:linked.digest,confirmation:subConfirmation,backup:subBackup})).verified,true);
  assert.equal((await r('subjects/science3').get()).exists,false);
  assert.equal((await r('marks/science3_mark').get()).exists,false);
  const restoredScience=await restoreAdminSdkDeleteRehearsal({...sub,reviewDigest:linked.digest,confirmation:'RESTORE '+schoolId+'/subject/science3',backup:subBackup});
  assert.equal(restoredScience.verified,true);assert.equal(restoredScience.restoredCount,2);
  assert.deepEqual((await r('subjects/science3').get()).data(),science);
  assert.equal((await r('marks/science3_mark').get()).data().theory,25);
  await r('marks/science3_mark').delete();
  const exact=await reviewAdminSdkDeleteRehearsal(sub);
  const finalScience=await executeAdminSdkDeleteRehearsal({...sub,reviewDigest:exact.digest,confirmation:subConfirmation,backup:backup('science-only.enc')});
  assert.equal(finalScience.verified,true);assert.equal(finalScience.deleteCount,1);
  assert.equal((await r('subjects/science3').get()).exists,false);
  assert.deepEqual((await r('subjects/computer3').get()).data(),computer);
  assert.deepEqual((await r('subjects/science4').get()).data(),upper);
  assert.deepEqual((await db.doc(other+'/subjects/science3').get()).data(),otherScience);
  for(const [p,d] of preserve)assert.deepEqual((await r(p).get()).data(),d);

  // Exercise the newly wired HTTP execution API against the same local Admin SDK emulator.
  await db.doc(root).update({academicWriteFrozen:false,deleteOperationLock:null});
  await r('students/api_ram').create({schoolId,name:'API Ram',class:'5',active:true});
  await r('marks/api_ram_math').create({schoolId,studentId:'api_ram',class:'5',subjectId:'math',theory:22,createdBy:teacherUid});
  const apiServer=createV47ApiServer({auth,firestore:db,deleteReviewEnabled:true,deleteExecutionEnabled:true,deleteBackupKey:randomBytes(32).toString('hex')});
  apiServer.listen(0,'127.0.0.1');await once(apiServer,'listening');
  try{
   const base='http://127.0.0.1:'+apiServer.address().port,headers={'content-type':'application/json',authorization:'Bearer fixture-token'};
   const preview=await fetch(base+'/api/v47/delete/review',{method:'POST',headers,body:JSON.stringify({schoolId,kind:'student',targetId:'api_ram'})});
   assert.equal(preview.status,200);const previewBody=await preview.json();
   assert.equal(previewBody.result.writeAuthorized,false);assert.equal(previewBody.result.inventoryComplete,false);
   assert.equal(previewBody.result.blockers.length,0);
   const execute=await fetch(base+'/api/v47/delete/execute',{method:'POST',headers,body:JSON.stringify({schoolId,kind:'student',targetId:'api_ram',reviewFingerprint:previewBody.result.reviewFingerprint,confirmation:'DELETE '+schoolId+'/api_ram'})});
   assert.equal(execute.status,200);const executed=await execute.json();
   assert.equal(executed.committed,true);assert.equal(executed.verified,true);assert.equal(executed.kind,'student');
   assert.equal((await r('students/api_ram').get()).exists,false);assert.equal((await r('marks/api_ram_math').get()).exists,false);
   assert.equal((await db.doc(root).get()).data().academicWriteFrozen,false);
   const savedBackup=(await db.collection('_v47_delete_backups').doc(executed.backupId).get());
   assert.equal(savedBackup.exists,true);assert.equal(savedBackup.data().format,'smss-v47-encrypted-delete-backup-v1');
   const executeReviewed=async(kind,targetId,phrase)=>{
    const p=await fetch(base+'/api/v47/delete/review',{method:'POST',headers,body:JSON.stringify({schoolId,kind,targetId})});
    assert.equal(p.status,200);const review=(await p.json()).result;assert.deepEqual(review.blockers,[]);
    const done=await fetch(base+'/api/v47/delete/execute',{method:'POST',headers,body:JSON.stringify({schoolId,kind,targetId,reviewFingerprint:review.reviewFingerprint,confirmation:phrase})});
    assert.equal(done.status,200);const result=await done.json();assert.equal(result.verified,true);return result;
   };
   // Subject deletion removes its linked mark row, without touching other subjects.
   await r('subjects/api_math').create({schoolId,class:'5',name:'API Math',active:true});
   await r('marks/api_math_sita').create({schoolId,studentId:'sita',class:'5',subjectId:'api_math',theory:10});
   const subjectDone=await executeReviewed('subject','api_math','DELETE SUBJECT '+schoolId+'/api_math');
   assert.equal(subjectDone.kind,'subject');assert.equal((await r('subjects/api_math').get()).exists,false);assert.equal((await r('marks/api_math_sita').get()).exists,false);
   // Staff departure removes only staff identity, membership and current duty.
   // Teacher-authored marks and attendance remain byte-for-byte unchanged.
   await r('members/'+teacherUid).create({schoolId,uid:teacherUid,role:'teacher',active:true});
   await r('user_roles/'+teacherUid).create({schoolId,uid:teacherUid,roles:['class_teacher'],active:true});
   await r('staff/staff_api').create({schoolId,nameEnglish:'Former API Teacher',authUid:teacherUid});
   const apiDuty='teacher_assignments/'+[schoolId,teacherUid,'5','math'].join(':');
   await r(apiDuty).create({schoolId,uid:teacherUid,classId:'5',subjectId:'math',active:true});
   const authoredMark={schoolId,studentId:'sita',class:'5',subjectId:'math',theory:35,createdBy:teacherUid};
   const authoredAttendance={schoolId,studentId:'sita',class:'5',date:'2083-01-01',present:true,createdBy:teacherUid};
   await r('marks/teacher_authored_api').create(authoredMark);
   await r('attendance/teacher_authored_api').create(authoredAttendance);
   const staffDone=await executeReviewed('staff','staff_api','DELETE STAFF '+schoolId+'/staff_api');
   assert.equal(staffDone.kind,'staff');
   for(const path of ['staff/staff_api','members/'+teacherUid,'user_roles/'+teacherUid,apiDuty])assert.equal((await r(path).get()).exists,false);
   assert.deepEqual((await r('marks/teacher_authored_api').get()).data(),authoredMark);
   assert.deepEqual((await r('attendance/teacher_authored_api').get()).data(),authoredAttendance);
   assert.equal((await db.doc(root).get()).data().academicWriteFrozen,false);
   console.log('PASS new V47 HTTP Delete API for Student, Subject and Staff: encrypted backups, exact scoped cascade, teacher-authored marks/attendance preserved, read-back verification and school freeze release; local emulator only');
  }finally{apiServer.close();await once(apiServer,'close')}
  console.log('PASS actual Admin SDK Class 3 Science exact subject deletion, stale review rejection, dependent marks backup and restore, and same-name other school/class protection');
  console.log('PASS real Admin SDK nested inventory, stale/cancel/unknown/freeze rejection, permanent Ram removal, linked teacher departure and preserved student evidence; local only');
 }finally{await deleteApp(app);await rm(privateDir,{recursive:true,force:true})}
}
