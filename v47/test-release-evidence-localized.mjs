import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
const r=spawnSync(process.execPath,[new URL('./release-evidence-report.mjs',import.meta.url).pathname],{encoding:'utf8'});
assert.equal(r.status,1,'Static evidence must never authorize production');
const report=JSON.parse(r.stdout);
assert.equal(report.productionReady,false);
const status=n=>report.checks.find(c=>c.name===n)?.status;
assert.equal(status('Student Excel preview'),'STATIC_CHECK_OK','Student Excel preview route is wired');
for(const n of ['All required exam terms','Attendance school scope','Attendance atomic API option','IEMIS school identity','Attendance partial-save warning','Viewer attendance read-only'])assert.equal(status(n),'STATIC_CHECK_OK',n);
for(const n of ['V46 dashboard parity','Official marks save','CDC/IEMIS official grading','Official grade sheet','Primary assessment official acceptance','Trusted Spark publication runtime','Real migration and Settings reconciliation','Live publication operational evidence','Live V47 acceptance and IEMIS comparison'])assert.equal(status(n),'BLOCKED',n);
console.log('PASS localized release evidence, scoped attendance and fail-closed production blockers');

assert.match(report.checks.find(c=>c.name==='Trusted Spark publication runtime').reason,/GitHub-reviewed Spark architecture/);
assert.match(report.checks.find(c=>c.name==='Live publication operational evidence').reason,/exact owner consent/);

const recent=report.historicalEvidence.find(e=>e.runId===48455213749);
assert.equal(recent.sourceCommit,'8357fce9ad4d99fc761b10d97fd05aeb209f66c5');
assert.deepEqual(recent.firstTermSettings,{valid:73,configuredSubjectRecords:74});
assert.equal(recent.exactClassManifests,15);
assert.equal(report.historicalEvidence.find(e=>e.passedReadOnlyChecks===10).status,'OWNER_SCREENSHOT_VERIFIED');
assert.match(report.historicalEvidence.find(e=>e.runId===47665666874).limit,/proposals only/);
assert.equal(report.productionReady,false);

const viewerObservation=report.historicalEvidence.find(e=>e.passedReadOnlyChecks===14);
assert.equal(viewerObservation.status,'OWNER_SCREENSHOT_VERIFIED');
assert.equal(viewerObservation.accessibleStudentCount,192);
assert.match(viewerObservation.limit,/Does not verify actual module loading/);
assert.equal(report.productionReady,false);

const android10106Proof=report.historicalEvidence.find(e=>e.runId===48474665184);
assert.equal(android10106Proof.status,'EMULATOR_INSTALL_VERIFIED');
assert.equal(android10106Proof.previousVersionCode,10106);
assert.equal(android10106Proof.candidateVersionCode,470009);
assert.match(android10106Proof.limit,/neither app launched/);
assert.equal(report.productionReady,false);
