// Daily school work in real Chromium with canonical V47 Rules and synthetic
// Auth/Firestore emulator data only: a full 40-student class (small fixtures hide the
// Rules limit of 20 document reads per commit), and menu pages that must really open.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {once} from 'node:events';
import {mkdtemp,writeFile,readFile,rm,mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {createV47ApiServer} from '../../src/v47/node-api-server.mjs';
import {createV47StaticHandler} from '../../v47-runtime/static-handler.mjs';
import {buildDisplayRosterCandidate} from '../display-roster-candidate.mjs';
import {runSchoolReport} from './school-report-scenario.mjs';
import {runSubjectNames} from './subject-names-scenario.mjs';
import {runStreams,runStreams910,runStreams11} from './streams-scenario.mjs';
import {runOptionalSubjects} from './optional-subjects-scenario.mjs';
const projectId='demo-smss-v47-browser';
if(process.env.GCLOUD_PROJECT!==projectId||process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8081'||process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9099')
 throw Error('Refuse browser E2E without exact synthetic project and local emulators');
const requireAdmin=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
const {initializeApp,deleteApp}=requireAdmin('firebase-admin/app');
const app=initializeApp({projectId},'daily-work-e2e');
const admin=requireAdmin('firebase-admin/auth').getAuth(app),db=requireAdmin('firebase-admin/firestore').getFirestore(app);
const sid='44444004',base='schools/'+sid,password='Synthetic-Test-Only-47!',email=u=>u+'@example.invalid';
let browser,server;const temp=await mkdtemp(resolve('.v47-daily-work-sdk-'));
try{
 await db.doc(base).set({id:sid,iemisCode:sid,name:'Daily Work Synthetic School',active:true,rosterManifestMode:'ready',academicWriteFrozen:false});
 for(const [uid,role] of [['dw-admin','school_admin'],['dw-viewer','viewer'],['dw-teacher','teacher']]){await admin.createUser({uid,email:email(uid),password});await db.doc(base+'/members/'+uid).set({uid,schoolId:sid,role,active:true})}
 const students=Array.from({length:40},(_,i)=>({id:'d'+String(i+1).padStart(2,'0'),schoolId:sid,class:'7',active:true,rollNo:i+1,name:'Synthetic Student '+(i+1),nameEnglish:'Synthetic Student '+(i+1)}));
 const batch=db.batch();
 for(const {id,...rest} of students)batch.set(db.doc(base+'/students/'+id),rest);
 for(const classId of ['ECD','LKG','UKG','1','2','3','4','5','6','7','8','9','10','11','12'])batch.set(db.doc(base+'/class_roster_manifests/'+classId),buildDisplayRosterCandidate({schoolId:sid,classId,students:classId==='7'?students:[]}));
 batch.set(db.doc(base+'/subjects/dw_math'),{schoolId:sid,class:'7',name:'Mathematics',creditHour:5,active:true});
 await batch.commit();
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
  const context=await browser.newContext({serviceWorkers:'block',...options});
  await context.route('**/*',async route=>{
   const url=route.request().url();
   if(url.startsWith(cdn)){const n=url.slice(cdn.length);return /^[A-Za-z0-9_-]+\.js$/.test(n)?route.fulfill({contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:await readFile(join(out,n))}):route.abort()}
   if(url===origin+'/v47-firebase-config.mjs')return route.fulfill({contentType:'application/javascript',body:config});
   if(url===origin+'/school-firebase-client.mjs')return route.fulfill({contentType:'application/javascript',body:(await readFile(join(root,'school-firebase-client.mjs'),'utf8')).replaceAll('smss-exam-portal-v47',projectId)});
   return /^http:\/\/127\.0\.0\.1:(8081|9099)\//.test(url)||url.startsWith(origin+'/')?route.continue():route.abort();
  });
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(20000);
  const dialogs=[];page.on('dialog',d=>{dialogs.push(d.message());d.accept()});
  await page.goto(origin+'/');await page.waitForFunction(()=>!document.getElementById('dashboardLogin').disabled);
  return {context,page,errors,dialogs};
 };
 const login=async (uid,options={viewport:{width:360,height:780},isMobile:true,hasTouch:true})=>{
  const opened=await session(options),{page}=opened;
  await page.locator('#dashboardSchool').fill(sid);await page.locator('#dashboardEmail').fill(email(uid));await page.locator('#dashboardPassword').fill(password);
  await page.locator('#dashboardLogin').click();await page.waitForFunction(()=>!document.getElementById('dashboardMetricCards').hidden);
  return opened;
 };
 // The menu link's own click handler decides access; menus are collapsed on phones.
 const open=(page,href)=>page.evaluate(h=>document.querySelector('#verifiedSidebar a[href="'+h+'"]').click(),href);

 const a=await login('dw-admin'),p=a.page;
 assert.deepEqual(await p.locator('#verifiedSidebar a[href="./subjects.html"],#verifiedSidebar a[href="./subject-manager.html"]').evaluateAll(all=>all.filter(x=>getComputedStyle(x).display!=='none').map(x=>x.textContent)),['Subjects & Assessment Settings'],'one place for subjects in the School Admin menu');
 await open(p,'./subject-manager.html');
 const manager=p.locator('#nativePage');
 await manager.locator('#cls').selectOption('7');
 await manager.locator('#list').getByRole('cell',{name:'Mathematics',exact:true}).first().waitFor();
 assert.equal(await p.locator('#moduleWorkspaceFrame').count(),0,'the page uses the portal login, not a second one in a frame');
 console.log('PASS Subject and Assessment Settings page opens from the School Admin menu');

 await open(p,'./attendance.html');
 // V46's attendance page on a phone: everyone Present, change the absent ones, one Save.
 const v46=p.locator('#v46Attendance'),says=re=>v46.locator('#v46Message').filter({hasText:re}).waitFor(),number=n=>v46.locator('[data-count="'+n+'"]').textContent(),shots='v47-daily-work-artifacts';await mkdir(shots,{recursive:true});
 const day=async()=>Object.fromEntries((await db.collection(base+'/attendance').get()).docs.map(d=>[d.id,d.data()]));
 // As in V46 a wide list moves sideways inside its own frame; roll, name and status must show without that.
 const fits=async(what,on=p)=>assert.deepEqual(await on.locator('#v46Attendance').evaluate(b=>{return [...b.querySelectorAll('button,input,select,td,th,p,h3')].filter(n=>n.offsetParent&&!n.closest('table:not(.main),.main :is(th,td):nth-child(5)')&&n.getBoundingClientRect().right>innerWidth+1).map(n=>n.id||n.textContent)}),[],what+' is cut off');
 await says(/भेटिएनन्/);await v46.locator('#v46Class').selectOption('7');await says(/Save भएको छैन/);
 const list=v46.locator('#v46Rows tr');assert.equal(await list.count(),40);assert.match(await list.first().textContent(),/^1.*Synthetic Student 1/);
 assert.deepEqual(await v46.locator('#v46Type option').allTextContents(),['Daily','Subject-wise']);assert.deepEqual([await number('total'),await number('present'),await number('absent')],['40','40','0']);
 assert.equal(await p.locator('#rosterLoad').isVisible(),false,'Excel import and old records stay in a closed box');
 await list.nth(1).locator('select').selectOption('absent');await list.nth(4).locator('select').selectOption('absent');assert.deepEqual([await number('present'),await number('absent')],['38','2']);
 await v46.locator('#v46Print').click();await says(/पहिले हाजिरी Save/);
 await fits('Attendance');await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:shots+'/attendance-phone.png'});
 await list.nth(6).locator('select').selectOption('leave');await list.nth(6).locator('input').fill('Synthetic leave');assert.deepEqual([await number('present'),await number('absent'),await number('leave')],['37','2','1']);
 await v46.locator('#v46Save').click();await says(/सुरक्षित भयो/);assert.ok(a.dialogs.some(d=>d.includes('हाजिरी Save गर्नुहोस्')),'V46 asks before saving');
 const notes=async()=>(await db.collection(base+'/attendance_notes').get()).docs.map(d=>d.data()).map(r=>[r.studentId,r.leave,r.remark]);assert.deepEqual(await notes(),[['d07',true,'Synthetic leave']]);assert.deepEqual([await list.nth(6).locator('select').inputValue(),await list.nth(6).locator('input').inputValue()],['leave','Synthetic leave']);
 let kept=await day();const ad=Object.values(kept)[0].date;assert.equal(Object.keys(kept).length,40);assert.deepEqual(Object.values(kept).filter(r=>!r.present).map(r=>r.studentId).sort(),['d02','d05','d07']);
 assert.ok(Object.values(kept).every(r=>Object.keys(r).sort().join()==='class,date,present,schoolId,studentId'&&r.class==='7'));
 assert.equal(await list.nth(1).locator('select').inputValue(),'absent');
 // Someone else changes the same day meanwhile: it is shown, not written over.
 await db.doc(base+'/attendance/'+ad+'_d03').update({present:false});await list.nth(1).locator('select').selectOption('present');await v46.locator('#v46Save').click();await says(/अर्को ठाउँबाट/);
 assert.equal(await list.nth(2).locator('select').inputValue(),'absent');assert.equal((await day())[ad+'_d02'].present,false);
 await list.nth(1).locator('select').selectOption('present');await v46.locator('#v46Save').click();await says(/सुरक्षित भयो/);kept=await day();assert.equal(kept[ad+'_d02'].present,true);assert.equal(kept[ad+'_d03'].present,false);
 // Another date starts empty, in Nepali digits too; a wrong date is refused.
 await v46.locator('#v46Date').fill('२०८३-९-१');await v46.locator('#v46Date').blur();await says(/Save भएको छैन/);assert.equal(await v46.locator('#v46Date').inputValue(),'2083-09-01');
 await v46.locator('#v46Date').fill('2083-13-01');await v46.locator('#v46Date').blur();await says(/2083-09-08/);assert.equal(await v46.locator('#v46Save').isDisabled(),true);
 await v46.locator('#v46Today').click();await says(/भइसकेको/);
 {const [d]=await Promise.all([p.waitForEvent('download'),v46.locator('#v46Export').click()]);assert.match(d.suggestedFilename(),/^Attendance_7_2083-\d\d-\d\d\.csv$/);const csv=await readFile(await d.path(),'utf8');assert.equal(csv.trim().split('\r\n').length,41);assert.match(csv,/"Synthetic Student 3","Absent"/)}
 {const [w]=await Promise.all([a.context.waitForEvent('page'),v46.locator('#v46Print').click()]);await w.waitForLoadState();const text=await w.locator('body').innerText();assert.match(text,/Daily Work Synthetic School/);assert.equal(await w.locator('tbody tr').count(),40);await w.close()}
 console.log('PASS V46 attendance page on a phone: 40 students saved, corrected, protected from another entry, exported and printed');
 // By subject, with Leave and a remark; the daily record stays as it is.
 await v46.locator('#v46Type').selectOption('subject');await says(/विषय छान्नुहोस्/);await v46.locator('#v46Subject').selectOption('dw_math');await says(/Save भएको छैन/);
 await list.nth(0).locator('select').selectOption('leave');await list.nth(0).locator('input').fill('Synthetic note');assert.equal(await number('leave'),'1');await fits('Subject attendance');await p.screenshot({path:shots+'/attendance-subject.png'});
 await v46.locator('#v46Save').click();await p.waitForFunction(()=>{const r=document.getElementById('nativeAttendance').shadowRoot.querySelector('#v46Message').textContent;return /सुरक्षित भयो/.test(r)},null,{timeout:90000});
 const subjectDay=(await db.collection(base+'/subject_attendance/7/subjects/dw_math/days/'+ad+'/students').get()).docs.map(d=>d.data());assert.equal(subjectDay.length,40);assert.deepEqual(subjectDay.filter(r=>r.status!=='present').map(r=>[r.studentId,r.status,r.remark,r.revision]),[['d01','leave','Synthetic note',1]]);assert.deepEqual(await day(),kept);
 await v46.locator('#v46History').click();const lines=v46.locator('#v46HistoryRows tr');await lines.nth(1).waitFor();assert.deepEqual((await lines.evaluateAll(l=>l.map(r=>[...r.cells].slice(2).map(c=>c.textContent).join('|')))),['Daily|—|40|37|2|1','Subject-wise|Mathematics|40|39|0|1']);
 await fits('Day summary');await v46.locator('.panel.form').scrollIntoViewIfNeeded();await p.screenshot({path:shots+'/attendance-history.png'});
 {const wideView=await login('dw-admin',{viewport:{width:1280,height:860}});await open(wideView.page,'./attendance.html');const x=wideView.page.locator('#v46Attendance');await x.locator('#v46Class').selectOption('7');await x.locator('#v46Rows tr').nth(39).waitFor();await fits('Attendance on a computer',wideView.page);await wideView.page.waitForFunction(()=>{const e=document.elementFromPoint(640,400);return e?.id==='nativeAttendance'});await wideView.page.screenshot({path:shots+'/attendance-computer.png'});assert.deepEqual(wideView.errors,[]);await wideView.context.close()}
 // Class 11: a subject without a saved list is taken by the whole class; with one, only its students are listed.
 {const upper=['u01','u02'].map((id,i)=>({id,schoolId:sid,class:'11',active:true,rollNo:i+1,name:'Synthetic Upper '+(i+1),nameEnglish:'Synthetic Upper '+(i+1)})),made=['students/u01','students/u02','subjects/dw_physics','elective_roster_manifests/11_dw_physics'];
  for(const {id,...rest} of upper)await db.doc(base+'/students/'+id).set(rest);await db.doc(base+'/subjects/dw_physics').set({schoolId:sid,class:'11',name:'Physics',creditHour:5,active:true});
  await v46.locator('#v46Class').selectOption('11');await v46.locator('#v46Subject').selectOption('dw_physics');await says(/Save भएको छैन/);assert.equal(await list.count(),2);
  await db.doc(base+'/'+made[3]).set({schoolId:sid,classId:'11',subjectId:'dw_physics',ids:['u02'],version:1});await v46.locator('#v46Refresh').click();
  await list.filter({hasText:'Synthetic Upper 1'}).waitFor({state:'detached'});await list.filter({hasText:'Synthetic Upper 2'}).waitFor();assert.equal(await list.count(),1);
  await v46.locator('#v46Save').click();await says(/सुरक्षित भयो/);const kept11=await db.collection(base+'/subject_attendance/11/subjects/dw_physics/days/'+ad+'/students').get();assert.deepEqual(kept11.docs.map(d=>d.id),['u02']);
  for(const d of kept11.docs)await d.ref.delete();for(const path of made)await db.doc(base+'/'+path).delete();
 }
 console.log('PASS V46 attendance page by subject with Leave, and the day summary');
 for(const c of ['attendance','attendance_notes'])for(const d of (await db.collection(base+'/'+c).get()).docs)await d.ref.delete();
 // The earlier workspace below it still works.
 await p.locator('#attendanceMore>summary').click();
 const work=p.locator('#moduleWorkspaceFrameHost'),status=work.locator('#message');
 await work.locator('#schoolClass').selectOption('7');await work.locator('#rosterLoad').click();
 const loaded=()=>p.waitForFunction(()=>{const roots=[document];for(const r of roots)for(const e of r.querySelectorAll('*'))if(e.shadowRoot)roots.push(e.shadowRoot);return roots.some(r=>r.querySelectorAll('#rosterRows tr').length===40)});
 await loaded();
 assert.equal(await work.locator('#atomicSave').isVisible(),false,'a Save that needs a server API must not be offered on static Hosting');
 // The page reloads the class after a Save, so its success alert is the lasting signal.
 const saved=async n=>{for(let i=0;i<100&&a.dialogs.filter(d=>d==='Saved successfully.').length<n;i++)await p.waitForTimeout(200);assert.equal(a.dialogs.filter(d=>d==='Saved successfully.').length,n,await status.textContent())};
 const records=async()=>(await db.collection(base+'/attendance').get()).docs.map(d=>d.data());
 await work.locator('#allPresent').click();await work.locator('#verifiedSave').click();
 await saved(1);
 let rows=await records();assert.equal(rows.length,40);assert.ok(rows.every(r=>r.present===true&&r.class==='7'&&r.schoolId===sid));
 console.log('PASS whole class of 40 daily attendance saved by School Admin');
 await work.locator('#rosterLoad').click();await loaded(); // the list is emptied first; marking before it returns selects nobody
 await work.locator('#allAbsent:enabled').click();await work.locator('#bulkSave').click();
 await saved(2);
 rows=await records();assert.equal(rows.length,40);assert.ok(rows.every(r=>r.present===false));
 console.log('PASS whole class of 40 daily attendance corrected with Save Selected');
 assert.deepEqual(a.errors,[]);await a.context.close();

 // A class teacher: only the classes given for attendance, saved and corrected with the same button.
 {const duty=[sid,'dw-teacher','7','attendance'].join(':');await db.doc(base+'/teacher_assignments/'+duty).set({schoolId:sid,uid:'dw-teacher',classId:'7',subjectId:'attendance',active:true});
  const t=await login('dw-teacher');await open(t.page,'./attendance.html');const x=t.page.locator('#v46Attendance'),tells=re=>x.locator('#v46Message').filter({hasText:re}).waitFor();await tells(/भइसकेको/);
  assert.deepEqual(await x.locator('#v46Class option').allTextContents(),['Class 7']);assert.equal(await x.locator('#v46Type option[value=subject]').isDisabled(),true);
  await x.locator('#v46AllPresent').click();await x.locator('#v46Rows select').first().selectOption('absent');await x.locator('#v46Save').click();await tells(/सुरक्षित भयो/);
  assert.deepEqual((await records()).filter(r=>!r.present).map(r=>r.studentId),['d01']);
  await db.doc(base+'/teacher_assignments/'+duty).update({active:false});await x.locator('#v46AllPresent').click();await x.locator('#v46Save').click();await tells(/पूरा भएन/);assert.equal((await records()).filter(r=>!r.present).length,1,'a duty taken away stops the Save');
  assert.deepEqual(t.errors,[]);await t.context.close();console.log('PASS class teacher saves attendance in the given class only');}
 const v=await login('dw-viewer');
 for(const href of ['./assignments.html','./computer-marks.html'])
  assert.ok(await v.page.evaluate(h=>[...document.querySelectorAll('a[data-school-module][href="'+h+'"]')].every(l=>l.getAttribute('aria-disabled')==='true'||l.hidden),href),href+' only works for School Admin, so a Viewer must not be offered it');
 // A Viewer sees attendance but cannot enter it, and an unsaved day is not shown as Present.
 await open(v.page,'./attendance.html');const seen=v.page.locator('#v46Attendance');await seen.locator('#v46Class').selectOption('7');await seen.locator('#v46Rows tr').nth(39).waitFor();
 assert.equal(await seen.locator('#v46Save').isVisible(),false);assert.equal(await seen.locator('#v46Rows select').first().isDisabled(),true);
 await seen.locator('#v46Date').fill('2083-09-01');await seen.locator('#v46Date').blur();await seen.locator('#v46Message').filter({hasText:/Save भएको छैन/}).waitFor();assert.equal(await seen.locator('[data-count=present]').textContent(),'0');
 assert.deepEqual(v.errors,[]);await v.context.close();
 console.log('PASS Viewer is not offered School Admin-only pages');
 // School Admin chooses a logo and photos; the login page shows them on a computer only.
 const wide={viewport:{width:1440,height:900}},c=await login('dw-admin',wide),q=c.page;
 assert.equal(await q.locator('#dashboardLevelAnalytics').isHidden(),true,'one school level only needs no pie');
 await open(q,'./school-settings.html');
 const profile=q.locator('#nativeSchoolProfile');await profile.locator('#brandingPhotoFiles:enabled').waitFor();
 const pictures=await q.evaluate(()=>['#1769d2','#00a888','#e76624','#6a4ce2','#d28e05','#ec4647'].map((color,i)=>{const x=document.createElement('canvas');x.width=1800;x.height=1200;const g=x.getContext('2d');g.fillStyle=color;g.fillRect(0,0,1800,1200);g.fillStyle='#fff';g.font='300px sans-serif';g.fillText(String(i+1),800,700);return x.toDataURL('image/jpeg').split(',')[1]}));
 const file=(b64,name)=>({name,mimeType:'image/jpeg',buffer:Buffer.from(b64,'base64')});
 await profile.locator('#brandingLogoFile').setInputFiles(file(pictures[0],'logo.jpg'));await profile.locator('#brandingPhotoFiles:enabled').waitFor();
 await profile.locator('#brandingPhotoFiles').setInputFiles(pictures.map((x,i)=>file(x,'p'+i+'.jpg')));
 await profile.locator('#brandingPhotos figure').nth(4).waitFor();assert.equal(await profile.locator('#brandingPhotos figure').count(),5,'sixth photo refused');
 await profile.locator('#brandingSave:enabled').click();await profile.getByText('वटा Photo सुरक्षित भयो').waitFor();
 const stored=(await db.doc(base+'/login_branding/photos').get()).data(),main=(await db.doc(base+'/login_branding/main').get()).data();
 assert.equal(stored.photos.length,5);assert.equal(main.banner,stored.photos[0]);assert.ok(main.logo.startsWith('data:image/'));
 await q.waitForFunction(src=>document.getElementById('dashboardWelcomePhoto').getAttribute('src')===src&&document.querySelector('.portal-mark').getAttribute('src').startsWith('data:image/'),main.banner);
 // Establishment in both languages: the English one fills itself, and a later login shows the map without a button.
 for(const [id,v] of [['addressEnglish','Dhunibesi-05, Dhading'],['establishedNepali','2046']]){await profile.locator('#'+id).fill(v);await profile.locator('#'+id).press('Tab')}
 await profile.locator('#saveProfile').click();await profile.getByText('स्थापना सुरक्षित गरियो').waitFor();
 const saved47=(await db.doc(base+'/school_settings/profile').get()).data();assert.deepEqual([saved47.establishedNepali,saved47.establishedEnglish],['२०४६','2046 B.S.']);
 const located=await login('dw-viewer',wide);assert.equal(await located.page.locator('#schoolMapFrame').isVisible(),true);assert.match(await located.page.locator('#schoolMapFrame').getAttribute('src'),/^https:\/\/maps\.google\.com\/maps\?.*Dhunibesi/);
 assert.deepEqual(located.errors,[]);await located.context.close();
 console.log('PASS establishment saved in Nepali and English; school map shown without a button');
 assert.deepEqual(c.errors,[]);await c.context.close();
 const guest=await session(wide);await guest.page.locator('#dashboardSchool').fill(sid);await guest.page.locator('#dashboardEmail').focus();
 await guest.page.locator('#loginPhotos .login-slide').nth(4).waitFor({state:'attached'});assert.equal(await guest.page.locator('#loginPhotos').isVisible(),true);
 const [card,panel]=await guest.page.evaluate(()=>['.login-card','#loginPhotos'].map(x=>document.querySelector(x).getBoundingClientRect().toJSON()));assert.ok(panel.right<=card.left,'photos never cover the login form');
 const first=await guest.page.evaluate(()=>[...document.querySelectorAll('.login-slide')].findIndex(x=>x.classList.contains('active')));
 await guest.page.waitForFunction(n=>[...document.querySelectorAll('.login-slide')].findIndex(x=>x.classList.contains('active'))!==n,first);
 assert.deepEqual(guest.errors,[]);await guest.context.close();
 const phone=await session({viewport:{width:390,height:780},isMobile:true,hasTouch:true});await phone.page.locator('#dashboardSchool').fill(sid);await phone.page.locator('#dashboardEmail').focus();
 await phone.page.waitForFunction(()=>document.querySelector('.hero-logo').getAttribute('src').startsWith('data:image/'));assert.equal(await phone.page.locator('#loginPhotos').count(),0,'phone login layout unchanged');
 assert.deepEqual(phone.errors,[]);await phone.context.close();
 console.log('PASS logo and five photos: Admin Save, login slideshow on computers, one photo on Home, phone login unchanged');
 const full=await login('dw-admin');await runSchoolReport({page:full.page,db,base,open});assert.deepEqual(full.errors,[]);await full.context.close();
 const noReport=await login('dw-viewer');assert.equal(await noReport.page.locator('#verifiedSidebar a[href="./school-report.html"]:not([aria-disabled=true])').count(),0,'School Admin only');await noReport.context.close();
 await runSubjectNames({login,open,db,sid,base});
 await runOptionalSubjects({login,open,db,sid,base});
 await runStreams({login,open,db,sid,base});
 await runStreams910({login,open,db,sid,base});await runStreams11({login,open,db,sid,base});
}finally{
 await browser?.close();server?.close();await rm(temp,{recursive:true,force:true});await deleteApp(app);
}
