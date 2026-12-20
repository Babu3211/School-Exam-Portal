import assert from 'node:assert/strict';
import {validateCompleteClassMarks} from './class-mark-completeness.mjs';
const schoolId='12345678',classId='9',term='1st',subjectId='math';
const mark=(studentId,overrides={})=>({studentId,class:classId,term,subjectId,theory:30,practical:10,...overrides});
const args={schoolId,classId,term,subjectId,expectedStudentIds:['student-1','student-2']};
assert.equal(validateCompleteClassMarks({...args,entries:[mark('student-2'),mark('student-1')]}).count,2);
assert.throws(()=>validateCompleteClassMarks({...args,entries:[mark('student-1')]}),/Cannot save: 1 students/);
assert.throws(()=>validateCompleteClassMarks({...args,entries:[]}),/Cannot save: 2 students/);
assert.throws(()=>validateCompleteClassMarks({...args,entries:[mark('student-1'),mark('student-1')]}),/Duplicate student/);
assert.throws(()=>validateCompleteClassMarks({...args,entries:[mark('student-1'),mark('outsider')]}),/not in selected/);
assert.throws(()=>validateCompleteClassMarks({...args,entries:[mark('student-1'),mark('student-2',{subjectId:'science'})]}),/Mixed class/);
assert.throws(()=>validateCompleteClassMarks({...args,entries:[mark('student-1'),mark('student-2',{theory:''})]}),/Marks must/);
assert.throws(()=>validateCompleteClassMarks({...args,expectedStudentIds:['student-1','student-1'],entries:[mark('student-1')]}),/duplicate roster/);
assert.throws(()=>validateCompleteClassMarks({...args,expectedStudentIds:[],entries:[]}),/Class roster required/);
assert.throws(()=>validateCompleteClassMarks({...args,schoolId:'../other',entries:[mark('student-1')]}),/School ID must be an IEMIS number string|Invalid school ID/);
assert.throws(()=>validateCompleteClassMarks({...args,expectedStudentIds:Array.from({length:101},(_,i)=>'s'+i),entries:[]}),/Class roster required/);
assert.throws(()=>validateCompleteClassMarks({...args,entries:Array.from({length:101},(_,i)=>mark('s'+i))}),/Mark entries required/);
for(const invalid of ['   ',true,false,[],{},'0x10','1e2','Infinity','NaN','-1']){
 assert.throws(()=>validateCompleteClassMarks({...args,entries:[mark('student-1'),mark('student-2',{theory:invalid})]}),/Marks must/,'Invalid theory score: '+String(invalid));
 assert.throws(()=>validateCompleteClassMarks({...args,entries:[mark('student-1'),mark('student-2',{practical:invalid})]}),/Marks must/,'Invalid practical score: '+String(invalid));
}
assert.equal(validateCompleteClassMarks({...args,entries:[mark('student-1',{theory:'0',practical:'10.5'}),mark('student-2',{theory:'.5',practical:0})]}).count,2);
for(const value of ['0','100','101','350','10.5','.5',' 20 ','00.50']){
 const validated=validateCompleteClassMarks({...args,entries:[mark('student-1',{theory:value,practical:value}),mark('student-2')]});
 assert.equal(validated.count,2,'Valid decimal string should be accepted: '+value);
}

// Direct class-save validation remains aligned with the 100-student class limit.
const classIds=Array.from({length:100},(_,i)=>'student_'+String(i+1));
const classEntries=classIds.map(id=>mark(id));
const classArgs={...args,expectedStudentIds:classIds,entries:classEntries};
const classResult=validateCompleteClassMarks(classArgs);
assert.equal(classResult.count,100);
assert.equal(new Set(classResult.entries.map(entry=>entry.studentId)).size,100);
assert.throws(()=>validateCompleteClassMarks({...classArgs,expectedStudentIds:[...classIds,'student_71'],entries:[...classEntries,mark('student_71')]}),/Class roster required/);
assert.throws(()=>validateCompleteClassMarks({...classArgs,entries:[...classEntries,mark('student_71')]}),/Mark entries required/);
assert.throws(()=>validateCompleteClassMarks({...classArgs,entries:classEntries.slice(0,-1)}),/Cannot save: 1 students/);
assert.throws(()=>validateCompleteClassMarks({...classArgs,entries:[...classEntries.slice(0,-1),mark('student_1')]}),/Duplicate student/);
assert.throws(()=>validateCompleteClassMarks({...classArgs,entries:classEntries.map((entry,i)=>i===99?{...entry,theory:' '}:entry)}),/Marks must/);

