import assert from 'node:assert/strict';
import {reviewOrImportStudents} from './server-atomic-student-import.mjs';
import {STUDENT_EXCEL_HEADERS as headers} from './v46-student-excel-schema.mjs';
const schoolId='12345',actorUid='admin1',root='schools/'+schoolId;
const row=(id,admission,cls='5',sid=schoolId)=>headers.map(h=>({'IEMIS Code':sid,'Student IEMIS Id':id,'Admission Number':admission,'Student Name':'New Student '+id,'Class':cls}[h]??''));
function fixture(mode='legacy'){
 const docs=new Map([[root,{id:schoolId,active:true,rosterManifestMode:mode}],[root+'/members/'+actorUid,{uid:actorUid,schoolId,active:true,role:'school_admin'}],[root+'/students/old',{schoolId,name:'Existing Student',class:'5',studentIEMISId:'0001',admissionNumber:'A1',active:true}],['schools/99999/students/other',{schoolId:'99999',name:'Foreign',class:'5',studentIemisId:'0002'}]]);
 if(mode==='ready')for(const cls of ['5','6'])docs.set(root+'/class_roster_manifests/'+cls,{schoolId,classId:cls,version:2,ids:cls==='5'?['old']:[],names:cls==='5'?{old:'Existing Student'}:{}});
 let commits=0,writes=0,fail=false;
 const firestore={doc:path=>({path}),collection:path=>({orderBy:()=>({limit:limit=>({query:path,limit})})}),runTransaction:async callback=>{
  const pending=[];
  const get=async ref=>{
   assert.equal(pending.length,0,'All reads before writes');
   if(ref.query){assert.equal(ref.query,root+'/students');assert.equal(ref.limit,5001);return {docs:[...docs].filter(([p])=>p.startsWith(ref.query+'/')).map(([p,v])=>({ref:{path:p},id:p.split('/').at(-1),data:()=>structuredClone(v)}))}}
   return {exists:docs.has(ref.path),ref,data:()=>structuredClone(docs.get(ref.path))};
  };
  const result=await callback({get,create:(ref,value)=>{assert.ok(!docs.has(ref.path));pending.push([ref.path,value])},set:(ref,value)=>pending.push([ref.path,value])});
  if(fail&&pending.length)throw Error('Simulated commit failure');
  if(pending.length){commits++;writes+=pending.length;for(const [p,v] of pending)docs.set(p,structuredClone(v))}
  return result;
 }};
 return {docs,firestore,get commits(){return commits},get writes(){return writes},fail:()=>{fail=true}};
}
const cells=[headers,row('0002','A2'),row('0003','A3','6')];
const run=(f,overrides={})=>reviewOrImportStudents({firestore:f.firestore,schoolId,actorUid,cells,...overrides});
for(const mode of ['legacy','ready']){
 const f=fixture(mode),before=structuredClone(f.docs);
 const review=await run(f);assert.equal(review.count,2);assert.equal(review.committed,false);assert.equal(f.writes,0);
 const result=await run(f,{reviewDigest:review.reviewDigest});assert.equal(result.committed,true);assert.equal(f.commits,1);assert.equal(f.writes,mode==='ready'?4:2);
 assert.deepEqual(f.docs.get(root+'/students/old'),before.get(root+'/students/old'));
 assert.deepEqual(f.docs.get('schools/99999/students/other'),before.get('schools/99999/students/other'));
 if(mode==='ready')for(const cls of ['5','6']){
  const manifest=f.docs.get(root+'/class_roster_manifests/'+cls);
  assert.equal(manifest.version,3);assert.equal(manifest.ids.length,cls==='5'?2:1);assert.equal(Object.keys(manifest.names).length,manifest.ids.length);
 }
 await assert.rejects(run(f,{reviewDigest:review.reviewDigest}),/Duplicate/);
}
for(const mutate of [
 f=>f.docs.get(root+'/members/'+actorUid).role='viewer',
 f=>f.docs.get(root+'/members/'+actorUid).active=false,
 f=>f.docs.get(root).active=false,
 f=>f.docs.set(root+'/students/race',{schoolId,name:'Concurrent Student',class:'5',active:true,studentIemisId:'0002'}),
 f=>f.docs.set(root+'/students/other',{schoolId,name:'Concurrent Student',class:'6',active:true,admissionNo:'A3'}),
 f=>f.docs.set(root+'/students/unrelated',{schoolId,name:'Concurrent Student',class:'6',active:true,studentIemisId:'999'}),
]){
 const f=fixture(),review=await run(f);mutate(f);await assert.rejects(run(f,{reviewDigest:review.reviewDigest}));assert.equal(f.writes,0);
}
{
 const f=fixture('ready'),review=await run(f);f.fail();await assert.rejects(run(f,{reviewDigest:review.reviewDigest}),/commit failure/);assert.equal(f.writes,0);
}
{
 const f=fixture('ready'),review=await run(f);f.docs.get(root+'/class_roster_manifests/5').version++;await assert.rejects(run(f,{reviewDigest:review.reviewDigest}),/changed after review/);assert.equal(f.writes,0);
}
for(const bad of [[headers,row('0001','new')],[headers,row('new','A1')],[headers,row('','')],[headers,row('new','new','5','99999')],[headers,row('same','A2'),row('same','A3')],[headers,...Array.from({length:101},(_,i)=>row('id'+i,'a'+i))]]){
 const f=fixture();await assert.rejects(run(f,{cells:bad}));assert.equal(f.writes,0);
}
{
 const f=fixture('locked');await assert.rejects(run(f),/locked/);assert.equal(f.writes,0);
}
console.log('PASS atomic student import: reviewed create-only legacy and ready rosters, repeat/duplicate/foreign/revoked/stale rejection, rollback, 100-row limit');

