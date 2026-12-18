import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createV47ApiServer} from '../src/v47/node-api-server.mjs';
import {createV47SchoolWriteFreezeFirestore} from '../src/v47/school-write-freeze-guard.mjs';

async function withServer(options,run){
 const server=createV47ApiServer(options);
 server.listen(0,'127.0.0.1');await once(server,'listening');
 try{return await run('http://127.0.0.1:'+server.address().port)}finally{server.close();await once(server,'close')}
}
const body={schoolId:'300160001',kind:'student',targetId:'student_1',reviewFingerprint:'a'.repeat(64),confirmation:'DELETE 300160001/student_1'};
let writes=0;
const firestore={doc:path=>({path,get:async()=>({exists:false,data:()=>undefined})}),collection:()=>({doc:()=>({create:async()=>{writes++}})}),runTransaction:async()=>{writes++}};
const auth={verifyIdToken:async()=>({uid:'admin_1'})};

await withServer({auth,firestore},async base=>{
 const disabled=await fetch(base+'/api/v47/delete/execute',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
 assert.equal(disabled.status,503,'Delete execution must be disabled by default');
 assert.equal(writes,0);
});
await withServer({auth,firestore,deleteExecutionEnabled:true},async base=>{
 const noAuth=await fetch(base+'/api/v47/delete/execute',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
 assert.equal(noAuth.status,401,'Execution requires a Firebase ID token');
 const wrongMethod=await fetch(base+'/api/v47/delete/execute',{headers:{authorization:'Bearer token'}});
 assert.equal(wrongMethod.status,405);
 const wrongType=await fetch(base+'/api/v47/delete/execute',{method:'POST',headers:{authorization:'Bearer token','content-type':'text/plain'},body:'{}'});
 assert.equal(wrongType.status,415);
 const malformed=await fetch(base+'/api/v47/delete/execute',{method:'POST',headers:{authorization:'Bearer token','content-type':'application/json'},body:JSON.stringify({...body,confirmation:'DELETE another-school/student_1'})});
 assert.equal(malformed.status,400,'Confirmation is bound to exact school and record');
 const denied=await fetch(base+'/api/v47/delete/execute',{method:'POST',headers:{authorization:'Bearer token','content-type':'application/json'},body:JSON.stringify(body)});
 assert.equal(denied.status,409,'Inactive or missing school/Admin inventory must fail closed');
 assert.equal(writes,0,'Rejected requests must not write backup, lock or academic records');
});
console.log('PASS V47 Delete HTTP route: disabled default, auth, method/content-type, exact confirmation, fail-closed school scope and zero rejected writes');

const schoolId='300160001';let frozen=false,freezeWrites=0;
const mockFirestore={
 doc:path=>({path}),
 runTransaction:async callback=>callback({
  get:async ref=>({exists:ref.path==='schools/'+schoolId,data:()=>({id:schoolId,active:true,academicWriteFrozen:frozen})}),
  set:()=>{freezeWrites++},create:()=>{freezeWrites++},update:()=>{freezeWrites++},delete:()=>{freezeWrites++}
 })
};
const guarded=createV47SchoolWriteFreezeFirestore(mockFirestore,schoolId);
await guarded.runTransaction(async tx=>tx.set({path:'schools/'+schoolId+'/students/s1'},{schoolId}));
assert.equal(freezeWrites,1,'Open school must permit guarded Admin SDK transaction');
frozen=true;
await assert.rejects(guarded.runTransaction(async tx=>tx.delete({path:'schools/'+schoolId+'/students/s1'})),/frozen/i);
assert.equal(freezeWrites,1,'Frozen school must reject trusted Admin SDK writes before mutation');
assert.throws(()=>guarded.batch(),/transaction/i,'Guarded server APIs may not bypass the freeze with unguarded batches');
for(const path of ['node-student-write-handler.mjs','node-student-import-handler.mjs','node-atomic-attendance-handler.mjs','node-teacher-assignment-handler.mjs','node-publication-stage-handler.mjs','node-publication-commit-handler.mjs']){
 const source=await import('node:fs/promises').then(fs=>fs.readFile(new URL('../src/v47/'+path,import.meta.url),'utf8'));
 assert.ok(source.includes('createV47SchoolWriteFreezeFirestore'),path+' must enforce the trusted Delete write freeze');
}
console.log('PASS V47 trusted Admin SDK write freeze: transaction lock read, frozen denial, no batch bypass and all write routes guarded');

const priorProxy=process.env.V47_TRUSTED_HTTPS_PROXY;
process.env.V47_TRUSTED_HTTPS_PROXY='render';
try{
 await withServer({auth,firestore},async base=>{
  const plain=await fetch(base+'/api/v47/delete/execute',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  assert.equal(plain.status,400,'Render Delete requests must be HTTPS-forwarded');
  const secure=await fetch(base+'/api/v47/delete/execute',{method:'POST',headers:{'content-type':'application/json','x-forwarded-proto':'https'},body:JSON.stringify(body)});
  assert.equal(secure.status,503,'HTTPS forwarding does not bypass the default-disabled execution gate');
  assert.equal(writes,0,'HTTPS gate tests must not write');
 });
}finally{
 if(priorProxy===undefined)delete process.env.V47_TRUSTED_HTTPS_PROXY;
 else process.env.V47_TRUSTED_HTTPS_PROXY=priorProxy;
}
console.log('PASS V47 trusted Render HTTPS proxy: plain HTTP Delete denied and HTTPS still respects disabled execution');
