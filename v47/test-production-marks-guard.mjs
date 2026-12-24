import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=name=>readFileSync(new URL(name,import.meta.url),'utf8');
const rules=read('firestore.rules');
for(const collection of ['marks','component_marks']){
 const start=rules.indexOf('match /'+collection+'/{id} {');
 assert(start>=0,'Missing '+collection+' Firestore rule');
 const section=rules.slice(start,rules.indexOf('\n      }',start));
 const writes=[...section.matchAll(/allow\s+([^:;]+):\s*if\s+([^;]+);/g)]
  .filter(m=>m[1].split(',').some(p=>['write','create','update','delete'].includes(p.trim())));
 assert(writes.length>0,'Missing explicit write deny for '+collection);
 // Only exceptions: School Admin cascade delete of marks owned by a removed subject/setting or a deleted student.
 assert(writes.every(m=>m[2].trim()==='false'||(m[1].trim()==='delete'&&m[2].trim()==='goneStudentRecord(resource.data)')||(collection==='marks'&&m[1].trim()==='delete'&&m[2].trim()==='smOpen() && smOwned(resource.data)')),'Unsafe '+collection+' writes enabled before class publication audit');
}
const page=read('marks-entry.html');
assert(/id="saveClassMarks"\s+disabled/.test(page),'Unverified class Save button enabled');
assert(/id="save"\s+disabled/.test(page),'Unverified individual Save button enabled');
const service=read('class-mark-save.mjs');
assert(/complete\.count>3/.test(service),'Small-class limit unexpectedly removed');
console.log('PASS V47 production marks safety guard');

// Current live rollout is deliberately manual and source-pinned. Ordinary
// push-triggered CI must not change production Firestore policy.
const activation=readFileSync(new URL('../.github/workflows/v47-verified-rules-activation.yml',import.meta.url),'utf8');
const activationScript=read('diagnostics/activate-reviewed-rules.mjs');
assert.doesNotMatch(activation,/^  push:/m);
assert.match(activation,/workflow_dispatch:/);
assert.ok(activation.includes("github.event_name == 'workflow_dispatch'"));
assert.ok(activation.includes("inputs.approval == 'ACTIVATE REVIEWED V47 RULES'"));
assert.ok(activation.includes('de15aa03f04de1d5e6375f38a0d8a8b449eba92d'));
assert.ok(activationScript.includes("expectedPreviousBlob='2f9d3542c1a7e00042ccc2a90095be07d78aadea'"));
assert.ok(activationScript.includes("reviewedTargetBlob='de15aa03f04de1d5e6375f38a0d8a8b449eba92d'"));
assert.ok(activationScript.includes("process.env.GITHUB_EVENT_NAME!=='workflow_dispatch'"));
assert.ok(activationScript.includes("process.env.V47_RULES_APPROVAL!=='ACTIVATE REVIEWED V47 RULES'"));
assert.ok(activationScript.includes('if(blob!==expectedPreviousBlob)throw Error'));
assert.ok(activation.includes('node v47/test-firestore-emulator.mjs && node v47/test-class-draft-service-emulator.mjs'));
console.log('PASS exact reviewed Rules activation is manual, consent gated and pinned; raw mark writes remain denied');

// Roster rollout is not part of Rules consent and cannot run from regular pushes.
const rosterWorkflow=readFileSync(new URL('../.github/workflows/v47-reviewed-roster-activation.yml',import.meta.url),'utf8');
const rosterScript=read('diagnostics/activate-reviewed-legacy-roster.mjs');
assert.doesNotMatch(rosterWorkflow,/^  push:/m);
assert.ok(rosterWorkflow.includes("github.event_name == 'workflow_dispatch'"));
assert.ok(rosterWorkflow.includes("inputs.approval == 'ACTIVATE REVIEWED V47 ROSTER 300160003'"));
assert.ok(rosterWorkflow.includes('6670f46ab2344bca9f3c0506b1aeb377c86f1beae39e311906f5707a4998d43a'));
assert.ok(rosterScript.includes("process.env.GITHUB_EVENT_NAME!=='workflow_dispatch'"));
assert.ok(rosterScript.includes("key.project_id!==projectId"));
assert.ok(rosterScript.includes("expectedStudents:192"));
assert.ok(rosterScript.includes("gitBlob(files[0].content)!==reviewedRules"));
console.log('PASS exact live roster candidate requires separate manual consent and exact plan/rules');

