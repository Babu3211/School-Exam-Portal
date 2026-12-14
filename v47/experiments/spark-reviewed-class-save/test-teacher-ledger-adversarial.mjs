import assert from 'node:assert/strict';
import {teacherInternalCandidateRules} from '../../diagnostics/teacher-internal-candidate-rules.mjs';
import {initializeTestEnvironment,assertFails} from '@firebase/rules-unit-testing';
import * as api from 'firebase/firestore';
import {prepareTeacherClassDraft} from '../../teacher-class-draft.mjs';
import {prepareTeacherInternalSave,finalizeTeacherInternalSave} from '../../teacher-internal-ledger-save.mjs';
import {readReviewedClass,saveReviewedClass} from '../../spark-reviewed-class-save.mjs';
import {prepareCompleteClassDraft} from '../../complete-class-draft-document.mjs';
const projectId='demo-v47-teacher-internal',schoolId='300160003',classId='1',subjectId='nepali',examId='1st',id='1_nepali_1st',uid='teacherA';
if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error('Local emulator required');
const env=await initializeTestEnvironment({projectId,firestore:{rules:teacherInternalCandidateRules()}});
const scope={schoolId,classId,subjectId,examId},actor={uid,schoolId,role:'teacher',active:true};
const components=[{key:'th',name:'Theory',fullMarks:40}],settings={...scope,id,active:true,components};
const p=(db,...parts)=>api.doc(db,'schools',schoolId,...parts);
const teacherDb=env.authenticatedContext(uid).firestore(),viewerDb=env.authenticatedContext('viewer').firestore(),adminDb=env.authenticatedContext('admin').firestore(),otherDb=env.authenticatedContext('other').firestore();
const args={db:teacherDb,api,actor,auth:{currentUser:{uid}},scope,loadedContext:{rosterVersion:1,components},subjectName:'Nepali'};
const saveSource=async(rev,mark)=>{
 const data=prepareTeacherClassDraft({actor,...scope,settings:{...settings,settingsId:id},expectedStudentIds:['a','b'],drafts:[{studentId:'a',values:{th:mark}},{studentId:'b',isAbsent:true}],expectedRevision:rev-1}).data;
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
  await set(['mark_settings',id],settings);
 });
 const first=await prepareTeacherInternalSave(args);assert.equal(first.expectedSaveRevision,0);
 await saveSource(1,30);
 await finalizeTeacherInternalSave({...args,...first,expectedDraftRevision:1});
 const ledger=p(teacherDb,'spark_reviewed_class_saves',id),source=p(teacherDb,'teacher_mark_drafts',uid,'class_drafts',id);
 const original=(await api.getDocFromServer(ledger)).data();
 const valid=prepareTeacherClassDraft({actor,...scope,settings:{...settings,settingsId:id},expectedStudentIds:['a','b'],drafts:[{studentId:'a',values:{th:31}},{studentId:'b',isAbsent:true}],expectedRevision:1}).data;
 const attacks=[
  ['foreign roster ID',entries=>{entries[0].studentId='not-in-roster'}],
  ['duplicate roster ID',entries=>{entries[0].studentId=entries[1].studentId}],
  ['over maximum',entries=>{entries[0].values.th=41;entries[0].totalObtained=41}],
  ['incorrect total',entries=>{entries[0].totalObtained=999}],
  ['unexpected component',entries=>{entries[0].values.extra=1}],
  ['absent with marks',entries=>{entries[1].values={th:20};entries[1].totalObtained=20}]
 ];
 const failures=[];
 for(const [label,mutate] of attacks){
  await env.withSecurityRulesDisabled(async c=>{
   const db=c.firestore();
   await api.setDoc(p(db,'spark_reviewed_class_saves',id),original);
   await api.setDoc(p(db,'teacher_mark_drafts',uid,'class_drafts',id),original.draft);
  });
  const entries=structuredClone(valid.entries);mutate(entries);
  // A teacher can use the Firebase SDK without the Portal's client validation.
  try{await api.setDoc(source,{...valid,entries,updatedAt:api.serverTimestamp()});}
  catch(e){if(e.code==='permission-denied'){console.log('PASS source denied: '+label);continue}throw e}
  const stored=(await api.getDocFromServer(source)).data();
  const result={...original,draft:stored,saveRevision:2,savedAt:api.serverTimestamp()};
  try{await api.setDoc(ledger,result);}
  catch(e){if(e.code==='permission-denied'){console.log('PASS ledger denied: '+label);continue}throw e}
  await assert.rejects(readReviewedClass({db:adminDb,api,auth:{currentUser:{uid:'admin'}},actor:{uid:'admin',schoolId,role:'school_admin',active:true},...scope}));
  failures.push(label);console.error('BLOCKED unsafe ledger write accepted: '+label);
 }
 assert.deepEqual(failures,[],'Candidate activation prohibited: raw assigned Teacher writes must reject every malformed roster/mark record; reader rejection alone is insufficient');
 console.log('PASS Teacher ledger integrity at write boundary');
}finally{await env.cleanup()}
