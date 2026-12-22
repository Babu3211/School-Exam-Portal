import {validateSchoolId} from './school-paths.mjs';
import {canAccessSchool} from './permissions.mjs';
import {validateAttendance} from './attendance-service.mjs';
import {saveClassAttendance,ATTENDANCE_BATCH_SIZE} from './attendance-bulk.mjs';
export class PartialAttendanceSaveError extends Error {
 constructor(saved,total,cause,remainingStudentIds=[]){super('Attendance partly saved: '+saved+' of '+total+' records. Remaining records were not saved.');this.name='PartialAttendanceSaveError';this.saved=saved;this.total=total;this.remainingStudentIds=Object.freeze([...remainingStudentIds]);this.cause=cause;}
}
// Multiple batches are NOT one atomic transaction. Stop immediately on failure and report partial progress.
export async function saveLoadedClassAttendance({db,api,actor,schoolId,entries,onProgress=()=>{},assertSession=()=>{}}){
 validateSchoolId(schoolId);
 if(typeof assertSession!=='function')throw new TypeError('Attendance session verifier required');
 if(actor?.role!=='school_admin'||!canAccessSchool(actor,schoolId,'write'))throw new Error('School Admin permission required');
 if(!Array.isArray(entries)||entries.length===0||entries.length>1500)throw new RangeError('Enter 1–1500 selected students');
 const identity={uid:actor.uid,role:actor.role,active:actor.active,schoolId:actor.schoolId};
 const validated=entries.map(validateAttendance);
 const date=validated[0].date,schoolClass=validated[0].class,ids=new Set();
 for(const entry of validated){if(entry.date!==date||entry.class!==schoolClass)throw new Error('Mixed class or date');if(ids.has(entry.studentId))throw new Error('Duplicate student ID');ids.add(entry.studentId);}
 let saved=0,changed=0;
 for(let offset=0;offset<validated.length;offset+=ATTENDANCE_BATCH_SIZE){
  const chunk=validated.slice(offset,offset+ATTENDANCE_BATCH_SIZE);
  try{
   // Auth may change between batch commits even if the actor object is unchanged.
   assertSession();
   if(actor.uid!==identity.uid||actor.role!==identity.role||actor.active!==identity.active||actor.schoolId!==identity.schoolId||!canAccessSchool(actor,schoolId,'write'))throw new Error('School Admin identity changed during class attendance save');
   const outcome=await saveClassAttendance({db,api,actor,schoolId,entries:chunk});
   changed+=outcome.changed??chunk.length;
  }
  catch(cause){throw new PartialAttendanceSaveError(saved,validated.length,cause,validated.slice(offset).map(entry=>entry.studentId));}
  saved+=chunk.length;
  try{onProgress({saved,total:validated.length,savedIds:chunk.map(e=>e.studentId)});}catch(error){/* UI callback failures must not turn a committed batch into a misleading save failure. */}
 }
 return {saved,total:validated.length,changed,unchanged:saved-changed,date,class:schoolClass};
}
