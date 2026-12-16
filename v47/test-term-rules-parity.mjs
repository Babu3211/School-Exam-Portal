import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {EXAM_TERMS} from './term-catalog.mjs';
const rules=readFileSync(new URL('./firestore.rules',import.meta.url),'utf8');
const parseTerms=source=>[...source.matchAll(/'([^']+)'/g)].map(match=>match[1]);
const builtins=EXAM_TERMS;
assert.equal(new Set(builtins).size,builtins.length,'Duplicate built-in exam terms');
const raw=rules.match(/function validRawMark\(sid, id\) \{([\s\S]*?)\n      \}/);
assert.ok(raw,'Raw marks rule missing');
for(const term of builtins)assert.ok(raw[1].includes("'"+term+"'"),'Raw marks missing built-in '+term);
for(const required of [
 "data.term.matches('^custom_[a-z0-9][a-z0-9-]{0,39}$')",
 'exists(examPath)',
 "exam.get('schoolId','') == sid",
 "exam.get('term','') == data.term",
 "exam.get('label','').size() >= 2",
 "exam.get('label','').size() <= 48"
])assert.ok(raw[1].includes(required),'Raw marks custom term guard missing '+required);
const draft=rules.match(/function validTeacherDraft\(\) \{([\s\S]*?)\n\s*\}/);
assert.ok(draft,'Teacher draft rule missing');
for(const required of [
 "d.examId.matches('^custom_[a-z0-9][a-z0-9-]{0,39}$')",
 'exists(examPath)',
 "get(examPath).data.get('schoolId','') == sid",
 "get(examPath).data.get('term','') == d.examId",
 "get(examPath).data.get('label','').size() <= 48"
])assert.ok(draft[1].includes(required),'Teacher draft custom term guard missing '+required);
const exam=rules.match(/function validExamTerm\(\) \{([\s\S]*?)\n\s*\}/);
assert.ok(exam,'Exam term guard missing');
assert.ok(exam[1].includes("id.matches('^custom_[a-z0-9][a-z0-9-]{0,39}$')"));
assert.ok(exam[1].includes("d.keys().hasOnly(['schoolId','term','label'])"));
assert.ok(exam[1].includes("d.keys().hasAll(['schoolId','term','label'])"));
assert.ok(exam[1].includes('d.label.size() >= 2 && d.label.size() <= 48'));
assert.ok(exam[1].includes('d.schoolId == sid && d.term == id'));
const settings=rules.match(/function validNewSettings\(\) \{([\s\S]*?)\n\s*\}/);
assert.ok(settings,'Subject assessment settings rule missing');
assert.ok(settings[1].includes("d.examId.matches('^custom_[a-z0-9][a-z0-9-]{0,39}$')"));
assert.ok(settings[1].includes('exists(examPath)'));
assert.ok(settings[1].includes("get(examPath).data.get('schoolId','') == sid"));
assert.ok(settings[1].includes("get(examPath).data.get('term','') == d.examId"));
assert.ok(settings[1].includes("get(examPath).data.get('label','').size() <= 48"));
const component=rules.split('match /component_marks/{id} {')[1]?.split('match /subjects/{id}')[0]??'';
assert.ok(component);
const writeRules=[...component.matchAll(/allow\s+([^:;]+):\s*if\s*([^;]+);/g)].filter(m=>m[1].split(',').some(p=>['write','create','update','delete'].includes(p.trim())));
assert.ok(writeRules.length);
for(const rule of writeRules)assert.equal(rule[2].trim(),'false','Component marks must remain read-only');
assert.equal(rules.split('match /marks/{id}').length-1,1,'Marks rules must occur exactly once');
assert.equal(rules.split('match /exams/{id}').length-1,1,'Exam rules must occur exactly once');
assert.equal(rules.split('match /mark_settings/{id}').length-1,1,'Settings rules must occur exactly once');
assert.equal(rules.split('match /{document=**}').length-1,1,'Default deny must occur exactly once');
console.log('PASS V47 Firestore built-in/custom exam term and settings parity; school-scoped term registration required');
