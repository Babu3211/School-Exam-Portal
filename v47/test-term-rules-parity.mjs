import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {EXAM_TERMS} from './term-catalog.mjs';
const rules=readFileSync(new URL('./firestore.rules',import.meta.url),'utf8');
const expected=[...EXAM_TERMS];
const parseTerms=source=>[...source.matchAll(/'([^']+)'/g)].map(match=>match[1]);
function verifyTermGuards(source){
 const raw=source.match(/function\s+validRawMark\([^)]*\)\s*\{[\s\S]*?data\.term\s+in\s*(\[[^\]]+\])([\s\S]*?)&& data\.theory is number/);
 assert.ok(raw,'Missing Firestore raw mark term guard');
 assert.deepEqual(parseTerms(raw[1]),expected,'Built-in raw mark term mismatch');
 assert.match(raw[2],/data\.term\.matches\('\^custom_\[a-z0-9\]\[a-z0-9-\]\{0,39\}\$'\)/,'Custom raw mark term regex missing');
 const exam=source.match(/function\s+validExamTerm\([^)]*\)\s*\{([\s\S]*?)\n\s*\}/);
 assert.ok(exam,'Missing Firestore exam term guard');
 assert.match(exam[1],/id\.matches\('\^custom_\[a-z0-9\]\[a-z0-9-\]\{0,39\}\$'\)/,'Custom exam term regex missing');
 assert.match(exam[1],/request\.resource\.data\.label\.size\(\) <= 48/,'Custom exam term label bound missing');
 const settings=source.match(/function validNewSettings\(\)\s*\{([\s\S]*?)\n\s*\}/);
 assert.ok(settings,'Missing Firestore subject assessment settings guard');
 assert.match(settings[1],/d\.examId\.matches\('\^custom_\[a-z0-9\]\[a-z0-9-\]\{0,39\}\$'\)/,'Custom assessment settings term regex missing');
}
assert.equal(new Set(EXAM_TERMS).size,EXAM_TERMS.length,'Duplicate built-in exam term');
const componentBlock=rules.split('match /component_marks/{id} {')[1]?.split('match /subjects/{id}')[0]??'';
assert.ok(componentBlock,'Component mark collection must exist');
const writes=[...componentBlock.matchAll(/allow\s+([^:;]+):\s*if\s*([^;]+);/g)].filter(m=>m[1].split(',').some(p=>['write','create','update','delete'].includes(p.trim())));
assert.ok(writes.length,'Component marks must explicitly deny writes');
for(const clause of writes)assert.equal(clause[2].trim(),'false','Component marks must remain read-only');
verifyTermGuards(rules);
assert.throws(()=>verifyTermGuards(rules.replace("data.term.matches('^custom_[a-z0-9][a-z0-9-]{0,39}$')","false")),/Custom raw mark term regex missing/);
assert.throws(()=>verifyTermGuards(rules.replace("id.matches('^custom_[a-z0-9][a-z0-9-]{0,39}$')","false")),/Custom exam term regex missing/);
console.log('V47 Firestore built-in/custom exam term and settings parity checks passed');
