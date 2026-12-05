// Bounded V47-only read. No student identities, scores, record IDs or source reads.
import {createRequire} from 'node:module';
import {summarizePrimaryPortfolio} from './primary-portfolio-coverage.mjs';
const projectId='smss-exam-portal-v47',schoolId='300160003';
if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REPOSITORY!=='Babu3211/School-Exam-Portal'||process.env.GITHUB_REF!=='refs/heads/smss-v47-multischool-work'||process.env.GITHUB_WORKFLOW_REF!=='Babu3211/School-Exam-Portal/.github/workflows/v47-primary-portfolio-coverage.yml@refs/heads/smss-v47-multischool-work'||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Exact target-only diagnostic context required');
const raw=process.env.V47_TARGET_AUDIT_CREDENTIAL;delete process.env.V47_TARGET_AUDIT_CREDENTIAL;
const key=JSON.parse(raw??'null');if(key?.type!=='service_account'||key.project_id!==projectId)throw Error('Dedicated V47 credential required');
const req=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
const {initializeApp,cert,deleteApp}=req('firebase-admin/app'),{getFirestore}=req('firebase-admin/firestore');
const app=initializeApp({projectId,credential:cert(key)},'v47-primary-portfolio-audit');
try{
 const db=getFirestore(app);if(db.projectId!==projectId)throw Error('Wrong project');
 const root=db.doc('schools/'+schoolId);
 const result=await db.runTransaction(async tx=>{
  const school=await tx.get(root);if(!school.exists||school.data().id!==schoolId||school.data().active!==true)throw Error('Active school required');
  const list=async(name,cap,mask,year=false)=>{
   let q=root.collection(name);
   if(year)q=q.where('academicYear','==','2083');
   const snap=await tx.get(q.limit(cap+1).select(...mask));if(snap.size>cap)throw Error('Audit bounds exceeded');
   return snap.docs;
  };
  const students=await list('students',300,['schoolId','class','section','active']);
  const subjects=await list('subjects',200,['schoolId','class','name','active']);
  const ordinary=await list('cdc_observations',1500,['schoolId','studentId','academicYear','className','section','subject','unit','topic','stage','date','level'],true);
  const indicators=await list('cdc_serofero_indicators',500,['schoolId','studentId','academicYear','className','section','subject','unit','outcomeId','stage','date','indicators','usedTools'],true);
  return summarizePrimaryPortfolio({schoolId,students:students.map(d=>({...d.data(),id:d.id})),subjects:subjects.map(d=>({...d.data(),id:d.id})),ordinary,indicators});
 },{readOnly:true});
 console.log('PRIMARY PORTFOLIO COVERAGE: '+JSON.stringify(result));
 console.log('ZERO WRITES; TARGET ONLY; COUNTS ONLY; NO OFFICIAL CDC PUBLICATION OR SOURCE PARITY CLAIM');
}catch(e){console.error('Portfolio audit stopped: '+String(e?.code??'guard').replace(/[^A-Za-z0-9_-]/g,'').slice(0,60));process.exitCode=1}finally{await deleteApp(app)}
