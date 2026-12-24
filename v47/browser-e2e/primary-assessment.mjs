// Classes 1–5 CDC assessment (V46's own page inside V47), end to end: real Chromium, canonical V47 Rules and synthetic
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
  v46(x,x.page.locator('#nativePrimaryAssessment'));
  return x;
 };
 // V46's controls carry data-cdc names; the class table and student list sit just below them.
 function v46(x,view){
  x.v=view;x.box=view.locator('#v46Assessment');x.main=x.box.locator('#cdcAssessmentDialog');
  x.f=n=>x.main.locator('[data-cdc="'+n+'"]');
  x.until=async(fn,arg)=>{for(let i=0;i<200;i++){const v=await fn(arg);if(v)return v;await x.page.waitForTimeout(50)}await x.page.screenshot({path:shots+'/failed.png',fullPage:true});throw Error('Timed out: '+fn+' | '+await x.f('class').inputValue()+' '+await x.f('subject').inputValue()+' '+await x.f('themePick').inputValue()+' | '+(await x.multi.allTextContents()).join('').slice(0,300)+' | '+await x.f('workspaceHint').textContent()+x.errors)};
  x.text=(n,re)=>x.until(async()=>re.test(await x.f(n).textContent()));
  x.multi=x.box.locator('[data-cdc-multi]');x.status=x.multi.locator('[role=status]').first();
  x.said=re=>x.until(async()=>await x.status.count()&&re.test(await x.status.textContent()));
  x.pick=async(grade,subject)=>{
   if(await x.f('class').inputValue()!==grade){await x.f('class').selectOption(grade);await x.until(async()=>!(await x.f('class').isDisabled())&&(await x.f('student').locator('option').evaluateAll(o=>o.map(v=>v.value))).every(v=>v.startsWith('c'+grade)))}
   if(subject)await x.f('subject').selectOption(subject);
  };
  x.themes=()=>x.f('themePick').locator('option').evaluateAll(o=>o.map(v=>v.value).filter(Boolean));
  x.fits=async what=>{const wide=await x.box.evaluate(b=>{const w=innerWidth,inScroller=n=>{for(let p=n.parentElement;p&&p!==b.parentElement;p=p.parentElement)if(['auto','scroll'].includes(getComputedStyle(p).overflowX))return true;return false};
   return [...b.querySelectorAll('button,select,input,p,label,h2,h3,summary')].filter(n=>n.offsetParent&&!inScroller(n)&&n.getBoundingClientRect().right>w+1).map(n=>n.tagName+':'+(n.dataset.cdc||n.textContent).slice(0,40))});assert.deepEqual(wide,[],what+' fits the phone')};
 }
 await mkdir(shots,{recursive:true});
 const a=await open('pa-admin',{viewport:{width:1280,height:900}});
 await a.f('class').waitFor();
 assert.deepEqual(await a.f('class').locator('option').evaluateAll(o=>o.map(v=>v.value)),['1','2','3','4','5']);
 assert.deepEqual(await a.f('multiActions').locator('button:visible').allTextContents(),['Class Entry','Student Report','Individual CDC Form']);
 assert.equal(await a.f('showClassForms').getAttribute('aria-pressed'),'true');

 // Class entry, every theme of every subject; the first theme is filled for one student and saved.
 const expected={},saved=async name=>(await db.collection(base+'/'+name).get()).docs.map(d=>({...d.data(),id:d.id}));let tables=0;
 for(const c of ['1','2','3','4','5'])for(const [key,name] of subjectsOf(c)){
  await a.pick(c,name);await a.f('showClassForms').click();const themes=await a.themes(),formless=[];assert.ok(themes.length,c+key+' themes');
  for(const theme of themes){
   await a.f('themePick').selectOption(theme);
   // V46 lists a few general units that have no CDC form of their own, and says so.
   const none=async()=>/उपलब्ध छैन/.test(await a.f('themeEntryMessage').textContent())&&await a.f('themeEntryMessage').isVisible();
   if(await a.until(async()=>await none()?'none':await a.multi.count()&&await a.status.count()&&/सिकाइ उपलब्धि|उपलब्ध छैन/.test(await a.status.textContent())&&'open')==='none'||/उपलब्ध छैन/.test(await a.status.textContent())){formless.push(theme);if(await a.f('showClassForms').getAttribute('aria-pressed')==='false')await a.f('showClassForms').click();continue}
   tables++;const blocks=a.multi.locator('[data-cdc-matrix-outcome]'),n=await blocks.count();assert.ok(n>0);
   assert.equal(await blocks.first().locator('[data-cdc-matrix-student]').count(),3);
   if(expected[key+c])continue;
   const binary=key==='sero'&&Number(c)<=3;
   for(let i=0;i<n;i++){
    const row=blocks.nth(i).locator('[data-cdc-matrix-student="c'+c+'s1"]'),marks=row.locator('[data-cdc-matrix-rating=regular]');
    if(binary)for(let j=0;j<4;j++)await marks.nth(j).selectOption(i===0&&j===3?'no':'yes');else await marks.first().selectOption(String(i%4+1));
   }
   assert.match(await blocks.first().locator('[data-cdc-matrix-date=regular]').first().inputValue(),/^2083-\d\d-\d\d$/,'Today is filled in');
   if(c==='1'&&key==='math'||c==='2'&&key==='sero'||c==='5'&&key==='english')await a.page.screenshot({path:shots+'/class-'+key+c+'.png'});
   await a.multi.locator('[data-cdc-matrix-save]').click();await a.said(new RegExp('सुरक्षित: '+n+' / '+n+' — मूल्याङ्कन सुरक्षित भयो'));
   expected[key+c]={n,theme,binary,sum:binary?n*4-1:[...Array(n)].reduce((k,_,i)=>k+i%4+1,0)};
  }
  assert.ok(expected[key+c],c+key+' has a class form');if(formless.length)console.log('V46 has no class form:',c,key,formless.length,'of',themes.length);
 }
 {const o=await saved('cdc_observations'),b=await saved('cdc_serofero_indicators'),sum=f=>Object.values(expected).filter(f).reduce((k,e)=>k+e.n,0);
  assert.equal(o.length,sum(e=>!e.binary));assert.equal(b.length,sum(e=>e.binary));
  assert.ok([...o,...b].every(d=>d.schoolId===sid&&d.subjectId&&d.stage==='regular'&&d.academicYear==='2083'&&d.createdBy==='pa-admin'&&!('period' in d)))}
 console.log('PASS class entry opens',tables,'V46 forms and saves every CDC subject of Classes 1–5');

 // Correction: V46's Edit button. The old record stays, the new mark is the one that counts, even with an earlier date.
 await a.pick('1','Mathematics');await a.f('themePick').selectOption(expected.math1.theme);await a.said(/सिकाइ उपलब्धि/);
 const row=(x,student)=>x.multi.locator('[data-cdc-matrix-outcome="0"] [data-cdc-matrix-student="'+student+'"]'),mark=(x,s)=>row(x,s).locator('[data-cdc-matrix-rating=regular]').first();
 const before=(await saved('cdc_observations')).length;
 for(const [value,date] of [['4','2083-04-02'],['2','2083-04-01']]){
  await row(a,'c1s1').locator('[data-cdc-matrix-correct=regular]').click();await mark(a,'c1s1').selectOption(value);await row(a,'c1s1').locator('[data-cdc-matrix-date=regular]').fill(date);
  await a.multi.locator('[data-cdc-matrix-save]').click();const want=before+(value==='4'?1:2);
  await a.until(async()=>(await saved('cdc_observations')).length===want&&!(await a.multi.locator('[data-cdc-matrix-save]').isDisabled())&&!(await row(a,'c1s1').locator('[data-cdc-matrix-correct=regular]').isDisabled()));
 }
 expected.math1.sum+=1;
 // A wrong date is refused and nothing is stored.
 await mark(a,'c1s2').selectOption('3');await row(a,'c1s2').locator('[data-cdc-matrix-date=regular]').fill('2083-08-31');await a.multi.locator('[data-cdc-matrix-save]').click();await a.said(/मान्य मिति/);
 assert.equal((await saved('cdc_observations')).length,before+2);
 // Leaving with an unsaved mark asks first.
 a.dialogs.length=0;await a.pick('1','English');assert.match(a.dialogs[0]??'',/सुरक्षित नगरेको/);

 // Individual CDC form: the same mark, then one more entered on the form itself.
 await a.pick('1','Mathematics');await a.f('showSingleForm').click();await a.f('student').selectOption('c1s1');await a.f('themePick').selectOption(expected.math1.theme);
 const ready=x=>x.text('gridStatus',/Entry तयार|अभिलेख पढियो|सुरक्षित भयो|Form ready|सूचक/),readForm=async x=>{if(await x.f('gridRead').isVisible())await x.f('gridRead').click();await ready(x)};
 await readForm(a);const cells=a.f('annexRows');
 assert.equal(await cells.locator('[data-cdc-grid-rating=regular]').first().inputValue(),'2','The corrected mark shows on the form');
 await cells.locator('[data-cdc-grid-edit=support]').first().click();await cells.locator('[data-cdc-grid-editor=level]').selectOption('4');await cells.locator('[data-cdc-grid-editor=remarks]').fill('राम्रो');
 await cells.locator('[data-cdc-grid-save=support]').click();await a.text('gridStatus',/मूल्याङ्कन सुरक्षित भयो/);
 assert.equal(await cells.locator('[data-cdc-grid-rating=support]').first().inputValue(),'4');expected.math1.sum+=2;
 await a.page.screenshot({path:shots+'/form-math1.png',fullPage:true});
 const printed=async(x,button)=>{const [w]=await Promise.all([x.context.waitForEvent('page'),button.click()]);await x.until(()=>w.evaluate(()=>document.querySelectorAll('table').length));return w};
 {const w=await printed(a,a.f('printForm'));assert.match(await w.locator('body').innerText(),/Anita Rai/);await w.close()}
 {const w=await printed(a,a.f('printAll'));assert.equal(await w.locator('.cdc-pupil').count(),3,'One sheet for each student');const pdf=await w.pdf({path:shots+'/print-all.pdf',preferCSSPageSize:true});assert.ok((pdf.toString('latin1').match(/\/Type \/Page\b/g)??[]).length>=3);await w.close()}
 await a.text('batchPrintStatus',/3 विद्यार्थीको A4 फाइल तयार भयो/);
 for(const kind of ['docx','xlsx']){await a.f('exportFormat').selectOption(kind);const [d]=await Promise.all([a.page.waitForEvent('download'),a.f('printForm').click()]);assert.equal(d.suggestedFilename(),'CDC-Class-1-2083.'+kind)}
 console.log('PASS correction, individual CDC form, print one, print all, Word and Excel');

 // Every subject reads back on its own form and in the subject summary.
 for(const c of ['1','2','3','4','5'])for(const [key,name] of subjectsOf(c)){
  const e=expected[key+c];await a.pick(c,name);await a.f('student').selectOption('c'+c+'s1');await a.f('themePick').selectOption(e.theme);await readForm(a);
  assert.ok(await cells.locator('tr').count()>=e.n,c+key+' form rows');
  await a.f('annex3').screenshot({path:shots+'/form-'+key+c+'.png'});
  await a.f('subjectSummaryPanel').evaluate(d=>{d.open=true});await a.f('readSubjectSummary').click();
  await a.until(async()=>{const t=await a.f('subjectSummaryRows').innerText();return t.replace(/[०-९]/g,d=>'०१२३४५६७८९'.indexOf(d)).split(/\s+/).includes(String(e.sum))});
 }
 console.log('PASS every subject reads back on its CDC form and summary');

 // One student, all themes.
 await a.pick('1','Mathematics');await a.f('student').selectOption('c1s1');await a.f('showStudentThemes').click();await a.said(/फाराम: (\d+) \/ \1/);
 assert.equal(await a.multi.locator('details>summary').filter({hasText:/^\d+\. /}).count(),(await a.themes()).length);await a.page.screenshot({path:shots+'/student-report.png'});

 // Annual progress with attendance, and the portfolio with every subject.
 {const day=(d,p)=>db.doc(base+'/attendance/'+d+'_c1s1').set({schoolId:sid,studentId:'c1s1',class:'1',date:d,present:p});await day('2026-05-03',true);await day('2026-05-04',true);await day('2026-05-05',false)}
 await a.f('showSingleForm').click();await a.f('student').selectOption('c1s1');await a.f('extraReports').evaluate(d=>{d.open=true});await a.f('readProgress').click();
 await a.text('annualAttendance',/उपस्थित दिन 2 .*66\.67%/);assert.ok(await a.f('annualRows').locator('tr').count()>=4);
 await a.f('portfolioPanel').evaluate(d=>{d.open=true});await a.f('portfolioRead').click();await a.text('portfolioStatus',/प्रतिवेदन तयार/);
 assert.ok(await a.f('portfolioPreview').locator('.cdc-pupil').count()>=4);await a.f('portfolioPreview').screenshot({path:shots+'/portfolio.png'});
 await a.pick('4','Nepali');await a.f('student').selectOption('c4s1');await a.f('readProgress').click();await a.until(async()=>await a.f('annualRows').locator('tr').count()>=6);
 console.log('PASS student report, annual progress with attendance, portfolio');
 // Older V47 sections open below without disturbing the page above.
 await a.v.locator('#cdcMore>summary').click();await a.v.getByRole('button',{name:'स्थानीय पाठ्यक्रम (२०८३)'}).waitFor();assert.equal(await a.f('class').inputValue(),'4');
 assert.deepEqual(a.errors,[]);

 // V46's report page: coverage of all classes, one student, and a whole class printed at once.
 const reports=async x=>{
  await x.page.evaluate(()=>{const l=document.createElement('a');l.href='./primary-assessment.html#portfolioArea';(document.querySelector('#verifiedSidebar a[href="./primary-assessment.html#portfolioArea"]')??l).click()});
  const hub=x.v.locator('#cdcReportHub');await hub.locator('[data-cdc-hub=preview] tbody tr').first().waitFor();return hub};
 {const hub=await reports(a);
  assert.equal(await hub.locator('[data-cdc-hub=preview] tbody tr').count(),5);assert.match(await hub.locator('[data-cdc-hub=preview] tbody tr').first().innerText(),/Class 1\s+3\s+1/);
  await hub.locator('[data-cdc-hub=grade]').selectOption('1');await hub.locator('[data-cdc-hub=student]').selectOption('c1s1');await hub.locator('[data-cdc-hub=view]').click();
  const detail=a.v.locator('#cdcReportDetail');await detail.locator('[data-cdc=accessNotice]').waitFor();assert.equal(await detail.locator('[data-cdc=student]').inputValue(),'c1s1');
  await a.page.screenshot({path:shots+'/reports.png',fullPage:true});
  await a.v.locator('#cdcAll>summary').click();const all=a.v.locator('#cdcWorkspace'),f=n=>all.locator('[data-f="'+n+'"]'),act=n=>all.locator('[data-a="'+n+'"]'),told=re=>a.until(async()=>re.test(await all.locator('.msg').textContent()));
  await a.until(async()=>await f('subject').locator('option').count()&&(await all.locator('.msg').textContent())==='');
  await f('subject').selectOption('math1');await a.until(async()=>(await all.locator('.msg').textContent())===''&&await f('rtheme').locator('option').count()>1);
  await f('rtheme').selectOption({index:1});await act('view').click();await told(/३ विद्यार्थी · ३ पाना/);
  const ne=v=>String(v).replace(/[0-9]/g,d=>'०१२३४५६७८९'[d]);assert.ok((await all.locator('.form-page').first().locator('tfoot').innerText()).includes(ne(expected.math1.sum)),'The class print agrees with the V46 form');
  {const [w]=await Promise.all([a.context.waitForEvent('page'),act('print').click()]);await w.waitForLoadState();assert.equal(await w.locator('.form-page').count(),3);await w.close()}
  for(const kind of ['docx','xlsx']){const [d]=await Promise.all([a.page.waitForEvent('download'),act(kind).click()]);assert.equal(d.suggestedFilename(),'CDC-Form-Class-1-2083.'+kind)}
  await f('kind').selectOption('summary');await act('view').click();await told(/३ पाना/);await f('kind').selectOption('annual');await f('days').fill('3');await act('view').click();await told(/३ पाना/);assert.match(await all.locator('.form-page').first().innerText(),/६६\.६७%/);
  assert.deepEqual(a.errors,[]);await a.context.close();}
 console.log('PASS report page: coverage, one student, whole class');

 // V46's Delete, for the School Admin only: one mark (with the marks it had replaced), then everything of a class.
 {const x=await open('pa-admin',{viewport:{width:1280,height:900}});await x.f('class').waitFor();await x.pick('1','Mathematics');await x.f('themePick').selectOption(expected.math1.theme);await x.said(/सिकाइ उपलब्धि/);
  const own=async()=>(await saved('cdc_observations')).filter(d=>d.studentId==='c1s1'&&d.subjectId==='math1'&&d.stage==='regular'),start=await own(),topic=start.find(d=>d.date==='2083-04-01').topic;
  assert.equal(start.filter(d=>d.topic===topic).length,3);const others=start.filter(d=>d.topic!==topic).length;
  await row(x,'c1s1').locator('[data-cdc-matrix-delete=regular]').click();await x.until(async()=>(await own()).length===others);
  await x.until(async()=>await mark(x,'c1s1').count()&&await mark(x,'c1s1').inputValue()==='');assert.ok((await own()).every(d=>d.topic!==topic),'a replaced mark never comes back');
  assert.equal(await row(x,'c1s1').locator('[data-cdc-matrix-rating=support]').first().inputValue(),'4','the other stage stays');
  await x.pick('3','Mathematics');await x.f('themePick').selectOption(expected.math3.theme);await x.said(/सिकाइ उपलब्धि/);const rest=async c=>[...await saved('cdc_observations'),...await saved('cdc_serofero_indicators')].filter(d=>c?d.className==='3':d.className!=='3').length,keep=await rest(false);
  assert.ok(await rest(true)>20);await x.multi.locator('[data-cdc-class-delete-all]').click();await x.until(async()=>await rest(true)===0);assert.equal(await rest(false),keep,'other classes stay');
  await x.said(/सफलतापूर्वक मेटाइयो/);await x.page.screenshot({path:shots+'/deleted.png'});assert.deepEqual(x.errors,[]);await x.context.close();
  // Put back what the later checks look at.
  const again=await open('pa-admin',{viewport:{width:1280,height:900}});await again.f('class').waitFor();await again.pick('1','Mathematics');await again.f('themePick').selectOption(expected.math1.theme);await again.said(/सिकाइ उपलब्धि/);
  await mark(again,'c1s1').selectOption('2');await again.multi.locator('[data-cdc-matrix-save]').click();await again.said(/सुरक्षित: 1 \/ 1/);await again.context.close();}
 console.log('PASS Admin deletes one mark and one class; other marks and classes stay');

 // Phone: nothing outside the scrolling tables is cut off.
 const m=await open('pa-admin',{viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});await m.f('class').waitFor();await m.page.waitForTimeout(1500);await m.fits('Start');
 await m.pick('1','Mathematics');await m.f('themePick').selectOption(expected.math1.theme);await m.said(/सिकाइ उपलब्धि/);assert.equal(await mark(m,'c1s1').inputValue(),'2','A fresh sign-in shows the last correction');
 await m.fits('Class entry');
 // The name stays in view when the marks are moved sideways, and only then narrows to at most two lines.
 {const wrap=m.multi.locator('.tablewrap').first(),look=()=>wrap.evaluate(async e=>{for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);const b=e.getBoundingClientRect();return [...e.querySelectorAll('[data-cdc-matrix-name]')].map(n=>{const r=document.createRange(),c=n.getBoundingClientRect();r.selectNodeContents(n);return {left:c.left-b.left,width:c.width,lines:new Set([...r.getClientRects()].map(x=>Math.round(x.top))).size}})});
  assert.ok(await wrap.evaluate(e=>e.querySelector('tbody select').getBoundingClientRect().right<=e.getBoundingClientRect().right),'Name, date and rating show together');
  const still=await look();await wrap.evaluate(e=>{e.scrollIntoView({block:'center'});e.scrollLeft=260});const moved=await look();
  assert.ok(moved.every((n,i)=>Math.abs(n.left)<=2&&n.lines<=2&&n.width<still[i].width-30),JSON.stringify([still,moved]));
  await m.page.screenshot({path:shots+'/phone-class.png'});await wrap.evaluate(e=>{e.scrollLeft=0});assert.deepEqual(await look(),still)}
