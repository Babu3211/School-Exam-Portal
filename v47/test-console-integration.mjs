import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=name=>readFileSync(new URL('./'+name,import.meta.url),'utf8');
for(const file of ['students-console.mjs','school-admin-console.mjs','attendance-console.mjs','marks-entry-console.mjs','subjects-console.mjs','marks-preview-console.mjs','records-console.mjs','exams-console.mjs']){
 const source=read(file);
 assert.match(source,/import \{verifySchoolSession\} from '\.\/verified-school-session\.mjs'/);
 assert.match(source,/await verifySchoolSession\(/);
 assert.match(source,/(?:auth\??\.currentUser\?\.uid!==uid|loginAuth\.currentUser\?\.uid!==uid)/,'Console must reject an authentication identity change');
 assert.doesNotMatch(source,/memberDoc\.data\(\)\.role/);
}
assert.match(read('index.html'),/href="\.\/exams\.html"/);
assert.match(read('exams.html'),/src="\.\/exams-console\.mjs"/);
assert.match(read('exams-console.mjs'),/await createSchoolExamTerm\(/);
assert.match(read('exams-console.mjs'),/auth\?\.currentUser\?\.uid!==selected\.uid/);
assert.match(read('exams-console.mjs'),/actor!==selected\|\|epoch!==current\|\|session\.role!==selected\.role/);
assert.doesNotMatch(read('exams.html'),/id="delete"/);
assert.doesNotMatch(read('exams-console.mjs'),/deleteDoc\(/);
assert.match(read('exams-console.mjs'),/session.role!=='school_admin'/);
assert.match(read('exams-console.mjs'),/await reverifyRole\(true\);if\(!active\(\)\|\|attempt!==epoch\)return;const result=/);
assert.match(read('exams-console.mjs'),/connectSchoolFirebase|smss-exam-portal-v47/);
assert.match(read('school-firebase-client.mjs'),/V47_FIREBASE_CONFIG\.projectId!=='smss-exam-portal-v47'/);
assert.match(read('student-service.mjs'),/\{\.\.\.student,schoolId,active:true\}/);
assert.match(read('attendance-service.mjs'),/\{\.\.\.attendance,schoolId\}/);
assert.match(read('attendance-bulk.mjs'),/\{\.\.\.entry,schoolId\}/);
console.log('V47 real console membership integration contract passed');
