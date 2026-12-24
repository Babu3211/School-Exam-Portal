import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertFails} from '@firebase/rules-unit-testing';
import * as api from 'firebase/firestore';
import {prepareCompleteClassDraft} from '../../complete-class-draft-document.mjs';
import {saveReviewedClass,readReviewedClass} from './class-save.mjs';
// The reviewed-save candidate enforces the 100-student class limit and three configured terms.
const projectId='demo-v47-spark-reviewed-class-save',schoolId='44331122',classId='9',subjectId='math',examId='1st',id='9_math_1st';
const env=await initializeTestEnvironment({projectId,firestore:{rules:readFileSync(new URL('./firestore.rules',import.meta.url),'utf8'),host:'127.0.0.1',port:8189}});
const path=(db,...p)=>api.doc(db,'schools',schoolId,...p);
const actor={uid:'admin',role:'school_admin',active:true,schoolId};
const scope={schoolId,classId,subjectId,examId},settings={...scope,id,active:true,components:[{key:'th',name:'Theory',fullMarks:75},{key:'pr',name:'Practical',fullMarks:25}]};
const ids=Array.from({length:70},(_,i)=>'student_'+String(i).padStart(3,'0'));
const drafts=ids.map((studentId,i)=>i===2?{studentId,isAbsent:true}:{studentId,values:{th:i%76,pr:i%26}});
let stored;
try{
 await env.withSecurityRulesDisabled(async c=>{
  const db=c.firestore(),set=(p,d)=>api.setDoc(path(db,...p),d);
  await set([],{id:schoolId,active:true,rosterManifestMode:'ready',sparkReviewedClassSavesEnabled:true});
  for(const [uid,role] of [['admin','school_admin'],['teacher','teacher'],['viewer','viewer']])await set(['members',uid],{uid,role,active:true,schoolId});
  await set(['class_roster_manifests',classId],{schoolId,classId,version:1,ids});
  await set(['mark_settings',id],settings);
  await set(['subjects',subjectId],{schoolId,class:classId,name:'Mathematics',active:true});
  stored={...prepareCompleteClassDraft({...scope,actor,settings:{...settings,settingsId:id},expectedStudentIds:ids,drafts}).data,updatedAt:api.Timestamp.fromMillis(1000)};
  await set(['class_mark_drafts',id],stored);
  await set(['class_mark_draft_reviews',id,'revisions','r1'],{format:'smss-v47-private-class-review-v1',schoolId,draftId:id,draft:stored,components:settings.components,reviewedBy:'admin',reviewedAt:api.Timestamp.fromMillis(2000)});
 });
 const args={...scope,api,db:env.authenticatedContext('admin').firestore(),actor,auth:{currentUser:{uid:'admin'}}};
 const patchSchool=async data=>env.withSecurityRulesDisabled(c=>api.updateDoc(path(c.firestore()),data));
 for(const invalid of [{classId:'ECD'},{examId:'monthly'}]){
  await assert.rejects(saveReviewedClass({...args,...invalid,expectedDraftRevision:1}),/four terms only/);
  await assert.rejects(readReviewedClass({...args,...invalid}),/four terms only/);
 }
 // A roster that differs from the saved Draft (here 71 vs 70) must be rejected before any reviewed class Save.
 await env.withSecurityRulesDisabled(async c=>{
  const db=c.firestore();
  await api.setDoc(path(db,'class_roster_manifests',classId),{schoolId,classId,version:2,ids:[...ids,'student_070']});
 });
 await assert.rejects(saveReviewedClass({...args,expectedDraftRevision:1,expectedSaveRevision:1}),/Verified roster required/);
 await env.withSecurityRulesDisabled(c=>api.setDoc(path(c.firestore(),'class_roster_manifests',classId),{schoolId,classId,version:1,ids}));
 await patchSchool({sparkReviewedClassSavesEnabled:false});
 await assert.rejects(saveReviewedClass({...args,expectedDraftRevision:1}),/not enabled/);
 await patchSchool({sparkReviewedClassSavesEnabled:true,academicWriteFrozen:true});
 await assert.rejects(saveReviewedClass({...args,expectedDraftRevision:1}),/writes frozen/);
 await patchSchool({academicWriteFrozen:false});
 const saved=await saveReviewedClass({...args,expectedDraftRevision:1});assert.equal(saved.saved,70);assert.equal(saved.official,false);
 for(const role of ['school_admin','teacher','viewer']){
  const uid=role==='school_admin'?'admin':role;
  const a={...args,db:env.authenticatedContext(uid).firestore(),actor:{...actor,uid,role},auth:{currentUser:{uid}}};
  const read=await readReviewedClass(a);assert.equal(read.entries.length,70);assert.equal(read.entries[0].totalObtained,0);assert.equal(read.entries[2].isAbsent,true);assert.equal(read.publicationAllowed,false);
  if(role!=='school_admin')await assert.rejects(saveReviewedClass({...a,expectedDraftRevision:1,expectedSaveRevision:1}));
 }
 await patchSchool({sparkReviewedClassSavesEnabled:false});
 await assert.rejects(readReviewedClass(args),/not enabled/);
 await patchSchool({sparkReviewedClassSavesEnabled:true,rosterManifestMode:'legacy'});
 await assert.rejects(readReviewedClass(args),/not enabled/);
 await patchSchool({rosterManifestMode:'ready'});
 await assert.rejects(saveReviewedClass({...args,expectedDraftRevision:1}),/changed/);
 const raw=(await api.getDoc(path(args.db,'spark_reviewed_class_saves',id))).data();
 await assertFails(api.setDoc(path(args.db,'spark_reviewed_class_saves',id),{...raw,saveRevision:2,savedAt:api.serverTimestamp(),draft:{...stored,entries:stored.entries.slice(1)}}));
 await assertFails(api.setDoc(path(args.db,'marks','forbidden'),{schoolId}));
 await assertFails(api.getDoc(path(env.authenticatedContext('foreign').firestore(),'spark_reviewed_class_saves',id)));
 await env.withSecurityRulesDisabled(async c=>{
  const db=c.firestore();
  // Demonstrate the explicit trust boundary: even a privileged or malformed
  // saved envelope cannot be accepted by the supported reader.
  const bad={...stored,entries:stored.entries.map((r,i)=>i===0?{...r,totalObtained:999}:r)};
  await api.setDoc(path(db,'spark_reviewed_class_saves',id),{...raw,draft:bad});
 });
 await assert.rejects(readReviewedClass(args),/total mismatch/);
 await env.withSecurityRulesDisabled(async c=>{
  const db=c.firestore();await api.setDoc(path(db,'spark_reviewed_class_saves',id),raw);
  await api.setDoc(path(db,'class_roster_manifests',classId),{schoolId,classId,version:2,ids});
 });
 await assert.rejects(readReviewedClass(args));
 console.log('PASS 70-student single-write class Save, Admin/Teacher/Viewer read, stale and invalid row rejection; no official publication');
}finally{await env.cleanup()}
