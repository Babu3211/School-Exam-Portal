import {MAX_CLASS_STUDENTS} from './class-size-limit.mjs';
// Live Firebase Emulator integration, not a mock. This exercise performs a
// 1,500-student school-admin DRAFT transaction through real Firestore Rules.
// It NEVER writes official marks, results or any production project.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import * as api from 'firebase/firestore';
import {saveVerifiedCompleteClassDraft} from './save-verified-class-draft.mjs';
import {saveVerifiedTeacherClassDraft} from './save-verified-teacher-class-draft.mjs';
import {loadDisplayClassRoster} from './draft-roster-source.mjs';
import {buildDisplayRosterCandidate} from './display-roster-candidate.mjs';
import {verifyStoredCompleteClassDraft} from './restore-complete-class-draft.mjs';
import {savePrivateClassReview,loadCurrentPrivateClassReview} from './private-class-draft-review.mjs';
const rules=readFileSync(new URL('./firestore.rules',import.meta.url),'utf8');
const projectId='smss-v47-class-draft-integration';
const env=await initializeTestEnvironment({
 projectId,firestore:{rules,host:'127.0.0.1',port:8187}
});
const schoolId='12345678',otherSchool='87654321',uid='admin_'+schoolId,
      classId='9',subjectId='computer',examId='final',settingsId='9_computer_final';
const actor={uid,schoolId,role:'school_admin',active:true};
const settings={id:settingsId,schoolId,classId,subjectId,examId,active:true,
 components:[{key:'internal',name:'Internal',fullMarks:4},
 {key:'practical',name:'Practical',fullMarks:36},
 {key:'term',name:'Term',fullMarks:10}]};
