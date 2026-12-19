import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import * as fs from 'firebase/firestore';
import {saveAdminMarksToMainLedger} from '../../admin-direct-main-ledger-save.mjs';
const rules=readFileSync(new URL('../../firestore.rules',import.meta.url),'utf8');
const host=process.env.FIRESTORE_EMULATOR_HOST||'127.0.0.1:8190';
const [hostname,portText]=host.split(':');
const env=await initializeTestEnvironment({projectId:'demo-v47-admin-main-ledger',firestore:{rules,host:hostname,port:Number(portText)}});
const sid='12345678',cls='9',subject='computer',term='final',id='9_computer_final';
const ids=Array.from({length:70},(_,i)=>'s'+String(i+1).padStart(2,'0')),components=[{key:'theory',name:'Theory',fullMarks:75},{key:'practical',name:'Practical',fullMarks:25}];
const admin=env.authenticatedContext('admin').firestore(),teacher=env.authenticatedContext('teacher').firestore();
const path=(db,...parts)=>fs.doc(db,'schools',sid,...parts);
const record=(revision,roster=ids)=>({
 format:'smss-v47-spark-reviewed-class-save-v1',schoolId:sid,classId:cls,subjectId:subject,examId:term,
 rosterVersion:1,saveRevision:revision,savedBy:'admin',savedAt:fs.serverTimestamp(),
 draft:{format:'smss-v47-admin-main-ledger-v1',state:'saved',schoolId:sid,classId:cls,subjectId:subject,examId:term,
  settingsId:id,rosterCount:roster.length,revision,updatedBy:'admin',updatedAt:fs.serverTimestamp(),
  entries:Object.fromEntries(roster.map((studentId,i)=>[studentId,{isAbsent:false,totalObtained:i===0?90:80,values:{theory:i===0?70:60,practical:20}}]))},
 components
});
try{
 await env.withSecurityRulesDisabled(async c=>{
  const db=c.firestore();
  await fs.setDoc(path(db),{id:sid,active:true,rosterManifestMode:'ready',sparkReviewedClassSavesEnabled:true,sparkAdminDirectMainLedgerSaveEnabled:true,academicWriteFrozen:false});
  for(const [uid,role] of [['admin','school_admin'],['teacher','teacher'],['viewer','viewer']])
   await fs.setDoc(path(db,'members',uid),{uid,schoolId:sid,role,active:true});
  await fs.setDoc(path(db,'class_roster_manifests',cls),{schoolId:sid,classId:cls,version:1,ids});
  await fs.setDoc(path(db,'subjects',subject),{schoolId:sid,class:cls,active:true,name:'Computer'});
  await fs.setDoc(path(db,'mark_settings',id),{id,schoolId:sid,classId:cls,subjectId:subject,examId:term,active:true,components});
 });
 const ref=path(admin,'spark_reviewed_class_saves',id);
 const actor={uid:'admin',role:'school_admin',active:true,schoolId:sid};
 const saveArgs={db:admin,api:{doc:fs.doc,getDocFromServer:fs.getDocFromServer,runTransaction:fs.runTransaction,serverTimestamp:fs.serverTimestamp},
  auth:{currentUser:{uid:'admin'}},actor,schoolId:sid,classId:cls,subjectId:subject,examId:term,
  loadedContext:{rosterVersion:1},drafts:ids.map((studentId,i)=>({studentId,values:{theory:i===0?70:60,practical:20}}))};
 const firstSaved=await saveAdminMarksToMainLedger(saveArgs);
 assert.equal(firstSaved.mainLedgerSaved,true);assert.equal(firstSaved.rosterCount,70);assert.equal(firstSaved.revision,1);

 const first=(await fs.getDoc(ref)).data();
 assert.equal(first.draft.format,'smss-v47-admin-main-ledger-v1');
 assert.equal(first.draft.entries[ids[0]].values.theory,70);
 const secondSaved=await saveAdminMarksToMainLedger({...saveArgs,drafts:ids.map((studentId,i)=>({studentId,values:{theory:i===0?65:55,practical:20}}))});
 assert.equal(secondSaved.rosterCount,70);assert.equal(secondSaved.saveRevision,2);assert.equal(secondSaved.revision,2);
 assert.equal((await fs.getDoc(ref)).data().saveRevision,2);
 await assertFails(fs.updateDoc(path(admin),{sparkAdminDirectMainLedgerSaveEnabled:false}));
 await assertFails(fs.setDoc(path(teacher,'spark_reviewed_class_saves',id),record(1)));
 await assertFails(fs.setDoc(path(env.authenticatedContext('viewer').firestore(),'spark_reviewed_class_saves',id),record(1)));
 const incomplete={...record(3),draft:{...record(3).draft,entries:{[ids[0]]:record(3).draft.entries[ids[0]]}}};
 await assertFails(fs.updateDoc(ref,incomplete));
 await env.withSecurityRulesDisabled(async c=>{
  const db=c.firestore();
  await fs.updateDoc(path(db),{academicWriteFrozen:true});
 });
 await assertFails(fs.updateDoc(ref,{...record(3),savedAt:fs.serverTimestamp()}));
 await env.withSecurityRulesDisabled(async c=>{
  const db=c.firestore();
  await fs.updateDoc(path(db),{academicWriteFrozen:false});
  const over=Array.from({length:71},(_,i)=>'x'+i);
  await fs.updateDoc(path(db,'class_roster_manifests',cls),{version:2,ids:over});
 });
 const overIds=Array.from({length:71},(_,i)=>'x'+i);
 await assertFails(fs.updateDoc(ref,{...record(3,overIds),rosterVersion:2,savedAt:fs.serverTimestamp()}));
 await assertFails(fs.setDoc(path(admin,'marks','unsafe'),{schoolId:sid,studentId:'s1'}));
 await env.withSecurityRulesDisabled(async c=>{
  const db=c.firestore();
  const docs=await fs.getDocs(fs.collection(db,'schools',sid,'class_mark_drafts'));
  assert.equal(docs.size,0);
  const reviews=await fs.getDocs(fs.collection(db,'schools',sid,'class_mark_draft_reviews'));
  assert.equal(reviews.size,0);
 });
 // Minimum-size complete-class Save is also accepted by the exact canonical Rules.
 const oneClass='8',oneSubject='science',oneTerm='2nd',oneId='8_science_2nd',oneStudent='solo';
 await env.withSecurityRulesDisabled(async c=>{
  const db=c.firestore();
  await fs.setDoc(path(db,'class_roster_manifests',oneClass),{schoolId:sid,classId:oneClass,version:1,ids:[oneStudent]});
  await fs.setDoc(path(db,'subjects',oneSubject),{schoolId:sid,class:oneClass,active:true,name:'Science'});
  await fs.setDoc(path(db,'mark_settings',oneId),{id:oneId,schoolId:sid,classId:oneClass,subjectId:oneSubject,examId:oneTerm,active:true,components});
 });
 const oneArgs={...saveArgs,classId:oneClass,subjectId:oneSubject,examId:oneTerm,loadedContext:{rosterVersion:1},drafts:[{studentId:oneStudent,values:{theory:35,practical:15}}]};
 const oneSaved=await saveAdminMarksToMainLedger(oneArgs);
 assert.equal(oneSaved.mainLedgerSaved,true);assert.equal(oneSaved.rosterCount,1);assert.equal(oneSaved.revision,1);
 const oneRecord=(await fs.getDoc(path(admin,'spark_reviewed_class_saves',oneId))).data();
 assert.equal(oneRecord.draft.entries[oneStudent].values.theory,35);
 // Same canonical writer and exact Rules must cover ECD, primary, IEMIS and NEB classes/terms.
 for(const [classId,term,subjectId] of [['ECD','monthly','earlymath'],['5','3rd','science3'],['11','final','nebmath'],['12','2nd','nebphysics']]){
  const docId=classId+'_'+subjectId+'_'+term,studentId='scope_'+classId+'_'+term;
  await env.withSecurityRulesDisabled(async c=>{
   const db=c.firestore();
   await fs.setDoc(path(db,'class_roster_manifests',classId),{schoolId:sid,classId,version:1,ids:[studentId]});
   await fs.setDoc(path(db,'subjects',subjectId),{schoolId:sid,class:classId,active:true,name:'Configured '+subjectId});
   await fs.setDoc(path(db,'mark_settings',docId),{id:docId,schoolId:sid,classId,subjectId,examId:term,active:true,components});
  });
  const result=await saveAdminMarksToMainLedger({...saveArgs,classId,subjectId,examId:term,loadedContext:{rosterVersion:1},drafts:[{studentId,values:{theory:35,practical:15}}]});
  assert.equal(result.mainLedgerSaved,true,docId);assert.equal(result.rosterCount,1,docId);
  const stored=(await fs.getDoc(path(admin,'spark_reviewed_class_saves',docId))).data();
  assert.equal(stored.draft.entries[studentId].values.theory,35,docId);
 }
 console.log('PASS Admin direct Main Ledger canonical Rules: 1/70 students; ECD, primary, IEMIS and NEB scopes/terms; teacher/viewer denied; incomplete roster, freeze, 71 students and raw marks denied; no Draft/Review docs');
}finally{await env.cleanup()}
