import assert from 'node:assert/strict';
import {retrySchoolRead,isTransientSchoolReadError,isRecoverableSchoolSessionReadError} from './school-read-retry.mjs';
const error=code=>Object.assign(new Error(code),{code});
for(const code of ['unavailable','firestore/unavailable','deadline-exceeded','auth/network-request-failed']){
 let calls=0,delays=0;
 assert.equal(await retrySchoolRead(async()=>{if(++calls===1)throw error(code);return 42},{delay:async()=>{delays++}}),42);
 assert.equal(calls,2);assert.equal(delays,1);
}
for(const code of ['permission-denied','unauthenticated','resource-exhausted','failed-precondition','auth/user-disabled']){
 let calls=0;const failure=error(code);
 assert.equal(isTransientSchoolReadError(failure),false);
 await assert.rejects(retrySchoolRead(async()=>{calls++;throw failure},{delay:async()=>assert.fail('Do not retry')}),e=>e===failure);
 assert.equal(calls,1);
}
let calls=0;await assert.rejects(retrySchoolRead(async()=>{calls++;throw error('unavailable')},{delay:async()=>{}}));assert.equal(calls,2);
let current=true;calls=0;
await assert.rejects(retrySchoolRead(async()=>{calls++;throw error('unavailable')},{isCurrent:()=>current,delay:async()=>{current=false}}),/School session changed/);
assert.equal(calls,1);
for(const retry of [false,true]){
 current=true;calls=0;
 await assert.rejects(retrySchoolRead(async()=>{
  calls++;
  if(retry&&calls===1)throw error('unavailable');
  current=false;return 42;
 },{isCurrent:()=>current,delay:async()=>{}}),/School session changed/);
 assert.equal(calls,retry?2:1);
}
console.log('PASS bounded school read retry; no permission/quota retry, no superseded session retry');

for(const code of ['unavailable','firestore/unavailable','deadline-exceeded','auth/network-request-failed','resource-exhausted','firestore/resource-exhausted'])assert.equal(isRecoverableSchoolSessionReadError(error(code)),true);
for(const code of ['permission-denied','firestore/permission-denied','unauthenticated','auth/user-disabled','auth/user-token-expired','failed-precondition','unknown','aborted',''])assert.equal(isRecoverableSchoolSessionReadError(error(code)),false);
assert.equal(isRecoverableSchoolSessionReadError(new Error('quota')),false);
console.log('PASS manual session recovery allowlist; quota never auto-retried; access denial and unknown errors not recoverable');
