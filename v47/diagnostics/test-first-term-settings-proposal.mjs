import assert from 'node:assert/strict';
import {planFirstTermSettings} from './first-term-settings-proposal.mjs';
const schoolId='12345678';
const subjects=[{id:'s',fields:{schoolId,class:'9',active:true,name:'Science'}},{id:'m',fields:{schoolId,class:'9',active:true,name:'Mathematics'}}];
const legacy={id:'old',fields:{schoolId,classGroup:'9-10',className:'9',subject:'Science',components:[{name:'Theory',fullMarks:50}],totalFullMarks:50}};
const args={schoolId,subjects,settings:[legacy]};
const r=planFirstTermSettings(args);
assert.equal(r.proposedCount,1);assert.equal(r.byClass[8].reviewRequired,1);assert.equal(r.writeAuthorized,false);assert.equal(r.termAssignmentApproved,false);
assert.match(r.digest,/^[a-f0-9]{64}$/);assert.doesNotMatch(JSON.stringify(r),/Science|Mathematics|Theory/);
assert.equal(planFirstTermSettings({...args,subjects:[...subjects].reverse()}).digest,r.digest);
const changed={...legacy,fields:{...legacy.fields,components:[{name:'Theory',fullMarks:60}],totalFullMarks:60}};
assert.notEqual(planFirstTermSettings({...args,settings:[changed]}).digest,r.digest);
const existing={id:'9_s_1st',fields:{schoolId,classId:'9',subjectId:'s',examId:'1st'}};
assert.equal(planFirstTermSettings({...args,settings:[legacy,existing]}).byClass[8].existingProtected,1);
assert.equal(planFirstTermSettings({...args,settings:[legacy,{...legacy,id:'duplicate'}]}).proposedCount,0);
assert.throws(()=>planFirstTermSettings({...args,settings:[{...legacy,fields:{...legacy.fields,schoolId:'99999999'}}]}),/school inventory/);
console.log('PASS exact first-term proposal uses existing editor, preserves collisions and refuses ambiguous legacy sources');

{
 const {firstTermSettingsReviewSheet}=await import('./first-term-settings-proposal.mjs');
 const sheet=firstTermSettingsReviewSheet(args);
 assert.equal(sheet.rows.length,2);
 assert.deepEqual(sheet.rows.find(r=>r.subject==='Science'),{classId:'9',subject:'Science',status:'review_candidate',sourceScope:'Class-specific',sourceSubject:'Science',components:[{name:'Theory',fullMarks:50}],mode:'ordinary_components',totalFullMarks:50});
 assert.equal(sheet.rows.find(r=>r.subject==='Mathematics').status,'manual_review_required');
 assert.equal(firstTermSettingsReviewSheet({...args,settings:[legacy,existing]}).rows.find(r=>r.subject==='Science').status,'existing_protected');
 assert.equal(sheet.proposalDigest,r.digest);assert.equal(sheet.writeAuthorized,false);
 const primary={schoolId,subjects:[{id:'p',fields:{schoolId,class:'1',active:true,name:'गणित'}}],settings:[{id:'legacy',fields:{schoolId,classGroup:'1-3',className:'1',subject:'गणित',components:[{name:'No. of Learning Achievement',fullMarks:3},{name:'Full Marks',fullMarks:12},{name:'Obtained Learning Achievement',fullMarks:12}]}}]};
 const row=firstTermSettingsReviewSheet(primary).rows[0];
 assert.equal(row.mode,'learning_achievement');assert.equal(row.learningAchievementCount,3);assert.equal(row.totalFullMarks,12);
 assert.doesNotMatch(JSON.stringify(sheet),/"subjectId"|"sourceId"|"studentId"|"uid"/);
 console.log('PASS complete subject-only settings review sheet and primary full marks not double counted');
}

{
 const {unresolvedFirstTermSettings}=await import('./first-term-settings-proposal.mjs');
 const review=unresolvedFirstTermSettings(args);
 assert.equal(review.unresolvedCount,1);
 assert.equal(review.rows[0].subject,'Mathematics');
 assert.equal(review.rows[0].reason,'no_matching_legacy_setting');
 assert.equal(review.rows[0].availableLegacySettings[0].sourceSubject,'Science');
 assert.equal(review.rows[0].availableLegacySettings[0].sameNormalizedSubject,false);
 assert.equal(review.writeAuthorized,false);
 const duplicate=unresolvedFirstTermSettings({...args,settings:[legacy,{...legacy,id:'other'}]});
 assert.equal(duplicate.rows.find(r=>r.subject==='Science').reason,'ambiguous_legacy_setting');
 assert.doesNotMatch(JSON.stringify(review),/"sourceId"|"studentId"|"subjectId"|"uid"/);
 console.log('PASS unresolved-only reason and exact same-class legacy inventory; no inferred settings');
}
