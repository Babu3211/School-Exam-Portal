// Dedicated project-only operational runner. Never call with V47/V46 credentials.
import {createRequire} from 'node:module';
import {assertNativeDemoTarget,initializeNativeDemo,resetNativeDemo,DEMO} from './native-demo-reset-emulator.mjs';
const target='smss-v47-demo',action=process.argv[2];
if(!['--preflight','--initialize','--reset-due'].includes(action)||process.env.SMSS_NATIVE_DEMO_TARGET!==target||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Explicit dedicated demo target and action required');
// Keyless ADC: require the exact restricted GitHub federation configuration.
import {readFileSync} from 'node:fs';
const sa='smss-demo-reset@smss-v47-demo.iam.gserviceaccount.com';
const audience='//iam.googleapis.com/projects/821195485777/locations/global/workloadIdentityPools/smss-demo-github/providers/github';
const workflow=process.env.GITHUB_WORKFLOW_REF,ref=process.env.GITHUB_REF,event=process.env.GITHUB_EVENT_NAME;
const feature=ref==='refs/heads/feat/v47-native-demo-school-safe-reset'&&workflow==='Babu3211/School-Exam-Portal/.github/workflows/v47-native-demo-operations.yml@'+ref&&['push','workflow_dispatch'].includes(event);
const scheduler=ref==='refs/heads/main'&&workflow==='Babu3211/School-Exam-Portal/.github/workflows/v47-native-demo-scheduled-reset.yml@'+ref&&event==='schedule'&&action==='--reset-due';
if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REPOSITORY_ID!=='1439848973'||process.env.GITHUB_REPOSITORY!=='Babu3211/School-Exam-Portal'||(!feature&&!scheduler))throw Error('Exact demo GitHub workflow context required');
const raw=process.env.GOOGLE_APPLICATION_CREDENTIALS;
if(!raw||process.env.SMSS_DEMO_SERVICE_ACCOUNT)throw Error('Keyless dedicated ADC required');
const config=JSON.parse(readFileSync(raw,'utf8'));
if(config.type!=='external_account'||config.audience!==audience||config.service_account_impersonation_url!=='https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/'+sa+':generateAccessToken')throw Error('Wrong dedicated federation credential');
const require=createRequire(new URL('../v47-runtime/package.json',import.meta.url));
const {initializeApp,applicationDefault,deleteApp}=require('firebase-admin/app');
const {getFirestore}=require('firebase-admin/firestore'),{getAuth}=require('firebase-admin/auth');
const app=initializeApp({projectId:target,credential:applicationDefault()},'native-demo-operations');
try{
 const db=getFirestore(app),auth=getAuth(app);
 assertNativeDemoTarget({db,auth,live:true});
 const root=db.doc('schools/'+DEMO.schoolId),marker=db.doc('native_demo_control/'+DEMO.schoolId);
 const [school,control,roots,authUsers]=await Promise.all([root.get(),marker.get(),db.collection('schools').select().limit(2).get(),auth.getUsers([{uid:DEMO.uid},{email:DEMO.email}])]);
 if(roots.docs.some(d=>d.id!==DEMO.schoolId))throw Error('Unexpected school in demo project');
 const empty=!school.exists&&!control.exists&&authUsers.users.length===0&&(await root.listCollections()).length===0;
 const owned=school.exists&&control.exists&&control.data()?.scope==='native-v47-synthetic-demo'&&control.data()?.schoolId===DEMO.schoolId&&control.data()?.uid===DEMO.uid&&school.data()?.id===DEMO.schoolId&&school.data()?.iemisCode===DEMO.schoolId&&authUsers.users.every(u=>u.uid===DEMO.uid)&&authUsers.users.some(u=>u.uid===DEMO.uid);
 if(!empty&&!owned)throw Error('Unexpected reserved identity or marker; no mutation');
 console.log('DEMO PREFLIGHT '+JSON.stringify({project:target,empty,owned,resetLocked:control.data()?.resetting===true,action}));
 if(action==='--preflight'&&owned){
  const markerData=control.data(),students=await root.collection('students').count().get(),subjects=await root.collection('subjects').count().get();
  console.log('DEMO STATUS '+JSON.stringify({students:students.data().count,subjects:subjects.data().count,publicEnabled:markerData.publicEnabled===true,registrationEnabled:markerData.registrationEnabled===true,nextResetAt:new Date(markerData.nextResetAt).toISOString()}));
 }
 if(action==='--initialize'){
  if(!empty||process.env.SMSS_DEMO_INITIALIZE_APPROVED!=='YES')throw Error('Explicit one-time initialization approval required');
  await initializeNativeDemo({db,auth,live:true});
  console.log('Initialized reserved synthetic school only; public release remains separately gated.');
 }
 if(action==='--reset-due'){
  if(!owned)throw Error('Owned reserved demo school required');
  console.log('Reset performed:',await resetNativeDemo({db,auth,live:true}));
 }
}finally{await deleteApp(app)}
