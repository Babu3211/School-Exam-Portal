import assert from 'node:assert/strict';
import {previewIemisGradeSheet} from './iemis-grade-sheet-preview.mjs';
import {renderIemisGradeSheetPrint} from './iemis-grade-sheet-print-preview.mjs';
import {iemisEntrySchema} from '../iemis-entry.js';
import {iemisGpa} from '../iemis-ledger.js';
const students=[{id:'s1',nameEnglish:'Alpha'},{id:'s2',nameEnglish:'Beta'}],subjects=[{id:'eng',name:'English',creditHour:4},{id:'math',name:'Mathematics',creditHour:5}];
for(const classNo of ['1','2','3','4','5','6','7','8','9','10'])for(const [term,v46term] of [['1st','first'],['2nd','second'],['3rd','third'],['final','annual']]){
 const draftsBySubject={};
 for(const subject of subjects){const schema=iemisEntrySchema(classNo,v46term,subject.name);const draft={values:Object.fromEntries(schema.filter(x=>!x.readonly).map(x=>[x.key,x.key==='count'?'10':x.key==='obtained'?'35':String(x.max)])),isAbsent:false,incompatible:false};draftsBySubject[subject.id]={s1:draft,s2:draft}}
 const args={classNo,term,students,subjects,draftsBySubject,studentId:'s1'};
 const result=previewIemisGradeSheet(args);
 assert.equal(result.ready,true);assert.equal(result.complete,true);assert.equal(result.student.studentName,'Alpha');assert.equal(result.student.subjects.length,2);
 const expectedGpa=iemisGpa(result.student.subjects,{annual:term==='final',primary:Number(classNo)<=5});
 assert.equal(result.student.gpa,expectedGpa);assert.equal(result.student.gpaLabel,Number.isFinite(expectedGpa)?expectedGpa:'Missing');
 const partial=previewIemisGradeSheet({...args,studentId:'s2',draftsBySubject:{...draftsBySubject,eng:{s1:draftsBySubject.eng.s1}}});
 assert.equal(partial.ready,true);assert.equal(partial.complete,false);assert.equal(partial.student.studentName,'Beta');assert.equal(partial.student.gpa,null);assert.equal(partial.student.gpaLabel,'Missing');assert.ok(partial.student.subjects.some(subject=>subject.displayValue==='Missing'));
 assert.throws(()=>previewIemisGradeSheet({...args,studentId:'outsider'}),/not in selected class/);
 assert.throws(()=>previewIemisGradeSheet({...args,studentId:'../other'}),/Valid student ID/);
 assert.throws(()=>previewIemisGradeSheet({...args,studentId:'x'.repeat(129)}),/Valid student ID/);
 assert.throws(()=>previewIemisGradeSheet({...args,studentId:'s1',subjects:[subjects[0],subjects[0]]}),/duplicate/);
 assert.throws(()=>previewIemisGradeSheet({...args,students:[...students,{id:'s2',nameEnglish:'Duplicate'}]}),/duplicate/);
 assert.throws(()=>previewIemisGradeSheet({...args,studentId:'s1',draftsBySubject:{...draftsBySubject,outsider:{}}}),/Unexpected/);
 assert.throws(()=>previewIemisGradeSheet({...args,students:[]}),/complete class roster/);
 const absentDraft={values:{},isAbsent:true,incompatible:false};
 const absent=previewIemisGradeSheet({...args,allowAbsent:true,draftsBySubject:{...draftsBySubject,eng:{...draftsBySubject.eng,s1:absentDraft}}});
 if(Number(classNo)<=5){assert.equal(absent.ready,false);assert.equal(absent.complete,false);assert.match(absent.reason,/Absent/);assert.equal(absent.student,null);}
 else{// Valid V46 absence prints as Abs with no GPA, as on the V46 Grade Sheet.
  assert.equal(absent.ready,true);assert.equal(absent.student.subjects.find(s=>s.subjectId==='eng').status,'Absent');assert.ok(!Number.isFinite(absent.student.gpa));}
}
const frozenStudents=Object.freeze([{id:'s1',nameEnglish:'Alpha'}]);
const frozenSchema=iemisEntrySchema('1','first','English');
const frozenValues=Object.freeze(Object.fromEntries(frozenSchema.filter(x=>!x.readonly).map(x=>[x.key,x.key==='count'?'10':x.key==='obtained'?'35':String(x.max)])));
const frozenDraft=Object.freeze({values:frozenValues,isAbsent:false,incompatible:false});
const frozenResult=previewIemisGradeSheet({classNo:'1',term:'1st',students:frozenStudents,subjects:Object.freeze([{id:'eng',name:'English',creditHour:4}]),draftsBySubject:Object.freeze({eng:Object.freeze({s1:frozenDraft})}),studentId:'s1'});
assert.equal(frozenResult.ready,true);
const incompletePrint=renderIemisGradeSheetPrint({
 school:{nameEnglish:'SMSS Test School'},
 classNo:'1',term:'1st',students,subjects,academicYear:'2083',allowAbsent:true,studentId:'s2',
 draftsBySubject:{eng:{s1:frozenDraft},math:{s1:frozenDraft,s2:frozenDraft}}
});
assert.equal(incompletePrint.ready,true);
assert.match(incompletePrint.html,/INCOMPLETE MARKS/);
assert.match(incompletePrint.html,/Missing/);
assert.match(incompletePrint.html,/GRADE POINT AVERAGE \(GPA\): Missing/);

console.log('V47 read-only grade sheet preview and class-completeness tests passed');
