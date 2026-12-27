import {validateSchoolId} from './school-paths.mjs';
import {SCHOOL_CLASSES} from './class-catalog.mjs';
import {validateAttendance} from './attendance-service.mjs';
import {prepareLegacyAttendance} from './legacy-attendance-history.mjs';
import {verifyStoredCompleteClassDraft} from './restore-complete-class-draft.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
const idOk=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
export function summarizeDashboardWork({schoolId,classId,term,date,manifests,subjects,marks,drafts,settings,attendance,ledgerEvidence={}}){
 validateSchoolId(schoolId);
 if(!/^(?:[1-9]|1[0-2])$/.test(classId)||!['1st','2nd','3rd','final'].includes(term))throw Error('Invalid scope');
 validateAttendance({date,class:classId,studentId:'probe',present:true});
 for(const rows of [subjects,marks,drafts,settings,attendance])if(!Array.isArray(rows)||rows.some(r=>r.schoolId!==schoolId))throw Error('Invalid school scope');
 const roster=cls=>{const m=manifests.find(r=>r.classId===cls);if(!m||m.schoolId!==schoolId||!Array.isArray(m.ids)||m.ids.length>1500||m.ids.some(x=>!idOk(x))||new Set(m.ids).size!==m.ids.length)return null;return m.ids};
 const selected=roster(classId);
 const markRows=subjects.filter(s=>s.class===classId&&s.active===true).map(s=>{
  if(!idOk(s.id)||typeof s.name!=='string'||!s.name.trim())throw Error('Invalid subject');
  const id=classId+'_'+s.id+'_'+term;
  const draft=drafts.find(d=>d.id===id),cfg=settings.find(d=>d.id===id);
  if(selected?.length&&Object.hasOwn(ledgerEvidence,s.id))return {label:s.name,state:'complete',message:'Mark Ledger मा Save भयो'};
  if(draft&&cfg&&selected?.length){try{const {id:ignored,...stored}=draft;verifyStoredCompleteClassDraft({schoolId,classId,subjectId:s.id,examId:term,settings:{...cfg,settingsId:id},expectedStudentIds:selected,stored});return {label:s.name,state:'complete',message:'अङ्क पूरा छ'}}catch{return {label:s.name,state:'unknown',message:'अङ्क फेरि जाँच्नुहोस्'}}}
  const history=marks.filter(m=>m.class===classId&&m.subjectId===s.id&&m.term===term&&String(m.academicYear)==='2083');
  if(!selected?.length)return {label:s.name,state:'unknown',message:'विद्यार्थी सूची छैन'};
  if(draft)return {label:s.name,state:'unknown',message:'पूर्णाङ्क सेटिङ जाँच्नुहोस्'};
  const seen=new Set(history.map(m=>m.studentId));
  if(seen.size!==history.length||history.some(m=>!selected.includes(m.studentId))||new Set(history.map(m=>m.examId)).size>1)return {label:s.name,state:'unknown',message:'अङ्क र विद्यार्थी सूची मिलेन — जाँच्नुहोस्'};
  return {label:s.name,state:history.length?'unknown':'pending',message:history.length?seen.size+'/'+selected.length+' विद्यार्थीको अङ्क छ — Marks Entry मा Save गर्न बाँकी':'अङ्क राखिएको छैन'};
 });
 // The same date query returns V47 individual entries and intact V46 batches.
 // Validate legacy batch totals with the existing historical reader. Daily and
 // subject attendance are never combined, leave is not absence, and overlapping
 // daily records fail closed rather than choosing an unverified source.
 const daily=[],badClasses=new Set();let unscopedInvalid=false;
 const legacyClass=value=>{
  if(typeof value!=='string')return null;
  const normalized=value.normalize('NFC').trim().replace(/[०-९]/g,d=>String('०१२३४५६७८९'.indexOf(d))).replace(/^(?:class|कक्षा)\s*/i,'');
  return SCHOOL_CLASSES.includes(normalized)?normalized:null;
 };
 for(const r of attendance){
  if(r.date!==date){unscopedInvalid=true;continue}
  const legacy=['students','className','attendanceType'].some(k=>Object.hasOwn(r,k));
  if(!legacy){
   if(!SCHOOL_CLASSES.includes(r.class)){unscopedInvalid=true;continue}
   try{validateAttendance(r);daily.push({class:r.class,studentId:r.studentId,status:r.present?'present':'absent'})}catch{badClasses.add(r.class)}
   continue;
  }
  // Explicit subject-only batches do not contribute to daily totals.
  if(r.attendanceType==='subject'&&!Object.hasOwn(r,'present')&&!Object.hasOwn(r,'studentId'))continue;
  const cls=legacyClass(r.className);
  if(!cls){unscopedInvalid=true;continue}
  try{
   if(r.attendanceType!=='daily'||String(r.academicYear)!=='2083'||Object.hasOwn(r,'present')||Object.hasOwn(r,'studentId')||r.class!==undefined&&r.class!==cls)throw Error('Legacy scope');
   const parsed=prepareLegacyAttendance({schoolId,date,docs:[{id:r.id,data:()=>r}]});
   if(parsed.batches.length!==1)throw Error('Legacy daily batch required');
   for(const s of parsed.batches[0].students)daily.push({class:cls,studentId:s.studentId,status:s.status});
  }catch{badClasses.add(cls)}
 }
 const attendanceTotals={students:0,present:0,absent:0,leave:0,pending:0};
 const attendanceIds=new Set();
 let attendanceVerified=!unscopedInvalid&&Array.isArray(manifests)&&manifests.length===SCHOOL_CLASSES.length&&new Set(manifests.map(m=>m.classId)).size===SCHOOL_CLASSES.length;
 const attendanceRows=SCHOOL_CLASSES.map(cls=>{
  const ids=roster(cls);if(ids===null){attendanceVerified=false;return {label:'Class '+cls,state:'unknown',message:'विद्यार्थी सूची पुष्टि बाँकी'}};
  for(const id of ids){if(attendanceIds.has(id))attendanceVerified=false;attendanceIds.add(id)}
  const records=daily.filter(r=>r.class===cls);
  if(!ids.length&&!records.length&&!badClasses.has(cls))return null;
  const seen=new Set();let valid=!badClasses.has(cls);
  for(const r of records){if(!ids.includes(r.studentId)||seen.has(r.studentId))valid=false;seen.add(r.studentId)}
  if(!valid){attendanceVerified=false;return {label:'Class '+cls,state:'unknown',message:'अभिलेख मिलान आवश्यक'}};
  const count=seen.size;
  attendanceTotals.students+=ids.length;
  for(const r of records)attendanceTotals[r.status]++;
  attendanceTotals.pending+=ids.length-count;
  return {label:'Class '+cls,state:count===ids.length?'complete':'pending',message:(count===ids.length?'सम्पन्न':count?'आंशिक':'बाँकी')+' ('+count+'/'+ids.length+')'};
 }).filter(Boolean);
 return {markRows,attendanceRows,attendanceSummary:attendanceVerified?Object.freeze({...attendanceTotals,date,readOnly:true}):null};
}
// Old marks (one document for each student and subject) are read only for subjects that are in
// neither the Main Ledger nor a Draft. withResults:false is the automatic Home load: it leaves
// the result summary, made from the Main Ledger alone, for the "View Progress" button.
export async function loadDashboardWork({schoolId,uid,role,classId,term,date,readDocument,list,assertSession,withResults=true}){
 if(role!=='school_admin')throw Error('School Admin required');
 const check=async()=>{assertSession();const s=await verifySchoolSession({schoolId,uid,readDocument});assertSession();if(s.role!==role)throw Error('Role changed');return s};
 await check();
 // No Exam Type chosen yet: only the attendance of the day, which belongs to no examination.
 const chosen=!!term;if(!chosen)term='1st';
 const registry=await readDocument('schools/'+schoolId);assertSession();
 const manifests=registry?.rosterManifestMode==='ready'?await Promise.all(SCHOOL_CLASSES.map(async cls=>{const m=await readDocument('schools/'+schoolId+'/class_roster_manifests/'+cls);assertSession();return m})): [];
 const [subjects,drafts,settings,attendance]=await Promise.all([
 chosen?list('subjects',[['class',classId]],100):[],
 chosen?list('class_mark_drafts',[['classId',classId],['examId',term]],100):[],chosen?list('mark_settings',[['classId',classId],['examId',term]],100):[],list('attendance',[['date',date]],3000)]);
 await check();
 const saves=await readLedgerSaves({schoolId,classId,term,subjects,settings,readDocument,assertSession});
 const ledgerEvidence=savedEvidence(saves);
 const open=subjects.filter(s=>s.class===classId&&s.active===true&&idOk(s.id)&&!Object.hasOwn(ledgerEvidence,s.id)&&!drafts.some(d=>d.id===classId+'_'+s.id+'_'+term));
 const marks=(await Promise.all(open.map(s=>list('marks',[['class',classId],['term',term],['subjectId',s.id]],3000)))).flat();
 await check();
 const result=summarizeDashboardWork({schoolId,classId,term,date,manifests:manifests.filter(Boolean),subjects,marks,drafts,settings,attendance,ledgerEvidence});
 const resultSummary=withResults?summarizeSavedResult({classId,subjects,settings,term,saves,ids:manifests.find(m=>m?.classId===classId&&m.schoolId===schoolId)?.ids??[]}):null;
 await check();
 return {...result,resultSummary};
}

