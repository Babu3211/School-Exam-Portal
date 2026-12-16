// Offline-only grade sheet projection. It is not an official printed certificate.
import {previewIemisGradeLedger} from './iemis-grade-ledger-preview.mjs';
// Incomplete records remain visible with explicit Missing labels. GPA stays
// Missing until every required subject result is complete.
export function createIemisGradeSheetPreview(args){
 const ledger=previewIemisGradeLedger(args);
 const byId=new Map(ledger.rows.map(row=>[row.studentId,row]));
 return studentId=>{
  if(typeof studentId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(studentId))throw Error('Valid student ID required');
  const row=byId.get(studentId);
  if(!row)throw Error('Student not in selected class');
  if(row.subjects.some(subject=>['Absent','InvalidAbsent'].includes(subject.status)))return {ready:false,complete:row.complete,reason:'Absent student result is not eligible for a Grade Sheet',student:null};
  return {ready:true,complete:row.complete,reason:row.complete?null:'Some subject marks are missing or invalid',missing:ledger.missing.filter(item=>item.studentId===studentId),student:{studentId:row.studentId,studentName:row.studentName,classNo:String(args.classNo),term:args.term,subjects:structuredClone(row.subjects),gpa:row.gpa,gpaLabel:row.gpaLabel,incomplete:!row.complete}};
 };
}
export function previewIemisGradeSheet({studentId,...args}){
 if(typeof studentId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(studentId))throw Error('Valid student ID required');
 return createIemisGradeSheetPreview(args)(studentId);
}
