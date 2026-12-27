import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const html=readFileSync('v47/marks-entry.html','utf8'),js=readFileSync('v47/marks-entry-console.mjs','utf8');
for(const id of ['connect','schoolId','email','password','login','logout','work','schoolClass','term','studentId','subjectId','loadStudents','loadSubjects','theory','practical','save','message'])assert.ok(html.includes('id="'+id+'"'),'Missing '+id);
const firebaseClient=readFileSync('v47/school-firebase-client.mjs','utf8');assert.match(firebaseClient,/smss-exam-portal-v47/);assert.match(firebaseClient,/browserSessionPersistence/);assert.match(js,/connectSchoolFirebase/);for(const term of ['readSmssMarksExcel','buildClassMarksExcelSample','buildClassReviewExcel','verifySchoolSession','loadCompleteClassRoster','inspectClassMarkDraft','school_admin','school.data().active','attempt!==epoch','textContent'])assert.ok(js.includes(term),'Missing '+term);
assert.ok(js.includes("$('saveClassMarks').disabled=true"));
assert.match(js,/\$\('classSaveArea'\)\.hidden=readOnly/,'Non-IEMIS Admin classes retain the full-class fallback');
const legacyStart=html.indexOf('<section id="legacyIndividualMarkEntry" hidden aria-hidden="true">'),legacyEnd=html.indexOf('</section>',legacyStart),legacySection=legacyStart>=0&&legacyEnd>legacyStart?html.slice(legacyStart,legacyEnd):'';
assert.ok(legacySection.includes('id="studentId"')&&legacySection.includes('id="theory"')&&legacySection.includes('id="practical"')&&legacySection.includes('id="save"'),'Obsolete individual mark controls stay hidden');
assert.ok(!legacySection.includes('id="subjectId"')&&html.includes('id="subjectId"'),'Configured Subject selector must remain outside the hidden legacy form');
assert.match(html,/href="#schoolClass"/,'Mark Entry shortcut must target the common class selector');
assert.match(js,/\$\('saveClassMarks'\)\.onclick=\(\)=>status\('अङ्क सुरक्षित गर्ने वा प्रकाशन गर्ने आधिकारिक सुविधा बन्द छ। कुनै अङ्क सुरक्षित भएको छैन।'\)/);
assert.match(js,/actor\.role!=='school_admin'/);
assert.doesNotMatch(js,/\bcreateSchoolMarkOnly\b|\bsaveVerifiedSmallClassMarks\b/,'Preview must not expose unauthorized mark writes');

assert.match(html,/आधिकारिक नतिजा प्रकाशन बन्द छ/);assert.match(html,/accept="\.xlsx,application\/vnd\.openxmlformats-officedocument\.spreadsheetml\.sheet"/,'Student marks import must be Excel XLSX only');
assert.doesNotMatch(js,/localStorage|sessionStorage|eval\(|innerHTML|createSchoolStore|listPage\(/);
assert.match(js,/finally\{if\(attempt===epoch\)lock\(false\)\}/,'Stale roster request must not unlock controls');
assert.match(js,/schoolClass!==\$\('schoolClass'\)\.value/,'Roster query must check class before rendering');
console.log('V47 school-admin raw mark entry static tests passed');

assert.match(readFileSync('v47/v46-grid-workspace.mjs','utf8'),/supportsIemisGrid=\(\)=>\/\^\(\?:\[1-9\]\|1\[0-2\]\)\$\/\.test\(\$\('schoolClass'\)\.value\)&&\(\$\('term'\)\.value===''\|\|Object\.hasOwn\(gridTerms,\$\('term'\)\.value\)\)/,'V46 grid must be limited to Classes 1–12 and supported IEMIS terms');
const gridWorkspace=readFileSync('v47/v46-grid-workspace.mjs','utf8');assert.match(gridWorkspace,/panel\.hidden=!supported/,'Grid visibility is reconciled from the current class/term scope on every change');assert.match(gridWorkspace,/\$\('classSaveArea'\)\.hidden=supported/,'NEB Classes 11/12 and unsupported terms retain the full-class workspace');assert.doesNotMatch(gridWorkspace,/lastSupported/,'Workspace mode must not depend on stale transition state');
