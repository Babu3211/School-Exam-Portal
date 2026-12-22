import assert from 'node:assert/strict';
import {loadVerifiedLegacyGradeReport} from './verified-legacy-grade-report.mjs';
import {loadAssignedPrimarySubjects} from './primary-assessment-teacher-worksheet.mjs';
import {readFileSync} from 'node:fs';
const schoolId='300160003',root='schools/'+schoolId,uid='testuser',classId='4';
const doc=(id,data)=>({id,data:()=>data,exists:()=>true});
const student={schoolId,class:classId,name:'Synthetic',active:true};
const subjects=[['a','English'],['b','Mathematics'],['c','Nepali'],['d','Science'],['e','Social Studies']].map(([id,name])=>doc(id,{schoolId,class:classId,name,active:true}));
const sdk={doc:(_,...parts)=>parts.join('/'),collection:(_,...parts)=>parts.join('/'),query:(path,...constraints)=>({path,constraints}),where:(...p)=>p,orderBy:(...p)=>p,limit:(...p)=>p,startAfter:(...p)=>p};
const admin={uid,schoolId,role:'school_admin',active:true};
let role='school_admin',stale=false,foreign=false,rosterDone=false,subjectsDone=false,active=0,peak=0,marksReads=0,roleReads=0;
const check=()=>{if(stale)throw Error('Stale scope')};
const readDocument=async path=>{
 if(path===root)return {id:schoolId,active:true,name:'Test School'};
 if(path===root+'/members/'+uid){roleReads++;return {...admin,role}}
 if(path===root+'/school_settings/profile')return {schoolId,nameEnglish:'Test School'};
 throw Error('Unexpected document '+path);
};
let settingsReads=0;
const api={...sdk,getDocs:async ({path})=>{
 if(path===root+'/marks'){assert.ok(rosterDone&&subjectsDone);marksReads++;return {docs:[]}}
 assert.ok([root+'/students',root+'/subjects'].includes(path));active++;peak=Math.max(peak,active);
 await new Promise(resolve=>setTimeout(resolve,10));
 active--;
 if(path===root+'/students'){rosterDone=true;return {docs:[doc('s1',{...student,schoolId:foreign?'99999':schoolId})]}}
 subjectsDone=true;return {docs:subjects};
},getDocFromServer:async path=>{
 const prefix=root+'/mark_settings/';
 assert.ok(path.startsWith(prefix));
 settingsReads++;
 const id=path.slice(prefix.length),subjectId=id.split('_')[1];
 const subject=subjects.find(row=>row.id===subjectId);
 if(!subject)return {exists:()=>false};
 return doc(id,{id,schoolId,classId,subjectId,examId:'1st',active:true,components:[
  {key:'count',name:'No. of Learning Achievement',fullMarks:10},
  {key:'score',name:'Obtained Learning Achievement',fullMarks:40}
 ]});
}};
const opts={db:{},api,auth:{currentUser:{uid}},actor:admin,schoolId,classNo:classId,term:'1st',partialMarksOnly:true,readDocument,assertCurrent:check};
const result=await loadVerifiedLegacyGradeReport(opts);
assert.equal(peak,2);assert.equal(marksReads,1);assert.equal(settingsReads,5);assert.equal(roleReads,2);
assert.equal(result.rosterCount,1);assert.equal(result.subjectCount,5);assert.equal(result.missing,5);
assert.equal(result.publicationAllowed,false);assert.equal(result.writeAuthorized,false);
foreign=true;await assert.rejects(loadVerifiedLegacyGradeReport(opts),/Cross-school/);assert.equal(marksReads,1);
foreign=false;stale=true;await assert.rejects(loadVerifiedLegacyGradeReport(opts),/Stale scope/);
stale=false;role='viewer';await assert.rejects(loadVerifiedLegacyGradeReport(opts),/role changed/);
console.log('PASS parallel report roster and subject reads, marks only after both succeed, school/session guards, no publication');
role='teacher';
const teacher={...admin,role},catalogue=JSON.parse(readFileSync(new URL('./primary-assessment-reference-2083.json',import.meta.url)));
let pending=0,assignmentPeak=0,assignmentReads=0,invalidAssignment=false;
const teacherApi={...sdk,getDocsFromServer:async ({path})=>{assert.equal(path,root+'/subjects');return {docs:subjects}},getDocFromServer:async path=>{
 if(path===root||path===root+'/members/'+uid)return doc(path,await readDocument(path));
 const prefix=root+'/teacher_assignments/'+schoolId+':'+uid+':'+classId+':';
 assert.ok(path.startsWith(prefix));const subjectId=path.slice(prefix.length);
 pending++;assignmentPeak=Math.max(pending,assignmentPeak);assignmentReads++;
 await new Promise(resolve=>setTimeout(resolve,10));pending--;
 return doc(subjectId,{schoolId:invalidAssignment?'99999':schoolId,uid,classId,subjectId,active:subjectId!=='b'});
}};
const teacherOpts={db:{},api:teacherApi,actor:teacher,schoolId,grade:classId,catalogue,assertCurrent:check};
const list=await loadAssignedPrimarySubjects(teacherOpts);
assert.equal(assignmentReads,5);assert.equal(assignmentPeak,4);
assert.deepEqual(list.map(s=>s.id),['a','c','d','e']);
invalidAssignment=true;await assert.rejects(loadAssignedPrimarySubjects(teacherOpts),/Assignment identity mismatch/);
console.log('PASS bounded CDC assignment reads, source order, inactive and foreign assignment protections');

const {loadOrderedGridSubjects}=await import('./v46-grid-workspace.mjs');
let gridActive=0,gridPeak=0,gridStarted=[],gridStale=false;
const gridCheck=()=>{if(gridStale)throw Error('Grid scope changed')};
const gridLoad=async value=>{
 gridStarted.push(value);gridPeak=Math.max(gridPeak,++gridActive);
 try{await new Promise(resolve=>setTimeout(resolve,value===1?15:1));return value*10}
 finally{gridActive--}
};
assert.deepEqual(await loadOrderedGridSubjects([1,2,3,4,5],gridLoad,gridCheck),[10,20,30,40,50]);
assert.equal(gridPeak,4);assert.deepEqual(gridStarted,[1,2,3,4,5]);
gridStarted=[];gridActive=0;
await assert.rejects(loadOrderedGridSubjects([1,2,3],async value=>{
 const result=await gridLoad(value);if(value===2)throw Error('Read rejected');return result;
},gridCheck),/Read rejected/);
assert.deepEqual(gridStarted,[1,2,3]);assert.equal(gridActive,0,'Settle both reads before reporting an error');
gridStarted=[];
await assert.rejects(loadOrderedGridSubjects([1,2,3],async value=>{
 const result=await gridLoad(value);if(value===2)gridStale=true;return result;
},gridCheck),/Grid scope changed/);
assert.deepEqual(gridStarted,[1,2,3]);assert.equal(gridActive,0);
console.log('PASS original V46 grid bounded four-subject reads, source order, failure and stale-scope stop');
