import assert from "node:assert/strict";
import {createV47NodeCdcAssessmentHandler,validateV46CdcRecord} from "./node-cdc-assessment-handler.mjs";
function response(){return {headers:{},setHeader(k,v){this.headers[k]=v;},end(body){this.body=body;this.writableEnded=true;}};}
function request({url="/api/v47/assessment/cdc/save",method="POST",headers={},body=""}={}){return {url,method,headers,async *[Symbol.asyncIterator](){if(body)yield Buffer.from(body);}};}
const auth={verifyIdToken:async()=>{throw Error("must not authenticate while disabled");}};
const firestore={runTransaction(){throw Error("must not touch Firestore while disabled");},doc(){throw Error("must not touch Firestore while disabled");}};
const handler=createV47NodeCdcAssessmentHandler({auth,firestore});
let res=response();await handler(request(),res);
assert.equal(res.statusCode,503);
assert.equal(JSON.parse(res.body).error,"CDC trusted writes are disabled");
res=response();await handler(request({method:"GET"}),res);assert.equal(res.statusCode,405);
res=response();await handler(request({url:"/wrong"}),res);assert.equal(res.statusCode,404);
const student={id:"student1",class:"1",section:"A"},subject={id:"subject1",class:"1",name:"Nepali"};
const base={schoolId:"300160003",requestId:"request_1",record:{kind:"observation",studentId:"student1",classId:"1",subjectId:"subject1",academicYear:"2083",period:"Annual",unit:"Listening",unitEn:"Listening",stage:"regular",date:"2083-02-15",topic:"Listen and respond",topicAlt:"",level:3,method:"",evidence:"",feedback:""}};
const ordinary=validateV46CdcRecord(base,"teacher1",student,subject);
assert.deepEqual(ordinary,{studentId:"student1",className:"1",subject:"Nepali",section:"A",academicYear:"2083",period:"Annual",unit:"Listening",unitEn:"Listening",date:"2083-02-15",stage:"regular",createdBy:"teacher1",topic:"Listen and respond",topicAlt:"",level:3,method:"",evidence:"",feedback:""});
assert.equal(validateV46CdcRecord(base,"teacher1",{id:"student1",class:"कक्षा १",section:"A"},subject).className,"कक्षा १");
const indicators=validateV46CdcRecord({...base,record:{...base.record,kind:"indicator",outcomeId:"cdc2076-g1-1",indicators:[true,false,true,false],usedTools:["tool 1","","tool 3",""]}},"teacher1",student,subject);
assert.deepEqual(indicators.indicators,[true,false,true,false]);assert.equal(indicators.outcomeId,"cdc2076-g1-1");assert.equal(indicators.usedTools.length,4);
assert.throws(()=>validateV46CdcRecord({...base,record:{...base.record,period:"First Term"}},"teacher1",student,subject));
assert.throws(()=>validateV46CdcRecord({...base,record:{...base.record,date:"2083-13-40"}},"teacher1",student,subject));
assert.throws(()=>validateV46CdcRecord({...base,record:{...base.record,classId:"2"}},"teacher1",student,subject));

function fakeFirestore({role="teacher",assignmentActive=true,schoolActive=true}={}){
 const docs=new Map([
  ["schools/300160003",{id:"300160003",active:schoolActive}],
  ["schools/300160003/members/teacher1",{uid:"teacher1",schoolId:"300160003",role,active:true}],
  ["schools/300160003/students/student1",{class:"1",section:"A",active:true}],
  ["schools/300160003/subjects/subject1",{schoolId:"300160003",class:"1",name:"Nepali",active:true}],
  ["schools/300160003/teacher_assignments/300160003:teacher1:1:subject1",{schoolId:"300160003",uid:"teacher1",classId:"1",subjectId:"subject1",active:assignmentActive}]
 ]);
 const ref=path=>({path,get:async()=>({exists:docs.has(path),data:()=>docs.get(path)})});
 const firestore={doc:ref,docs,async runTransaction(callback){
  const tx={async get(r){return {exists:docs.has(r.path),data:()=>docs.get(r.path)};},create(r,value){if(docs.has(r.path))throw Error("already exists");docs.set(r.path,value);}};
  return callback(tx);
 }};
 return firestore;
}
const enabledAuth={verifyIdToken:async()=>({uid:"teacher1",firebase:{sign_in_provider:"password"}})};
const validBody={schoolId:"300160003",requestId:"cdc_request_001",record:{kind:"observation",studentId:"student1",classId:"1",subjectId:"subject1",academicYear:"2083",period:"Annual",unit:"Listening",unitEn:"Listening",stage:"regular",date:"2083-02-15",topic:"Listen and respond",topicAlt:"",level:3,method:"",evidence:"",feedback:""}};
async function callEnabled(body,firestore){
 const h=createV47NodeCdcAssessmentHandler({auth:enabledAuth,firestore,enabled:true}),r=response();
 await h(request({headers:{authorization:"Bearer signed-token","content-type":"application/json"},body:JSON.stringify(body)}),r);
 return r;
}
const liveDb=fakeFirestore();
res=await callEnabled(validBody,liveDb);
assert.equal(res.statusCode,200);
assert.equal(JSON.parse(res.body).status,"saved");
const saved=liveDb.docs.get("schools/300160003/cdc_observations/cdc_request_001");
assert.equal(saved.className,"1");assert.equal(saved.subject,"Nepali");assert.equal(saved.section,"A");assert.equal(saved.createdBy,"teacher1");
res=await callEnabled(validBody,liveDb);
assert.equal(res.statusCode,200);assert.equal(JSON.parse(res.body).status,"already_saved");

