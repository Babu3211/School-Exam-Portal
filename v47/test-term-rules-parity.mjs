import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {EXAM_TERMS} from './term-catalog.mjs';
const rules=readFileSync(new URL('./firestore.rules',import.meta.url),'utf8');
const parseTerms=source=>[...source.matchAll(/'([^']+)'/g)].map(match=>match[1]);
assert.equal(new Set(EXAM_TERMS).size,EXAM_TERMS.length,'Duplicate built-in exam term');
const guards=[
 {name:'raw marks',pattern:/data\.term in (\[[^\]]+\])/},
 {name:'teacher drafts',pattern:/d\.examId in (\[[^\]]+\])/},
 {name:'exam definitions',pattern:/id in (\[[^\]]+\])/},
 {name:'subject assessment settings',pattern:/d\.examId in (\[[^\]]+\])/}
];
const sources=[
 rules.match(/function validRawMark\(sid, id\) \{([\s\S]*?)\n      \}/)?.[1],
 rules.match(/function validTeacherDraft\(\) \{([\s\S]*?)\n\s*\}/)?.[1],
 rules.match(/function validExamTerm\(\) \{([\s\S]*?)\n\s*\}/)?.[1],
 rules.match(/function validNewSettings\(\) \{([\s\S]*?)\n\s*\}/)?.[1]
];
for(let i=0;i<guards.length;i++){
 assert.ok(sources[i],'Missing Firestore guard: '+guards[i].name);
 const match=sources[i].match(guards[i].pattern);
 assert.ok(match,'Missing term allowlist: '+guards[i].name);
 assert.deepEqual(parseTerms(match[1]),EXAM_TERMS,'Term mismatch in '+guards[i].name);
}
const component=rules.split('match /component_marks/{id} {')[1]?.split('match /subjects/{id}')[0]??'';
assert.ok(component);
const writeRules=[...component.matchAll(/allow\s+([^:;]+):\s*if\s*([^;]+);/g)].filter(m=>m[1].split(',').some(p=>['write','create','update','delete'].includes(p.trim())));
assert.ok(writeRules.length);
for(const rule of writeRules)assert.equal(rule[2].trim(),'false','Component marks must remain read-only');
assert.equal(rules.split('match /marks/{id}').length-1,1,'Marks rules must occur exactly once');
assert.equal(rules.split('match /exams/{id}').length-1,1,'Exam rules must occur exactly once');
assert.equal(rules.split('match /mark_settings/{id}').length-1,1,'Settings rules must occur exactly once');
assert.equal(rules.split('match /{document=**}').length-1,1,'Default deny must occur exactly once');
console.log('PASS V47 Firestore built-in exam term and settings parity; custom terms remain disabled until full CRUD/rules support exists');
