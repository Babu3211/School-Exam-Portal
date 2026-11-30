// Dedicated V47 read-only transaction; never create any draft or publish.
import {createRequire} from 'node:module';
import {compareFirstTermHistory,verifyInstalledFirstTermSettings} from './first-term-history-evidence.mjs';
import {planFirstTermSettings} from './first-term-settings-proposal.mjs';
import {summarizePublicationEntryCoverage} from './publication-entry-coverage.mjs';
const projectId='smss-exam-portal-v47',schoolId='300160003';
// A historical approval digest is not a prerequisite for future read-only coverage.
const verifyOriginal=process.env.V47_VERIFY_ORIGINAL_INSTALLATION==='yes';
if(process.env.GITHUB_REF!=='refs/heads/smss-v47-multischool-work'||process.env.GITHUB_REPOSITORY!=='Babu3211/School-Exam-Portal'||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Exact V47 project required');
const raw=process.env.V47_TARGET_AUDIT_CREDENTIAL;delete process.env.V47_TARGET_AUDIT_CREDENTIAL;
const key=JSON.parse(raw??'null');
if(key?.type!=='service_account'||key.project_id!==projectId)throw Error('Dedicated V47 credential required');
const requireAdmin=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
const {initializeApp,cert,deleteApp}=requireAdmin('firebase-admin/app');
const {getFirestore}=requireAdmin('firebase-admin/firestore');
const app=initializeApp({projectId,credential:cert(key)},'v47-publication-entry-coverage');
try{
 const db=getFirestore(app),registry=db.doc('schools/'+schoolId);
 if(db.projectId!==projectId)throw Error('Wrong project');
 const result=await db.runTransaction(async tx=>{
  const school=await tx.get(registry);
  if(!school.exists||school.data()?.id!==schoolId||school.data()?.active!==true||school.data()?.rosterManifestMode!=='ready')throw Error('Ready school required');
  const list=async(name,cap,mask)=>{
   const q=registry.collection(name).limit(cap+1),snap=await tx.get(mask?q.select(...mask):q);
   if(snap.size>cap)throw Error('Inventory cap');
   return snap.docs.map(d=>({id:d.id,fields:d.data()}));
  };
  const [subjects,settings,manifests,members,draftMeta]=await Promise.all([
   list('subjects',1000,['schoolId','class','name','active']),list('mark_settings',4000,['schoolId','id','classId','subjectId','examId','active','components','classGroup','className','subject','totalFullMarks','term','examName']),
   list('class_roster_manifests',15,['schoolId','classId','version','ids','names']),list('members',300,['schoolId','uid','role','active']),
   list('class_mark_drafts',100,['schoolId','classId','subjectId','examId','revision'])
  ]);
  const drafts=[];
  for(const meta of draftMeta){
   if(meta.fields.schoolId!==schoolId||! /^[A-Za-z0-9_-]{1,128}$/.test(meta.id))throw Error('Invalid draft scope');
   const d=await tx.get(registry.collection('class_mark_drafts').doc(meta.id));
   if(!d.exists)throw Error('Draft snapshot unavailable');
   drafts.push({id:d.id,fields:d.data()});
  }
  const proposal=planFirstTermSettings({schoolId,subjects,settings});
  const coverage=await summarizePublicationEntryCoverage({schoolId,school:school.data(),subjects,settings,manifests,members,drafts,readReview:async(id,revision)=>{
   const d=await tx.get(registry.collection('class_mark_draft_reviews').doc(id).collection('revisions').doc('r'+revision));
   return d.exists?d.data():null;
  }});
  const marksQuery=registry.collection('marks').where('term','==','1st').limit(3001).select('schoolId','class','subject','subjectId','term','termKey','academicYear','examId','studentId','isAbsent','scores','totalObtained','totalFullMarks');
  const markSnap=await tx.get(marksQuery);
  if(markSnap.size>3000)throw Error('History inventory cap');
  const marks=markSnap.docs.map(d=>({id:d.id,fields:d.data()}));
  const exams=await list('exams',500,['schoolId','class','term','termKey','academicYear','active']);
  const history=await compareFirstTermHistory({schoolId,subjects,settings,manifests,marks,exams});
  const installed=verifyOriginal?await verifyInstalledFirstTermSettings({schoolId,subjects,settings,manifests,marks,exams,expectedDigest:'7b2e9b62362f5acd17a2beab382b0f2807fc541921a014331c1f37b471576619',expectedScopes:[{classId:'6',subject:'Computer Science'},{classId:'7',subject:'Computer Science'}]}):null;
  return {coverage,proposal,history,installed};
 },{readOnly:true});
 console.log('PUBLICATION ENTRY COVERAGE (aggregate only): '+JSON.stringify(result.coverage));
 console.log('FIRST TERM SETTINGS PROPOSAL (aggregate only): '+JSON.stringify(result.proposal));
 console.log('FIRST TERM HISTORY EVIDENCE (aggregate and subject configuration review only): '+JSON.stringify(result.history));
 if(verifyOriginal)console.log('INSTALLED FIRST TERM SETTINGS HISTORY MATCH (aggregate only): '+JSON.stringify(result.installed));
 else console.log('Original one-time installation independently verified in run 46342989750; not re-evaluated as a current approval.');
 console.log('READ ONLY TRANSACTION; ZERO WRITES; NO STUDENT MARKS OR IDENTITIES; NOT SOURCE PARITY OR PUBLICATION APPROVAL');
}catch(e){console.error('Entry coverage stopped: '+String(e?.code??'guard').replace(/[^A-Za-z0-9_-]/g,'').slice(0,60));process.exitCode=1}
finally{await deleteApp(app)}
