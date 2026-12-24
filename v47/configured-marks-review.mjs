import {v46LedgerIdentity,v46SubjectColumns,v46StudentIdentity,v46InTheory,v46OrderSubjects} from './v46-ledger-layout.mjs';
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
export function prepareConfiguredMarksReview({schoolId,school=null,classNo,term,students,subjects,registeredSubjects=subjects,bySubject,committed=false,allowMissingSubjects=false}){
 if(!/^\d{5,20}$/.test(schoolId)||!validSchoolClass(classNo)||!(bySubject instanceof Map)||!Array.isArray(students)||!students.length||students.length>1500||!Array.isArray(subjects)||!subjects.length||subjects.length>30)throw Error('Complete verified configured marks scope required');
 validateExamTerm(term);
 const ids=students.map(s=>s.id);
 if(new Set(ids).size!==ids.length||students.some(s=>s.schoolId!==schoolId||s.class!==classNo||s.active!==true)||new Set(subjects.map(s=>s.id)).size!==subjects.length||(allowMissingSubjects?(!bySubject.size||[...bySubject.keys()].some(id=>!subjects.some(s=>s.id===id))):bySubject.size!==subjects.length))throw Error('Invalid configured marks identities');
 // Reviewed-save ledgers only: subjects with no saved marks yet are shown as '—' (V46 behaviour).
 const missingIds=new Set(subjects.filter(s=>!bySubject.has(s.id)).map(s=>s.id));
 const enrollment=configuredReportEnrollment({schoolId,classId:classNo,students,subjects,registeredSubjects});
 const sparse=subjects.some(s=>enrollment.get(s.id).length!==ids.length);
 const index=new Map();
 for(const sub of subjects){
  if(sub.schoolId!==schoolId||sub.class!==classNo||sub.active!==true||typeof sub.name!=='string'||!sub.name.trim())throw Error('Foreign or inactive subject');
  if(missingIds.has(sub.id)){if(sub.schoolId!==schoolId||sub.class!==classNo||sub.active!==true)throw Error('Foreign or inactive subject');continue}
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
  const name=String(st.nameEnglish??st.name??st.id);
  if(missingIds.has(sub.id)){data.push({base:[st.id,name,sub.name,enrollment.get(sub.id).includes(st.id)?'Not saved':'Not enrolled','—','—','—'],columns:[]});continue}
  const {parts,pair,verified}=index.get(sub.id),r=verified.get(st.id);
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
 const excelFor=mode=>{const t=tableFor(mode);return excelWorkbook(['Notice','School ID','Class','Term',...t.headers],t.rows.map(r=>[committed===true?'COMMITTED MARKS PREVIEW — NOT FOR OFFICIAL USE':'PRIVATE DRAFT — NOT FOR OFFICIAL USE',schoolId,classNo,term,...r]),{sheetName:'Configured marks review'})};
 // One student per row, with the configured subjects arranged horizontally.
 // Keep the existing detailed tableFor/excelFor audit contract unchanged.
 const ledgerTableFor=mode=>{
  if(!['number','entry'].includes(mode))throw Error('Configured preview supports marks only');
  const entry=mode==='entry';
  // Mark Ledger uses V46's IEMIS Markwise columns (school, code, symbol; IN/TH where V46 splits).
  const headers=entry?['S.N','Student Name','Regd. No.','Symbol No.']:v46LedgerIdentity('number');
  const groups=[{label:'',span:headers.length}];
  const markCols=v46SubjectColumns('number',classNo,term);
  // Known IEMIS ordering applies only to the actual configured subject list.
  // Preserve unknown school-defined subjects and the existing Mark Ledger order.
  const ordered=entry?/^(?:[1-9]|10)$/.test(classNo)?iemisTransfer.orderSubjects(subjects.map(s=>s.name),classNo).map(name=>subjects.find(s=>s.name===name)):subjects:subjects;
  const entrySubjects=entry?(new Set(subjects.map(s=>s.name)).size===subjects.length?ordered:subjects):v46OrderSubjects(subjects,'number',classNo,term);
  for(const sub of entrySubjects){
   if(missingIds.has(sub.id)){const labels=mode==='number'?markCols:['IsAbsent'];headers.push(...labels.map(label=>sub.name+' — '+label));groups.push({label:sub.name,span:labels.length});continue}
   const {parts,pair}=index.get(sub.id);
   const labels=mode==='number'?markCols:pair?['IsAbsent','No. Of Learning Achievement','Full Marks','Obtained Learning Achievement']:['IsAbsent',...parts.map(c=>c.name)];// V46 IEMIS Mark Entry Ledger labels
   headers.push(...labels.map(label=>sub.name+' — '+label));
   groups.push({label:sub.name,span:labels.length});
  }
  const rows=students.map((st,i)=>{
   const name=String(st.studentNameEnglish??st.nameEnglish??st.studentName??st.name??'');
   const row=entry?[i+1,name,studentIdentity(st,['studentIemisId','studentIemisNo','iemisStudentNo','iemisNumber','iemisNo','studentIemisNumber','registrationNo','regdNo','regNo']),studentIdentity(st,['symbolNo','symbolNumber','examSymbolNo'])]:v46StudentIdentity(st,i,{mode:'number',schoolName:String(school?.nameEnglish??school?.name??''),schoolCode:schoolId});
   for(const sub of entrySubjects){
    if(missingIds.has(sub.id)){row.push(...Array(mode==='number'?markCols.length:1).fill(enrollment.get(sub.id).includes(st.id)?'—':'N/A'));continue}
    const {parts,pair,verified}=index.get(sub.id),r=verified.get(st.id);
    if(!r){row.push(...Array(mode==='number'?markCols.length:pair?4:1+parts.length).fill('N/A'));continue}
    const full=pair?(r.isAbsent?'—':r.values[pair.countKey]*4):parts.reduce((n,c)=>n+c.fullMarks,0);
    if(mode==='number'){
     if(r.isAbsent)row.push(...markCols.map(()=>'Abs'));
     else if(markCols.length===1)row.push(pair?r.values[pair.scoreKey]:r.totalObtained);
     else{const split=v46InTheory(parts,r.values);row.push(...markCols.map(c=>c==='TH'?(split.th??'—'):split.in))}
    }
    else if(pair)row.push(r.isAbsent?'Yes':'No',r.isAbsent?'—':r.values[pair.countKey],full,r.isAbsent?'—':r.values[pair.scoreKey]);
    else row.push(r.isAbsent?'Yes':'No',...parts.map(c=>r.isAbsent?'—':r.values[c.key]));
   }
   return row;
  });
  return {headers,groups,rows};
 };
 const ledgerExcelFor=mode=>{
  const t=ledgerTableFor(mode);
  return excelWorkbook(['Notice','School ID','Class','Term',...t.headers],t.rows.map(row=>[committed===true?'COMMITTED MARKS PREVIEW — NOT FOR OFFICIAL USE':'PRIVATE DRAFT — NOT FOR OFFICIAL USE',schoolId,classNo,term,...row]),{sheetName:'Configured marks ledger',maxColumns:256,printable:true});
 };
 return Object.freeze({schoolId,school,classNo,term,rosterCount:students.length,subjectCount:subjects.length,configuredMarksPreview:true,previewOnly:true,publicationAllowed:false,writeAuthorized:false,tableFor,excelFor,ledgerTableFor,ledgerExcelFor,electiveRosterPreview:sparse,...(sparse||missingIds.size?{}:{iemisTransferGridFor:()=>configuredIemisTransferGrid({schoolId,classNo,term,students,subjects,index}),iemisTransferExcelFor:()=>configuredIemisTransferWorkbook({schoolId,classNo,term,students,subjects,index})})});
}
