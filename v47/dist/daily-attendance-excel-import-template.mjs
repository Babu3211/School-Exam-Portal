import {validateSchoolId} from './school-paths.mjs';
import {validSchoolClass} from './class-catalog.mjs';
import {validateAttendance} from './attendance-service.mjs';
import {excelWorkbook} from './excel-workbook.mjs';

// The snapshot column is retained as the CAS precondition. Users edit only
// "Attendance Status"; changing the snapshot column makes the import fail closed.
export function buildDailyAttendanceExcelImportTemplate({schoolId,classId,date,records}){
 validateSchoolId(schoolId);
 if(!validSchoolClass(classId)||!Array.isArray(records)||records.length<1||records.length>1500)
  throw new Error('Complete daily attendance records required');
 const probe=validateAttendance({date,studentId:'export_probe',class:classId,present:true});
 const seen=new Set();
 const rows=records.map(record=>{
  if(!record||record.schoolId!==schoolId)throw new Error('Foreign school attendance record');
  const entry=validateAttendance(record);
  if(entry.date!==probe.date||entry.class!==classId||seen.has(entry.studentId))
   throw new Error('Mixed date, class or duplicate student in attendance export');
  seen.add(entry.studentId);
  if(record.id!==undefined&&record.id!==entry.date+'_'+entry.studentId)
   throw new Error('Attendance document identity mismatch');
  const status=entry.present?'Present':'Absent';
  return [schoolId,entry.date,entry.class,entry.studentId,status,status];
 });
 rows.sort((a,b)=>a[3].localeCompare(b[3],'en',{numeric:true}));
 const blob=excelWorkbook(['School ID','Date (AD)','Class','Student ID','Expected Attendance Status','Attendance Status'],rows,{sheetName:'Daily Attendance Import'});
 return Object.freeze({blob,filename:'V47-daily-attendance-import-'+schoolId+'-'+probe.date+'.xlsx',count:rows.length,readOnlySnapshot:true});
}
