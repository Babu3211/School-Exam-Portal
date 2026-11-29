import {resolveScopedReportExam} from './scoped-legacy-report-exam.mjs';
import {validateSchoolId} from './school-paths.mjs';
import {SCHOOL_CLASSES} from './class-catalog.mjs';
import {validateAttendance} from './attendance-service.mjs';
import {verifyStoredCompleteClassDraft} from './restore-complete-class-draft.mjs';
import {verifyStoredTeacherClassDraft} from './teacher-class-draft.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
const idOk=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
export function summarizeDashboardWork({schoolId,classId,term,date,manifests,subjects,marks,drafts,settings,attendance,teacherEvidence={}}){
 validateSchoolId(schoolId);
 if(!/^(?:[1-9]|10)$/.test(classId)||!['1st','2nd','3rd','final'].includes(term))throw Error('Invalid scope');
 validateAttendance({date,class:classId,studentId:'probe',present:true});
 for(const rows of [subjects,marks,drafts,settings,attendance])if(!Array.isArray(rows)||rows.some(r=>r.schoolId!==schoolId))throw Error('Invalid school scope');
 const roster=cls=>{const m=manifests.find(r=>r.classId===cls);if(!m||m.schoolId!==schoolId||!Array.isArray(m.ids)||m.ids.length>1500||m.ids.some(x=>!idOk(x))||new Set(m.ids).size!==m.ids.length)return null;return m.ids};
 const selected=roster(classId);
 const markRows=subjects.filter(s=>s.class===classId&&s.active===true).map(s=>{
  if(!idOk(s.id)||typeof s.name!=='string'||!s.name.trim())throw Error('Invalid subject');
  const id=classId+'_'+s.id+'_'+term;
  const draft=drafts.find(d=>d.id===id),cfg=settings.find(d=>d.id===id);
  if(draft&&cfg&&selected?.length){try{const {id:ignored,...stored}=draft;verifyStoredCompleteClassDraft({schoolId,classId,subjectId:s.id,examId:term,settings:{...cfg,settingsId:id},expectedStudentIds:selected,stored});return {label:s.name,state:'complete',message:'Admin Draft पूर्ण (प्रकाशित होइन)'}}catch{return {label:s.name,state:'unknown',message:'Admin Draft पुनः जाँच आवश्यक'}}}
  const history=marks.filter(m=>m.class===classId&&m.subjectId===s.id&&m.term===term&&String(m.academicYear)==='2083');
  if(!selected?.length)return {label:s.name,state:'unknown',message:'प्रमाणित विद्यार्थी सूची छैन'};
  if(draft)return {label:s.name,state:'unknown',message:'Draft Settings पुष्टि बाँकी'};
  const teacher=Object.hasOwn(teacherEvidence,s.id)?teacherEvidence[s.id]:null;
  if(teacher?.complete===1&&!teacher.invalid)return {label:s.name,state:'complete',message:'Teacher Draft पूर्ण — Admin समीक्षा बाँकी (प्रकाशित होइन)'};
  if(teacher?.complete>1||teacher?.invalid)return {label:s.name,state:'unknown',message:'Teacher Draft पुनः जाँच आवश्यक'};
  const seen=new Set(history.map(m=>m.studentId));
  if(seen.size!==history.length||history.some(m=>!selected.includes(m.studentId))||new Set(history.map(m=>m.examId)).size>1)return {label:s.name,state:'unknown',message:'पुराना अङ्कको मिलान आवश्यक'};
  return {label:s.name,state:history.length?'unknown':'pending',message:history.length?'पुराना अङ्क अभिलेख '+seen.size+'/'+selected.length+' — प्रमाणीकरण बाँकी':'पुराना अङ्क वा प्रमाणित Draft भेटिएन'};
 });
 const attendanceTotals={students:0,present:0,absent:0,pending:0};
 const attendanceIds=new Set();
 let attendanceVerified=Array.isArray(manifests)&&manifests.length===SCHOOL_CLASSES.length&&new Set(manifests.map(m=>m.classId)).size===SCHOOL_CLASSES.length&&attendance.every(r=>SCHOOL_CLASSES.includes(r.class)&&r.date===date);
 const attendanceRows=SCHOOL_CLASSES.map(cls=>{
  const ids=roster(cls);if(ids===null){attendanceVerified=false;return {label:'Class '+cls,state:'unknown',message:'विद्यार्थी सूची पुष्टि बाँकी'}};
  for(const id of ids){if(attendanceIds.has(id))attendanceVerified=false;attendanceIds.add(id)}
  const records=attendance.filter(r=>r.class===cls&&r.date===date);
  if(!ids.length&&!records.length)return null;
  const seen=new Set();let valid=true;
  for(const r of records){try{validateAttendance(r);if(!ids.includes(r.studentId)||seen.has(r.studentId))throw Error('Mismatch');seen.add(r.studentId)}catch{valid=false}}
  if(!valid){attendanceVerified=false;return {label:'Class '+cls,state:'unknown',message:'अभिलेख मिलान आवश्यक'}};
  const count=seen.size,present=records.filter(r=>r.present===true).length;
  attendanceTotals.students+=ids.length;attendanceTotals.present+=present;attendanceTotals.absent+=count-present;attendanceTotals.pending+=ids.length-count;
  return {label:'Class '+cls,state:count===ids.length?'complete':'pending',message:(count===ids.length?'सम्पन्न':count?'आंशिक':'बाँकी')+' ('+count+'/'+ids.length+')'};
 }).filter(Boolean);
 return {markRows,attendanceRows,attendanceSummary:attendanceVerified?Object.freeze({...attendanceTotals,date,readOnly:true}):null};
}
export async function loadDashboardWork({schoolId,uid,role,classId,term,date,readDocument,list,assertSession}){
 if(role!=='school_admin')throw Error('School Admin required');
 const check=async()=>{assertSession();const s=await verifySchoolSession({schoolId,uid,readDocument});assertSession();if(s.role!==role)throw Error('Role changed');return s};
 await check();
 const registry=await readDocument('schools/'+schoolId);assertSession();
 const manifests=registry?.rosterManifestMode==='ready'?await Promise.all(SCHOOL_CLASSES.map(async cls=>{const m=await readDocument('schools/'+schoolId+'/class_roster_manifests/'+cls);assertSession();return m})): [];
 const [subjects,marks,drafts,settings,attendance]=await Promise.all([
 list('subjects',[['class',classId]],100),list('marks',[['class',classId],['term',term]],3000),
 list('class_mark_drafts',[['classId',classId],['examId',term]],100),list('mark_settings',[['classId',classId],['examId',term]],100),list('attendance',[['date',date]],3000)]);
 await check();
 const teacherEvidence=await readTeacherDraftProgress({schoolId,classId,term,manifests:manifests.filter(Boolean),subjects,settings,readDocument,list,assertSession});
 await check();
 const result=summarizeDashboardWork({schoolId,classId,term,date,manifests:manifests.filter(Boolean),subjects,marks,drafts,settings,attendance,teacherEvidence});
 let resultSummary=null;
 try{
  if(marks.length){
   const examId=await resolveScopedReportExam({schoolId,classNo:classId,term,records:marks,readDocument,assertCurrent:assertSession});
   resultSummary=summarizeHistoricalResult({schoolId,classId,term,marks,subjects,manifests:manifests.filter(Boolean),examId});
  }
 }catch{/* Ambiguous or unverified historical exam: no aggregate displayed. */}
 await check();
 return {...result,resultSummary};
}

