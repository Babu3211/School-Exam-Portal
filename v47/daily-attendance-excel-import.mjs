import {validateSchoolId} from './school-paths.mjs';
import {validSchoolClass} from './class-catalog.mjs';
import {validateAttendance} from './attendance-service.mjs';
import {canAccessSchool} from './permissions.mjs';
import {isActiveEnrolledStudent} from './student-enrollment-status.mjs';

const HEADER=Object.freeze(['School ID','Date (AD)','Class','Student ID','Expected Attendance Status','Attendance Status']);
const MAX_ROWS=1500;
const MAX_BATCH=5;
const validStatus=value=>value==='Present'||value==='Absent';

// Preview only. Rows use the exact column order of daily-attendance Excel export.
// Import is deliberately limited to existing attendance rows: it cannot create
// an unreviewed attendance record or infer a missing row as Absent.
export function previewDailyAttendanceExcel({schoolId,classId,date,rows,roster}){
 validateSchoolId(schoolId);
 if(!validSchoolClass(classId)||!Array.isArray(rows)||rows.length<2||rows.length>MAX_ROWS+1||!Array.isArray(roster))
  throw new RangeError('Valid daily attendance workbook and roster required');
 const probe=validateAttendance({date,studentId:'preview_probe',class:classId,present:true});
 if(JSON.stringify(rows[0])!==JSON.stringify(HEADER))throw new Error('Daily attendance Excel header mismatch');
 const enrolled=new Map();
 for(const student of roster){
  if(!student||typeof student.id!=='string'||student.schoolId!==schoolId||student.class!==classId||!isActiveEnrolledStudent(student)||enrolled.has(student.id))
   throw new Error('Invalid, inactive, duplicate or cross-school roster student');
  enrolled.set(student.id,student);
 }
 const seen=new Set();
 const entries=rows.slice(1).map((row,index)=>{
  if(!Array.isArray(row)||row.length!==6)throw new Error('Invalid Excel row '+(index+2));
  const [rowSchool,rowDate,rowClass,studentId,expectedStatus,status]=row;
  if(rowSchool!==schoolId||rowDate!==probe.date||rowClass!==classId)throw new Error('Excel row scope mismatch at row '+(index+2));
  if(typeof studentId!=='string'||!enrolled.has(studentId)||seen.has(studentId))throw new Error('Unknown, inactive or duplicate student at row '+(index+2));
  if(!validStatus(expectedStatus)||!validStatus(status))throw new Error('Expected and new attendance statuses must be Present or Absent at row '+(index+2));
  seen.add(studentId);
  return Object.freeze({date:probe.date,class:classId,studentId,present:status==='Present',expectedPresent:expectedStatus==='Present'});
 });
 if(!entries.length)throw new Error('No attendance rows to import');
 return Object.freeze({schoolId,classId,date:probe.date,count:entries.length,entries:Object.freeze(entries)});
}

