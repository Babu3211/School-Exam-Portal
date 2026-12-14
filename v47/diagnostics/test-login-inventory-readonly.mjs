import assert from 'node:assert/strict';
import {readLoginInventory} from './login-inventory-readonly.mjs';
const root='projects/smss-exam-portal-v47/databases/(default)/documents';
const school=root+'/schools/300160003';
const record=(name,fields)=>({name,fields});
const registry=record(school,{id:{stringValue:'300160003'},active:{booleanValue:true}});
const profile=record(school+'/school_settings/profile',{schoolId:{stringValue:'300160003'}});
const response=(status,body)=>({ok:status===200,status,json:async()=>body});
const run=async replies=>{
 const calls=[];
 const promise=readLoginInventory({token:'TEST_PRIVATE_TOKEN',fetcher:async(url,options)=>{
  calls.push({path:decodeURIComponent(url.pathname),query:url.searchParams});
  assert.equal(url.hostname,'firestore.googleapis.com');assert.equal(options.method,'GET');assert.equal(options.redirect,'error');
  assert.ok(replies.length,'Unexpected retry');return replies.shift();
 }});
 return {promise,calls};
};
{
 const {promise,calls}=await run([response(429,{error:{status:'RESOURCE_EXHAUSTED',message:'PRIVATE_VALUE'}})]);
 await assert.rejects(promise,e=>e.audit.category==='RATE_OR_QUOTA_LIMIT'&&e.audit.stage==='registry'&&e.audit.requests===1&&!JSON.stringify(e.audit).includes('PRIVATE_VALUE'));
 assert.equal(calls.length,1);
}
{
 const {promise,calls}=await run([response(200,registry),response(429,{error:{status:'RESOURCE_EXHAUSTED'}})]);
 await assert.rejects(promise,e=>e.audit.stage==='profile'&&e.audit.requests===2);
 assert.equal(calls.length,2);
}
{
 const member=record(school+'/members/test',{uid:{stringValue:'test'},schoolId:{stringValue:'300160003'},role:{stringValue:'teacher'},active:{booleanValue:true}});
 const {promise,calls}=await run([response(200,registry),response(200,profile),response(200,{documents:[member],nextPageToken:'next'}),response(200,{}),response(200,{})]);
 const r=await promise;assert.equal(r.requests,5);assert.equal(r.members.length,1);assert.equal(r.members[0].data.active,true);assert.equal(calls[3].query.get('pageSize'),'100');assert.equal(calls[3].query.get('pageToken'),'next');assert.equal(calls[0].query.getAll('mask.fieldPaths').length,2);
}
{
 const {promise,calls}=await run([response(200,registry),response(200,profile),...Array.from({length:6},(_,i)=>response(200,{nextPageToken:'page'+i}))]);
 await assert.rejects(promise,e=>e.audit.category==='REQUEST_CAP'&&e.audit.requests===8);
 assert.equal(calls.length,8);
}
{
 const {promise,calls}=await run([response(404,{error:{status:'NOT_FOUND'}})]);
 await assert.rejects(promise,e=>e.audit.category==='SCHOOL_REGISTRY_INVALID');
 assert.equal(calls.length,1);
}
console.log('PASS bounded serial login inventory, quota stop without retries, masked reads, pagination and sanitized diagnostics');
