import assert from 'node:assert/strict';
import {planHistoricalNonMarkCreates,reviewedHistoricalCreateBatches,revalidateHistoricalReview,compareHistoricalArchiveCoverage} from './historical-nonmark-migration-plan.mjs';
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
const fresh=planHistoricalNonMarkCreates({...args,sourceReadTime:'2026-12-01T00:00:30Z'});
const check={freshPlan:fresh,expectedReviewDigest:plan.reviewDigest,expectedCount:2,projectId,now:Date.parse('2026-12-01T00:00:45Z')};
assert.equal(fresh.reviewDigest,plan.reviewDigest);
assert.notEqual(fresh.digest,plan.digest);
assert.equal(revalidateHistoricalReview(check).writeAuthorized,false);
assert.throws(()=>revalidateHistoricalReview({...check,now:Date.parse('2026-12-01T00:05:00Z')}),/Fresh snapshot/);
const changed=planHistoricalNonMarkCreates({...args,sourceReadTime:fresh.sourceReadTime,source:{...args.source,cdc_observations:[{id:'c',fields:{...observation,level:n(4)}}]}});
assert.throws(()=>revalidateHistoricalReview({...check,freshPlan:changed}),/Reviewed content changed/);
const unrelated={id:'target-only',fields:{...observation,schoolId:s(schoolId),date:s('2083-05-13')}};
const changedTarget=planHistoricalNonMarkCreates({...args,sourceReadTime:fresh.sourceReadTime,target:{...args.target,cdc_observations:[unrelated]}});
assert.throws(()=>revalidateHistoricalReview({...check,freshPlan:changedTarget}),/Reviewed content changed/);
const changedRoster=planHistoricalNonMarkCreates({...args,sourceReadTime:fresh.sourceReadTime,students:[student,{id:'p2',fields:{...student.fields}}]});
assert.throws(()=>revalidateHistoricalReview({...check,freshPlan:changedRoster}),/Reviewed content changed/);
console.log('PASS reviewed content stable across snapshot time; changed source, target, roster and stale snapshot refused');
// Match the live candidate count with fully synthetic rows. No actual pupil data.
const manySource={
 attendance:Array.from({length:3},(_,i)=>({id:'batch'+i,fields:{...attendance,date:s('2026-08-2'+(i+1))}})),
 cdc_observations:Array.from({length:598},(_,i)=>({id:'obs'+String(i).padStart(4,'0'),fields:{...observation,topic:s('नमुना उपलब्धि '+i)}}))
};
const manyArgs={...args,schoolId:'87654322',school:{...school,id:s('87654322')},students:[{...student,fields:{...student.fields,schoolId:s('87654322')}}],source:manySource};
const manyPlan=planHistoricalNonMarkCreates(manyArgs);
const manyBatches=reviewedHistoricalCreateBatches({plan:manyPlan,expectedDigest:manyPlan.digest,expectedCount:601,projectId});
assert.equal(manyBatches.length,16);
assert.deepEqual(manyBatches.map(x=>x.length),[...Array(15).fill(40),1]);
const recoveredTarget={attendance:[],cdc_observations:[]};
for(const x of manyPlan.creates.slice(0,40))recoveredTarget[x.collection].push({id:x.id,fields:x.fields});
const recovered=planHistoricalNonMarkCreates({...manyArgs,target:recoveredTarget});
assert.equal(recovered.creates.length,561);
assert.notEqual(recovered.reviewDigest,manyPlan.reviewDigest);
assert.throws(()=>revalidateHistoricalReview({freshPlan:recovered,expectedReviewDigest:manyPlan.reviewDigest,expectedCount:601,projectId,now:Date.parse(args.sourceReadTime)}),/Reviewed content changed/);
const largeSource={attendance:[],cdc_observations:Array.from({length:6},(_,i)=>({id:'large'+i,fields:{...observation,topic:s('large '+i),evidence:s('क'.repeat(290000))}}))};
const largePlan=planHistoricalNonMarkCreates({...args,source:largeSource});
const largeBatches=reviewedHistoricalCreateBatches({plan:largePlan,expectedDigest:largePlan.digest,expectedCount:6,projectId});
assert.ok(largeBatches.length>1);
assert.ok(largeBatches.every(x=>Buffer.byteLength(JSON.stringify({writes:x}),'utf8')<=4*1024*1024));
console.log('PASS 601 synthetic records in 16 groups; changed partial target requires new review; UTF-8 request byte cap');
// Read-only private archive coverage: exact typed values, newly created and
// edited records, and archive-only records. No identifiers in the result.
{
 const archived=structuredClone(args.source);
 const exact=compareHistoricalArchiveCoverage({source:args.source,archive:archived});
 assert.equal(exact.currentScopedFieldsCovered,true);
 assert.equal(exact.fullBackupVerified,false);assert.equal(exact.restoreVerified,false);
 assert.equal(exact.writeAuthorized,false);
 const delta={attendance:[{id:'other',fields:attendance}],cdc_observations:[{id:'c',fields:{...observation,level:n(4)}}]};
 const report=compareHistoricalArchiveCoverage({source:args.source,archive:delta});
 assert.deepEqual(report.byCollection.attendance,{source:1,archived:1,exact:0,changed:0,missing:1,archiveOnly:1});
 assert.deepEqual(report.byCollection.cdc_observations,{source:1,archived:1,exact:0,changed:1,missing:0,archiveOnly:0});
 assert.equal(report.currentScopedFieldsCovered,false);
 assert.doesNotMatch(JSON.stringify(report),/p1|सिकाइ|feedback/);
 assert.throws(()=>compareHistoricalArchiveCoverage({source:args.source,archive:{...archived,marks:[]}}),/Only attendance/);
 assert.throws(()=>compareHistoricalArchiveCoverage({source:args.source,archive:{...archived,attendance:[archived.attendance[0],archived.attendance[0]]}}),/duplicate/);
 assert.deepEqual(archived,args.source);
 console.log('PASS scoped archive coverage: exact original typed fields, drift and missing records, no restore or write claim');
}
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
 // Apply one group, inject a collision into a later group and verify its atomic refusal.
 // Then re-plan from the exact observed synthetic destination before completing.
 assert.equal((await commit(manyBatches[0])).ok,true);
 const next=manyBatches[1];
 assert.equal((await commit([manyBatches[0][0],...next])).ok,false);
 assert.equal((await get(next[0].update.name)).status,404);
 const rootSchool=root+'/schools/'+manyArgs.schoolId;
 async function readSyntheticTarget(){
  const inventory={};
  for(const collection of ['attendance','cdc_observations']){
   const rows=[],seen=new Set(),tokens=new Set();let pageToken;
   do{
    const params=new URLSearchParams({pageSize:'100',...(pageToken?{pageToken}:{})});
    const response=await fetch(rootSchool+'/'+collection+'?'+params,{headers:{Authorization:'Bearer owner'}});
    assert.equal(response.ok,true,'Synthetic list HTTP '+response.status);
    const data=await response.json();
    for(const d of data.documents??[]){
     const prefix='projects/'+projectId+'/databases/(default)/documents/schools/'+manyArgs.schoolId+'/'+collection+'/';
     assert.ok(d.name.startsWith(prefix));
     const id=d.name.slice(prefix.length);
     assert.ok(id&&!id.includes('/')&&!seen.has(id));
     seen.add(id);rows.push({id,fields:d.fields});
     assert.ok(rows.length<=800);
    }
    pageToken=data.nextPageToken;
    if(pageToken){assert.ok(!tokens.has(pageToken));tokens.add(pageToken);assert.ok(tokens.size<=20)}
   }while(pageToken);
   inventory[collection]=rows;
  }
  return inventory;
 }
 const actualTarget=await readSyntheticTarget();
 const resume=planHistoricalNonMarkCreates({...manyArgs,target:actualTarget});
 assert.equal(resume.creates.length,561);
 assert.equal(resume.reviewDigest,recovered.reviewDigest);
 // Synthetic rehearsal only: the remaining plan is separately reviewed here.
 for(const group of reviewedHistoricalCreateBatches({plan:resume,expectedDigest:resume.digest,expectedCount:561,projectId})){
  const response=await commit(group);assert.equal(response.ok,true,'Synthetic resume HTTP '+response.status);
 }
 const finalTarget=await readSyntheticTarget();
 const finalPlan=planHistoricalNonMarkCreates({...manyArgs,target:finalTarget});
 assert.equal(finalPlan.creates.length,0);
 assert.equal(finalPlan.summary.attendance.matched,3);
 assert.equal(finalPlan.summary.cdc_observations.matched,598);
 console.log('PASS emulator 601-record interrupted migration, separate remainder review, final exact typed parity');

}
