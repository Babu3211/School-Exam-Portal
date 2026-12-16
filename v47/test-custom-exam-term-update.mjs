import assert from 'node:assert/strict';
import {updateCustomSchoolExamTerm} from './custom-exam-term-service.mjs';
const schoolId='12345678',uid='admin_123',uid2='admin_456',termId='custom_123456789abc';
const timestamp={seconds:456};
const term={schoolId,term:termId,label:'Unit Test',normalizedLabel:'unit test',labelKey:'unit test',order:5,kind:'custom',active:true,schemaVersion:1,createdAt:{seconds:100},createdBy:uid,updatedAt:{seconds:100},updatedBy:uid};
const school={id:schoolId,active:true},member={uid,schoolId,role:'school_admin',active:true};
const session={schoolId,uid,role:'school_admin',authorization:'firestore-verified-read'};
const session2={schoolId,uid:uid2,role:'school_admin',authorization:'firestore-verified-read'};
const docs=new Map([
 ['schools/'+schoolId+'/exams/'+termId,structuredClone(term)],
 ['schools/'+schoolId+'/exam_term_labels/unit test',{schoolId,labelKey:'unit test',normalizedLabel:'unit test',termId,createdAt:term.createdAt,createdBy:uid}],
 ['schools/'+schoolId,school],
 ['schools/'+schoolId+'/members/'+uid,member],
 ['schools/'+schoolId+'/members/'+uid2,{uid:uid2,schoolId,role:'school_admin',active:true}]
]);
const writes=[];
const api={
 doc:(_db,...parts)=>parts.join('/'),
 collection:(_db,...parts)=>parts.join('/'),
 where:(field,op,value)=>({field,op,value}),
 query:(collection,filter)=>({collection,filter}),
 serverTimestamp:()=>timestamp,
 runTransaction:async(_db,fn)=>fn({
  get:async ref=>{
   if(typeof ref==='object'&&ref.collection)return {docs:[...docs.entries()].filter(([path])=>path.startsWith('schools/'+schoolId+'/exams/')).map(([path,data])=>({id:path.split('/').at(-1),data:()=>data}))};
   const data=docs.get(ref)??null;return {exists:()=>data!==null,data:()=>data};
  },
  set:(ref,data)=>{writes.push(['set',ref]);docs.set(ref,structuredClone(data));},
  delete:ref=>{writes.push(['delete',ref]);docs.delete(ref);},
  update:(ref,data)=>{writes.push(['update',ref]);docs.set(ref,{...docs.get(ref),...data});}
 })
};
const renamed=await updateCustomSchoolExamTerm({db:{},api,session:session2,termId,label:'Midterm Assessment',order:2});
assert.deepEqual(renamed,{id:termId,schoolId,label:'Midterm Assessment',order:2,active:true,kind:'custom'});
assert.equal(docs.get('schools/'+schoolId+'/exams/'+termId).labelKey,'midterm assessment');
assert.equal(docs.get('schools/'+schoolId+'/exams/'+termId).createdAt.seconds,100);
assert.equal(docs.has('schools/'+schoolId+'/exam_term_labels/unit test'),false);
assert.equal(docs.get('schools/'+schoolId+'/exam_term_labels/midterm assessment').termId,termId);
assert.equal(docs.get('schools/'+schoolId+'/exam_term_labels/midterm assessment').createdBy,uid,'Rename must preserve original term creator identity');
assert.equal(docs.get('schools/'+schoolId+'/exams/'+termId).updatedBy,uid2,'Rename audit must record the current Admin');
assert.deepEqual(writes.map(x=>x[0]).sort(),['delete','set','update']);
writes.length=0;
const reordered=await updateCustomSchoolExamTerm({db:{},api,session:session2,termId,order:1});
assert.equal(reordered.order,1);
assert.equal(docs.get('schools/'+schoolId+'/exams/'+termId).label,'Midterm Assessment');
assert.deepEqual(writes.map(x=>x[0]),['update']);
writes.length=0;
docs.set('schools/'+schoolId+'/exam_term_labels/final review',{schoolId,labelKey:'final review',normalizedLabel:'final review',termId:'custom_abcdefghijkl',createdAt:timestamp,createdBy:uid});
await assert.rejects(()=>updateCustomSchoolExamTerm({db:{},api,session,termId,label:'Final Review',order:4}),/already exists/i);
assert.equal(writes.length,0,'Label collision must not write');
const inactive={...docs.get('schools/'+schoolId+'/exams/'+termId),active:false};
docs.set('schools/'+schoolId+'/exams/'+termId,inactive);
await assert.rejects(()=>updateCustomSchoolExamTerm({db:{},api,session,termId,label:'Archived',order:1}),/inactive/i);
await assert.rejects(()=>updateCustomSchoolExamTerm({db:{},api,session:{...session,role:'teacher'},termId,label:'Nope',order:1}),/permission/i);
console.log('PASS atomic custom term rename, immutable ID, label index move, reorder, collision and inactive guards');
