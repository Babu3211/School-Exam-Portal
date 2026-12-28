// The importer's reader for V47: the same question and the same answer as V46's iemis-direct-saved-marks.js,
// but read from this school's own Main Mark Ledger. Only saved marks; never drafts, never a write.
import {verifySchoolSession} from './verified-school-session.mjs';
import {loadCompleteClassRoster} from './complete-class-roster.mjs';
import {isActiveEnrolledStudent} from './student-enrollment-status.mjs';
import {readRegisteredReportSubjects} from './configured-subject-scope.mjs';
import {configuredReportEnrollment} from './elective-roster-display.mjs';
import {electiveSlotForSubject,mayHaveSubjectList} from './elective-roster-review.mjs';
import {readUpperSubjectRoster} from './upper-subject-roster.mjs';
import {electiveManifestRef} from './elective-roster-manifest.mjs';
import {completeClassDraftId} from './complete-class-draft-document.mjs';
import {verifyReviewedClassSnapshot} from './spark-reviewed-class-save.mjs';
import {iemisDisplaySubject} from './iemis-ledger.js';
export const IEMIS_YEAR='2083';
const TERMS={first:'1st',second:'2nd',third:'3rd',final:'final'},NAMES={first:'First Term',second:'Second Term',third:'Third Term',final:'Final Term'};
const fail=m=>{throw Error(m)};
const REG=['studentIemisId','studentIemisNo','iemisStudentNo','iemisNumber','iemisNo','registrationNo','regdNo','regNo','studentIemisNumber'];
export const subjectKeyOf=(T,name)=>{const own=T.subjectKey(name),shown=T.subjectKey(iemisDisplaySubject(name,{codes:false}));return [own,shown]};
export function createSavedMarksReader({getWorkspace,T}){
 return async request=>{
  const class5=request?.mode==='class5';
  if(!class5&&request?.mode!=='marks')fail('असमर्थित Direct Sync फाराम।');
  const c=request.context,term=request.examTerm;
  if(!c||!Object.hasOwn(TERMS,term)||(class5?(term!=='final'||T.classKey(c.className)!=='5'||!/^Class 5 Final(?:\s*\/\s*(?:Final(?: Term)?|Annual|वार्षिक))?$/i.test(T.clean(c.term))):T.termKey(c.term)!==term)||!/^[0-9]{5,20}$/.test(c.schoolCode)||!/^(?:[1-9]|10)$/.test(T.classKey(c.className))||!Array.isArray(request.columns)||!request.columns.length||request.columns.length>150)fail('सही विद्यालय, शैक्षिक वर्ष, कक्षा 1–10 र Term आवश्यक छ।');
  if(T.clean(c.year)!==IEMIS_YEAR)fail('SMSS V47 मा शैक्षिक वर्ष '+IEMIS_YEAR+' का अङ्क मात्र छन्। अन्य वर्षका लागि Excel Download / Upload प्रयोग गर्नुहोस्।');
  const klass=T.classKey(c.className),primary=Number(klass)<=5,kinds=new Set(primary?['absent','count','full','obtained']:['absent','participation','practical','term','theory']);
  const w=getWorkspace(),{auth,db,api,actor}=w,sid=c.schoolCode,uid=auth?.currentUser?.uid;
  if(!uid||actor?.role!=='school_admin'||actor.active!==true||actor.uid!==uid)fail('सक्रिय SMSS Admin Login आवश्यक छ।');
  if(actor.schoolId!==sid)fail('SMSS School/Academic Year मिलेन।');
  const check=()=>{const now=getWorkspace();if(now.auth!==auth||auth.currentUser?.uid!==uid||now.session!==w.session)fail('Login परिवर्तन भयो। फेरि Fetch गर्नुहोस्।')};
  const doc=(...p)=>api.doc(db,'schools',sid,...p),data=async ref=>{check();const s=await api.getDocFromServer(ref);check();return s.exists()?s.data():null};
  const verify=async()=>{const m=await verifySchoolSession({schoolId:sid,uid,readDocument:path=>data(api.doc(db,...path.split('/')))});if(m.role!=='school_admin')fail('सक्रिय SMSS Admin Login आवश्यक छ।')};
  await verify();
  const wanted=new Map(),asked=new Map();
  for(const col of request.columns){
   if(typeof col?.subject!=='string'||typeof col?.label!=='string')fail('अमान्य विषय request');
   const key=T.subjectKey(col.subject),kind=T.componentKey(col.label);
   if(!key||!kinds.has(kind))fail('Unsupported component: '+col.label);
   if(!wanted.has(key)){wanted.set(key,new Set());asked.set(key,col.subject)}
   if(wanted.get(key).has(kind))fail('Duplicate requested component');
   wanted.get(key).add(kind);
  }
  if(primary)for(const set of wanted.values())if((set.has('obtained')||set.has('full'))&&!set.has('count'))fail('Learning Achievement count column आवश्यक छ।');
  const server={...api,getDocs:api.getDocsFromServer,getDoc:api.getDocFromServer};
  const [roster,registered,manifest]=await Promise.all([loadCompleteClassRoster({db,api:server,actor,schoolId:sid,classId:klass}),readRegisteredReportSubjects({db,api,schoolId:sid,classId:klass,assertCurrent:check}),data(doc('class_roster_manifests',klass))]);
  check();
  const subjects=new Map();
  for(const s of registered){
   if(s.active!==true)continue;
   const key=subjectKeyOf(T,s.name).find(k=>wanted.has(k));if(!key)continue;
   if(subjects.has(key))fail('Duplicate subject in class catalog');
   subjects.set(key,s);
  }
  const absent=[...wanted.keys()].filter(k=>!subjects.has(k));
  if(absent.length)fail('IEMIS को यो विषय SMSS को कक्षा '+klass+' मा भेटिएन: '+absent.map(k=>asked.get(k)).join(', '));
  const active=roster.students.filter(isActiveEnrolledStudent),section=T.key(c.section),all=section==='all',students=active.filter(s=>all||T.key(s.section)===section);
  if(!students.length)fail('सही कक्षा/Section का विद्यार्थी भेटिएनन्।');
  const identities=new Map(),regs=new Set(),symbols=new Set();
  for(const [i,s] of students.entries()){
   const ids=[...new Set(REG.map(k=>T.clean(s[k])).filter(Boolean))];if(ids.length>1)fail('Conflicting IEMIS student identifiers');
   const reg=ids[0]||'',symbol=T.clean(s.symbolNo||s.symbolNumber||s.examSymbolNo||''),name=T.clean(s.studentNameEnglish||s.nameEnglish||s.studentName||s.name);
   if(!name||!reg&&!symbol||reg&&regs.has(reg)||!reg&&symbols.has(symbol))fail('विद्यार्थीको IEMIS नम्बर खाली वा दोहोरिएको छ: '+(name||s.id));
   if(reg)regs.add(reg);else symbols.add(symbol);
   identities.set(s.id,[s.rollNo??i+1,name,reg,symbol]);
  }
  const names=list=>list.slice(0,3).map(id=>identities.get(id)[1]).join(', ')+(list.length>3?' …':'');
  // Classes with a Technical stream: who takes which subject.
  const lists=new Map(await Promise.all([...subjects.values()].filter(s=>mayHaveSubjectList(klass,s.name)).map(async s=>[s.id,await readUpperSubjectRoster({db,api,schoolId:sid,classId:klass,subjectId:s.id})])));check();
  let enrolled;try{enrolled=configuredReportEnrollment({schoolId:sid,classId:klass,students:active,subjects:[...subjects.values()],registeredSubjects:registered,upperRosters:lists})}catch{fail('Optional subject assignment पूरा छैन।')}
  const values=new Map(students.map(s=>[s.id,new Map()])),columns=[];
  await Promise.all([...subjects].map(async([key,subject])=>{
   const scope={schoolId:sid,classId:klass,subjectId:subject.id,examId:TERMS[term]},id=completeClassDraftId(scope),optional=['9','10'].includes(klass)&&(!!electiveSlotForSubject(subject.name)||!!lists.get(subject.id));
   const [settings,saved,elective]=await Promise.all([data(doc('mark_settings',id)),data(doc('spark_reviewed_class_saves',id)),optional?data(electiveManifestRef(api,db,sid,klass,subject.id)):undefined]);
   if(!saved||!settings)fail('Incomplete saved marks: '+subject.name+' — '+NAMES[term]+' का अङ्क Save हुन बाँकी छ।');
   const {entries}=verifyReviewedClassSnapshot({...scope,manifest,settings,saved,elective}),byId=new Map(entries.map(r=>[r.studentId,r])),takes=new Set(enrolled.get(subject.id)),want=wanted.get(key);
   const parts=new Map();for(const p of saved.components){const kind=T.componentKey(p.name);if(parts.has(kind))fail('Invalid original saved score');parts.set(kind,p)}
   const left=students.filter(s=>takes.has(s.id)&&!byId.has(s.id)).map(s=>s.id);
   if(left.length)fail('Incomplete saved marks: '+subject.name+' — अङ्क बाँकी: '+names(left));
   if(primary&&(!parts.has('count')||!parts.has('obtained')))fail('Saved learning achievement count/full/obtained mismatch');
   for(const s of students){
    const row=values.get(s.id),put=(kind,v)=>row.set(key+'::'+kind,v),r=takes.has(s.id)?byId.get(s.id):null;
    if(!r){for(const kind of want)put(kind,'N/A');continue}
    const got=kind=>r.values[parts.get(kind).key];
    if(primary){
     if(r.isAbsent&&!want.has('absent'))fail('IEMIS primary absence column unavailable');
     const count=r.isAbsent?parts.get('count').fullMarks:got('count');
     for(const kind of want)put(kind,kind==='absent'?(r.isAbsent?'TRUE':'FALSE'):kind==='count'?count:kind==='full'?count*4:r.isAbsent?'':got('obtained'));
     continue;
    }
    if(r.isAbsent&&!want.has('absent'))fail('IsAbsent column आवश्यक छ।');
    for(const kind of want){
     if(kind==='absent'){put(kind,r.isAbsent?'TRUE':'FALSE');continue}
     if(!parts.has(kind))fail('मूल component वा पूर्णाङ्क भेटिएन: '+subject.name);
     put(kind,r.isAbsent?'':got(kind));
    }
   }
   const label=kind=>({absent:'IsAbsent',count:'No. Of Learning Achievement',full:'Full Marks',obtained:'Obtained Learning Achievement'})[kind]??({participation:'Participation',practical:'Practical/Project',term:term==='final'?'Total of Term':NAMES[term]+' Examination',theory:'TH (Theory)'})[kind]+'('+parts.get(kind).fullMarks+')';
   columns.push(...[...want].map(kind=>({key,subject:iemisDisplaySubject(subject.name,{codes:false}),label:label(kind),cell:key+'::'+kind})));
  }));
  await verify();check();
  const order=[...wanted.keys()];columns.sort((a,b)=>order.indexOf(a.key)-order.indexOf(b.key));
  if(columns.some(col=>T.subjectKey(col.subject)!==col.key))for(const col of columns)if(T.subjectKey(col.subject)!==col.key)col.subject=asked.get(col.key);
  return {format:'SMSS-IEMIS-DIRECT-1',savedOnly:true,mode:class5?'class5':'marks',examTerm:term,grid:{context:{schoolCode:sid,year:IEMIS_YEAR,className:'Class '+klass,term:class5?c.term:NAMES[term],section:all?'All':T.clean(students[0].section)},
   columns:columns.map(({subject,label},i)=>({subject,label,index:i+4})),rows:[...identities].map(([id,row])=>[...row,...columns.map(col=>values.get(id).get(col.cell)??'')])}};
 };
}
