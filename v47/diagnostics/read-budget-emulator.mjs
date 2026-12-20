// Emulator only: measures Firestore document reads/writes of the main V47 school
// workflows on a realistic class (100 students, 8 subjects), so the Spark free
// quota (50,000 reads / 20,000 writes per day, shared by ALL schools) can be planned.
// Billing rule: 1 read per document returned (an empty query or missing doc = 1),
// plus Security Rules get()/exists() lookups (estimated separately below).
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment} from '@firebase/rules-unit-testing';
import * as fs from 'firebase/firestore';
import {buildDisplayRosterCandidate} from '../display-roster-candidate.mjs';
import {iemisEntrySchema} from '../iemis-entry.js';
import {saveTeacherMarksToMainLedger} from '../teacher-direct-main-ledger-save.mjs';
import {loadSparkReviewedSaveReport,clearReportRosterCache} from '../spark-reviewed-save-report.mjs';
import {loadDisplayClassRoster} from '../draft-roster-source.mjs';
import {readElectiveSubjectRoster} from '../elective-roster-display.mjs';
import {discoverVerifiedSubjectExamSettings} from '../discover-subject-exam-settings.mjs';
import {verifyTeacherSubjectAssignment} from '../verified-teacher-subject-assignment.mjs';
import {publishClassOnlineResult} from '../online-result-publish.mjs';
import {openSealedSheet} from '../online-result-seal.mjs';
import {refreshElectiveRosterManifests} from '../elective-roster-manifest.mjs';
if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error('Local emulator required');
const rules=readFileSync(new URL('../firestore.rules',import.meta.url),'utf8');
const env=await initializeTestEnvironment({projectId:'demo-v47-read-budget',firestore:{rules}});
const schoolId='300160003',N=100,term='1st';
const first=['Aarav','Sita','Gita','Ram','Hari','Maya','Bal','Kiran','Asha','Nabin'],last=['Khanal','Shrestha','Rai','Thapa','Gurung','Karki','Adhikari','Tamang','Magar','Bhandari'];
const studentsOf=cls=>Array.from({length:N},(_,i)=>({id:'c'+cls+'s'+String(i+1).padStart(3,'0'),schoolId,class:cls,active:true,name:first[i%10]+' '+last[Math.floor(i/10)%10]+' '+(i+1)}));
const SUBJ8=[['Nepali',5],['English',5],['Mathematics',5],['Science and Technology',5],['Social Studies and Human Value Education',4],['Health Physical and Creative Arts',4],['Computer Science',2],['Sanskrit',2]];
// --- counting wrapper over the real Firestore web SDK -------------------------------
const meter={reads:0,writes:0,requests:0};
const reset=()=>{const r={...meter};meter.reads=meter.writes=meter.requests=0;return r};
const docsIn=s=>s&&typeof s.size==='number'?Math.max(1,s.size):1;
const api={...fs};
for(const k of ['getDoc','getDocFromServer','getDocs','getDocsFromServer'])api[k]=async(...a)=>{const s=await fs[k](...a);meter.requests++;meter.reads+=docsIn(s);return s};
api.getCountFromServer=async(...a)=>{const s=await fs.getCountFromServer(...a);meter.requests++;meter.reads+=Math.max(1,Math.ceil(s.data().count/1000));return s};
for(const k of ['setDoc','updateDoc','deleteDoc'])api[k]=async(...a)=>{const r=await fs[k](...a);meter.writes++;meter.requests++;return r};
api.writeBatch=db=>{const b=fs.writeBatch(db);let n=0;const w={set:(...a)=>{n++;b.set(...a);return w},update:(...a)=>{n++;b.update(...a);return w},delete:(...a)=>{n++;b.delete(...a);return w},commit:async()=>{const r=await b.commit();meter.writes+=n;meter.requests++;return r}};return w};
api.runTransaction=(db,fn,opt)=>fs.runTransaction(db,async tx=>{let n=0;const t={get:async r=>{const s=await tx.get(r);meter.requests++;meter.reads+=1;return s},set:(...a)=>{n++;tx.set(...a);return t},update:(...a)=>{n++;tx.update(...a);return t},delete:(...a)=>{n++;tx.delete(...a);return t}};const out=await fn(t);meter.writes+=n;return out},opt);
const results=[];
const measure=async(label,fn)=>{reset();const t=Date.now();const out=await fn();const m=reset();results.push({label,...m,ms:Date.now()-t});console.log(`MEASURE ${label}: reads=${m.reads} writes=${m.writes} requests=${m.requests}`);return out};
// --- seed ---------------------------------------------------------------------------
const p=(db,...x)=>fs.doc(db,'schools',schoolId,...x);
const adminDb=env.authenticatedContext('admin').firestore(),teacherDb=env.authenticatedContext('teacherA').firestore(),publicDb=env.unauthenticatedContext().firestore();
const admin={uid:'admin',schoolId,role:'school_admin',active:true},teacher={uid:'teacherA',schoolId,role:'teacher',active:true};
const aAuth={currentUser:{uid:'admin'}},tAuth={currentUser:{uid:'teacherA'}};
const classes={'8':{subjects:SUBJ8.map(([name,creditHour],i)=>({id:'c8sub'+i,name,creditHour}))}};
classes['10']={subjects:[['Nepali',4],['English',4],['Mathematics',5],['Science and Technology',5],['Social Studies',4],['Health Population and Environment',4],['Opt. I Mathematics',4],['Opt. I Accountancy',4],['Opt. II Computer Science',4],['Opt. II Environment Science',4]].map(([name,creditHour],i)=>({id:'c10sub'+i,name,creditHour}))};
await env.clearFirestore();
await env.withSecurityRulesDisabled(async c=>{
 const db=c.firestore(),set=(x,d)=>fs.setDoc(p(db,...x),d);
 await set([],{id:schoolId,active:true,name:'Budget School',nameEnglish:'Budget School',rosterManifestMode:'ready',sparkReviewedClassSavesEnabled:true,sparkAssignedTeacherInternalSaveEnabled:true,onlineResultPublishingEnabled:true,academicWriteFrozen:false});
 for(const [uid,role] of [['admin','school_admin'],['teacherA','teacher']])await set(['members',uid],{uid,schoolId,role,active:true});
 for(const [cls,{subjects}] of Object.entries(classes)){
  const students=studentsOf(cls);
  if(cls==='10')students.forEach((s,i)=>{s.optionalSubject1=i%3?'Opt. I Mathematics':'Opt. I Accountancy';s.optionalSubject2=i%2?'Opt. II Computer Science':'Opt. II Environment Science'});
  const batch=fs.writeBatch(db);
  for(const s of students){const {id,...rest}=s;batch.set(p(db,'students',id),rest)}
  await batch.commit();
  await set(['class_roster_manifests',cls],buildDisplayRosterCandidate({schoolId,classId:cls,students}));
  for(const sub of subjects){
   await set(['subjects',sub.id],{schoolId,class:cls,name:sub.name,active:true,creditHour:sub.creditHour});
   const comps=iemisEntrySchema(cls,'first',sub.name).filter(x=>!x.readonly).map(x=>({key:x.key,name:x.name,fullMarks:x.max}));
   const sid=cls+'_'+sub.id+'_'+term;
   await set(['mark_settings',sid],{id:sid,schoolId,classId:cls,subjectId:sub.id,examId:term,active:true,components:comps});
   await set(['teacher_assignments',schoolId+':teacherA:'+cls+':'+sub.id],{schoolId,uid:'teacherA',classId:cls,subjectId:sub.id,active:true});
   sub.components=comps;
  }
 }
});
let stage='measure';
try{
 const cls='8',subs=classes[cls].subjects,students=studentsOf(cls);
 const sub=subs[0];
 const serverApi={...api,getDoc:api.getDocFromServer,getDocs:api.getDocsFromServer};
 await measure('Teacher opens one subject (assignment, Settings, roster, elective check, ledger)',async()=>{
  await verifyTeacherSubjectAssignment({db:teacherDb,api:serverApi,actor:teacher,schoolId,classId:cls,subjectId:sub.id,revalidate:async()=>{}});
  await discoverVerifiedSubjectExamSettings({db:teacherDb,api:serverApi,schoolId,classId:cls,subjectId:sub.id,examId:term,revalidate:async()=>{}});
  const roster=await loadDisplayClassRoster({db:teacherDb,api:serverApi,actor:teacher,schoolId,classId:cls});
  await readElectiveSubjectRoster({db:teacherDb,api:serverApi,actor:teacher,schoolId,classId:cls,subjectId:sub.id,expectedStudentIds:roster.studentIds,assertCurrent:async()=>{}});
  await api.getDocFromServer(p(teacherDb,'spark_reviewed_class_saves',cls+'_'+sub.id+'_'+term)).catch(()=>{});
 });
 const save=(s,rev)=>saveTeacherMarksToMainLedger({db:teacherDb,api,auth:tAuth,actor:teacher,schoolId,classId:cls,subjectId:s.id,examId:term,loadedContext:{rosterVersion:1,components:s.components},
  drafts:students.map((st,i)=>({studentId:st.id,values:Object.fromEntries(s.components.map(c=>[c.key,Math.round(c.fullMarks*(0.55+((i*7)%40)/100))]))})),expectedSaveRevision:rev});
 await measure('Teacher first Save of one subject (100 students)',()=>save(sub,0));
 await measure('Teacher correction Save of the same subject',()=>save(sub,1));
 for(const s of subs.slice(1))await save(s,0);
 reset();
 clearReportRosterCache();
 const report=await measure('Grade Ledger / Grade Sheet report of one class (8 subjects)',()=>loadSparkReviewedSaveReport({configuredMarks:false,configuredGrade:true,db:adminDb,api,auth:aAuth,actor:admin,schoolId,classNo:cls,term,assertCurrent:()=>{},onProgress:()=>{}}));
 await measure('Mark Ledger report of one class',()=>loadSparkReviewedSaveReport({configuredMarks:true,configuredGrade:false,db:adminDb,api,auth:aAuth,actor:admin,schoolId,classNo:cls,term,assertCurrent:()=>{},onProgress:()=>{}}));
 await measure('Mark Ledger report again within 5 minutes (roster cache)',()=>loadSparkReviewedSaveReport({configuredMarks:true,configuredGrade:false,db:adminDb,api,auth:aAuth,actor:admin,schoolId,classNo:cls,term,assertCurrent:()=>{},onProgress:()=>{}}));
 const pub=await measure('Online Result publish of one class (100 sheets)',()=>publishClassOnlineResult({db:adminDb,api,auth:aAuth,actor:admin,schoolId,year:'2083',report,expiresAt:new Date(Date.now()+30*864e5)}));
 const cat=(await fs.getDoc(p(publicDb,'released_exam_catalog','current'))).data();
 const code=(await fs.getDoc(p(adminDb,'result_codes',cls))).data().codes[students[0].id];
 const read=async(sid,col,id)=>{const s=await api.getDoc(fs.doc(publicDb,'schools',sid,col,id));return s.exists()?s.data():null};
 await measure('Parent opens one Online Result (catalog + sheet)',async()=>{await api.getDoc(p(publicDb,'released_exam_catalog','current'));await openSealedSheet(cat.exams[0],code,read)});
 await measure('Admin refreshes Class 10 elective rosters (100 students)',()=>refreshElectiveRosterManifests({db:adminDb,api,auth:aAuth,actor:admin,schoolId,classId:'10'}));
 console.log('published',pub.published);
}catch(e){console.error('FAILED STAGE:',stage,e);process.exitCode=1}
finally{await env.cleanup()}
console.log('\nREAD BUDGET (client document reads; Rules lookups add ~2 per request):');
for(const r of results)console.log(`| ${r.label} | ${r.reads} | ~${r.reads+2*r.requests} | ${r.writes} |`);
