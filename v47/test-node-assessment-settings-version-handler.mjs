import assert from 'node:assert/strict';
import {createV47AssessmentSettingsVersionHandler} from '../src/v47/node-assessment-settings-version-handler.mjs';
const schoolId='300160003',classId='9',subjectId='computer',examId='final',id='9_computer_final',uid='adminA';
const base='schools/'+schoolId+'/';
const data=new Map([
 [base.slice(0,-1),{id:schoolId,active:true}],
 [base+'members/'+uid,{uid,schoolId,role:'school_admin',active:true}],
 [base+'subjects/'+subjectId,{schoolId,class:classId,active:true}],
 [base+'mark_settings/'+id,{id,schoolId,classId,subjectId,examId,active:true,components:[{key:'internal',name:'Internal',fullMarks:4},{key:'practical',name:'Practical',fullMarks:36},{key:'term',name:'Term',fullMarks:10}]}]
]);
const firestore={
 doc:path=>({path}),
 runTransaction:async callback=>{
  const writes=[];
  const tx={get:async ref=>{const value=data.get(ref.path);return {exists:value!==undefined,data:()=>value};},
   create:(ref,value)=>{if(data.has(ref.path))throw Error('already exists');writes.push(['create',ref.path,value]);},
   set:(ref,value)=>writes.push(['set',ref.path,value])};
  const result=await callback(tx);
  for(const [kind,path,value] of writes){if(kind==='create'&&data.has(path))throw Error('already exists');data.set(path,value);}
  return result;
 }
};
const auth={verifyIdToken:async token=>{assert.equal(token,'token');return {uid,firebase:{sign_in_provider:'password'}};}};
function response(){return {headers:{},setHeader(k,v){this.headers[k]=v;},end(v){this.body=JSON.parse(v);this.writableEnded=true;}};}
async function call(handler,body){const res=response(),req={url:'/api/v47/assessment-settings/version',method:'POST',headers:{authorization:'Bearer token','content-type':'application/json'},async *[Symbol.asyncIterator](){yield Buffer.from(JSON.stringify(body));}};await handler(req,res);return res;}
const body={schoolId,classId,subjectId,examId,expectedVersion:1,components:[{key:'internal',name:'Internal',fullMarks:5},{key:'practical',name:'Practical',fullMarks:35},{key:'term',name:'Term',fullMarks:10}]};
const disabled=await call(createV47AssessmentSettingsVersionHandler({auth,firestore}),body);
assert.equal(disabled.statusCode,503);
assert.equal(data.has(base+'mark_settings_heads/'+id),false);
const handler=createV47AssessmentSettingsVersionHandler({auth,firestore,editEnabled:true});
const first=await call(handler,body);
assert.equal(first.statusCode,200);assert.equal(first.body.saved,true);assert.equal(first.body.result.activeVersion,2);
const v1=data.get(base+'mark_settings/'+id+'/versions/'+id+'_v1');
const v2=data.get(base+'mark_settings/'+id+'/versions/'+id+'_v2');
assert.equal(v1.components[0].fullMarks,4);assert.equal(v2.components[0].fullMarks,5);
assert.equal(data.get(base+'mark_settings_heads/'+id).versionId,id+'_v2');
const second=await call(handler,{...body,expectedVersion:2,components:[{key:'internal',name:'Internal',fullMarks:6},{key:'practical',name:'Practical',fullMarks:34},{key:'term',name:'Term',fullMarks:10}]});
assert.equal(second.statusCode,200);assert.equal(second.body.result.activeVersion,3);
assert.equal(data.get(base+'mark_settings/'+id+'/versions/'+id+'_v2').components[0].fullMarks,5);
assert.equal(data.get(base+'mark_settings/'+id+'/versions/'+id+'_v3').components[0].fullMarks,6);
assert.equal(data.get(base+'mark_settings_heads/'+id).versionId,id+'_v3');
const stale=await call(handler,{...body,expectedVersion:2});
assert.equal(stale.statusCode,403);
const deniedAuth=createV47AssessmentSettingsVersionHandler({auth:{verifyIdToken:async()=>({uid:'bad'})},firestore,editEnabled:true});
const denied=await call(deniedAuth,{...body,expectedVersion:3});
assert.equal(denied.statusCode,403);
console.log('PASS gated Admin-only Assessment Settings edit: legacy v1 retained, immutable v2/v3, CAS pointer, stale edit denied');
