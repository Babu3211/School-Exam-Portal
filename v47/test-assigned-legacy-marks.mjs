import assert from 'node:assert/strict';
import {loadAssignedLegacyMarks,loadAdminLegacyMarks,createLegacyGridStudentReader} from './assigned-legacy-marks.mjs';
const schoolId='300160003',uid='teacher1',classId='9',subjectId='math',term='1st',root='schools/'+schoolId,actor={schoolId,uid,role:'teacher',active:true};
const mark={schoolId,class:'9',term,termKey:'first',academicYear:'2083',subjectId,subject:'Mathematics',examId:'exam1',studentId:'s1',isAbsent:false,scores:[{name:'Participation',fullMarks:3,obtained:0},{name:'Practical/Project',fullMarks:16,obtained:15}],totalObtained:15,totalFullMarks:19};
let active=true,role='teacher',rows=[mark],stale=false;
const doc=(id,d)=>({id,exists:()=>true,data:()=>d});
const api={doc:(_,...p)=>p.join('/'),collection:(_,...p)=>p.join('/'),query:(path,...filters)=>({path,filters}),where:(...p)=>p,limit:n=>n,
 getDocFromServer:async p=>{
  if(p===root)return doc(schoolId,{id:schoolId,active:true});
  if(p===root+'/members/'+uid)return doc(uid,{schoolId,uid,role,active:true});
  if(p===root+'/teacher_assignments/'+schoolId+':'+uid+':9:math')return doc('a',{schoolId,uid,classId,subjectId,active});
  if(p===root+'/subjects/math')return doc('math',{schoolId,class:classId,name:'Mathematics',active:true});
  if(p===root+'/exams/exam1')return doc('exam1',{schoolId,class:classId,term,termKey:'first',academicYear:'2083'});
  if(p===root+'/students/s1')return doc('s1',{schoolId,name:'Synthetic Student'});
  throw Error('Unexpected read');
 },
 getDocsFromServer:async q=>{assert.equal(q.path,root+'/marks');assert.deepEqual(q.filters,[['class','==',classId],['term','==',term],['subjectId','==',subjectId],3001]);return {docs:rows.map((r,i)=>doc('m'+i,r))}}};
const args={db:{},api,actor,schoolId,classId,subjectId,term,assertCurrent:()=>{if(stale)throw Error('Stale')}};
const a=await loadAssignedLegacyMarks(args);assert.equal(a.rows.length,1);assert.equal(a.rows[0].scores[0].obtained,0);assert.equal(a.rows[0].totalObtained,15);assert.equal(a.publicationAllowed,false);
active=false;await assert.rejects(loadAssignedLegacyMarks(args),/inactive/);active=true;
rows=[{...mark,schoolId:'99999'}];await assert.rejects(loadAssignedLegacyMarks(args),/Foreign/);
rows=[mark,mark];await assert.rejects(loadAssignedLegacyMarks(args),/Duplicate original student/);rows=[mark];
role='viewer';await assert.rejects(loadAssignedLegacyMarks(args),/role changed/);role='teacher';
stale=true;await assert.rejects(loadAssignedLegacyMarks(args),/Stale/);
console.log('PASS assigned migrated marks: exact original scores, zero preserved, exam identity, tenant and assignment guards');

stale=false;role='school_admin';const adminArgs={...args,actor:{...actor,role:'school_admin'}};
active=false; // An Admin needs no teacher assignment; the subject still must be active.
assert.equal((await loadAdminLegacyMarks(adminArgs)).rows[0].totalObtained,15);
await assert.rejects(loadAdminLegacyMarks(args),/session changed/);
role='viewer';await assert.rejects(loadAdminLegacyMarks(adminArgs),/role changed/);
role='school_admin';rows=[{...mark,schoolId:'99999'}];await assert.rejects(loadAdminLegacyMarks(adminArgs),/Foreign/);
rows=[mark];
console.log('PASS Admin original marks reader: active same-school Admin, no teacher-duty bypass for teachers, foreign data denied');

for(const invalid of [undefined,null,'false','true',0,1]){
 rows=[{...mark,isAbsent:invalid}];
 await assert.rejects(loadAdminLegacyMarks(adminArgs),/Foreign or invalid original marks/);
 role='teacher';active=true;
 await assert.rejects(loadAssignedLegacyMarks(args),/Foreign or invalid original marks/);
 role='school_admin';
}
rows=[{...mark,isAbsent:true,scores:mark.scores.map(s=>({...s,obtained:null})),totalObtained:null}];
const absent=await loadAdminLegacyMarks(adminArgs);
assert.equal(absent.rows[0].isAbsent,true);
assert.equal(absent.rows[0].scores[0].obtained,null);
role='teacher';assert.equal((await loadAssignedLegacyMarks(args)).rows[0].isAbsent,true);
console.log('PASS Admin and Teacher original marks reject ambiguous absence indicators; actual absence and null scores preserved');

