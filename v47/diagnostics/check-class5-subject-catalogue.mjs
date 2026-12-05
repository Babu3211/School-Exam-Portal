// Source catalogue and configuration only; no marks collection access.
import {createRequire} from 'node:module';
import {legacySettingsClassValue,legacySettingsSubjectKey} from '../preview-v46-mark-settings-migration.mjs';
const schoolId='300160003',source='exam-portal-smss-95016',target='smss-exam-portal-v47';
const label='Social Studies and Human Values Education';
if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REPOSITORY!=='Babu3211/School-Exam-Portal'||process.env.GITHUB_REF!=='refs/heads/smss-v47-multischool-work'||process.env.GITHUB_WORKFLOW_REF!=='Babu3211/School-Exam-Portal/.github/workflows/v47-class5-subject-catalogue.yml@refs/heads/smss-v47-multischool-work'||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Exact diagnostic context required');
const req=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
const {initializeApp,cert,deleteApp}=req('firebase-admin/app'),{getFirestore}=req('firebase-admin/firestore');
const apps=[];
function connect(env,p){
 const raw=process.env[env];delete process.env[env];const key=JSON.parse(raw??'null');if(key?.type!=='service_account'||key.project_id!==p)throw Error('Wrong credential');
 const app=initializeApp({projectId:p,credential:cert(key)},p);apps.push(app);const db=getFirestore(app);if(db.projectId!==p)throw Error('Wrong project');return db;
}
const clean=v=>typeof v==='string'&&v.length<=160&&/^[\p{L}\p{M}\p{N}\s&(),.\/-]+$/u.test(v)?v:'[label requires private review]';
const list=async(tx,q,cap,fields)=>{const snap=await tx.get(q.limit(cap+1).select(...fields));if(snap.size>cap)throw Error('Bound exceeded');return snap.docs.map(d=>d.data())};
const key=legacySettingsSubjectKey(label,'5');
try{
 const sd=connect('SOURCE_KEY',source),td=connect('TARGET_KEY',target);
 const src=await sd.runTransaction(async tx=>{
  const schools=await list(tx,sd.collection('school_settings'),20,['iemisCode']);if(schools.filter(s=>String(s.iemisCode)===schoolId).length!==1)throw Error('Source school scope');
  const classes=await list(tx,sd.collection('classes'),250,['schoolId','className','subject','creditHour','active']);
  const settings=await list(tx,sd.collection('mark_settings').where('classGroup','==','4-5'),100,['schoolId','className','subject','components','classGroup']);
  if([...classes,...settings].some(x=>x.schoolId!==undefined&&String(x.schoolId)!==schoolId))throw Error('Foreign source');
  return {classes:classes.filter(x=>legacySettingsClassValue(x.className)==='5'),settings:settings.filter(x=>!x.className||legacySettingsClassValue(x.className)==='5')};
 },{readOnly:true});
 const dst=await td.runTransaction(async tx=>{
  const root=td.doc('schools/'+schoolId),school=await tx.get(root);if(!school.exists||school.data().id!==schoolId||school.data().active!==true)throw Error('Target school scope');
  const subjects=await list(tx,root.collection('subjects').where('class','==','5'),30,['schoolId','class','name','creditHour','active']);
  if(subjects.some(s=>s.schoolId!==schoolId||s.class!=='5'))throw Error('Foreign target');
  return subjects;
 },{readOnly:true});
 const compact=(rows,name)=>[...new Set(rows.map(x=>JSON.stringify({label:clean(x[name]),creditHour:Number.isFinite(Number(x.creditHour))?Number(x.creditHour):null,active:x.active!==false})))].map(JSON.parse);
 const sourceCandidates=src.classes.filter(s=>legacySettingsSubjectKey(s.subject,'5')===key);
 const sourceSettings=src.settings.filter(s=>legacySettingsSubjectKey(s.subject,'5')===key);
 console.log('CLASS5 CATALOGUE EVIDENCE: '+JSON.stringify({sourceCatalogue:compact(src.classes,'subject'),targetCatalogue:compact(dst,'name'),sourceCandidates:compact(sourceCandidates,'subject'),sourceSettings:sourceSettings.map(s=>({label:clean(s.subject),classSpecific:!!s.className,components:Array.isArray(s.components)?s.components.map(c=>({name:clean(c.name),fullMarks:typeof c.fullMarks==='number'&&Number.isFinite(c.fullMarks)?c.fullMarks:null})):null})),readOnly:true,writeAuthorized:false}));
 console.log('ZERO WRITES; NO MARKS COLLECTION OR STUDENT DATA READ; NO AUTOMATIC SUBJECT ALIAS OR CREDIT ASSIGNMENT');
}catch(e){console.error('Catalogue diagnosis stopped: '+String(e?.code??'guard').replace(/[^A-Za-z0-9_-]/g,'').slice(0,60));process.exitCode=1}finally{for(const app of apps)await deleteApp(app)}
