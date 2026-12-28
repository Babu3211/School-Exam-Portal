// What V46's assessment code (v46-assessment.mjs) expects around it, supplied from V47: the signed-in
// school member, that school's own records, 2083 dates and printing. V46 names and shapes are kept.
// Records are only ever added here. A correction is stored as a new record that replaces the old one
// on screen; the school's Rules allow neither changing nor deleting a saved assessment.
import {assessmentAdToBs2083,assessmentBsToAd2083} from './assessment-date-2083.mjs';
import {nepalGregorianDate} from './nepal-date.mjs';
import {primarySubjectKey} from './primary-assessment-teacher-worksheet.mjs';
import {annualLegacyClassNames} from './primary-assessment-annual-review.mjs';
import {openPrintable} from './print-preview.mjs';

const YEAR='2083',KEEP_MS=60000,LARGE_READ=3000;
const BINARY='cdc_serofero_indicators',ORDINARY='cdc_observations',CDC=[ORDINARY,BINARY];
let env=null,readUnit='',leaveGuard=null,reads=new Map(),written=new Map();
export let currentUserRole=null,currentSchoolSettings={};

/**
 * env: {root, auth, db, api, schoolId, actor, school, check, verify, ensureClass(grade), classes: Map, grades, say(text)}
 * classes: grade → {students:[V46 student], subjects:[{id,name,active}]}
 */
export function useAssessmentSchool(next){
 env=next;readUnit='';leaveGuard=null;reads=new Map();written=new Map();
 currentUserRole=next?roleOf(next.actor):null;
 currentSchoolSettings=next?{academicYear:YEAR,schoolName:next.school.nameEnglish,schoolNameNe:next.school.nameNepali,schoolAddress:next.school.addressEnglish,address:next.school.addressEnglish,schoolAddressNe:next.school.addressNepali,iemisCode:next.school.code}:{};
}
export const mayLeaveAssessment=()=>!leaveGuard||leaveGuard();
export const setLeaveGuard=fn=>{leaveGuard=fn};
/** While set, a class is read once for this one theme instead of once per student for every theme. */
export const setReadUnit=unit=>{readUnit=unit};

// ── Roles ────────────────────────────────────────────────────────────────────
function roleOf(actor){
 const roles={school_admin:['admin'],viewer:['viewer'],teacher:['subject_teacher']}[actor.role]??[];
 const subjectAssignments=(actor.duties??[]).flatMap(d=>{const s=env.classes.get(d.classId)?.subjects.find(x=>x.id===d.subjectId);return s?[{className:d.classId,subject:s.name}]:[]});
 return {active:actor.active===true,roles,subjectAssignments};
}
export function refreshAssessmentRole(){currentUserRole=roleOf(env.actor)}
export const auth={get currentUser(){return env?.auth.currentUser??null}};
export const isAdmin=()=>!!env&&env.actor.role==='school_admin'&&auth.currentUser?.uid===env.actor.uid;
export const roleHas=r=>currentUserRole?.active===true&&currentUserRole.roles.includes(r);
export const rolePageAllowed=()=>!!env;
export const classTeacherNames=()=>[];
export const marksStudents=[];
export const ledgerSubjectsForClass=()=>[],entryClassGroup=()=>'';
export const safeNoticeError=()=>'फेरि प्रयास गर्नुहोस्।';

// ── Names and dates ──────────────────────────────────────────────────────────
const NE='०१२३४५६७८९';
export const attendanceDigitsToEnglish=v=>String(v||'').replace(/[०-९]/g,d=>NE.indexOf(d));
export const attendancePad=n=>String(n).padStart(2,'0');
export function classNoFromName(value){const m=attendanceDigitsToEnglish(value??'').match(/[0-9]+/);return m?String(Number(m[0])):''}
export const entrySubjectKey=v=>String(v??'').trim().toLocaleLowerCase().replace(/\s+/g,' ');
const key=v=>attendanceDigitsToEnglish(v).trim().toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
export const SmssIemisTransfer=Object.freeze({key,subjectKey:v=>primarySubjectKey(v)||key(v)});
export const attendanceNepalTodayAD=()=>nepalGregorianDate();
export const attendanceAdToBs=ad=>assessmentAdToBs2083(ad);
export function attendanceBsToAd(bs){const ad=assessmentBsToAd2083(attendanceDigitsToEnglish(bs).trim());if(!ad)throw Error('मिति २०८३ सालको वर्ष-महिना-दिन (जस्तै 2083-09-08) मा लेख्नुहोस्।');return ad}

