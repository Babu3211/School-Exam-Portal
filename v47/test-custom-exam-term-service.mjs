import assert from 'node:assert/strict';
import {createCustomSchoolExamTerm} from './custom-exam-term-service.mjs';
const schoolId='12345678',uid='admin_123';
const session={schoolId,uid,role:'school_admin',authorization:'firestore-verified-read'};
const school={id:schoolId,active:true};
const member={uid,schoolId,role:'school_admin',active:true};
const timestamp={seconds:123};
let existing=[],termExists=false,schoolState=school,memberState=member,writes=[];
const api={
 doc:(_db,...parts)=>parts.join('/'),
 collection:(_db,...parts)=>parts.join('/'),
 where:(field,op,value)=>({field,op,value}),
 query:(collection,filter)=>({collection,filter}),
 serverTimestamp:()=>timestamp,
 runTransaction:async(_db,fn)=>fn({
  get:async ref=>{
   if(typeof ref==='object'&&ref.collection){return {docs:existing.map((data,i)=>({id:String(i),data:()=>data}))};}
   const values={['schools/'+schoolId]:schoolState,['schools/'+schoolId+'/members/'+uid]:memberState,['schools/'+schoolId+'/exams/custom_123456789abc']:termExists?{schoolId,term:'custom_123456789abc'}:null};
   const data=values[ref]??null;return {exists:()=>data!==null,data:()=>data};
  },
  set:(ref,data)=>writes.push({ref,data})
 })
};
const result=await createCustomSchoolExamTerm({db:{},api,session,termId:'custom_123456789abc',label:'Unit Test',order:5});
assert.deepEqual(result,{id:'custom_123456789abc',schoolId,label:'Unit Test',order:5,active:true,kind:'custom'});
assert.equal(writes.length,1);
assert.equal(writes[0].ref,'schools/'+schoolId+'/exams/custom_123456789abc');
assert.deepEqual(writes[0].data,{schoolId,term:'custom_123456789abc',label:'Unit Test',order:5,kind:'custom',active:true,schemaVersion:1,createdAt:timestamp,createdBy:uid,updatedAt:timestamp,updatedBy:uid});
writes=[];existing=[{schoolId,kind:'custom',label:'unit   test'}];
await assert.rejects(()=>createCustomSchoolExamTerm({db:{},api,session,termId:'custom_abcdefghijkl',label:' Unit Test ',order:1}),/Invalid exam term label/);
await assert.rejects(()=>createCustomSchoolExamTerm({db:{},api,session,termId:'custom_abcdefghijkl',label:'UNIT TEST',order:1}),/already exists/i);
assert.equal(writes.length,0);
existing=[];termExists=true;
await assert.rejects(()=>createCustomSchoolExamTerm({db:{},api,session,termId:'custom_123456789abc',label:'Different',order:1}),/ID already exists/i);
termExists=false;schoolState={...school,active:false};
await assert.rejects(()=>createCustomSchoolExamTerm({db:{},api,session,termId:'custom_abcdefghijkl',label:'Different',order:1}),/School unavailable/);
schoolState=school;memberState={...member,role:'teacher'};
await assert.rejects(()=>createCustomSchoolExamTerm({db:{},api,session,termId:'custom_abcdefghijkl',label:'Different',order:1}),/membership unavailable/);
memberState=member;
for(const [termId,label,order] of [['1st','Other',1],['custom_short','Other',1],['custom_abcdefghijkl','',1],['custom_abcdefghijkl','Other',-1],['custom_abcdefghijkl','Other',10000]]){
 await assert.rejects(()=>createCustomSchoolExamTerm({db:{},api,session,termId,label,order}));
}
await assert.rejects(()=>createCustomSchoolExamTerm({db:{},api,session:{...session,authorization:'unverified'},termId:'custom_abcdefghijkl',label:'Different',order:1}),/permission/i);
assert.equal(writes.length,0,'Rejected transactions must not write');
console.log('PASS V47 transactional custom exam term creation, school membership, duplicate label and collision guards');
