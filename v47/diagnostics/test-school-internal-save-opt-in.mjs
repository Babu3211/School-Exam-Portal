import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {activationPlan,activateSchool,schoolSaveApiFailure} from './activate-school-internal-save.mjs';
const project='smss-exam-portal-v47',sid='300160003',path='projects/'+project+'/databases/(default)/documents/schools/'+sid;
const base={name:path,updateTime:'2026-12-14T00:00:00.000000Z',fields:{id:{stringValue:sid},active:{booleanValue:true},rosterManifestMode:{stringValue:'ready'}}};
const enabled={...base,fields:{...base.fields,sparkReviewedClassSavesEnabled:{booleanValue:true},sparkAssignedTeacherInternalSaveEnabled:{booleanValue:true}}};
const rule={rulesetName:'projects/'+project+'/rulesets/test'};
const source={source:{files:[{content:readFileSync(new URL('../firestore.rules',import.meta.url),'utf8')}]}};
assert.deepEqual(activationPlan(base).prior,{sparkReviewedClassSavesEnabled:null,sparkAssignedTeacherInternalSaveEnabled:null});
assert.equal(activationPlan(enabled).alreadyEnabled,true);
assert.deepEqual(activationPlan(base).patch,{fields:{sparkReviewedClassSavesEnabled:{booleanValue:true},sparkAssignedTeacherInternalSaveEnabled:{booleanValue:true}}});
assert.equal(activationPlan({...base,fields:{...base.fields,sparkReviewedClassSavesEnabled:{booleanValue:true}}}).alreadyEnabled,false);
for(const fields of [{...base.fields,academicWriteFrozen:{booleanValue:true}},{...base.fields,rosterManifestMode:{stringValue:'legacy'}},{...base.fields,active:{booleanValue:false}},{...base.fields,sparkReviewedClassSavesEnabled:{stringValue:'true'}},{...base.fields,sparkAssignedTeacherInternalSaveEnabled:{stringValue:'true'}}])assert.throws(()=>activationPlan({...base,fields}));
assert.throws(()=>activationPlan({...base,name:path+'x'}));
async function run(responses,apply){
 const calls=[],receipts=[];
 const result=await activateSchool({apply,receipt:r=>receipts.push(r),call:async(service,p,method='GET',body)=>{calls.push({service,p,method,body});assert.ok(responses.length,'Unexpected retry');return responses.shift()}});
 return {calls,receipts,result};
}
const inspect=await run([rule,source,base],false);
assert.equal(inspect.calls.length,3);assert.equal(inspect.result.enabled,false);assert.equal(inspect.result.changed,false);
const changed=await run([rule,source,base,rule,enabled,enabled],true);
assert.equal(changed.calls.length,6);assert.equal(changed.calls.filter(c=>c.method==='PATCH').length,1);
assert.deepEqual(changed.calls[4].body,{fields:{sparkReviewedClassSavesEnabled:{booleanValue:true},sparkAssignedTeacherInternalSaveEnabled:{booleanValue:true}}});
const params=new URLSearchParams(changed.calls[4].p.split('?')[1]);
assert.deepEqual(params.getAll('updateMask.fieldPaths'),['sparkReviewedClassSavesEnabled','sparkAssignedTeacherInternalSaveEnabled']);assert.equal(params.get('currentDocument.updateTime'),base.updateTime);
assert.equal(changed.receipts[0].state,'before write');assert.equal(changed.receipts[1].state,'verified');assert.equal(changed.result.enabled,true);
const repeat=await run([rule,source,enabled],true);assert.equal(repeat.calls.length,3);assert.equal(repeat.result.changed,false);
await assert.rejects(run([rule,{source:{files:[{content:'other'}]}}],true),/fingerprint/);
await assert.rejects(run([rule,source,base,{rulesetName:rule.rulesetName+'changed'}],true),/Rules changed/);
console.log('PASS exact school opt-in, inspect-only, CAS, single-field write, readback, already enabled no-op, frozen school and Rules drift rejection');

const sensitive={error:{status:'RESOURCE_EXHAUSTED',message:'arbitrary private identifier',details:[{metadata:{private:'secret'}}]}};
assert.equal(schoolSaveApiFailure(3,429,sensitive),'Firestore school read HTTP 429 RATE_OR_QUOTA_LIMIT RESOURCE_EXHAUSTED; stop without retry');
assert.equal(schoolSaveApiFailure(1,429,null),'Rules release HTTP 429 RATE_OR_QUOTA_LIMIT; stop without retry');
assert.doesNotMatch(schoolSaveApiFailure(3,429,sensitive),/private|secret/);
console.log('PASS safe exact API phase and quota classification without raw error details');
