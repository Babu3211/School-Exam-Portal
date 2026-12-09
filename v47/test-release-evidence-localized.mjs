import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
const r=spawnSync(process.execPath,[new URL('./release-evidence-report.mjs',import.meta.url).pathname],{encoding:'utf8'});
assert.equal(r.status,1,'Static evidence must never authorize production');
const report=JSON.parse(r.stdout);
assert.equal(report.productionReady,false);
const status=n=>report.checks.find(c=>c.name===n)?.status;
for(const n of ['All required exam terms','Attendance school scope','Attendance atomic API option','IEMIS school identity','Attendance partial-save warning','Viewer attendance read-only'])assert.equal(status(n),'STATIC_CHECK_OK',n);
for(const n of ['V46 dashboard parity','Official marks save','CDC/IEMIS official grading','Official grade sheet','Primary assessment official acceptance','Trusted Spark publication runtime','Real migration and Settings reconciliation','Live publication operational evidence','Live V47 acceptance and IEMIS comparison'])assert.equal(status(n),'BLOCKED',n);
console.log('PASS localized release evidence, scoped attendance and fail-closed production blockers');

assert.match(report.checks.find(c=>c.name==='Trusted Spark publication runtime').reason,/GitHub-reviewed Spark architecture/);
assert.match(report.checks.find(c=>c.name==='Live publication operational evidence').reason,/exact owner consent/);
