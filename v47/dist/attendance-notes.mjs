// Leave and remarks for daily attendance, as V46 had them. The daily record itself stays Present or
// Absent, so every report keeps its counts; a student on leave is Absent there, and the note says why.
import {validateSchoolId} from './school-paths.mjs';
import {validateAttendance} from './attendance-service.mjs';

export const NOTE_REMARK_MAX=160;
const KEYS='class,date,leave,remark,schoolId,studentId',BATCH=5;

/** What the page shows for one student: a note never turns a present student into one on leave. */
export const dailyStatus=(present,note)=>present?'present':note?.leave?'leave':'absent';

export async function readAttendanceNotes({db,api,schoolId,classId,date,assertCurrent=()=>{}}){
 validateSchoolId(schoolId);validateAttendance({date,studentId:'probe',class:classId,present:true});
 const snap=await api.getDocsFromServer(api.query(api.collection(db,'schools',schoolId,'attendance_notes'),api.where('class','==',classId),api.where('date','==',date),api.limit(1501)));
 assertCurrent();
 if(snap.docs.length>1500)throw Error('Attendance exceeds the class limit');
 const notes=new Map();
 for(const d of snap.docs){
  const r=d.data();
  if(Object.keys(r).sort().join(',')!==KEYS||r.schoolId!==schoolId||r.class!==classId||r.date!==date||d.id!==date+'_'+r.studentId||typeof r.leave!=='boolean'||typeof r.remark!=='string')throw Error('Existing attendance identity or format mismatch');
  notes.set(r.studentId,{leave:r.leave,remark:r.remark});
 }
 return notes;
}

/** Saves the given notes, five to a commit because Rules read each student. Unchanged notes must be left out. */
export async function saveAttendanceNotes({db,api,actor,schoolId,classId,date,entries,assertSession}){
 validateSchoolId(schoolId);
 if(actor?.schoolId!==schoolId||actor.active!==true||!['school_admin','teacher'].includes(actor.role)||typeof assertSession!=='function')throw Error('Verified Admin or assigned Teacher required');
 if(!Array.isArray(entries)||entries.length>1500||new Set(entries.map(e=>e.studentId)).size!==entries.length)throw Error('Select 1–1500 students');
 const rows=entries.map(({studentId,leave,remark})=>{
  validateAttendance({date,studentId,class:classId,present:false});
  if(typeof leave!=='boolean'||typeof remark!=='string'||remark.length>NOTE_REMARK_MAX)throw Error('Invalid attendance remark');
  return {schoolId,studentId,class:classId,date,leave,remark};
 });
 for(let i=0;i<rows.length;i+=BATCH){
  assertSession();
  const batch=api.writeBatch(db);
  for(const row of rows.slice(i,i+BATCH))batch.set(api.doc(db,'schools',schoolId,'attendance_notes',date+'_'+row.studentId),row);
  await batch.commit();
 }
 return {saved:rows.length};
}