const settingsWorkflow=readFileSync(new URL('../.github/workflows/v47-reviewed-first-term-settings.yml',import.meta.url),'utf8');
const settingsScript=read('diagnostics/create-reviewed-first-term-settings.mjs');
assert.doesNotMatch(settingsWorkflow,/^  push:/m);
assert.ok(settingsWorkflow.includes("github.event_name == 'workflow_dispatch'"));
assert.ok(settingsWorkflow.includes("inputs.approval == 'CREATE REVIEWED FIRST TERM SETTINGS ONLY 300160003'"));
assert.ok(settingsScript.includes("process.env.GITHUB_EVENT_NAME!=='workflow_dispatch'"));
assert.ok(settingsScript.includes("key.project_id!==projectId"));
assert.ok(settingsScript.includes('7b2e9b62362f5acd17a2beab382b0f2807fc541921a014331c1f37b471576619'));
const settingsExecutor=read('server-reviewed-first-term-settings-create.mjs');
assert.match(settingsExecutor,/tx\.create\(root\.collection\('mark_settings'\)/);
assert.doesNotMatch(settingsExecutor,/tx\.(?:set|update|delete)\(/);
console.log('PASS exact reviewed first-term Settings operation is manual only and create-only; no raw marks or publication writes');


// Production Hosting is intentionally manual; existing release gates must
// succeed before credentials or deploy are reached. This is static evidence.
const hostingWorkflow=readFileSync(new URL('../.github/workflows/v47-production-hosting.yml',import.meta.url),'utf8');
assert.doesNotMatch(hostingWorkflow,/^  push:/m);
assert.match(hostingWorkflow,/workflow_dispatch:/);
assert.match(hostingWorkflow,/needs: preflight/);
assert.match(hostingWorkflow,/needs\.preflight\.result == 'success'/);
assert.match(hostingWorkflow,/environment: v47-production/);
assert.match(hostingWorkflow,/node v47\/release-evidence-report\.mjs/);
assert.match(hostingWorkflow,/npm run test:v47:release/);
assert.match(hostingWorkflow,/firebase-tools@14\.21\.0 deploy --only hosting --project smss-exam-portal-v47 --config v47\/firebase\.json/);
assert.doesNotMatch(hostingWorkflow,/continue-on-error|if: always\(\)|--only firestore|--only functions/);
assert.match(hostingWorkflow,/cmp "\$RUNNER_TEMP\/v47-prior-hosting\.json" "\$RUNNER_TEMP\/v47-current-hosting\.json"/);
console.log('PASS manual exact-source production Hosting candidate remains behind both independent release gates');

// The staged path is explicitly separate; never treat a draft-only release as full publication approval.
assert.match(hostingWorkflow,/stage-preflight:/);
assert.match(hostingWorkflow,/needs\.stage-preflight\.result == 'success'/);
assert.ok(hostingWorkflow.includes('STAGE V47 DAILY WORK $GITHUB_SHA DRAFT ONLY NO PRIOR ROLLBACK SPARK BACKUP QUOTA VERIFIED'));
assert.ok(hostingWorkflow.includes('--first-release "$RUNNER_TEMP/v47-current-hosting.json"'));
assert.ok(hostingWorkflow.includes('--school "$RUNNER_TEMP/v47-stage-school-evidence.txt"'));
assert.ok(hostingWorkflow.includes('--jobs "$RUNNER_TEMP/v47-stage-full-jobs.json" "$RUNNER_TEMP/v47-stage-browser-jobs.json"'));
const {execFileSync}=await import('node:child_process');
execFileSync(process.execPath,[new URL('./staged-daily-work-gate.mjs',import.meta.url).pathname,'--self-test'],{stdio:'inherit'});

assert.ok(hostingWorkflow.includes('STAGE V47 DAILY WORK UPDATE $GITHUB_SHA DRAFT ONLY PRIOR ROLLBACK SPARK BACKUP QUOTA VERIFIED'));
assert.ok(hostingWorkflow.includes('--update-release "$RUNNER_TEMP/v47-prior-hosting.json"'));
assert.ok(hostingWorkflow.includes('--update-release "$RUNNER_TEMP/v47-current-hosting.json"'));
assert.ok(hostingWorkflow.includes('reviewed-class5-historical-label.mjs; do'));
console.log('PASS separate staged update requires exact prior V47 live version and unchanged daily-work gates');

// Internal Admin Save is a separate, scoped Hosting update. Do not accept
// a draft-only attestation for this new operation or certify full release.
assert.ok(hostingWorkflow.includes('STAGE V47 DAILY WORK ADMIN INTERNAL UPDATE $GITHUB_SHA NO OFFICIAL PUBLICATION PRIOR ROLLBACK SPARK BACKUP QUOTA VERIFIED'));
assert.ok(hostingWorkflow.includes('--admin-internal-school "$RUNNER_TEMP/v47-stage-school-evidence.txt"'));
assert.ok(hostingWorkflow.includes('for asset in admin-internal-subject-save.mjs spark-reviewed-class-save.mjs v46-grid-workspace.mjs marks-entry-console.mjs; do'));
assert.ok(hostingWorkflow.includes('ADMIN INTERNAL HOSTING UPDATE verified for explicitly enabled school 300160003; real school Save acceptance, Teacher direct Save and official publication are not certified.'));
console.log('PASS limited Admin internal Hosting update retains prior rollback, exact school evidence and asset verification; full release gates remain intact');
