import assert from 'node:assert/strict';
import {prepareNebPrivateGradeLedger} from './neb-private-grade-ledger.mjs';
import {inspectNebEnrollment} from './neb-enrollment-review.mjs';
for(const schoolId of ['11111001','22222002'])for(const classNo of ['11','12']){
 const students=['s1','s2','s3'].map(id=>({id,schoolId,class:classNo,active:true,nameEnglish:id}));
 const subjects=['math','robotics'].map(id=>({id,schoolId,class:classNo,active:true,name:id,creditHour:5}));
 const assignment=(studentId,subjectId)=>({id:studentId+':'+subjectId,schoolId,class:classNo,studentId,subjectId});
 const inventory=inspectNebEnrollment({schoolId,classId:classNo,students,subjects,assignments:[assignment('s1','math'),assignment('s2','robotics')]});
 const components=[{key:'theory',name:'Theory',fullMarks:75},{key:'internal',name:'Internal',fullMarks:25}];
 const entries=[{studentId:'s1',isAbsent:false,values:{theory:27,internal:10},totalObtained:37},{studentId:'s2',isAbsent:false,values:{theory:75,internal:9},totalObtained:84},{studentId:'s3',isAbsent:true,values:null,totalObtained:0}];
 const bySubject=new Map(subjects.map(s=>[s.id,{components,entries}]));
 const input={schoolId,classNo,term:'final',school:{nameEnglish:'School'},students,subjects,bySubject,inventory};
 const r=prepareNebPrivateGradeLedger(input);
 assert.equal(r.rows.length,3);assert.deepEqual(r.rows[0],['s1','s1','math',27,75,'D',10,25,'C','D/C minimum met']);
 assert.deepEqual(r.rows[1],['s2','s2','robotics',75,75,'A+',9,25,'D','D/C minimum not met']);
 assert.equal(r.rows[2][2],'No assigned subjects');assert.equal(r.officialGpa,null);assert.equal(r.publicationAllowed,false);
 assert.throws(()=>prepareNebPrivateGradeLedger({...input,term:'1st'}),/Final/);
 assert.throws(()=>prepareNebPrivateGradeLedger({...input,inventory:{...inventory,schoolId:'99999999'}}),/inventory/);
 assert.throws(()=>prepareNebPrivateGradeLedger({...input,inventory:{...inventory,studentRows:inventory.studentRows.slice(1)}}),/roster/);
 const missing=prepareNebPrivateGradeLedger({...input,subjects:[subjects[0]],registeredSubjects:subjects,bySubject:new Map([['math',{components,entries}]])});
 assert.equal(missing.rows[1].at(-1),'Settings or Draft requires review');
}
console.log('PASS NEB private Final component ledger: explicit assignments only, D/C minimums, missing registration/settings, tenant scope, no official GPA');
