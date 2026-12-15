import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=name=>readFileSync(new URL(name,import.meta.url),'utf8');
for(const file of ['teacher-v46-grid-workspace.mjs','teacher-assigned-class-console.mjs']){
 const source=read('./'+file);
 assert.match(source,/saveVerifiedTeacherClassDraft/,'Teacher must save only to private class Draft');
 assert.doesNotMatch(source,/prepareTeacherInternalSave|finalizeTeacherInternalSave/,'Teacher UI must not write the shared school ledger');
 assert.doesNotMatch(source,/spark_reviewed_class_saves/,'Teacher UI must not write shared reviewed marks');
 assert.match(source,/Admin review/,'Teacher must be told the Draft awaits Admin review');
 assert.match(source,/Saved successfully\./,'Save confirmation must be shown after verified private Draft save');
}
const privateSave=read('./save-verified-teacher-class-draft.mjs');
assert.match(privateSave,/teacher_mark_drafts/,'Private teacher draft path must remain the only write destination');
assert.match(privateSave,/sameTeacherDraftEntries/,'Stored Draft rows must be compared after commit readback');
const review=read('./school-admin-teacher-draft-review.mjs');
assert.match(review,/reviewOnly:true/,'Admin review remains a separate read-only step');
assert.match(review,/officialMarksWritten:false/);
assert.match(review,/publicationAllowed:false/);
console.log('PASS V47 Teacher Save is private-only; shared ledger/publication writes remain unavailable until separate Admin review.');
