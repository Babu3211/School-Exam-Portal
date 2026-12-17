import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const rules=readFileSync(new URL('./diagnostics/academic-delete-firestore.rules',import.meta.url),'utf8');
const marker="      allow get: if canRead(sid);\n      allow list: if superAdmin();\n      // Temporary server-owned lock: Admin SDK Delete freezes every academic browser write.\n      function academicWritesOpen(sid) {\n        return get(schoolPath(sid)).data.get('academicWriteFrozen', false) == false;\n      }";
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
assert.ok(!canonical.includes('academicWritesOpen(sid)'),'The active canonical Rules must remain unchanged until separate owner-approved activation');
console.log('PASS candidate V47 Delete freeze Rules: all 34 candidate academic writes are gated; active canonical Rules remain unchanged');
