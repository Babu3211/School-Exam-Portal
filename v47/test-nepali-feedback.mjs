import assert from 'node:assert/strict';import {neError,neRegistryIssue,confirmSaveReview} from './nepali-feedback.mjs';import {readFileSync} from 'node:fs';
assert.match(neError({code:'auth/invalid-credential'}),/इमेल वा पासवर्ड/);assert.match(neError({code:'permission-denied'}),/अनुमति/);assert.doesNotMatch(neError({message:'secret technical detail'}),/secret/);assert.match(neRegistryIssue('Document ID is not a valid IEMIS number'),/मान्य IEMIS/);
assert.match(neError(Error('School ID must be an IEMIS number string (5–20 digits)')), /५–२० अङ्क/);
assert.match(neError(Error('Membership unavailable')), /सक्रिय सदस्यता/);
assert.match(neError(Error('School unavailable')), /विद्यालय उपलब्ध छैन/);
assert.match(neError(Error('Authentication changed during verification')), /फेरि लगइन/);
for(const page of ['admin.html','admin-console.html','index.html']){const html=readFileSync(new URL('./'+page,import.meta.url),'utf8');if(page==='index.html'){assert.match(html,/<button id="dashboardLogin" type="submit" disabled>Connecting…<\/button>/);const js=readFileSync(new URL('./dashboard-console.mjs',import.meta.url),'utf8');assert.match(js,/button\.textContent=auth\?'Login':'Connection unavailable'/);assert.match(js,/loginProgress\('Please wait…'/);}else assert.match(html,/Login<\/button>/);assert.match(html,/विद्यालय/)}
for(const page of ['marks-preview.html','ledger-exceptions.html','teacher-assigned-class.html','report-preview.html']){
 const html=readFileSync(new URL('./'+page,import.meta.url),'utf8');
 if(page==='teacher-assigned-class.html')assert.match(html,/साझा Main Mark Ledger मा सुरक्षित/);
 else assert.match(html,/आधिकारिक|Ledger Save उपलब्ध नभए/);
 assert.match(html,/<button[^>]*>[^<]*[A-Za-z][^<]*<\/button>/);
}
const report=readFileSync(new URL('./report-preview-console.mjs',import.meta.url),'utf8');
assert.match(report,/import \{neError\} from '\.\/nepali-feedback\.mjs'/);
assert.doesNotMatch(report,/status\(error\.message\)/);
console.log('PASS V47 Nepali feedback, auxiliary non-official warnings and English controls');

assert.match(neError({code:'smss/incomplete-legacy-grid',reportCounts:{students:22,subjects:8,records:22,expected:176}}),/176 अभिलेख/);
assert.doesNotMatch(neError({code:'smss/incomplete-legacy-grid',reportCounts:{students:'private',subjects:8,records:22,expected:176}}),/private/);
assert.match(neError(Error('No matching records for selected exam')),/अङ्क अभिलेख भेटिएनन्/);

for(const [code,expected] of [['smss/report-settings-missing',/Assessment Settings तयार छैन/],['smss/report-draft-missing',/सुरक्षित Draft उपलब्ध छैन/],['smss/report-publication-missing',/प्रमाणित प्रकाशित अङ्क उपलब्ध छैनन्/]]){
 const message=neError({code,message:'private technical details'});
 assert.match(message,expected);assert.doesNotMatch(message,/Historical Reference|Previous Marks|पुराना अङ्क/);assert.doesNotMatch(message,/private technical/);
}
console.log('PASS explicit Nepali report readiness guidance, no technical details or automatic fallback');

// Missing or ambiguous persisted full marks must never be guessed.
assert.match(neError({code:'smss/no-exam-settings',message:'private data'}),/सही पूर्णाङ्कसहित Settings सिर्जना/);
assert.match(neError({code:'smss/duplicate-exam-settings',message:'private data'}),/अङ्क प्रविष्टि रोकिएको छ/);
for(const code of ['smss/no-exam-settings','smss/duplicate-exam-settings'])assert.doesNotMatch(neError({code,message:'private data'}),/private data/);
console.log('PASS missing and duplicate examination settings guidance; no technical data disclosure');

// A report error may identify an authorized subject, never a student's record.
for(const code of ['smss/report-settings-missing','smss/report-draft-missing','smss/report-publication-missing']){
 assert.match(neError({code,missingSubjectName:'गणित'}),/पहिलो भेटिएको अपूर्ण विषय: गणित/);
 assert.doesNotMatch(neError({code,missingSubjectName:'x'.repeat(161)}),/पहिलो भेटिएको अपूर्ण विषय/);
 assert.doesNotMatch(neError({code,missingSubjectName:'x\nstudent'}),/पहिलो भेटिएको अपूर्ण विषय/);
}

assert.match(neError({code:'smss/elective-roster-required',electiveCounts:{students:25,missingSelections:2,unresolvedSelections:0,expected:173,records:57}}),/छुटेका ऐच्छिक छनोट: 2/);
assert.match(neError({code:'smss/elective-roster-required',electiveCounts:{students:25,missingSelections:2,unresolvedSelections:0,expected:173,records:57}}),/173; उपलब्ध: 57/);
assert.doesNotMatch(neError({code:'smss/elective-roster-required',electiveCounts:{students:'private',missingSelections:2,unresolvedSelections:0,expected:173,records:57}}),/private/);

assert.match(neError(Error('Attendance changed; reload before updating')),/Load थिचेर हालको विवरण जाँच्नुहोस्/);
assert.match(neError(Error('Existing attendance identity or format mismatch')),/पुरानो अभिलेख सुरक्षित छ/);

// A rejected review or rejected final confirmation cannot authorize a write.
for(const [answers,expected,calls] of [[[false],false,1],[[true,false],false,2],[[true,true],true,2]]){
 const prompts=[];let i=0;assert.equal(confirmSaveReview('Class 3 / Nepali','Update',message=>{prompts.push(message);return answers[i++]}),expected);
 assert.equal(prompts.length,calls);assert.match(prompts[0],/^Review details \(1\/2\)/);if(calls===2){assert.match(prompts[1],/^Final confirmation \(2\/2\)/);assert.match(prompts[1],/Class 3 \/ Nepali/);assert.match(prompts[1],/update\?/)}
}
console.log('PASS review and final confirmation cancellation, repeated scope and English action');

assert.match(neError({code:'smss/report-reviewed-save-missing',missingSubjectName:'Mathematics'}),/पहिलो भेटिएको अपूर्ण विषय: Mathematics/);
assert.match(neError({code:'smss/report-reviewed-save-missing'}),/Marks Entry मा/);assert.doesNotMatch(neError({code:'smss/report-reviewed-save-missing'}),/Previous Marks|पुराना/);
assert.doesNotMatch(neError({code:'smss/report-reviewed-save-missing',missingSubjectName:'private\nrecord'}),/private/);
