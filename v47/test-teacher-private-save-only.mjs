import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=name=>readFileSync(new URL(name,import.meta.url),'utf8');
for(const file of ['teacher-v46-grid-workspace.mjs','teacher-assigned-class-console.mjs']){
 const source=read('./'+file);
 assert.match(source,/saveTeacherMarksToMainLedger/,'Teacher Save must write directly to the shared Main Mark Ledger');
 assert.match(source,/spark_reviewed_class_saves/,'Teacher must read the same shared Main Mark Ledger');
 assert.doesNotMatch(source,/teacher_mark_drafts/,'Live Mark Entry must not read or write a private teacher Draft');
 assert.doesNotMatch(source,/saveVerifiedTeacherClassDraft|prepareTeacherInternalSave|finalizeTeacherInternalSave/,'No private Draft or second Save step');
 assert.match(source,/Online Result/,'Online Result publication is separate from ordinary Save');
}
const direct=read('./teacher-direct-main-ledger-save.mjs');
assert.match(direct,/runTransaction/);
assert.match(direct,/expectedSaveRevision/);
assert.match(direct,/verifyReviewedClassSnapshot/);
assert.match(direct,/publicationAllowed:false/);
assert.match(direct,/adminReviewed!==false/);
const rules=read('./diagnostics/teacher-internal-candidate-rules.mjs');
assert.match(rules,/validTeacherDirect/);
assert.match(rules,/teacherDirectLookup/);
assert.match(rules,/resource\.data\.savedBy==request.auth.uid/);
assert.match(rules,/r\.version==d\.rosterVersion/);
assert.match(rules,/c\.components/);
assert.doesNotMatch(rules,/teacherDirectDuty/);
console.log('PASS V47 teacher Save is one-step, school/assignment-scoped, CAS-guarded and non-public; Admin/Viewer share same ledger.');
