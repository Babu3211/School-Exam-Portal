import assert from "node:assert/strict";
import {createV47NodeCdcAssessmentHandler} from "./node-cdc-assessment-handler.mjs";
function response(){
 return {headers:{},setHeader(k,v){this.headers[k]=v;},end(body){this.body=body;this.writableEnded=true;}};
}
function request({url="/api/v47/assessment/cdc/save",method="POST",headers={},body=""}={}){
 return {url,method,headers,async *[Symbol.asyncIterator](){if(body)yield Buffer.from(body);}};
}
const auth={verifyIdToken:async()=>{throw Error("must not authenticate while disabled");}};
const firestore={runTransaction(){throw Error("must not touch Firestore while disabled");},doc(){throw Error("must not touch Firestore while disabled");}};
const handler=createV47NodeCdcAssessmentHandler({auth,firestore});
let res=response();await handler(request(),res);
assert.equal(res.statusCode,503);
assert.equal(JSON.parse(res.body).error,"CDC trusted writes are disabled");
res=response();await handler(request({method:"GET"}),res);
assert.equal(res.statusCode,405);
res=response();await handler(request({url:"/wrong"}),res);
assert.equal(res.statusCode,404);
console.log("PASS CDC endpoint remains closed by default; disabled requests cannot reach Auth or Firestore.");
