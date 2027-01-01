// Salary Book and school accounts, end to end: real Chromium, canonical V47 Rules
// and synthetic Auth/Firestore emulator data only.
import assert from 'node:assert/strict';
import '../test-salary-bank-check.mjs';
import {excelWorkbook} from '../excel-workbook.mjs';
import {runPayroll,PAYROLL_STAFF} from './payroll-scenario.mjs';
import {runCertificates,runPortalCertificates} from './certificate-scenario.mjs';
import {runPortalLetters} from './letters-scenario.mjs';
import {createRequire} from 'node:module';
import {once} from 'node:events';
import {mkdtemp,writeFile,readFile,rm,mkdir,copyFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {createV47ApiServer} from '../../src/v47/node-api-server.mjs';
import {createV47StaticHandler} from '../../v47-runtime/static-handler.mjs';
const projectId='demo-smss-v47-browser';
if(process.env.GCLOUD_PROJECT!==projectId||process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8081'||process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9099')
 throw Error('Refuse browser E2E without exact synthetic project and local emulators');
const requireAdmin=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
const {initializeApp,deleteApp}=requireAdmin('firebase-admin/app');
const app=initializeApp({projectId},'payroll-e2e');
const admin=requireAdmin('firebase-admin/auth').getAuth(app),db=requireAdmin('firebase-admin/firestore').getFirestore(app);
const sid='33333004',base='schools/'+sid,password='Synthetic-Test-Only-47!',email=u=>u+'@example.invalid',shots='v47-online-result-artifacts';
const PROFILE={name:'श्री परीक्षण माध्यमिक विद्यालय',nameEn:'Synthetic Secondary School',address:'धादिङ',addressEn:'Dhading'};
let browser,server;const temp=await mkdtemp(resolve('.v47-payroll-sdk-'));
try{
 await db.doc(base).set({id:sid,iemisCode:sid,name:'Payroll Synthetic School',active:true});
 for(const [uid,role] of [['pay-admin','school_admin'],['pay-teacher','teacher']]){await admin.createUser({uid,email:email(uid),password});await db.doc(base+'/members/'+uid).set({uid,schoolId:sid,role,active:true})}
 for(const [i,s] of PAYROLL_STAFF.entries())await db.doc(base+'/staff/pay'+i).set({schoolId:sid,...s});
 await db.doc(base+'/school_settings/profile').set({schoolId:sid,nameNepali:PROFILE.name,nameEnglish:PROFILE.nameEn,addressNepali:PROFILE.address,addressEnglish:PROFILE.addressEn});
 await db.doc(base+'/login_branding/main').set({schoolId:sid,version:1,logo:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',banner:''});
 const sources={
  'firebase-app.js':"export * from 'firebase/app';",
  'firebase-auth.js':"export * from 'firebase/auth'; import {getAuth as actual,connectAuthEmulator} from 'firebase/auth'; const seen=new WeakSet(); export function getAuth(app){const auth=actual(app);if(!seen.has(auth)){connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});seen.add(auth)}return auth}",
  'firebase-firestore.js':"export * from 'firebase/firestore'; import {getFirestore as actual,connectFirestoreEmulator} from 'firebase/firestore'; const seen=new WeakSet(); export function getFirestore(app){const db=actual(app);if(!seen.has(db)){connectFirestoreEmulator(db,'127.0.0.1',8081);seen.add(db)}return db}"
 };
 for(const [n,s] of Object.entries(sources))await writeFile(join(temp,n),s);
 const out=join(temp,'out'),root=resolve('v47/dist');
 await build({entryPoints:Object.keys(sources).map(n=>join(temp,n)),outdir:out,bundle:true,splitting:true,format:'esm',platform:'browser',target:'es2022',logLevel:'warning'});
 server=createV47ApiServer({auth:admin,firestore:db,publicationEnabled:false,staticHandler:await createV47StaticHandler(root)});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const origin='http://127.0.0.1:'+server.address().port,cdn='https://www.gstatic.com/firebasejs/11.10.0/';
 const config='export const V47_FIREBASE_CONFIG=Object.freeze('+JSON.stringify({apiKey:'fake-api-key',authDomain:projectId+'.firebaseapp.com',projectId,appId:'1:123:web:synthetic'})+');';
 browser=await chromium.launch({headless:true});
 const session=async options=>{
  const context=await browser.newContext({serviceWorkers:'block',acceptDownloads:true,...options});
  await context.route('**/*',async route=>{
   const url=route.request().url();
   if(url.startsWith(cdn)){const n=url.slice(cdn.length);return /^[A-Za-z0-9_-]+\.js$/.test(n)?route.fulfill({contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:await readFile(join(out,n))}):route.abort()}
   if(url===origin+'/v47-firebase-config.mjs')return route.fulfill({contentType:'application/javascript',body:config});
   if(url===origin+'/school-firebase-client.mjs')return route.fulfill({contentType:'application/javascript',body:(await readFile(join(root,'school-firebase-client.mjs'),'utf8')).replaceAll('smss-exam-portal-v47',projectId)});
   return /^http:\/\/127\.0\.0\.1:(8081|9099)\//.test(url)||url.startsWith(origin+'/')?route.continue():route.abort();
  });
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(20000);
  return {context,page,errors};
 };
 await mkdir(shots,{recursive:true});
 const login=async(p,uid,file='salary.html')=>{
  await p.goto(origin+'/'+file);await p.waitForFunction(()=>!document.getElementById('login').disabled);
  await p.locator('#schoolId').fill(sid);await p.locator('#email').fill(email(uid));await p.locator('#password').fill(password);await p.locator('#login').click();
 };
 const a=await session({viewport:{width:1280,height:900}}),p=a.page;
 await runPayroll({page:p,pupil:async on=>{const at=db.doc(base+'/students/fee1');return on?at.set({schoolId:sid,class:'6',active:true,name:'Synthetic Pupil',studentNameNepali:'परीक्षण विद्यार्थी',rollNo:'1'}):at.delete()},openSalary:()=>login(p,'pay-admin'),
  openAccounts:async tab=>{await p.goto('about:blank');await p.goto(origin+'/accounts.html?schoolId='+sid+'#'+tab)},
  registerPerson:()=>db.doc(base+'/staff/pay9').set({schoolId:sid,name:'Hari Magar',nameEnglish:'Hari Magar',nameNepali:'हरि मगर',levelCategory:'प्राथमिक तृतीय',appointmentType:'permanent',status:'कार्यरत'}),
  schoolProfile:PROFILE,
  staffPage:async()=>{
   // Names: the English field takes English only, Nepali follows, and a linked login is untouched.
   const ref=db.doc(base+'/staff/pay1');await ref.update({authUid:'pay-teacher',email:email('pay-teacher'),nameNepali:'',position:'Teacher',name:'Sita Rai'});
   const before=(await ref.get()).data(),member=(await db.doc(base+'/members/pay-teacher').get()).data();
   await p.goto('about:blank');await p.goto(origin+'/staff.html?schoolId='+sid);
   // Every detail of a person on one line for the Admin, with what is missing.
   await p.locator('#staffRows tr').first().waitFor();
   for(const width of [390,1280]){await p.setViewportSize({width,height:900});
    const look=await p.locator('#staffRows').evaluate(b=>{const t=b.closest('table');return {columns:[t.querySelectorAll('th').length,b.rows[0].cells.length],tall:Math.max(...[...b.rows].map(r=>r.getBoundingClientRect().height)),page:document.documentElement.scrollWidth<=innerWidth+2}});
    assert.deepEqual(look.columns,[14,14]);assert.ok(look.tall<=60&&look.page,JSON.stringify(look));await p.screenshot({path:shots+'/payroll-staff-list-'+width+'.png',fullPage:true})}
   assert.match(await p.locator('#staffRows tr').filter({hasText:'Sita Rai'}).textContent(),/बाँकी.*राहत/s);
   const row=p.locator('#staffRows tr').filter({hasText:'Sita Rai'});await row.getByRole('button',{name:'Edit',exact:true}).click();
   const en=p.locator('#editStaff-nameEnglish'),ne=p.locator('#editStaff-nameNepali');await p.locator('#staffEditArea').waitFor();
   assert.deepEqual([await en.inputValue(),await ne.inputValue()],['Sita Rai','सीता राई']);
   await en.pressSequentially(' राम');assert.equal((await en.inputValue()).trim(),'Sita Rai');
   assert.match(await p.locator('#staffEditStatus').textContent(),/English अक्षर मात्र/);
   await en.fill('Sita Kumari Rai');assert.equal(await ne.inputValue(),'सीता कुमारी राई');await en.fill('Sita Rai');
   await p.screenshot({path:shots+'/payroll-staff-names.png',fullPage:true});
   await p.locator('#saveStaffEdit').click();await p.locator('#message').filter({hasText:'सुरक्षित भयो'}).waitFor();
   const after=(await ref.get()).data();assert.equal(after.nameNepali,'सीता राई');assert.equal(after.nameEnglish,'Sita Rai');
   assert.deepEqual([after.authUid,after.email],[before.authUid,before.email]);
   assert.deepEqual((await db.doc(base+'/members/pay-teacher').get()).data(),member);
   await p.locator('#addStaffAction').click();await p.locator('#manualStaffName').pressSequentially('Ram Bahadur Thapa');
   assert.equal(await p.locator('#manualStaffNepali').inputValue(),'राम बहादुर थापा');
   await p.locator('#manualStaffName').fill('राम');assert.equal(await p.locator('#manualStaffName').inputValue(),'');
  },
  readVouchers:async()=>(await db.collection(base+'/account_books/2083-84/months').get()).docs.flatMap(d=>d.data().vouchers),
  keep:(w,n)=>w.screenshot({path:shots+'/accounts-voucher-'+n+'.png',fullPage:true}),keepFile:f=>copyFile(f,shots+'/accounts-voucher.xlsx'),
  shot:n=>p.screenshot({path:shots+'/payroll-'+n+'.png',fullPage:true})});
 assert.equal((await db.doc(base+'/salary_books/2083-84').get()).data().book.settings.paid.length,1);
  // Read-only local bank-account check on the synthetic saved salary book.
  const bankRef=db.doc(base+'/salary_books/2083-84'),bankBefore=(await bankRef.get()).data();
  const one=bankBefore.book.staff[0],two=bankBefore.book.staff[1];
  const different=v=>v.slice(0,-1)+(v.endsWith('9')?'8':'9');
  const inputRows=[['',1,one.name,'',one.account||'0000000000000001'],['',2,two.name,'',two.account?different(two.account):'0000000000000002'],['',3,'Synthetic unmatched name','','0000000000000003']];
  const bankXlsx=excelWorkbook(['','क्र.स','शिक्षक कर्मचारीको नाम','','खाता न'],inputRows);
  await p.goto('about:blank');await p.goto(origin+'/salary.html?schoolId='+sid+'#staff');
  await p.locator('#staffRows tr').first().waitFor();await p.locator('#salaryWork').waitFor();
  await p.locator('#bankAccountCheck summary').click();
  await p.locator('#bankCheckFile').setInputFiles({name:'synthetic-bank-check.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(await bankXlsx.arrayBuffer())});
  await p.locator('#bankCheckRows tr').nth(2).waitFor();
  assert.deepEqual(await p.locator('#bankCheckRows [data-bank-check-status]').allTextContents(),[one.account?'MATCHED':'PORTAL ACCOUNT EMPTY',two.account?'NOT MATCHED':'PORTAL ACCOUNT EMPTY','NAME NOT FOUND']);
  await p.locator('#bankCheckRows select').nth(2).selectOption(one.id);
  assert.equal(await p.locator('#bankCheckRows [data-bank-check-status="DUPLICATE PERSON"]').count(),2);
  await p.setViewportSize({width:390,height:800});assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);
  await p.setViewportSize({width:1280,height:900});await p.locator('#bankCheckClear').click();
  assert.equal(await p.locator('#bankCheckRows tr').count(),0);assert.deepEqual((await bankRef.get()).data(),bankBefore);
 await runCertificates({page:p,school:PROFILE.nameEn,shot:w=>p.screenshot({path:shots+'/certificate-'+w+'.png',fullPage:true}),
  open:async()=>{await p.goto('about:blank');await p.goto(origin+'/certificate-make.html?schoolId='+sid)},
  seed:async()=>{for(const [i,s] of [{name:'Hari Magar',rollNo:'1'},{name:'Sita Kumari Rai',rollNo:'2',gender:'Female',fatherName:'Ram Rai',motherName:'Gita Rai',permanentAddress:'धादिङ',dob:'2067/05/12'}].entries())await db.doc(base+'/students/cert'+i).set({schoolId:sid,class:'10',active:true,...s})},
  snapshot:async()=>[(await db.collection(base+'/students').get()).docs.map(d=>d.data()),(await db.collection(base+'/certificates').get()).size]});
 assert.deepEqual(a.errors,[]);await a.context.close();
 const t=await session({viewport:{width:390,height:800}});await login(t.page,'pay-teacher');
 await t.page.locator('#message').filter({hasText:'School Admin ले मात्र'}).waitFor();assert.equal(await t.page.locator('#salaryWork').isHidden(),true);await t.context.close();
 const u=await session({viewport:{width:390,height:800}});await login(u.page,'pay-teacher','certificate-make.html');
 await u.page.locator('#message').filter({hasText:'School Admin ले मात्र'}).waitFor();assert.equal(await u.page.locator('#certificateWork').isHidden(),true);await u.context.close();
 console.log('PASS paid history is stored under the live Rules; a teacher cannot open salaries');
 // The same two pages from the portal menu: one login, nothing to sign out of twice, no second round of reads.
 const portal=await session({viewport:{width:1280,height:900}}),q=portal.page,said=[];let keepOpen=false;
 q.on('dialog',d=>{said.push(d.message());return keepOpen?d.dismiss():d.accept()});
 const signIn=async()=>{
  await q.goto(origin+'/');await q.waitForFunction(()=>!document.getElementById('dashboardLogin').disabled);
  if(await q.locator('#dashboardSchool').isVisible())await q.locator('#dashboardSchool').fill(sid);await q.locator('#dashboardEmail').fill(email('pay-admin'));await q.locator('#dashboardPassword').fill(password);await q.locator('#dashboardLogin').click();
  await q.waitForFunction(()=>!document.getElementById('verifiedSidebar').hidden);
 };
 await signIn();
 const menu=href=>q.evaluate(h=>document.querySelector('#verifiedSidebar a[href="'+h+'"]').click(),href),address=q.url();
 for(const [href,work,panel] of [['./salary.html#staff','salaryWork','staff'],['./accounts.html#home','accountsWork','home']]){
  await menu(href);const page=q.locator('#nativePage');await page.locator('#'+work).waitFor();await page.locator('[data-panel='+panel+']').waitFor();
  // These two are worked in Nepali: menu, title and headings.
  assert.match(await q.locator('#moduleWorkspaceTitle').textContent(),/^[\u0900-\u097f ]+$/);assert.match(await q.locator('#verifiedSidebar a[href="'+href+'"]').textContent(),/^[\u0900-\u097f ]+$/);assert.ok((await page.locator('th,button,h2').allTextContents()).filter(t=>/[\u0900-\u097f]/.test(t)).length>5,'Nepali labels');assert.doesNotMatch((await page.locator('button').allTextContents()).join('|'),/(?:^|\|)(?:थप्ने|हटाउने|सच्याउने|सेभ[^|]*)(?=\||$)/,'Save, Add, Edit, Delete and Update stay in English');
  assert.equal(await q.locator('#moduleWorkspaceFrame').count(),0);
  for(const id of ['signOutTop','logout','login','password','schoolTitle'])assert.equal(await page.locator('#'+id).isVisible(),false,href+' '+id);
  assert.equal(await q.locator('#sidebarLogout').count(),1);assert.equal(q.url(),address,'the portal address stays');
  await q.screenshot({path:shots+'/portal-'+work+'.png'});
 }
 // A page shows itself in the click, before its records arrive, and never talks about the connection.
 for(const [href,work] of [['./salary.html#staff','salaryWork'],['./accounts.html#home','accountsWork']]){
  const seen=await q.evaluate(async([h,id])=>{const out=[],t=performance.now();document.querySelector('#verifiedSidebar a[href="'+h+'"]').click();
   for(;;){const r=document.querySelector('#nativePage')?.shadowRoot,w=r?.getElementById(id);out.push({shown:!!w&&!w.hidden,locked:!!w?.inert,text:r?.getElementById('message')?.textContent??''});
    if(w&&!w.hidden&&!w.inert||performance.now()-t>15000)return out;await new Promise(done=>setTimeout(done,5))}},[href,work]);
  assert.ok(seen.some(s=>s.shown&&s.locked),href+' shows at once, locked until its records are here');
  assert.deepEqual([seen.at(-1).shown,seen.at(-1).locked],[true,false]);assert.ok(seen.every(s=>!/जडान|खुल्दैछ/.test(s.text)),href);
 }
 await runPortalCertificates({page:q,menu,shot:w=>q.screenshot({path:shots+'/portal-certificate-'+w+'.png',fullPage:true})});
 await runPortalLetters({page:q,menu,stored:async()=>(await Promise.all((await db.collection(base+'/letter_books').get()).docs.map(d=>db.collection(base+'/letter_books/'+d.id+'/letters').get()))).flatMap(x=>x.docs.map(d=>d.data())),
  shot:(n,w)=>w?.saveAs?w.saveAs(shots+'/letters-'+n+'.xlsx'):(w??q).screenshot({path:shots+'/letters-'+n+'.png',fullPage:true}),
  dropAnswer:async()=>{let done=false;const hold=async route=>{if(done||!route.request().url().includes('commit'))return route.fallback();done=true;await route.fetch();await route.abort()};await portal.context.route('**/*',hold);return ()=>portal.context.unroute('**/*',hold)}});
 // Another menu entry of the open page keeps what was typed; leaving it asks first.
 await menu('./salary.html#staff');await q.locator('#staffRows tr').first().waitFor();await menu('./salary.html#bank-letter');await q.locator('#nativePage [data-panel=bank-letter]').waitFor();
 await menu('./salary.html#reference-backup');await q.locator('#nativePage [data-panel=import]').waitFor();
 await q.locator('#tabs [data-group=set]').click();const typed=q.locator('#nativePage [data-bank]').first();await typed.fill('Typed Bank');await typed.blur();
 await menu('./salary.html#scale');await q.locator('#nativePage [data-panel=scale]').waitFor();await q.locator('#tabs [data-group=set]').click();assert.equal(await typed.inputValue(),'Typed Bank');assert.deepEqual(said,[]);
 keepOpen=true;await menu('./students.html');assert.equal(said.length,1);assert.equal(await typed.inputValue(),'Typed Bank');
 keepOpen=false;await menu('./students.html');await q.locator('#nativeStudents #recordsArea').waitFor();assert.equal(await q.locator('#nativePage').count(),0);
 await q.locator('#sidebarLogout').evaluate(b=>b.click());await q.waitForFunction(()=>document.getElementById('verifiedSidebar').hidden);
 // Opening at once never outlives the access: an Admin who was switched off loses the page and the menu.
 assert.deepEqual(portal.errors,[]);await signIn();await db.doc(base+'/members/pay-admin').update({active:false});await menu('./accounts.html#home');
 await q.waitForFunction(()=>document.getElementById('verifiedSidebar').hidden&&!document.getElementById('nativePage'));await db.doc(base+'/members/pay-admin').update({active:true});
 // Several refused reads at once trip a known fault inside Firebase's own library; the live portal does not use that library.
 assert.deepEqual(portal.errors.filter(e=>!/^FIRESTORE \(11\.10\.0\) INTERNAL ASSERTION FAILED: Unexpected state \(ID: ca9\)/.test(e)),[]);await portal.context.close();
 console.log('PASS Salary and Accounts open inside the portal with its one login; typed work is kept');
}finally{
 await browser?.close();server?.close();await rm(temp,{recursive:true,force:true});await deleteApp(app);
}
// The Excel pages of Students and Teacher/Staff are checked in the same part of the release checks.
await import('./records-excel.mjs');

