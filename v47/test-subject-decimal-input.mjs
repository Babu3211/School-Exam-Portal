import assert from 'node:assert/strict';
import {validateSchoolSubject,validateEnglishSubjectName,isEnglishSubjectName} from './subject-validation.mjs';
const base={id:'math',name:'Mathematics',class:'9',creditHour:'4',theoryFullMarks:'75',practicalFullMarks:'25'};
assert.equal(validateSchoolSubject(base).theoryFullMarks,75);
assert.equal(validateSchoolSubject({...base,theoryFullMarks:'125.5',practicalFullMarks:'.5'}).theoryFullMarks,125.5);
assert.equal(validateSchoolSubject({...base,theoryFullMarks:0,practicalFullMarks:'0'}).practicalFullMarks,0);
for(const value of ['abc','75abc','1,000','-1','Infinity','1e3','',null])assert.throws(()=>validateSchoolSubject({...base,theoryFullMarks:value}));
console.log('V47 Examination Settings decimal input validation passed');

for(const name of ['Math','Nepali','Hamro Serofero','Hamro Dhunibeshi','Science & Technology','Opt. II Computer (2083)']){assert.equal(validateEnglishSubjectName(name),name);assert.equal(isEnglishSubjectName(name),true)}
for(const name of ['गणित','नेपाली','Math गणित','१२३','123','', 'Math\nScience']){assert.equal(isEnglishSubjectName(name),false);assert.throws(()=>validateEnglishSubjectName(name),/English or Roman/)}
console.log('PASS English/Roman subject names, no automatic translation or mixed Devanagari');
