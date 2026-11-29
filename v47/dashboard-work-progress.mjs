import {validateSchoolId} from './school-paths.mjs';
import {SCHOOL_CLASSES} from './class-catalog.mjs';
import {validateAttendance} from './attendance-service.mjs';
import {verifyStoredCompleteClassDraft} from './restore-complete-class-draft.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
const idOk=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
export function summarizeDashboardWork({schoolId,classId,term,date,manifests,subjects,marks,drafts,settings,attendance}){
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
  const seen=new Set(history.map(m=>m.studentId));
  if(seen.size!==history.length||history.some(m=>!selected.includes(m.studentId))||new Set(history.map(m=>m.examId)).size>1)return {label:s.name,state:'unknown',message:'पुराना अङ्कको मिलान आवश्यक'};
  return {label:s.name,state:history.length?'unknown':'pending',message:history.length?'पुराना अङ्क अभिलेख '+seen.size+'/'+selected.length+' — प्रमाणीकरण बाँकी':'पुराना अङ्क वा Admin Draft भेटिएन'};
 });
 const attendanceRows=SCHOOL_CLASSES.map(cls=>{
  const ids=roster(cls);if(ids===null)return {label:'Class '+cls,state:'unknown',message:'विद्यार्थी सूची पुष्टि बाँकी'};
  if(!ids.length)return null;
  const records=attendance.filter(r=>r.class===cls&&r.date===date);
  const seen=new Set();let valid=true;
  for(const r of records){try{validateAttendance(r);if(!ids.includes(r.studentId)||seen.has(r.studentId))throw Error('Mismatch');seen.add(r.studentId)}catch{valid=false}}
  if(!valid)return {label:'Class '+cls,state:'unknown',message:'अभिलेख मिलान आवश्यक'};
  const count=seen.size;return {label:'Class '+cls,state:count===ids.length?'complete':'pending',message:(count===ids.length?'सम्पन्न':count?'आंशिक':'बाँकी')+' ('+count+'/'+ids.length+')'};
 }).filter(Boolean);
 return {markRows,attendanceRows};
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
 return summarizeDashboardWork({schoolId,classId,term,date,manifests:manifests.filter(Boolean),subjects,marks,drafts,settings,attendance});
}
