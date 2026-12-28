import assert from 'node:assert/strict';
import {initializeTestEnvironment,assertFails} from '@firebase/rules-unit-testing';
import * as api from 'firebase/firestore';
import {tryReadyClassDraftSave} from '../../save-ready-class-draft.mjs';
import {prepareCompleteClassDraft} from '../../complete-class-draft-document.mjs';
import {integratedCandidateRules} from './integrated-candidate-rules.mjs';
import {saveReviewedClass,readReviewedClass} from './class-save.mjs';
import {loadSparkReviewedSaveReport} from './reviewed-save-report.mjs';
const projectId='demo-v47-spark-reviewed-class-save',schoolId='44331122',foreign='44331123',classId='9',subjectId='math',examId='1st',id='9_math_1st';
// The preserved Rules of that time are older than the lists of "who takes the subject", which every Save reads now.
// The read permission is the one of the live Rules; everything else stays as reviewed.
const rulesWithLists=()=>{
 const at='      match /class_roster_manifests/{cls} {',rules=integratedCandidateRules();
 assert.equal(rules.split(at).length,2);
 return rules.replace(at,()=>"      match /elective_roster_manifests/{eid} { allow get: if activeMember(sid) && rosterMode()=='ready'; }\n"+at);
};
const env=await initializeTestEnvironment({projectId,firestore:{rules:rulesWithLists(),host:'127.0.0.1',port:8189}});
const path=(db,...p)=>api.doc(db,'schools',schoolId,...p);
const scope={schoolId,classId,subjectId,examId},actor={uid:'admin',role:'school_admin',active:true,schoolId};
const ids=Array.from({length:70},(_,i)=>'student_'+String(i).padStart(3,'0'));
const components=[{key:'th',name:'Theory',fullMarks:75},{key:'pr',name:'Practical',fullMarks:25}];
const settings={...scope,id,active:true,components},drafts=ids.map((studentId,i)=>i===2?{studentId,isAbsent:true}:{studentId,values:{th:i%76,pr:i%26}});
const argsFor=(uid,role)=>({...scope,api,db:env.authenticatedContext(uid).firestore(),actor:{...actor,uid,role},auth:{currentUser:{uid}}});
const admin=argsFor('admin','school_admin'),teacher=argsFor('teacher','teacher'),viewer=argsFor('viewer','viewer');
const save=rev=>saveReviewedClass({...admin,expectedDraftRevision:rev,expectedSaveRevision:rev-1});
const newDraft=async(rev)=>{
 const next=prepareCompleteClassDraft({...scope,actor,settings:{...settings,settingsId:id},expectedStudentIds:ids,drafts:rev===1?drafts:drafts.map((d,i)=>i===0?{studentId:d.studentId,values:{th:42,pr:19}}:i===2?{studentId:d.studentId,values:{th:10,pr:5}}:d),expectedRevision:rev-1}).data;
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
  await set(['mark_settings',id],settings);
 });
 // Use actual canonical Admin draft and immutable private review write rules.
 // Actual assigned Teacher ready-mode edit path: 70 rows, a single
 // deterministic draft document, 7 precommit + 7 postcommit SDK reads.
 await env.withSecurityRulesDisabled(c=>api.setDoc(path(c.firestore(),'teacher_assignments',schoolId+':teacher:'+classId+':'+subjectId),{schoolId,uid:'teacher',classId,subjectId,active:true}));
 let teacherReads=0,teacherWrites=0,teacherAttempts=0;
 const teacherApi={...api,getDocFromServer:r=>{teacherReads++;return api.getDocFromServer(r)},runTransaction:(db,fn,options)=>{
  assert.equal(options?.maxAttempts,2);
  return api.runTransaction(db,tx=>{teacherAttempts++;return fn({get:r=>{teacherReads++;return tx.get(r)},set:(r,d)=>{teacherWrites++;return tx.set(r,d)}})},options);
 }};
 const teacherSave=(rev,rows)=>tryReadyClassDraftSave({...teacher,api:teacherApi,drafts:rows,expectedRevision:rev,loadedContext:{rosterVersion:1,components},check:()=>{},postCommitError:(_p,e)=>e});
 assert.equal((await teacherSave(0,drafts)).revision,1);
 assert.equal(teacherReads,15);assert.equal(teacherWrites,1);assert.equal(teacherAttempts,1);
 teacherReads=teacherWrites=teacherAttempts=0;
 const edited=drafts.map((d,i)=>i===0?{studentId:d.studentId,values:{th:55,pr:20}}:d);
 assert.equal((await teacherSave(1,edited)).revision,2);
 assert.equal(teacherReads,15);assert.equal(teacherWrites,1);assert.equal(teacherAttempts,1);
 const teacherStored=(await api.getDocFromServer(path(teacher.db,'teacher_mark_drafts','teacher','class_drafts',id))).data();
 assert.equal(teacherStored.revision,2);assert.equal(teacherStored.entries.length,70);assert.deepEqual(teacherStored.entries[0].values,{th:55,pr:20});
 await assert.rejects(teacherSave(1,drafts));
 teacherReads=teacherWrites=teacherAttempts=0;
 const unchangedDraft=await teacherSave(2,edited);
 assert.equal(unchangedDraft.revision,2);assert.equal(unchangedDraft.unchanged,true);
 assert.equal(teacherReads,15);assert.equal(teacherWrites,0);assert.equal(teacherAttempts,1);
 const afterNoop=(await api.getDocFromServer(path(teacher.db,'teacher_mark_drafts','teacher','class_drafts',id))).data();
 assert.equal(afterNoop.revision,2);assert.ok(afterNoop.updatedAt.isEqual(teacherStored.updatedAt));
 await schoolPatch({academicWriteFrozen:true});
 await assert.rejects(teacherSave(2,edited));
 await schoolPatch({academicWriteFrozen:false});
 console.log('PASS identical Teacher Draft repeat Save: unchanged revision and timestamp, 15 SDK reads, zero SDK writes; frozen school denied');
 console.log('PASS assigned Teacher 70-student initial and edited Draft: 15 SDK reads, 1 write per save, same document, stale revision denied; Rules reads excluded');
 await newDraft(1);
 await assert.rejects(save(1));
 await assertFails(api.updateDoc(path(admin.db),{sparkReviewedClassSavesEnabled:true}));
 await schoolPatch({sparkReviewedClassSavesEnabled:true});
 assert.equal((await save(1)).saved,70);
 for(const role of [admin,teacher,viewer]){
  const read=await readReviewedClass(role);assert.equal(read.entries.length,70);assert.equal(read.entries[2].isAbsent,true);assert.equal(read.official,false);
 }
 const reportArgs={...viewer,classNo:classId,term:examId,assertCurrent:()=>{},configuredMarks:true};
 const report=await loadSparkReviewedSaveReport(reportArgs);assert.equal(report.reviewedSavePreview,true);assert.equal(report.official,false);assert.equal(report.rosterCount,70);assert.equal(report.ledgerTableFor('number').rows.length,70);assert.equal(report.ledgerTableFor('number').rows[2][3],'Abs');// three identity columns, then the subject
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
 // Same students, later roster version: Admin still reads the saved marks; Rules keep Viewer out until the next Save.
 assert.equal((await readReviewedClass(admin)).entries.length,70);
 assert.equal((await loadSparkReviewedSaveReport({...reportArgs,...admin})).rosterCount,70);
 await assert.rejects(readReviewedClass(viewer));
 await assert.rejects(loadSparkReviewedSaveReport(reportArgs));
 // A student who joined or left later: the saved marks of the present students stay open.
 for(const [roster,kept,missing] of [[{version:3,ids:[...ids,'extra_student']},70,1],[{version:3,ids:ids.slice(1)},69,0],[{version:3,ids:[...ids.slice(1),'extra_student']},69,1]]){
  await env.withSecurityRulesDisabled(c=>api.updateDoc(path(c.firestore(),'class_roster_manifests',classId),roster));
  const read=await readReviewedClass(admin);assert.equal(read.entries.length,kept);assert.equal(read.missingStudentIds.length,missing);assert.ok(read.entries.every(r=>roster.ids.includes(r.studentId)));
 }
 // A save newer than the roster is still refused.
 await env.withSecurityRulesDisabled(c=>api.updateDoc(path(c.firestore(),'class_roster_manifests',classId),{version:0,ids}));
 await assert.rejects(readReviewedClass(admin));
 await env.withSecurityRulesDisabled(c=>api.updateDoc(path(c.firestore(),'class_roster_manifests',classId),{version:2,ids}));
 // Admin can obtain stale prior revision and atomically refresh it against
 // the new roster/current private review. No per-student writes.
 let clientReads=0,clientWrites=0,attempts=0;
 const countedApi={...api,runTransaction:(db,fn,opts)=>api.runTransaction(db,tx=>{attempts++;return fn({get:r=>{clientReads++;return tx.get(r)},set:(r,v)=>{clientWrites++;return tx.set(r,v)}})},opts)};
 const updated=await saveReviewedClass({...admin,api:countedApi,expectedDraftRevision:2,expectedSaveRevision:1});
 assert.equal(updated.saveRevision,2);
 // 8 reads: school, member, manifest, settings, Draft, prior Save, review and the class subject (elective-aware Save).
 assert.equal(attempts,1);assert.equal(clientReads,9);assert.equal(clientWrites,1);
 const afterEdit=await readReviewedClass(viewer);
 assert.equal(afterEdit.entries.length,70);
 assert.deepEqual(afterEdit.entries[0].values,{th:42,pr:19});
 assert.equal(afterEdit.entries[2].isAbsent,false);
 assert.deepEqual(afterEdit.entries[2].values,{th:10,pr:5});
 const storedAfter=(await api.getDoc(path(admin.db,'spark_reviewed_class_saves',id))).data();
 assert.equal(storedAfter.saveRevision,2);assert.equal(storedAfter.draft.entries.length,70);
 await assert.rejects(saveReviewedClass({...admin,expectedDraftRevision:2,expectedSaveRevision:1}));
 assert.equal((await api.getDoc(path(admin.db,'spark_reviewed_class_saves',id))).data().saveRevision,2);
 console.log('PASS edited marks replace same class document; absent correction; stale save rejected; 9 SDK reads and 1 SDK write, excluding Rules dependent reads');
 assert.equal((await loadSparkReviewedSaveReport(reportArgs)).rosterCount,70);
 await env.withSecurityRulesDisabled(c=>api.updateDoc(path(c.firestore(),'subjects',subjectId),{name:'Optional II Mathematics'}));
 await assert.rejects(readReviewedClass(viewer));
 await newDraft(3);
 await assert.rejects(save(3));
 await env.withSecurityRulesDisabled(c=>api.updateDoc(path(c.firestore(),'subjects',subjectId),{name:'Mathematics'}));
 await schoolPatch({sparkReviewedClassSavesEnabled:false});
 await assert.rejects(readReviewedClass(admin));
 await assert.rejects(readReviewedClass(viewer));
 console.log('PASS actual V47 Rules candidate: real Admin draft/review writes, atomic 70-student Save, gated rollout, stale refresh, freeze and tenant/role guards');
 // Read-only configured-mark preparation supports up to 1,500 rows; Firestore Save is capped at the 100-student class limit.
 const overIds=Array.from({length:101},(_,i)=>'over_'+String(i+1).padStart(3,'0'));
 const overDrafts=overIds.map(studentId=>({studentId,values:{th:10,pr:5}}));
 const prepareReadOnly=studentIds=>prepareCompleteClassDraft({...scope,actor,settings:{...settings,settingsId:id},expectedStudentIds:studentIds,drafts:studentIds.map(studentId=>({studentId,values:{th:10,pr:5}})),expectedRevision:3});
 assert.equal(prepareReadOnly(overIds).rosterCount,101);
 const maxReadOnlyIds=Array.from({length:1500},(_,i)=>'max_'+String(i+1).padStart(4,'0'));
 assert.equal(prepareReadOnly(maxReadOnlyIds).rosterCount,1500);
 const tooManyIds=Array.from({length:1501},(_,i)=>'too_many_'+String(i+1).padStart(4,'0'));
 assert.throws(()=>prepareReadOnly(tooManyIds),/Complete authoritative class roster required/);
 await env.withSecurityRulesDisabled(async c=>{
  const db=c.firestore();
  await api.updateDoc(path(db),{sparkReviewedClassSavesEnabled:true});
  await api.setDoc(path(db,'class_roster_manifests',classId),{schoolId,classId,version:3,ids:overIds});
 });
 await assert.rejects(saveReviewedClass({...admin,expectedDraftRevision:1,expectedSaveRevision:0}),/Verified roster required/);
 await assertFails(api.setDoc(path(viewer.db,'spark_reviewed_class_saves',id),{schoolId}));
 console.log('PASS 100-student reviewed class cap: 70 accepted; 101 rejected before save; Viewer write denied');

}finally{await env.cleanup()}
