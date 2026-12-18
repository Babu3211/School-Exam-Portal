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
const indicators=validateV46CdcRecord({...base,record:{...base.record,kind:"indicator",outcomeId:"cdc2076-g1-1",indicators:[true,false,true,false],usedTools:["tool 1","","tool 3",""]}},"teacher1",student,subject);
assert.deepEqual(indicators.indicators,[true,false,true,false]);assert.equal(indicators.outcomeId,"cdc2076-g1-1");assert.equal(indicators.usedTools.length,4);
assert.throws(()=>validateV46CdcRecord({...base,record:{...base.record,period:"First Term"}},"teacher1",student,subject));
assert.throws(()=>validateV46CdcRecord({...base,record:{...base.record,date:"2083-13-40"}},"teacher1",student,subject));
assert.throws(()=>validateV46CdcRecord({...base,record:{...base.record,classId:"2"}},"teacher1",student,subject));
console.log("PASS CDC API fail-closed behavior and V46 ordinary/four-indicator record mapping.");
