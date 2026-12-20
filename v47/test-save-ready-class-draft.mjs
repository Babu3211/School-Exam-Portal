import assert from 'node:assert/strict';
import {saveVerifiedCompleteClassDraft} from './save-verified-class-draft.mjs';

const schoolId='300160003',classId='9',subjectId='computer',examId='final',uid='adminA';
const actor={uid,schoolId,role:'school_admin',active:true};
const settings={id:'9_computer_final',schoolId,classId,subjectId,examId,active:true,components:[
 {key:'written',name:'Written',fullMarks:40},
 {key:'practical',name:'Practical',fullMarks:60}
]};
const root='schools/'+schoolId;
const path={
 school:root,
 member:root+'/members/'+uid,
 subject:root+'/subjects/'+subjectId,
 settings:root+'/mark_settings/'+settings.id,
 roster:root+'/class_roster_manifests/'+classId,
 draft:root+'/class_mark_drafts/'+settings.id
};
const marks=id=>({studentId:id,values:{written:36,practical:55}});
function fixture(count,{loadedContext=false,beforeTransaction=null,existing=null}={}){
 const ids=Array.from({length:count},(_,i)=>'s'+String(i+1).padStart(4,'0'));
 const store=new Map([
  [path.school,{id:schoolId,active:true,rosterManifestMode:'ready'}],
  [path.member,{uid,schoolId,role:'school_admin',active:true}],
  [path.subject,{schoolId,class:classId,subjectId,name:'Computer',active:true}],
  [path.settings,structuredClone(settings)],
  [path.roster,{schoolId,classId,version:1,ids}]
 ]);
 if(existing)store.set(path.draft,existing);
 const writes=[];
 const snapshot=key=>({exists:()=>store.has(key),data:()=>structuredClone(store.get(key))});
 const api={
  doc:(_db,...parts)=>parts.join('/'),
  getDoc:async key=>snapshot(key),
  getDocFromServer:async key=>snapshot(key),
  serverTimestamp:()=>({server:true}),
  runTransaction:async(_db,callback)=>{
   const pending=[];
   const tx={
    get:async key=>snapshot(key),
    set:(key,value)=>pending.push([key,structuredClone(value)])
   };
   beforeTransaction?.(store);
   const result=await callback(tx);
   for(const [key,value] of pending){store.set(key,value);writes.push([key,value])}
   return result;
  }
 };
 const context={
  db:{},api,auth:{currentUser:{uid}},actor,schoolId,classId,subjectId,examId,
  drafts:ids.map(marks),expectedRevision:existing?.revision??0,
  ...(loadedContext?{loadedContext:{rosterVersion:1,components:structuredClone(settings.components)}}:{})
 };
 return {ids,store,writes,api,context};
}
for(const count of [4,70,100]){
 for(const loadedContext of [false,true]){
  const f=fixture(count,{loadedContext});
  const result=await saveVerifiedCompleteClassDraft({...f.context,api:f.api});
  assert.equal(result.savedDraft,true);
  assert.equal(result.rosterReverified,true);
  assert.equal(result.rosterCount,count);
  assert.equal(result.revision,1);
  assert.equal(result.officialMarksWritten,false);
  assert.equal(result.publicationAllowed,false);
  assert.equal(f.writes.length,1,'Ready mode writes one complete class Draft document');
  assert.equal(f.writes[0][0],path.draft);
  assert.equal(f.writes[0][1].entries.length,count);
  assert.equal(f.writes[0][1].updatedAt.server,true);
  assert.equal([...f.store.keys()].some(k=>k.includes('/marks/')||k.includes('/component_marks/')),false);
 }
}
{
 const f=fixture(1501);
 await assert.rejects(saveVerifiedCompleteClassDraft({...f.context,api:f.api}),/at most 100 students/);
 assert.equal(f.writes.length,0);
}
{
 const f=fixture(100,{beforeTransaction:store=>{
  store.set(path.roster,{...store.get(path.roster),version:2});
 }});
 await assert.rejects(saveVerifiedCompleteClassDraft({...f.context,api:f.api}),/roster changed before Draft commit|Loaded class roster or settings changed/);
 assert.equal(f.writes.length,0);
}
{
 const prior={format:'smss-v47-complete-class-draft-v1',state:'draft',schoolId,classId,subjectId,examId,settingsId:settings.id,rosterCount:4,revision:1,updatedBy:uid,updatedAt:{seconds:1},entries:[]};
 const f=fixture(4,{existing:prior});
 await assert.rejects(saveVerifiedCompleteClassDraft({...f.context,expectedRevision:0,api:f.api}),/changed in another session/);
 assert.equal(f.writes.length,0);
}
for(const role of ['viewer','teacher']){
 const f=fixture(4);
 await assert.rejects(saveVerifiedCompleteClassDraft({...f.context,actor:{...actor,role},api:f.api}),/Authenticated School Admin/);
 assert.equal(f.writes.length,0);
}
// Active Firestore Rules currently authorize at most 100 rows per Draft.
for(const count of [101,500,1500]){
 const f=fixture(count);
 await assert.rejects(saveVerifiedCompleteClassDraft({...f.context,api:f.api}),/at most 100 students/);
 assert.equal(f.writes.length,0,'Oversized ready roster must fail before any write');
}
console.log('PASS ready-manifest Mark Entry Save: 4/70/100 rows, pinned/unpinned context, single Draft write, roster/revision guards, no official marks');
