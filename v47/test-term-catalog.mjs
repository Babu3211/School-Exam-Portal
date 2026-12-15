import assert from 'node:assert/strict';
import {EXAM_TERMS,validateExamTerm,prepareCustomExamTerm} from './term-catalog.mjs';
import {validateMarkEntry,markEntryId} from './marks-service.mjs';
import {validateCompleteClassMarks} from './class-mark-completeness.mjs';
import {schoolDocumentPath} from './school-paths.mjs';
assert.deepEqual(EXAM_TERMS,['weekly','monthly','1st','2nd','3rd','final']);
const markPaths=new Set();
const custom=prepareCustomExamTerm('Mid Term 1');
assert.deepEqual(custom,{id:'custom_mid-term-1',label:'Mid Term 1'});
assert.equal(validateExamTerm(custom.id),custom.id);
const nepaliCustom=prepareCustomExamTerm('त्रैमासिक परीक्षा');
assert.equal(nepaliCustom.label,'त्रैमासिक परीक्षा');
assert.equal(validateExamTerm(nepaliCustom.id),nepaliCustom.id);
assert.match(nepaliCustom.id,/^custom_[a-z0-9-]+$/);

assert.throws(()=>validateExamTerm('custom_bad/id'),/Unsupported/);
assert.throws(()=>prepareCustomExamTerm('x'),/2–48/);
for(const term of [...EXAM_TERMS,custom.id]){
 assert.equal(validateExamTerm(term),term);
 const entry={studentId:'student_1',subjectId:'math',class:'9',term,theory:30,practical:10};
 assert.equal(validateMarkEntry(entry).term,term);
 assert.equal(markEntryId(entry),`${term}:student_1:math`);
 const schoolA=schoolDocumentPath('12345678','marks',markEntryId(entry));
 const schoolB=schoolDocumentPath('87654321','marks',markEntryId(entry));
 assert.notEqual(schoolA,schoolB,'Marks must be isolated by school');
 assert.ok(!markPaths.has(schoolA),'Distinct exam terms must not overwrite marks');
 markPaths.add(schoolA);
 const full={schoolId:'12345678',classId:'9',term,subjectId:'math',expectedStudentIds:['student_1','student_2']};
 assert.equal(validateCompleteClassMarks({...full,entries:[entry,{...entry,studentId:'student_2'}]}).count,2);
 assert.throws(()=>validateCompleteClassMarks({...full,entries:[entry]}),/Cannot save: 1 students/);
 assert.throws(()=>validateCompleteClassMarks({...full,entries:[entry,{...entry,studentId:'student_2',term:'1st'===term?'2nd':'1st'}]}),/Mixed class, term or subject/);
}
assert.equal(markPaths.size,EXAM_TERMS.length+1);
for(const term of ['',null,'third','3rd term','annual','Weekly','custom_','custom_-bad','custom_a'.repeat(20)])assert.throws(()=>validateExamTerm(term),/Unsupported exam term/);
console.log('V47 built-in and custom exam term validation checks passed');