{
 role='teacher';active=true;
 rows=[{...mark,subject:'गणित'}];
 assert.equal((await loadAssignedLegacyMarks(args)).rows[0].totalObtained,15);
 rows=[{...mark,subject:'Science'}];await assert.rejects(loadAssignedLegacyMarks(args),/Foreign/);
 rows=[{...mark,subject:'गणित',subjectId:'wrong'}];await assert.rejects(loadAssignedLegacyMarks(args),/Foreign/);
 rows=[mark];
 console.log('PASS bilingual historical subject names retain exact scoped subject ID and original marks');
}


// Original marks must retain exact ordering and score values even when
// independent student document reads resolve out of order.
{
 role='school_admin';active=true;stale=false;
 rows=Array.from({length:17},(_,i)=>({...mark,studentId:'s'+(i+1)}));
 let inFlight=0,peak=0,reads=0;
 const slowApi={...api,getDocFromServer:async p=>{
  if(!p.startsWith(root+'/students/'))return api.getDocFromServer(p);
  const id=p.split('/').pop();reads++;inFlight++;peak=Math.max(peak,inFlight);
  try{
   await new Promise(resolve=>setTimeout(resolve,18-Number(id.slice(1))));
   return doc(id,{schoolId,name:'Synthetic '+id});
  }finally{inFlight--}
 }};
 const loaded=await loadAdminLegacyMarks({...adminArgs,api:slowApi});
 assert.equal(reads,17);
 assert.equal(peak,8);
 assert.deepEqual(loaded.rows.map(r=>r.studentId),rows.map(r=>r.studentId));
 assert.ok(loaded.rows.every(r=>r.totalObtained===15&&r.scores[0].obtained===0));
 assert.equal(loaded.publicationAllowed,false);
 // No teacher assignment check is removed and teacher reads stay sequential.
 role='teacher';peak=0;reads=0;
 await loadAssignedLegacyMarks({...args,api:slowApi});
 assert.equal(peak,1);assert.equal(reads,17);
 role='school_admin';
 // A foreign student still blocks the entire historical load.
 const foreignApi={...slowApi,getDocFromServer:async p=>p===root+'/students/s9'?doc('s9',{schoolId:'99999'}):slowApi.getDocFromServer(p)};
 await assert.rejects(loadAdminLegacyMarks({...adminArgs,api:foreignApi}),/Original student identity unavailable/);
 // Let already-started read-only requests settle before the next test.
 while(inFlight)await new Promise(resolve=>setTimeout(resolve,1));
 const staleApi={...slowApi,getDocFromServer:async p=>{
  const d=await slowApi.getDocFromServer(p);
  if(p===root+'/students/s9')stale=true;
  return d;
 }};
 await assert.rejects(loadAdminLegacyMarks({...adminArgs,api:staleApi}),/Stale/);
 while(inFlight)await new Promise(resolve=>setTimeout(resolve,1));
 stale=false;rows=[mark];
 console.log('PASS bounded Admin history reads: 17 fresh reads, max 8 concurrent, exact order and values, Teacher sequential, foreign and stale scope denied');
}

// Six synthetic subjects' equivalent repeated history reads: each student is
// fetched once per Show Students operation; role checks and marks queries remain.
{
 role='school_admin';active=true;stale=false;rows=[mark];
 let studentReads=0,markReads=0,memberReads=0;
 const countedApi={...api,getDocFromServer:async p=>{if(p===root+'/students/s1')studentReads++;if(p===root+'/members/'+uid)memberReads++;return api.getDocFromServer(p)},getDocsFromServer:async q=>{markReads++;return api.getDocsFromServer(q)}};
 const scope={...adminArgs,api:countedApi};
 const studentReader=createLegacyGridStudentReader(scope);
 const results=await Promise.all(Array.from({length:6},()=>loadAdminLegacyMarks({...scope,studentReader})));
 assert.equal(studentReads,1);assert.equal(markReads,6);assert.ok(memberReads>=12);
 assert.ok(results.every(x=>x.rows[0].studentName==='Synthetic Student'&&x.rows[0].totalObtained===15));
 await loadAdminLegacyMarks({...scope,studentReader:createLegacyGridStudentReader(scope)});assert.equal(studentReads,2);
 await assert.rejects(studentReader({...scope,schoolId:'99999',studentId:'s1'}),/scope changed/);
 role='viewer';await assert.rejects(loadAdminLegacyMarks({...scope,studentReader}),/role changed/);
 role='school_admin';stale=true;await assert.rejects(studentReader({...scope,studentId:'s1'}),/Stale/);stale=false;
 console.log('PASS one-operation student identity reuse: six repeated history loads one student read, fresh role/marks reads, new load fresh, stale and foreign scopes blocked');
}