// Classes are capped at MAX_CLASS_STUDENTS (100); test the full allowed class.
const N=MAX_CLASS_STUDENTS;
const ids=Array.from({length:N},(_,i)=>'s'+String(i+1).padStart(4,'0'));
const marks=ids.map(studentId=>({studentId,values:{internal:4,practical:36,term:10}}));
const target=(db,sid=schoolId)=>api.doc(db,'schools',sid,'class_mark_drafts',settingsId);
try{
 await env.withSecurityRulesDisabled(async context=>{
  const seedDb=context.firestore();
  await api.setDoc(api.doc(seedDb,'schools',schoolId),{
   id:schoolId,name:'Emulator School',iemisCode:schoolId,active:true
  });
  await api.setDoc(api.doc(seedDb,'schools',otherSchool),{
   id:otherSchool,name:'Other School',iemisCode:otherSchool,active:true
  });
  for(const [user,role] of [[uid,'school_admin'],['viewer_'+schoolId,'viewer'],['teacher_'+schoolId,'teacher']]){
   await api.setDoc(api.doc(seedDb,'schools',schoolId,'members',user),{uid:user,schoolId,role,active:true});
  }
  await api.setDoc(api.doc(seedDb,'schools',otherSchool,'members','admin_'+otherSchool),{
   uid:'admin_'+otherSchool,schoolId:otherSchool,role:'school_admin',active:true
  });
  await api.setDoc(api.doc(seedDb,'schools',schoolId,'subjects',subjectId),{
   schoolId,class:classId,name:'Computer',active:true
  });
  await api.setDoc(api.doc(seedDb,'schools',schoolId,'mark_settings',settingsId),settings);
  for(let start=0;start<ids.length;start+=400){
   const batch=api.writeBatch(seedDb);
   for(const studentId of ids.slice(start,start+400)){
    batch.set(api.doc(seedDb,'schools',schoolId,'students',studentId),{
     name:'Student '+studentId,schoolId,class:classId,active:true
    });
   }
   await batch.commit();
  }
 });
 const db=env.authenticatedContext(uid).firestore();
 const auth={currentUser:{uid}};
 const context={db,api,auth,actor,schoolId,classId,subjectId,examId,drafts:marks};
 const first=await saveVerifiedCompleteClassDraft(context);
 assert.equal(first.savedDraft,true);
 assert.equal(first.rosterCount,N);
 assert.equal(first.revision,1);
 assert.equal(first.officialMarksWritten,false);
 assert.equal(first.publicationAllowed,false);
 const stored=(await api.getDoc(target(db))).data();
 assert.equal(stored.entries.length,N);
 assert.equal(stored.revision,1);
 const verified=verifyStoredCompleteClassDraft({
  schoolId,classId,subjectId,examId,settings:{...settings,settingsId},
  expectedStudentIds:ids,stored
 });
 assert.equal(verified.rosterCount,N);
 assert.equal(verified.entries[0].totalObtained,50);
 const viewer=env.authenticatedContext('viewer_'+schoolId).firestore();
 const teacher=env.authenticatedContext('teacher_'+schoolId).firestore();
 const outsider=env.authenticatedContext('admin_'+otherSchool).firestore();
 await assertFails(api.getDoc(target(viewer)));
 await assertFails(api.getDoc(target(teacher)));
 await assertFails(api.getDoc(target(outsider)));
 await assertFails(api.getDocs(api.collection(viewer,'schools',schoolId,'class_mark_drafts')));
 const latest=await saveVerifiedCompleteClassDraft({...context,expectedRevision:1});
 assert.equal(latest.revision,2);
 await assert.rejects(saveVerifiedCompleteClassDraft({...context,expectedRevision:1}),/another session|changed/i);
 const updated=(await api.getDoc(target(db))).data();
 assert.equal(updated.revision,2);
 assert.equal(updated.entries.length,N);
 // A Viewer cannot write any draft, and administrators cannot bypass tenant scope.
 await assertFails(api.setDoc(target(viewer),updated));
 await assertFails(api.setDoc(target(outsider),{...updated,schoolId:otherSchool}));
 await assertFails(api.updateDoc(target(db),{state:'published'}));
 await assertFails(api.deleteDoc(target(db)));
 // Security rules check the document envelope, NOT each of 100 arbitrary
 // list entries. A malicious authenticated Admin can bypass the browser validator
 // and persist invalid private draft data. This MUST NOT become official.
 const malformed=structuredClone(updated.entries);
 malformed[0]={...malformed[0],values:{...malformed[0].values,internal:999},totalObtained:1045};
 malformed[1]={...malformed[1],studentId:malformed[0].studentId};
 await assertSucceeds(api.updateDoc(target(db),{entries:malformed,revision:3,updatedBy:uid,updatedAt:api.serverTimestamp()}));
 const invalid=(await api.getDoc(target(db))).data();
 assert.throws(()=>verifyStoredCompleteClassDraft({
  schoolId,classId,subjectId,examId,settings:{...settings,settingsId},
  expectedStudentIds:ids,stored:invalid
 }),/incomplete|exceeds|duplicate/i);
 for(const collection of ['marks','component_marks','official_marks_pointers','official_marks_publications','official_marks_audit','official_read_views','marks_staging']){
  await assertFails(api.setDoc(api.doc(db,'schools',schoolId,collection,'attack'),{...invalid,state:'published',publicationId:'attack'}));
 }
 await assertFails(api.getDoc(target(viewer)));
 // Even an exact, immutable copy of a malformed Draft is not valid evidence.
 const invalidReview=api.doc(db,'schools',schoolId,'class_mark_draft_reviews',settingsId,'revisions','r3');
 await assertSucceeds(api.setDoc(invalidReview,{format:'smss-v47-private-class-review-v1',schoolId,draftId:settingsId,draft:invalid,components:settings.components,reviewedBy:uid,reviewedAt:api.serverTimestamp()}));
 await assert.rejects(loadCurrentPrivateClassReview({...context,expectedRevision:3,assertCurrent:()=>{}}),/duplicate|incomplete|exceeds/i);
 const restored=await saveVerifiedCompleteClassDraft({...context,expectedRevision:3});
 assert.equal(restored.revision,4);
 assert.equal((await api.getDoc(target(db))).data().entries[0].totalObtained,50);
 console.log('PASS adversarial Firebase-only boundary: forged private draft cannot be treated as validated or written to official collections');
 const reviewArgs={...context,expectedRevision:4,confirmed:true,assertCurrent:()=>{}};
 await assert.rejects(savePrivateClassReview({...reviewArgs,confirmed:false}),/Explicit/);
 await assert.rejects(savePrivateClassReview({...reviewArgs,expectedRevision:3}),/revision changed/);
 const reviewed=await savePrivateClassReview(reviewArgs);
 assert.equal(reviewed.reviewSaved,true);assert.equal(reviewed.reviewReverified,true);assert.equal(reviewed.publicationAllowed,false);
 const reviewRef=(client,r='r4')=>api.doc(client,'schools',schoolId,'class_mark_draft_reviews',settingsId,'revisions',r);
 const snapshot=(await api.getDoc(reviewRef(db))).data();
 assert.deepEqual(snapshot.draft.entries,(await api.getDoc(target(db))).data().entries);
 assert.equal(snapshot.draft.entries.length,N);
 assert.equal((await savePrivateClassReview(reviewArgs)).alreadySaved,true);
 const read=await loadCurrentPrivateClassReview(reviewArgs);
 assert.equal(read.privateReviewVerified,true);assert.equal(read.rosterCount,N);assert.equal(read.entries[0].totalObtained,50);assert.equal(read.publicationAllowed,false);
 await assert.rejects(loadCurrentPrivateClassReview({...reviewArgs,actor:{...actor,role:'viewer'}}),/School Admin/);
 await assertFails(api.getDoc(reviewRef(viewer)));await assertFails(api.getDoc(reviewRef(teacher)));await assertFails(api.getDoc(reviewRef(outsider)));
 await assertFails(api.updateDoc(reviewRef(db),{reviewedBy:'forged'}));await assertFails(api.deleteDoc(reviewRef(db)));
 const next=await saveVerifiedCompleteClassDraft({...context,expectedRevision:4});
 assert.equal(next.revision,5);
 const fresh=(await api.getDoc(target(db))).data(),forged=structuredClone(fresh.entries);
 forged[0].totalObtained=999;
 await assertFails(api.setDoc(reviewRef(db,'r5'),{...snapshot,draft:{...fresh,entries:forged},reviewedAt:api.serverTimestamp()}));
 await assertFails(api.setDoc(reviewRef(viewer,'r5'),{...snapshot,draft:fresh,reviewedBy:'viewer_'+schoolId,reviewedAt:api.serverTimestamp()}));
 await assertFails(api.setDoc(reviewRef(outsider,'r5'),{...snapshot,draft:fresh,reviewedBy:'admin_'+otherSchool,reviewedAt:api.serverTimestamp()}));
 assert.equal((await api.getDoc(reviewRef(db))).data().draft.revision,4);
 await assert.rejects(loadCurrentPrivateClassReview(reviewArgs),/Draft revision changed/);
 assert.equal((await savePrivateClassReview({...reviewArgs,expectedRevision:5})).reviewReverified,true);
 assert.equal((await loadCurrentPrivateClassReview({...reviewArgs,expectedRevision:5})).revision,5);
 console.log('PASS Firebase-only private review reader rejects malformed exact copies and stale revisions; verifies 100 current entries');
 console.log('PASS Firebase-only private immutable Admin review: exact source copy, 100 students, retry, role and tenant isolation, immutable revisions');
 // Use the REAL existing Admin/Teacher Draft services, same document paths
 // and validators. Ready mode is seeded only in the isolated emulator.
 const teacherUid='teacher_'+schoolId;
 const rosterRef=client=>api.doc(client,'schools',schoolId,'class_roster_manifests',classId);
 await env.withSecurityRulesDisabled(async ctx=>{
  const root=ctx.firestore();
  await api.setDoc(rosterRef(root),{schoolId,classId,version:1,ids});
  await api.setDoc(api.doc(root,'schools',schoolId,'teacher_assignments',schoolId+':'+teacherUid+':'+classId+':'+subjectId),{schoolId,uid:teacherUid,classId,subjectId,active:true});
  await api.updateDoc(api.doc(root,'schools',schoolId),{rosterManifestMode:'ready'});
 });
 let fullScans=0;
 const compactApi={...api,getDocs:async()=>{fullScans++;throw Error('Unexpected full student scan');}};
 let directReads=0,transactionReads=0;
 const countedApi={...compactApi,getDocFromServer:async(...args)=>{directReads++;return api.getDocFromServer(...args)},getDoc:async()=>{throw Error('Ready Save must not issue repeated cached document reads')},runTransaction:(database,fn)=>api.runTransaction(database,tx=>fn({get:ref=>{transactionReads++;return tx.get(ref)},set:(...args)=>tx.set(...args)}))};
 const adminCompact={...context,api:compactApi,expectedRevision:5};
 await assert.rejects(saveVerifiedCompleteClassDraft({...adminCompact,drafts:marks.slice(1)}),/Complete class/);
 const compactEdit=marks.map((m,i)=>i===0?{...m,values:{...m.values,term:9}}:m);
 const compactSaved=await saveVerifiedCompleteClassDraft({...adminCompact,api:countedApi,drafts:compactEdit});
 assert.equal(directReads,12);assert.equal(transactionReads,6);
 assert.equal(compactSaved.revision,6);assert.equal(compactSaved.rosterCount,N);
 assert.equal((await api.getDoc(target(db))).data().entries[0].values.term,9);
 const teacherArgs={...context,api:compactApi,db:teacher,auth:{currentUser:{uid:teacherUid}},actor:{uid:teacherUid,schoolId,role:'teacher',active:true}};
 await assert.rejects(saveVerifiedTeacherClassDraft({...teacherArgs,drafts:marks.slice(1)}),/Complete class/);
 directReads=0;transactionReads=0;
 const teacherSaved=await saveVerifiedTeacherClassDraft({...teacherArgs,api:countedApi});
 assert.equal(directReads,14);assert.equal(transactionReads,7);
 assert.equal(teacherSaved.revision,1);assert.equal(teacherSaved.rosterCount,N);
 const teacherTarget=api.doc(teacher,'schools',schoolId,'teacher_mark_drafts',teacherUid,'class_drafts',settingsId);
 assert.equal((await api.getDoc(teacherTarget)).data().entries.length,N);
 assert.equal(fullScans,0);
 // Simulate a privileged manifest version change between preflight and commit.
 let changed=false;
 const raceApi={...compactApi,runTransaction:async(...args)=>{
  if(!changed){changed=true;await env.withSecurityRulesDisabled(async ctx=>api.updateDoc(rosterRef(ctx.firestore()),{version:2}));}
  return api.runTransaction(...args);
 }};
 await assert.rejects(saveVerifiedCompleteClassDraft({...adminCompact,api:raceApi,expectedRevision:6}),/roster changed/i);
 assert.equal((await api.getDoc(target(db))).data().revision,6);
 // Actual named compact display uses the same class manifest, never a
 // separate stale name cache. Exercise both roles at the 100-student cap.
 const displayCandidate=buildDisplayRosterCandidate({schoolId,classId,version:2,students:ids.map(id=>({id,schoolId,class:classId,name:'Student '+id,active:true}))});
 await env.withSecurityRulesDisabled(async ctx=>api.setDoc(rosterRef(ctx.firestore()),displayCandidate));
 const noQueryApi={...compactApi,getDocsFromServer:async()=>{fullScans++;throw Error('Unexpected full student scan');}};
 for(const args of [adminCompact,teacherArgs]){
  const display=await loadDisplayClassRoster({...args,api:noQueryApi});
  assert.equal(display.compactDisplay,true);assert.equal(display.count,N);
  assert.equal(display.students[0].name,'Student '+ids[0]);
  assert.equal(display.students[N-1].name,'Student '+ids[N-1]);
  assert.equal(display.students[0].phone,undefined);
 }
 assert.equal(fullScans,0);
 await assert.rejects(loadDisplayClassRoster({...adminCompact,db:viewer,api:noQueryApi}),/permission/i);
 await assert.rejects(loadDisplayClassRoster({...adminCompact,db:outsider,api:noQueryApi}),/permission/i);
 // UI-style pinned version and exact component settings skip duplicate
 // preflight reads, but transaction and independent post-read remain mandatory.
 const loadedContext={rosterVersion:2,components:settings.components};
 await assert.rejects(saveVerifiedCompleteClassDraft({...adminCompact,expectedRevision:6,loadedContext:{...loadedContext,rosterVersion:1}}),/Loaded class roster or settings changed/);
 await assert.rejects(saveVerifiedTeacherClassDraft({...teacherArgs,expectedRevision:1,loadedContext:{...loadedContext,components:[]}}),/Loaded class roster or settings changed/);
 await assert.rejects(saveVerifiedCompleteClassDraft({...adminCompact,expectedRevision:6,loadedContext,drafts:marks.slice(1)}),/Complete class/);
 directReads=0;transactionReads=0;
 const fastAdmin=await saveVerifiedCompleteClassDraft({...adminCompact,api:countedApi,expectedRevision:6,loadedContext});
 assert.equal(fastAdmin.revision,7);assert.equal(directReads,6);assert.equal(transactionReads,6);
 directReads=0;transactionReads=0;
 const fastTeacher=await saveVerifiedTeacherClassDraft({...teacherArgs,api:countedApi,expectedRevision:1,loadedContext,drafts:compactEdit});
 assert.equal(fastTeacher.revision,2);assert.equal(directReads,7);assert.equal(transactionReads,7);
 assert.equal((await api.getDoc(teacherTarget)).data().entries[0].values.term,9);
 assert.equal(fullScans,0);
 // A caller with a pinned ready context must never silently fall back to
 // legacy when the registry is changed. Neither role may write.
 const schoolRef=client=>api.doc(client,'schools',schoolId);
 await env.withSecurityRulesDisabled(async ctx=>api.updateDoc(schoolRef(ctx.firestore()),{rosterManifestMode:'legacy'}));
 await assert.rejects(saveVerifiedCompleteClassDraft({...adminCompact,expectedRevision:7,loadedContext}),/permission|roster mode changed/i);
 await assert.rejects(saveVerifiedTeacherClassDraft({...teacherArgs,expectedRevision:2,loadedContext}),/permission|roster mode changed/i);
 await env.withSecurityRulesDisabled(async ctx=>api.updateDoc(schoolRef(ctx.firestore()),{rosterManifestMode:'ready'}));
 assert.equal((await api.getDoc(target(db))).data().revision,7);
 assert.equal((await api.getDoc(teacherTarget)).data().revision,2);
 assert.equal(fullScans,0);
 console.log('PASS ready UI-pinned Draft Save: Admin 12 and Teacher 14 explicit reads; stale context, mode changes and incomplete marks refused.');
 // Compact review uses the same existing immutable review documents.
 // It verifies every mark and the same roster version inside the transaction.
 const compactReviewArgs={...adminCompact,api:noQueryApi,expectedRevision:7,confirmed:true,assertCurrent:()=>{}};
 const compactReview=await savePrivateClassReview(compactReviewArgs);
 assert.equal(compactReview.reviewReverified,true);assert.equal(compactReview.publicationAllowed,false);
 const compactRead=await loadCurrentPrivateClassReview(compactReviewArgs);
 assert.equal(compactRead.privateReviewVerified,true);assert.equal(compactRead.rosterCount,N);
 assert.equal(fullScans,0);
 let reviewRace=false;
 const reviewRaceApi={...noQueryApi,runTransaction:async(...args)=>{
  if(!reviewRace){reviewRace=true;await env.withSecurityRulesDisabled(async ctx=>api.updateDoc(rosterRef(ctx.firestore()),{version:3}));}
  return api.runTransaction(...args);
 }};
 await assert.rejects(loadCurrentPrivateClassReview({...compactReviewArgs,api:reviewRaceApi}),/roster changed/i);
 assert.equal(fullScans,0);
 console.log('PASS ready private Admin review: exact 100-student saved revision, no student collection scan, version race denied, no official publication.');
 await env.withSecurityRulesDisabled(async ctx=>api.updateDoc(rosterRef(ctx.firestore()),{names:{[ids[0]]:'Incomplete'}}));
 await assert.rejects(loadDisplayClassRoster({...adminCompact,api:noQueryApi}),/identity or names changed/);
 console.log('PASS real V47 compact display: 100 exact names for Admin and Teacher, zero full scans, malformed map and foreign roles denied.');
 await env.withSecurityRulesDisabled(async ctx=>api.deleteDoc(rosterRef(ctx.firestore())));
 await assert.rejects(saveVerifiedTeacherClassDraft({...teacherArgs,expectedRevision:1}),/manifest missing/);
 assert.equal((await api.getDoc(teacherTarget)).data().revision,2);
 console.log('PASS actual Admin and Teacher Draft services: 100 compact roster, unchanged paths, zero full roster scans, stale and missing manifest denied.');
 const [raw,components]=await Promise.all([
  api.getDocs(api.collection(db,'schools',schoolId,'marks')),
  api.getDocs(api.collection(db,'schools',schoolId,'component_marks'))
 ]);
 assert.equal(raw.size,0,'No official raw marks may be written');
 assert.equal(components.size,0,'No official component marks may be written');
 console.log('PASS Firestore emulator: 100-student real draft transaction, revision CAS, school privacy, zero official writes');
}finally{await env.cleanup();}
