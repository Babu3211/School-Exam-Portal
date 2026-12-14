// Diagnose only the unresolved Class 5 subject metadata; never read score fields.
import {createRequire} from 'node:module';
import {legacySettingsSubjectKey,legacySettingsClassValue} from '../preview-v46-mark-settings-migration.mjs';
const schoolId='300160003',source='exam-portal-smss-95016',target='smss-exam-portal-v47';
if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REPOSITORY!=='Babu3211/School-Exam-Portal'||process.env.GITHUB_REF!=='refs/heads/smss-v47-multischool-work'||process.env.GITHUB_WORKFLOW_REF!=='Babu3211/School-Exam-Portal/.github/workflows/v47-class5-unmatched-subject.yml@refs/heads/smss-v47-multischool-work'||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Exact diagnostic context required');
const req=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
const {initializeApp,cert,deleteApp}=req('firebase-admin/app'),{getFirestore}=req('firebase-admin/firestore');
const apps=[];
function connect(env,p){
 const raw=process.env[env];delete process.env[env];const key=JSON.parse(raw??'null');if(key?.type!=='service_account'||key.project_id!==p)throw Error('Wrong credential');
 const app=initializeApp({projectId:p,credential:cert(key)},p);apps.push(app);const db=getFirestore(app);if(db.projectId!==p)throw Error('Wrong project');return db;
}
const clean=v=>typeof v==='string'&&v.length<=120&&/^[\p{L}\p{M}\p{N}\s&(),.\/-]+$/u.test(v)?v:'[label requires private review]';
try{
 const sd=connect('SOURCE_KEY',source),td=connect('TARGET_KEY',target);
 const list=async(tx,q,cap,fields)=>{const s=await tx.get(q.limit(cap+1).select(...fields));if(s.size>cap)throw Error('Bound exceeded');return s.docs.map(d=>({id:d.id,...d.data()}))};
 const src=await sd.runTransaction(async tx=>{
  const schools=await list(tx,sd.collection('school_settings'),20,['iemisCode']);if(schools.filter(s=>String(s.iemisCode)===schoolId).length!==1)throw Error('Source school scope');
  const marks=await list(tx,sd.collection('marks'),800,['schoolId','className','subject','termKey','academicYear']);
  const settings=await list(tx,sd.collection('mark_settings'),150,['schoolId','classGroup','className','subject']);
  if([...marks,...settings].some(x=>x.schoolId!==undefined&&String(x.schoolId)!==schoolId))throw Error('Foreign source');
  return {marks,settings};
 },{readOnly:true});
 const dst=await td.runTransaction(async tx=>{
  const root=td.doc('schools/'+schoolId),school=await tx.get(root);if(!school.exists||school.data().id!==schoolId||school.data().active!==true)throw Error('Target school scope');
  const marks=await list(tx,root.collection('marks'),800,['schoolId']);
  const subjects=await list(tx,root.collection('subjects').where('class','==','5'),30,['schoolId','class','name','active']);
  const settings=await list(tx,root.collection('mark_settings').where('classId','==','5'),60,['schoolId','classId','subjectId','examId','active','components']);
  if([...marks,...subjects,...settings].some(x=>x.schoolId!==schoolId))throw Error('Foreign target');
  return {marks,subjects,settings};
 },{readOnly:true});
 const ids=new Set(dst.marks.map(x=>x.id)),missing=src.marks.filter(x=>!ids.has(x.id)),groups=new Map();
 // The owner-local 229-record catch-up left two explicitly known scopes.
 // Keep Class 4 out of the Class 5 alias proposal; never silently omit it.
 const class4=missing.filter(m=>legacySettingsClassValue(m.className)==='4');
 const class5=missing.filter(m=>legacySettingsClassValue(m.className)==='5');
 if(missing.length!==39||class4.length!==20||class5.length!==19||missing.some(m=>m.academicYear!=='2083'||m.termKey!=='first'))throw Error('Expected final 39-record scope changed; review needed');
 const class4Labels=new Map();
 for(const m of class4)class4Labels.set(clean(m.subject),(class4Labels.get(clean(m.subject))??0)+1);
 console.log('CLASS4 HELD METADATA: '+JSON.stringify({records:20,subjects:[...class4Labels].map(([label,count])=>({label,count})),term:'1st',writeAuthorized:false}));
 for(const m of class5){
  const k=JSON.stringify([m.subject,m.termKey]);groups.set(k,(groups.get(k)??0)+1);
 }
 const report=[...groups].map(([k,count])=>{
  const [subject,termKey]=JSON.parse(k),key=legacySettingsSubjectKey(subject,'5'),term={first:'1st',second:'2nd',third:'3rd',annual:'final'}[termKey]??null;
  const candidates=dst.subjects.filter(s=>key&&legacySettingsSubjectKey(s.name,'5')===key);
  const sourceSettings=src.settings.filter(s=>s.classGroup==='4-5'&&key&&legacySettingsSubjectKey(s.subject,'5')===key&&(!s.className||legacySettingsClassValue(s.className)==='5'));
  return {sourceLabel:clean(subject),term,records:count,aliasKey:key?clean(key):null,activeCandidates:candidates.filter(s=>s.active===true).map(s=>({label:clean(s.name),settings:dst.settings.filter(c=>c.subjectId===s.id&&c.examId===term&&c.active===true).length})),inactiveCandidates:candidates.filter(s=>s.active!==true).map(s=>clean(s.name)),sourceSettings:sourceSettings.map(s=>({label:clean(s.subject),classSpecific:!!s.className}))};
 });
 console.log('CLASS5 MISSING SUBJECT METADATA: '+JSON.stringify({sourceMarks:src.marks.length,targetMarks:dst.marks.length,missing:missing.length,class5Missing:class5.length,class4Held:class4.length,groups:report,registeredSubjects:dst.subjects.map(s=>({label:clean(s.name),active:s.active===true})),readOnly:true,writeAuthorized:false}));
 console.log('ZERO WRITES; NO STUDENT IDENTITIES, SCORES OR MARK VALUES READ OR LOGGED; SUBJECT LABEL REVIEW ONLY');
}catch(e){console.error('Subject diagnosis stopped: '+String(e?.code??'guard').replace(/[^A-Za-z0-9_-]/g,'').slice(0,60));process.exitCode=1}finally{for(const app of apps)await deleteApp(app)}