// Subjects already saved in the Main Mark Ledger: one small read per configured subject.
async function readLedgerSaves({schoolId,classId,term,subjects,settings,readDocument,assertSession}){
 validateSchoolId(schoolId);
 if(!/^(?:[1-9]|1[0-2])$/.test(classId)||!['1st','2nd','3rd','final'].includes(term))throw Error('Invalid scope');
 const saved=await Promise.all(subjects.filter(s=>s.class===classId&&s.active===true&&idOk(s.id)&&settings.some(c=>c.id===classId+'_'+s.id+'_'+term&&c.active===true)).map(async s=>{
  const d=await readDocument('schools/'+schoolId+'/spark_reviewed_class_saves/'+classId+'_'+s.id+'_'+term);assertSession();
  return d&&d.schoolId===schoolId&&d.classId===classId&&d.subjectId===s.id&&d.examId===term?[s.id,d]:null;
 }));
 return Object.fromEntries(saved.filter(Boolean));
}
const savedEvidence=saves=>Object.fromEntries(Object.keys(saves).map(id=>[id,{saved:true}]));
export async function readLedgerProgress(args){return savedEvidence(await readLedgerSaves(args))}

// Descriptive totals of the marks saved in the Main Ledger, not an official grade or GPA.
// The Admin's Save keeps a list and the Teacher's a map by student; only today's class counts.
// Absent students and Classes 1-5 (learning achievements) are never counted as marks.
export function summarizeSavedResult({classId,subjects,settings,term,saves,ids}){
 let records=0,obtained=0,full=0,included=0;const bars=[];
 const numeric=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
 for(const s of subjects){
  const stored=saves[s.id]?.draft?.entries,entries=(Array.isArray(stored)?stored:Object.entries(stored??{}).map(([studentId,e])=>({...e,studentId}))).filter(e=>ids.includes(e.studentId)),components=settings.find(c=>c.id===classId+'_'+s.id+'_'+term)?.components;
  if(!Array.isArray(components)||!components.length)continue;
  const most=components.reduce((n,c)=>n+c.fullMarks,0);let o=0,f=0;
  for(const e of entries){
   records++;
   if(Number(classId)<=5||e.isAbsent===true||!components.every(c=>numeric(c.fullMarks)&&numeric(e.values?.[c.key])&&e.values[c.key]<=c.fullMarks)||!most)continue;
   included++;o+=components.reduce((n,c)=>n+e.values[c.key],0);f+=most;
  }
  obtained+=o;full+=f;if(f)bars.push({label:s.name,percent:o/f*100});
 }
 if(!records)return null;
 return {records,included,excluded:records-included,obtained,full,percent:full?obtained/full*100:null,subjects:bars.sort((a,b)=>b.percent-a.percent).slice(0,8),official:false};
}
