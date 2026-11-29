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
 assert(writes.every(m=>m[2].trim()==='false'),'Unsafe '+collection+' writes enabled before class publication audit');
}
const page=read('marks-entry.html');
assert(/id="saveClassMarks"\s+disabled/.test(page),'Unverified class Save button enabled');
assert(/id="save"\s+disabled/.test(page),'Unverified individual Save button enabled');
const service=read('class-mark-save.mjs');
assert(/complete\.count>3/.test(service),'Small-class limit unexpectedly removed');
console.log('PASS V47 production marks safety guard');

// Recurring activation remains manual and source-pinned. A separately owner-
// approved, predecessor-bound one-time workflow must not enable ordinary pushes.
const activation=readFileSync(new URL('../.github/workflows/v47-verified-rules-activation.yml',import.meta.url),'utf8');
const activationScript=read('diagnostics/activate-reviewed-rules.mjs');
assert.doesNotMatch(activation,/^  push:/m);
assert.match(activation,/workflow_dispatch:/);
assert.ok(activation.includes("github.event_name == 'workflow_dispatch'"));
assert.ok(activation.includes("inputs.approval == 'ACTIVATE REVIEWED V47 RULES'"));
assert.ok(activation.includes('089874e0e441a5555de2d1142e7a180841faf6d7'));
assert.ok(activationScript.includes("expectedPreviousBlob='174dbb914674c4389695d808a083a2784a251217'"));
assert.ok(activationScript.includes("reviewedTargetBlob='089874e0e441a5555de2d1142e7a180841faf6d7'"));
assert.ok(activationScript.includes("const manualApproval=process.env.GITHUB_EVENT_NAME==='workflow_dispatch'"));
const once=readFileSync(new URL('../.github/workflows/v47-owner-approved-rules-once.yml',import.meta.url),'utf8');
assert.ok(once.includes("github.event.before == '8122b76d8d053bebaf507923da251e8a09f3f3a1'"));
assert.ok(once.includes("github.run_attempt == 1"));
assert.ok(once.includes("github.event.forced == false"));
assert.ok(once.includes("github.event.deleted == false"));
assert.ok(once.includes("github.event.created == false"));
assert.ok(once.includes("github.ref == 'refs/heads/smss-v47-multischool-work'"));
assert.ok(activationScript.includes("event.before===approvedOnceParent&&event.after===process.env.GITHUB_SHA"));
assert.ok(activationScript.includes("process.env.GITHUB_RUN_ATTEMPT!=='1'"));
assert.ok(activationScript.includes("event.created===false&&event.deleted===false&&event.forced===false"));
assert.ok(once.includes('node v47/test-firestore-emulator.mjs && node v47/test-class-draft-service-emulator.mjs'));
assert.ok(once.includes('node v47/diagnostics/check-live-access.mjs --before-rules-deploy'));
assert.ok(once.includes('node v47/diagnostics/check-live-access.mjs --after-rules-deploy'));
assert.ok(once.includes('node v47/diagnostics/activate-reviewed-rules.mjs'));
assert.ok(activationScript.includes("process.env.V47_RULES_APPROVAL!=='ACTIVATE REVIEWED V47 RULES'"));
assert.ok(activationScript.includes('if(blob!==expectedPreviousBlob)throw Error'));
assert.ok(activation.includes('node v47/test-firestore-emulator.mjs && node v47/test-class-draft-service-emulator.mjs'));
console.log('PASS exact reviewed Rules activation is manual or explicitly owner-approved once; ordinary pushes and raw mark writes remain denied');
