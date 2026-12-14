// Owner-approved create-only tool. No marks, attendance, Auth or V46 access.
import {createRequire} from 'node:module';
import {schoolId,executeMissingSettings} from './missing-term-settings-batch.mjs';
const projectId='smss-exam-portal-v47',branch='refs/heads/smss-v47-multischool-work';
const mode=process.env.V47_SETTINGS_MODE,term=process.env.V47_SETTINGS_TERM;
if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REPOSITORY!=='Babu3211/School-Exam-Portal'||process.env.GITHUB_REF!==branch||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST||!['review','create'].includes(mode)||!['2nd','final'].includes(term))throw Error('Exact V47 execution scope required');
const digest=process.env.V47_SETTINGS_DIGEST,count=Number(process.env.V47_SETTINGS_COUNT);
if(mode==='create'&&(process.env.GITHUB_EVENT_NAME!=='workflow_dispatch'||process.env.GITHUB_RUN_ATTEMPT!=='1'||process.env.GITHUB_WORKFLOW_REF!=='Babu3211/School-Exam-Portal/.github/workflows/v47-bulk-missing-term-settings.yml@'+branch||!/^[a-f0-9]{64}$/.test(digest??'')||!Number.isSafeInteger(count)||count<1||count>300||process.env.V47_SETTINGS_APPROVAL!==`CREATE REVIEWED TERM SETTINGS ONLY ${schoolId} ${term} ${count} ${digest} SPARK BACKUP QUOTA VERIFIED`))throw Error('Exact reviewed maxima and owner approval required');
const raw=process.env.V47_TARGET_SETTINGS_CREDENTIAL;delete process.env.V47_TARGET_SETTINGS_CREDENTIAL;
const key=JSON.parse(raw??'null');if(key?.type!=='service_account'||key.project_id!==projectId)throw Error('Dedicated V47 credential required');
const req=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
const {initializeApp,cert,deleteApp}=req('firebase-admin/app'),{getFirestore}=req('firebase-admin/firestore');
const app=initializeApp({projectId,credential:cert(key)},'v47-missing-term-settings');
try{
 const db=getFirestore(app);if(db.projectId!==projectId)throw Error('Wrong project');
 const r=await executeMissingSettings({db,mode,term,expectedDigest:digest,expectedCount:count});
 console.log('TERM SETTINGS COVERAGE BEFORE OPERATION: '+JSON.stringify(r.counts));
 console.log('REVIEW DIGEST: '+r.digest+' COUNT: '+r.proposals.length+' TERM: '+term);
 for(const row of r.proposals)console.log('REVIEW COMPONENT MAXIMA: '+JSON.stringify({classId:row.settings.classId,subject:row.subject,term,components:row.settings.components,theorySuggested:row.theorySuggested}));
 for(const row of r.held)console.log('HELD: '+JSON.stringify(row));
 for(const row of r.missing.filter(x=>x.term==='1st'))console.log('FIRST TERM MISSING: '+JSON.stringify(row));
 console.log('SETTINGS CREATED: '+r.createdCount+'; NO MARKS WRITES; '+(mode==='review'?'PROPOSALS NOT VERIFIED OR APPROVED':'REVIEWED OWNER APPROVAL MATCHED; EXISTING SETTINGS RETAINED'));
}catch(e){console.error('Settings operation stopped: '+String(e?.code??'guard').replace(/[^A-Za-z0-9_-]/g,'').slice(0,60));process.exitCode=1}
finally{await deleteApp(app)}
