import assert from 'node:assert/strict';
import {planHistoricalNonMarkCreates,reviewedHistoricalCreateBatches} from './historical-nonmark-migration-plan.mjs';
const s=x=>({stringValue:x}),n=x=>({integerValue:String(x)}),b=x=>({booleanValue:x});
const schoolId='87654321',projectId='demo-smss-v47-history-test';
const school={id:s(schoolId),active:b(true),rosterManifestMode:s('ready')},student={id:'p1',fields:{schoolId:s(schoolId),class:s('4')}};
const observation={studentId:s('p1'),className:s('कक्षा ४'),academicYear:s('2083'),subject:s('गणित'),unit:s('सङ्ख्या'),topic:s('सिकाइ उपलब्धि'),stage:s('support'),date:s('2083-05-12'),level:n(3),feedback:s('थप सहायता')};
const attendance={academicYear:s('2083'),className:s('4'),date:s('2026-08-28'),attendanceType:s('daily'),students:{arrayValue:{values:[{mapValue:{fields:{studentId:s('p1'),status:s('leave')}}}]}},totalStudents:n(1),presentCount:n(0),absentCount:n(0),leaveCount:n(1)};
const args={schoolId,school,students:[student],sourceReadTime:'2026-12-01T00:00:00Z',archiveDigest:'a'.repeat(64),source:{attendance:[{id:'a',fields:attendance}],cdc_observations:[{id:'c',fields:observation}]},target:{attendance:[],cdc_observations:[]}};
const plan=planHistoricalNonMarkCreates(args);
assert.equal(plan.creates.length,2);assert.equal(plan.writeAuthorized,false);
const options={plan,expectedDigest:plan.digest,expectedCount:2,projectId};
const batches=reviewedHistoricalCreateBatches(options);
assert.equal(batches.length,1);assert.equal(batches[0].length,2);
assert.ok(batches[0].every(x=>x.currentDocument.exists===false));
assert.deepEqual(batches[0][1].update.fields,{...observation,schoolId:s(schoolId)});
assert.throws(()=>reviewedHistoricalCreateBatches({...options,expectedDigest:'b'.repeat(64)}),/reviewed plan/);
assert.throws(()=>reviewedHistoricalCreateBatches({...options,projectId:'smss-exam-portal-v47'}),/Wrong target/);
assert.throws(()=>reviewedHistoricalCreateBatches({...options,plan:{...plan,creates:plan.creates.map(x=>({...x,id:'other'}))}}),/reviewed plan/);
assert.throws(()=>planHistoricalNonMarkCreates({...args,target:{...args.target,cdc_observations:[{id:'other',fields:{...observation,schoolId:s(schoolId)}}]}}),/Alternate/);
assert.throws(()=>planHistoricalNonMarkCreates({...args,source:{...args.source,cdc_observations:[{id:'c',fields:{...observation,level:n(5)}}]}}),/level/);
assert.throws(()=>planHistoricalNonMarkCreates({...args,students:[]}),/student dependency/);
assert.throws(()=>planHistoricalNonMarkCreates({...args,source:{...args.source,marks:[]}}),/Only attendance/);
const existing={...args,target:{attendance:[{id:'a',fields:{...attendance,schoolId:s(schoolId)}}],cdc_observations:[]}};
assert.equal(planHistoricalNonMarkCreates(existing).creates.length,1);
assert.throws(()=>planHistoricalNonMarkCreates({...existing,target:{...existing.target,attendance:[{id:'a',fields:{...attendance,schoolId:s(schoolId),leaveCount:n(0)}}]}}),/no overwrite/);
console.log('PASS historical create-only plan: exact typed Unicode, leave, additional support, conflicts, digest, target scope, no marks');
const host=process.env.FIRESTORE_EMULATOR_HOST;
if(!host){if(process.env.V47_REQUIRE_HISTORY_EMULATOR==='true')throw Error('Emulator required');console.log('SKIP emulator outside isolated workflow')}
else{
 if(!['127.0.0.1:8081','localhost:8081'].includes(host)||projectId!=='demo-smss-v47-history-test')throw Error('Only isolated local emulator');
 const root='http://'+host+'/v1/projects/'+projectId+'/databases/(default)/documents';
 const commit=writes=>fetch(root+':commit',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer owner'},body:JSON.stringify({writes})});
 const get=name=>fetch('http://'+host+'/v1/'+name,{headers:{Authorization:'Bearer owner'}});
 const created=await commit(batches[0]);
 assert.equal(created.ok,true,'Local emulator create-only HTTP '+created.status);
 for(const w of batches[0]){const response=await get(w.update.name);assert.equal(response.ok,true);assert.deepEqual((await response.json()).fields,w.update.fields)}
 const collision={...batches[0][0],update:{...batches[0][0].update,fields:{...attendance,schoolId:s(schoolId),leaveCount:n(0)}}};
 const newDoc={...batches[0][1],update:{...batches[0][1].update,name:batches[0][1].update.name+'-new'}};
 assert.equal((await commit([collision,newDoc])).ok,false);
 assert.equal((await get(newDoc.update.name)).status,404);
 assert.deepEqual((await (await get(batches[0][0].update.name)).json()).fields,batches[0][0].update.fields);
 console.log('PASS real emulator atomic create-only commit and collision rollback; original evidence preserved');
}