// ── Page ─────────────────────────────────────────────────────────────────────
export const getById=id=>env?.root.getElementById(id)??null;
/** V46 prints through a new window; where a phone or app blocks it, the same page opens inside this one. */
export const window={
 confirm:text=>globalThis.confirm(text),
 setInterval:(...a)=>globalThis.setInterval(...a),clearInterval:id=>globalThis.clearInterval(id),
 open(...a){
  let real=null;try{real=globalThis.open(...a)}catch{}
  if(real)return real;
  let html='';
  return {closed:false,document:{open(){html=''},write(s){html+=s},close(){}},focus(){},print(){openPrintable(html,'CDC मूल्याङ्कन')},close(){this.closed=true}};
 }
};

// ── Records ──────────────────────────────────────────────────────────────────
export const db=Object.freeze({});
export const serverTimestamp=()=>'now';
export const collection=(_,name)=>({name,filters:{}});
export const where=(field,op,value)=>({field,op,value});
export const query=(source,...filters)=>({name:source.name,filters:Object.fromEntries(filters.map(f=>[f.field,f.value]))});
export function doc(parent,...path){
 if(path[0]==='user_roles')return {role:true};
 const ref=path.length?env.api.doc(env.db,'schools',env.schoolId,parent.name,path[0]):env.api.doc(env.api.collection(env.db,'schools',env.schoolId,parent.name));
 return {name:parent.name,id:ref.id};
}
const pathOf=ref=>env.api.doc(env.db,'schools',env.schoolId,ref.name,ref.id);
const snapshot=list=>({docs:list.map(({id,ref,data})=>({id,ref,data:()=>data}))});
const plain=s=>String(s??'').normalize('NFC').toLowerCase().replace(/\s+/g,' ').trim();
const time=d=>d.createdAt?.toMillis?.()??0;
const studentOf=(grade,id)=>env.classes.get(grade)?.students.find(s=>s.id===id);
const subjectsOf=(grade,name)=>(env.classes.get(grade)?.subjects??[]).filter(s=>s.name===name);

