import assert from 'node:assert/strict';
import {initializeTestEnvironment,assertFails} from '@firebase/rules-unit-testing';
import * as api from 'firebase/firestore';
import {tryReadyClassDraftSave} from '../../save-ready-class-draft.mjs';
import {prepareCompleteClassDraft} from '../../complete-class-draft-document.mjs';
import {integratedCandidateRules} from './integrated-candidate-rules.mjs';
import {saveReviewedClass,readReviewedClass} from './class-save.mjs';
import {loadSparkReviewedSaveReport} from './reviewed-save-report.mjs';
const projectId='demo-v47-spark-reviewed-class-save',schoolId='44331122',foreign='44331123',classId='9',subjectId='math',examId='1st',id='9_math_1st',settingsId='9_math';
const env=await initializeTestEnvironment({projectId,firestore:{rules:integratedCandidateRules(),host:'127.0.0.1',port:8189}});
const path=(db,...p)=>api.doc(db,'schools',schoolId,...p);
const scope={schoolId,classId,subjectId,examId},actor={uid:'admin',role:'school_admin',active:true,schoolId};
const ids=Array.from({length:150},(_,i)=>'student_'+String(i).padStart(3,'0'));
const components=[{key:'th',name:'Theory',fullMarks:75},{key:'pr',name:'Practical',fullMarks:25}];
const settings={schoolId,classId,subjectId,id:settingsId,active:true,components},drafts=ids.map((studentId,i)=>i===2?{studentId,isAbsent:true}:{studentId,values:{th:i%76,pr:i%26}});
const argsFor=(uid,role)=>({...scope,api,db:env.authenticatedContext(uid).firestore(),actor:{...actor,uid,role},auth:{currentUser:{uid}}});
const admin=argsFor('admin','school_admin'),teacher=argsFor('teacher','teacher'),viewer=argsFor('viewer','viewer');
const save=rev=>saveReviewedClass({...admin,expectedDraftRevision:rev,expectedSaveRevision:rev-1});
const newDraft=async(rev)=>{
 const next=prepareCompleteClassDraft({...scope,actor,settings:{...settings,settingsId},expectedStudentIds:ids,drafts:rev===1?drafts:drafts.map((d,i)=>i===0?{studentId:d.studentId,values:{th:42,pr:19}}:i===2?{studentId:d.studentId,values:{th:10,pr:5}}:d),expectedRevision:rev-1}).data;
 await api.setDoc(path(admin.db,'class_mark_drafts',id),{...next,updatedAt:api.serverTimestamp()});
 const stored=(await api.getDocFromServer(path(admin.db,'class_mark_drafts',id))).data();
 await api.setDoc(path(admin.db,'class_mark_draft_reviews',id,'revisions','r'+rev),{format:'smss-v47-private-class-review-v1',schoolId,draftId:id,draft:stored,components,reviewedBy:'admin',reviewedAt:api.serverTimestamp()});
};
const schoolPatch=async data=>env.withSecurityRulesDisabled(c=>api.updateDoc(path(c.firestore()),data));
try{
 // Both emulator suites use the same demo project in a single emulators:exec.
 // cleanup() closes clients; it does not erase the previous suite's revision 1.
 if(projectId!=='demo-v47-spark-reviewed-class-save'||process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8189')throw Error('Exact local demo emulator required');
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async c=>{
  const db=c.firestore(),set=(p,d)=>api.setDoc(path(db,...p),d);
  await set([],{id:schoolId,active:true,rosterManifestMode:'ready',sparkReviewedClassSavesEnabled:false});
  for(const [uid,role] of [['admin','school_admin'],['teacher','teacher'],['viewer','viewer']])await set(['members',uid],{uid,role,active:true,schoolId});
  await api.setDoc(api.doc(db,'schools',foreign),{id:foreign,active:true,rosterManifestMode:'ready',sparkReviewedClassSavesEnabled:true});
  await api.setDoc(api.doc(db,'schools',foreign,'members','otheradmin'),{uid:'otheradmin',schoolId:foreign,role:'school_admin',active:true});
  await set(['class_roster_manifests',classId],{schoolId,classId,version:1,ids});
  for(const id of ids)await set(['students',id],{schoolId,class:classId,name:'Synthetic '+id,active:true});
  await set(['subjects',subjectId],{schoolId,class:classId,name:'Mathematics',active:true,creditHour:4});
  await set(['mark_settings',settingsId],settings);
 });
 // Use actual canonical Admin draft and immutable private review write rules.
 // Actual assigned Teacher ready-mode edit path: 150 rows, a single
 // deterministic draft document, 7 precommit + 7 postcommit SDK reads.
 await env.withSecurityRulesDisabled(c=>api.setDoc(path(c.firestore(),'teacher_assignments',schoolId+':teacher:'+classId+':'+subjectId),{schoolId,uid:'teacher',classId,subjectId,active:true}));
 let teacherReads=0,teacherWrites=0,teacherAttempts=0;
 const teacherApi={...api,getDocFromServer:r=>{teacherReads++;return api.getDocFromServer(r)},runTransaction:(db,fn,options)=>{
  assert.equal(options?.maxAttempts,2);
  return api.runTransaction(db,tx=>{teacherAttempts++;return fn({get:r=>{teacherReads++;return tx.get(r)},set:(r,d)=>{teacherWrites++;return tx.set(r,d)}})},options);
 }};
 const teacherSave=(rev,rows)=>tryReadyClassDraftSave({...teacher,api:teacherApi,drafts:rows,expectedRevision:rev,loadedContext:{rosterVersion:1,components},check:()=>{},postCommitError:(_p,e)=>e});
 assert.equal((await teacherSave(0,drafts)).revision,1);
 assert.equal(teacherReads,14);assert.equal(teacherWrites,1);assert.equal(teacherAttempts,1);
 teacherReads=teacherWrites=teacherAttempts=0;
 const edited=drafts.map((d,i)=>i===0?{studentId:d.studentId,values:{th:55,pr:20}}:d);
 assert.equal((await teacherSave(1,edited)).revision,2);
 assert.equal(teacherReads,14);assert.equal(teacherWrites,1);assert.equal(teacherAttempts,1);
 const teacherStored=(await api.getDocFromServer(path(teacher.db,'teacher_mark_drafts','teacher','class_drafts',id))).data();
 assert.equal(teacherStored.revision,2);assert.equal(teacherStored.entries.length,150);assert.deepEqual(teacherStored.entries[0].values,{th:55,pr:20});
 await assert.rejects(teacherSave(1,drafts));
 teacherReads=teacherWrites=teacherAttempts=0;
 const unchangedDraft=await teacherSave(2,edited);
 assert.equal(unchangedDraft.revision,2);assert.equal(unchangedDraft.unchanged,true);
 assert.equal(teacherReads,14);assert.equal(teacherWrites,0);assert.equal(teacherAttempts,1);
 const afterNoop=(await api.getDocFromServer(path(teacher.db,'teacher_mark_drafts','teacher','class_drafts',id))).data();
 assert.equal(afterNoop.revision,2);assert.ok(afterNoop.updatedAt.isEqual(teacherStored.updatedAt));
 await schoolPatch({academicWriteFrozen:true});
 await assert.rejects(teacherSave(2,edited));
 await schoolPatch({academicWriteFrozen:false});
 console.log('PASS identical Teacher Draft repeat Save: unchanged revision and timestamp, 14 SDK reads, zero SDK writes; frozen school denied');
 console.log('PASS assigned Teacher 150-student initial and edited Draft: 14 SDK reads, 1 write per save, same document, stale revision denied; Rules reads excluded');
 await newDraft(1);
 await assert.rejects(save(1));
 await assertFails(api.updateDoc(path(admin.db),{sparkReviewedClassSavesEnabled:true}));
 await schoolPatch({sparkReviewedClassSavesEnabled:true});
 assert.equal((await save(1)).saved,150);
 for(const role of [admin,teacher,viewer]){
  const read=await readReviewedClass(role);assert.equal(read.entries.length,150);assert.equal(read.entries[2].isAbsent,true);assert.equal(read.official,false);
 }
 const reportArgs={...viewer,classNo:classId,term:examId,assertCurrent:()=>{},configuredMarks:true};
 const report=await loadSparkReviewedSaveReport(reportArgs);assert.equal(report.reviewedSavePreview,true);assert.equal(report.official,false);assert.equal(report.rosterCount,150);assert.equal(report.ledgerTableFor('number').rows.length,150);assert.equal(report.ledgerTableFor('number').rows[2][3],'Abs');
 await assert.rejects(saveReviewedClass({...teacher,expectedDraftRevision:1}));
 await assert.rejects(saveReviewedClass({...viewer,expectedDraftRevision:1}));
 await assertFails(api.getDoc(path(env.authenticatedContext('otheradmin').firestore(),'spark_reviewed_class_saves',id)));
 await assertFails(api.setDoc(path(admin.db,'marks','forbidden'),{schoolId}));
 await assertFails(api.setDoc(path(admin.db,'official_marks_pointers','forbidden'),{schoolId}));
 await assertFails(api.getDoc(path(teacher.db,'class_mark_drafts',id)));
 const stored=(await api.getDoc(path(admin.db,'spark_reviewed_class_saves',id))).data();
 await assertFails(api.setDoc(path(viewer.db,'spark_reviewed_class_saves',id),{...stored,savedAt:api.serverTimestamp(),saveRevision:2}));
 await newDraft(2);
 await schoolPatch({academicWriteFrozen:true});
 await assert.rejects(save(2));
 await schoolPatch({academicWriteFrozen:false});
 await env.withSecurityRulesDisabled(c=>api.updateDoc(path(c.firestore(),'class_roster_manifests',classId),{version:2}));
 await assert.rejects(readReviewedClass(admin));
 await assert.rejects(readReviewedClass(viewer));
 await assert.rejects(loadSparkReviewedSaveReport(reportArgs));
 // Admin can obtain stale prior revision and atomically refresh it against
 // the new roster/current private review. No per-student writes.
 let clientReads=0,clientWrites=0,attempts=0;
 const countedApi={...api,runTransaction:(db,fn,opts)=>api.runTransaction(db,tx=>{attempts++;return fn({get:r=>{clientReads++;return tx.get(r)},set:(r,v)=>{clientWrites++;return tx.set(r,v)}})},opts)};
 const updated=await saveReviewedClass({...admin,api:countedApi,expectedDraftRevision:2,expectedSaveRevision:1});
 assert.equal(updated.saveRevision,2);
 assert.equal(attempts,1);assert.equal(clientReads,7);assert.equal(clientWrites,1);
 const afterEdit=await readReviewedClass(viewer);
 assert.equal(afterEdit.entries.length,150);
 assert.deepEqual(afterEdit.entries[0].values,{th:42,pr:19});
 assert.equal(afterEdit.entries[2].isAbsent,false);
 assert.deepEqual(afterEdit.entries[2].values,{th:10,pr:5});
 const storedAfter=(await api.getDoc(path(admin.db,'spark_reviewed_class_saves',id))).data();
 assert.equal(storedAfter.saveRevision,2);assert.equal(storedAfter.draft.entries.length,150);
 await assert.rejects(saveReviewedClass({...admin,expectedDraftRevision:2,expectedSaveRevision:1}));
 assert.equal((await api.getDoc(path(admin.db,'spark_reviewed_class_saves',id))).data().saveRevision,2);
 console.log('PASS edited marks replace same class document; absent correction; stale save rejected; 7 SDK reads and 1 SDK write, excluding Rules dependent reads');
 assert.equal((await loadSparkReviewedSaveReport(reportArgs)).rosterCount,150);
 await env.withSecurityRulesDisabled(c=>api.updateDoc(path(c.firestore(),'subjects',subjectId),{name:'Optional II Mathematics'}));
 await assert.rejects(readReviewedClass(viewer));
 await newDraft(3);
 await assert.rejects(save(3));
 await env.withSecurityRulesDisabled(c=>api.updateDoc(path(c.firestore(),'subjects',subjectId),{name:'Mathematics'}));
 await schoolPatch({sparkReviewedClassSavesEnabled:false});
 await assert.rejects(readReviewedClass(admin));
 await assert.rejects(readReviewedClass(viewer));
 console.log('PASS actual V47 Rules candidate: real Admin draft/review writes, atomic 150-student Save, gated rollout, stale refresh, freeze and tenant/role guards');
 // Capacity boundary: one complete 1,500-student class with realistic long
 // document IDs. Seed only in the exact local demo emulator.
 const largeIds=Array.from({length:1500},(_,i)=>'student_'+String(i).padStart(4,'0')+'_'+('x'.repeat(80)));
 const largeDrafts=largeIds.map((studentId,i)=>i%17===0?{studentId,isAbsent:true}:{studentId,values:{th:i%76,pr:i%26}});
 await env.withSecurityRulesDisabled(async c=>{
  const db=c.firestore();
  await api.updateDoc(path(db),{sparkReviewedClassSavesEnabled:true});
  await api.setDoc(path(db,'class_roster_manifests',classId),{schoolId,classId,version:3,ids:largeIds});
  for(let start=0;start<largeIds.length;start+=250){
   const batch=api.writeBatch(db);
   for(const studentId of largeIds.slice(start,start+250))batch.set(path(db,'students',studentId),{schoolId,class:classId,name:'Synthetic',active:true});
   await batch.commit();
  }
 });
 const large=prepareCompleteClassDraft({...scope,actor,settings:{...settings,settingsId:id},expectedStudentIds:largeIds,drafts:largeDrafts,expectedRevision:3});
 assert.equal(large.rosterCount,1500);
 await api.setDoc(path(admin.db,'class_mark_drafts',id),{...large.data,updatedAt:api.serverTimestamp()});
 const largeStored=(await api.getDocFromServer(path(admin.db,'class_mark_drafts',id))).data();
 await api.setDoc(path(admin.db,'class_mark_draft_reviews',id,'revisions','r4'),{format:'smss-v47-private-class-review-v1',schoolId,draftId:id,draft:largeStored,components,reviewedBy:'admin',reviewedAt:api.serverTimestamp()});
 const largeSaved=await saveReviewedClass({...admin,expectedDraftRevision:4,expectedSaveRevision:2,expectedDraftSnapshot:largeStored});
 assert.equal(largeSaved.saved,1500);
 assert.equal(largeSaved.saveRevision,3);
 assert.equal(largeSaved.publicationAllowed,false);
 const largeRead=await readReviewedClass(viewer);
 assert.equal(largeRead.entries.length,1500);
 assert.equal(largeRead.entries[0].isAbsent,true);
 assert.equal(largeRead.official,false);
 await assertFails(api.setDoc(path(viewer.db,'spark_reviewed_class_saves',id),{schoolId}));
 console.log('PASS 1500-student reviewed class capacity: real candidate Rules, one class Save, Viewer read and write denial; draft bytes='+large.bytes);

}finally{await env.cleanup()}
