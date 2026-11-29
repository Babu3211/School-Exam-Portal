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

// Current live rollout is deliberately manual and source-pinned. Ordinary
// push-triggered CI must not change production Firestore policy.
const activation=readFileSync(new URL('../.github/workflows/v47-verified-rules-activation.yml',import.meta.url),'utf8');
const activationScript=read('diagnostics/activate-reviewed-rules.mjs');
assert.doesNotMatch(activation,/^  push:/m);
assert.match(activation,/workflow_dispatch:/);
assert.ok(activation.includes("github.event_name == 'workflow_dispatch'"));
assert.ok(activation.includes("inputs.approval == 'ACTIVATE REVIEWED V47 RULES'"));
assert.ok(activation.includes('089874e0e441a5555de2d1142e7a180841faf6d7'));
assert.ok(activationScript.includes("expectedPreviousBlob='174dbb914674c4389695d808a083a2784a251217'"));
assert.ok(activationScript.includes("reviewedTargetBlob='089874e0e441a5555de2d1142e7a180841faf6d7'"));
assert.ok(activationScript.includes("process.env.GITHUB_EVENT_NAME!=='workflow_dispatch'"));
assert.ok(activationScript.includes("process.env.V47_RULES_APPROVAL!=='ACTIVATE REVIEWED V47 RULES'"));
assert.ok(activationScript.includes('if(blob!==expectedPreviousBlob)throw Error'));
assert.ok(activation.includes('node v47/test-firestore-emulator.mjs && node v47/test-class-draft-service-emulator.mjs'));
console.log('PASS exact reviewed Rules activation is manual, consent gated and pinned; raw mark writes remain denied');
