import {saveSubjectAttendance,validateSubjectAttendance} from './subject-attendance-service.mjs';
export async function saveSubjectAttendancePage({db,api,actor,schoolId,entries,expected,assertCurrent,verify,onSaved=()=>{},save=saveSubjectAttendance}){
 if(actor?.schoolId!==schoolId||actor.active!==true||!['school_admin','teacher'].includes(actor.role)||typeof assertCurrent!=='function'||typeof verify!=='function')throw Error('Verified Admin or assigned Teacher required');
 if(!Array.isArray(entries)||entries.length<1||entries.length>25)throw Error('Select 1–25 students');
 const validated=entries.map(validateSubjectAttendance),seen=new Set();
 for(const row of validated){if(['classId','subjectId','date'].some(k=>row[k]!==expected?.[k])||seen.has(row.studentId))throw Error('Page scope or duplicate student');seen.add(row.studentId)}
 let saved=0;
 for(const input of validated){
  try{assertCurrent();await verify();assertCurrent();const next=await save({db,api,actor,schoolId,input,assertCurrent});saved++;assertCurrent();onSaved(next)}
  catch(e){throw Error('Confirmed '+saved+'/'+validated.length+'; reload all relevant records before retry: '+e.message,{cause:e})}
 }
 return {saved,total:validated.length};
}
