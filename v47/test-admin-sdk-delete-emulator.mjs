// Actual Admin SDK traversal and transaction; synthetic authorization adapter
// only. No production data or credentials. Ordinary offline runner skips.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {reviewAdminSdkDeleteRehearsal,executeAdminSdkDeleteRehearsal} from '../src/v47/admin-sdk-delete-rehearsal.mjs';
const projectId='smss-v47-emulator-tests',schoolId='44331122',foreign='44331123',actorUid='delete_admin',teacherUid='teacher_leave';
if(process.env.V47_REQUIRE_DELETE_EMULATOR!=='true'){
 console.log('SKIP local Admin SDK deletion execution in ordinary unit runner');
}else{
 if(process.env.GCLOUD_PROJECT!==projectId||process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8187')throw Error('Exact local emulator required');
 const require=createRequire(new URL('../v47-runtime/package.json',import.meta.url));
 const {initializeApp,deleteApp}=require('firebase-admin/app'),{getFirestore}=require('firebase-admin/firestore');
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
  record('students/ram',{name:'Ram',class:'5',active:true}),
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
  const result=await executeAdminSdkDeleteRehearsal({...args,reviewDigest:review.digest,confirmation});
  assert.deepEqual(result,{fixtureOnly:true,committed:true,verified:true,deleteCount:4,replaceCount:1,productionAuthorized:false});
  for(const p of ['students/ram','marks/ram_math','attendance/2026-12-01_ram',ramDraft])assert.equal((await r(p).get()).exists,false);
  assert.deepEqual((await r('class_roster_manifests/5').get()).data().ids,['sita']);
  assert.equal((await db.doc(other+'/students/ram').get()).exists,true);
  const preserve=await Promise.all(['marks/sita_math','attendance/2026-12-01_sita',sitaDraft].map(async p=>[p,(await r(p).get()).data()]));
  const staff={...args,kind:'staff',targetId:'staff1'},staffReview=await reviewAdminSdkDeleteRehearsal(staff);
  const departed=await executeAdminSdkDeleteRehearsal({...staff,reviewDigest:staffReview.digest,confirmation:'DELETE STAFF '+schoolId+'/staff1'});
  assert.equal(departed.verified,true);assert.equal(departed.deleteCount,3);
  for(const p of ['staff/staff1','members/'+teacherUid,duty])assert.equal((await r(p).get()).exists,false);
  for(const [p,d] of preserve)assert.deepEqual((await r(p).get()).data(),d);
  assert.equal((await db.doc(other+'/students/ram').get()).exists,true);
  console.log('PASS real Admin SDK nested inventory, stale/cancel/unknown/freeze rejection, permanent Ram removal, linked teacher departure and preserved student evidence; local only');
 }finally{await deleteApp(app)}
}
