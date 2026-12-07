import assert from 'node:assert/strict';
import {reviewNebAnnualSubject,reviewNebAnnualStudent} from './neb-upper-secondary-review.mjs';
const sample=(classId='12',subjectId='custom',th=27,int=10)=>({classId,subjectId,creditHour:5,theory:{fullMarks:75,creditHour:3.75,obtained:th},internal:{fullMarks:25,creditHour:1.25,obtained:int}});
for(const classId of ['11','12']){
 const edge=reviewNebAnnualSubject(sample(classId));
 assert.equal(edge.theory.grade,'D');assert.equal(edge.internal.grade,'C');assert.equal(edge.meetsMinimum,true);assert.equal(edge.weightedPoint,1.7);assert.equal(edge.finalGrade,null);
 assert.equal(reviewNebAnnualSubject(sample(classId,'custom',26,25)).meetsMinimum,false);
 const lowerInternal=reviewNebAnnualSubject(sample(classId,'custom',75,9));
 assert.equal(lowerInternal.internal.grade,'D');assert.equal(lowerInternal.meetsMinimum,false);assert.equal(lowerInternal.weightedPoint,null);
 const equal={classId,subjectId:'custom_computer',creditHour:5,theory:{fullMarks:50,creditHour:2.5,obtained:18},internal:{fullMarks:50,creditHour:2.5,obtained:20}};
 assert.equal(reviewNebAnnualSubject(equal).weightedPoint,1.8);
 assert.equal(reviewNebAnnualSubject({...equal,theory:{...equal.theory,obtained:17}}).meetsMinimum,false);
 const missing=reviewNebAnnualSubject(sample(classId,'custom',null,25));assert.equal(missing.status,'incomplete');
 const absent=reviewNebAnnualSubject({...sample(classId,'custom',null,null),isAbsent:true});assert.equal(absent.status,'absent');
 assert.throws(()=>reviewNebAnnualSubject({...sample(classId),isAbsent:true}),/Absent/);
 assert.throws(()=>reviewNebAnnualSubject(sample(classId,'custom',76,25)),/Invalid/);
 assert.throws(()=>reviewNebAnnualSubject(sample(classId,'custom','27',10)),/Invalid/);
 assert.throws(()=>reviewNebAnnualSubject({...equal,creditHour:6}),/credit/);
 const args={classId,expectedSubjectIds:['custom','custom_computer'],subjects:[sample(classId),equal]};
 const result=reviewNebAnnualStudent(args);assert.equal(result.creditHours,10);assert.ok(Math.abs(result.candidateGpa-1.75)<1e-10);assert.equal(result.officialGpa,null);assert.equal(result.publicationAllowed,false);
 assert.equal(reviewNebAnnualStudent({...args,subjects:[sample(classId,'custom',26,25),equal]}).candidateGpa,null);
 assert.throws(()=>reviewNebAnnualStudent({...args,subjects:[equal,equal]}),/duplicate/);
 assert.throws(()=>reviewNebAnnualStudent({...args,expectedSubjectIds:['custom']}),/roster/);
}
assert.throws(()=>reviewNebAnnualSubject(sample('10')),/11\/12/);
console.log('PASS NEB 2083 Grade 11/12 candidate: exact TH/IN minimums, configured maxima and credit split, absence, missing, custom subject roster and no official grade or publication');
