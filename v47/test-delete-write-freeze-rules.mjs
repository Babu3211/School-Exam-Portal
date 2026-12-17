import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const rules=readFileSync(new URL('./diagnostics/academic-delete-firestore.rules',import.meta.url),'utf8');
const marker="      // Trusted maintenance field; reads and finance rules remain unchanged.\n      function academicWritesOpen(sid) {\n        return get(schoolPath(sid)).data.get('academicWriteFrozen', false) == false;\n      }";
const at=rules.indexOf(marker);
assert.ok(at>=0,'The school-scoped write-freeze guard must be present');
const finance=rules.slice(0,at);
assert.ok(!finance.includes('academicWritesOpen(sid)'),'Finance and payroll rules must remain outside the academic Delete freeze');
const tail=rules.slice(at+marker.length);
let gated=0,ungated=[];
for(const match of tail.matchAll(/allow\s+(?:create|update|delete|write)(?:\s*,\s*(?:create|update|delete|write))*\s*:\s*if\s+([\s\S]*?);/g)){
 const expr=match[1].trim();
 if(expr==='false'||expr==="superAdmin() && validSchool(sid)")continue;
 if(!expr.endsWith('&& academicWritesOpen(sid)'))ungated.push(expr);
 else gated++;
}
assert.deepEqual(ungated,[],'Every school-scoped academic write must honor the Delete freeze');
assert.equal(gated,34,'All 34 candidate V47 academic write rules must honor the freeze');
assert.ok(rules.includes("return get(schoolPath(sid)).data.get('academicWriteFrozen', false) == false;"));
const canonical=readFileSync(new URL('./firestore.rules',import.meta.url),'utf8');
assert.ok(canonical.includes('academicWritesOpen(sid)'),'Canonical V47 Rules must enforce the temporary Delete write freeze');
assert.ok(canonical.includes(marker),'Canonical V47 Rules must use the same school-scoped freeze predicate');
for(const token of ['spark_reviewed_class_saves','teacherAttendanceAllowed(sid, id);','function activeMember(sid)','match /{document=**} { allow read, write: if false; }'])assert.ok(canonical.includes(token),'Canonical V47 rules lost existing isolation contract: '+token);
let canonicalGated=0;
for(const match of canonical.slice(canonical.indexOf(marker)+marker.length).matchAll(/allow\s+(?:create|update|delete|write)(?:\s*,\s*(?:create|update|delete|write))*\s*:\s*if\s+([\s\S]*?);/g)){
 const expr=match[1].trim();if(expr==='false'||expr==="superAdmin() && validSchool(sid)")continue;
 assert.ok(expr.endsWith('&& academicWritesOpen(sid)'), 'Every canonical academic write must honor Delete freeze: '+expr);canonicalGated++;
}
assert.equal(canonicalGated,34,'All 34 canonical academic writes must be gated');
console.log('PASS canonical V47 Delete freeze Rules: all 34 academic writes are gated; finance rules remain independent');
