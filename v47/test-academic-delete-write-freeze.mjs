import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const baseline=readFileSync(new URL('./diagnostics/reviewed-save-prior-firestore.rules',import.meta.url),'utf8');
const rules=readFileSync(new URL('./diagnostics/academic-delete-firestore.rules',import.meta.url),'utf8');
const activeRules=readFileSync(new URL('./firestore.rules',import.meta.url),'utf8');
assert.equal(activeRules,rules,'V47 active Firestore Rules must enforce the tested temporary Delete write freeze');
assert.equal(createHash('sha1').update('blob '+Buffer.byteLength(baseline)+'\0').update(baseline).digest('hex'),'f0b324aedbdd72a1217d55dad3ff1802ed0e1d32');
assert.ok(!baseline.includes('academicWriteFrozen'),'Approved Rules must not be changed by candidate');
const marker='      allow get: if canRead(sid);\n      allow list: if superAdmin();';
assert.ok(rules.includes(marker));
const tail=rules.slice(rules.indexOf(marker)),head=rules.slice(0,rules.indexOf(marker));
const clauses=[...tail.matchAll(/allow\s+(?:create|update|delete|write)(?:\s*,\s*(?:create|update|delete|write))*\s*:\s*if\s+([\s\S]*?);/g)].map(m=>m[1].trim()).filter(s=>s!=='false'&&s!=='superAdmin() && validSchool(sid)');
assert.equal(clauses.length,34);
assert.ok(clauses.every(s=>s.endsWith('&& academicWritesOpen(sid)')));
assert.ok(head.includes("get(schoolPath(sid)).data.get('academicWriteFrozen', false) == false"));
const finance=head.slice(head.indexOf('match /schools/{sid}'));
assert.equal((finance.match(/academicWritesOpen\(sid\)/g)||[]).length,1,'Freeze function only, not finance clauses');
assert.match(tail,/allow create: if \(\(superAdmin\(\) && validMember\(\)\) \|\| adminCanCreate\(\)\) && academicWritesOpen\(sid\)/);
assert.match(tail,/allow create: if \(\(memberRole\(sid, 'school_admin'\) && validAdminAttendance\(\)\) \|\| teacherAttendanceAllowed\(sid, id\)\) && academicWritesOpen\(sid\)/);
console.log('PASS active V47 Firestore Rules gate all 34 school-scoped writes during Delete freeze; finance rules excluded');

// Ensure every byte of the candidate is explained by the intended freeze transform.
const start=baseline.indexOf(marker);assert.ok(start>=0);
const expectedTail=baseline.slice(start).replace(/(allow\s+(?:create|update|delete|write)(?:\s*,\s*(?:create|update|delete|write))*\s*:\s*if\s+)([\s\S]*?);/g,(whole,lead,expr)=>{
 if(expr.trim()==='false'||expr.trim()==='superAdmin() && validSchool(sid)')return whole;
 const wrap=expr.includes('|| adminCanCreate()')||expr.includes('|| adminCanUpdate()')||expr.trim()==="(memberRole(sid, 'school_admin') && validAdminAttendance()) || teacherAttendanceAllowed(sid, id)";
 return lead+(wrap?'('+expr+')':expr)+' && academicWritesOpen(sid);';
});
assert.equal(rules,baseline.slice(0,start)+"      // Trusted maintenance field; reads and finance rules remain unchanged.\n      function academicWritesOpen(sid) {\n        return get(schoolPath(sid)).data.get('academicWriteFrozen', false) == false;\n      }\n"+expectedTail,'Candidate must preserve all other Rules bytes');
