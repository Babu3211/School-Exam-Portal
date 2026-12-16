import {excelWorkbook} from './excel-workbook.mjs';
import {readV47StudentXlsx} from './read-v47-student-xlsx.mjs';
import {validateSchoolId} from './school-paths.mjs';
import {validateSubjectAttendance} from './subject-attendance-service.mjs';

export const SUBJECT_ATTENDANCE_EXCEL_HEADERS=Object.freeze([
 'School ID','Class','Subject ID','Date (AD)','Student ID','Student Name','Status','Remark','Expected Revision'
]);
const datePattern=/^\\d{4}-\\d{2}-\\d{2}$/;
const idPattern=/^[A-Za-z0-9_-]{1,128}$/;
const statuses=new Set(['present','absent','leave']);
const scopeOf=({schoolId,classId,subjectId,date})=>{
 validateSchoolId(schoolId);
 if(!/^(?:ECD|LKG|UKG|[1-9]|1[0-2])$/.test(classId)||!idPattern.test(subjectId)||subjectId==='attendance'||!datePattern.test(date))throw Error('Invalid subject attendance Excel scope');
 return {schoolId,classId,subjectId,date};
};
const cleanText=v=>String(v??'').replace(/[\\u0000-\\u0008\\u000b\\u000c\\u000e-\\u001f]/g,'').trim();

export function exportSubjectAttendanceWorkbook({schoolId,classId,subjectId,date,rows}){
 const scope=scopeOf({schoolId,classId,subjectId,date});
 if(!Array.isArray(rows)||rows.length<1||rows.length>1500)throw Error('Load 1–1,500 students before Excel export');
 const seen=new Set();
 const values=rows.map(row=>{
  if(!row||!idPattern.test(row.studentId)||seen.has(row.studentId))throw Error('Invalid or duplicate student in Excel export');
  seen.add(row.studentId);
  if(row.classId!==classId||row.subjectId!==subjectId||row.date!==date||!Number.isSafeInteger(row.revision)||row.revision<0)throw Error('Attendance row scope or revision changed');
  if(row.saved!==''&&!statuses.has(row.saved))throw Error('Invalid saved attendance status');
  return [scope.schoolId,classId,subjectId,date,row.studentId,cleanText(row.name),row.saved===''?'':row.saved,cleanText(row.remark),row.revision];
 });
 return Object.freeze({
  blob:excelWorkbook(SUBJECT_ATTENDANCE_EXCEL_HEADERS,values,{sheetName:'Subject Attendance'}),
  filename:'SMSS-subject-attendance-'+classId+'-'+subjectId+'-'+date+'.xlsx',
  count:values.length
 });
}

export function prepareSubjectAttendanceExcelImport({schoolId,classId,subjectId,date,rows,loadedRows}){
 const scope=scopeOf({schoolId,classId,subjectId,date});
 if(!Array.isArray(rows)||rows.length<1||rows.length>1500||!Array.isArray(loadedRows)||loadedRows.length>1500)throw Error('Invalid Excel import rows');
 const current=new Map();
 for(const row of loadedRows){
  if(!row||!idPattern.test(row.studentId)||current.has(row.studentId)||row.classId!==classId||row.subjectId!==subjectId||row.date!==date||!Number.isSafeInteger(row.revision)||row.revision<0)throw Error('Load the matching class, subject and date again');
  current.set(row.studentId,row);
 }
 const seen=new Set(),entries=[];
 for(const row of rows){
  if(!row||typeof row!=='object')throw Error('Invalid Excel row');
  if(row.schoolId!==scope.schoolId||row.classId!==classId||row.subjectId!==subjectId||row.date!==date)throw Error('Excel file belongs to a different school, class, subject or date');
  const studentId=cleanText(row.studentId),status=cleanText(row.status),remark=String(row.remark??'');
  const revision=Number(row.expectedRevision);
  if(!idPattern.test(studentId)||seen.has(studentId))throw Error('Invalid or duplicate student ID in Excel');
  seen.add(studentId);
  const loaded=current.get(studentId);
  if(!loaded)throw Error('Excel contains a student outside the currently loaded page');
  if(!Number.isSafeInteger(revision)||revision<0||revision!==loaded.revision)throw Error('Excel revision is stale; export a fresh page before importing');
  if(status==='')continue;
  if(!statuses.has(status))throw Error('Status must be present, absent or leave');
  const input=validateSubjectAttendance({classId,subjectId,date,studentId,status,remark,expectedRevision:revision});
  entries.push(input);
 }
 if(!entries.length)throw Error('Excel मा Save गर्नुपर्ने Status छैन।');
 return Object.freeze({schoolId:scope.schoolId,classId,subjectId,date,entries:Object.freeze(entries),readOnlyPreview:true});
}

export async function readSubjectAttendanceWorkbook({file,schoolId,classId,subjectId,date,loadedRows}){
 const matrix=await readV47StudentXlsx(file,{columns:9,maxDataRows:1500,textColumns:[1,2,3,4,5,6,7,8,9]});
 if(!matrix.length||matrix[0].length!==9||matrix[0].some((v,i)=>v!==SUBJECT_ATTENDANCE_EXCEL_HEADERS[i]))throw Error('Use the SMSS Subject Attendance Excel template');
 const rows=matrix.slice(1).filter(row=>row.some(value=>String(value??'').trim()!=='')).map(row=>({
  schoolId:cleanText(row[0]),classId:cleanText(row[1]),subjectId:cleanText(row[2]),date:cleanText(row[3]),
  studentId:cleanText(row[4]),studentName:cleanText(row[5]),status:cleanText(row[6]),remark:String(row[7]??''),expectedRevision:cleanText(row[8])
 }));
 return prepareSubjectAttendanceExcelImport({schoolId,classId,subjectId,date,rows,loadedRows});
}
