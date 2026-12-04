import {SCHOOL_CLASSES} from './class-catalog.mjs';
// Display/navigation permissions only. The target modules and Firestore rules
// independently enforce active class/subject duties for every write.
export function teacherRouteAllowed(href,duties){
 if(!Array.isArray(duties))return false;
 const subject=duties.some(d=>d.subjectId!=='attendance');
 switch(href){
  case './marks-entry.html':case './teacher-assigned-class.html':return subject;
  case './attendance.html':return duties.some(d=>d.subjectId==='attendance');
  case './question-paper.html':return duties.some(d=>d.subjectId!=='attendance'&&['8','9','10'].includes(d.classId));
  case './primary-assessment.html':return duties.some(d=>d.subjectId!=='attendance'&&['1','2','3','4','5'].includes(d.classId));
  default:return false;
 }
}
export async function readTeacherDashboardDuties({db,api,schoolId,uid,assertSession}){
 if(!/^\d{5,20}$/.test(schoolId??'')||!/^[A-Za-z0-9_-]{1,128}$/.test(uid??''))throw Error('Invalid teacher identity');
 const duties=[],seen=new Set();let cursor=null;
 for(let page=0;page<20;page++){
  assertSession();
  const filters=[api.where('uid','==',uid),api.orderBy('__name__'),api.limit(100)];
  if(cursor)filters.push(api.startAfter(cursor));
  const snap=await api.getDocsFromServer(api.query(api.collection(db,'schools',schoolId,'teacher_assignments'),...filters));
  assertSession();
  if(!Array.isArray(snap.docs)||snap.docs.length>100)throw Error('Invalid assignment page');
  for(const doc of snap.docs){
   const d=doc.data();
   if(!d||d.schoolId!==schoolId||d.uid!==uid||doc.id!==[schoolId,uid,d.classId,d.subjectId].join(':')||
      !SCHOOL_CLASSES.includes(d.classId)||!/^[A-Za-z0-9_-]{1,128}$/.test(d.subjectId??'')||seen.has(doc.id))
    throw Error('Invalid teacher duty');
   seen.add(doc.id);
   if(d.active===true)duties.push({classId:d.classId,subjectId:d.subjectId});
   if(duties.length>300)throw Error('Duty limit exceeded');
  }
  if(snap.docs.length<100)return duties;
  const next=snap.docs.at(-1);if(next.id===cursor?.id)throw Error('Assignment pagination stalled');cursor=next;
 }
 throw Error('Assignment pagination limit exceeded');
}
