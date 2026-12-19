import assert from 'node:assert/strict';
import {saveAdminMarksToMainLedger,ADMIN_MAIN_LEDGER_DRAFT_FORMAT} from './admin-direct-main-ledger-save.mjs';
import {canFinalizeAdminSubject} from './admin-internal-subject-save.mjs';
import {verifyReviewedClassSnapshot} from './spark-reviewed-class-save.mjs';
const schoolId='12345678',classId='9',subjectId='computer',examId='final',uid='adminA';
const actor={uid,active:true,role:'school_admin',schoolId};
const settings={id:'9_computer_final',schoolId,classId,subjectId,examId,active:true,components:[
 {key:'participation',name:'Participation',fullMarks:7},
 {key:'practical',name:'Practical',fullMarks:63},
 {key:'term',name:'Term',fullMarks:30}
]};
const makeIds=n=>Array.from({length:n},(_,i)=>'student_'+String(i+1).padStart(3,'0'));
const drafts=ids=>ids.map(studentId=>({studentId,values:{participation:7,practical:62,term:29}}));
function fixture(n=3,{prior=null,change=null}={}){
 const ids=makeIds(n),root='schools/'+schoolId;
 const store=new Map([
  [root,{id:schoolId,active:true,rosterManifestMode:'ready',sparkReviewedClassSavesEnabled:true,sparkAdminDirectMainLedgerSaveEnabled:true,academicWriteFrozen:false}],
  [root+'/members/'+uid,{uid,schoolId,role:'school_admin',active:true}],
  [root+'/class_roster_manifests/'+classId,{schoolId,classId,version:4,ids}],
  [root+'/subjects/'+subjectId,{schoolId,class:classId,active:true,name:'Computer'}],
  [root+'/mark_settings/9_computer_final',settings],
  ...(prior?[[root+'/spark_reviewed_class_saves/9_computer_final',prior]]:[])
 ]);
 const writes=[];
 const snap=key=>({exists:()=>store.has(key),data:()=>structuredClone(store.get(key))});
 const api={
  doc:(_db,...parts)=>parts.join('/'),
  getDocFromServer:async key=>snap(key),
  serverTimestamp:()=>new Date(0),
  runTransaction:async(_db,fn)=>{
   const pending=[],tx={get:async key=>snap(key),set:(key,value)=>pending.push([key,structuredClone(value)])};
   if(change)change(store);
   const result=await fn(tx);
   for(const [key,value] of pending){store.set(key,value);writes.push([key,value])}
   return result;
  }
 };
 return {ids,store,writes,api};
}
const eligibleSchool={id:schoolId,active:true,rosterManifestMode:'ready',sparkReviewedClassSavesEnabled:true,sparkAdminDirectMainLedgerSaveEnabled:true,
academicWriteFrozen:false};
const eligibleContext={rosterVersion:4};
assert.equal(canFinalizeAdminSubject({school:eligibleSchool,actor,classId,examId,loadedContext:eligibleContext,rosterCount:3}),true);
assert.equal(canFinalizeAdminSubject({school:{...eligibleSchool,academicWriteFrozen:true},actor,classId,examId,loadedContext:eligibleContext,rosterCount:3}),false);
assert.equal(canFinalizeAdminSubject({school:eligibleSchool,actor,classId,examId,loadedContext:{...eligibleContext,electiveStudentIds:['s1']},rosterCount:3}),false);
assert.equal(canFinalizeAdminSubject({school:eligibleSchool,actor,classId,examId,loadedContext:eligibleContext,rosterCount:71}),false);
const args=(f)=>({db:{},api:f.api,auth:{currentUser:{uid}},actor,schoolId,classId,subjectId,examId,
 drafts:drafts(f.ids),loadedContext:{rosterVersion:4}});
{
 const f=fixture(1),saved=await saveAdminMarksToMainLedger(args(f));
 assert.equal(saved.mainLedgerSaved,true);assert.equal(saved.rosterCount,1);assert.equal(saved.revision,1);
 assert.equal(f.writes.length,1);
 assert.equal(f.writes[0][0],'schools/'+schoolId+'/spark_reviewed_class_saves/9_computer_final');
 const record=f.store.get(f.writes[0][0]);
 assert.equal(record.draft.format,ADMIN_MAIN_LEDGER_DRAFT_FORMAT);
 assert.equal(record.draft.state,'saved');assert.equal(record.draft.entries[f.ids[0]].values.term,29);
 assert.equal(record.savedBy,uid);
 const verified=verifyReviewedClassSnapshot({schoolId,classId,subjectId,examId,manifest:{schoolId,classId,version:4,ids:f.ids},settings,saved:record});
 assert.equal(verified.adminDirectSaved,true);assert.equal(verified.rosterCount,1);assert.equal(verified.entries[0].studentId,f.ids[0]);
 assert(![...f.store.keys()].some(k=>k.includes('/class_mark_drafts/')||k.includes('/class_mark_draft_reviews/')));
}
{
 const f=fixture(70),saved=await saveAdminMarksToMainLedger(args(f));
 assert.equal(saved.rosterCount,70);assert.equal(saved.revision,1);
}
{
 const f=fixture(2);delete f.store.get('schools/'+schoolId).sparkAdminDirectMainLedgerSaveEnabled;
 await assert.rejects(saveAdminMarksToMainLedger(args(f)),/not enabled or is frozen/);
 assert.equal(f.writes.length,0,'Direct Save must remain disabled without isolated Rules activation and school opt-in');
}
{
 const f=fixture(71);
 await assert.rejects(saveAdminMarksToMainLedger(args(f)),/Verified class roster|Roster/i);
 assert.equal(f.writes.length,0);
}
{
 const f=fixture(4);
 const first=await saveAdminMarksToMainLedger(args(f));
 const second=await saveAdminMarksToMainLedger(args(f));
 assert.equal(first.saveRevision,1);assert.equal(first.revision,1);
 assert.equal(second.saveRevision,2);assert.equal(second.revision,2);
 assert.equal(f.writes.length,2,'Update must overwrite the same Main Ledger document');
 assert.equal(f.store.get('schools/'+schoolId+'/spark_reviewed_class_saves/9_computer_final').draft.revision,2);
 assert(![...f.store.keys()].some(k=>k.includes('/class_mark_drafts/')||k.includes('/class_mark_draft_reviews/')));
}
for(const change of [
 {actor:{...actor,role:'teacher'}},
 {actor:{...actor,active:false}},
 {schoolId:'87654321'},
 {loadedContext:{rosterVersion:3}},
 {loadedContext:{rosterVersion:4,electiveStudentIds:['x']}}
]){
 const f=fixture(3);
 await assert.rejects(saveAdminMarksToMainLedger({...args(f),...change}));
 assert.equal(f.writes.length,0);
}
for(const mode of ['inactive-member','frozen-school','settings-changed','roster-changed','subject-changed']){
 const f=fixture(3,{change:store=>{
  if(mode==='inactive-member')store.get('schools/'+schoolId+'/members/'+uid).active=false;
  if(mode==='frozen-school')store.get('schools/'+schoolId).academicWriteFrozen=true;
  if(mode==='settings-changed')store.get('schools/'+schoolId+'/mark_settings/9_computer_final').components[0].fullMarks=8;
  if(mode==='roster-changed')store.get('schools/'+schoolId+'/class_roster_manifests/9').version=5;
  if(mode==='subject-changed')store.get('schools/'+schoolId+'/subjects/computer').class='8';
 }});
 await assert.rejects(saveAdminMarksToMainLedger(args(f)));
 assert.equal(f.writes.length,0,mode);
}
console.log('PASS direct Admin Main Ledger Save: one atomic complete-class write, 1/70 accepted, 71 rejected, no Draft/Review documents, membership/settings/roster/subject/freeze guards');
