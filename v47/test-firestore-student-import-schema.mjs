import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const rules=readFileSync(new URL('./firestore.rules',import.meta.url),'utf8');
const studentRules=rules.split('match /students/{id} {')[1]?.split('function teacherMarkAllowed')[0];
assert.ok(studentRules,'Student rules must exist');
assert.match(studentRules,/let d=request\.resource\.data;/);
const fields=['studentIemisId','admissionNo','studentNameNepali','gender','fatherName','motherName','section','permanentAddress','temporaryAddress','dob','dobAD','motherTongue','disabilityType','guardianName','phone','symbolNo','birthRegistrationNo','nebRegNo','sourceYear','iemisCode','school','sourceClass','sourceSerialNo','age','isTransferred','optionalSubject1','optionalSubject2'];
for(const field of fields){
 assert.ok(studentRules.includes("'"+field+"'"),'Missing student import field: '+field);
 assert.ok(studentRules.includes("d.get('"+field+"','') is string"),'Missing string validation: '+field);
}
assert.match(studentRules,/allow create: if loggedIn\(\) && validStudent\(\)/);
assert.ok(studentRules.includes("rosterMode()=='legacy' && canAdmin(sid)"));
assert.ok(studentRules.includes("readyRosterAdmin() && readyStudentAppend()"));
assert.equal((studentRules.match(/allow delete/g)||[]).length,1);assert.ok(studentRules.includes("allow delete: if smOpen() && resource.data.schoolId == sid"),'Only the School Admin delete with its marker');
assert.match(studentRules,/immutableSchool\(sid\)/);
console.log('PASS: V47 student import fields covered by school-scoped create/update rules');

assert.ok(studentRules.includes("d.get('iemisCode',sid)==sid"));
assert.ok(!studentRules.includes('studentPortalCode'));