await m.f('showSingleForm').click();await m.f('student').selectOption('c1s1');await readForm(m);await m.fits('Form');await m.page.screenshot({path:shots+'/phone-form.png'});
 // Every subject's form moves sideways inside its own frame: what is marked stays in view, with its date and rating next to it.
 for(const [grade,subject] of [['1','Mathematics'],['1','Hamro Serofero'],['2','Nepali'],['5','English'],['5','Science and Technology']]){
  await m.pick(grade,subject);const theme=(await m.themes())[0];if(theme)await m.f('themePick').selectOption(theme);await m.f('showSingleForm').click();await m.f('student').selectOption('c'+grade+'s1');await readForm(m);
  await m.f('annexTable').locator('td[data-lead]').first().waitFor();
  const at=await m.f('annexScroll').evaluate(async e=>{const box=e.getBoundingClientRect(),lead=e.querySelector('td[data-lead]'),date=e.querySelector('tbody [data-cdc-grid-date],tbody [data-cdc-grid-rating],tbody select'),rating=e.querySelector('tbody [data-cdc-grid-rating],tbody select');
   e.scrollLeft+=date.closest('td').getBoundingClientRect().left-box.left-lead.offsetWidth;await new Promise(requestAnimationFrame);
   const l=lead.getBoundingClientRect(),d=date.getBoundingClientRect(),r=rating.getBoundingClientRect(),out={page:document.documentElement.scrollWidth<=innerWidth,moves:e.scrollWidth>e.clientWidth,lead:l.left-box.left,date:d.left-l.right,rating:box.right-r.right};e.scrollLeft=9999;await new Promise(requestAnimationFrame);out.still=lead.getBoundingClientRect().left-box.left;
   // At most four lines for what is marked: a wider column first, then three lines with "पूरा पढ्ने".
   out.width=lead.offsetWidth;out.lines=Math.max(...[...e.querySelectorAll('td[data-lead]')].map(c=>{if('leadLong' in c.dataset)return Math.round(c.querySelector('[data-lead-text]').offsetHeight/15.4)+1;const g=document.createRange();g.selectNodeContents(c);let n=0,last=-99;for(const y of [...g.getClientRects()].map(b=>b.top+9999).sort((a,b)=>a-b))if(y-last>6){n++;last=y}return n}));
   const long=()=>e.querySelector('[data-lead-long]');if(long()){const height=()=>long().querySelector('[data-lead-text]').offsetHeight,tap=async()=>{(long().querySelector('button')??long()).click();await new Promise(r=>setTimeout(r,300))},h=height();await tap();const open=height();await tap();out.opens=open>h&&height()===h}return out});
  assert.ok(at.page&&at.moves&&at.lead>=-2&&at.date>=-1&&(at.rating>=0||at.width>141)&&at.lines<=4&&at.opens!==false&&Math.abs(at.still)<=2,subject+' '+JSON.stringify(at));await m.page.screenshot({path:shots+'/phone-form-'+grade+subject.slice(0,3)+'.png'})}
