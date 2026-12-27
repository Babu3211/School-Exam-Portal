import assert from 'node:assert/strict';
import {updateSchoolSubjectName} from './subject-name-edit.mjs';
const schoolId='300160003',uid='admin_1',subjectId='optional_math';
function fixture({students=[{id:'s1',data:{schoolId,class:'9',optionalSubject1:'Optional I Math',optionalSubject2:''}}],subjects=[{id:subjectId,data:{schoolId,class:'9',active:true,name:'Optional I Math'}}]}={}){
 const docs=new Map([
  ['schools/'+schoolId,{id:schoolId,active:true}],
  ['schools/'+schoolId+'/members/'+uid,{uid,schoolId,role:'school_admin',active:true}],
  ['schools/'+schoolId+'/subjects/'+subjectId,{id:subjectId,schoolId,class:'9',active:true,name:'Optional I Math',theoryFullMarks:75,practicalFullMarks:25}]
 ]);
 for(const row of students)docs.set('schools/'+schoolId+'/students/'+row.id,{...row.data});
 const writes=[];
 const api={
  doc:(_db,...parts)=>({path:parts.join('/')}),
  collection:(_db,...parts)=>({path:parts.join('/')}),
  where:(field,op,value)=>({field,op,value}),
  query:(collection,...filters)=>({collection,filters}),
  getDocsFromServer:async ref=>{
   const rows=ref.collection.path.endsWith('/subjects')?subjects:students,filter=ref.filters[0];
   return {docs:rows.filter(row=>row.data[filter.field]===filter.value).map(row=>({id:row.id,data:()=>row.data}))};
  },
  runTransaction:async(_db,fn)=>fn({
   get:async ref=>{
    if(ref.collection)throw Error('A browser transaction cannot read a query');
    const data=docs.get(ref.path);
    return {exists:()=>!!data,data:()=>data};
   },
   update:(ref,patch)=>writes.push({path:ref.path,patch})
  })
 };
 const auth={currentUser:{uid}};
 const actor={uid,schoolId,role:'school_admin',active:true};
 return {api,auth,actor,writes,db:{},docs};
}
const run=async (f,name='Optional I Mathematics')=>updateSchoolSubjectName({...f,schoolId,subjectId,classId:'9',expectedName:'Optional I Math',name,assertCurrent:()=>{}});
{
 const f=fixture();const result=await run(f);
 assert.equal(result.id,subjectId);assert.equal(result.migratedStudents,1);
 assert.ok(f.writes.some(w=>w.path==='schools/'+schoolId+'/students/s1'&&w.patch.optionalSubject1==='Optional I Mathematics'));
 assert.ok(f.writes.some(w=>w.path==='schools/'+schoolId+'/subjects/'+subjectId&&w.patch.name==='Optional I Mathematics'));
 assert.equal(f.docs.get('schools/'+schoolId+'/subjects/'+subjectId).theoryFullMarks,75);
}
{
 const f=fixture({students:[{id:'s1',data:{schoolId,class:'9',optionalSubject1:'Optional I Math',optionalSubject2:'Optional II Account'}}]});
 await assert.rejects(()=>run(f,'Optional II Mathematics'),/अर्को ऐच्छिक विषय/);
 assert.equal(f.writes.length,0,'ambiguous overwrite must not partially write');
}
{
 const f=fixture({subjects:[{id:subjectId,data:{schoolId,class:'9',active:true,name:'Optional I Math'}},{id:'other',data:{schoolId,class:'9',active:true,name:'Optional I Mathematics'}}]});
 await assert.rejects(()=>run(f),/उही नाम/);
 assert.equal(f.writes.length,0);
}
{
 const students=Array.from({length:451},(_,i)=>({id:'s'+i,data:{schoolId,class:'9',optionalSubject1:'Optional I Math'}}));
 const f=fixture({students});
 await assert.rejects(()=>run(f),/४५० भन्दा बढी/);
 assert.equal(f.writes.length,0);
}
{
 const f=fixture();f.docs.get('schools/'+schoolId+'/students/s1').optionalSubject1='Optional I Account';
 await assert.rejects(()=>run(f),/भर्खरै बदलियो/);
 assert.equal(f.writes.length,0,'a choice changed meanwhile is never overwritten');
}
console.log('PASS subject rename preserves identity, migrates elective choices atomically, and blocks ambiguous/oversized changes');