// Only active, exact-school teacher assignments with canonical settings are
// inspected. Never show student marks, teacher IDs or private draft rows.
export async function readTeacherDraftProgress({schoolId,classId,term,manifests,subjects,settings,readDocument,list,assertSession}){
 const result=Object.create(null);
 validateSchoolId(schoolId);
 if(!/^(?:[1-9]|10)$/.test(classId)||!['1st','2nd','3rd','final'].includes(term))throw Error('Invalid scope');
 const roster=manifests.find(m=>m.classId===classId);
 if(roster?.schoolId!==schoolId||!Array.isArray(roster.ids)||!roster.ids.length||roster.ids.length>1500||roster.ids.some(id=>!idOk(id))||new Set(roster.ids).size!==roster.ids.length)return result;
 const eligible=subjects.filter(s=>s.schoolId===schoolId&&s.class===classId&&s.active===true&&idOk(s.id)&&settings.some(c=>c.schoolId===schoolId&&c.id===classId+'_'+s.id+'_'+term&&c.classId===classId&&c.subjectId===s.id&&c.examId===term&&c.active===true));
 if(!eligible.length)return result;
 assertSession();
 const duties=await list('teacher_assignments',[['classId',classId],['active',true]],100);
 assertSession();
 if(!Array.isArray(duties)||duties.length>100||duties.some(d=>d.schoolId!==schoolId||d.classId!==classId||d.active!==true||!idOk(d.uid)||!idOk(d.subjectId)||d.id!==schoolId+':'+d.uid+':'+classId+':'+d.subjectId)||new Set(duties.map(d=>d.id)).size!==duties.length)throw Error('Invalid duty inventory');
 const memberCache=new Map();
 const scopedRead=async path=>{assertSession();const d=await readDocument(path);assertSession();return d};
 for(const duty of duties){
  const subject=eligible.find(s=>s.id===duty.subjectId);if(!subject)continue;
  if(!memberCache.has(duty.uid))memberCache.set(duty.uid,await scopedRead('schools/'+schoolId+'/members/'+duty.uid));
  const member=memberCache.get(duty.uid);
  if(member?.schoolId!==schoolId||member.uid!==duty.uid||member.active!==true||member.role!=='teacher')continue;
  const evidence=result[subject.id]??={complete:0,invalid:0};
  const draftId=classId+'_'+subject.id+'_'+term;
  if(draftId.length>128){evidence.invalid++;continue}
  const stored=await scopedRead('schools/'+schoolId+'/teacher_mark_drafts/'+duty.uid+'/class_drafts/'+draftId);
  if(!stored)continue;
  const cfg=settings.find(c=>c.id===draftId);
  try{
   verifyStoredTeacherClassDraft({actor:member,schoolId,classId,subjectId:subject.id,examId:term,settings:{...cfg,settingsId:draftId},expectedStudentIds:roster.ids,stored});
   evidence.complete++;
  }catch{evidence.invalid++}
 }
 return result;
}

