import {validateSchoolId} from './school-paths.mjs';
import {canAccessSchool} from './permissions.mjs';
import {validSchoolClass} from './class-catalog.mjs';
import {isActiveEnrolledStudent} from './student-enrollment-status.mjs';
export function validateAttendance(input){
 if(!input||typeof input!=='object')throw new TypeError('Attendance required');
 const date=input.date,studentId=input.studentId,schoolClass=input.class;
 if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||Number.isNaN(Date.parse(date+'T00:00:00Z'))||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date)throw new Error('Invalid ISO date');
 if(typeof studentId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(studentId))throw new Error('Invalid student ID');
 if(!validSchoolClass(schoolClass))throw new Error('Invalid class');
 if(typeof input.present!=='boolean')throw new Error('Present must be boolean');
 return {date,studentId,class:schoolClass,present:input.present};
}
export async function saveSchoolAttendance({db,api,actor,schoolId,input}){
 validateSchoolId(schoolId);if(actor?.role!=='school_admin'||!canAccessSchool(actor,schoolId,'write'))throw new Error('School Admin permission required');
 const identity={uid:actor.uid,role:actor.role,active:actor.active,schoolId:actor.schoolId};
 const attendance=validateAttendance(input);
 if(typeof api?.doc!=='function'||typeof api?.setDoc!=='function'||typeof api?.getDoc!=='function')throw new TypeError('Missing Firebase SDK');
 const student=await api.getDoc(api.doc(db,'schools',schoolId,'students',attendance.studentId));
 if(!student.exists()||student.data().schoolId!==schoolId||student.data().class!==attendance.class||student.data().active===false)throw new Error('Student roster changed or school mismatch');
 if(actor.uid!==identity.uid||actor.role!==identity.role||actor.active!==identity.active||actor.schoolId!==identity.schoolId||!canAccessSchool(actor,schoolId,'write'))throw new Error('School Admin identity changed during attendance roster verification');
 const id=attendance.date+'_'+attendance.studentId;
 const attendanceRef=api.doc(db,'schools',schoolId,'attendance',id);
 if(actor.uid!==identity.uid||actor.role!==identity.role||actor.active!==identity.active||actor.schoolId!==identity.schoolId||!canAccessSchool(actor,schoolId,'write'))throw new Error('School Admin identity changed before attendance write');
 await api.setDoc(attendanceRef,{...attendance,schoolId});
 return {id,...attendance,schoolId};
}

 // A loaded Present/Absent row must not overwrite a concurrent change.
 // The caller supplies the reviewed boolean or null for a verified new row.
 // Undefined preserves the legacy service contract for other callers only.
export function verifyPriorDailyAttendance(previous,entry,schoolId,expectedPresent){
 if(expectedPresent!==undefined&&expectedPresent!==null&&typeof expectedPresent!=='boolean')throw Error('Invalid reviewed attendance status');
 if(!previous.exists()){
  if(typeof expectedPresent==='boolean')throw Error('Attendance changed; reload before updating');
  return null;
 }
 const d=previous.data();
 if(!d||Object.keys(d).sort().join(',')!=='class,date,present,schoolId,studentId'||d.schoolId!==schoolId||d.class!==entry.class||d.date!==entry.date||d.studentId!==entry.studentId||typeof d.present!=='boolean')throw Error('Existing attendance identity or format mismatch');
 if(expectedPresent!==undefined&&d.present!==expectedPresent)throw Error('Attendance changed; reload before updating');
 return d;
}
export async function saveReviewedSchoolAttendance({db,api,actor,schoolId,input,expectedPresent,assertSession}){
 validateSchoolId(schoolId);
 if(expectedPresent!==null&&typeof expectedPresent!=='boolean')throw Error('Invalid reviewed attendance status');
 if(typeof assertSession!=='function'||actor?.role!=='school_admin'||!canAccessSchool(actor,schoolId,'write')||!actor.uid)throw Error('School Admin permission required');
 const uid=actor.uid,check=()=>{assertSession();if(actor.uid!==uid||actor.role!=='school_admin'||!canAccessSchool(actor,schoolId,'write'))throw Error('School Admin identity changed')};
 const entry=validateAttendance(input),id=entry.date+'_'+entry.studentId;
 const doc=(...parts)=>api.doc(db,'schools',schoolId,...parts);
 const target=doc('attendance',id);
 check();
 const corrected=await api.runTransaction(db,async tx=>{
  check();
  const [school,member,student,prior]=await Promise.all([tx.get(doc()),tx.get(doc('members',uid)),tx.get(doc('students',entry.studentId)),tx.get(target)]);
  const s=school.data(),m=member.data(),p=student.data();
  if(!school.exists()||s?.id!==schoolId||s.active!==true||!member.exists()||m?.uid!==uid||m.schoolId!==schoolId||m.role!=='school_admin'||m.active!==true||!student.exists()||p?.schoolId!==schoolId||p.class!==entry.class||!isActiveEnrolledStudent(p))throw Error('Verified school, Admin and student required');
  const old=verifyPriorDailyAttendance(prior,entry,schoolId,expectedPresent);
  check();
  if(old){if(old.present!==entry.present)tx.update(target,{present:entry.present});}
  else tx.set(target,{...entry,schoolId});
  return !!old;
 });
 return {id,...entry,schoolId,corrected};
}
