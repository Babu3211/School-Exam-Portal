// Targeted source catalogue lineage and denominator review. No score values logged.
import {createRequire} from 'node:module';
import {iemisComponentKey} from '../iemis-ledger.js';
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
const list=async(tx,q,cap,fields)=>{const snap=await tx.get(q.limit(cap+1).select(...fields));if(snap.size>cap)throw Error('Bound exceeded');return snap.docs.map(d=>({...d.data(),documentId:d.id}))};
const key=legacySettingsSubjectKey(label,'5');
try{
 const sd=connect('SOURCE_KEY',source),td=connect('TARGET_KEY',target);
 const src=await sd.runTransaction(async tx=>{
  const schools=await list(tx,sd.collection('school_settings'),20,['iemisCode']);if(schools.filter(s=>String(s.iemisCode)===schoolId).length!==1)throw Error('Source school scope');
  const classes=await list(tx,sd.collection('classes'),250,['schoolId','className','subject','creditHour','active']);
  const settings=await list(tx,sd.collection('mark_settings').where('classGroup','==','4-5'),100,['schoolId','className','subject','components','classGroup']);
  if([...classes,...settings].some(x=>x.schoolId!==undefined&&String(x.schoolId)!==schoolId))throw Error('Foreign source');
  const history=await list(tx,sd.collection('marks').where('subject','==',label),150,['schoolId','className','subject','termKey','academicYear','assessmentType','scores','isAbsent','totalObtained','totalFullMarks']);
  if(history.some(x=>x.schoolId!==undefined&&String(x.schoolId)!==schoolId))throw Error('Foreign history');
  return {classes:classes.filter(x=>legacySettingsClassValue(x.className)==='5'),settings:settings.filter(x=>!x.className||legacySettingsClassValue(x.className)==='5'),history:history.filter(x=>legacySettingsClassValue(x.className)==='5'&&x.termKey==='first'&&x.academicYear==='2083')};
 },{readOnly:true});
 const dst=await td.runTransaction(async tx=>{
  const root=td.doc('schools/'+schoolId),school=await tx.get(root);if(!school.exists||school.data().id!==schoolId||school.data().active!==true)throw Error('Target school scope');
  const subjects=await list(tx,root.collection('subjects').where('class','==','5'),30,['schoolId','class','name','creditHour','active','sourceClassRecordIds']);
  if(subjects.some(s=>s.schoolId!==schoolId||s.class!=='5'))throw Error('Foreign target');
  const classes=await list(tx,root.collection('classes'),250,['schoolId','className','subject','creditHour','active']);
  const settings=await list(tx,root.collection('mark_settings').where('classId','==','5'),60,['schoolId','classId','subjectId','examId','active','components']);
  if([...classes,...settings].some(x=>x.schoolId!==schoolId))throw Error('Foreign target dependencies');
  return {subjects,classes:classes.filter(x=>legacySettingsClassValue(x.className)==='5'),settings};
 },{readOnly:true});
 const compact=(rows,name)=>[...new Set(rows.map(x=>JSON.stringify({label:clean(x[name]),creditHour:Number.isFinite(Number(x.creditHour))?Number(x.creditHour):null,active:x.active!==false})))].map(JSON.parse);
 const sourceCandidates=src.classes.filter(s=>legacySettingsSubjectKey(s.subject,'5')===key);
 const sourceSettings=src.settings.filter(s=>legacySettingsSubjectKey(s.subject,'5')===key);
 console.log('CLASS5 CATALOGUE EVIDENCE: '+JSON.stringify({sourceCatalogue:compact(src.classes,'subject'),targetCatalogue:compact(dst.subjects,'name'),sourceCandidates:compact(sourceCandidates,'subject'),sourceSettings:sourceSettings.map(s=>({label:clean(s.subject),classSpecific:!!s.className,components:Array.isArray(s.components)?s.components.map(c=>({name:clean(c.name),fullMarks:typeof c.fullMarks==='number'&&Number.isFinite(c.fullMarks)?c.fullMarks:null})):null})),readOnly:true,writeAuthorized:false}));
 const lineage=sourceCandidates.map(c=>{
  const original=dst.classes.filter(d=>d.documentId===c.documentId);
  const linked=dst.subjects.filter(d=>Array.isArray(d.sourceClassRecordIds)&&d.sourceClassRecordIds.includes(c.documentId));
  return {sourceLabel:clean(c.subject),originalTargetClassRecords:original.map(d=>({label:clean(d.subject),creditHour:d.creditHour,active:d.active!==false})),linkedSubjects:linked.map(d=>({label:clean(d.name),creditHour:d.creditHour,active:d.active===true,firstTermSettings:dst.settings.filter(x=>x.subjectId===d.documentId&&x.examId==='1st').map(x=>({active:x.active===true,components:Array.isArray(x.components)?x.components.map(v=>({name:clean(v.name),fullMarks:typeof v.fullMarks==='number'?v.fullMarks:null})):null}))}))};
 });
 const counts=new Map(),issues={};let valid=0;
 const add=k=>issues[k]=(issues[k]??0)+1;
 for(const r of src.history){
  if(r.assessmentType!=='learning-achievement'||!Array.isArray(r.scores)||r.scores.length!==3){add('unexpected_assessment_shape');continue}
  const by=new Map(r.scores.map(v=>[iemisComponentKey(v.name),v])),n=by.get('count'),f=by.get('full'),g=by.get('obtained');
  if(by.size!==3||!n||!f||!g){add('unexpected_components');continue}
  const count=n.obtained??n.fullMarks;
  if(!Number.isSafeInteger(count)||count<0||n.fullMarks!==count||f.fullMarks!==4*count||f.obtained!==null||g.fullMarks!==4*count){add('denominator_mismatch');continue}
  if(r.isAbsent===true){if(n.obtained!==null||g.obtained!==null){add('absent_values');continue}}
  else if(r.isAbsent!==false||count<1||!Number.isSafeInteger(g.obtained)||g.obtained<0||g.obtained>4*count||r.totalObtained!==g.obtained||r.totalFullMarks!==4*count){add('invalid_original_totals');continue}
  valid++;counts.set(count,(counts.get(count)??0)+1);
 }
 console.log('CLASS5 EXACT LINEAGE AND DENOMINATORS: '+JSON.stringify({lineage,originalRecords:src.history.length,validRecordShapes:valid,observedDenominators:[...counts].sort((a,b)=>a[0]-b[0]).map(([learningAchievements,records])=>({learningAchievements,fullMarks:4*learningAchievements,records})),issues,requiresSchoolReview:true,writeAuthorized:false}));
 console.log('ZERO WRITES; NO STUDENT IDENTITIES OR INDIVIDUAL OBTAINED MARKS LOGGED; RECORDED DENOMINATORS ARE NOT APPROVED SETTINGS');
}catch(e){console.error('Catalogue diagnosis stopped: '+String(e?.code??'guard').replace(/[^A-Za-z0-9_-]/g,'').slice(0,60));process.exitCode=1}finally{for(const app of apps)await deleteApp(app)}
