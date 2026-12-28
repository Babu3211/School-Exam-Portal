// What the social audit forms take from the rest of the portal: students, teaching days and saved marks. Reads only.
import {isActiveEnrolledStudent} from './student-enrollment-status.mjs';
import {LEDGER_TERMS,isLedgerClass} from './class-scope.mjs';

// Counts only marks saved in the Main Ledger. Absent students are left out of the average, as in the class result.
export function subjectSum(saved){
 const parts=saved?.components??[],entries=(saved?.draft?.entries??[]).filter(e=>!e.isAbsent&&e.values),count=parts.find(c=>c.key==='count'),got=parts.find(c=>c.key==='obtained'),r={got:0,full:0};
 // Classes 1 to 5: the number of learning outcomes, four marks each.
 for(const e of entries)if(count&&got){r.full+=(Number(e.values.count)||0)*4;r.got+=Number(e.values.obtained)||0}else for(const c of parts){r.full+=Number(c.fullMarks)||0;r.got+=Number(e.values[c.key])||0}
 return r;
}
export async function loadSchoolFacts({db,api,schoolId}){
 const at=(...p)=>api.doc(db,'schools',schoolId,...p),rows=n=>api.collection(db,'schools',schoolId,n),mine=async(q)=>{const s=await api.getDocsFromServer(q),l=s.docs.map(d=>({...d.data(),id:d.id}));if(l.some(r=>r.schoolId!==undefined&&r.schoolId!==schoolId))throw Error('अर्को विद्यालयको अभिलेख भेटियो।');return l};
 const part=async read=>{try{return await read()}catch{return null}},LIMIT=5000;
 const [students,attendance,subjects,settings]=await Promise.all([part(()=>mine(api.query(rows('students'),api.limit(LIMIT)))),part(()=>mine(api.query(rows('attendance'),api.orderBy('date','desc'),api.limit(LIMIT)))),part(()=>mine(api.query(rows('subjects'),api.limit(LIMIT)))),part(()=>mine(api.query(rows('mark_settings'),api.limit(LIMIT))))]);
 const marks={},names=new Map((subjects??[]).filter(s=>s.active===true).map(s=>[s.id,s])),open=(settings??[]).filter(s=>s.active===true&&names.get(s.subjectId)?.class===s.classId&&isLedgerClass(s.classId));
 // The latest term that has saved marks counts for each class.
 await Promise.all([...new Set(open.map(s=>s.classId))].map(c=>part(async()=>{for(const term of [...LEDGER_TERMS].reverse()){
  const list=(await Promise.all(open.filter(s=>s.classId===c&&s.examId===term).map(async s=>{const d=await api.getDocFromServer(at('spark_reviewed_class_saves',s.id));const x=d.exists()?d.data():null;return x&&x.schoolId===schoolId?{name:names.get(s.subjectId).name,...subjectSum(x)}:null}))).filter(x=>x?.full);
  if(list.length){marks[c]={term,subjects:list,got:list.reduce((a,s)=>a+s.got,0),full:list.reduce((a,s)=>a+s.full,0)};return}}})));
 return {students:students?.filter(isActiveEnrolledStudent)??[],studentsRead:!!students,days:attendance?.length&&attendance.length<LIMIT?new Set(attendance.map(r=>r.date).filter(Boolean)).size:null,marks};
}