// V46-style join: 30 already loaded roster students need zero individual
// profile reads for six historical subjects, including a new operation.
{
 role='school_admin';active=true;stale=false;
 const students=Array.from({length:30},(_,i)=>({id:'s'+(i+1),schoolId,class:classId,name:'Verified '+(i+1)}));
 rows=students.map(s=>({...mark,studentId:s.id}));
 const roster={students,studentIds:students.map(s=>s.id),count:students.length};
 let profileReads=0;
 const countedApi={...api,getDocFromServer:async p=>{if(p.startsWith(root+'/students/')){profileReads++;throw Error('Unexpected redundant student read');}return api.getDocFromServer(p)}};
 const scope={...adminArgs,api:countedApi};
 const studentReader=createLegacyGridStudentReader({...scope,roster});
 const results=await Promise.all(Array.from({length:6},()=>loadAdminLegacyMarks({...scope,studentReader})));
 assert.equal(profileReads,0);assert.ok(results.every(r=>r.rows.length===30&&r.rows[29].studentName==='Verified 30'));
 assert.throws(()=>createLegacyGridStudentReader({...scope,roster:{...roster,students:[{...students[0],schoolId:'99999'},...students.slice(1)]}}),/scope mismatch/);
 assert.throws(()=>createLegacyGridStudentReader({...scope,roster:{...roster,studentIds:roster.studentIds.slice(1)}}),/Invalid/);
 rows=[mark];
 console.log('PASS V46-style fresh roster join: 30 students, six history loads, zero redundant individual profile reads');
}

{
 const {readAdminGridDraftInventory}=await import('./v46-grid-workspace.mjs');
 const {completeClassDraftId}=await import('./complete-class-draft-document.mjs');
 let reads=0;const payload={schoolId,classId,examId:term,subjectId};const id=completeClassDraftId(payload);
 let docs=[doc(id,payload)];
 const fake={...api,getDocsFromServer:async q=>{reads++;assert.equal(q.path,root+'/class_mark_drafts');assert.deepEqual(q.filters,[['classId','==',classId],['examId','==',term],101]);return {docs}}};
 const args={db:{},api:fake,schoolId,classId,examId:term,check:()=>{}};
 assert.equal((await readAdminGridDraftInventory(args)).get(id),payload);assert.equal(reads,1);
 docs=[doc(id,{...payload,schoolId:'99999'})];await assert.rejects(readAdminGridDraftInventory(args),/scope mismatch/);
 docs=[doc(id,payload),doc(id,payload)];await assert.rejects(readAdminGridDraftInventory(args),/scope mismatch/);
 docs=[];assert.equal((await readAdminGridDraftInventory(args)).size,0);
 console.log('PASS one scoped Admin Draft inventory read; no individual Draft read during Show Students');
}

{
 const {createReadyGridData}=await import('./ready-grid-data.mjs');
 let reads=0,time=0,finish;const ready=createReadyGridData({now:()=>time,maxAge:100});
 const pending=ready.start('school/class/term',()=>{reads++;return new Promise(resolve=>{finish=resolve})});
 const click=ready.take('school/class/term',()=>{throw Error('Duplicate load')});
 await Promise.resolve();finish({rows:30});assert.deepEqual(await pending,{rows:30});assert.deepEqual(await click,{rows:30});assert.equal(reads,1);
 const prepare=()=>{reads++;return {rows:30}};
 await ready.start('A',prepare);assert.deepEqual(await ready.take('A',prepare),{rows:30});assert.equal(reads,2);
 await ready.take('A',prepare);assert.equal(reads,3);
 await ready.start('A',prepare);time=101;await ready.take('A',prepare);assert.equal(reads,5);
 await ready.start('A',prepare);ready.invalidate();await ready.take('B',prepare);assert.equal(reads,7);
 const stale=ready.take('A',()=>new Promise(resolve=>{finish=resolve}));await Promise.resolve();ready.invalidate();finish({rows:30});await assert.rejects(stale,/scope changed/);
 console.log('PASS V46 ready data: pending reuse, immediate prepared result, scope cancellation, expiry and fresh manual reload');
}
