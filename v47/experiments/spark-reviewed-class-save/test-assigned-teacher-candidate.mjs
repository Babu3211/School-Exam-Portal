import assert from 'node:assert/strict';
import {teacherInternalCandidateRules} from '../../diagnostics/teacher-internal-candidate-rules.mjs';
import {initializeTestEnvironment,assertFails} from '@firebase/rules-unit-testing';
import * as api from 'firebase/firestore';
import {prepareTeacherClassDraft} from '../../teacher-class-draft.mjs';
import {prepareTeacherInternalSave,finalizeTeacherInternalSave} from '../../teacher-internal-ledger-save.mjs';
import {readReviewedClass,saveReviewedClass} from '../../spark-reviewed-class-save.mjs';
import {prepareCompleteClassDraft} from '../../complete-class-draft-document.mjs';
const projectId='demo-v47-teacher-internal',schoolId='300160003',classId='1',subjectId='nepali',examId='1st',id='1_nepali_1st',settingsId='1_nepali',uid='teacherA';
if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error('Local emulator required');
const env=await initializeTestEnvironment({projectId,firestore:{rules:teacherInternalCandidateRules()}});
const scope={schoolId,classId,subjectId,examId},actor={uid,schoolId,role:'teacher',active:true};
const components=[{key:'th',name:'Theory',fullMarks:40}],settings={...scope,id:settingsId,active:true,components};
const p=(db,...parts)=>api.doc(db,'schools',schoolId,...parts);
const teacherDb=env.authenticatedContext(uid).firestore(),viewerDb=env.authenticatedContext('viewer').firestore(),adminDb=env.authenticatedContext('admin').firestore(),otherDb=env.authenticatedContext('other').firestore();
const args={db:teacherDb,api,actor,auth:{currentUser:{uid}},scope,loadedContext:{rosterVersion:1,components},subjectName:'Nepali'};
const saveSource=async(rev,mark)=>{
 const data=prepareTeacherClassDraft({actor,...scope,settings:{...settings,settingsId},expectedStudentIds:['a','b'],drafts:[{studentId:'a',values:{th:mark}},{studentId:'b',isAbsent:true}],expectedRevision:rev-1}).data;
 await api.setDoc(p(teacherDb,'teacher_mark_drafts',uid,'class_drafts',id),{...data,updatedAt:api.serverTimestamp()});
};
try{
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async c=>{
  const db=c.firestore(),set=(parts,data)=>api.setDoc(p(db,...parts),data);
  await set([],{id:schoolId,active:true,rosterManifestMode:'ready',sparkReviewedClassSavesEnabled:true,sparkAssignedTeacherInternalSaveEnabled:true});
  for(const [u,role] of [[uid,'teacher'],['other','teacher'],['admin','school_admin'],['viewer','viewer']])await set(['members',u],{uid:u,schoolId,role,active:true});
  await set(['teacher_assignments',schoolId+':'+uid+':'+classId+':'+subjectId],{schoolId,uid,classId,subjectId,active:true});
  await set(['subjects',subjectId],{schoolId,class:classId,name:'Nepali',active:true});
  await set(['class_roster_manifests',classId],{schoolId,classId,version:1,ids:['a','b']});
  await set(['mark_settings',settingsId],settings);
 });
 const first=await prepareTeacherInternalSave(args);assert.equal(first.expectedSaveRevision,0);
 await saveSource(1,30);
 const saved=await finalizeTeacherInternalSave({...args,...first,expectedDraftRevision:1});
 assert.equal(saved.schoolInternalSaved,true);assert.equal(saved.saveRevision,1);
 const ledger=p(teacherDb,'spark_reviewed_class_saves',id);
 const firstRecord=(await api.getDocFromServer(ledger)).data();
 for(const [db,u,role] of [[adminDb,'admin','school_admin'],[viewerDb,'viewer','viewer'],[teacherDb,uid,'teacher']]){
  const r=await readReviewedClass({db,api,auth:{currentUser:{uid:u}},actor:{uid:u,schoolId,role,active:true},...scope});
  assert.equal(r.entries[0].values.th,30);assert.equal(r.adminReviewed,false);assert.equal(r.official,false);
 }
 await assertFails(api.setDoc(p(viewerDb,'spark_reviewed_class_saves',id),{...firstRecord,saveRevision:2,savedAt:api.serverTimestamp()}));
 await assertFails(api.setDoc(p(otherDb,'spark_reviewed_class_saves',id),{...firstRecord,savedBy:'other',saveRevision:2,savedAt:api.serverTimestamp()}));
 await assertFails(api.setDoc(p(teacherDb,'marks','forbidden'),{schoolId}));
 await assertFails(api.setDoc(p(teacherDb,'official_marks_pointers','forbidden'),{schoolId}));
 const second=await prepareTeacherInternalSave(args);await saveSource(2,31);
 const updated=await finalizeTeacherInternalSave({...args,...second,expectedDraftRevision:2});assert.equal(updated.saveRevision,2);
 const again=await finalizeTeacherInternalSave({...args,expectedSaveRevision:2,expectedDraftRevision:2});assert.equal(again.saveRevision,2);
 await assert.rejects(finalizeTeacherInternalSave({...args,expectedSaveRevision:1,expectedDraftRevision:2}));
 await env.withSecurityRulesDisabled(c=>api.updateDoc(p(c.firestore(),'teacher_assignments',schoolId+':'+uid+':'+classId+':'+subjectId),{active:false}));
 await assert.rejects(finalizeTeacherInternalSave({...args,expectedSaveRevision:2,expectedDraftRevision:2}));
 console.log('PASS real Firestore emulator teacher ledger create/update/no-op, Admin/Viewer reading, official-write denial, revoked duty and stale revision');
 // Admin and Teacher draft revisions are independent. An exact Admin revision 1
 // must be able to correct a Teacher revision 2 without counter inflation.
 const adminActor={uid:'admin',schoolId,role:'school_admin',active:true};
 const adminArgs={db:adminDb,api,actor:adminActor,auth:{currentUser:{uid:'admin'}},...scope};
 const corrected=prepareCompleteClassDraft({actor:adminActor,...scope,settings:{...settings,settingsId:id},expectedStudentIds:['a','b'],drafts:[{studentId:'a',values:{th:29}},{studentId:'b',isAbsent:true}],expectedRevision:0}).data;
 await api.setDoc(p(adminDb,'class_mark_drafts',id),{...corrected,updatedAt:api.serverTimestamp()});
 const adminStored=(await api.getDocFromServer(p(adminDb,'class_mark_drafts',id))).data();
 await assert.rejects(saveReviewedClass({...adminArgs,expectedDraftRevision:1,expectedSaveRevision:2}),'No immutable review: deny correction');
 await api.setDoc(p(adminDb,'class_mark_draft_reviews',id,'revisions','r1'),{format:'smss-v47-private-class-review-v1',schoolId,draftId:id,draft:adminStored,components,reviewedBy:'admin',reviewedAt:api.serverTimestamp()});
 await assert.rejects(saveReviewedClass({...adminArgs,expectedDraftRevision:1,expectedSaveRevision:1}),'Stale ledger CAS: deny correction');
 const recovery=await saveReviewedClass({...adminArgs,expectedDraftRevision:1,expectedSaveRevision:2});
 assert.equal(recovery.saveRevision,3);
 const adminRead=await readReviewedClass(adminArgs);
 assert.equal(adminRead.adminReviewed,true);
 assert.equal(adminRead.entries[0].values.th,29);
 assert.equal(adminRead.publicationAllowed,false);
 await env.withSecurityRulesDisabled(c=>api.updateDoc(p(c.firestore(),'teacher_assignments',schoolId+':'+uid+':'+classId+':'+subjectId),{active:true}));
 await assert.rejects(prepareTeacherInternalSave(args),'Teacher cannot overwrite corrected Admin ledger');
 const priorTeacher=firstRecord.draft;
 await assertFails(api.setDoc(ledger,{...firstRecord,draft:priorTeacher,saveRevision:4,savedAt:api.serverTimestamp()}));
 console.log('PASS Admin reviewed correction at independent revision 1, stale CAS and missing review denial, Teacher overwrite denial');

}finally{await env.cleanup()}
