import {iemisSummary} from './iemis-ledger.js';
const classOf=value=>{const match=String(value??'').match(/(?:^|\b)(\d{1,2})(?:\b|$)/);return match?Number(match[1]):null;};
const termLabels=Object.freeze({'1st':'First Term','2nd':'Second Term','3rd':'Third Term',final:'Final Term',weekly:'Weekly',monthly:'Monthly',first:'First Term',second:'Second Term',third:'Third Term',annual:'Final Term'});
// Use the already verified snapshot. A canonical term is not a historical exam ID.
// Never combine two exams, substitute marks, or guess year/term from a label.
export function classReportExamOptions(rows,classNo){
 if(!rows||!Array.isArray(rows.exams)||!Array.isArray(rows.marks)||!Number.isInteger(classNo)||classNo<1||classNo>12)return [];
 const counts=new Map();
 for(const mark of rows.marks){
  if(classOf(mark.className??mark.class)!==classNo)continue;
  counts.set(mark.examId,(counts.get(mark.examId)??0)+1);
 }
 const choices=[];
 for(const exam of rows.exams){
  const explicitClass=classOf(exam.className??exam.class);
  if(explicitClass!==null&&explicitClass!==classNo)continue;
  const count=counts.get(exam.id)??0;
  if(!count&&explicitClass!==classNo)continue;
  const term=Object.hasOwn(termLabels,exam.term)?termLabels[exam.term]:Object.hasOwn(termLabels,exam.termKey)?termLabels[exam.termKey]:null;
  const original=String(exam.examName||exam.termName||exam.name||exam.id);
  const identity=[term,exam.academicYear!=null?String(exam.academicYear):null,original!==term?original:null,exam.startDate||null].filter(Boolean).join(' · ');
  choices.push({id:exam.id,count,label:(identity||original)+' — '+count+' records'});
 }
 // No default choice, even when labels or terms coincide. Show exact IDs only
 // to disambiguate identical labels, preserving original exam identities.
 const duplicates=new Map();
 for(const item of choices)duplicates.set(item.label,(duplicates.get(item.label)??0)+1);
 return choices.sort((a,b)=>b.count-a.count||a.label.localeCompare(b.label)||a.id.localeCompare(b.id)).map(item=>Object.freeze({...item,label:item.label+(duplicates.get(item.label)>1?' ['+item.id+']':'')}));
}
// Diagnostic summaries only. Exam/term and class context must be selected explicitly.
// Never interpret these as an official grade sheet or GPA.
export function previewV46MarkSummaries(rows,{classNo,annual=false,examId}={}){
 if(!rows||!Array.isArray(rows.marks)||!Array.isArray(rows.exams)||!Number.isInteger(classNo)||classNo<1||classNo>12||typeof annual!=='boolean'||typeof examId!=='string'||!examId)throw new Error('Verified class, term and exam selection required');
 if(!rows.exams.some(exam=>exam.id===examId))throw new Error('Exam is not in the verified school report snapshot');

 const selected=rows.marks.filter(mark=>mark.examId===examId&&classOf(mark.className??mark.class)===classNo);
 const summaries=selected.map(mark=>{
  const summary=iemisSummary(mark,{annual,primary:classNo<=5});
  return Object.freeze({markId:mark.id,studentId:mark.studentId,subject:mark.subject,complete:summary.complete===true,absent:summary.absent===true,grade:summary.totalGrade?.grade??null,obtained:summary.obtained??null,full:summary.full});
 });
 return Object.freeze({classNo,examId,annual,records:Object.freeze(summaries),absentCount:summaries.filter(x=>x.absent).length,completeCount:summaries.filter(x=>x.complete).length,publicationAllowed:false,official:false});
}
