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

{
 const {firstTermSettingsReviewSheet}=await import('./first-term-settings-proposal.mjs');
 const {legacySettingsSubjectKey}=await import('../preview-v46-mark-settings-migration.mjs');
 const primary=(count)=>[{name:'No. of Learning Achievement',fullMarks:count},{name:'Full Marks',fullMarks:4*count},{name:'Obtained Learning Achievement',fullMarks:4*count}];
 const ordinary=[{name:'Participation',fullMarks:4},{name:'Practical/Project',fullMarks:36},{name:'First Term Examination',fullMarks:10}];
 const cases=[...['1','2','3','4','5'].map((grade,i)=>[grade,'Hamro Dhunibeshi','हाम्रो धुनिबेँशी',primary([47,41,48,48,48][i]),[188,164,192,192,192][i]]),...['7','8'].flatMap(grade=>[[grade,'Health, Physical and Creative Arts','स्वास्थ्य शारीरिक तथा सिर्जनात्मक कला',ordinary,50],[grade,'Social Studies and Human Values Education','सामाजिक अध्ययन तथा मानव मूल्य शिक्षा',ordinary,50]])];
 for(const [grade,name,source,components,full] of cases){
  const group=Number(grade)<=3?'1-3':Number(grade)<=5?'4-5':'6-8';
  const subject={id:'s',fields:{schoolId,class:grade,name,active:true}};
  const setting={id:'legacy',fields:{schoolId,classGroup:group,className:grade,subject:source,components}};
  const input={schoolId,subjects:[subject],settings:[setting]};
  const sheet=firstTermSettingsReviewSheet(input);
  assert.equal(sheet.rows[0].status,'review_candidate');assert.equal(sheet.rows[0].sourceSubject,source);assert.equal(sheet.rows[0].totalFullMarks,full);assert.equal(sheet.writeAuthorized,false);
  assert.equal(firstTermSettingsReviewSheet({...input,settings:[setting,{...setting,id:'duplicate'}]}).rows[0].status,'manual_review_required');
  assert.ok(firstTermSettingsReviewSheet({...input,subjects:[subject,{id:'s2',fields:{...subject.fields,name:source}}]}).rows.every(r=>r.status==='manual_review_required'));
 }
 assert.notEqual(legacySettingsSubjectKey('Science','3'),legacySettingsSubjectKey('Environment Science','3'));
 assert.notEqual(legacySettingsSubjectKey('Health, Physical and Creative Arts','7'),legacySettingsSubjectKey('Health & Physical','7'));
 assert.notEqual(legacySettingsSubjectKey('Social Studies and Human Values Education','7'),legacySettingsSubjectKey('Social Studies','7'));
 console.log('PASS nine observed bilingual settings aliases: exact scoped saved components, ambiguous duplicates refused, no broad subject equivalence or writes');
}

{
 const {unresolvedFirstTermSettings}=await import('./first-term-settings-proposal.mjs');
 const components=[{name:'No. of Learning Achievement',fullMarks:33},{name:'Full Marks',fullMarks:132},{name:'Obtained Learning Achievement',fullMarks:132}];
 const input={schoolId,subjects:[{id:'sero',fields:{schoolId,class:'2',name:'Hamro Serofero',active:true}}],settings:['Hamro Serofero','सेरोफेरो'].map((subject,i)=>({id:'old'+i,fields:{schoolId,classGroup:'1-3',className:'2',subject,components,totalFullMarks:297}}))};
 const before=structuredClone(input);
 const strict=planFirstTermSettings(input);
 assert.equal(strict.proposedCount,0);
 const review=unresolvedFirstTermSettings(input);
 const eq=review.rows[0].equivalentReview;
 assert.equal(eq.sourceCount,2);assert.equal(eq.totalFullMarks,132);assert.equal(eq.requiresManualApproval,true);assert.equal(eq.writeAuthorized,false);
 assert.deepEqual(eq.components.map(c=>c.fullMarks),[33,132]);
 assert.deepEqual(input,before);assert.deepEqual(planFirstTermSettings(input),strict);
 assert.doesNotMatch(JSON.stringify(review),/"sourceId"|"subjectId"|"studentId"|"uid"/);
 const conflict=structuredClone(input);conflict.settings[1].fields.components=[{name:'No. of Learning Achievement',fullMarks:30},{name:'Full Marks',fullMarks:120},{name:'Obtained Learning Achievement',fullMarks:120}];conflict.settings[1].fields.totalFullMarks=270;
 assert.equal(unresolvedFirstTermSettings(conflict).rows[0].equivalentReview,undefined);
 console.log('PASS equivalent bilingual review evidence without changing strict approval digest; conflicting maxima remain unresolved');
}