// Additional fail-closed regression matrix for full-class roster and mark identity.
const invalidRosterIds=[
 null,undefined,'',' ','../student','student/id','student:id','student.id',
 'a'.repeat(129),123,{},[]
];
for(const badId of invalidRosterIds){
 assert.throws(()=>validateCompleteClassMarks({
  ...args,expectedStudentIds:['student-1',badId],entries:[mark('student-1'),mark('student-2')]
 }),/Invalid or duplicate roster student ID/);
}
for(const badSubject of [null,undefined,'',' ','../math','math/science','math:science','m'.repeat(129)]){
 assert.throws(()=>validateCompleteClassMarks({...args,subjectId:badSubject,entries:[mark('student-1'),mark('student-2')]}),/Invalid selected subject ID/);
}
for(const badEntries of [null,undefined,{},'not an array']){
 assert.throws(()=>validateCompleteClassMarks({...args,entries:badEntries}),/Mark entries required/);
}
for(const badRoster of [null,undefined,{},'student-1']){
 assert.throws(()=>validateCompleteClassMarks({...args,expectedStudentIds:badRoster}),/Class roster required/);
}
for(const mismatch of [
 {class:'8'},{term:'final'},{subjectId:'science'},
 {studentId:'outsider'}
]){
 assert.throws(()=>validateCompleteClassMarks({
  ...args,entries:[mark('student-1'),mark('student-2',mismatch)]
 }),/Mixed class|not in selected/);
}
for(const badStudentId of [null,undefined,'','../other','s/2',123]){
 assert.throws(()=>validateCompleteClassMarks({
  ...args,entries:[mark('student-1'),mark('student-2',{studentId:badStudentId})]
 }),/Invalid student ID/);
}
for(const badSubjectId of [null,undefined,'','../other','math/extra',123]){
 assert.throws(()=>validateCompleteClassMarks({
  ...args,entries:[mark('student-1'),mark('student-2',{subjectId:badSubjectId})]
 }),/Invalid subject ID/);
}
assert.deepEqual(
 validateCompleteClassMarks({...args,entries:[mark('student-2'),mark('student-1')]}).entries.map(x=>x.studentId),
 ['student-2','student-1'],
 'Validation must preserve submitted order without silently remapping student marks'
);
for(const malformedEntry of [null,undefined,[],[mark('student-2')],{},'not an entry',123]){
 assert.throws(()=>validateCompleteClassMarks({
  ...args,entries:[mark('student-1'),malformedEntry]
 }),/Mark entry required|Invalid student ID/,'Malformed marks payload must be rejected');
}
// Read-only staging may opt into the higher bounded limit explicitly.
const largeIds=Array.from({length:1500},(_,i)=>'large_'+i);
const large=validateCompleteClassMarks({schoolId,classId,term,subjectId,expectedStudentIds:largeIds,entries:largeIds.map(mark),maxStudents:1500});
assert.equal(large.count,1500);
assert.throws(()=>validateCompleteClassMarks({schoolId,classId,term,subjectId,expectedStudentIds:[...largeIds,'large_1500'],entries:[...largeIds,'large_1500'].map(mark),maxStudents:1500}),/Class roster required/);
console.log('V47 100-row save validation and explicit 1,500-row read-only staging validation passed');

// Shared 100-student class limit boundary suite (runs with test:v47:marks-complete).
await import('./test-class-size-limit.mjs');