// V46-style descriptive mark totals, not official grade/GPA. Only the selected
// year/class/term and one verified exam identity are included. Reject duplicate
// student-subject pairs and never treat absence/achievement as numerical marks.
export function summarizeHistoricalResult({schoolId,classId,term,marks,subjects,manifests,examId}){
 const roster=manifests.find(m=>m.classId===classId&&m.schoolId===schoolId);
 if(!roster||!Array.isArray(roster.ids)||new Set(roster.ids).size!==roster.ids.length)return null;
 const ids=new Set(roster.ids),catalog=new Map(subjects.filter(s=>s.schoolId===schoolId&&s.class===classId&&s.active===true).map(s=>[s.id,s.name]));
 const seen=new Set(),bySubject=new Map();let obtained=0,full=0,included=0,excluded=0;
 const numeric=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
 for(const m of marks){
  if(m.schoolId!==schoolId||m.class!==classId||m.term!==term||String(m.academicYear)!=='2083'||m.examId!==examId||!ids.has(m.studentId)||!catalog.has(m.subjectId))return null;
  const pair=m.studentId+'|'+m.subjectId;if(seen.has(pair))return null;seen.add(pair);
  if(m.isAbsent===true||m.assessmentType==='learning-achievement'){excluded++;continue}
  let o=m.totalObtained,f=m.totalFullMarks;
  if(o==null&&f==null&&Array.isArray(m.scores)&&m.scores.length&&m.scores.every(s=>numeric(s.obtained)&&numeric(s.fullMarks)&&s.fullMarks>0&&s.obtained<=s.fullMarks)){
   o=m.scores.reduce((n,s)=>n+s.obtained,0);f=m.scores.reduce((n,s)=>n+s.fullMarks,0);
  }
  if(!numeric(o)||!numeric(f)||f<=0||o>f){excluded++;continue}
  included++;obtained+=o;full+=f;
  const s=bySubject.get(m.subjectId)??{label:catalog.get(m.subjectId),obtained:0,full:0};s.obtained+=o;s.full+=f;bySubject.set(m.subjectId,s);
 }
 if(!Number.isFinite(obtained)||!Number.isFinite(full))return null;
 return {records:marks.length,included,excluded,obtained,full,percent:full?obtained/full*100:null,subjects:[...bySubject.values()].map(s=>({label:s.label,percent:s.obtained/s.full*100})).sort((a,b)=>b.percent-a.percent).slice(0,8),official:false};
}
