import assert from 'node:assert/strict';
import {teacherInternalCandidateRules} from '../../diagnostics/teacher-internal-candidate-rules.mjs';
import {initializeTestEnvironment,assertFails} from '@firebase/rules-unit-testing';
import * as api from 'firebase/firestore';
import {prepareTeacherClassDraft} from '../../teacher-class-draft.mjs';
const projectId='demo-v47-teacher-internal',schoolId='300160003',classId='1',subjectId='nepali',examId='1st',id='1_nepali_1st',uid='teacherA';
if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error('Local emulator required');
const env=await initializeTestEnvironment({projectId,firestore:{rules:teacherInternalCandidateRules()}});
const scope={schoolId,classId,subjectId,examId},actor={uid,schoolId,role:'teacher',active:true};
const components=[{key:'th',name:'Theory',fullMarks:40}],settings={...scope,id,active:true,components};
const p=(db,...parts)=>api.doc(db,'schools',schoolId,...parts);
const teacher=env.authenticatedContext(uid).firestore(),admin=env.authenticatedContext('admin').firestore();
try{
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async c=>{
  const db=c.firestore(),set=(parts,data)=>api.setDoc(p(db,...parts),data);
  await set([],{id:schoolId,active:true,rosterManifestMode:'ready',sparkReviewedClassSavesEnabled:true});
  for(const [u,role] of [[uid,'teacher'],['admin','school_admin']])await set(['members',u],{uid:u,schoolId,role,active:true});
  await set(['teacher_assignments',schoolId+':'+uid+':'+classId+':'+subjectId],{schoolId,uid,classId,subjectId,active:true});
  await set(['subjects',subjectId],{schoolId,class:classId,name:'Nepali',active:true});
  await set(['class_roster_manifests',classId],{schoolId,classId,version:1,ids:['a','b']});
  await set(['mark_settings',id],settings);
 });
 // A valid teacher save is only a private draft; no shared reviewed record.
 const draft=prepareTeacherClassDraft({actor,...scope,settings:{...settings,settingsId:id},expectedStudentIds:['a','b'],drafts:[{studentId:'a',values:{th:30}},{studentId:'b',isAbsent:true}],expectedRevision:0}).data;
 const source=p(teacher,'teacher_mark_drafts',uid,'class_drafts',id);
 await api.setDoc(source,{...draft,updatedAt:api.serverTimestamp()});
 assert.equal((await api.getDoc(source)).exists(),true);
 const ledger=p(teacher,'spark_reviewed_class_saves',id);
 const attacks=[
  ['foreign roster ID',{studentId:'not-in-roster'}],
  ['duplicate roster ID',{studentId:'a'}],
  ['over maximum',{values:{th:41},totalObtained:41}],
  ['incorrect total',{totalObtained:999}],
  ['unexpected component',{values:{th:30,extra:1}}],
  ['absent with marks',{isAbsent:true,values:{th:20},totalObtained:20}]
 ];
 for(const [label,patch] of attacks){
  await assertFails(api.setDoc(ledger,{format:'smss-v47-spark-reviewed-class-save-v1',schoolId,classId,subjectId,examId,rosterVersion:1,saveRevision:1,savedBy:uid,savedAt:api.serverTimestamp(),draft:{...draft,entries:[{studentId:'a',isAbsent:false,values:{th:30},totalObtained:30},{studentId:'b',isAbsent:true,values:null,totalObtained:0}],...patch},components}));
  console.log('PASS Teacher denied shared-ledger write: '+label);
 }
 await assertFails(api.setDoc(p(teacher,'marks','forbidden'),{schoolId}));
 await assertFails(api.getDoc(ledger));
 console.log('PASS Teacher private draft isolation; shared reviewed ledger and official marks remain Admin/server-only');
}finally{await env.cleanup()}
