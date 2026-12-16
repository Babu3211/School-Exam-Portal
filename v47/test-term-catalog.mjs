import assert from 'node:assert/strict';
import {validateCustomExamTermId,normalizeExamTermLabel,validateCustomExamTermDocument,assertUniqueExamTermLabel} from './custom-exam-term-schema.mjs';

const customId='custom_123456789abc';
const customDoc={schoolId:'12345678',term:customId,label:'Unit Test',normalizedLabel:'unit test',labelKey:'unit test',order:5,kind:'custom',active:true,schemaVersion:1,createdAt:{seconds:1},createdBy:'admin-1',updatedAt:{seconds:2},updatedBy:'admin-1'};
assert.equal(validateCustomExamTermId(customId),customId);
assert.equal(normalizeExamTermLabel('  UNIT   Test  '),'unit test');
assert.equal(assertUniqueExamTermLabel('Quarterly',['First Term','Second Term']),'quarterly');
assert.deepEqual(validateCustomExamTermDocument({id:customId,data:customDoc,schoolId:'12345678'}),{id:customId,schoolId:'12345678',label:'Unit Test',normalizedLabel:'unit test',order:5,active:true,kind:'custom'});
for(const id of ['1st','custom_short','custom_ABCDEF123456','custom_123456789012345678901234567890123'])assert.throws(()=>validateCustomExamTermId(id),/Invalid custom/);
for(const label of ['', '   ', 'x'.repeat(61), null])assert.throws(()=>normalizeExamTermLabel(label),/Invalid exam term label/);
assert.throws(()=>assertUniqueExamTermLabel('  unit test ',['Unit Test']),/already exists/);
for(const [patch,school] of [
 [{schoolId:'87654321'},'12345678'],
 [{term:'custom_abcdefghijkl'},'12345678'],
 [{kind:'builtin'},'12345678'],
 [{schemaVersion:2},'12345678'],
 [{order:-1},'12345678'],
 [{order:10000},'12345678'],
 [{active:'true'},'12345678'],
 [{label:'  Unit Test'},'12345678'],
 [{unexpected:true},'12345678'],
 [{createdBy:''},'12345678'],
 [{updatedAt:null},'12345678']
]){
 const data={...customDoc,...patch};
 assert.throws(()=>validateCustomExamTermDocument({id:customId,data,schoolId:school}));
}
assert.throws(()=>validateCustomExamTermDocument({id:customId,data:customDoc,schoolId:'87654321'}),/identity mismatch/);
console.log('V47 custom exam term pure schema checks passed (authorization still requires server lookup)');
import {resolveSchoolExamTerm} from './verified-exam-term-resolver.mjs';
const verifiedSession={schoolId:'12345678',uid:'admin-1',role:'school_admin',authorization:'firestore-verified-read'};
const termDocuments=new Map([
 ['schools/12345678/exams/1st',{schoolId:'12345678',term:'1st'}],
 ['schools/12345678/exams/'+customId,customDoc],
 ['schools/12345678/exam_term_labels/unit test',{schoolId:'12345678',labelKey:'unit test',normalizedLabel:'unit test',termId:customId,createdBy:'admin-1'}],
 ['schools/12345678/exams/custom_abcdefghijkl',{...customDoc,term:'custom_abcdefghijkl',active:false}],
 ['schools/12345678/exams/custom_abcdefghijklmnop',{...customDoc,term:'custom_abcdefghijklmnop',schoolId:'87654321'}]
]);
const readServer=async path=>termDocuments.get(path)??null;
assert.equal((await resolveSchoolExamTerm({schoolId:'12345678',termId:'1st',session:verifiedSession,readDocument:readServer})).label,'First Term');
assert.equal((await resolveSchoolExamTerm({schoolId:'12345678',termId:customId,session:verifiedSession,readDocument:readServer})).normalizedLabel,'unit test');
await assert.rejects(()=>resolveSchoolExamTerm({schoolId:'12345678',termId:'custom_abcdefghijkl',session:verifiedSession,readDocument:readServer}),/inactive/i);
await assert.rejects(()=>resolveSchoolExamTerm({schoolId:'12345678',termId:'custom_missing12345',session:verifiedSession,readDocument:readServer}),/not found/i);
await assert.rejects(()=>resolveSchoolExamTerm({schoolId:'87654321',termId:customId,session:verifiedSession,readDocument:readServer}),/Verified school session/i);
await assert.rejects(()=>resolveSchoolExamTerm({schoolId:'12345678',termId:customId,session:{...verifiedSession,authorization:'client-claimed'},readDocument:readServer}),/Verified school session/i);
await assert.rejects(()=>resolveSchoolExamTerm({schoolId:'12345678',termId:customId,session:verifiedSession,readDocument:async()=>({...customDoc,schoolId:'87654321'})}),/identity mismatch/i);
await assert.rejects(()=>resolveSchoolExamTerm({schoolId:'12345678',termId:customId,session:verifiedSession,readDocument:async()=>({...customDoc,unexpected:true})}),/document fields/i);
console.log('V47 server-backed school term resolver checks passed');


import {EXAM_TERMS,validateExamTerm} from './term-catalog.mjs';
import {validateMarkEntry,markEntryId} from './marks-service.mjs';
import {validateCompleteClassMarks} from './class-mark-completeness.mjs';
import {schoolDocumentPath} from './school-paths.mjs';
assert.deepEqual(EXAM_TERMS,['weekly','monthly','1st','2nd','3rd','final']);
const markPaths=new Set();
for(const term of EXAM_TERMS){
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
assert.equal(markPaths.size,EXAM_TERMS.length);
for(const term of ['',null,'third','3rd term','annual','Weekly'])assert.throws(()=>validateExamTerm(term),/Unsupported exam term/);
console.log('V47 six exam term validation checks passed');
