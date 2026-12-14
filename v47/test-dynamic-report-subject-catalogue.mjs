import assert from 'node:assert/strict';
import {readRegisteredReportSubjects,selectConfiguredSubjects} from './configured-subject-scope.mjs';
import {prepareConfiguredMarksReview} from './configured-marks-review.mjs';
import {prepareConfiguredGradeReview} from './configured-grade-review.mjs';
import {inspectConfiguredClassMarks} from './configured-mark-preflight.mjs';
import {completeClassDraftId} from './complete-class-draft-document.mjs';

const schoolId='12345678',school={nameEnglish:'Test school'},term='1st';
let classId='3',docs=[];
const api={collection:(_db,...p)=>p.join('/'),where:(...v)=>v,orderBy:(...v)=>v,limit:n=>n,query:(...v)=>v,
 getDocsFromServer:async q=>{assert.equal(q[0],'schools/'+schoolId+'/subjects');assert.deepEqual(q[1],['class','==',classId]);return {docs}},
 getDocs:()=>{throw Error('No cached catalogue')}};
const read=()=>readRegisteredReportSubjects({db:{},api,schoolId,classId,assertCurrent:()=>{}});
for(const [cls,count] of [['3',1],['3',3],['6',9],['6',14]]){
 classId=cls;
 const subjects=Array.from({length:count},(_,i)=>({id:'sub_'+String(i).padStart(2,'0'),schoolId,class:cls,name:['Math','Hamro Serofero','Nepali'][i]??('Custom Topic '+(i+1)),active:true,creditHour:2,customTag:'keep raw data'}));
 docs=subjects.map(({id,...data})=>({id,ref:{path:'schools/'+schoolId+'/subjects/'+id},data:()=>data}));
 assert.deepEqual(await read(),subjects);
 const components=cls==='3'?[{key:'count',name:'No. of Learning Achievement',fullMarks:10},{key:'score',name:'Obtained Learning Achievement',fullMarks:40}]:[{key:'participation',name:'Participation',fullMarks:10},{key:'practical',name:'Practical',fullMarks:10},{key:'term',name:'Term Examination',fullMarks:30}];
 const values=cls==='3'?{count:10,score:32}:{participation:8,practical:8,term:24};
 const students=[{id:'student_1',schoolId,class:cls,active:true,name:'Test Student'}];
 const settings=subjects.map(s=>({id:completeClassDraftId({classId:cls,subjectId:s.id,examId:term}),schoolId,classId:cls,subjectId:s.id,examId:term,active:true,components}));
 const scope=selectConfiguredSubjects({schoolId,classId:cls,examId:term,subjects,settings});
 const bySubject=new Map(settings.map(s=>{
  const checked=inspectConfiguredClassMarks({...s,settings:s,expectedStudentIds:['student_1'],drafts:[{studentId:'student_1',isAbsent:false,values}]});
  assert.equal(checked.complete,true);
  return [s.subjectId,{components,entries:checked.ready}];
 }));
 const input={schoolId,school,classNo:cls,term,students,subjects:scope.subjects,registeredSubjects:scope.registeredSubjects,bySubject};
 const marks=prepareConfiguredMarksReview(input);
 assert.equal(marks.subjectCount,count);
 for(const mode of ['number','entry']){
  const table=marks.ledgerTableFor(mode);
  assert.deepEqual(new Set(table.groups.slice(1).map(g=>g.label)),new Set(subjects.map(s=>s.name)));
  assert.equal(table.groups.length,count+1);assert.equal(table.rows[0].length,table.headers.length);
  const workbook=marks.ledgerExcelFor(mode);
  assert.ok(workbook instanceof Blob&&workbook.size>0);
  const bytes=new Uint8Array(await workbook.arrayBuffer());
  assert.deepEqual(Array.from(bytes.slice(0,4)),[80,75,3,4],'Excel must be a ZIP workbook');
  const xml=new TextDecoder().decode(bytes);
  for(const sub of subjects)assert.ok(xml.includes(sub.name+' — '),'Excel must include '+sub.name);
 }
 const grade=prepareConfiguredGradeReview(input);
 assert.equal(grade.subjectCount,count);
 const sheet=grade.printFor('student_1');assert.equal(sheet.ready,true);
 for(const sub of subjects){assert.ok(sheet.html.includes(sub.name+'</td>'),'Grade Sheet must include '+sub.name);}
 assert.equal(grade.summary.rows[0].subjects.length,count);
 const previous=docs;docs=[{...previous[0],ref:{path:'schools/87654321/subjects/'+previous[0].id}}];await assert.rejects(read(),/Invalid class subject catalog/);
 docs=[previous[0],previous[0]];await assert.rejects(read(),/Invalid class subject catalog/);
 docs=previous;
}
console.log('PASS configured Mark Ledger, Mark Entry Ledger, Excel, and Grade Sheet retain every school-defined subject');
