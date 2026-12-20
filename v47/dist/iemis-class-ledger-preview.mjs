// Offline-only, class-scoped IEMIS ledger preview; never reads or writes Firestore.
import {inspectIemisClassDraft} from './iemis-class-draft-preview.mjs';
import {previewIemisEntryResult} from './iemis-entry-result-preview.mjs';
export function previewIemisClassLedger({classNo,term,subject,students,drafts,allowAbsent=false}){
 const audit=inspectIemisClassDraft({classNo,term,subject,students,drafts,allowAbsent});
 const invalidById=new Map(audit.invalid.map(item=>[item.studentId,item.reason]));
 const missingSet=new Set(audit.missing);
 const rows=students.map(student=>{
  const id=student.id;
  if(missingSet.has(id)||invalidById.has(id)){
   const invalidAbsent=invalidById.has(id)&&drafts[id]?.isAbsent===true;
   return {studentId:id,studentName:String(student.nameEnglish??student.name??''),record:null,summary:{complete:false,missing:true},status:invalidAbsent?'InvalidAbsent':'Missing',displayValue:'Missing',issue:invalidById.get(id)??'Marks not entered'};
  }
  const {record,summary}=previewIemisEntryResult(classNo,term,subject,drafts[id]);
  if(record?.isAbsent===true)return {studentId:id,studentName:String(student.nameEnglish??student.name??''),record,summary,status:'Absent',displayValue:'Abs',issue:null};
  if(!record||!summary?.complete)return {studentId:id,studentName:String(student.nameEnglish??student.name??''),record:null,summary:{complete:false,missing:true},status:'Missing',displayValue:'Missing',issue:'Marks not entered'};
  return {studentId:id,studentName:String(student.nameEnglish??student.name??''),record,summary,status:'Complete',displayValue:null,issue:null};
 });
 // Incomplete classes remain visible for review; completeness still gates
 // any separate official publication workflow.
 return {complete:audit.complete,total:rows.length,missing:audit.missing,invalid:audit.invalid,rows};
}
