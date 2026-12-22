// READ-ONLY Teacher readiness for one school. Counts, class numbers and subject
// names only: never teacher names, emails, UIDs, students or marks.
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const schoolId='300160003',projectId='smss-exam-portal-v47';
if(process.env.GITHUB_ACTIONS!=='true'||process.env.FIRESTORE_EMULATOR_HOST)throw Error('Execution scope');
const req=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
const {cert,initializeApp,deleteApp}=req('firebase-admin/app'),{getFirestore}=req('firebase-admin/firestore'),{getAuth}=req('firebase-admin/auth');
const key=JSON.parse(readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS,'utf8'));
if(key.project_id!==projectId)throw Error('V47 credential required');
const app=initializeApp({projectId,credential:cert(key)},'teacher-readiness');
try{
 const school=getFirestore(app).collection('schools').doc(schoolId);
 const s=(await school.get()).data()||{};
 console.log('SCHOOL FLAGS: active='+s.active+' rosters='+s.rosterManifestMode+' adminSave='+s.sparkReviewedClassSavesEnabled+' teacherSave='+s.sparkAssignedTeacherInternalSaveEnabled+' frozen='+(s.academicWriteFrozen===true));
 const members=(await school.collection('members').limit(500).get()).docs.map(d=>({uid:d.id,...d.data()}));
 const teachers=members.filter(m=>m.role==='teacher'&&m.active===true);
 let authOk=0,authDisabled=0,authMissing=0;
 for(const t of teachers){try{const u=await getAuth(app).getUser(t.uid);u.disabled?authDisabled++:authOk++}catch{authMissing++}}
 console.log('TEACHERS: active members '+teachers.length+' | sign-in ready '+authOk+' | disabled '+authDisabled+' | no account '+authMissing);
 const roles={};for(const m of members)roles[m.role+(m.active===true?'':' (inactive)')]=(roles[m.role+(m.active===true?'':' (inactive)')]||0)+1;console.log('ALL MEMBER ROLES: '+JSON.stringify(roles));
 const asg=(await school.collection('teacher_assignments').limit(2000).get()).docs.map(d=>d.data());
 const active=asg.filter(a=>a.active===true&&a.schoolId===schoolId);
 const tUids=new Set(teachers.map(t=>t.uid));
 const subjects=new Map((await school.collection('subjects').limit(600).get()).docs.map(d=>[d.id,d.data()]));
 const settings=new Set((await school.collection('mark_settings').limit(3000).get()).docs.map(d=>d.id));
 const manifests=new Set((await school.collection('class_roster_manifests').limit(50).get()).docs.map(d=>d.id));
 const marks=active.filter(a=>a.subjectId!=='attendance');
 console.log('ASSIGNMENTS: active '+active.length+' (marks '+marks.length+', attendance '+(active.length-marks.length)+') | teachers with any assignment '+new Set(active.map(a=>a.uid)).size+' of '+teachers.length+' | assignments to non-teacher or inactive member '+active.filter(a=>!tUids.has(a.uid)).length);
 const bad=[],ok={};
 for(const a of marks){
  const sub=subjects.get(a.subjectId);
  const tag='Class '+a.classId+' | '+(sub?.name||'(subject missing)');
  if(!sub||sub.active!==true||String(sub.class)!==String(a.classId)){bad.push(tag+' | subject inactive/missing/mismatch');continue}
  if(!manifests.has(String(a.classId))){bad.push(tag+' | no class roster');continue}
  const miss=['1st','2nd','final'].filter(t=>!settings.has(a.classId+'_'+a.subjectId+'_'+t));
  if(miss.length)bad.push(tag+' | missing settings '+miss.join(','));else ok[a.classId]=(ok[a.classId]||0)+1;
 }
 console.log('READY MARK ASSIGNMENTS (subject+roster+all 3 settings): '+(marks.length-bad.length)+' of '+marks.length+' | by class '+JSON.stringify(ok));
 const classes=[...new Set([...subjects.values()].filter(x=>x.active===true).map(x=>String(x.class)))].sort((a,b)=>a-b);
 for(const c of classes){const subs=[...subjects.entries()].filter(([,x])=>x.active===true&&String(x.class)===c);const un=subs.filter(([id])=>!marks.some(a=>String(a.classId)===c&&a.subjectId===id));console.log('Class '+c+': subjects '+subs.length+', no Teacher assigned '+un.length+(un.length?' ('+un.map(([,x])=>x.name).join(', ')+')':''))}
 for(const b of bad)console.log('  NOT READY: '+b);
 console.log('ONLINE RESULT: publishing flag='+(s.onlineResultPublishingEnabled===true)+' | result_codes docs '+(await school.collection('result_codes').count().get()).data().count+' | released sheets '+(await school.collection('released_sheets').count().get()).data().count);
 const cat=(await school.collection('released_exam_catalog').doc('current').get()).data();console.log('RELEASED CATALOG: '+(cat?('active='+cat.active+' exams '+(Array.isArray(cat.exams)?cat.exams.length:Object.keys(cat.exams||{}).length)):'none'));
 const saves=await school.collection('spark_reviewed_class_saves').count().get();console.log('MAIN LEDGER SAVED SUBJECT-TERMS: '+saves.data().count);
 {const dom={},prov={};let n=0,tok;do{const r=await getAuth(app).listUsers(1000,tok);for(const u of r.users){n++;const d=(u.email||'(no email)').split('@')[1]||'(no email)';dom[d]=(dom[d]||0)+1;for(const p of u.providerData)prov[p.providerId]=(prov[p.providerId]||0)+1;if(!u.email)prov['no-email']=(prov['no-email']||0)+1;if(u.email&&!u.emailVerified)prov['email-not-verified']=(prov['email-not-verified']||0)+1}tok=r.pageToken}while(tok);
 console.log('AUTH USERS: '+n+' | email domains '+JSON.stringify(dom)+' | providers '+JSON.stringify(prov));}
 {// Mark entry progress by class and term: counts only.
  const saved=new Set((await school.collection('spark_reviewed_class_saves').select().limit(3000).get()).docs.map(d=>d.id));
  const missingNames=[];
  for(const c of classes){const subs=[...subjects.entries()].filter(([,x])=>x.active===true&&String(x.class)===c);
   const cell=t=>{const set=subs.filter(([id])=>settings.has(c+'_'+id+'_'+t)).length,done=subs.filter(([id])=>saved.has(c+'_'+id+'_'+t)).length;return t+' settings '+set+'/'+subs.length+' marks saved '+done+'/'+subs.length};
   console.log('PROGRESS Class '+c+': '+['1st','2nd','final'].map(cell).join(' | '));
   for(const [id,x] of subs){const m=['1st','2nd','final'].filter(t=>!settings.has(c+'_'+id+'_'+t));if(m.length)missingNames.push('Class '+c+' | '+x.name+' | '+m.join(','))}}
  for(const m of missingNames)console.log('SETTING MISSING: '+m);
  const students=(await school.collection('students').where('active','==',true).select('class','nameEnglish','name','rollNo').limit(3000).get()).docs.map(d=>d.data());
  const latin=v=>/[A-Za-z]{2}/.test(String(v||''));
  console.log('STUDENTS: active '+students.length+' | no English name '+students.filter(x=>!latin(x.nameEnglish)&&!latin(x.name)).length+' | no roll '+students.filter(x=>x.rollNo===undefined||x.rollNo===null||x.rollNo==='').length);
  const b=(await school.collection('login_branding').doc('main').get()).data();console.log('BRANDING: saved='+!!b+' logo='+!!b?.logo+' banner='+!!b?.banner);
  for(const n of ['attendance','staff','salary_books','accounts_books','certificates','exams'])console.log('COUNT '+n+': '+(await school.collection(n).count().get()).data().count);
 }
 {// Migrated V46 marks: coverage only (counts), never a name or a mark.
  const all=(await school.collection('marks').select('class','term','subjectId','studentId','iemisFullMarks','iemisScores','examId').limit(9000).get()).docs.map(d=>d.data());
  const roster={};for(const d of (await school.collection('students').where('active','==',true).select('class').limit(3000).get()).docs)(roster[String(d.data().class)]??=new Set()).add(d.id);
  console.log('LEGACY MARKS: total '+all.length+' | terms '+JSON.stringify(all.reduce((o,x)=>(o[x.term]=(o[x.term]||0)+1,o),{}))+' | without subjectId '+all.filter(x=>!x.subjectId).length+' | subject not in catalogue '+all.filter(x=>x.subjectId&&!subjects.has(x.subjectId)).length+' | not an active student '+all.filter(x=>!roster[String(x.class)]?.has(x.studentId)).length);
  for(const c of classes){const subs=[...subjects.entries()].filter(([,x])=>x.active===true&&String(x.class)===c),n=roster[c]?.size||0;
   for(const t of ['1st','2nd','final']){const have=subs.map(([id])=>new Set(all.filter(x=>String(x.class)===c&&x.term===t&&x.subjectId===id&&roster[c]?.has(x.studentId)).map(x=>x.studentId)).size);if(!have.some(Boolean))continue;
    console.log('LEGACY Class '+c+' '+t+': students '+n+' | subjects complete '+have.filter(x=>n&&x===n).length+' partly '+have.filter(x=>x>0&&x<n).length+' none '+have.filter(x=>x===0).length+' of '+subs.length)}}
 }
 {// Drafts waiting anywhere: counts only.
  let docs=0,notInLedger=0;const ledger=new Set((await school.collection('spark_reviewed_class_saves').select().limit(3000).get()).docs.map(d=>d.id));
  const legacy=(await school.collection('marks').select('class','term','subjectId').limit(9000).get()).docs.map(d=>d.data()),hist=new Set(legacy.map(x=>x.class+'_'+x.subjectId+'_'+x.term));
  let noMarksAnywhere=0;for(const u of await school.collection('teacher_mark_drafts').listDocuments())for(const d of await u.collection('class_drafts').listDocuments()){docs++;if(!ledger.has(d.id)){notInLedger++;if(!hist.has(d.id))noMarksAnywhere++}}
  console.log('TEACHER DRAFTS: '+docs+' | not in Main Ledger '+notInLedger+' | with no marks anywhere '+noMarksAnywhere);
  console.log('ADMIN DRAFTS: '+(await school.collection('class_mark_drafts').count().get()).data().count);
  console.log('SALARY YEARS: '+(await school.collection('salary_books').count().get()).data().count+' | ACCOUNT YEARS: '+(await school.collection('account_books').count().get()).data().count);
 }
 console.log('READ-ONLY: nothing was written.');
}finally{await deleteApp(app)}
