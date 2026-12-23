// Classes 1–5 CDC assessment, end to end: real Chromium, canonical V47 Rules and synthetic
// Auth/Firestore emulator data only. Every subject and every theme of all five classes is opened.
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
const projectId='demo-smss-v47-browser';
if(process.env.GCLOUD_PROJECT!==projectId||process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8081'||process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9099')
 throw Error('Refuse browser E2E without exact synthetic project and local emulators');
const requireAdmin=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
const {initializeApp,deleteApp}=requireAdmin('firebase-admin/app');
const app=initializeApp({projectId},'primary-assessment-e2e');
const admin=requireAdmin('firebase-admin/auth').getAuth(app),db=requireAdmin('firebase-admin/firestore').getFirestore(app);
const sid='33333005',base='schools/'+sid,password='Synthetic-Test-Only-47!',email=u=>u+'@example.invalid',shots='v47-primary-assessment-artifacts';
const lower=[['nepali','Nepali'],['english','English'],['math','Mathematics'],['sero','Hamro Serofero']];
const upper=[['nepali','Nepali'],['english','English'],['math','Mathematics'],['science','Science and Technology'],['social','Social Studies'],['health','Health, Physical and Creative Arts']];
const subjectsOf=c=>Number(c)<=3?lower:upper;
let browser,server;const temp=await mkdtemp(resolve('.v47-primary-assessment-sdk-'));
try{
 await db.doc(base).set({id:sid,iemisCode:sid,name:'Primary Synthetic School',active:true,rosterManifestMode:'ready',academicWriteFrozen:false});
 for(const [uid,role] of [['pa-admin','school_admin'],['pa-teacher','teacher'],['pa-viewer','viewer'],['pa-idle','teacher']]){await admin.createUser({uid,email:email(uid),password});await db.doc(base+'/members/'+uid).set({uid,schoolId:sid,role,active:true})}
 for(const c of ['1','2','3','4','5']){
  const list=['Anita Rai','Bimal Bahadur Karki','Chandra Gurung'].map((n,i)=>({id:'c'+c+'s'+(i+1),schoolId:sid,class:c,active:true,rollNo:i+1,name:n,nameEnglish:n}));
  const batch=db.batch();
  for(const {id,...rest} of list)batch.set(db.doc(base+'/students/'+id),rest);
  batch.set(db.doc(base+'/class_roster_manifests/'+c),buildDisplayRosterCandidate({schoolId:sid,classId:c,students:list}));
  for(const [key,name] of subjectsOf(c)){
   const id=key+c;batch.set(db.doc(base+'/subjects/'+id),{schoolId:sid,class:c,name,creditHour:4,active:true});
   if(key==='math'||key==='sero')batch.set(db.doc(base+'/teacher_assignments/'+[sid,'pa-teacher',c,id].join(':')),{schoolId:sid,uid:'pa-teacher',classId:c,subjectId:id,active:true});
  }
  await batch.commit();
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
 const open=async(uid,options)=>{
  const x=await session(options);x.dialogs=[];x.page.on('dialog',d=>{x.dialogs.push(d.message());void d.accept()});
  await x.page.goto(origin+'/');await x.page.waitForFunction(()=>!document.getElementById('dashboardLogin').disabled);
  await x.page.locator('#dashboardSchool').fill(sid);await x.page.locator('#dashboardEmail').fill(email(uid));await x.page.locator('#dashboardPassword').fill(password);
  await x.page.locator('#dashboardLogin').click();await x.page.waitForFunction(()=>!document.getElementById('dashboardLogin').offsetParent);
  await x.page.locator('#verifiedSidebar a[href="./primary-assessment.html"]').first().waitFor({state:'attached'});
  await x.page.waitForFunction(()=>document.querySelector('#verifiedSidebar a[href="./primary-assessment.html"]').getAttribute('aria-disabled')!=='true');
  await x.page.locator('#verifiedSidebar a[href="./primary-assessment.html"]').first().evaluate(l=>l.click());
  x.v=x.page.locator('#nativePrimaryAssessment');x.ws=x.v.locator('#cdcWorkspace');
  x.f=n=>x.ws.locator('[data-f="'+n+'"]');x.act=n=>x.ws.locator('[data-a="'+n+'"]');x.tab=n=>x.ws.locator('[data-tab="'+n+'"]').click();
  x.said=async re=>{try{await x.page.waitForFunction(([src])=>new RegExp(src).test(document.querySelector('#nativePrimaryAssessment')?.shadowRoot?.querySelector('.msg')?.textContent??''),[re.source])}catch(e){throw Error('Expected '+re+' but page says: '+await x.ws.locator('.msg').textContent(),{cause:e})}};
  x.ready=()=>x.page.waitForFunction(()=>document.querySelector('#nativePrimaryAssessment')?.shadowRoot?.querySelector('.msg')?.textContent==='');
  x.fits=async what=>{const w=await x.page.evaluate(()=>{const r=document.querySelector('#nativePrimaryAssessment').shadowRoot,wide=innerWidth;return [...r.querySelectorAll('.cw :is(button,select,input,li,p,label,.sheet)')].filter(e=>e.offsetParent&&!e.closest('.paper')&&e.getBoundingClientRect().right>wide+1).length+(document.documentElement.scrollWidth>wide+1?1000:0)});assert.equal(w,0,what+' fits the screen')};
  return x;
 };
 await mkdir(shots,{recursive:true});
 const a=await open('pa-admin',{viewport:{width:1280,height:900}});
 await a.ws.locator('.people li').first().waitFor();
 assert.equal(await a.f('grade').locator('option').count(),5);

 // Every subject of every class: mark one whole theme for one student, both stages and a note, on its CDC form.
 const expected={};
 for(const c of ['1','2','3','4','5']){
  await a.f('grade').selectOption(c);await a.ready();
  for(const [key] of subjectsOf(c)){
   await a.f('subject').selectOption(key+c);await a.ready();await a.tab('student');await a.ready();
   const sheet=a.ws.locator('.sheet'),blocks=sheet.locator('tbody.block'),n=await blocks.count();assert.ok(n>0,c+key+' has outcomes');
   const binary=key==='sero';let sum=0;
   for(let i=0;i<n;i++){
    const regular=blocks.nth(i).locator('button[data-g=regular]');
    if(binary){for(let j=0;j<4;j++)await regular.nth(j*2+(i===0&&j===3?1:0)).click();sum+=i===0?3:4}
    else{const v=i%4+1;await blocks.nth(i).locator('button[data-g=regular][data-v="'+v+'"]').click();sum+=v}
   }
   if(!binary){await blocks.first().locator('button[data-g=support][data-v="4"]').click();sum+=3;await blocks.first().locator('td.note input').fill('राम्रो');await blocks.first().locator('td.note input').press('Tab')}
   assert.match(await a.ws.locator('.count').textContent(),/बाँकी/);
   if(c==='1'&&key==='nepali'||c==='2'&&key==='sero'||c==='5'&&key==='english')await a.page.screenshot({path:shots+'/entry-'+key+c+'.png'});
   await a.act('save').click();await a.said(/सुरक्षित भयो/);
   assert.equal(await a.act('save').isDisabled(),true);
   expected[key+c]={n,sum,binary};
  }
 }
 const saved=async name=>(await db.collection(base+'/'+name).get()).docs.map(d=>d.data());
 {const o=await saved('cdc_observations'),s=await saved('cdc_serofero_indicators');
  assert.equal(o.length,Object.values(expected).filter(e=>!e.binary).reduce((k,e)=>k+e.n+1,0));assert.equal(s.length,Object.values(expected).filter(e=>e.binary).reduce((k,e)=>k+e.n,0));
  assert.ok(o.every(d=>['regular','support'].includes(d.stage)&&d.academicYear==='2083'&&d.createdBy==='pa-admin'));
  assert.ok(o.some(d=>d.method==='राम्रो')&&o.some(d=>d.feedback==='राम्रो'),'Tools used and remarks keep their own fields')}
 console.log('PASS every CDC subject of Classes 1–5 saves both stages from its own form');

 // Class entry: fill, change, half-filled block refused, correction and correction back.
 await a.f('grade').selectOption('1');await a.ready();await a.f('subject').selectOption('math1');await a.ready();await a.tab('class');await a.ready();
 const li=i=>a.ws.locator('.people li').nth(i),press=i=>li(i).locator('button[aria-pressed=true]').textContent();
 assert.equal(await press(0),'१','Mark saved on the form shows in class entry');
 await a.ws.locator('[data-fill="3"]').click();assert.equal(await press(0),'१','Filling does not touch a saved mark');assert.equal(await press(1),'३');
 await li(2).locator('[data-v="4"]').click();await a.act('save').click();await a.said(/सुरक्षित भयो/);
 for(const v of ['2','4']){await li(2).locator('[data-v="'+v+'"]').click();await a.act('save').click();await a.said(/सुरक्षित भयो/)}
 await a.f('subject').selectOption('sero1');await a.ready();
 await li(1).locator('[data-v=yes]').first().click();await a.act('save').click();await a.said(/चारै सूचकमा/);
 assert.equal((await saved('cdc_serofero_indicators')).filter(d=>d.studentId==='c1s2').length,0,'A half-filled block is never saved');
 await a.act('undo').click();await a.ready();
 await a.act('next').click();await a.page.screenshot({path:shots+'/class-entry-sero.png'});
 // A fresh sign-in shows the last correction, not the first entry.
 const again=await open('pa-admin',{viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 await again.ws.locator('.people li').first().waitFor();await again.f('subject').selectOption('math1');await again.ready();
 assert.equal(await again.ws.locator('.people li').nth(2).locator('button[aria-pressed=true]').textContent(),'४');
 console.log('PASS class entry fills, corrects, refuses half blocks and reloads the last mark');

 // Phone: nothing is cut off sideways on any tab.
 await again.page.waitForTimeout(2500);await again.fits('Class entry');await again.page.screenshot({path:shots+'/phone-class.png'});
 for(const [g,k] of [['1','math1'],['1','sero1'],['3','english3'],['4','nepali4'],['5','science5']]){
  await again.f('grade').selectOption(g);await again.ready();await again.f('subject').selectOption(k);await again.ready();await again.tab('class');await again.ready();await again.fits(k+' class entry');
  await again.tab('student');await again.ready();await again.fits(k+' form');await again.page.screenshot({path:shots+'/phone-'+k+'.png',fullPage:false});
 }
 await again.tab('report');await again.fits('Report');await again.act('view').click();await again.said(/पाना/);await again.fits('Report view');await again.page.screenshot({path:shots+'/phone-report.png'});
 console.log('PASS phone width: entry, forms and reports');
 await again.context.close();

 // Reports: one and all, every subject, against the marks entered above.
 const ne=v=>String(v).replace(/[0-9]/g,d=>'०१२३४५६७८९'[d]);
 await a.tab('report');
 for(const c of ['1','2','3','4','5']){
  await a.f('grade').selectOption(c);await a.ready();
  for(const [key] of subjectsOf(c)){
   await a.f('subject').selectOption(key+c);await a.ready();await a.f('kind').selectOption('form');await a.f('who').selectOption('c'+c+'s1');await a.f('rtheme').selectOption('0');
   await a.act('view').click();await a.said(/१ पाना/);
   const page=a.ws.locator('.paper .form-page'),text=await page.innerText(),{n,sum,binary}=expected[key+c],digits=key==='english'?String:ne;
   assert.equal(await page.locator('tbody tr').count(),binary?n*4:n);
   assert.ok(text.includes('Anita Rai')&&!/undefined|null|NaN/.test(text));
   if(binary)assert.ok(text.includes(ne((sum/n).toFixed(2))),c+key+' average');
   else{assert.ok((await page.locator('tfoot').innerText()).includes(digits(sum)),c+key+' total');assert.ok(text.includes(digits((100*sum/(4*n)).toFixed(2)))) }
   assert.equal(await page.locator('input,button').count(),0);
   await page.screenshot({path:shots+'/form-'+key+c+'.png'});
   await a.f('kind').selectOption('summary');await a.act('view').click();await a.said(/१ पाना/);
   const line=await a.ws.locator('.paper tbody tr').first().innerText();assert.ok(line.includes(digits(sum)),c+key+' summary');
   if(c==='4'&&key==='nepali')await a.ws.locator('.paper .form-page').screenshot({path:shots+'/summary.png'});
  }
 }
 await a.f('grade').selectOption('4');await a.ready();await a.f('kind').selectOption('form');await a.f('who').selectOption('');await a.f('rtheme').selectOption('0');await a.act('view').click();await a.said(/३ विद्यार्थी · ३ पाना/);
 for(const kind of ['docx','xlsx']){const [d]=await Promise.all([a.page.waitForEvent('download'),a.act(kind).click()]);assert.equal(d.suggestedFilename(),'CDC-Form-Class-4-2083.'+kind);await d.saveAs(shots+'/all.'+kind)}
 const printed=async()=>{const [w]=await Promise.all([a.context.waitForEvent('page'),a.act('print').click()]);await w.waitForLoadState();return w};
 {const w=await printed();assert.equal(await w.locator('.form-page').count(),3);const pdf=await w.pdf({path:shots+'/print-all.pdf',preferCSSPageSize:true});assert.equal((pdf.toString('latin1').match(/\/Type \/Page\b/g)??[]).length,3,'One sheet for each student');await w.close()}
 console.log('PASS CDC forms and summaries for one and all students: view, print, Word, Excel');

 // Annual report: complete subjects get a level, attendance is counted, unfinished ones stay blank.
 {const day=(d,p)=>db.doc(base+'/attendance/'+d+'_c1s1').set({schoolId:sid,studentId:'c1s1',class:'1',date:d,present:p});await day('2026-05-03',true);await day('2026-05-04',true);await day('2026-05-05',false)}
 await a.f('grade').selectOption('1');await a.ready();await a.f('kind').selectOption('annual');await a.f('days').fill('३');await a.f('days').press('Tab');
 assert.equal(await a.f('subject').isVisible(),false);
 await a.act('view').click();await a.said(/३ विद्यार्थी · ३ पाना/);
 {const t=await a.ws.locator('.paper .form-page').first().innerText();assert.match(t,/उपस्थित भएको दिन: २/);assert.match(t,/६६\.६७%/);assert.match(t,/बाँकी: /);await a.ws.locator('.paper .form-page').first().screenshot({path:shots+'/annual1.png'})}
 // Finish Class 5 social studies straight in the database and expect its grade.
 {const {assessmentRecord}=await import('../primary-assessment-records.mjs'),{buildAssessmentWorksheet}=await import('../primary-assessment-teacher-worksheet.mjs'),{assessmentThemeReference}=await import('../primary-assessment-reference.mjs'),{themeSlots}=await import('../primary-assessment-cdc-form.mjs');
  const catalogue=JSON.parse(await readFile('v47/primary-assessment-reference-2083.json','utf8')),name=subjectsOf('5').find(([k])=>k==='social')[1];
  const model=buildAssessmentWorksheet({schoolId:sid,grade:'5',subjectId:'social5',subjectName:name,key:'socialstudies',roster:{students:[]},ref:assessmentThemeReference({catalogue,grade:'5',subject:'socialstudies'})});
  const batch=db.batch();model.themes.forEach((_,t)=>themeSlots(model,t).forEach((_,i)=>{const {kind,...r}=assessmentRecord({model,themeIndex:t,slotIndex:i,stage:'regular',value:3,date:'2083-05-05'});batch.set(db.collection(base+'/cdc_observations').doc(),JSON.parse(JSON.stringify({...r,schoolId:sid,studentId:'c5s2',className:'5',section:'',subjectId:'social5',subject:name,academicYear:'2083',createdBy:'pa-admin'})))}));await batch.commit()}
 await a.f('grade').selectOption('5');await a.ready();await a.f('kind').selectOption('annual');await a.f('days').fill('');await a.f('who').selectOption('c5s2');await a.act('view').click();await a.said(/१ पाना/);
 {const t=await a.ws.locator('.paper tbody tr').nth(4).innerText();assert.match(t,/B\+ \(3\.2\)/);assert.match(t,/७५\.००%/);await a.ws.locator('.paper .form-page').screenshot({path:shots+'/annual5.png'})}
 {const w=await printed();assert.equal(await w.locator('.annual').count(),1);await w.close()}
 console.log('PASS annual reports for one and all students');

 // Unsaved marks: leaving asks first.
 await a.tab('class');await a.ready();await a.ws.locator('.people li').last().locator('[data-v="2"]').click();a.dialogs.length=0;
 await a.f('grade').focus();await a.f('grade').selectOption('4');await a.ready();assert.match(a.dialogs[0]??'',/सुरक्षित नगरिएका/);
 // Older sections open below without disturbing the entry above.
 await a.v.locator('#cdcMore>summary').click();await a.v.getByRole('button',{name:'स्थानीय पाठ्यक्रम (२०८३)'}).waitFor();
 await a.page.waitForFunction(()=>!document.querySelector('#nativePrimaryAssessment').shadowRoot.getElementById('referenceArea').hidden);
 assert.equal(await a.v.locator('#teacherWorksheet').isVisible(),false);assert.equal(await a.ws.locator('.people li').count(),3);
 assert.deepEqual(a.errors,[]);await a.context.close();

 // Teacher: only the assigned subjects, no annual report; saves and prints. Viewer: reports only.
 const t=await open('pa-teacher',{viewport:{width:1280,height:900}});await t.ws.locator('.people li').first().waitFor();
 assert.deepEqual(await t.f('subject').locator('option').evaluateAll(o=>o.map(x=>x.value).sort()),['math1','sero1']);
 await t.f('subject').selectOption('math1');await t.ready();await t.act('next').click();await t.ws.locator('.people li').nth(1).locator('[data-v="2"]').click();await t.act('save').click();await t.said(/सुरक्षित भयो/);
 assert.equal((await saved('cdc_observations')).filter(d=>d.createdBy==='pa-teacher').length,1);
 await t.tab('report');assert.deepEqual(await t.f('kind').locator('option').evaluateAll(o=>o.map(x=>x.value)),['form','summary']);
 await t.f('rtheme').selectOption('');await t.act('view').click();await t.said(/३ विद्यार्थी/);await t.f('who').selectOption('c1s2');await t.f('kind').selectOption('summary');await t.act('view').click();await t.said(/१ पाना/);
 assert.deepEqual(t.errors,[]);await t.context.close();
 const w=await open('pa-viewer',{viewport:{width:390,height:844}});await w.act('view').waitFor();await w.ready();
 assert.equal(await w.act('save').isVisible(),false);assert.equal(await w.ws.locator('.tabs').isVisible(),false);
 await w.act('view').click();await w.said(/पाना/);await w.f('kind').selectOption('annual');await w.act('view').click();await w.said(/३ पाना/);assert.deepEqual(w.errors,[]);await w.context.close();
 // The page opened on its own address works the same way.
 const d=await session({viewport:{width:1280,height:900}});await d.page.goto(origin+'/');await d.page.waitForFunction(()=>!document.getElementById('dashboardLogin').disabled);
 await d.page.locator('#dashboardSchool').fill(sid);await d.page.locator('#dashboardEmail').fill(email('pa-admin'));await d.page.locator('#dashboardPassword').fill(password);await d.page.locator('#dashboardLogin').click();await d.page.waitForFunction(()=>!document.getElementById('dashboardMetricCards').hidden);
 await d.page.goto(origin+'/primary-assessment.html?schoolId='+sid);await d.page.locator('#cdcWorkspace .people li').first().waitFor();assert.equal(await d.page.locator('#teacherWorksheet').isVisible(),false);assert.deepEqual(d.errors,[]);
 console.log('PASS teacher, viewer and standalone page');
}finally{
 await browser?.close();if(server){server.closeAllConnections?.();await new Promise(r=>server.close(r))}await rm(temp,{recursive:true,force:true});await deleteApp(app);
}
