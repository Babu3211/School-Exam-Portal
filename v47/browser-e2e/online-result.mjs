// Online Result, end to end: real Chromium, canonical V47 Rules and synthetic
// Auth/Firestore emulator data only. Admin publishes from Manage Exam → Online Result
// Publish (chosen students, one class, all classes); a parent opens the result on phone screens.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {once} from 'node:events';
import {mkdtemp,writeFile,readFile,rm,mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {initializeApp as initWeb,deleteApp as deleteWeb} from 'firebase/app';
import {getAuth as webAuth,connectAuthEmulator,signInWithEmailAndPassword} from 'firebase/auth';
import * as fs from 'firebase/firestore';
import {createV47ApiServer} from '../../src/v47/node-api-server.mjs';
import {createV47StaticHandler} from '../../v47-runtime/static-handler.mjs';
import {buildDisplayRosterCandidate} from '../display-roster-candidate.mjs';
import {iemisEntrySchema} from '../iemis-entry.js';
import {saveTeacherMarksToMainLedger} from '../teacher-direct-main-ledger-save.mjs';
const projectId='demo-smss-v47-browser';
if(process.env.GCLOUD_PROJECT!==projectId||process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8081'||process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9099')
 throw Error('Refuse browser E2E without exact synthetic project and local emulators');
const requireAdmin=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
const {initializeApp,deleteApp}=requireAdmin('firebase-admin/app');
const app=initializeApp({projectId},'online-result-e2e');
const admin=requireAdmin('firebase-admin/auth').getAuth(app),db=requireAdmin('firebase-admin/firestore').getFirestore(app);
const web=initWeb({projectId,apiKey:'fake-api-key'},'online-result-seed');
const sid='33333003',base='schools/'+sid,password='Synthetic-Test-Only-47!',email=u=>u+'@example.invalid',shots='v47-online-result-artifacts';
const names={
 '6':['Anita Rai','Bimal Karki','Chandra Gurung'],
 // Same letters twice, one word, initials, Nepali-only and Nepali with a separate English spelling.
 '7':['Babukrishna Khanal','Bal Bahadur Khatri','Ram','Sarita B.K.','सीता राई','गीता थापा',...Array.from({length:34},(_,i)=>'Student'+String.fromCharCode(65+i%26)+' Synthetic'+i)],
 '8':['Dipak Thapa','Esha Magar']
};
const students=Object.fromEntries(Object.entries(names).map(([c,list])=>[c,list.map((n,i)=>({id:'c'+c+'s'+String(i+1).padStart(2,'0'),schoolId:sid,class:c,active:true,rollNo:i+1,name:n,...(/[A-Za-z]/.test(n)?{nameEnglish:n}:{}),...(n==='गीता थापा'?{nameEn:'Gita Thapa'}:{})}))]));
const subjectNames=[['Nepali',5],['English',5],['Mathematics',5],['Science and Technology',5]];
let browser,server;const temp=await mkdtemp(resolve('.v47-online-result-sdk-'));
try{
 await db.doc(base).set({id:sid,iemisCode:sid,name:'Online Result Synthetic School',active:true,rosterManifestMode:'ready',academicWriteFrozen:false,sparkReviewedClassSavesEnabled:true,sparkAssignedTeacherInternalSaveEnabled:true});
 for(const [uid,role] of [['or-admin','school_admin'],['or-teacher','teacher']]){await admin.createUser({uid,email:email(uid),password});await db.doc(base+'/members/'+uid).set({uid,schoolId:sid,role,active:true})}
 const auth=webAuth(web),wdb=fs.getFirestore(web);
 connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});fs.connectFirestoreEmulator(wdb,'127.0.0.1',8081);
 await signInWithEmailAndPassword(auth,email('or-teacher'),password);
 for(const [c,list] of Object.entries(students)){
  const batch=db.batch();
  for(const {id,...rest} of list)batch.set(db.doc(base+'/students/'+id),rest);
  batch.set(db.doc(base+'/class_roster_manifests/'+c),buildDisplayRosterCandidate({schoolId:sid,classId:c,students:list}));
  const subjects=subjectNames.map(([name,creditHour],i)=>({id:'c'+c+'sub'+i,name,creditHour,components:iemisEntrySchema(c,'first',name).filter(x=>!x.readonly).map(x=>({key:x.key,name:x.name,fullMarks:x.max}))}));
  for(const s of subjects){
   const id=c+'_'+s.id+'_1st';
   batch.set(db.doc(base+'/subjects/'+s.id),{schoolId:sid,class:c,name:s.name,creditHour:s.creditHour,active:true});
   batch.set(db.doc(base+'/mark_settings/'+id),{id,schoolId:sid,classId:c,subjectId:s.id,examId:'1st',active:true,components:s.components});
   batch.set(db.doc(base+'/teacher_assignments/'+[sid,'or-teacher',c,s.id].join(':')),{schoolId:sid,uid:'or-teacher',classId:c,subjectId:s.id,active:true});
  }
  await batch.commit();
  // Class 8: one subject is not saved yet, so nobody in the class is complete.
  for(const [j,s] of subjects.entries()){
   if(c==='8'&&j===3)continue;
   const drafts=list.map((st,i)=>({studentId:st.id,values:Object.fromEntries(s.components.map(k=>[k.key,Math.round(k.fullMarks*(.55+(i*7%40)/100))]))}));
   await saveTeacherMarksToMainLedger({db:wdb,api:fs,auth,actor:{uid:'or-teacher',schoolId:sid,role:'teacher',active:true},schoolId:sid,classId:c,subjectId:s.id,examId:'1st',loadedContext:{rosterVersion:1,components:s.components},drafts,expectedSaveRevision:0});
  }
 }
 const sources={
  'firebase-app.js':"export * from 'firebase/app';",
  'firebase-auth.js':"export * from 'firebase/auth'; import {getAuth as actual,connectAuthEmulator} from 'firebase/auth'; const seen=new WeakSet(); export function getAuth(app){const auth=actual(app);if(!seen.has(auth)){connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});seen.add(auth)}return auth}",
  'firebase-firestore.js':"export * from 'firebase/firestore'; import {getFirestore as actual,connectFirestoreEmulator} from 'firebase/firestore'; const seen=new WeakSet(); export function getFirestore(app){const db=actual(app);if(!seen.has(db)){connectFirestoreEmulator(db,'127.0.0.1',8081);seen.add(db)}return db}",
  'firebase-firestore-lite.js':"export * from 'firebase/firestore/lite'; import {getFirestore as actual,connectFirestoreEmulator} from 'firebase/firestore/lite'; const seen=new WeakSet(); export function getFirestore(app){const db=actual(app);if(!seen.has(db)){connectFirestoreEmulator(db,'127.0.0.1',8081);seen.add(db)}return db}"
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
   // Same rewrite as v47/firebase.json.
   if(/^\/result(?:\/[^/]*)?$/.test(new URL(url).pathname)&&url.startsWith(origin))return route.continue({url:origin+'/result.html'});
   if(url===origin+'/school-firebase-client.mjs')return route.fulfill({contentType:'application/javascript',body:(await readFile(join(root,'school-firebase-client.mjs'),'utf8')).replaceAll('smss-exam-portal-v47',projectId)});
   return /^http:\/\/127\.0\.0\.1:(8081|9099)\//.test(url)||url.startsWith(origin+'/')?route.continue():route.abort();
  });
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(20000);
  return {context,page,errors};
 };
 const a=await session({viewport:{width:1280,height:900}}),p=a.page;
 p.on('dialog',d=>d.accept());
 await p.goto(origin+'/');await p.waitForFunction(()=>!document.getElementById('dashboardLogin').disabled);
 await p.locator('#dashboardSchool').fill(sid);await p.locator('#dashboardEmail').fill(email('or-admin'));await p.locator('#dashboardPassword').fill(password);
 await p.locator('#dashboardLogin').click();await p.waitForFunction(()=>!document.getElementById('dashboardMetricCards').hidden);
 const goto=async file=>{await p.locator('#verifiedSidebar a[href="./'+file+'"]').first().evaluate(link=>link.click())};
 assert.equal(await p.locator('a[href="./teacher-draft-review.html"]').count(),0,'Marks Review is in no menu');
 await goto('online-result-publish.html');
 const page=p.locator('#nativeOnlineResult'),status=page.locator('#status');await page.locator('#classId:enabled').waitFor();
 assert.equal(await page.locator('#term').inputValue(),'','no exam is chosen beforehand');assert.equal(await page.locator('#examYear').inputValue(),'2083');await page.locator('#term').selectOption('1st');
 const open=async c=>{if(!await page.locator('#term').inputValue())await page.locator('#term').selectOption('1st');await page.locator('#classId').selectOption('');await page.locator('#classId').selectOption(c);await page.locator('#publish').waitFor()};
 const act=async(id,want)=>{await page.locator('#'+id).click();await status.filter({hasText:want}).waitFor();await page.locator('#classId:enabled').waitFor();return status.textContent()};
 const only=async(...ids)=>{for(const id of await page.locator('#students input[value]:checked').evaluateAll(x=>x.map(e=>e.value)))await page.locator('#students input[value='+id+']').uncheck();for(const id of ids)await page.locator('#students input[value='+id+']').check()};
 const versionOf=async id=>(await catalog()).versions[id];
 const catalog=async()=>(await db.doc(base+'/released_exam_catalog/current').get()).data();
 const sheets=async()=>(await db.collection(base+'/released_sheets').get()).size;

 await page.locator('#overview').filter({hasText:'अहिले कुनै कक्षाको नतिजा Online मा छैन'}).waitFor();
 // Every class is on the page as a button; a tap opens its student list, and another class can be chosen again.
 await mkdir(shots,{recursive:true});assert.equal(await page.locator('#classes button:enabled').count(),12);
 await page.locator('#classes button').filter({hasText:'Class 6'}).click();await page.locator('#publish').waitFor();assert.equal(await page.locator('#students input[value]').count(),3);assert.equal(await page.locator('#classPick').isVisible(),false);
 await page.locator('#otherClass').click();await page.locator('#classPick').waitFor();assert.equal(await page.locator('#work').isVisible(),false);
 await p.waitForFunction(()=>!document.elementFromPoint(innerWidth/2,innerHeight/2)?.closest('[id*=splash i],[class*=splash i]'));
 await p.setViewportSize({width:390,height:800});await page.screenshot({path:shots+'/publish-classes-phone.png'});await p.setViewportSize({width:1280,height:900});
 // A class stays usable after a student's name is corrected; other list changes are named, not just "failed".
 {
  const list=db.doc(base+'/class_roster_manifests/6'),student=db.doc(base+'/students/c6s01'),pick=async()=>{await page.locator('#classId').selectOption('');await page.locator('#classId').selectOption('6')};
  await student.update({name:'Anita Raai',nameEnglish:'Anita Raai'});await list.update({version:2,'names.c6s01':'Anita Raai',lastRenamed:'c6s01'});
  await open('6');assert.match(await page.locator('#students').textContent(),/Anita Raai/);
  await student.update({active:false});await list.update({version:3});await pick();await status.filter({hasText:'निष्क्रिय'}).waitFor();await student.update({active:true});
 }
 await open('6');assert.equal(await page.locator('#students input:checked').count(),0,'nobody is chosen beforehand');assert.equal(await page.locator('#publish').isDisabled(),true);
 await page.locator('#chooseAll').check();assert.match(await page.locator('#publish').textContent(),/३ विद्यार्थीको/);
 await act('publish','Super Admin');
 assert.equal(await sheets(),0);assert.equal(await catalog(),undefined);
 console.log('PASS publishing refused while the school switch is off; nothing written');
 await db.doc(base).update({onlineResultPublishingEnabled:true});

 // Chosen students; and a class whose marks are not complete.
 await only('c6s02');await act('publish','१ विद्यार्थीको नतिजा प्रकाशन भयो');assert.equal(await sheets(),1);
 await only('c6s03');await act('publish','१ विद्यार्थीको नतिजा प्रकाशन भयो');assert.equal(await sheets(),2);
 assert.match(await page.locator('#state').textContent(),/२ \/ ३ विद्यार्थीको नतिजा Online मा छ/);assert.equal(await page.locator('#students .on').count(),2);
 assert.match(await page.locator('#classId option[value="6"]').textContent(),/Online/);
 await open('8');
 assert.equal(await page.locator('#publish').isDisabled(),true);assert.equal(await page.locator('#students input[value]:enabled').count(),0);
 assert.match(await page.locator('#students').textContent(),/Esha Magarअङ्क अपूरो/);assert.match(await page.locator('#state').textContent(),/Science and Technology/);
 console.log('PASS chosen students published one at a time; a class with a missing subject names it and cannot be published');

 // One class in one tap: 39 of 40; the Nepali-only name is shown and does not block the class.
 await open('7');assert.match(await page.locator('#students').textContent(),/सीता राईअङ्ग्रेजी नाम छैन/);
 await page.locator('#chooseAll').check();await act('publish','३९ विद्यार्थीको नतिजा प्रकाशन भयो');
 const codes=(await db.doc(base+'/result_codes/7').get()).data().codes;
 assert.deepEqual(['c7s01','c7s02','c7s03','c7s04','c7s05','c7s06'].map(id=>codes[id]),['BAKH-7','BAKH-7-2','RA-7','SABK-7',undefined,'GITH-7']);
 const download=p.waitForEvent('download');await page.locator('#codes').click();
 const slips=await readFile(await (await download).path(),'utf8');assert.match(slips,/BAKH-7-2/);assert.match(slips,/सीता राई<\/td><td[^>]*>—/);
 console.log('PASS one class: 39 published, codes for one-word/initials/same-letter names, Nepali-only name reported');

 // All classes.
 const all=await act('publishAll',/कक्षा १०:/);
 assert.match(all,/कक्षा ६: ३ प्रकाशित/);assert.match(all,/कक्षा ७: ३९ प्रकाशित/);assert.match(all,/कक्षा ८: अङ्क अपूरो/);
 assert.deepEqual(Object.keys((await catalog()).versions).sort(),['2083_6_1st','2083_7_1st']);assert.equal((await catalog()).exams.find(e=>e.id==='2083_7_1st').students.length,39);const six=await versionOf('2083_6_1st');
 console.log('PASS all classes: complete classes published, incomplete class left out');

 // The school's own Grade Sheet: final after publication, still marked where it is not published.
 await goto('grade-sheet.html');const sheet=p.locator('#nativeGradeReport[data-route="grade-sheet"]');await sheet.locator('#reportArea').waitFor();
 const body=sheet.frameLocator('#sheetFrame').locator('body');
 for(const [c,published] of [['7',true],['8',false]]){
  await sheet.locator('#schoolClass').selectOption(c);await sheet.locator('#term').selectOption('1st');await sheet.locator('#load').click();
  await sheet.locator('#sheetPublished').filter({hasText:published?'नतिजा प्रकाशित छ':'प्रकाशन भएको छैन'}).waitFor();await body.getByText('PROGRESS REPORT CARD').first().waitFor();
  const text=await body.textContent();if(published)assert.doesNotMatch(text,/UNAPPROVED|NOT VALID/);else assert.match(text,/UNAPPROVED/);
 }
 assert.equal(await sheet.locator('#onlineResultPublish').count(),0);
 await goto('mark-ledger.html');const ledger=p.locator('#nativeGradeReport[data-route="mark-ledger"]');await ledger.locator('#reportArea').waitFor();
 assert.doesNotMatch(await ledger.evaluate(e=>e.shadowRoot.querySelector('main').textContent),/आन्तरिक समीक्षा/);
 console.log('PASS published class prints the final Grade Sheet, unpublished class stays marked; ledger has no standing notice');

 // Printing: every page is a real PDF of what the print window shows.
 {
  const dot='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
  await db.doc(base+'/login_branding/main').set({schoolId:sid,version:1,logo:dot,banner:''});
  const printed=async(button,name)=>{
   const [w]=await Promise.all([a.context.waitForEvent('page'),button.click()]);await w.waitForLoadState();await w.evaluate(()=>document.fonts.ready);
   const pdf=await w.pdf({preferCSSPageSize:true,printBackground:true,path:shots+'/'+name+'.pdf'}),raw=pdf.toString('latin1'),box=raw.match(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)/);
   const wide=Number(box[1])>Number(box[2]),long=Math.max(Number(box[1]),Number(box[2]));assert.ok(Math.abs(long-841.89)<3,'A4 paper: '+name);
   await w.emulateMedia({media:'print'});
   // Nothing may be wider than the paper inside its margins.
   const over=await w.evaluate(()=>[...document.querySelectorAll('table,.sheet,.wall')].reduce((n,e)=>Math.max(n,e.getBoundingClientRect().width),0)*25.4/96);
   assert.ok(over<=(wide?285:194),name+' is '+over+'mm wide');
   return {w,wide,pages:(raw.match(/\/Type\s*\/Page\b/g)||[]).length};
  };
  await goto('grade-sheet.html');const g=p.locator('#nativeGradeReport[data-route="grade-sheet"]');await g.locator('#reportArea').waitFor();
  await g.locator('#schoolClass').selectOption('7');await g.locator('#term').selectOption('1st');await g.locator('#load').click();await g.locator('#printClassSheets:enabled').waitFor();
  assert.match(await g.frameLocator('#sheetFrame').locator('html').innerHTML(),/size:A4 portrait/);assert.equal(await g.frameLocator('#sheetFrame').locator('img.school-logo').count(),1);
  let r=await printed(g.locator('#printClassSheets'),'class-one-per-page');assert.deepEqual([r.pages,r.wide],[40,false]);assert.equal(await r.w.locator('.sheet').count(),40);
  assert.equal(await r.w.locator('.sheet').filter({hasText:'UNAPPROVED'}).count(),1,'only the student who is not published keeps the notice');await r.w.close();
  await g.locator('#sheetLayout').selectOption('2');await g.locator('#printClassSheets:enabled').waitFor();
  r=await printed(g.locator('#printClassSheets'),'class-two-per-page');assert.deepEqual([r.pages,r.wide],[20,true]);await r.w.close();
  console.log('PASS whole class Grade Sheets: 40 A4 pages with one student, 20 with two');

  for(const [route,kind] of [['mark-ledger','MARKWISE LEDGER'],['grade-ledger','GRADEWISE LEDGER']]){
   await goto(route+'.html');const l=p.locator('#nativeGradeReport[data-route="'+route+'"]');await l.locator('#reportArea').waitFor();
   await l.locator('#schoolClass').selectOption('7');await l.locator('#term').selectOption('1st');assert.equal(await l.locator('#printLedger').isEnabled(),false);
   await l.locator('#load').click();await l.locator('#printLedger:enabled').waitFor();
   // On the screen a marks column is about as wide as its heading, not stretched across the page.
   const widest=await l.locator('#gradeOutput table').evaluate(t=>Math.max(...[...t.tBodies[0].rows[0].cells].slice(-3).map(c=>c.getBoundingClientRect().width)));assert.ok(widest<130,'column '+widest);
   assert.ok(await l.locator('#gradeOutput tbody tr').first().evaluate(row=>row.getBoundingClientRect().height)<45,'names stay on one line');
   await l.locator('#gradeOutput').screenshot({path:shots+'/'+route+'-screen.png'});
   r=await printed(l.locator('#printLedger'),route);assert.ok(r.pages<=2);const text=await r.w.locator('body').textContent();assert.ok(text.includes(kind));
   assert.equal(await r.w.locator('tbody tr').count(),40);assert.match(await r.w.locator('thead').textContent(),/^S\.N\.Student NameRoll \/ Symbol No\./);assert.deepEqual(await r.w.locator('.signatures span').allTextContents(),['Class Teacher','Exam Coordinator','Head Teacher']);await r.w.close();
  }
  console.log('PASS Mark Ledger and Grade Ledger print on A4 with close columns');

  const l=p.locator('#nativeGradeReport[data-route="grade-ledger"]'),gpa=await l.locator('#gradeOutput tbody tr').first().locator('td').last().textContent();
  // Manage Exam > Wall Result: its own menu item, without the ledger buttons.
  assert.equal(await l.locator('#wallResult').count(),0);
  await goto('grade-ledger.html#wall');await p.locator('#nativeGradeReport[data-wall] #wallResult').waitFor();assert.equal(await l.locator('#load').isVisible(),false);
  await l.locator('#schoolClass').selectOption('7');await l.locator('#term').selectOption('1st');await l.locator('#wallLanguage').selectOption('en');
  r=await printed(l.locator('#wallClass'),'wall-one-class');assert.equal(r.pages,1);
  assert.equal(await r.w.locator('.cols tbody tr').first().locator('td').last().textContent(),gpa,'wall GPA is the ledger GPA');assert.match(await r.w.locator('body').textContent(),/Babukrishna Khanal/);assert.match(await r.w.locator('.say').textContent(),/First Terminal Examination of the academic year 2083 B\.S\. for the students of Class 7/);await r.w.close();
  await l.locator('#wallLanguage').selectOption('ne');r=await printed(l.locator('#wallClass'),'wall-nepali');assert.equal(r.pages,1);
  assert.match(await r.w.locator('.say').textContent(),/शैक्षिक सत्र २०८३ को प्रथम त्रैमासिक परीक्षामा सम्मिलित कक्षा ७/);assert.deepEqual(await r.w.locator('.wall footer span').allTextContents(),['कक्षा शिक्षक','परीक्षा संयोजक','प्रधानाध्यापक']);await r.w.close();
  await l.locator('#wallLanguage').selectOption('both');
  r=await printed(l.locator('#wallAll'),'wall-all-classes');assert.equal(r.pages,2);
  assert.deepEqual(await r.w.locator('.wall h2').allTextContents(),['RESULT : CLASS 6','RESULT : CLASS 7']);assert.deepEqual(await r.w.locator('.wall footer').first().locator('span').allTextContents(),['Class Teacher','Exam Coordinator','Head Teacher']);await r.w.close();
  await l.locator('#wallAll:enabled').waitFor();const said=await l.locator('#wallStatus').textContent();assert.match(said,/२|2 कक्षाको नतिजा तयार छ/);assert.match(said,/कक्षा 8 — अङ्क अपूरो/);
  assert.equal(await l.locator('#schoolClass').inputValue(),'7');
  await p.setViewportSize({width:390,height:800});await l.screenshot({path:shots+'/grade-ledger-phone.png'});await p.setViewportSize({width:1280,height:900});
  await db.doc(base+'/login_branding/main').delete();
  console.log('PASS wall result: one class and all classes, GPA equal to the ledger, incomplete class named and left out');
 }

 // Parent on a phone. The results above were published before the school had a logo; it must still appear.
 const logo='data:image/png;base64,'+(await readFile(new URL('../icon-192.png',import.meta.url))).toString('base64');assert.ok(logo.length<120000);
 await db.doc(base+'/login_branding/main').set({schoolId:sid,version:1,logo,banner:''});
 await mkdir(shots,{recursive:true});
 for(const width of [320,360,390,430]){
  const s=await session({viewport:{width,height:800},isMobile:true,hasTouch:true,deviceScaleFactor:2}),q=s.page;
  await q.goto(origin+'/');await q.waitForFunction(()=>!document.getElementById('dashboardLogin').disabled);
  await q.locator('#dashboardSchool').fill(sid);await q.locator('#onlineResultToggle').tap();
  const message=q.locator('#onlineResultMessage');
  await q.waitForFunction(()=>document.getElementById('onlineResultYear').options.length>1);
  const find=async(c,code,want)=>{
   await q.locator('#onlineResultYear').selectOption('2083');await q.locator('#onlineResultClass').selectOption(c);
   await q.locator('#onlineResultExam').selectOption({label:'First Term'});await q.locator('#onlineResultCode').fill(code);
   await q.locator('#onlineResultSearchBtn').tap();if(want)await message.filter({hasText:want}).waitFor();else await q.locator('#onlineResultOutput iframe').waitFor();
  };
  await find('7','XXXX-7','Result Code मिलेन');assert.equal(await q.locator('#onlineResultOutput iframe').count(),0);
  const people=[['7','bakh 7','Babukrishna Khanal'],['7','BAKH-7-2','Bal Bahadur Khatri'],['7','ra7','Ram'],['6','BIKA-6','Bimal Karki']];
  for(const [i,[c,code,name]] of people.entries()){
   await find(c,code,null);
   const body=q.frameLocator('#onlineResultOutput iframe').locator('body');
   await body.getByText(name,{exact:true}).first().waitFor();assert.doesNotMatch(await body.textContent(),/UNAPPROVED|NOT VALID/);
   // Only the sheet and its two buttons are on the screen; Back (button or phone) returns to the form.
   assert.equal(await q.locator('.portal-shell').isVisible(),false);assert.equal(await q.evaluate(()=>scrollY),0);
   if(i<people.length-1){
    if(i%2)await q.goBack();else await q.locator('.online-result-bar button').first().tap();
    await q.locator('#onlineResultCode').waitFor();assert.equal(await q.locator('#onlineResultOutput iframe').count(),0);
    assert.equal(await q.evaluate(()=>!!history.state?.onlineResult),false);
   }
  }
  await q.waitForTimeout(300);
  const mark=await q.evaluate(()=>{const d=document.querySelector('#onlineResultOutput iframe').contentDocument,all=d.querySelectorAll('.sheet .school-logo'),i=all[0],box=e=>e.getBoundingClientRect(),r=box(i),p=box(d.querySelector('.sheet'));
   const text=d.createRange();text.selectNodeContents(d.querySelector('.card-head h1'));const t=box(text);
   return {count:all.length,src:i.getAttribute('src'),drawn:i.complete&&i.naturalWidth>0,at:[(r.left-p.left)/p.width,(r.top-p.top)/p.height,r.width/p.width],clear:t.left-r.right,ribbon:(b=>b.left+b.width*41/1940-r.right)(box(d.querySelector('.ribbon')))}});
  assert.equal(mark.count,1);assert.equal(mark.src,logo);assert.ok(mark.drawn&&mark.at[0]<.1&&mark.at[1]<.1&&mark.at[2]>.1&&mark.clear>=0&&mark.ribbon>=0,'School Profile logo, top left: '+JSON.stringify({...mark,src:''}));
  const fit=await q.evaluate(()=>{const f=document.querySelector('#onlineResultOutput iframe'),d=f.contentDocument,e=d.documentElement,r=d.querySelector('.sheet').getBoundingClientRect(),b=f.getBoundingClientRect(),h=f.parentElement.getBoundingClientRect(),css=s=>d.defaultView.getComputedStyle(d.querySelector(s)),size=s=>parseFloat(css(s).fontSize);
   return {pageFits:document.documentElement.scrollWidth<=innerWidth,left:b.left,right:b.right,scale:b.width/f.clientWidth,sheetOnScreen:r.width*b.width/f.clientWidth,holderCut:b.bottom-h.bottom,sideways:e.scrollWidth-e.clientWidth,below:e.scrollHeight-e.clientHeight,remarks:size('.remark-box'),remarkHeight:d.querySelector('.remark-box').getBoundingClientRect().height,remarkTop:css('.remark-box').borderTopWidth,remarkGap:d.querySelector('.remark-box').getBoundingClientRect().top-d.querySelector('.marks-table').getBoundingClientRect().bottom,subject:size('.marks-table td'),watermark:size('.wm'),adjust:css('html').webkitTextSizeAdjust??css('html').textSizeAdjust,lines:[...new Set([...d.querySelectorAll('.marks-table td,.grade-scale td')].map(x=>d.defaultView.getComputedStyle(x).borderBottomWidth))],buttons:[...document.querySelectorAll('.online-result-bar button')].map(x=>x.getBoundingClientRect().height)}});
  console.log('phone '+width+': '+JSON.stringify(fit));
  await q.screenshot({path:shots+'/phone-'+width+'.png',fullPage:true});
  // HD JPG and PDF files (300 dpi, one A5 page), and Print of the sheet only.
  const file=async label=>{const wait=q.waitForEvent('download');await q.locator('.online-result-bar button',{hasText:label}).tap();const d=await wait;return {name:d.suggestedFilename(),path:await d.path(),bytes:await readFile(await d.path())}};
  const jpg=await file('JPG'),pdf=await file('PDF');
  assert.equal(jpg.name,'Grade-Sheet-Bimal-Karki-2083-Class-6.jpg');assert.equal(pdf.name,'Grade-Sheet-Bimal-Karki-2083-Class-6.pdf');
  const size=await q.evaluate(async b=>{const i=await createImageBitmap(new Blob([new Uint8Array(b)]));return [i.width,i.height]},[...jpg.bytes]);assert.deepEqual(size,[1748,2480]);
  // The logo is in the JPG (and so in the PDF): its corner is not blank paper.
  const ink=await q.evaluate(async b=>{const i=await createImageBitmap(new Blob([new Uint8Array(b)])),c=new OffscreenCanvas(i.width,i.height).getContext('2d');c.drawImage(i,0,0);const mm=i.width/148,x=c.getImageData(13*mm,15*mm,14*mm,14*mm).data;let n=0;for(let k=0;k<x.length;k+=4)if(Math.min(x[k],x[k+1],x[k+2])<200)n++;return n/(x.length/4)},[...jpg.bytes]);
  assert.ok(ink>.1,'logo in the JPG: '+ink);
  assert.equal(pdf.bytes.subarray(0,8).toString(),'%PDF-1.4');assert.ok(pdf.bytes.includes(jpg.bytes),'PDF holds the same HD picture');
  assert.equal(await q.locator('.online-result-note').isVisible(),false);
  if(width===390){await writeFile(shots+'/grade-sheet-hd.jpg',jpg.bytes);await writeFile(shots+'/grade-sheet-hd.pdf',pdf.bytes)}
  assert.equal(await q.evaluate(()=>{const f=document.querySelector('#onlineResultOutput iframe');let n=0;f.contentWindow.print=()=>{n++};document.querySelector('.online-result-bar button:last-child').click();return n}),1,'Print prints the sheet frame');
  // The Remarks box follows its text: narrow for a short remark, wrapped inside the sheet for a long one.
  const remark=await q.evaluate(()=>{const d=document.querySelector('#onlineResultOutput iframe').contentDocument,b=d.querySelector('.remark-box'),t=b.querySelector('span'),w=d.querySelector('.marks-table').getBoundingClientRect().width,own=t.textContent;
   const at=s=>{t.textContent=s;const r=b.getBoundingClientRect();return [r.width/w,r.height]},r={own:at(own),short:at('Good.'),long:at('Very good work this term. '.repeat(8))};t.textContent=own;return r});
  console.log('remark '+width+': '+JSON.stringify(remark));
  assert.ok(remark.short[0]<remark.own[0]&&remark.own[0]<.8&&remark.long[0]>.9&&remark.long[0]<=1.01&&remark.long[1]>remark.own[1]*1.5,'Remarks box follows its text');
  assert.ok(fit.pageFits,'page must not scroll sideways');assert.ok(fit.sideways<=1&&fit.below<=1&&fit.holderCut<=1,'whole sheet must be visible');
  assert.ok(fit.left>=0&&fit.right<=width+.5&&fit.sheetOnScreen>=width-14,'sheet must fill the screen width');
  assert.ok(fit.watermark<fit.subject&&fit.remarks<=fit.subject*1.2,'text sizes must match the table');assert.equal(fit.adjust,'100%');
  assert.deepEqual(fit.lines,['1px'],'table lines');assert.ok(fit.remarkGap>=6&&fit.remarkTop==='1px'&&fit.remarkHeight<=24,'Remarks has its own box, one line high');assert.ok(fit.buttons.length===4&&fit.buttons.every(h=>h>=44));
  assert.deepEqual(s.errors,[]);await s.context.close();
 }
 console.log('PASS parent opens only the matching result on 320–430px phones; wrong code refused');

 // The school's own Online Result link: no login page, also on a device where the Admin is signed in.
 const linkOf=()=>page.locator('#link').inputValue();
 let withLogo=true;
 const openLink=async(q,width)=>{
  await q.waitForFunction(()=>document.getElementById('onlineResultYear').value==='2083');
  assert.equal(await q.locator('#dashboardSchool').isVisible(),false);assert.match(await q.locator('#schoolLine').textContent(),new RegExp(sid));
  assert.equal(await q.locator('input[type=password],input[type=email]').count(),0,'no login on this page');
  if(width)await q.screenshot({path:shots+'/link-page-'+width+'.png',fullPage:true});
  await q.locator('#onlineResultClass').selectOption('7');await q.locator('#onlineResultExam').selectOption({label:'First Term'});
  await q.locator('#onlineResultCode').fill('XXXX-7');await q.locator('#onlineResultCode').press('Enter');await q.locator('#onlineResultMessage').filter({hasText:'Result Code मिलेन'}).waitFor();
  await q.locator('#onlineResultCode').fill('BAKH-7');await q.locator('#onlineResultSearchBtn').click();
  await q.frameLocator('#onlineResultOutput iframe').locator('body').getByText('Babukrishna Khanal',{exact:true}).first().waitFor();
  assert.equal(await q.locator('.result-page').isVisible(),false);await q.waitForTimeout(300);
  assert.equal(await q.frameLocator('#onlineResultOutput iframe').locator('.sheet .school-logo').count(),withLogo?1:0);
  assert.equal(await q.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  if(width)await q.screenshot({path:shots+'/link-result-'+width+'.png',fullPage:true});
  await q.goBack();await q.locator('#onlineResultCode').waitFor();assert.equal(new URL(q.url()).pathname,'/result/'+sid);
 };
 await goto('online-result-publish.html');await page.locator('#classId:enabled').waitFor();
 assert.equal(await linkOf(),'https://smss.babukrishnakhanal.com.np/result/'+sid);
 await a.context.grantPermissions(['clipboard-read','clipboard-write'],{origin});
 await page.locator('#copyLink').click();await page.locator('#linkNote').filter({hasText:'Copy भयो'}).waitFor();assert.equal(await p.evaluate(()=>navigator.clipboard.readText()),await linkOf());
 for(const width of [320,390,430]){
  // A school without a logo: the result opens as before.
  if(width===430){await db.doc(base+'/login_branding/main').delete();withLogo=false}
  const s=await session({viewport:{width,height:800},isMobile:true,hasTouch:true,deviceScaleFactor:2});
  await s.page.goto(origin+'/result/'+sid);await openLink(s.page,width);
  if(width===390){
   // Without a school in the address the page asks for the IEMIS ID; nothing is guessed.
   await s.page.goto(origin+'/result');await s.page.locator('#dashboardSchool').fill(sid);await s.page.locator('#dashboardSchool').press('Tab');
   await s.page.waitForFunction(()=>document.getElementById('onlineResultYear').options.length>1);
   await s.page.goto(origin+'/result/99999');await s.page.locator('#onlineResultMessage').filter({hasText:'प्रकाशित भएको छैन'}).waitFor();
  }
  assert.deepEqual(s.errors,[]);await s.context.close();
 }
 {const q=await a.context.newPage(),errors=[];q.on('pageerror',e=>errors.push(e.message));await q.goto(origin+'/result/'+sid);await openLink(q);assert.deepEqual(errors,[]);await q.close()}
 assert.equal(await p.locator('#nativeOnlineResult #classId').isEnabled(),true,'Admin stays signed in');
 console.log('PASS school result link opens the form without login, also beside a signed-in Admin; copy button gives the exact link');

 await goto('online-result-publish.html');await page.locator('#classId:enabled').waitFor();await open('7');await only('c7s03','c7s04');
 await mkdir(shots,{recursive:true});await page.screenshot({path:shots+'/publish-page.png'});
 await p.setViewportSize({width:390,height:800});await page.screenshot({path:shots+'/publish-page-phone.png'});
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);await p.setViewportSize({width:1280,height:900});
 const before=await sheets();await act('remove','२ विद्यार्थीको नतिजा Online बाट हटाइयो');assert.equal(await sheets(),before-2);assert.match(await page.locator('#state').textContent(),/३७ \/ ४०/);
 await page.locator('#chooseAll').check();await act('remove','३७ विद्यार्थीको');assert.equal(await versionOf('2083_7_1st'),undefined);assert.equal(await versionOf('2083_6_1st'),six);
 await only('c7s01');await act('publish','१ विद्यार्थीको नतिजा प्रकाशन भयो');assert.match(await page.locator('#state').textContent(),/१ \/ ४०/);
 await act('removeAll','सबै नतिजा Online बाट हटाइयो');assert.deepEqual((await catalog()).versions,{});assert.match(await page.locator('#overview').textContent(),/छैन/);
 assert.deepEqual(a.errors,[]);
 console.log('PASS withdraw chosen students, a whole class and everything; others stay; one student can be published again alone');
 // Marks from V46 stay out of the form; one button saves every complete subject to the Main Ledger.
 {
  const list=['Hari Magar','Isha Lama','Jeevan Rai'].map((n,i)=>({id:'c4s0'+(i+1),schoolId:sid,class:'4',active:true,rollNo:i+1,name:n,nameEnglish:n})),batch=db.batch();
  for(const {id,...rest} of list)batch.set(db.doc(base+'/students/'+id),rest);
  batch.set(db.doc(base+'/class_roster_manifests/4'),buildDisplayRosterCandidate({schoolId:sid,classId:'4',students:list}));
  const score=(i,j)=>20+i*5+j;
  for(const [j,name] of ['Nepali','English','Mathematics'].entries()){
   const subjectId='c4sub'+j,id='4_'+subjectId+'_1st',schema=Object.fromEntries(iemisEntrySchema('4','first',name).map(x=>[x.key,x.name]));
   batch.set(db.doc(base+'/subjects/'+subjectId),{schoolId:sid,class:'4',name,creditHour:5,active:true});
   batch.set(db.doc(base+'/mark_settings/'+id),{id,schoolId:sid,classId:'4',subjectId,examId:'1st',active:true,components:[{key:'count',name:schema.count,fullMarks:10},{key:'obtained',name:schema.obtained,fullMarks:40}]});
   for(const [i,st] of list.entries()){
    if(j===2&&i===2)continue; // Mathematics stays incomplete
    const absent=j===1&&i===2;
    batch.set(db.doc(base+'/marks/old_'+subjectId+'_'+st.id),{schoolId:sid,class:'4',term:'1st',termKey:'first',examId:'1st',academicYear:'2083',subject:name,subjectId,studentId:st.id,isAbsent:absent,
     scores:[{name:schema.count,fullMarks:10,obtained:null},{name:schema.full??'Full Marks',fullMarks:40,obtained:null},{name:schema.obtained,fullMarks:40,obtained:absent?null:score(i,j)}],totalObtained:absent?0:score(i,j),totalFullMarks:absent?0:40});
   }
  }
  await batch.commit();
  const oldBefore=(await db.collection(base+'/marks').get()).docs.map(d=>JSON.stringify(d.data())).sort();
  await p.evaluate(()=>document.querySelector('#verifiedSidebar a[href="./marks-entry.html"]').click());
  const marks=p.locator('#nativeMarksEntry');await marks.locator('#schoolClass').selectOption('4');await marks.locator('#term').selectOption('1st');
  await marks.locator('#v46GridLoad:enabled').click();
  await marks.locator('[data-grid-all-subjects]').check();
  const cells=marks.locator('#v46GridBody input[data-grid-key]:enabled');
  assert.ok((await cells.evaluateAll(all=>all.map(x=>x.value))).every(v=>v===''),'old V46 marks are not filled in');
  const shown=(await marks.locator('.iemis-subject-picker label:has([data-grid-subject])').allTextContents()).map(x=>x.trim());
  for(const [j,name] of ['Nepali','English','Mathematics'].entries())for(let i=0;i<3;i++){
   const at='[data-grid-si="'+i+'"][data-grid-sj="'+shown.indexOf(name)+'"]';
   if(j===2&&i===2)continue; // Mathematics stays incomplete
   if(j===1&&i===2){await marks.locator('#v46GridBody input[data-grid-absent]'+at).check();continue}
   await marks.locator('#v46GridBody input[data-grid-key="count"]'+at).fill('10');
   await marks.locator('#v46GridBody input[data-grid-key="obtained"]'+at).fill(String(score(i,j)));
  }
  try{await marks.locator('#v46GridSaveAll:enabled').filter({hasText:'तयार 2 विषय'}).waitFor()}
  catch(e){console.log('Save-all state (synthetic): '+JSON.stringify(await marks.evaluate(h=>{const r=h.shadowRoot,b=r.getElementById('v46GridSaveAll');return {button:b.textContent,hidden:b.hidden,disabled:b.disabled,status:r.getElementById('v46GridStatus').textContent,missing:r.getElementById('v46GridMissingSettings').textContent,cells:[...r.querySelectorAll('#v46GridBody input[data-grid-key]')].map(x=>x.value).join(',')}})));throw e}
  const fits=await marks.locator('#v46GridSaveAll').evaluate(b=>{const r=b.getBoundingClientRect();return r.height>=44&&r.right<=innerWidth});assert.ok(fits);
  await mkdir(shots,{recursive:true});await marks.locator('#work').screenshot({path:shots+'/save-all-computer.png'});await p.setViewportSize({width:390,height:800});await marks.locator('#work').screenshot({path:shots+'/save-all-phone.png'});await p.setViewportSize({width:1280,height:900});
  await marks.locator('#v46GridSaveAll').click();
  await marks.locator('#v46GridStatus').filter({hasText:'2 विषय सुरक्षित भयो'}).waitFor();
  assert.match(await marks.locator('#v46GridStatus').textContent(),/अङ्क भर्न बाँकी: Mathematics/);
  const ledger=async j=>(await db.doc(base+'/spark_reviewed_class_saves/4_c4sub'+j+'_1st').get()).data();
  const nepali=await ledger(0),english=await ledger(1);
  assert.deepEqual(list.map(st=>nepali.draft.entries.find(e=>e.studentId===st.id).values.obtained),[20,25,30]);
  assert.equal(english.draft.entries.find(e=>e.studentId==='c4s03').isAbsent,true);assert.equal(await ledger(2),undefined,'incomplete subject must not be saved');
  assert.deepEqual((await db.collection(base+'/marks').get()).docs.map(d=>JSON.stringify(d.data())).sort(),oldBefore,'earlier marks stay untouched');
  await marks.locator('#v46GridSaveAll').waitFor({state:'hidden'});
  // Bring Earlier Marks: the same for a whole term, shown first and written only after Save.
  {
   const next=db.batch(),V=(await db.collection(base+'/marks').where('class','==','4').get()).docs;
   for(const j of [0,1,2]){const id='4_c4sub'+j,cfg=(await db.doc(base+'/mark_settings/'+id+'_1st').get()).data();next.set(db.doc(base+'/mark_settings/'+id+'_2nd'),{...cfg,id:id+'_2nd',examId:'2nd'})}
   for(const d of V){const mark={...d.data(),term:'2nd',termKey:'second',examId:'2nd'};if(mark.subjectId==='c4sub2')delete mark.subjectId;next.set(db.doc(base+'/marks/second_'+d.id),mark)} // Mathematics was not on the list when copied: name only
   await next.commit();
   const kept=async()=>JSON.stringify(await Promise.all(['marks','members','teacher_assignments'].map(async n=>(await db.collection(base+'/'+n).get()).docs.map(d=>[d.id,JSON.stringify(d.data())]).sort()))),before=await kept();
   const first=JSON.stringify([await ledger(0),await ledger(1)]),second=async j=>(await db.doc(base+'/spark_reviewed_class_saves/4_c4sub'+j+'_2nd').get()).data();
   await marks.locator('[aria-controls=earlierMarks]').click();const box=marks.locator('#earlierMarks');
   await box.locator('#earlierTerm').selectOption('2nd');await box.locator('#earlierCheck').click();
   await box.locator('#earlierStatus').filter({hasText:'पुरानो पोर्टलमा '+V.length+' अङ्क छन्'}).waitFor();
   assert.match(await box.locator('#earlierList').innerText(),/Nepali, English, Mathematics/);assert.match(await box.locator('#earlierList').innerText(),/Mathematics.*1 विद्यार्थीको अङ्क पुरानो पोर्टलमै छैन: Jeevan Rai/);
   assert.equal(await second(0),undefined,'looking writes nothing');
   await box.locator('#earlierSave').click();await box.locator('#earlierStatus').filter({hasText:'3 विषय, 8 अङ्क यहाँ Save भयो र पुरानो अङ्कसँग मिल्यो'}).waitFor();
   const nep=await second(0),eng=await second(1);
   assert.deepEqual(list.map(st=>nep.draft.entries.find(e=>e.studentId===st.id).values.obtained),[20,25,30]);assert.equal(eng.draft.entries.find(e=>e.studentId==='c4s03').isAbsent,true);assert.deepEqual((await second(2)).draft.entries.map(e=>e.studentId).sort(),V.filter(d=>d.data().subjectId==='c4sub2').map(d=>d.data().studentId).sort(),'a subject with marks for a part of the class brings exactly those students');
   assert.equal(await kept(),before,'V46 marks, members and assignments unchanged');assert.equal(JSON.stringify([await ledger(0),await ledger(1)]),first,'marks saved earlier unchanged');
   assert.equal(await box.locator('#earlierSave').isHidden(),true,'nothing is offered twice');
   // Old marks show on no other screen now, but one that never came over is still found here.
   await box.locator('#earlierTerm').selectOption('1st');await box.locator('#earlierCheck').click();
   await box.locator('#earlierStatus').filter({hasText:'ल्याउन तयार: 2।'}).waitFor();assert.equal(await box.locator('#earlierSave').isVisible(),true);assert.match(await box.locator('#earlierList').innerText(),/Mathematics/);
   // A saved subject is compared mark by mark, and records nobody meets by class and term are named.
   const nepNow=await ledger(0),oldNep=V.filter(d=>d.data().subjectId==='c4sub0').map(d=>d.data())[0],entries=structuredClone(nepNow.draft.entries),at=entries.findIndex(e=>e.studentId===oldNep.studentId);entries[at].values.obtained=1;
   await db.doc(base+'/spark_reviewed_class_saves/4_c4sub0_1st').update({'draft.entries':entries});await db.doc(base+'/marks/lost_term').set({...oldNep,subject:'Hamro Dhunibeshi',term:'x1',termKey:'odd'});await db.doc(base+'/marks/lost_student').set({...oldNep,studentId:'nobody',studentName:'Left Example'});
   await box.locator('#earlierCheck').click();await box.locator('#earlierStatus').filter({hasText:'यहाँ फरक अङ्क भएका: '}).waitFor();
   const shown=(await box.locator('#earlierList').innerText()).replace(/\s+/g,' ');console.log(shown);
   assert.match(shown,/Different Marks/);assert.match(shown,/4 Hamro Dhunibeshi x1 1/);assert.match(shown,/Left Example \(हटाइएको\)/);assert.match(shown,/All Subjects/);
   await db.doc(base+'/spark_reviewed_class_saves/4_c4sub0_1st').update({'draft.entries':nepNow.draft.entries});for(const n of ['lost_term','lost_student'])await db.doc(base+'/marks/'+n).delete();
   // Marks saved under Second Term by mistake: offered, and copied to First Term only on the press; Second Term keeps them.
   const wrong=(await db.doc(base+'/spark_reviewed_class_saves/4_c4sub1_1st').get()),wrongDraft=(await db.doc(base+'/class_mark_drafts/4_c4sub1_1st').get()),old1=(await db.collection(base+'/marks').where('subjectId','==','c4sub1').where('term','==','1st').get()).docs;
   assert.equal((await db.doc(base+'/spark_reviewed_class_saves/4_c4sub1_2nd').get()).exists,true);
   await db.recursiveDelete(wrong.ref);await db.recursiveDelete(wrongDraft.ref);await db.recursiveDelete(db.doc(base+'/class_mark_draft_reviews/4_c4sub1_1st'));for(const d of old1)await d.ref.delete();
   const secondBefore=JSON.stringify(await second(1));
   await box.locator('#earlierCheck').click();await box.locator('#earlierStatus').filter({hasText:'अर्को Term मा Save भएका विषय: 1'}).waitFor();assert.equal(await ledger(1),undefined,'looking writes nothing');
   assert.match((await box.locator('#earlierList').innerText()).replace(/\s+/g,' '),/Copy to First Term 4 English Second Term 3/);
   await box.locator('.copyTerm').click();await box.locator('#earlierStatus').filter({hasText:'Class 4 English का 3 विद्यार्थीको अङ्क First Term मा आयो'}).waitFor();
   const pick=x=>x.draft.entries.map(e=>[e.studentId,e.isAbsent===true,Object.values(e.values??{})]).sort();assert.deepEqual(pick(await ledger(1)),pick(await second(1)));assert.equal(JSON.stringify(await second(1)),secondBefore,'Second Term untouched');assert.equal(await box.locator('.copyTerm').count(),0);
   for(const d of old1)await d.ref.set(d.data());
   console.log('PASS V46 marks brought into V47: shown first, saved and compared, students without marks named, roles and originals unchanged');
  }
  assert.deepEqual(a.errors,[]);
  console.log('PASS typed marks: old V46 marks not filled in, every complete subject saved with one button, incomplete subject named and left, original records unchanged');
 }
 // Students page: a corrected name stays the same student everywhere; a deleted student leaves nothing behind.
 {
  const gone=requireAdmin('firebase-admin/firestore').FieldValue.delete();
  for(const id of ['c6s01','c6s02','c6s03'])await db.doc(base+'/students/'+id).update({nameEnglish:gone,rollNo:id.slice(-1)});
  const b=db.batch();for(const id of ['c6s01','c6s02'])for(const date of ['2026-11-18','2026-11-19'])b.set(db.doc(base+'/attendance/'+date+'_'+id),{schoolId:sid,studentId:id,class:'6',date,present:true});await b.commit();
  await goto('online-result-publish.html');await page.locator('#classId:enabled').waitFor();await open('6');await page.locator('#chooseAll').check();await act('publish','३ विद्यार्थीको नतिजा प्रकाशन भयो');
  const oldCode=(await db.doc(base+'/result_codes/6').get()).data().codes.c6s01,online=await sheets(),ledger=async()=>JSON.stringify((await db.doc(base+'/spark_reviewed_class_saves/6_c6sub0_1st').get()).data().draft.entries);
  const marksBefore=await ledger();
  await goto('students.html');const view=p.locator('#nativeStudents');await view.locator('#studentClassFilter:enabled').selectOption('6');
  const line=name=>view.locator('#students tr').filter({hasText:name});
  await line('Anita Raai').getByRole('button',{name:'Edit',exact:true}).click();await view.locator('#editName').fill('Sunita Karki');await view.locator('#saveStudentEdit').click();
  await line('Sunita Karki').waitFor();assert.match(await view.locator('#message').textContent(),/सुरक्षित भयो/);
  assert.equal(await ledger(),marksBefore,'marks stay with the same student');assert.equal((await db.collection(base+'/attendance').where('studentId','==','c6s01').get()).size,2);
  await goto('online-result-publish.html');await page.locator('#classId:enabled').waitFor();await open('6');assert.match(await page.locator('#students').textContent(),/Sunita Karki/);assert.doesNotMatch(await page.locator('#students').textContent(),/Anita/);
  await only('c6s01');await act('publish','नाम फेरिएकाले');const newCode=(await db.doc(base+'/result_codes/6').get()).data().codes.c6s01;
  assert.deepEqual([oldCode,newCode,await sheets()],['ANRA-6','SUKA-6',online],'the sheet is replaced, not added');
  console.log('PASS corrected name: same marks and attendance; the online sheet carries the new name and the old Result Code is closed');

  await goto('students.html');await view.locator('#studentClassFilter:enabled').selectOption('6');await line('Sunita Karki').getByRole('button',{name:'Delete',exact:true}).click();
  const box=view.locator('#protectedRecordReview'),confirm=box.getByRole('button',{name:'सधैँका लागि मेटाउनुहोस्',exact:true});
  await box.getByRole('status').filter({hasText:'हाजिरी: २'}).waitFor();assert.match(await box.getByRole('status').textContent(),/अङ्कका अभिलेख: ४/);
  await box.locator('input').fill('Bimal Karki');assert.equal(await confirm.isDisabled(),true,'another name does not confirm');
  await p.setViewportSize({width:390,height:800});await box.scrollIntoViewIfNeeded();await p.screenshot({path:shots+'/student-delete-phone.png'});assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);await p.setViewportSize({width:1280,height:900});
  await box.locator('input').fill('Sunita Karki');await confirm.click();
  await view.locator('#message').filter({hasText:'सम्बन्धित सबै अभिलेख मेटिए'}).waitFor({timeout:60000});
  assert.equal(await line('Sunita Karki').count(),0);assert.equal(await view.locator('#students tr').count(),2);
  assert.equal((await db.doc(base+'/students/c6s01').get()).exists,false);assert.equal((await db.collection(base+'/attendance').get()).docs.filter(d=>d.data().studentId==='c6s01').length,0);assert.equal((await db.collection(base+'/attendance').where('studentId','==','c6s02').get()).size,2);
  assert.doesNotMatch(await ledger(),/c6s01/);assert.equal(await sheets(),online-1);assert.equal((await db.collection(base+'/student_delete_pending').get()).size,0);
  await goto('online-result-publish.html');await page.locator('#classId:enabled').waitFor();await open('6');assert.equal(await page.locator('#students input[value]').count(),2,'the class still opens for publishing');
  assert.deepEqual(a.errors,[]);
  console.log('PASS student delete: typed name required; marks, attendance and online sheet gone, classmates and the class stay usable');
 }
 // An account moved from V46 has no UID on its Staff record; its own V46 role record names it.
 {
  await db.doc(base+'/staff/st1').set({schoolId:sid,name:'सीता राई',nameEn:'Sita Synthetic Rai'});
  await db.doc(base+'/user_roles/or-teacher').set({uid:'or-teacher',schoolId:sid,staffDocId:'st1',displayName:'Old Spelling',active:true});
  await admin.createUser({uid:'or-second',email:email('or-second'),password});await db.doc(base+'/members/or-second').set({uid:'or-second',schoolId:sid,role:'teacher',active:true});
  await goto('school-admin.html');const users=p.locator('#nativeSchoolAdmin'),card=uid=>users.locator('.member-row[data-uid="'+uid+'"]');
  await card('or-teacher').waitFor();assert.equal(await card('or-teacher').locator('.member-name').textContent(),'Sita Synthetic Rai');assert.equal(await card('or-teacher').locator('.member-uid').count(),0);
  assert.equal(await card('or-admin').locator('.member-name').textContent(),'Your account ('+email('or-admin')+')');
  assert.match(await card('or-second').textContent(),/Account without a name.*UID: or-second/,'an account without any record keeps its UID');
  assert.ok((await users.locator('#assignmentUid').textContent()).includes('Sita Synthetic Rai'));assert.equal(await users.locator('#memberUid option').count(),1,'no account is offered for adding because of its old record');
  await p.setViewportSize({width:390,height:800});await p.screenshot({path:shots+'/users-roles-names-phone.png',fullPage:true});assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);await p.setViewportSize({width:1280,height:900});
  await goto('primary-assessment.html');const primary=p.locator('#nativePrimaryAssessment');
  await primary.locator('#cdcMore:not([hidden])').waitFor({state:'attached'});await primary.locator('#cdcMore').evaluate(d=>{d.open=true});
  await primary.locator('#status').filter({hasText:'अनुमति पुष्टि भयो'}).waitFor({state:'attached'});
  await primary.locator('#portfolioGrade').evaluate(e=>{e.value='4';e.dispatchEvent(new Event('change'))});
  await primary.locator('#portfolioRoster:enabled').waitFor({state:'attached'});await primary.locator('#portfolioRoster').evaluate(e=>e.click());
  await primary.locator('#portfolioStudent option').first().waitFor({state:'attached'});
  await primary.locator('#adminDraftLoad:enabled').waitFor({state:'attached'});await primary.locator('#adminDraftLoad').evaluate(e=>e.click());
  await primary.locator('#adminDraftTeacher option').first().waitFor({state:'attached'});
  assert.deepEqual(await primary.locator('#adminDraftTeacher option').evaluateAll(x=>x.map(o=>[o.textContent,o.value]).sort((a,b)=>a[1]<b[1]?-1:1)),[['Account without a name (…second)','or-second'],['Sita Synthetic Rai','or-teacher']]);
  assert.deepEqual(a.errors,[]);
  console.log('PASS Users & Roles and the assessment review show the name of an account moved from V46; an unknown account keeps its UID');
 }
}finally{
 await browser?.close();server?.close();await rm(temp,{recursive:true,force:true});await deleteWeb(web);await deleteApp(app);
}
