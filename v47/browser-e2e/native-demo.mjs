import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {once} from 'node:events';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {createV47StaticHandler} from '../../v47-runtime/static-handler.mjs';
import {createV47ApiServer} from '../../src/v47/node-api-server.mjs';
import {DEMO,assertNativeDemoTarget,initializeNativeDemo,resetNativeDemo} from '../native-demo-reset-emulator.mjs';
if(process.env.GCLOUD_PROJECT!==DEMO.project||process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8081'||process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9099')throw Error('Local emulator only');
const requireAdmin=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
const {initializeApp,deleteApp}=requireAdmin('firebase-admin/app');
const {getAuth}=requireAdmin('firebase-admin/auth'),{getFirestore}=requireAdmin('firebase-admin/firestore');
const app=initializeApp({projectId:DEMO.project},'native-demo-emulator'),auth=getAuth(app),db=getFirestore(app);
const temp=await mkdtemp(resolve('.native-demo-sdk-'));let server,browser;
try{
 const now=Date.now(),root=db.doc('schools/'+DEMO.schoolId);
 const other=db.doc('schools/11111001');
 await other.set({id:'11111001',iemisCode:'11111001',name:'Unrelated synthetic school',active:true});
 await other.collection('students').doc('sentinel').set({schoolId:'11111001',class:'6',nameEnglish:'Unrelated student',active:true});
 // Wrong-project guard runs before any live mutation or credential use.
 assert.throws(()=>assertNativeDemoTarget({db,auth,live:true}),/Refuse non-demo live project/);
 assert.throws(()=>assertNativeDemoTarget({db:{projectId:'smss-exam-portal-v47'},auth,live:true}),/Refuse non-demo live project/);
 await initializeNativeDemo({db,auth,now});
 const marker=db.doc('native_demo_control/'+DEMO.schoolId);
 assert.equal((await marker.get()).data().scope,'native-v47-synthetic-demo');
 assert.equal((await marker.get()).data().expiresAt.toMillis(),now+DEMO.periodMs);
 const registrationSentinel=db.doc('school_registration_requests/synthetic-sentinel');
 await registrationSentinel.set({status:'pending',synthetic:true});
 assert.equal((await root.collection('students').get()).size,45);
 const clientFiles={
 'firebase-app.js':"export * from 'firebase/app';",
 'firebase-auth.js':"export * from 'firebase/auth'; import {getAuth as actual,connectAuthEmulator} from 'firebase/auth'; const seen=new WeakSet(); export function getAuth(app){const a=actual(app);if(!seen.has(a)){connectAuthEmulator(a,'http://127.0.0.1:9099',{disableWarnings:true});seen.add(a)}return a}",
 'firebase-firestore.js':"export * from 'firebase/firestore'; import {getFirestore as actual,connectFirestoreEmulator} from 'firebase/firestore'; const seen=new WeakSet(); export function getFirestore(app){const d=actual(app);if(!seen.has(d)){connectFirestoreEmulator(d,'127.0.0.1',8081);seen.add(d)}return d}"
 };
 for(const [name,source] of Object.entries(clientFiles))await writeFile(join(temp,name),source);
 const sdk=join(temp,'out');await build({entryPoints:Object.keys(clientFiles).map(n=>join(temp,n)),outdir:sdk,bundle:true,splitting:true,format:'esm',platform:'browser',target:'es2022'});
 const dist=resolve('v47/dist'),cdn='https://www.gstatic.com/firebasejs/11.10.0/';
 const mainHandler=await createV47StaticHandler(dist),demoHandler=await createV47StaticHandler(join(dist,'demo'));
 server=createV47ApiServer({auth,firestore:db,publicationEnabled:false,staticHandler:async(req,res)=>{
  if(req.url.startsWith('/demo/')){req.url=req.url.slice('/demo'.length);return demoHandler(req,res)}
  return mainHandler(req,res);
 }});
 server.listen(0,'127.0.0.1');await once(server,'listening');const origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch();
 const config="export const V47_FIREBASE_CONFIG=Object.freeze("+JSON.stringify({apiKey:'fake-api-key',authDomain:DEMO.project+'.firebaseapp.com',projectId:DEMO.project,appId:'1:123:web:synthetic'})+");";
 async function open(){
  const context=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:844}});
  await context.route('**/*',async route=>{const url=route.request().url();
   if(url.startsWith(cdn)){const name=url.slice(cdn.length);if(!/^[A-Za-z0-9_-]+\.js$/.test(name))return route.abort();return route.fulfill({contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:await readFile(join(sdk,name))})}
   if(url===origin+'/v47-firebase-config.mjs')return route.fulfill({contentType:'application/javascript',body:config});
   if([origin+'/school-firebase-client.mjs',origin+'/admin-console.mjs',origin+'/first-admin-account.mjs'].includes(url))return route.fulfill({contentType:'application/javascript',body:(await readFile(join(dist,new URL(url).pathname.slice(1)),'utf8')).replaceAll('smss-exam-portal-v47',DEMO.project)});
   if(url.startsWith(origin+'/')||url.startsWith('http://127.0.0.1:8081/')||url.startsWith('http://127.0.0.1:9099/'))return route.continue();return route.abort();
  });
  const page=await context.newPage();await page.goto(origin+'/');
  await page.waitForFunction(()=>!document.getElementById('dashboardLogin').disabled);
  assert.ok(await page.locator('#tryFreeDemo').isVisible());
  assert.ok(await page.locator('#tryFreeDemo').isDisabled());
  const registration=page.locator('#schoolRegistration');
  assert.ok(await registration.isVisible());assert.ok(await registration.isEnabled());
  assert.ok((await registration.boundingBox()).height>=44);
  await registration.click();assert.ok(await page.locator('#nativeRegistrationPanel').isVisible());
  assert.equal(await page.locator('#schoolRegistrationForm [required]').count(),9);
  assert.ok(await page.locator('#registrationSubmit').isDisabled());
  assert.equal(await page.locator('#schoolRegistrationForm input[type=password]').count(),0);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.locator('#registrationClose').click();assert.ok(await page.locator('#nativeRegistrationPanel').isHidden());
  const releaseChecks=await page.evaluate(async()=>{
   const {resolvePublicLoginOptions}=await import('/public-login-options.mjs');
   const {validateSchoolApplication}=await import('/native-school-registration.mjs');
   const href='https://smss-exam-portal-v47.web.app/';
   const application={schoolName:'Synthetic School',iemisCode:'123456789',district:'Demo District',localLevel:'Demo Local Level',ward:'1',headTeacher:'Sample Head',contactPerson:'Sample Contact',mobile:'9800000000',email:'sample@example.invalid'};
   const valid=validateSchoolApplication(application);
   const rejects=(patch)=>{try{validateSchoolApplication({...application,...patch});return false}catch{return true}};
   return {closed:resolvePublicLoginOptions({href}),ready:resolvePublicLoginOptions({href,release:{demoReady:true,registrationReady:true}}),nested:resolvePublicLoginOptions({href:href+'demo/index.html',release:{demoReady:true,registrationReady:true}}),valid:valid.iemisCode,invalid:[rejects({iemisCode:'999999999'}),rejects({email:'bad'}),rejects({mobile:'abc'}),rejects({ward:'0'}),rejects({schoolName:''})]};
  });
  assert.deepEqual(releaseChecks.closed,{demo:null,registration:true,registrationReady:false});
  assert.deepEqual(releaseChecks.ready,{demo:'https://smss-exam-portal-v47.web.app/demo/index.html',registration:true,registrationReady:true});
  assert.deepEqual(releaseChecks.nested,{demo:null,registration:false,registrationReady:false});
  assert.equal(releaseChecks.valid,'123456789');assert.deepEqual(releaseChecks.invalid,[true,true,true,true,true]);
  await page.locator('#dashboardSchool').fill(DEMO.schoolId);await page.locator('#dashboardEmail').fill(DEMO.email);await page.locator('#dashboardPassword').fill(DEMO.password);await page.locator('#dashboardLogin').click();
  await page.locator('#verifiedDashboard').waitFor({state:'visible',timeout:60000});
  assert.ok(await page.locator('#verifiedSidebar').isVisible());
  return {page,context};
 }
 let session=await open();
 const exercise=await session.page.evaluate(async({sid,otherId})=>{
  const {connectSchoolFirebase}=await import('/school-firebase-client.mjs'),{db,api}=await connectSchoolFirebase();
  const own=await api.getDocFromServer(api.doc(db,'schools',sid,'students','demo-6-1'));
  let deniedRead=false,deniedWrite=false;
  try{await api.getDocFromServer(api.doc(db,'schools',otherId,'students','sentinel'))}catch(e){deniedRead=e.code==='permission-denied'}
  try{await api.setDoc(api.doc(db,'schools',otherId,'classes','forged'),{schoolId:otherId,name:'forged'})}catch(e){deniedWrite=e.code==='permission-denied'}
  await api.setDoc(api.doc(db,'schools',sid,'classes','demo-added'),{schoolId:sid,name:'Demo Added'});
  return {own:own.exists(),deniedRead,deniedWrite};
 },{sid:DEMO.schoolId,otherId:'11111001'});
 assert.deepEqual(exercise,{own:true,deniedRead:true,deniedWrite:true});
 assert.equal((await root.collection('classes').doc('demo-added').get()).exists,true);
 await root.collection('classes').doc('demo-added').collection('nested').doc('changed').set({sample:true});
 await root.collection('students').doc('demo-6-1').update({nameEnglish:'Changed demo student'});
 await root.collection('students').doc('demo-9-3').delete();
 assert.equal(await resetNativeDemo({db,now:now+DEMO.periodMs-1}),false);
 assert.equal(await resetNativeDemo({db,now:now+DEMO.periodMs}),true);
 assert.equal((await marker.get()).data().expiresAt.toMillis(),now+DEMO.periodMs*2);
 assert.equal((await registrationSentinel.get()).data().status,'pending');

 assert.equal((await root.collection('classes').doc('demo-added').get()).exists,false);
 assert.equal((await root.collection('classes').doc('demo-added').collection('nested').doc('changed').get()).exists,false);
 assert.equal((await root.collection('students').doc('demo-6-1').get()).data().nameEnglish,'Demo Class 6 Student 1');
 assert.equal((await root.collection('students').doc('demo-9-3').get()).exists,true);
 assert.equal(await resetNativeDemo({db,now:now+DEMO.periodMs}),false);
 assert.equal((await root.collection('students').get()).size,45);
 assert.equal((await other.collection('students').doc('sentinel').get()).data().nameEnglish,'Unrelated student');
 await session.context.close();session=await open();await session.context.close();
 // Load the generated native demo mount itself. Only the emulator config and
 // corresponding exact project ID guards are changed by the test harness.
 const demoSession=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:844}});
 await demoSession.route('**/*',async route=>{
  const url=route.request().url();
  if(url.startsWith(cdn)){const name=url.slice(cdn.length);if(!/^[A-Za-z0-9_-]+\.js$/.test(name))return route.abort();return route.fulfill({contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:await readFile(join(sdk,name))})}
  if(url===origin+'/demo/v47-firebase-config.mjs')return route.fulfill({contentType:'application/javascript',body:config});
  if([origin+'/demo/school-firebase-client.mjs',origin+'/demo/native-demo-public-config.mjs'].includes(url))return route.fulfill({contentType:'application/javascript',body:(await readFile(join(dist,new URL(url).pathname.slice(1)),'utf8')).replaceAll('smss-v47-demo',DEMO.project)});
  if(url.startsWith(origin+'/demo/')||url.startsWith('http://127.0.0.1:8081/')||url.startsWith('http://127.0.0.1:9099/'))return route.continue();
  return route.abort();
 });
 const demoPage=await demoSession.newPage();await demoPage.goto(origin+'/demo/index.html');
 await demoPage.locator('#verifiedDashboard').waitFor({state:'visible',timeout:60000});
 assert.ok(await demoPage.locator('#verifiedSidebar').isVisible());
 const state=await demoPage.evaluate(async()=>{
  const {connectSchoolFirebase}=await import('./school-firebase-client.mjs'),{auth,db,api}=await connectSchoolFirebase();
  return {uid:auth.currentUser?.uid,projectId:db.app.options.projectId,realSelection:sessionStorage.getItem('smss-v47-dashboard-school'),demoSelection:sessionStorage.getItem('demo:smss-v47-dashboard-school'),school:(await api.getDocFromServer(api.doc(db,'schools','999999999'))).exists()};
 });
 assert.deepEqual(state,{uid:DEMO.uid,projectId:DEMO.project,realSelection:null,demoSelection:DEMO.schoolId,school:true});
 await demoSession.close();
 console.log('PASS same-origin native V47 demo mount, automatic fixed login and isolated session storage');
 console.log('PASS actual V47 dashboard login, cross-school read/write denial, 24-hour reset, baseline restore and same-account re-login');
}finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));await rm(temp,{recursive:true,force:true});await deleteApp(app)}
