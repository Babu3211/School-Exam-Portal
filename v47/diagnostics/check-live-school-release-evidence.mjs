// Bounded read-only release evidence for the previously approved migration school.
// Never print UIDs, emails, names, selection values or credentials. No write SDK calls.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {isActiveEnrolledStudent} from '../student-enrollment-status.mjs';
import {validateConfiguredMarkComponents} from '../configured-mark-preflight.mjs';
const schoolId='300160003',projectId='smss-exam-portal-v47';
const roles=['school_admin','teacher','viewer'];
const classes=['ECD','LKG','UKG',...Array.from({length:12},(_,i)=>String(i+1))];
const terms=['1st','2nd','3rd','final','weekly','monthly'];
function summarize(members,users,missing){
 const report={members:members.length,active:{school_admin:0,teacher:0,viewer:0},inactive:0,invalid:0,enabledAuthByRole:{school_admin:0,teacher:0,viewer:0},activeMissingAuth:0,activeDisabledAuth:0,authUnaccounted:0};
 const map=new Map(users.map(u=>[u.uid,u])),absent=new Set(missing.map(x=>x.uid));
 for(const {id,data:m} of members){
  if(m.uid!==id||m.schoolId!==schoolId||!roles.includes(m.role)||typeof m.active!=='boolean'){report.invalid++;continue}
  if(!m.active){report.inactive++;continue}
  report.active[m.role]++;
  if(map.has(id)){if(map.get(id).disabled)report.activeDisabledAuth++;else report.enabledAuthByRole[m.role]++}
  else if(absent.has(id))report.activeMissingAuth++;else report.authUnaccounted++;
 }
 return report;
}
function rosterReport(students,manifest,cls){
 const active=students.filter(s=>isActiveEnrolledStudent(s.data));
 if(students.some(s=>s.data.schoolId!==schoolId||s.data.class!==cls))throw Error('Student scope');
 const ids=active.map(s=>s.id).sort();
 const valid=manifest?.schoolId===schoolId&&manifest.classId===cls&&Number.isSafeInteger(manifest.version)&&manifest.version>=1&&Array.isArray(manifest.ids)&&manifest.ids.length===ids.length&&[...manifest.ids].sort().every((id,i)=>id===ids[i]);
 return {records:students.length,active:active.length,inactive:students.length-active.length,manifestPresent:!!manifest,exactManifest:!!valid,version:valid?manifest.version:null};
}
// Counts only: active catalogue subjects are a coverage denominator, not
// a fixed curriculum or a declaration that every term is required.
function settingsReport(subjects,settings){
 const catalog=new Map(),buckets=new Map(),coverage=Object.fromEntries(classes.map(cls=>[cls,{activeSubjects:0,terms:Object.fromEntries(terms.map(term=>[term,{valid:0,missing:0,duplicate:0,invalid:0}]))}]));
 const report={subjectRecords:subjects.length,settingRecords:settings.length,invalidSubjectRecords:0,unscopedSettings:0,orphanSettings:0,coverage};
 for(const {id,data:s} of subjects){
  if(s.schoolId!==schoolId||!classes.includes(s.class)||typeof id!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(id)||catalog.has(id)||s.active!==true){report.invalidSubjectRecords++;continue}
  catalog.set(id,s.class);coverage[s.class].activeSubjects++;
 }
 for(const {id,data:s} of settings){
  if(s.schoolId!==schoolId||!classes.includes(s.classId)||!terms.includes(s.examId)||typeof s.subjectId!=='string'||s.active!==true){report.unscopedSettings++;continue}
  if(catalog.get(s.subjectId)!==s.classId){report.orphanSettings++;continue}
  const key=JSON.stringify([s.classId,s.subjectId,s.examId]),list=buckets.get(key)??[];
  let valid=false;
  try{if(id!==s.id||typeof id!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(id))throw Error('Identity');validateConfiguredMarkComponents(s,{schoolId,classId:s.classId,subjectId:s.subjectId,examId:s.examId});valid=true}catch{}
  list.push(valid);buckets.set(key,list);
 }
 for(const [id,cls] of catalog)for(const term of terms){
  const list=buckets.get(JSON.stringify([cls,id,term]))??[];
  const category=list.length===0?'missing':list.length>1?'duplicate':list[0]?'valid':'invalid';
  coverage[cls].terms[term][category]++;
 }
 return report;
}
// Exact Class 3 First Term source inventory, aggregate only; no pupil
// names, IDs, grades or marks values leave the existing trusted runner.
function gradeSourceCounts({students,subjects,settings,reviewed,drafts,marks}){
 const cls='3',term='1st';
 const ids=new Set(students.filter(s=>isActiveEnrolledStudent(s.data)).map(s=>s.id));
 const active=new Set(subjects.filter(s=>s.data.active===true).map(s=>s.id));
 if(!ids.size||ids.size>100||!active.size||active.size>30)throw Error('Class 3 report audit bounds');
 const configured=new Set(settings.filter(s=>s.data.classId===cls&&s.data.examId===term&&s.data.active===true&&active.has(s.data.subjectId)).map(s=>s.data.subjectId));
 const keys=new Set([...configured].map(id=>cls+'_'+id+'_'+term));
 const count=rows=>rows.filter(s=>keys.has(s.id)&&s.data.schoolId===schoolId&&s.data.classId===cls&&s.data.examId===term&&configured.has(s.data.subjectId)).length;
 const exams=new Map();let outside=0,duplicates=0;
 for(const {data:m} of marks){
  if(m.schoolId!==schoolId||m.class!==cls||m.term!==term)throw Error('Class 3 marks scope');
  if(!ids.has(m.studentId)||!active.has(m.subjectId)){outside++;continue;}
  const exam=typeof m.examId==='string'?m.examId:'';
  if(!exams.has(exam))exams.set(exam,new Map());
  const pairs=exams.get(exam),key=JSON.stringify([m.studentId,m.subjectId]);
  if(pairs.has(key))duplicates++;
  pairs.set(key,m.subjectId);
 }
 const history=[...exams.values()].map(pairs=>({registeredPairs:pairs.size,configuredPairs:[...pairs.values()].filter(s=>configured.has(s)).length}));
 const bySubject=subjects.filter(s=>active.has(s.id)).map(s=>({subject:typeof s.data.name==='string'&&s.data.name.length<=100&&!/[\u0000-\u001f\u007f]/.test(s.data.name)?s.data.name:'[unverified label]',configured:configured.has(s.id),expected:ids.size,historicalPairsByExam:[...exams.values()].map(pairs=>[...pairs.values()].filter(id=>id===s.id).length)}));
 return {classId:cls,term,students:ids.size,activeSubjects:active.size,configuredSubjects:configured.size,expectedConfiguredPairs:ids.size*configured.size,expectedRegisteredPairs:ids.size*active.size,currentReviewedSaves:count(reviewed),currentDrafts:count(drafts),historicalRecords:marks.length,historicalExamGroups:history,bySubject,outsidePairs:outside,duplicatePairs:duplicates,publicationAuthorized:false};
}
if(process.argv[2]==='--self-test'){
 const m=[{id:'a',data:{uid:'a',schoolId,role:'viewer',active:true}},{id:'b',data:{uid:'b',schoolId,role:'teacher',active:true}},{id:'c',data:{uid:'c',schoolId,role:'school_admin',active:true}}];
 const r=summarize(m,[{uid:'a',disabled:false},{uid:'b',disabled:true}],[{uid:'c'}]);
 assert.equal(r.enabledAuthByRole.viewer,1);assert.equal(r.activeMissingAuth,1);assert.equal(r.activeDisabledAuth,1);
 const students=[{id:'a',data:{schoolId,class:'9',active:true}}];
 assert.equal(rosterReport(students,{schoolId,classId:'9',version:1,ids:['a']},'9').exactManifest,true);
 assert.equal(rosterReport(students,{schoolId,classId:'9',version:1,ids:['b']},'9').exactManifest,false);
 const subjects=[{id:'a',data:{schoolId,class:'ECD',active:true}},{id:'b',data:{schoolId,class:'11',active:true}},{id:'c',data:{schoolId,class:'12',active:true}}];
 const setting=(id,subjectId,classId,examId,fullMarks=50)=>({id,data:{id,schoolId,classId,subjectId,examId,active:true,components:[{key:'theory',name:'Theory',fullMarks}]}});
 const settings=settingsReport(subjects,[setting('a1','a','ECD','1st'),setting('b1','b','11','final'),setting('b2','b','11','final'),setting('c1','c','12','final',0),setting('orphan','unknown','12','2nd')]);
 assert.equal(settings.coverage.ECD.terms['1st'].valid,1);
 assert.equal(settings.coverage.ECD.terms.final.missing,1);
 assert.equal(settings.coverage['11'].terms.final.duplicate,1);
 assert.equal(settings.coverage['12'].terms.final.invalid,1);
 assert.equal(settings.orphanSettings,1);
 assert.equal(settings.coverage['10'].activeSubjects,0);
 assert.equal(rosterReport([{id:'a',data:{schoolId,class:'12'}}],{schoolId,classId:'12',version:1,ids:['a']},'12').exactManifest,true);
 assert.throws(()=>rosterReport([{id:'a',data:{schoolId:'999999999',class:'9'}}],null,'9'),/Student scope/);
 const inv=gradeSourceCounts({students:[{id:'s',data:{schoolId,class:'3',active:true}}],subjects:[{id:'math',data:{active:true}},{id:'science',data:{active:true}}],settings:[setting('3_math_1st','math','3','1st')],reviewed:[],drafts:[],marks:[{data:{schoolId,class:'3',term:'1st',examId:'first',studentId:'s',subjectId:'math'}}]});
 assert.equal(inv.expectedConfiguredPairs,1);assert.equal(inv.expectedRegisteredPairs,2);assert.equal(inv.currentReviewedSaves,0);assert.deepEqual(inv.historicalExamGroups,[{registeredPairs:1,configuredPairs:1}]);
 console.log('PASS read-only member/Auth, all supported class roster and configured subject/term coverage guards');
}else{
 if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REPOSITORY!=='Babu3211/School-Exam-Portal'||process.env.GITHUB_REF!=='refs/heads/smss-v47-multischool-work'||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Execution scope');
 const req=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
 const {cert,initializeApp,deleteApp}=req('firebase-admin/app'),{getFirestore}=req('firebase-admin/firestore'),{getAuth}=req('firebase-admin/auth');
 const key=JSON.parse(readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS,'utf8'));
 if(key.project_id!==projectId||key.type!=='service_account')throw Error('Dedicated V47 credential required');
 const app=initializeApp({projectId,credential:cert(key)},'v47-release-evidence');
 try{
  const db=getFirestore(app),school=db.collection('schools').doc(schoolId),registry=await school.get(),data=registry.data();
  if(!registry.exists||data?.id!==schoolId||data.active!==true)throw Error('School scope');
  // Separate internal-ledger readiness from official publication.
  const internal={schoolId,active:data.active===true,ready:data.rosterManifestMode==='ready',freezeClear:data.academicWriteFrozen===undefined||data.academicWriteFrozen===false,adminEnabled:data.sparkReviewedClassSavesEnabled===true,teacherDisabled:data.sparkAssignedTeacherInternalSaveEnabled!==true /* Rules and app enable Teacher Save only on exact true; missing/null/false = disabled */};
  console.log('INTERNAL SAVE STATUS: '+JSON.stringify(internal));
  const rows=snap=>snap.docs.map(d=>({id:d.id,data:d.data()}));
  const members=rows(await school.collection('members').limit(101).get());
  if(members.length>100||members.some(m=>!m.id||m.id.length>128))throw Error('Member read cap or identity');
  const result=members.length?await getAuth(app).getUsers(members.map(m=>({uid:m.id}))):{users:[],notFound:[]};
  console.log('MEMBER AUTH COVERAGE: '+JSON.stringify(summarize(members,result.users,result.notFound)));
  console.log('ROSTER MODE: '+(['legacy','ready','locked'].includes(data.rosterManifestMode)?data.rosterManifestMode:data.rosterManifestMode===undefined?'legacy':'other'));
  // A single bounded, projected school-only roster read; no personal names or marks.
  const students=rows(await school.collection('students').select('schoolId','class','active').limit(2001).get());
  if(students.length>2000||students.some(s=>s.data.schoolId!==schoolId||!classes.includes(s.data.class)))throw Error('School roster audit cap or scope');
  for(const cls of classes){
   const manifest=await school.collection('class_roster_manifests').doc(cls).get();
   console.log('COMPACT ROSTER CLASS '+cls+': '+JSON.stringify(rosterReport(students.filter(s=>s.data.class===cls),manifest.data(),cls)));
  }
  const subjects=rows(await school.collection('subjects').where('active','==',true).select('schoolId','class','active','name').limit(501).get());
  const settings=rows(await school.collection('mark_settings').where('active','==',true).select('id','schoolId','classId','subjectId','examId','active','components').limit(3001).get());
  if(subjects.length>500||settings.length>3000)throw Error('Settings audit read cap');
  const evidence=settingsReport(subjects,settings);
  console.log('SETTINGS COVERAGE (configured scopes only, not required curriculum): '+JSON.stringify(evidence));
  // Separate non-authorizing diagnosis. Failure must never be mistaken for
  // missing marks, nor interfere with the existing release evidence contract.
  try{
   const classSubjects=subjects.filter(s=>s.data.class==='3');
   const currentSettings=settings.filter(s=>s.data.classId==='3'&&s.data.examId==='1st');
   const read=async collection=>rows(await school.collection(collection).where('classId','==','3').where('examId','==','1st').select('schoolId','classId','subjectId','examId').limit(31).get());
   const [reviewed,drafts,marks]=await Promise.all([read('spark_reviewed_class_saves'),read('class_mark_drafts'),school.collection('marks').where('class','==','3').where('term','==','1st').select('schoolId','class','term','examId','studentId','subjectId').limit(301).get().then(rows)]);
   if(reviewed.length>30||drafts.length>30||marks.length>300)throw Error('Class 3 audit read cap');
   console.log('CLASS3 FIRST TERM GRADE SOURCE COUNTS: '+JSON.stringify(gradeSourceCounts({students:students.filter(s=>s.data.class==='3'),subjects:classSubjects,settings:currentSettings,reviewed,drafts,marks})));
  }catch(e){console.log('CLASS3 FIRST TERM GRADE SOURCE COUNTS: unavailable ('+String(e?.code??'guard').replace(/[^A-Za-z0-9_-]/g,'').slice(0,40)+')');}
  console.log('AUDIT COMPLETE: target school only; no writes; quota, source account restoration and real sign-in not certified');
 }catch(e){console.error('Read-only release evidence blocked: '+String(e?.code??'guard').replace(/[^A-Za-z0-9_-]/g,'').slice(0,60));process.exitCode=1}
 finally{await deleteApp(app)}
}
