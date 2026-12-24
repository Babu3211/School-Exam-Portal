import {isUpperClass} from './class-scope.mjs';
import {readUpperSubjectRoster,takesSubject} from './upper-subject-roster.mjs';
import {validateAttendance} from './attendance-service.mjs';
import {validateSchoolId} from './school-paths.mjs';
import {isActiveEnrolledStudent} from './student-enrollment-status.mjs';
const idPattern=/^[A-Za-z0-9_-]{1,128}$/;
export function validateSubjectAttendance(input){
 const {date,studentId,class:classId}=validateAttendance({date:input?.date,studentId:input?.studentId,class:input?.classId,present:true});
 if(typeof input.subjectId!=='string'||!idPattern.test(input.subjectId)||input.subjectId==='attendance')throw Error('Invalid academic subject');
 if(!['present','absent','leave'].includes(input.status)||typeof input.remark!=='string'||input.remark.length>300)throw Error('Invalid status or remark');
 if(!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0||input.expectedRevision>=Number.MAX_SAFE_INTEGER)throw Error('Invalid expected revision');
 return {date,studentId,classId,subjectId:input.subjectId,status:input.status,remark:input.remark,expectedRevision:input.expectedRevision};
}
export async function saveSubjectAttendance({db,api,actor,schoolId,input,assertCurrent}){
 validateSchoolId(schoolId);
 if(actor?.schoolId!==schoolId||actor.active!==true||!['school_admin','teacher'].includes(actor.role)||!idPattern.test(actor.uid??'')||typeof assertCurrent!=='function')throw Error('Verified Admin or assigned Teacher required');
 const {expectedRevision,...entry}=validateSubjectAttendance(input),identity={...actor};
 const check=()=>{assertCurrent();if(['schoolId','uid','role','active'].some(k=>identity[k]!==actor[k]))throw Error('Attendance session changed')};
 const root=['schools',schoolId],ref=(...p)=>api.doc(db,...root,...p);
 const target=ref('subject_attendance',entry.classId,'subjects',entry.subjectId,'days',entry.date,'students',entry.studentId);
 check();
 return api.runTransaction(db,async tx=>{
  const subject=await tx.get(ref('subjects',entry.subjectId));
  const student=await tx.get(ref('students',entry.studentId));
  const previous=await tx.get(target);
  check();
  const s=subject.data(),p=student.data();
  if(!subject.exists()||s.schoolId!==schoolId||s.class!==entry.classId||s.active!==true||!student.exists()||p.schoolId!==schoolId||p.class!==entry.classId||!isActiveEnrolledStudent(p))throw Error('Subject or student scope changed');
  if(actor.role==='teacher'){
   const duty=await tx.get(ref('teacher_assignments',[schoolId,actor.uid,entry.classId,entry.subjectId].join(':')));
   const d=duty.data();
   if(!duty.exists()||d.schoolId!==schoolId||d.uid!==actor.uid||d.classId!==entry.classId||d.subjectId!==entry.subjectId||d.active!==true)throw Error('Active subject duty required');
  }
  if(isUpperClass(entry.classId)){
   if(!takesSubject(await readUpperSubjectRoster({db,api,schoolId,classId:entry.classId,subjectId:entry.subjectId,get:r=>tx.get(r)}),entry.studentId))throw Error('यो विद्यार्थीले यो विषय पढ्दैन।');
  }else if(['9','10'].includes(entry.classId)){
   const enrollment=await tx.get(ref('subject_assignments',entry.studentId+':'+entry.subjectId));
   const e=enrollment.data();
   if(!enrollment.exists()||e.schoolId!==schoolId||e.studentId!==entry.studentId||e.subjectId!==entry.subjectId||e.class!==entry.classId||!isActiveEnrolledStudent(e))throw Error('Explicit subject enrollment required');
  }
  const old=previous.data();
  if(previous.exists()&&(!Number.isSafeInteger(old.revision)||old.revision<1||['classId','subjectId','date','studentId'].some(k=>old[k]!==entry[k])||old.schoolId!==schoolId))throw Error('Stored attendance scope invalid');
  if((previous.exists()?old.revision:0)!==expectedRevision)throw Error('Attendance revision changed; reload before saving');
  check();
  const next={...entry,schoolId,revision:expectedRevision+1,updatedBy:actor.uid};
  if(previous.exists())tx.update(target,{status:next.status,remark:next.remark,revision:next.revision,updatedBy:next.updatedBy});
  else tx.set(target,next);
  return next;
 });
}
