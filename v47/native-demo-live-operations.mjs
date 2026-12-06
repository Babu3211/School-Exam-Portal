// Dedicated project-only operational runner. Never call with V47/V46 credentials.
import {createRequire} from 'node:module';
import {assertNativeDemoTarget,initializeNativeDemo,resetNativeDemo,DEMO} from './native-demo-reset-emulator.mjs';
const target='smss-v47-demo',action=process.argv[2];
if(!['--preflight','--initialize','--reset-due'].includes(action)||process.env.SMSS_NATIVE_DEMO_TARGET!==target||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Explicit dedicated demo target and action required');
const raw=process.env.SMSS_DEMO_SERVICE_ACCOUNT;delete process.env.SMSS_DEMO_SERVICE_ACCOUNT;
const key=JSON.parse(raw??'null');
if(key?.type!=='service_account'||key.project_id!==target||!key.client_email?.endsWith('@'+target+'.iam.gserviceaccount.com'))throw Error('Dedicated demo service credential required; no production credential accepted');
const require=createRequire(new URL('../v47-runtime/package.json',import.meta.url));
const {initializeApp,cert,deleteApp}=require('firebase-admin/app');
const {getFirestore}=require('firebase-admin/firestore'),{getAuth}=require('firebase-admin/auth');
const app=initializeApp({projectId:target,credential:cert(key)},'native-demo-operations');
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