// One Firestore transaction per <=5-row batch; the Rules access-call budget is verified against the canonical rules. Every exported status is an
// explicit compare-and-swap expectation; a missing or changed record aborts
// the entire batch before any write. Earlier batches remain committed.
export async function saveDailyAttendanceExcelBatch({db,api,actor,schoolId,preview,entries,assertSession=()=>{}}){
 validateSchoolId(schoolId);
 if(actor?.role!=='school_admin'||!canAccessSchool(actor,schoolId,'write')||!actor.uid)
  throw new Error('School Admin permission required');
 if(typeof assertSession!=='function'||typeof api?.runTransaction!=='function'||typeof api?.doc!=='function')
  throw new TypeError('Firestore transaction support and session verification required');
 if(!preview||preview.schoolId!==schoolId||!Array.isArray(entries)||entries.length<1||entries.length>MAX_BATCH)
  throw new RangeError('Import batch must contain 1–10 reviewed rows');
 const uid=actor.uid,identity={role:actor.role,active:actor.active,schoolId:actor.schoolId};
 const check=()=>{assertSession();if(actor.uid!==uid||actor.role!==identity.role||actor.active!==identity.active||actor.schoolId!==identity.schoolId||!canAccessSchool(actor,schoolId,'write'))throw Error('School Admin session changed')};
 const seen=new Set();
 const validated=entries.map(e=>{
  const value=validateAttendance(e);
  if(value.date!==preview.date||value.class!==preview.classId||typeof e.expectedPresent!=='boolean'||seen.has(value.studentId))throw Error('Invalid or duplicate reviewed Excel row');
  seen.add(value.studentId);return {...value,expectedPresent:e.expectedPresent};
 });
 if(preview.classId!==validated[0].class||preview.date!==validated[0].date)throw Error('Import batch scope mismatch');
 const doc=(...parts)=>api.doc(db,'schools',schoolId,...parts);
 check();
 return api.runTransaction(db,async tx=>{
  check();
  const schoolRef=doc(),memberRef=doc('members',uid);
  const studentRefs=validated.map(e=>doc('students',e.studentId));
  const attendanceRefs=validated.map(e=>doc('attendance',e.date+'_'+e.studentId));
  const [schoolSnap,memberSnap,...rest]=await Promise.all([tx.get(schoolRef),tx.get(memberRef),...studentRefs.map(r=>tx.get(r)),...attendanceRefs.map(r=>tx.get(r))]);
  const students=rest.slice(0,validated.length),prior=rest.slice(validated.length);
  const school=schoolSnap.data(),member=memberSnap.data();
  if(!schoolSnap.exists()||school?.id!==schoolId||school.active!==true||!memberSnap.exists()||member?.uid!==uid||member.schoolId!==schoolId||member.role!=='school_admin'||member.active!==true)
   throw Error('Verified active School Admin membership required');
  let changed=0;
  for(let i=0;i<validated.length;i++){
   const e=validated[i],student=students[i].exists()?students[i].data():null,oldSnap=prior[i];
   if(!student||student.schoolId!==schoolId||student.class!==e.class||!isActiveEnrolledStudent(student))
    throw Error('Student roster changed; reload roster before importing');
   if(!oldSnap.exists())throw Error('Attendance record is missing; reload Excel before importing');
   const old=oldSnap.data();
   if(!old||Object.keys(old).sort().join(',')!=='class,date,present,schoolId,studentId'||old.schoolId!==schoolId||old.class!==e.class||old.date!==e.date||old.studentId!==e.studentId||typeof old.present!=='boolean')
    throw Error('Existing attendance identity or format mismatch');
   if(old.present!==e.expectedPresent)throw Error('Attendance changed since Excel export; reload and review before importing');
   if(old.present!==e.present)changed++;
  }
  check();
  for(let i=0;i<validated.length;i++)if(validated[i].present!==prior[i].data().present)tx.update(attendanceRefs[i],{present:validated[i].present});
  return {saved:validated.length,changed,unchanged:validated.length-changed,date:preview.date,class:preview.classId};
 },{maxAttempts:2});
}

export async function saveDailyAttendanceExcelImport({db,api,actor,schoolId,preview,assertSession=()=>{},onProgress=()=>{}}){
 if(!preview||preview.schoolId!==schoolId||!Array.isArray(preview.entries)||preview.entries.length<1||preview.entries.length>MAX_ROWS)
  throw new Error('Validated daily attendance preview required');
 let saved=0,changed=0;
 for(let offset=0;offset<preview.entries.length;offset+=MAX_BATCH){
  const chunk=preview.entries.slice(offset,offset+MAX_BATCH);
  const result=await saveDailyAttendanceExcelBatch({db,api,actor,schoolId,preview,entries:chunk,assertSession});
  saved+=result.saved;changed+=result.changed;
  try{onProgress({saved,total:preview.entries.length,changed});}catch{/* A UI callback cannot invalidate a committed transaction. */}
 }
 return {saved,total:preview.entries.length,changed,unchanged:saved-changed,date:preview.date,class:preview.classId};
}
