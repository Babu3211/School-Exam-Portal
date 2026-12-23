import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inventoryReleaseCI} from './audit-release-ci-evidence.mjs';
const commit='a'.repeat(40),repository='Babu3211/School-Exam-Portal',branch='smss-v47-multischool-work';
const base={head_sha:commit,head_branch:branch,event:'push',repository:{full_name:repository},status:'completed',conclusion:'success'};
const names=['v47-full-verification','v47-browser-emulator-e2e','v47-core-regressions','v47-import-security','v47-preview-build'];
const runs=names.map((name,i)=>({...base,id:100+i,path:'.github/workflows/'+name+'.yml'}));
runs[0].conclusion='failure'; // release readiness can be blocked while regression passed
const jobs={100:[{id:201,run_id:100,name:'full-v47',status:'completed',conclusion:'success'},{id:202,run_id:100,name:'release-readiness',status:'completed',conclusion:'failure'}],101:[{id:203,run_id:101,name:'chromium-two-schools',status:'completed',conclusion:'success'}]};
const get=async p=>{
 if(p.startsWith('/actions/runs?'))return {workflow_runs:runs};
 const id=Number(p.split('/')[3]);return {jobs:jobs[id],total_count:jobs[id]?.length};
};
let report=await inventoryReleaseCI({commit,get});
assert.equal(report.automatedEvidenceComplete,true);
assert.equal(report.productionReady,false);
assert.equal(report.authorization,'NONE');
assert.equal(report.results[0].jobId,201);
assert.equal(report.remaining.length,6);
runs[2].head_sha='b'.repeat(40);
report=await inventoryReleaseCI({commit,get});assert.equal(report.results[2].status,'NOT_VERIFIED');assert.equal(report.automatedEvidenceComplete,false);
runs[2].head_sha=commit;runs[3].status='in_progress';
report=await inventoryReleaseCI({commit,get});assert.equal(report.results[3].status,'PENDING');
runs[3].status='completed';jobs[100][0].conclusion='failure';
report=await inventoryReleaseCI({commit,get});assert.equal(report.results[0].status,'NOT_VERIFIED');
await assert.rejects(inventoryReleaseCI({commit:'main',get}),/Exact source SHA/);
// A release accepts only a first attempt of the browser E2E, so a slow install must not use up its time.
assert.ok(Number(/timeout-minutes: (\d+)/.exec(readFileSync(new URL('../.github/workflows/v47-browser-emulator-e2e.yml',import.meta.url),'utf8'))[1])>=25);
console.log('PASS exact commit CI evidence, wrong commit rejection, pending status and no production authorization');
