import {configuredReportEnrollment} from './elective-roster-display.mjs';
// Configured marks review: school-defined maxima, not IEMIS grading.
// No grade, GPA, official result, or writes. Inputs come from verified Draft or committed read-view reader.
import {validateConfiguredMarkComponents,primaryAchievementPair,inspectConfiguredClassMarks} from './configured-mark-preflight.mjs';
import {excelWorkbook} from './excel-workbook.mjs';
import {configuredIemisTransferGrid,configuredIemisTransferWorkbook} from './iemis-transfer-workbook.mjs';
import './iemis-importer-transfer.js';
const iemisTransfer=globalThis.SmssIemisTransfer;
const studentIdentity=(s,keys)=>keys.map(k=>s[k]).find(v=>typeof v==='string'&&v.trim()||Number.isSafeInteger(v)&&v>=0)??'';
import {validSchoolClass} from './class-catalog.mjs';
import {validateExamTerm} from './term-catalog.mjs';
export function prepareConfiguredMarksReview({schoolId,classNo,term,students,subjects,registeredSubjects=subjects,bySubject,committed=false,reviewedSavePreview=false}){
 if(!/^\d{5,20}$/.test(schoolId)||!validSchoolClass(classNo)||!(bySubject instanceof Map)||!Array.isArray(students)||!students.length||students.length>1500||!Array.isArray(subjects)||!subjects.length||subjects.length>30)throw Error('Complete verified configured marks scope required');
 validateExamTerm(term);
 const ids=students.map(s=>s.id);
 if(new Set(ids).size!==ids.length||students.some(s=>s.schoolId!==schoolId||s.class!==classNo||s.active!==true)||new Set(subjects.map(s=>s.id)).size!==subjects.length||bySubject.size!==subjects.length)throw Error('Invalid configured marks identities');
 const enrollment=configuredReportEnrollment({schoolId,classId:classNo,students,subjects,registeredSubjects});
 const sparse=subjects.some(s=>enrollment.get(s.id).length!==ids.length);
 const index=new Map();
 for(const sub of subjects){
  if(sub.schoolId!==schoolId||sub.class!==classNo||sub.active!==true||typeof sub.name!=='string'||!sub.name.trim())throw Error('Foreign or inactive subject');
  const p=bySubject.get(sub.id);
  if(!p||!Array.isArray(p.entries))throw Error('Missing subject Draft');
  const settings={schoolId,classId:classNo,subjectId:sub.id,examId:term,active:true,components:p.components};
  const parts=validateConfiguredMarkComponents(settings,settings),pair=primaryAchievementPair(parts,classNo);
  const checked=inspectConfiguredClassMarks({...settings,settings,expectedStudentIds:enrollment.get(sub.id),drafts:p.entries.map(r=>({studentId:r.studentId,isAbsent:r.isAbsent,values:r.isAbsent?undefined:r.values}))});
  if(!checked.complete)throw Error('Incomplete configured subject Draft');
  const verified=new Map(checked.ready.map(r=>[r.studentId,r]));
  for(const r of p.entries){
   const v=verified.get(r.studentId);
   if(!v||typeof r.totalObtained!=='number'||!Number.isFinite(r.totalObtained)||Math.abs(r.totalObtained-v.totalObtained)>1e-7||r.isAbsent===true&&r.values!==null)throw Error('Configured Draft total mismatch');
  }
  index.set(sub.id,{parts,pair,verified});
 }
 const baseHeaders=['Student ID','Student Name','Subject','Status','Obtained','Full Marks','Percentage'];
 const data=[];
 for(const st of students)for(const sub of subjects){
  const {parts,pair,verified}=index.get(sub.id),r=verified.get(st.id);
  const name=String(st.nameEnglish??st.name??st.id);
  if(!r){data.push({base:[st.id,name,sub.name,'Not enrolled','N/A','N/A','N/A'],columns:parts.map(()=> 'N/A')});continue}
  const full=pair?(r.isAbsent?null:r.values[pair.countKey]*4):parts.reduce((n,c)=>n+c.fullMarks,0);
  const obtained=r.isAbsent?null:pair?r.values[pair.scoreKey]:r.totalObtained;
  const percent=obtained===null||full===null?null:Number((obtained/full*100).toFixed(2));
  const columns=parts.map(c=>r.isAbsent?c.name+' / '+c.fullMarks+' — Abs':c.name+' / '+c.fullMarks+' — '+r.values[c.key]);
  data.push({base:[st.id,name,sub.name,r.isAbsent?'Absent':'Recorded',obtained??'—',full??'—',percent??'—'],columns});
 }
 const tableFor=mode=>{
  if(!['number','entry'].includes(mode))throw Error('Configured preview supports marks only');
  const extra=mode==='entry'?Array.from({length:6},(_,i)=>'Component '+(i+1)+' (configured maximum / recorded value)'):[];
  return {headers:[...baseHeaders,...extra],rows:data.map(d=>[...d.base,...extra.map((_,i)=>d.columns[i]??'')])};
 };
 const excelFor=mode=>{const t=tableFor(mode);return excelWorkbook(['Notice','School ID','Class','Term',...t.headers],t.rows.map(r=>[reviewedSavePreview===true?'SAVED MAIN MARKS — INTERNAL PREVIEW — NOT FOR OFFICIAL USE':committed===true?'COMMITTED MARKS PREVIEW — NOT FOR OFFICIAL USE':'PRIVATE DRAFT — NOT FOR OFFICIAL USE',schoolId,classNo,term,...r]),{sheetName:'Configured marks review'})};
 // One student per row, with the configured subjects arranged horizontally.
 // Keep the existing detailed tableFor/excelFor audit contract unchanged.
 const ledgerTableFor=mode=>{
  if(!['number','entry'].includes(mode))throw Error('Configured preview supports marks only');
  const entry=mode==='entry';
  const headers=entry?['S.N','Student Name','Regd. No.','Symbol No.']:['S.N.','Student ID','Student Name'];
  const groups=[{label:'Student Details',span:headers.length}];
  // Known IEMIS ordering applies only to the actual configured subject list.
  // Preserve unknown school-defined subjects and the existing Mark Ledger order.
  const ordered=entry?/^(?:[1-9]|10)$/.test(classNo)?iemisTransfer.orderSubjects(subjects.map(s=>s.name),classNo).map(name=>subjects.find(s=>s.name===name)):subjects:subjects;
  const entrySubjects=entry&&new Set(subjects.map(s=>s.name)).size===subjects.length?ordered:subjects;
  for(const sub of entrySubjects){
   const {parts,pair}=index.get(sub.id);
   const labels=mode==='number'?['Obtained','Full Marks']:pair?['IsAbsent','No. of Learning Achievement','Full Marks (derived)','Obtained Learning Achievement']:['IsAbsent',...parts.map(c=>c.name+' ('+c.fullMarks+')')];
   headers.push(...labels.map(label=>sub.name+' — '+label));
   groups.push({label:sub.name,span:labels.length});
  }
  const rows=students.map((st,i)=>{
   const name=String(st.studentNameEnglish??st.nameEnglish??st.studentName??st.name??'');
   const row=entry?[i+1,name,studentIdentity(st,['studentIemisId','studentIemisNo','iemisStudentNo','iemisNumber','iemisNo','studentIemisNumber','registrationNo','regdNo','regNo']),studentIdentity(st,['symbolNo','symbolNumber','examSymbolNo'])]:[i+1,st.id,String(st.nameEnglish??st.name??st.id)];
   for(const sub of entrySubjects){
    const {parts,pair,verified}=index.get(sub.id),r=verified.get(st.id);
    if(!r){row.push(...Array(mode==='number'?2:pair?4:1+parts.length).fill('N/A'));continue}
    const full=pair?(r.isAbsent?'—':r.values[pair.countKey]*4):parts.reduce((n,c)=>n+c.fullMarks,0);
    if(mode==='number')row.push(r.isAbsent?'Abs':pair?r.values[pair.scoreKey]:r.totalObtained,full);
    else if(pair)row.push(r.isAbsent?'Yes':'No',r.isAbsent?'—':r.values[pair.countKey],full,r.isAbsent?'—':r.values[pair.scoreKey]);
    else row.push(r.isAbsent?'Yes':'No',...parts.map(c=>r.isAbsent?'—':r.values[c.key]));
   }
   return row;
  });
  return {headers,groups,rows};
 };
 const ledgerExcelFor=mode=>{
  const t=ledgerTableFor(mode);
  return excelWorkbook(['Notice','School ID','Class','Term',...t.headers],t.rows.map(row=>[reviewedSavePreview===true?'SAVED MAIN MARKS — INTERNAL PREVIEW — NOT FOR OFFICIAL USE':committed===true?'COMMITTED MARKS PREVIEW — NOT FOR OFFICIAL USE':'PRIVATE DRAFT — NOT FOR OFFICIAL USE',schoolId,classNo,term,...row]),{sheetName:'Configured marks ledger',maxColumns:256});
 };
 return Object.freeze({schoolId,classNo,term,rosterCount:students.length,subjectCount:subjects.length,configuredMarksPreview:true,previewOnly:true,publicationAllowed:false,writeAuthorized:false,tableFor,excelFor,ledgerTableFor,ledgerExcelFor,electiveRosterPreview:sparse,...(sparse?{}:{iemisTransferGridFor:()=>configuredIemisTransferGrid({schoolId,classNo,term,students,subjects,index}),iemisTransferExcelFor:()=>configuredIemisTransferWorkbook({schoolId,classNo,term,students,subjects,index})})});
}
