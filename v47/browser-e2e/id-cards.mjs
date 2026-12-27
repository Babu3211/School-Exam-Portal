// ID cards and admit cards, end to end: real Chromium, canonical V47 Rules, synthetic emulator data only.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {once} from 'node:events';
import {mkdtemp,writeFile,readFile,rm,mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {createV47ApiServer} from '../../src/v47/node-api-server.mjs';
import {createV47StaticHandler} from '../../v47-runtime/static-handler.mjs';
import {designsFor} from '../id-card-designs.mjs';
const projectId='demo-smss-v47-browser';
if(process.env.GCLOUD_PROJECT!==projectId||process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8081'||process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9099')
 throw Error('Refuse browser E2E without exact synthetic project and local emulators');
const requireAdmin=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
const {initializeApp,deleteApp}=requireAdmin('firebase-admin/app'),app=initializeApp({projectId},'id-cards-e2e');
const admin=requireAdmin('firebase-admin/auth').getAuth(app),db=requireAdmin('firebase-admin/firestore').getFirestore(app);
const sid='33333009',base='schools/'+sid,password='Synthetic-Test-Only-47!',email=u=>u+'@example.invalid',shots='v47-id-card-artifacts';
let browser,server;const temp=await mkdtemp(resolve('.v47-id-cards-sdk-'));
try{
 await db.doc(base).set({id:sid,iemisCode:sid,name:'Synthetic School',active:true,rosterManifestMode:'ready',academicWriteFrozen:false});
 for(const [uid,role] of [['id-admin','school_admin'],['id-teacher','teacher']]){await admin.createUser({uid,email:email(uid),password});await db.doc(base+'/members/'+uid).set({uid,schoolId:sid,role,active:true})}
 await db.doc(base+'/school_settings/profile').set({schoolId:sid,nameEnglish:'Shree Namuna Bahumukhi Janajagriti Secondary School',nameNepali:'श्री नमुना बहुमुखी जनजागृति माध्यमिक विद्यालय',addressEnglish:'Namuna Municipality-4, Namuna District, Nepal',addressNepali:'नमुना नगरपालिका-४, नमुना जिल्ला, नेपाल',establishedNepali:'2035',establishedEnglish:'1978'});
 await db.doc(base+'/login_branding/main').set({schoolId:sid,version:1,logo:'data:image/png;base64,'+(await readFile('v47/icon-192.png')).toString('base64'),banner:''});
 const list=Array.from({length:12},(_,i)=>({id:'s'+String(i+1).padStart(2,'0'),schoolId:sid,class:'10',active:true,rollNo:String(i+1),name:'Student '+'ABCDEFGHIJKL'[i]+' Synthetic',studentNameNepali:i===2?'':'नमुना विद्यार्थी '+'कखगघङचछजझञटठ'[i],nebRegNo:i?'':'8001234567',fatherName:'नमुना बुबा',permanentAddress:'नमुना-४',dob:'2068-01-01',phone:'9800000000',symbolNo:i?'':'0123456X',optionalSubject1:i===1?'':i%2?'Optional I - Economics':'Optional I - Mathematics'}));
 Object.assign(list[3],{studentNameNepali:'लक्ष्मीनारायण प्रसाद श्रेष्ठ उपाध्याय अधिकारी',guardianName:'कृष्णबहादुर नारायण प्रसाद उपाध्याय अधिकारी',permanentAddress:'नमुना उपमहानगरपालिका वडा नं. १२, नमुनाटोल, नमुना जिल्ला, बागमती प्रदेश'});
 const batch=db.batch(),names=['Nepali','English','Mathematics','Science and Technology','Social Studies','Optional I - Mathematics','Optional I - Economics','Optional II - Computer Science'];
 for(const {id,...s} of list)batch.set(db.doc(base+'/students/'+id),{...s,optionalSubject2:'Optional II - Computer Science'});
 batch.set(db.doc(base+'/students/gone'),{schoolId:sid,class:'10',active:false,name:'Left Student'});
 names.forEach((name,i)=>batch.set(db.doc(base+'/subjects/x'+i),{schoolId:sid,class:'10',name,creditHour:4,active:true}));
 for(const [id,s] of Object.entries({t1:{name:'Teacher One Synthetic',nameEnglish:'Teacher One Synthetic',nameNepali:'नमुना शिक्षक एक',levelCategory:'माध्यमिक तृतीय',staffId:'T-01',permanentAddress:'नमुना-१',phone:'9811111111',status:'कार्यरत'},t2:{name:'Teacher Two Synthetic',nameEnglish:'Teacher Two Synthetic',position:'प्राथमिक तृतीय',status:'कार्यरत'},t3:{name:'Left Teacher',position:'x',status:'अवकाश'}}))batch.set(db.doc(base+'/staff/'+id),{schoolId:sid,...s});
 await batch.commit();
 const sources={
  'firebase-app.js':"export * from 'firebase/app';",
  'firebase-auth.js':"export * from 'firebase/auth'; import {getAuth as actual,connectAuthEmulator} from 'firebase/auth'; const seen=new WeakSet(); export function getAuth(app){const auth=actual(app);if(!seen.has(auth)){connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});seen.add(auth)}return auth}",
  'firebase-firestore.js':"export * from 'firebase/firestore'; import {getFirestore as actual,connectFirestoreEmulator} from 'firebase/firestore'; const seen=new WeakSet(); export function getFirestore(app){const db=actual(app);if(!seen.has(db)){connectFirestoreEmulator(db,'127.0.0.1',8081);seen.add(db)}return db}",
  'firebase-firestore-lite.js':"export * from 'firebase/firestore/lite'; import {getFirestore as actual,connectFirestoreEmulator} from 'firebase/firestore/lite'; const seen=new WeakSet(); export function getFirestore(app){const db=actual(app);if(!seen.has(db)){connectFirestoreEmulator(db,'127.0.0.1',8081);seen.add(db)}return db}"
 };
 for(const [n,s] of Object.entries(sources))await writeFile(join(temp,n),s);
 const out=join(temp,'out'),site=resolve('v47/dist');
 await build({entryPoints:Object.keys(sources).map(n=>join(temp,n)),outdir:out,bundle:true,splitting:true,format:'esm',platform:'browser',target:'es2022',logLevel:'warning'});
 server=createV47ApiServer({auth:admin,firestore:db,publicationEnabled:false,staticHandler:await createV47StaticHandler(site)});server.listen(0,'127.0.0.1');await once(server,'listening');
 const origin='http://127.0.0.1:'+server.address().port,cdn='https://www.gstatic.com/firebasejs/11.10.0/';
 const config='export const V47_FIREBASE_CONFIG=Object.freeze('+JSON.stringify({apiKey:'fake-api-key',authDomain:projectId+'.firebaseapp.com',projectId,appId:'1:123:web:synthetic'})+');';
 browser=await chromium.launch({headless:true});await mkdir(shots,{recursive:true});
 const login=async(user,options)=>{
  const context=await browser.newContext({serviceWorkers:'block',...options});
  await context.route('**/*',async route=>{
   const url=route.request().url();
   if(url.startsWith(cdn)){const n=url.slice(cdn.length);return /^[A-Za-z0-9_-]+\.js$/.test(n)?route.fulfill({contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:await readFile(join(out,n))}):route.abort()}
   if(url===origin+'/v47-firebase-config.mjs')return route.fulfill({contentType:'application/javascript',body:config});
   if(url===origin+'/school-firebase-client.mjs')return route.fulfill({contentType:'application/javascript',body:(await readFile(join(site,'school-firebase-client.mjs'),'utf8')).replaceAll('smss-exam-portal-v47',projectId)});
   return /^http:\/\/127\.0\.0\.1:(8081|9099)\//.test(url)||url.startsWith(origin+'/')?route.continue():route.abort();
  });
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(20000);
  await page.goto(origin+'/');await page.waitForFunction(()=>!document.getElementById('dashboardLogin').disabled);
  await page.locator('#dashboardSchool').fill(sid);await page.locator('#dashboardEmail').fill(email(user));await page.locator('#dashboardPassword').fill(password);
  await page.locator('#dashboardLogin').click();await page.waitForFunction(()=>!document.getElementById('dashboardMetricCards').hidden);
  return {context,page,errors};
 };
 const {page:p,errors,context}=await login('id-admin',{viewport:{width:1280,height:900}});
 const link=hash=>p.locator('#verifiedSidebar a[href="./id-cards.html#'+hash+'"]').evaluate(a=>a.click());
 const view=p.locator('#nativeIdCards'),status=view.locator('#status');
 const inside=()=>view.evaluate(host=>{
  const bad=[];for(const card of host.shadowRoot.querySelectorAll('#pages .wallet,#pages .admit,#pages .xadmit')){
   const box=card.getBoundingClientRect(),gap=box.width/200;
   for(const el of card.querySelectorAll('.v,.wallet-head>div,.wallet-title,.wallet-authority,.wallet-foot>div,.eng-number,.st-name,.st-role,.st-title,td,h3,footer>div,.head *,.school,.place,.exam,.title,.r span,.by')){const g=document.createRange();g.selectNodeContents(el);const r=g.getBoundingClientRect();if(!el.textContent||!r.width)continue;if(r.left<box.left-gap||r.right>box.right+gap||r.top<box.top-gap||r.bottom>box.bottom+gap||el.scrollWidth>el.clientWidth+2&&getComputedStyle(el).display!=='inline')bad.push(card.dataset.design+' '+el.className+' '+el.textContent)}
   const lines=card.querySelector('.wallet-lines');if(lines&&[...lines.children].reduce((n,r)=>n+r.offsetHeight,0)>lines.clientHeight+2)bad.push(card.dataset.design+' rows overflow');
   const rows=card.querySelector('.rows');if(rows&&rows.getBoundingClientRect().bottom>card.querySelector('.by').getBoundingClientRect().top-gap*8)bad.push('no room to sign');
   if(card.matches('.admit')&&card.scrollHeight>card.clientHeight+1)bad.push('admit overflow')}
  return bad});
 const wrong=[];
 const printed=async()=>{const [w]=await Promise.all([context.waitForEvent('page'),view.locator('#print').click()]);await w.waitForLoadState();return w};
 const pdf=async(w,name)=>{const data=await w.pdf({path:shots+'/'+name+'.pdf',preferCSSPageSize:true,printBackground:true});await w.close();return (data.toString('latin1').match(/\/Type\s*\/Page\b(?!s)/g)??[]).length};

 // Student cards: choose a class, every design holds its text, 12 upright cards need two A4 pages.
 await link('student');await view.locator('#classId').selectOption('10');await view.locator('#print:enabled').waitFor();
 assert.equal(await view.locator('#list input[value]').count(),12,'a student who left gets no card');
 assert.match(await view.locator('#list').textContent(),/Student C Syntheticविवरण बाँकी: नेपाली नाम/);
 assert.equal(await view.locator('#designs button').count(),designsFor(false).length);
 for(const language of ['ne','en']){await view.locator('#language').selectOption(language);for(const d of designsFor(false)){await view.locator('#designs button[data-design='+d.id+']').click();assert.equal(await view.locator('#pages .wallet').count(),12);wrong.push(...(await inside()).map(x=>language+' '+x));if(language==='ne')await view.locator('#pages .slot').nth(3).screenshot({path:shots+'/student-'+d.id+'.png'})}}
 await view.locator('#language').selectOption('ne');await view.locator('#designs button[data-design=id-1]').click();
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64');
 await view.locator('#many').setInputFiles([{name:'१.png',mimeType:'image/png',buffer:png},{name:'02.png',mimeType:'image/png',buffer:png},{name:'nobody.png',mimeType:'image/png',buffer:png}]);
 await status.filter({hasText:'२ फोटो राखियो'}).waitFor();assert.match(await status.textContent(),/nobody\.png/);assert.equal(await view.locator('#pages img.wallet-face').count(),2);
 assert.match(await view.locator('#pages .wallet-logo').first().evaluate(e=>getComputedStyle(e).backgroundImage),/^url\("data:image/);assert.equal(await view.locator('#pages .slot').first().evaluate(e=>getComputedStyle(e).contain),'strict','a card is never cut at the page edge');
 await view.screenshot({path:shots+'/student-page.png'});
 assert.equal(await pdf(await printed(),'student-a4'),2);
 await view.locator('#paper').selectOption('pvc');assert.equal(await pdf(await printed(),'student-pvc'),12);await view.locator('#paper').selectOption('a4');
 await view.locator('#list input[value=s01]').uncheck();assert.match(await view.locator('#print').textContent(),/Print 11 ID Cards/);
 await view.locator('#designs button[data-design=id-4]').click();await view.locator('#phone').fill('01-5550000');await view.locator('#saveChoice').click();await status.filter({hasText:'Save भयो'}).waitFor();
 const saved=(await db.doc(base+'/school_settings/id_cards').get()).data();assert.equal(saved.student,'id-4');assert.equal(saved.schoolId,sid);assert.equal(JSON.stringify(saved).includes('data:'),false,'no photo is stored');
 assert.deepEqual([...new Set(wrong)],[]);
 console.log('PASS student ID cards: every design in both languages, photos by roll number, A4 and PVC print, design remembered');

 // Teacher cards: working staff only, more designs than the students have.
 await link('teacher');await view.locator('#print:enabled').waitFor();assert.equal(await view.locator('#phone').inputValue(),'01-5550000');
 assert.equal(await view.locator('#list input[value]').count(),2);assert.doesNotMatch(await view.locator('#list').textContent(),/Left Teacher/);
 for(const language of ['ne','en']){await view.locator('#language').selectOption(language);for(const d of designsFor(true)){await view.locator('#designs button[data-design='+d.id+']').click();wrong.push(...(await inside()).map(x=>language+' '+x));await view.locator('#pages .slot').first().screenshot({path:shots+'/teacher-'+d.id+'-'+language+'.png'})}}
 await view.locator('#language').selectOption('ne');await view.locator('#designs button').first().click();await view.locator('#sign').setInputFiles({name:'sign.png',mimeType:'image/png',buffer:png});await view.locator('#pages .signed').first().waitFor();await view.screenshot({path:shots+'/teacher-page.png'});assert.equal(await pdf(await printed(),'teacher-a4'),1);
 assert.deepEqual([...new Set(wrong)],[]);
 console.log('PASS teacher ID cards: '+designsFor(true).length+' designs, only working staff');

 // Admit cards: a routine per exam and class; each student's own optional subject.
 p.on('dialog',d=>d.accept());
 await link('admit');await view.locator('#classId').selectOption('10');assert.equal(await view.locator('#term').inputValue(),'','no exam is chosen beforehand');assert.equal(await view.locator('#examYear').inputValue(),'2083');await view.locator('#term').selectOption('1st');await view.locator('#print:enabled').waitFor();
 // The school's own Excel form is the one that opens: English, four on a landscape page, no routine to fill in.
 {const form=i=>view.locator('#pages .xadmit').nth(i).textContent();
  assert.equal(await view.locator('#language').inputValue(),'en');assert.equal(await view.locator('#routineBox').isVisible(),false);assert.equal(await view.locator('#pages .page.quarters').count(),3);
  assert.match(await form(0),/Janajagriti Secondary School.*Nepal.*First Terminal Examination - 2083ADMIT-CARDNAME:Student A SyntheticGRADE:10SYMBOL NO\.:0123456XREGISTRATION NO\.:8001234567EXAM-COORDINATORHEADTEACHER/);
  assert.deepEqual(await inside(),[]);await view.locator('#pages .cell').first().screenshot({path:shots+'/admit-form.png'});await view.screenshot({path:shots+'/admit-form-page.png'});assert.equal(await pdf(await printed(),'admit-form-a4'),3);
  await view.locator('#number').selectOption('roll');assert.match(await form(1),/ROLL NO\.:2REG/);
  await view.locator('#language').selectOption('ne');assert.match(await form(0),/प्रथम त्रैमासिक परीक्षा - २०८३प्रवेश-पत्रनाम:/);assert.deepEqual(await inside(),[]);await view.locator('#pages .cell').nth(3).screenshot({path:shots+'/admit-form-ne.png'})}
 await view.locator('#form').selectOption('routine');await view.locator('#routineBox').waitFor();await view.locator('#print:enabled').waitFor();
 assert.match(await view.locator('#list').textContent(),/ऐच्छिक विषय मिलेन/);
 const date=n=>view.locator('#routine label').filter({hasText:n}).locator('input[type=text]');
 await date('English').fill('2083-13-01');await date('English').press('Tab');await view.locator('#saveRoutine').click();await status.filter({hasText:'मिति मिलेन'}).waitFor();
 await date('English').fill('2083/9/12');await date('Nepali').fill('२०८३-०९-१३');await view.locator('#time').fill('११:०० – २:००');await view.locator('#time').press('Tab');
 await view.locator('#saveRoutine').click();await status.filter({hasText:'तालिका Save भयो'}).waitFor();
 const plan=(await db.doc(base+'/school_settings/admit_2083_1st').get()).data();assert.equal(plan.classes['10'].subjects.x1.date,'2083-09-12');
 const card=i=>view.locator('#pages .admit').nth(i).textContent();
 assert.match(await card(0),/प्रथम त्रैमासिक परीक्षा २०८३/);assert.match(await card(0),/१English२०८३-०९-१२आइत२Nepali२०८३-०९-१३सोम/);assert.match(await card(0),/0123456X/);
 assert.match(await card(0),/Optional I - Mathematics/);assert.doesNotMatch(await card(0),/Economics/);assert.match(await card(3),/Economics/);
 assert.deepEqual(await inside(),[]);await view.locator('#pages .admit').first().screenshot({path:shots+'/admit.png'});await view.screenshot({path:shots+'/admit-page.png'});assert.equal(await pdf(await printed(),'admit-a4'),3);
 // English card: headings, date, day, time and notice; the Nepali wording is kept for the Nepali card.
 await view.locator('#language').selectOption('en');assert.equal(await view.locator('#time').inputValue(),'11:00 – 2:00');
 assert.match(await card(0),/First Terminal Examination 2083/);assert.match(await card(0),/1English2083-09-12Sun2Nepali2083-09-13Mon/);assert.match(await card(0),/Please bring this admit card/);
 await view.locator('#time').fill('11:00 AM – 2:00 PM');await view.locator('#time').press('Tab');assert.match(await card(0),/Exam time: 11:00 AM – 2:00 PM/);
 assert.doesNotMatch((await card(0)).replace('नमुना बुबा',''),/[\u0900-\u097F]/);assert.deepEqual(await inside(),[]);
 await view.locator('#pages .admit').first().screenshot({path:shots+'/admit-en.png'});assert.equal(await pdf(await printed(),'admit-a4-en'),3);
 await view.locator('#saveRoutine').click();await view.locator('#saveRoutine:enabled').waitFor();assert.match(await status.textContent(),/तालिका Save भयो/);
 {const c=(await db.doc(base+'/school_settings/admit_2083_1st').get()).data().classes['10'];assert.deepEqual([c.time,c.timeEn,c.noteEn],['११:०० – २:००','11:00 AM – 2:00 PM',null])}
 await view.locator('#language').selectOption('ne');assert.equal(await view.locator('#time').inputValue(),'११:०० – २:००');assert.match(await card(0),/अनिवार्य ल्याउनुहोस्/);
 await view.locator('#term').selectOption('2nd');await view.locator('#print:enabled').waitFor();assert.equal(await date('English').inputValue(),'','each exam has its own routine');
 await view.locator('#term').selectOption('1st');await view.locator('#print:enabled').waitFor();assert.equal(await date('English').inputValue(),'२०८३-०९-१२');
 await date('English').fill('');await view.locator('#saveRoutine').click();await status.filter({hasText:'तालिका Save भयो'}).waitFor();assert.equal((await db.doc(base+'/school_settings/admit_2083_1st').get()).data().classes['10'].subjects.x1.date,'');
 console.log('PASS admit cards: routine per exam, weekday, own optional subject, the school Excel form or with the routine, four on a page');
 assert.deepEqual(errors,[]);

 // Phone: no sideways page scroll. A teacher sees no link.
 {const s=await login('id-admin',{viewport:{width:390,height:800},isMobile:true,hasTouch:true,deviceScaleFactor:2}),v=s.page.locator('#nativeIdCards');
  for(const [tab,klass] of [['student','10'],['admit','10'],['teacher','']]){await s.page.locator('#verifiedSidebar a[href="./id-cards.html#'+tab+'"]').evaluate(a=>a.click());if(tab==='admit')await v.locator('#term').selectOption('1st');if(klass)await v.locator('#classId').selectOption(klass);await v.locator('#print:enabled').waitFor();assert.ok(await s.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'phone width '+tab);await v.screenshot({path:shots+'/phone-'+tab+'.png'})}
  assert.deepEqual(s.errors,[]);await s.context.close()}
 {const s=await login('id-teacher',{viewport:{width:1280,height:900}});assert.equal(await s.page.locator('#verifiedSidebar a[href^="./id-cards.html"]:not([aria-disabled=true])').count(),0);await s.context.close()}
 console.log('PASS phone fit; teachers have no access');
}finally{await browser?.close();server?.close();await deleteApp(app);await rm(temp,{recursive:true,force:true})}