/** A V47 record as V46 stored it. Class, section and subject follow the student and subject of today. */
function v46Record(d){
 const {schoolId,subjectId,...rest}=d;
 if(schoolId!==env.schoolId)throw Error('Foreign assessment record');
 const grade=classNoFromName(d.className),student=studentOf(grade,d.studentId),subject=env.classes.get(grade)?.subjects.find(s=>s.id===subjectId);
 return {...rest,className:grade,academicYear:YEAR,...(student?{section:student.section}:{}),...(subject?{subject:subject.name}:{})};
}
const markKey=({data:d})=>[d.studentId,plain(d.subject),plain(d.unit),d.outcomeId??plain(d.topic),d.stage??''].join('\u0001');
/** A mark entered later but dated earlier is a correction: the replaced one no longer counts. */
export function withoutReplaced(list){
 const newest=new Map();
 for(const x of [...list].sort((a,b)=>time(b.data)-time(a.data))){
  const k=markKey(x),seen=newest.get(k)??[];
  if(!seen.some(y=>y.data.date<x.data.date))seen.push(x);
  newest.set(k,seen);
 }
 const kept=new Set([...newest.values()].flat());
 return list.filter(x=>kept.has(x));
}
async function readRecords(name,scope,confirmLarge=false){
 const id=JSON.stringify([name,scope]),old=reads.get(id);
 if(old&&Date.now()-old.at<KEEP_MS)return old.list;
 const {api,check}=env,own=env;
 const q=api.query(api.collection(env.db,'schools',env.schoolId,name),api.where('schoolId','==',env.schoolId),api.where('academicYear','==',YEAR),...Object.entries(scope).map(([k,v])=>api.where(k,'==',v)));
 const list=(async()=>{
  check();
  if(confirmLarge){
   const n=(await api.getCountFromServer(q)).data().count;check();
   if(n>=LARGE_READ&&!globalThis.confirm('सबै विद्यार्थीका '+n+' वटा मूल्याङ्कन अभिलेख पढिन्छन्। Firestore को दैनिक सीमा खर्च हुन्छ। अगाडि बढ्ने?'))throw Error('Reading cancelled');
  }
  const snap=await api.getDocsFromServer(q);check();if(env!==own)throw Error('School session changed');
  return snap.docs.map(d=>({id:d.id,ref:{name,id:d.id},data:v46Record(d.data())}));
 })();
 reads.set(id,{at:Date.now(),name,scope,list});
 list.catch(()=>reads.delete(id));
 return list;
}
async function cdcRecords(name,filters){
 const {studentId,subject,unit}=filters;
 if(!studentId&&Array.isArray(filters.className)){ // Everything of one class, to delete it.
  const grade=classNoFromName(filters.className[0]);await env.ensureClass(grade);
  return readRecords(name,{className:grade},true);
 }
 if(!studentId){ // School-wide coverage: Admin and Viewer only.
  await Promise.all(env.grades.map(g=>env.ensureClass(g)));
  return readRecords(name,{},true);
 }
 const grade=classNoFromName(filters.className),registered=subjectsOf(grade,subject);
 if(!registered.length)return [];
 const theme=unit??(readUnit||undefined),whole=!!readUnit&&theme===readUnit;
 const parts=await Promise.all(registered.map(s=>readRecords(name,{className:grade,subjectId:s.id,...(whole?{unit:theme}:{studentId})})));
 return parts.flat().filter(x=>x.data.studentId===studentId&&(unit===undefined||x.data.unit===unit));
}
/** Daily attendance in V46's shape (one record per day), for the chosen student only. */
async function attendanceRecords(filters){
 const grade=classNoFromName(filters.className),studentId=getById('cdcAssessmentDialog')?.querySelector('[data-cdc="student"]')?.value,student=studentOf(grade,studentId);
 if(!student)return [];
 const {api,check}=env,ref=api.collection(env.db,'schools',env.schoolId,'attendance');check();
 const [own,older]=await Promise.all([api.getDocsFromServer(api.query(ref,api.where('studentId','==',studentId))),api.getDocsFromServer(api.query(ref,api.where('className','in',annualLegacyClassNames(grade))))]);check();
 const day=(date,students)=>({academicYear:YEAR,className:grade,attendanceType:'daily',date,students}),today=nepalGregorianDate(),within=d=>d>='2026-04-14'&&d<'2027-04-14'&&d<=today;
 const list=own.docs.map(d=>d.data()).filter(d=>d.schoolId===env.schoolId&&d.class===grade&&typeof d.present==='boolean'&&within(d.date)).map(d=>day(d.date,[{studentId,status:d.present?'present':'absent'}]));
 for(const d of older.docs.map(x=>x.data()))if(d.schoolId===env.schoolId&&d.attendanceType==='daily'&&String(d.academicYear)===YEAR&&String(d.section??'')===student.section&&typeof d.date==='string'&&within(d.date))list.push(day(d.date,Array.isArray(d.students)?d.students:[]));
 return list.map((data,i)=>({id:String(i),data}));
}
export async function getDocsFromServer({name,filters}){
 if(!env)throw Error('School session changed');
 if(name==='students'||name==='classes'){
  await Promise.all(env.grades.map(g=>env.ensureClass(g)));
  return snapshot(env.grades.flatMap(g=>{const c=env.classes.get(g);return name==='students'?c.students.map(s=>({id:s.id,data:s})):c.subjects.map(s=>({id:s.id,data:{className:g,subject:s.name,active:s.active}}))}));
 }
 if(name==='attendance')return snapshot(await attendanceRecords(filters));
 if(!CDC.includes(name))throw Error('Unknown collection');
 return snapshot(withoutReplaced(await cdcRecords(name,filters)));
}
export const getDocs=getDocsFromServer;
export async function getDocFromServer(ref){
 if(ref.role){await env.verify();return {exists:()=>true,data:()=>currentUserRole}}
 const known=written.get(ref.id);
 if(known)return {exists:()=>true,data:()=>known};
 env.check();const s=await env.api.getDocFromServer(pathOf(ref));env.check();
 const data=s.exists()?v46Record(s.data()):undefined;
 return {exists:()=>!!data,data:()=>data};
}
const ORDINARY_FIELDS=['unit','unitEn','topic','topicAlt','date','level','method','evidence','feedback','stage'],BINARY_FIELDS=['unit','outcomeId','stage','date','indicators','usedTools'];
/** Adds one record in the shape the school's Rules accept. */
async function add(ref,data){
 env.check();
 const grade=classNoFromName(data.className),student=studentOf(grade,data.studentId),subject=subjectsOf(grade,data.subject)[0];
 if(!student)throw Error('Student unavailable');
 if(!subject){env.say('यो विषय कक्षा '+grade+' मा दर्ता छैन। पहिले Assessment Settings मा विषय थप्नुहोस्।');throw Error('Subject not registered')}
 const own={};for(const f of ref.name===BINARY?BINARY_FIELDS:ORDINARY_FIELDS)if(data[f]!==undefined&&data[f]!==null)own[f]=data[f];
 if(ref.name===ORDINARY)own.evidence??='';
 if(own.stage==='')delete own.stage;
 if(own.usedTools&&!own.usedTools.some(Boolean))delete own.usedTools;
 const record={schoolId:env.schoolId,studentId:student.id,className:grade,section:student.section,subjectId:subject.id,subject:subject.name,academicYear:YEAR,...own,createdBy:env.actor.uid};
 await env.api.setDoc(pathOf(ref),{...record,createdAt:env.api.serverTimestamp()});
 env.check();
 const now=Date.now(),kept=v46Record({...record,period:data.period,createdAt:{seconds:Math.floor(now/1000),nanoseconds:0,toMillis:()=>now}});
 written.set(ref.id,kept);
 // Pages already read show the new mark without reading everything again.
 for(const [id,r] of reads)if(r.name===ref.name&&Object.entries(r.scope).every(([k,v])=>record[k]===v)){
  const list=r.list.then(l=>[...l,{id:ref.id,ref,data:kept}]);reads.set(id,{...r,list});list.catch(()=>{});
 }
}
export const setDoc=(ref,data)=>add(ref,data);
const blank=v=>v===undefined||v===''||Array.isArray(v)&&v.every(x=>x==='');
const same=(a,b)=>{const text=o=>JSON.stringify(Object.entries(o??{}).filter(([k,v])=>!blank(v)&&!['createdAt','createdBy','period'].includes(k)).sort(([x],[y])=>x.localeCompare(y)));return text(a)===text(b)};
/** V46 changes a saved mark in place. Here the changed mark is added and takes over the same reference. */
export async function runTransaction(_,work){
 const changes=[],removed=[];
 await work({
  async get(ref){
   const shown=written.get(ref.id)??await shownRecord(ref);
   env.check();const s=await env.api.getDocFromServer(pathOf(ref));env.check();
   const live=s.exists()?v46Record(s.data()):undefined;
   return {exists:()=>!!live,data:()=>live&&same(live,shown)?shown:live};
  },
  update(ref,patch){changes.push([ref,patch])},
  delete(ref){removed.push(ref)}
 });
 if(removed.length)await removeRecords(removed);
 for(const [ref,patch] of changes){
  const old=written.get(ref.id)??await shownRecord(ref),next=doc({name:ref.name});
  await add(next,{...old,...patch});
  ref.id=next.id;written.set(next.id,{...old,...patch});
 }
}
/** Removes marks for good, together with the older marks they had replaced; those would otherwise show again. */
async function removeRecords(refs){
 const ids=new Map(refs.map(r=>[r.name+'/'+r.id,r]));
 for(const r of reads.values()){
  const all=await r.list.catch(()=>[]),shown=new Set(withoutReplaced(all)),keys=new Set(all.filter(x=>ids.has(r.name+'/'+x.id)).map(markKey));
  for(const x of all)if(!shown.has(x)&&keys.has(markKey(x)))ids.set(r.name+'/'+x.id,x.ref);
 }
 env.check();
 const batch=env.api.writeBatch(env.db);for(const ref of ids.values())batch.delete(pathOf(ref));
 await batch.commit();env.check();
 for(const ref of ids.values())written.delete(ref.id);
 for(const [id,r] of reads){const list=r.list.then(l=>l.filter(x=>!ids.has(r.name+'/'+x.id)));reads.set(id,{...r,list});list.catch(()=>{})}
}
async function shownRecord(ref){
 for(const r of reads.values())if(r.name===ref.name){const x=(await r.list.catch(()=>[])).find(y=>y.id===ref.id);if(x)return x.data}
 const s=await env.api.getDocFromServer(pathOf(ref));return s.exists()?v46Record(s.data()):undefined;
}
