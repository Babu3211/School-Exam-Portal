import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const consoleSource=read('../v47/primary-assessment-reference-console.mjs');
const classSource=read('../v47/primary-assessment-class-entry.mjs');
const worksheet=read('../v47/primary-assessment-teacher-worksheet.mjs');
const rules=read('../v47/firestore.rules');

for(const token of ['readCanonicalCdcWorksheet','buildCanonicalCdcRecords','saveCanonicalCdcAssessment'])
 assert.ok(consoleSource.includes(token),'Individual/Admin entry must use '+token);
assert.match(consoleSource,/\$\('teacherSaveDraft'\)\.onclick=async\(\)=>[\s\S]*?saveCanonicalCdcAssessment/);
assert.match(consoleSource,/assessment-tool-input/,'Serofero used-tool entry must remain editable');
assert.match(consoleSource,/assessment-method/,'V46 lower-math assessment methods must remain editable');
assert.match(consoleSource,/methods,usedTools/,'Individual Save must persist method and Serofero tool values');
assert.match(consoleSource,/usedTools,previousRatings/,'Individual Save must persist entered tools');
assert.doesNotMatch(consoleSource,/saveMathAssessmentDraft\s*\(/,'Entry UI must not write personal assessment drafts');
for(const token of ['readCanonicalCdcWorksheet','buildCanonicalCdcRecords','saveCanonicalCdcAssessment'])
 assert.ok(classSource.includes(token),'Class entry must use '+token);
assert.doesNotMatch(classSource,/loadMathAssessmentDraft|saveMathAssessmentDraft/,'Class entry must not read/write assessment drafts');
assert.match(classSource,/previousUsedTools:prior\?\.usedTools/,'Class-wide Save must preserve previously entered tools');
assert.match(classSource,/previousMethods:prior\?\.methods/,'Class-wide Save must preserve previously entered methods');
assert.match(worksheet,/export async function loadPrimaryEntryWorksheet\(args\)/);
assert.match(worksheet,/entryOwnerRole:'school_admin'/,'Admin worksheet must be explicitly scoped');
assert.match(rules,/match \/cdc_observations\/\{id\}[\s\S]*?allow create: if validObservation\(\);[\s\S]*?allow update, delete: if false;/);
assert.match(rules,/match \/cdc_serofero_indicators\/\{id\}[\s\S]*?allow create: if validIndicator\(\);[\s\S]*?allow update, delete: if false;/);
assert.match(rules,/function cdcAssigned\(d\)[\s\S]*?teacher_assignments/);
console.log('PASS canonical assessment integration: individual, class and Admin entry use main CDC records; no draft writes; append-only tenant rules');
