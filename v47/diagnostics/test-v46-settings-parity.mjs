import assert from 'node:assert/strict';
import {summarizeV46SettingsParity} from './v46-settings-parity.mjs';
const schoolId='300160003';
const component=(name,fullMarks)=>({name,fullMarks});
const subject=(id,cls,name)=>({id,schoolId,class:cls,name,active:true});
const legacy=(id,classGroup,subjectName,components,className='')=>({id,fields:{classGroup,subject:subjectName,components,...(className?{className}:{})}});
const target=(id,classId,subjectId,examId,components)=>({id,schoolId,classId,subjectId,examId,active:true,components});
const subjects=[subject('math6','6','Mathematics'),subject('computer9','9','Computer'),subject('science3','3','Science')];
const legacySettings=[
 legacy('v46_math','6-8','Mathematics',[component('Written',40),component('Practical',60)]),
 legacy('v46_computer','9-10','Computer',[component('Written',70),component('Practical',30),component('TH (Theory)',50)])
];
const targetSettings=[
 target('6_math6_1st','6','math6','1st',[component('Written',40),component('Practical',60)]),
 target('6_math6_2nd','6','math6','2nd',[component('Written',35),component('Practical',65)]),
 target('9_computer9_1st','9','computer9','1st',[component('Written',70),component('Practical',30)]),
 target('9_computer9_final','9','computer9','final',[component('Written',70),component('Practical',30),component('TH (Theory)',50)]),
 target('6_math6_1st_duplicate','6','math6','1st',[component('Written',40),component('Practical',60)])
];
const report=summarizeV46SettingsParity({schoolId,legacySettings,subjects,targetSettings});
assert.equal(report.sourceLegacySettings,2);
assert.equal(report.activeSubjects,3);
assert.equal(report.targetCommonSettings,0);
assert.equal(report.targetTermScopedSettings,4);
assert.equal(report.targetInactiveTermScopedSettings,0);
assert.equal(report.classes['6'].legacySource.matched,1);
assert.equal(report.classes['6'].terms['1st'].duplicate,1);
assert.deepEqual(report.classes['6'].terms['1st'].duplicateSubjectIds,['math6']);
assert.equal(report.classes['6'].terms['1st'].existingDocumentCounts.math6,2);
assert.equal(report.classes['6'].terms['2nd'].conflict,1);
assert.deepEqual(Object.keys(report.classes['6'].terms),['1st','2nd','final']);
assert.equal(report.classes['6'].terms.final.missing,1);
assert.equal(report.classes['3'].legacySource.missing,1);
assert.deepEqual(report.classes['3'].legacySource.missingSubjectIds,['science3']);
assert.equal(report.classes['3'].terms['1st'].invalid,0);
assert.equal(report.classes['9'].terms['1st'].matched,1);
assert.equal(report.classes['9'].terms.final.matched,1,'V46 final TH theory is added dynamically, not part of shared base Settings');
assert.throws(()=>summarizeV46SettingsParity({schoolId,legacySettings:[],subjects:[],targetSettings:Array(3001).fill({})}),/Bounded/);
console.log('PASS read-only V46 shared Settings parity: source identity, per-term matches, missing/conflicting/duplicate scopes and final theory normalization');