const indicatorDb=fakeFirestore();
res=await callEnabled({...validBody,requestId:"cdc_indicator_001",record:{...validBody.record,kind:"indicator",outcomeId:"cdc2076-g1-1",indicators:[true,false,true,false],usedTools:["tool 1","","tool 3",""]}},indicatorDb);
assert.equal(res.statusCode,200);
const indicatorSaved=indicatorDb.docs.get("schools/300160003/cdc_serofero_indicators/cdc_indicator_001");
assert.deepEqual(indicatorSaved.indicators,[true,false,true,false]);assert.equal(indicatorSaved.subject,"Nepali");
const foreignDb=fakeFirestore();
res=await callEnabled({...validBody,schoolId:"300160004",requestId:"cdc_request_foreign"},foreignDb);
assert.equal(res.statusCode,403);assert.equal(foreignDb.docs.has("schools/300160004/cdc_observations/cdc_request_foreign"),false);
\nconst deniedDb=fakeFirestore({assignmentActive:false});
res=await callEnabled({...validBody,requestId:"cdc_request_002"},deniedDb);
assert.equal(res.statusCode,403);assert.equal(deniedDb.docs.has("schools/300160003/cdc_observations/cdc_request_002"),false);
const viewerDb=fakeFirestore({role:"viewer"});
res=await callEnabled({...validBody,requestId:"cdc_request_003"},viewerDb);
assert.equal(res.statusCode,403);assert.equal(viewerDb.docs.has("schools/300160003/cdc_observations/cdc_request_003"),false);
const frozenDb=fakeFirestore({schoolActive:false});
res=await callEnabled({...validBody,requestId:"cdc_request_004"},frozenDb);
assert.equal(res.statusCode,403);assert.equal(frozenDb.docs.has("schools/300160003/cdc_observations/cdc_request_004"),false);
\nconsole.log("PASS CDC API fail-closed behavior, V46 record mapping, tenant membership, assignment, school status, and idempotent save.");


// Authenticated transaction coverage: only the selected tenant, active member,
// assigned teacher, active student/subject and an unfrozen school may be written.
function fixture({frozen=false,includeAssignment=true,includeSchoolB=true}={}){
 const rows=new Map([
  ["schools/300160003",{id:"300160003",active:true,academicWriteFrozen:frozen}],
  ["schools/300160003/members/teacher1",{uid:"teacher1",schoolId:"300160003",role:"teacher",active:true}],
  ["schools/300160003/students/student1",{id:"student1",schoolId:"300160003",class:"1",section:"A",active:true}],
  ["schools/300160003/subjects/subject1",{id:"subject1",schoolId:"300160003",class:"1",name:"Nepali",active:true}],
  ["schools/300160003/teacher_assignments/300160003:teacher1:1:subject1",{schoolId:"300160003",uid:"teacher1",classId:"1",subjectId:"subject1",active:true}]
 ]);
 if(!includeAssignment)rows.delete("schools/300160003/teacher_assignments/300160003:teacher1:1:subject1");
 if(includeSchoolB)rows.set("schools/300160004",{id:"300160004",active:true});
 const writes=[];
 const ref=path=>({path,get:async()=>{const value=rows.get(path);return {exists:!!value,data:()=>value};}});
 const firestore={
  doc:ref,
  async runTransaction(callback){
   const tx={
    get:async r=>{const value=rows.get(r.path);return {exists:!!value,data:()=>value};},
    create:(r,value)=>{if(rows.has(r.path))throw Error("already exists");writes.push({path:r.path,value});rows.set(r.path,value);}
   };
   return callback(tx);
  }
 };
 const auth={verifyIdToken:async()=>({uid:"teacher1",firebase:{sign_in_provider:"password"}})};
 return {rows,writes,firestore,auth};
}
const validBody=JSON.stringify(base);
async function invoke(fx,schoolId="300160003"){
 const h=createV47NodeCdcAssessmentHandler({auth:fx.auth,firestore:fx.firestore,enabled:true});
 const body=JSON.stringify({...JSON.parse(validBody),schoolId});
 const res=response();
 await h(request({headers:{authorization:"Bearer verified-token","content-type":"application/json"},body}),res);
 return res;
}
{
 const fx=fixture();const res=await invoke(fx);
 assert.equal(res.statusCode,200);
 assert.equal(JSON.parse(res.body).status,"saved");
 assert.equal(fx.writes.length,1);
 assert.equal(fx.writes[0].path,"schools/300160003/cdc_observations/request_1");
 assert.equal(fx.writes[0].value.schoolId,"300160003");
}
{
 const fx=fixture();const res=await invoke(fx,"300160004");
 assert.equal(res.statusCode,403);
 assert.equal(fx.writes.length,0,"cross-school membership must not write");
}
{
 const fx=fixture({includeAssignment:false});const res=await invoke(fx);
 assert.equal(res.statusCode,403);
 assert.equal(fx.writes.length,0,"unassigned teacher must not write");
}
{
 const fx=fixture({frozen:true});const res=await invoke(fx);
 assert.equal(res.statusCode,403);
 assert.equal(fx.writes.length,0,"frozen school must not write");
}
console.log("PASS authenticated CDC save, tenant isolation, assignment denial and write-freeze denial.");
