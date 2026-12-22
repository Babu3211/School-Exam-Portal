import assert from 'node:assert/strict';
import {initializeTestEnvironment,assertFails} from '@firebase/rules-unit-testing';
import * as api from 'firebase/firestore';
import {readFileSync as __r} from "node:fs";const teacherInternalCandidateRules=()=>__r(new URL("../../firestore.rules",import.meta.url),"utf8");
import {saveTeacherMarksToMainLedger} from '../../teacher-direct-main-ledger-save.mjs';
import {readReviewedClass,saveReviewedClass} from '../../spark-reviewed-class-save.mjs';
import {prepareCompleteClassDraft} from '../../complete-class-draft-document.mjs';
// Verify the first-save transaction rechecks the same server-confirmed school and roster snapshot before writing.
// The unassigned Teacher must not read another Teacher's class record.
const projectId='demo-v47-teacher-internal',schoolId='300160003',classId='1',subjectId='nepali',examId='1st',id='1_nepali_1st';
if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error('Local emulator required');
const env=await initializeTestEnvironment({projectId,firestore:{rules:teacherInternalCandidateRules()}});
const scope={schoolId,classId,subjectId,examId},components=[{key:'th',name:'Theory',fullMarks:40}],settings={...scope,id,active:true,components};
const p=(db,...parts)=>api.doc(db,'schools',schoolId,...parts);
const teacherDb=env.authenticatedContext('teacherA').firestore(),adminDb=env.authenticatedContext('admin').firestore(),viewerDb=env.authenticatedContext('viewer').firestore(),otherDb=env.authenticatedContext('other').firestore();
const actor={uid:'teacherA',schoolId,role:'teacher',active:true},auth={currentUser:{uid:'teacherA'}};
const args={db:teacherDb,api,auth,actor,...scope,loadedContext:{rosterVersion:1,components}};
const drafts=mark=>[{studentId:'a',values:{th:mark}},{studentId:'b',isAbsent:true}];
const save=(expectedSaveRevision,mark)=>saveTeacherMarksToMainLedger({...args,drafts:drafts(mark),expectedSaveRevision});
let stage='clear and seed';
try{
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async c=>{
  const db=c.firestore(),set=(parts,data)=>api.setDoc(p(db,...parts),data);
  await set([],{id:schoolId,active:true,rosterManifestMode:'ready',sparkReviewedClassSavesEnabled:true,sparkAssignedTeacherInternalSaveEnabled:true,academicWriteFrozen:false});
  for(const [uid,role] of [['teacherA','teacher'],['other','teacher'],['admin','school_admin'],['viewer','viewer']])await set(['members',uid],{uid,schoolId,role,active:true});
  await set(['teacher_assignments',schoolId+':teacherA:'+classId+':'+subjectId],{schoolId,uid:'teacherA',classId,subjectId,active:true});
  await set(['subjects',subjectId],{schoolId,class:classId,name:'Nepali',active:true});
  await set(['class_roster_manifests',classId],{schoolId,classId,version:1,ids:['a','b']});
  await set(['mark_settings',id],settings);
 });
 stage='first Teacher save';
 const first=await save(0,30);
 assert.equal(first.mainLedgerSaved,true);assert.equal(first.saveRevision,1);assert.equal(first.publicationAllowed,false);assert.equal(first.official,false);
 stage='read back first Teacher save';
 const ledger=p(teacherDb,'spark_reviewed_class_saves',id);
 let stored=(await api.getDocFromServer(ledger)).data();
 assert.equal(stored.draft.format,'smss-v47-teacher-main-ledger-draft-v2');assert.equal(stored.draft.entries.a.values.th,30);
 stage='forged or incomplete roster IDs are rejected by Firestore Rules';
 const forged={...stored,saveRevision:2,savedAt:api.serverTimestamp(),draft:{...stored.draft,revision:2,updatedAt:api.serverTimestamp(),entries:{...stored.draft.entries,intruder:stored.draft.entries.a}}};
 delete forged.draft.entries.a;
 await assertFails(api.updateDoc(ledger,forged));
 const incomplete={...stored,saveRevision:2,savedAt:api.serverTimestamp(),draft:{...stored.draft,revision:2,updatedAt:api.serverTimestamp(),entries:{a:stored.draft.entries.a}}};
 await assertFails(api.updateDoc(ledger,incomplete));
 assert.equal((await api.getDocFromServer(ledger)).data().saveRevision,1);
 await env.withSecurityRulesDisabled(async c=>assert.equal((await api.getDoc(p(c.firestore(),'teacher_mark_drafts','teacherA','class_drafts',id))).exists(),false));
 stage='shared reads and unauthorized access';
 for(const [db,uid,role] of [[adminDb,'admin','school_admin'],[viewerDb,'viewer','viewer'],[teacherDb,'teacherA','teacher']]){
  const read=await readReviewedClass({db,api,auth:{currentUser:{uid}},actor:{uid,schoolId,role,active:true},...scope});
  assert.equal(read.entries[0].values.th,30);assert.equal(read.adminReviewed,false);assert.equal(read.official,false);assert.equal(read.publicationAllowed,false);
 }
 await assertFails(api.getDoc(p(otherDb,'spark_reviewed_class_saves',id)));
 await assertFails(api.setDoc(p(otherDb,'spark_reviewed_class_saves',id),{...stored,savedBy:'other',saveRevision:2,savedAt:api.serverTimestamp()}));
 await assertFails(api.setDoc(p(viewerDb,'spark_reviewed_class_saves',id),{...stored,saveRevision:2,savedAt:api.serverTimestamp()}));
 await assertFails(api.setDoc(p(teacherDb,'marks','forbidden'),{schoolId}));
 await assertFails(api.setDoc(p(teacherDb,'official_marks_pointers','forbidden'),{schoolId}));
 stage='second Teacher save and stale CAS';
 const beforeSecond=(await api.getDocFromServer(ledger)).data();
 assert.equal(beforeSecond.savedBy,'teacherA');
 assert.equal(beforeSecond.draft.updatedBy,'teacherA');
 assert.equal(beforeSecond.draft.format,'smss-v47-teacher-main-ledger-draft-v2');
 assert.equal(beforeSecond.saveRevision,1);
 assert.equal(beforeSecond.draft.revision,1);
 assert.deepEqual(Object.keys(beforeSecond.draft.entries).sort(),['a','b']);
 console.log('PASS pre-update Main Ledger identity, format, revisions and exact roster map keys');
 const second=await save(1,31);
 assert.equal(second.saveRevision,2);
 stored=(await api.getDocFromServer(ledger)).data();
 assert.equal(stored.draft.entries.a.values.th,31);
 await assert.rejects(save(1,32));
 assert.equal((await api.getDocFromServer(ledger)).data().draft.entries.a.values.th,31);
 stage='assignment revocation';
 await env.withSecurityRulesDisabled(c=>api.updateDoc(p(c.firestore(),'teacher_assignments',schoolId+':teacherA:'+classId+':'+subjectId),{active:false}));
 await assert.rejects(save(2,32));
 stage='Admin correction of shared ledger';
 const adminActor={uid:'admin',schoolId,role:'school_admin',active:true};
 const adminDraft=prepareCompleteClassDraft({actor:adminActor,...scope,settings:{...settings,settingsId:id},expectedStudentIds:['a','b'],drafts:[{studentId:'a',values:{th:29}},{studentId:'b',isAbsent:true}],expectedRevision:0}).data;
 await api.setDoc(p(adminDb,'class_mark_drafts',id),{...adminDraft,updatedAt:api.serverTimestamp()});
 for(const revision of [1,2]){
  const next=prepareCompleteClassDraft({actor:adminActor,...scope,settings:{...settings,settingsId:id},expectedStudentIds:['a','b'],drafts:[{studentId:'a',values:{th:29}},{studentId:'b',isAbsent:true}],expectedRevision:revision}).data;
  await api.updateDoc(p(adminDb,'class_mark_drafts',id),{...next,updatedAt:api.serverTimestamp()});
 }
 const reviewDraft=(await api.getDocFromServer(p(adminDb,'class_mark_drafts',id))).data();
 await api.setDoc(p(adminDb,'class_mark_draft_reviews',id,'revisions','r3'),{format:'smss-v47-private-class-review-v1',schoolId,draftId:id,draft:reviewDraft,components,reviewedBy:'admin',reviewedAt:api.serverTimestamp()});
 const corrected=await saveReviewedClass({db:adminDb,api,auth:{currentUser:{uid:'admin'}},actor:adminActor,...scope,expectedDraftRevision:3,expectedSaveRevision:2});
 assert.equal(corrected.saveRevision,3);assert.equal(corrected.publicationAllowed,false);
 const afterAdmin=await readReviewedClass({db:adminDb,api,auth:{currentUser:{uid:'admin'}},actor:adminActor,...scope});
 assert.equal(afterAdmin.entries[0].values.th,29);assert.equal(afterAdmin.adminReviewed,true);assert.equal(afterAdmin.official,false);
 stage='revoked Teacher cannot correct after Admin save';
 // The assignment is still revoked from the earlier stage: must stay denied.
 await assert.rejects(save(3,28));
 assert.equal((await api.getDocFromServer(p(adminDb,'spark_reviewed_class_saves',id))).data().saveRevision,3);
 stage='assigned Teacher correction after Admin save (shared ledger until Term lock)';
 // Re-activate the assignment (the earlier gap was this test never restoring it).
 await env.withSecurityRulesDisabled(c=>api.updateDoc(p(c.firestore(),'teacher_assignments',schoolId+':teacherA:'+classId+':'+subjectId),{active:true}));
 const teacherAfterAdmin=await save(3,28);
 assert.equal(teacherAfterAdmin.saveRevision,4);assert.equal(teacherAfterAdmin.publicationAllowed,false);
 const afterTeacher=await readReviewedClass({db:adminDb,api,auth:{currentUser:{uid:'admin'}},actor:adminActor,...scope});
 assert.equal(afterTeacher.entries[0].values.th,28);assert.equal(afterTeacher.adminReviewed,false);assert.equal(afterTeacher.official,false);
 console.log('PASS assigned Teacher corrects a subject last saved by Admin; revoked Teacher stays denied');
 stage='Term lock blocks Teacher correction';
 await env.withSecurityRulesDisabled(c=>api.updateDoc(p(c.firestore()),{academicWriteFrozen:true}));
 await assert.rejects(save(4,27));
 assert.equal((await api.getDocFromServer(p(adminDb,'spark_reviewed_class_saves',id))).data().draft.entries.a.values.th,28);
 await env.withSecurityRulesDisabled(c=>api.updateDoc(p(c.firestore()),{academicWriteFrozen:false}));
 stage='100-student Teacher Main Ledger save and readback';
 const largeClassId='2',largeSubjectId='nepali2',largeId='2_nepali2_1st';
 const largeStudentIds=Array.from({length:100},(_,i)=>'s'+String(i+1).padStart(4,'0'));
 const largeScope={schoolId,classId:largeClassId,subjectId:largeSubjectId,examId};
 const largeSettings={...largeScope,id:largeId,active:true,components};
 await env.withSecurityRulesDisabled(async c=>{
  const db=c.firestore(),set=(parts,data)=>api.setDoc(p(db,...parts),data);
  await set(['teacher_assignments',schoolId+':teacherA:'+largeClassId+':'+largeSubjectId],{schoolId,uid:'teacherA',classId:largeClassId,subjectId:largeSubjectId,active:true});
  await set(['subjects',largeSubjectId],{schoolId,class:largeClassId,name:'Nepali',active:true});
  await set(['class_roster_manifests',largeClassId],{schoolId,classId:largeClassId,version:1,ids:largeStudentIds});
  await set(['mark_settings',largeId],largeSettings);
 });
 const large=await saveTeacherMarksToMainLedger({
  db:teacherDb,api,auth,actor,...largeScope,loadedContext:{rosterVersion:1,components},
  expectedSaveRevision:0,
  drafts:largeStudentIds.map((studentId,index)=>index===99?{studentId,isAbsent:true}:{studentId,values:{th:30}})
 });
 assert.equal(large.mainLedgerSaved,true);
 assert.equal(large.rosterCount,100);
 const largeLedger=p(teacherDb,'spark_reviewed_class_saves',largeId);
 const largeStored=(await api.getDocFromServer(largeLedger)).data();
 assert.equal(largeStored.draft.rosterCount,100);
 assert.equal(Object.keys(largeStored.draft.entries).length,100);
 assert.equal(largeStored.draft.entries.s0100.isAbsent,true);
 const largeRead=await readReviewedClass({db:teacherDb,api,auth,actor,...largeScope});
 assert.equal(largeRead.rosterCount,100);
 assert.equal(largeRead.publicationAllowed,false);
 console.log('PASS 100-student Teacher Main Ledger Save, exact roster readback and non-publication guard');
 stage='100-student Admin Draft, review and shared Ledger save';
 const adminLargeClassId='3',adminLargeSubjectId='nepali3',adminLargeId='3_nepali3_1st';
 const adminLargeStudentIds=Array.from({length:100},(_,i)=>'a'+String(i+1).padStart(4,'0'));
 const adminLargeScope={schoolId,classId:adminLargeClassId,subjectId:adminLargeSubjectId,examId};
 const adminLargeSettings={...adminLargeScope,id:adminLargeId,active:true,components};
 await env.withSecurityRulesDisabled(async c=>{
  const db=c.firestore(),set=(parts,data)=>api.setDoc(p(db,...parts),data);
  await set(['subjects',adminLargeSubjectId],{schoolId,class:adminLargeClassId,name:'Nepali',active:true});
  await set(['class_roster_manifests',adminLargeClassId],{schoolId,classId:adminLargeClassId,version:1,ids:adminLargeStudentIds});
  await set(['mark_settings',adminLargeId],adminLargeSettings);
 });
 const adminLargeDraft=prepareCompleteClassDraft({
  actor:adminActor,...adminLargeScope,settings:{...adminLargeSettings,settingsId:adminLargeId},
  expectedStudentIds:adminLargeStudentIds,
  drafts:adminLargeStudentIds.map((studentId,index)=>index===99?{studentId,isAbsent:true}:{studentId,values:{th:30}}),
  expectedRevision:0
 }).data;
 await api.setDoc(p(adminDb,'class_mark_drafts',adminLargeId),{...adminLargeDraft,updatedAt:api.serverTimestamp()});
 const adminLargeStored=(await api.getDocFromServer(p(adminDb,'class_mark_drafts',adminLargeId))).data();
 await api.setDoc(p(adminDb,'class_mark_draft_reviews',adminLargeId,'revisions','r1'),{
  format:'smss-v47-private-class-review-v1',schoolId,draftId:adminLargeId,
  draft:adminLargeStored,components,reviewedBy:'admin',reviewedAt:api.serverTimestamp()
 });
 const adminLargeSaved=await saveReviewedClass({
  db:adminDb,api,auth:{currentUser:{uid:'admin'}},actor:adminActor,...adminLargeScope,
  expectedDraftRevision:1,expectedSaveRevision:0
 });
 assert.equal(adminLargeSaved.saveRevision,1);
 assert.equal(adminLargeSaved.publicationAllowed,false);
 const adminLargeRead=await readReviewedClass({db:adminDb,api,auth:{currentUser:{uid:'admin'}},actor:adminActor,...adminLargeScope});
 assert.equal(adminLargeRead.rosterCount,100);
 assert.equal(adminLargeRead.adminReviewed,true);
 assert.equal(adminLargeRead.official,false);
 assert.equal(adminLargeRead.publicationAllowed,false);
 console.log('PASS 100-student Admin Draft, immutable review, shared Ledger save and non-publication guard');
 stage='school write freeze';
 await env.withSecurityRulesDisabled(c=>api.updateDoc(p(c.firestore()),{academicWriteFrozen:true}));
 await assert.rejects(save(4,32));
 console.log('PASS exact roster-key enforcement, Teacher direct Save/Edit, Admin correction of same ledger record, Admin/Viewer shared read, no private Teacher Draft, stale CAS, assignment revocation, freeze and no public-result write');
 stage='71 and 100 student assigned Teacher Main Ledger';
 const teacherLargeClassId='2',teacherLargeSubjectId='nepali',teacherLargeId='2_nepali_1st';
 const teacherLargeScope={schoolId,classId:teacherLargeClassId,subjectId:teacherLargeSubjectId,examId};
 const teacherLargeSettings={...teacherLargeScope,id:teacherLargeId,active:true,components};
 const teacherIds71=Array.from({length:71},(_,i)=>'student_'+String(i+1).padStart(4,'0'));
 await env.withSecurityRulesDisabled(async c=>{
  const db=c.firestore(),set=(parts,data)=>api.setDoc(p(db,...parts),data);
  await set(['teacher_assignments',schoolId+':teacherA:'+teacherLargeClassId+':'+teacherLargeSubjectId],{schoolId,uid:'teacherA',classId:teacherLargeClassId,subjectId:teacherLargeSubjectId,active:true});
  await set(['subjects',teacherLargeSubjectId],{schoolId,class:teacherLargeClassId,name:'Nepali',active:true});
  await set(['class_roster_manifests',teacherLargeClassId],{schoolId,classId:teacherLargeClassId,version:1,ids:teacherIds71});
  await set(['mark_settings',teacherLargeId],teacherLargeSettings);
  await api.updateDoc(p(db),{academicWriteFrozen:false});
 });
 const makeTeacherRows=ids=>ids.map(studentId=>({studentId,values:{th:20}}));
 const teacherLargeArgs={...args,...teacherLargeScope,loadedContext:{rosterVersion:1,components}};
 const firstTeacherLarge=await saveTeacherMarksToMainLedger({...teacherLargeArgs,drafts:makeTeacherRows(teacherIds71),expectedSaveRevision:0});
 assert.equal(firstTeacherLarge.mainLedgerSaved,true);assert.equal(firstTeacherLarge.rosterCount,71);
 const teacherLargeLedger=p(teacherDb,'spark_reviewed_class_saves',teacherLargeId);
 let teacherLargeStored=(await api.getDocFromServer(teacherLargeLedger)).data();
 assert.equal(Object.keys(teacherLargeStored.draft.entries).length,71);
 const teacherIds100=Array.from({length:100},(_,i)=>'student_'+String(i+1).padStart(4,'0'));
 await env.withSecurityRulesDisabled(c=>api.updateDoc(p(c.firestore(),'class_roster_manifests',teacherLargeClassId),{version:2,ids:teacherIds100}));
 const secondTeacherLarge=await saveTeacherMarksToMainLedger({...teacherLargeArgs,loadedContext:{rosterVersion:2,components},drafts:makeTeacherRows(teacherIds100),expectedSaveRevision:1});
 assert.equal(secondTeacherLarge.mainLedgerSaved,true);assert.equal(secondTeacherLarge.saveRevision,2);assert.equal(secondTeacherLarge.rosterCount,100);
 teacherLargeStored=(await api.getDocFromServer(teacherLargeLedger)).data();
 assert.equal(Object.keys(teacherLargeStored.draft.entries).length,100);
 assert.equal(teacherLargeStored.draft.rosterCount,100);
 assert.equal(teacherLargeStored.rosterVersion,2);
 console.log('PASS assigned Teacher Main Ledger first Save at 71 students and atomic revision update at 100 students; exact roster keys and read-back verified');
}catch(error){console.error('FAILED STAGE:',stage,error);throw error}finally{await env.cleanup()}