import {createServer} from 'node:http';
import {once} from 'node:events';
import {createV47NodeStudentImportHandler} from '../src/v47/node-student-import-handler.mjs';
import {requestStudentImport,studentImportAvailable} from './student-import-client.mjs';
{
 const f=fixture(),auth={verifyIdToken:async(token,revoked)=>{assert.equal(revoked,true);return {uid:token}}};
 const server=createServer(createV47NodeStudentImportHandler({auth,firestore:f.firestore,studentImportEnabled:true}));
 server.listen(0,'127.0.0.1');await once(server,'listening');
 try{
  const url='http://127.0.0.1:'+server.address().port;
  const fetchImpl=(path,options)=>fetch(url+path,options);
  const req={schoolId,cells,reviewDigest:null};
  const post=(body=req,token=actorUid)=>fetchImpl('/api/v47/students/import',{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
  assert.equal((await post(req,null)).status,401);
  assert.equal((await post({...req,actorUid})).status,400);
  assert.equal((await post(req,'viewer')).status,403);
  const args={schoolId,cells,getIdToken:async()=>actorUid,fetchImpl,assertCurrent:()=>{}};
  const review=await requestStudentImport(args);assert.equal(f.writes,0);
  const result=await requestStudentImport({...args,reviewDigest:review.reviewDigest});assert.equal(result.committed,true);assert.equal(f.commits,1);
  await assert.rejects(requestStudentImport({...args,reviewDigest:review.reviewDigest}));
 }finally{await new Promise(resolve=>server.close(resolve))}
 const disabled=createServer(createV47NodeStudentImportHandler({auth,firestore:f.firestore}));
 disabled.listen(0,'127.0.0.1');await once(disabled,'listening');
 try{assert.equal((await fetch('http://127.0.0.1:'+disabled.address().port+'/api/v47/students/import',{method:'POST'})).status,503)}finally{await new Promise(resolve=>disabled.close(resolve))}
 assert.equal(await studentImportAvailable(async()=>({ok:true,json:async()=>({format:'smss-v47-runtime-status-v1',version:'V47',studentImportEnabled:true})})),true);
 assert.equal(await studentImportAvailable(async()=>({ok:true,json:async()=>({studentImportEnabled:true})})),false);
 assert.equal(await studentImportAvailable(async()=>{throw Error('offline')}),false);
}
console.log('PASS authenticated student import HTTP review and commit, default disabled, same-origin client verification');

{
 const f=fixture('ready'),review=await run(f);
 f.docs.get(root).academicWriteFrozen=true;
 await assert.rejects(run(f,{reviewDigest:review.reviewDigest}),/maintenance/);
 assert.equal(f.writes,0);
 f.docs.get(root).academicWriteFrozen=false;
 assert.equal((await run(f,{reviewDigest:review.reviewDigest})).committed,true);
}
