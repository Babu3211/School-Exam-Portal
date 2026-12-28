import {matchesReviewedClass5HistoricalLabel} from './reviewed-class5-historical-label.mjs';
// Original migrated subject records: teacher assignment and fresh server reads.
// No fallback to another term, no grade calculation, no write or draft replacement.
import {verifySchoolSession} from './verified-school-session.mjs';
import {verifyTeacherSubjectAssignment} from './verified-teacher-subject-assignment.mjs';
import {resolveScopedReportExam} from './scoped-legacy-report-exam.mjs';
import {legacySettingsSubjectKey} from './preview-v46-mark-settings-migration.mjs';
export const loadAssignedLegacyMarks=args=>loadScopedLegacyMarks(args,'teacher');
export const loadAdminLegacyMarks=args=>loadScopedLegacyMarks(args,'school_admin');
// One Show Students operation only. No persistent cache, no membership,
// assignment, exam, Settings or marks caching. A new load gets a fresh reader.
export function createLegacyGridStudentReader({db,api,actor,schoolId,classId,term,assertCurrent,roster}){
 const pending=new Map();
 // V46-style in-memory join against the fresh class roster already loaded
 // by this operation. The roster is not persisted or reused across loads.
 // Historical students outside the current roster still need fresh lookup.
 if(roster!==undefined){
  assertCurrent();
  if(!Array.isArray(roster.students)||!Array.isArray(roster.studentIds)||roster.count!==roster.students.length||roster.count!==roster.studentIds.length||roster.count>1500||new Set(roster.studentIds).size!==roster.count)throw Error('Invalid historical grid roster');
  const ids=new Set(roster.studentIds);
  for(const student of roster.students){
   if(!ids.delete(student.id)||student.schoolId!==schoolId||student.class!==classId||!/^([A-Za-z0-9_-]{1,128})$/.test(student.id))throw Error('Historical grid roster scope mismatch');
   pending.set(student.id,Promise.resolve(Object.freeze({schoolId,studentName:String(student.nameEnglish??student.name??student.id)})));
  }
  if(ids.size)throw Error('Incomplete historical grid roster');
 }
 return async ({db:currentDb,api:currentApi,actor:currentActor,schoolId:currentSchool,classId:currentClass,term:currentTerm,assertCurrent:currentCheck,studentId})=>{
  assertCurrent();
  if(currentDb!==db||currentApi!==api||currentActor!==actor||currentSchool!==schoolId||currentClass!==classId||currentTerm!==term||currentCheck!==assertCurrent||!/^([A-Za-z0-9_-]{1,128})$/.test(studentId))throw Error('Historical student reader scope changed');
  if(!pending.has(studentId)){
   if(pending.size>=3000)throw Error('Historical student reader limit exceeded');
   const promise=(async()=>{assertCurrent();const snap=await api.getDocFromServer(api.doc(db,'schools',schoolId,'students',studentId));assertCurrent();const student=snap.exists()?snap.data():null;if(!student||student.schoolId!==schoolId)throw Error('Original student identity unavailable');return Object.freeze({schoolId,studentName:String(student.nameEnglish??student.name??studentId)})})();
   pending.set(studentId,promise);
  }
  const result=await pending.get(studentId);assertCurrent();return result;
 };
}
async function loadScopedLegacyMarks({db,api,actor,schoolId,classId,subjectId,term,assertCurrent,studentReader,fromSubjectId=subjectId},requiredRole){
 if(!['1st','2nd','3rd','final'].includes(term)||!/^(?:[1-9]|10)$/.test(classId)||typeof assertCurrent!=='function')throw Error('Verified class and term required');
 const uid=actor?.uid;
 const check=()=>{assertCurrent();if(actor?.uid!==uid||actor?.role!==requiredRole||actor?.schoolId!==schoolId||actor?.active!==true)throw Error('Teacher session changed')};
 const readDocument=async path=>{check();const s=await api.getDocFromServer(api.doc(db,...path.split('/')));check();return s.exists()?s.data():null};
 const verify=async()=>{check();const member=await verifySchoolSession({schoolId,uid,readDocument});check();if(member.role!==requiredRole)throw Error('Teacher or Admin role changed')};
 const assignment=async()=>{
  if(requiredRole==='teacher')return verifyTeacherSubjectAssignment({db,api:{...api,getDoc:api.getDocFromServer},actor,schoolId,classId,subjectId,revalidate:verify});
  await verify();
  if(!/^[A-Za-z0-9_-]{1,128}$/.test(subjectId??''))throw Error('Invalid subject ID');
  const subject=await readDocument('schools/'+schoolId+'/subjects/'+subjectId);
  if(!subject||subject.schoolId!==schoolId||subject.class!==classId||subject.active!==true||typeof subject.name!=='string'||!subject.name.trim())throw Error('Active class subject required');
  await verify();
  return {subjectName:subject.name.trim()};
 };
 const assigned=await assignment();check();
 const subjectKey=legacySettingsSubjectKey(assigned.subjectName,classId);
 if(!subjectKey)throw Error('Original subject identity not verified');
 const query=api.query(api.collection(db,'schools',schoolId,'marks'),api.where('class','==',classId),api.where('term','==',term),...(fromSubjectId===null?[]:[api.where('subjectId','==',fromSubjectId)]),api.limit(3001));
 const snap=await api.getDocsFromServer(query);check();
 if(!Array.isArray(snap?.docs)||snap.docs.length>3000)throw Error('Marks history limit exceeded');
 const records=[],seen=new Set();
 // fromSubjectId null: marks kept without a subject id (their subject was not on the list when they were copied) are found by its name.
 const found=fromSubjectId===null?snap.docs.filter(d=>d.data().subjectId===undefined&&legacySettingsSubjectKey(d.data().subject,classId)===subjectKey):snap.docs;
 for(const d of found){
  if(!/^[A-Za-z0-9_:-]{1,256}$/.test(d.id)||seen.has(d.id)||d.ref?.path!==undefined&&d.ref.path!=='schools/'+schoolId+'/marks/'+d.id)throw Error('Invalid original mark identity');
  seen.add(d.id);const r=d.data();
  if(!r||r.schoolId!==schoolId||r.class!==classId||r.term!==term||r.subjectId!==(fromSubjectId??undefined)||(legacySettingsSubjectKey(r.subject,classId)!==subjectKey&&!matchesReviewedClass5HistoricalLabel(r,{schoolId,classId,subjectId,subjectName:assigned.subjectName,term}))||typeof r.isAbsent!=='boolean'||!/^[A-Za-z0-9_-]{1,128}$/.test(r.studentId)||!Array.isArray(r.scores)||!r.scores.length||r.scores.length>30)throw Error('Foreign or invalid original marks');
  records.push({...r,id:d.id});
 }
 const groups=new Map();
 for(const r of records){const list=groups.get(r.examId)??[];list.push(r);groups.set(r.examId,list)}
 const rows=[];
 for(const [examId,list] of groups){
  await resolveScopedReportExam({schoolId,classNo:classId,term,records:list,readDocument,assertCurrent:check});
  const ids=new Set();
  // Preserve all fresh reads and exact row order. Bound independent Admin
  // student lookups to eight at a time; keep teacher duty path unchanged.
  const width=requiredRole==='school_admin'||studentReader?8:1;
  for(let offset=0;offset<list.length;offset+=width){
   check();
   const batch=await Promise.all(list.slice(offset,offset+width).map(async r=>{
   if(ids.has(r.studentId))throw Error('Duplicate original student marks in one exam');
   ids.add(r.studentId);
   const scores=r.scores.map(s=>{
    if(typeof s?.name!=='string'||!s.name.trim()||typeof s.fullMarks!=='number'||!Number.isFinite(s.fullMarks)||s.fullMarks<0||s.obtained!==null&&(typeof s.obtained!=='number'||!Number.isFinite(s.obtained)||s.obtained<0||s.obtained>s.fullMarks))throw Error('Invalid original score component');
    return Object.freeze({name:s.name,fullMarks:s.fullMarks,obtained:s.obtained});
   });
   const student=studentReader?await studentReader({db,api,actor,schoolId,classId,term,assertCurrent,studentId:r.studentId}):await readDocument('schools/'+schoolId+'/students/'+r.studentId);
   check();
   if(!student||student.schoolId!==schoolId)throw Error('Original student identity unavailable');
   return Object.freeze({id:r.id,examId,academicYear:r.academicYear??null,studentId:r.studentId,studentName:String(student.studentName??student.nameEnglish??student.name??r.studentId),isAbsent:r.isAbsent,scores:Object.freeze(scores),totalObtained:r.totalObtained??null,totalFullMarks:r.totalFullMarks??null});
   }));
   check();rows.push(...batch);
  }
 }
 await assignment();check();
 return Object.freeze({schoolId,classId,subjectId,term,rows:Object.freeze(rows),readOnly:true,publicationAllowed:false});
}