assert.deepEqual(m.errors,[]);await m.context.close();

 // Teacher: assigned subjects only. Viewer: nothing can be entered.
 const t=await open('pa-teacher',{viewport:{width:1280,height:900}});await t.f('class').waitFor();
 assert.deepEqual((await t.f('subject').locator('option').evaluateAll(o=>o.map(v=>v.value).filter(Boolean))).sort(),['Hamro Serofero','Mathematics']);
 await t.pick('1','Mathematics');await t.f('themePick').selectOption(expected.math1.theme);await t.said(/सिकाइ उपलब्धि/);await mark(t,'c1s2').selectOption('3');await t.multi.locator('[data-cdc-matrix-save]').click();await t.said(/सुरक्षित: 1 \/ 1/);
 assert.equal((await saved('cdc_observations')).filter(d=>d.createdBy==='pa-teacher').length,1);assert.equal(await t.multi.locator('[data-cdc-matrix-correct],[data-cdc-matrix-delete],[data-cdc-class-delete-all]').count(),0);assert.deepEqual(t.errors,[]);await t.context.close();
 const w=await open('pa-viewer',{viewport:{width:1280,height:900}});await w.f('class').waitFor();assert.equal(await w.f('accessNotice').isVisible(),true);
 await w.pick('1','Mathematics');await w.f('themePick').selectOption(expected.math1.theme);await w.said(/सिकाइ उपलब्धि/);assert.equal(await mark(w,'c1s1').isDisabled(),true);assert.equal(await w.multi.locator('[data-cdc-matrix-save]').isVisible(),false);
 assert.deepEqual(w.errors,[]);
 // The dashboard menu shows reports to the Admin only; a Viewer opens them on the page's own address.
 await w.page.goto(origin+'/primary-assessment.html?schoolId='+sid+'#portfolioArea');await w.page.locator('#cdcReportHub [data-cdc-hub=preview] tbody tr').first().waitFor();assert.deepEqual(w.errors,[]);await w.context.close();
 // The page opened on its own address works the same way.
 const d=await session({viewport:{width:1280,height:900}});await d.page.goto(origin+'/');await d.page.waitForFunction(()=>!document.getElementById('dashboardLogin').disabled);
 await d.page.locator('#dashboardSchool').fill(sid);await d.page.locator('#dashboardEmail').fill(email('pa-admin'));await d.page.locator('#dashboardPassword').fill(password);await d.page.locator('#dashboardLogin').click();await d.page.waitForFunction(()=>!document.getElementById('dashboardMetricCards').hidden);
 await d.page.goto(origin+'/primary-assessment.html?schoolId='+sid);await d.page.locator('#v46Assessment [data-cdc=themePick]').waitFor();assert.equal(await d.page.locator('#teacherWorksheet').isVisible(),false);assert.deepEqual(d.errors,[]);
 console.log('PASS phone, teacher, viewer and standalone page');
}finally{
 await browser?.close();if(server){server.closeAllConnections?.();await new Promise(r=>server.close(r))}await rm(temp,{recursive:true,force:true});await deleteApp(app);
}
