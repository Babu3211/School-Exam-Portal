// Real Chromium DOM + Firebase Auth/Firestore emulators, no production network.
// Only the Firebase project configuration and emulator SDK wiring are substituted
// on the intercepted test HTTP responses. The deployed source is never changed.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {createV47ApiServer} from '../../src/v47/node-api-server.mjs';
import {once} from 'node:events';
import {mkdtemp,writeFile,readFile,rm,mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {excelWorkbook} from '../excel-workbook.mjs';
import {parseLocalAssessmentSource,LOCAL_SOURCE_REVISION} from '../primary-assessment-local-source.mjs';
import {todayAssessmentDate2083} from '../assessment-date-2083.mjs';
import {v46LowerMathReference} from '../primary-assessment-v46-lower-math.mjs';
import {v46SeroferoThemeRows} from '../primary-assessment-v46-serofero-text.mjs';
import {v46LowerLanguageReference} from '../primary-assessment-v46-lower-language.mjs';
import {v46LanguageHealthThemeRows} from '../primary-assessment-v46-language-health-text.mjs';
import {v46SocialThemeRows} from '../primary-assessment-v46-social-text.mjs';
import {v46ScienceThemeRows} from '../primary-assessment-v46-science-text.mjs';
import {V46_STAFF_EXCEL_HEADERS} from '../v46-staff-excel-schema.mjs';
import {createV47StaticHandler} from '../../v47-runtime/static-handler.mjs';
import {bootstrapNamedRostersInEmulator,previewLegacyRosterPlan,activateReviewedLegacyRosterInEmulator} from '../named-roster-bootstrap.mjs';

const projectId='demo-smss-v47-browser';
if(process.env.GCLOUD_PROJECT!==projectId||process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8081'||process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9099')
 throw Error('Refuse browser E2E without exact synthetic project and local emulators');
const requireAdmin=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
const {initializeApp,deleteApp}=requireAdmin('firebase-admin/app');
const {getAuth}=requireAdmin('firebase-admin/auth');
const {getFirestore}=requireAdmin('firebase-admin/firestore');
const app=initializeApp({projectId},'browser-emulator-only');
const admin=getAuth(app),db=getFirestore(app);
const password='Synthetic-Test-Only-47!';
const schools=[{sid:'11111001',name:'Alpha Synthetic School',student:'Alpha Student',accounts:[['alpha-admin','school_admin'],['alpha-viewer','viewer'],['alpha-teacher','teacher']]},{sid:'22222002',name:'Beta Synthetic School',student:'Beta Student',accounts:[['beta-admin','school_admin']]}];
const sha=s=>createHash('sha256').update(s).digest('hex');
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const email=uid=>uid+'@example.invalid';
const root=resolve('v47/dist');
const temp=await mkdtemp(resolve('.v47-browser-sdk-'));
let browser,server;
try{
 // All Auth accounts and documents are synthetic, isolated emulator data.
 for(const school of schools){
  const {sid,name,student,accounts}=school,base='schools/'+sid;
  await db.doc(base).set({id:sid,iemisCode:sid,name,active:true});
  for(const [uid,role] of accounts){
   await admin.createUser({uid,email:email(uid),password});
   await db.doc(base+'/members/'+uid).set({uid,schoolId:sid,role,active:true});
  }
  await db.doc(base+'/students/s1').set({schoolId:sid,class:'1',active:true,nameEnglish:student});
  // Only synthetic emulator fixtures, never real certificates or gallery images.
  await db.doc(base+'/certificates/c1').set({schoolId:sid,certificateNumber:'TEST/'+sid,certificateType:'Study Certificate',studentName:student,className:'1',issueDate:'2083-08-01',academicYear:'2083'});
  await db.doc(base+'/school_gallery/part_01').set({schoolId:sid,photos:['data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=']});
  await db.doc(base+'/school_public_branding/main').set({schoolId:sid,logoDataUrl:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII='});
  await db.doc(base+'/subjects/math').set({schoolId:sid,class:'1',name:'Mathematics',creditHour:4,active:true});
  const scope={schoolId:sid,classId:'1',subjectId:'math',examId:'final'},components=[
   {key:'count',name:'No. of Learning Achievement',fullMarks:5},
   {key:'got',name:'Obtained Learning Achievement',fullMarks:20}];
  await db.doc(base+'/mark_settings/1_math_final').set({...scope,id:'1_math_final',active:true,components});
  const entries=[{studentId:'s1',isAbsent:false,values:{count:5,got:18},totalObtained:23}];
  const contentDigest=sha(JSON.stringify(canonical([{index:0,count:1,firstStudentId:'s1',lastStudentId:'s1',entries}])));
  const settingsDigest=sha(JSON.stringify(canonical({...scope,components})));
  const common={...scope,publicationId:'pub_browser_'+sid,digest:sha(sid),contentDigest,settingsDigest,rosterCount:1};
  const key=sha(JSON.stringify(['1','math','final']));
  const batch=db.batch();
  batch.set(db.doc(base+'/official_marks_pointers/'+key),common);
  batch.set(db.doc(base+'/official_read_views/'+key),{...common,format:'smss-v47-official-read-view-v1',entries});
  await batch.commit();
 }
 await admin.createUser({uid:'platform-admin',email:email('platform-admin'),password});
 await db.doc('v47_super_admins/platform-admin').set({active:true});
 // Real pinned Firebase SDK, bundled as three entry modules with shared chunks.
 // No CDN network is needed. Emulator connections happen before SDK operations.
 const sources={
  'firebase-app.js':"export * from 'firebase/app';",
  'firebase-auth.js':"export * from 'firebase/auth'; import {getAuth as actual,connectAuthEmulator} from 'firebase/auth'; const seen=new WeakSet(); export function getAuth(app){const auth=actual(app);if(!seen.has(auth)){connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});seen.add(auth)}return auth}",
  'firebase-firestore.js':"export * from 'firebase/firestore'; import {getFirestore as actual,connectFirestoreEmulator,getDocFromServer as actualRead} from 'firebase/firestore'; export async function getDocFromServer(ref){if(globalThis.__v47TestQuotaReadOnce===true){globalThis.__v47TestQuotaReadOnce=false;throw Object.assign(new Error('Synthetic quota read failure'),{code:'resource-exhausted'})}return actualRead(ref)} const seen=new WeakSet(); export function getFirestore(app){const db=actual(app);if(!seen.has(db)){connectFirestoreEmulator(db,'127.0.0.1',8081);seen.add(db)}return db}"
 };
 for(const [name,source] of Object.entries(sources))await writeFile(join(temp,name),source);
 const out=join(temp,'out');
 await build({entryPoints:Object.keys(sources).map(name=>join(temp,name)),outdir:out,bundle:true,splitting:true,format:'esm',platform:'browser',target:'es2022',logLevel:'warning'});
 // Privileged routes are enabled ONLY in this exact loopback synthetic test,
 // never in the production runtime or static Hosting configuration.
 server=createV47ApiServer({auth:admin,firestore:db,publicationEnabled:true,staticHandler:await createV47StaticHandler(root)});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true});
 const cdn='https://www.gstatic.com/firebasejs/11.10.0/';
 const fixtureConfig="export const V47_FIREBASE_CONFIG=Object.freeze("+JSON.stringify({apiKey:'fake-api-key',authDomain:'demo-smss-v47-browser.firebaseapp.com',projectId,appId:'1:123:web:synthetic'})+");";
 async function newSession(storageState){
  const context=await browser.newContext({serviceWorkers:'block',acceptDownloads:true,viewport:{width:1280,height:800},...(storageState?{storageState}:{})});
  // Explicit allowlist: no production Firebase, CDN, maps, or other network.
  await context.route('**/*',async route=>{
   const url=route.request().url();
   if(url.startsWith(cdn)){
    const name=url.slice(cdn.length);
    if(!/^[A-Za-z0-9_-]+\.js$/.test(name))return route.abort();
    return route.fulfill({status:200,contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:await readFile(join(out,name))});
   }
   if(url===origin+'/v47-firebase-config.mjs')return route.fulfill({contentType:'application/javascript',body:fixtureConfig});
   if([origin+'/school-firebase-client.mjs',origin+'/admin-console.mjs',origin+'/first-admin-account.mjs'].includes(url)){
    const source=await readFile(join(root,new URL(url).pathname.slice(1)),'utf8');
    return route.fulfill({contentType:'application/javascript',body:source.replaceAll('smss-exam-portal-v47',projectId)});
   }
   if(url.startsWith(origin+'/')||url.startsWith('http://127.0.0.1:8081/')||url.startsWith('http://127.0.0.1:9099/'))return route.continue();
   return route.abort();
  });
  const page=await context.newPage();
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  return {context,page,errors};
 }
 const wait=async(page,fn,arg)=>page.waitForFunction(fn,arg,{timeout:30000});
 // Capture the actual rendered print DOM from the verified emulator screen.
 // Render a detached offline copy, so no print-dialog or live data is needed.
 async function verifyAnnualPrint(page,columns,rows,artifact){
  await page.evaluate(()=>{window.__annexPrint=null;window.print=()=>{window.__annexPrint={markup:document.getElementById('portfolioPrint').outerHTML,styles:[...document.querySelectorAll('style')].map(s=>s.textContent).join('\n'),text:document.getElementById('portfolioPrint').textContent}}});
  await page.locator('#annualReviewPrint').click();await wait(page,()=>!!window.__annexPrint);
  const captured=await page.evaluate(()=>window.__annexPrint);
  assert.match(captured.text,/NOT official annual report/);assert.match(captured.text,/प्रधानाध्यापक/);assert.match(captured.text,/रोल नं\./);
  const printContext=await browser.newContext({offline:true,viewport:{width:1032,height:703}});
  try{
   const p=await printContext.newPage();
   await p.setContent('<!doctype html><html lang="ne"><head><meta charset="utf-8"><style>'+captured.styles+'</style></head><body class="portfolio-printing">'+captured.markup+'</body></html>');
   await p.emulateMedia({media:'print'});await p.evaluate(()=>document.fonts.ready);
   assert.equal(await p.locator('.annual-annex').count(),1);
   assert.equal(await p.locator('.annual-annex th').count(),columns);
   assert.equal(await p.locator('.annual-annex tbody tr').count(),rows);
   assert.equal(await p.locator('.annual-annex table').evaluate(n=>n.scrollWidth<=n.clientWidth+1),true,'No table horizontal overflow');
   const pdf=await p.pdf({preferCSSPageSize:true,printBackground:true});
   const raw=pdf.toString('latin1');assert.equal((raw.match(/\/Type\s*\/Page\b/g)||[]).length,1,'Annual review fits one physical page');
   const media=raw.match(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/);assert.ok(media,'PDF page size');assert.ok(Math.abs(Number(media[1])-841.89)<3&&Math.abs(Number(media[2])-595.28)<3,'A4 landscape dimensions');
   await mkdir('v47-annual-print-artifacts',{recursive:true});await writeFile('v47-annual-print-artifacts/'+artifact+'.pdf',pdf);
   console.log('PASS CDC annual annex synthetic A4 PDF: '+artifact+' — '+columns+' columns, '+rows+' rows, one page');
  }finally{await printContext.close()}
 }
 let dashboardScreensCaptured=false;
 async function captureDashboardReference(page){
  const original=page.viewportSize();
  await mkdir('v47-dashboard-visual-artifacts',{recursive:true});
  try{
   for(const [name,width,height] of [['desktop',1792,854],['desktop-narrow',1170,1280],['laptop',1280,800],['laptop-compact',1024,600],['tablet',768,1024],['mobile',390,844],['small-mobile',320,640],['mobile-landscape',667,375]]){
    await page.setViewportSize({width,height});
    await page.evaluate(()=>{window.scrollTo(0,0);document.getElementById('verifiedSidebar').scrollTop=0});
    const layout=await page.evaluate(()=>{
     const sidebar=document.getElementById('verifiedSidebar'),art=getComputedStyle(sidebar,'::after'),menu=document.getElementById('schoolModuleNavigation'),logout=document.getElementById('sidebarLogout');
     return {fits:document.documentElement.scrollWidth<=innerWidth,art:art.backgroundImage,artPointer:art.pointerEvents,artDisplay:art.display,logoutInside:logout.getBoundingClientRect().bottom<=sidebar.getBoundingClientRect().bottom,menuVisible:getComputedStyle(menu).display!=='none',lowerColumns:getComputedStyle(document.querySelector('.dashboard-lower-grid')).gridTemplateColumns.split(' ').length,quickColumns:getComputedStyle(document.querySelector('.quick-links[aria-label="Daily school work"]')).gridTemplateColumns.split(' ').length,menuLeft:sidebar.getBoundingClientRect().right<=document.getElementById('dashboard-top').getBoundingClientRect().left+1,menuAbove:sidebar.getBoundingClientRect().bottom<=document.getElementById('dashboard-top').getBoundingClientRect().top+1,toggleHidden:getComputedStyle(document.getElementById('mobileMenuToggle')).display==='none',topLevelCount:menu.children.length,allTopicsVisible:[...menu.children].every(el=>getComputedStyle(el).display!=='none'&&el.getBoundingClientRect().width>0),lightSidebar:getComputedStyle(sidebar).backgroundColor,menuText:getComputedStyle(menu.querySelector('a.portal-home')).color,regularMenuText:getComputedStyle(menu.querySelector('a[data-school-module]')).color,lightHeading:getComputedStyle(document.querySelector('.quick-panel h2')).backgroundImage,welcomeStrip:getComputedStyle(document.querySelector('.dashboard-heading')).backgroundColor,welcomeTitle:document.getElementById('dashboardWelcome').textContent,analyticsGradient:getComputedStyle(document.querySelector('.analytics-bar-fill')).backgroundImage,analyticsTrack:getComputedStyle(document.querySelector('.analytics-bar-track')).height,sharedIcons:[...menu.querySelectorAll('.sidebar-icon')].every(icon=>icon.tagName==='SPAN'&&getComputedStyle(icon).backgroundImage==='none'&&!!icon.textContent.trim()),illustration:getComputedStyle(document.querySelector('.quick-action .module-icon')).backgroundImage};
    });
    if(!layout.fits){
     const overflow=await page.evaluate(()=>({width:innerWidth,documentWidth:document.documentElement.scrollWidth,bodyWidth:document.body.scrollWidth,boxes:[...document.querySelectorAll('body *')].filter(el=>el.getClientRects().length&& !el.closest('.analytics-bars,.assessment-table-wrap,.class-chart')).map(el=>{const r=el.getBoundingClientRect();return {tag:el.tagName,id:el.id,cls:typeof el.className==='string'?el.className:'svg',left:Math.round(r.left*100)/100,right:Math.round(r.right*100)/100,scroll:el.scrollWidth,client:el.clientWidth}}).filter(r=>r.right>innerWidth+0.5||r.left<-.5||r.scroll>r.client+2).slice(0,25)}));
     console.log('Dashboard horizontal overflow diagnostic '+name+': '+JSON.stringify(overflow));
     await page.screenshot({path:'v47-dashboard-visual-artifacts/'+name+'-overflow.png',fullPage:true,animations:'disabled'});
    }
    assert.ok(layout.fits,name+' dashboard fits viewport');assert.equal(layout.lightSidebar,'rgb(255, 255, 255)');assert.equal(layout.menuText,'rgb(40, 102, 166)');assert.equal(layout.regularMenuText,'rgb(40, 102, 166)');assert.match(layout.lightHeading,/rgb\(227, 241, 255\)/);assert.equal(layout.welcomeStrip,'rgb(98, 89, 202)');assert.equal(layout.welcomeTitle,'Welcome to Exam Management Portal');assert.match(layout.analyticsGradient,/rgb\(117, 183, 255\)/);assert.equal(layout.analyticsTrack,width<=700?'120px':'142px');assert.match(layout.illustration,/data:image\/svg\+xml/);assert.equal(layout.sharedIcons,true,name+' native full-colour shared menu icons');assert.equal(layout.quickColumns,width<=700?2:width<=1050?3:5);assert.equal(width<=700?layout.menuAbove:layout.menuLeft,true);assert.equal(layout.toggleHidden,true);assert.equal(layout.topLevelCount,12);assert.equal(layout.allTopicsVisible,true);
    if(width>850){
     assert.equal(layout.artDisplay,'none');
     assert.equal(layout.artPointer,'none');
     assert.equal(layout.menuVisible,true);
     assert.equal(layout.lowerColumns,2);
     assert.equal(layout.logoutInside,true,name+' logout remains visible');
    }else{assert.equal(layout.menuVisible,true);assert.equal(layout.lowerColumns,1);assert.equal(layout.artDisplay,'none');assert.equal(layout.artPointer,'none');assert.equal(await page.locator('#sidebarLogout').isVisible(),true)}
    const fit=await page.evaluate(()=>{
     const header=document.querySelector('.dashboard-heading'),greeting=header.querySelector('.dashboard-greeting'),version=header.querySelector('.dashboard-version'),welcome=document.querySelector('.dashboard-welcome'),main=document.getElementById('dashboard-top'),sidebar=document.getElementById('verifiedSidebar');
     const cards=[...document.querySelectorAll('.quick-links[aria-label="Daily school work"] .quick-action')].filter(n=>n.getClientRects().length).map(n=>n.getBoundingClientRect());
     const metrics=[...document.querySelectorAll('#dashboardMetricCards .metric-card')].filter(n=>n.getClientRects().length).map(n=>n.getBoundingClientRect());
     const r=header.getBoundingClientRect(),g=greeting.getBoundingClientRect(),v=version.getBoundingClientRect();
     const m=main.getBoundingClientRect(),s=sidebar.getBoundingClientRect();
     return {headerHeight:r.height,welcomeHeight:welcome.getBoundingClientRect().height,sameHeaderRow:v.top<g.bottom&&v.bottom>g.top,mainWidth:m.width,centered:Math.abs((m.left-s.right)-(innerWidth-m.right))<=2,
      cardHeights:cards.map(x=>x.height),metricHeights:metrics.map(x=>x.height),
      childrenFit:[...header.children].filter(n=>n.getClientRects().length).every(n=>{const x=n.getBoundingClientRect();return x.left>=r.left-1&&x.right<=r.right+1}),
      cardsFit:cards.every(x=>x.left>=m.left-1&&x.right<=m.right+1)};
    });
    assert.ok(fit.childrenFit&&fit.cardsFit,name+' compact header and cards fit within main content');
    const build=await page.locator('#portalBuild').textContent();assert.equal(await page.locator('#dashboardBuild').textContent(),build.replace(/^Build\s*/i,'· '),name+' dashboard displays same injected build');
    assert.ok(Math.max(...fit.cardHeights)-Math.min(...fit.cardHeights)<=1,name+' equal quick menu card heights');
    assert.ok(Math.max(...fit.metricHeights)-Math.min(...fit.metricHeights)<=1,name+' equal metric heights');
    assert.ok(fit.welcomeHeight<=160,name+' compact welcome');
    if(width>=1024){
     assert.ok(fit.headerHeight<=105,name+' slim desktop header');
     assert.ok(fit.sameHeaderRow,name+' date/version stays alongside greeting');
     assert.ok(fit.mainWidth<=1440&&fit.centered,name+' centered bounded main content');
    }
    if(width<=700&&fit.headerHeight>200){
     console.log('Phone header geometry diagnostic '+name+': '+JSON.stringify(await page.locator('.dashboard-heading').evaluate(el=>({height:el.getBoundingClientRect().height,children:[...el.children].filter(n=>n.getClientRects().length).map(n=>({id:n.id,cls:n.className,width:n.getBoundingClientRect().width,height:n.getBoundingClientRect().height,top:n.getBoundingClientRect().top-el.getBoundingClientRect().top}))}))));
     await page.screenshot({path:'v47-dashboard-visual-artifacts/'+name+'-header.png',fullPage:true,animations:'disabled'});
    }
    if(width<=700)assert.ok(fit.headerHeight<=200,name+' phone header wraps without overflow');
    console.log('PASS compact dashboard geometry '+name+': '+JSON.stringify({headerHeight:fit.headerHeight,welcomeHeight:fit.welcomeHeight,mainWidth:fit.mainWidth}));
    await page.screenshot({path:'v47-dashboard-visual-artifacts/'+name+'.png',fullPage:true,animations:'disabled'});
   }
   console.log('PASS dashboard reference at desktop/laptop/mobile; synthetic screenshots retained');
  }finally{await page.setViewportSize(original)}
 }
 async function login(page,sid,uid,success=true,studentCount='1',loginEmail=email(uid)){
  await page.goto(origin+'/');
  await wait(page,()=>!document.getElementById('dashboardLogin').disabled);
  assert.equal(await page.locator('#verifiedSidebar').isVisible(),false);
  assert.equal(await page.locator('#verifiedDashboard').isVisible(),false);
  assert.equal(await page.locator('#dashboardConnect').isVisible(),false);
  assert.equal(await page.locator('#dashboardLoginFields').isVisible(),true);
  // V46 source geometry: one card with brand, 440px desktop / 430px
  // phone maximum. V47 retains its extra school identity control.
  const viewport=page.viewportSize();
  try{
   for(const width of [1440,390,320]){
    await page.setViewportSize({width,height:width===1440?900:740});
    const geometry=await page.evaluate(()=>{
     const card=document.querySelector('.login-card'),r=card.getBoundingClientRect();
     return {width:r.width,max:parseFloat(getComputedStyle(card).maxWidth),
      singleCard:card.contains(document.querySelector('.portal-hero')),
      fits:document.documentElement.scrollWidth<=innerWidth,
      inputHeight:document.getElementById('dashboardEmail').getBoundingClientRect().height,
      buttonHeight:document.getElementById('dashboardLogin').getBoundingClientRect().height};
    });
    assert.equal(geometry.max,width<=480?430:440);
    assert.ok(geometry.singleCard&&geometry.fits&&geometry.width<=width);
    assert.ok(geometry.inputHeight>=42&&geometry.buttonHeight>=43);
    if(width<=480){
     assert.ok(geometry.inputHeight>=44&&geometry.buttonHeight>=44);
     for(const id of ['forgotPasswordToggle','onlineResultToggle']){
      const button=page.locator('#'+id);
      assert.ok((await button.boundingBox()).height>=44);
      await button.click();
      assert.equal(await button.getAttribute('aria-expanded'),'true');
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      await button.click();
      assert.equal(await button.getAttribute('aria-expanded'),'false');
     }
     assert.equal(await page.locator('.login-social').isVisible(),true);
    }
   }
  }finally{await page.setViewportSize(viewport)}
  if(await page.locator('#rememberedSchool').isVisible())await page.locator('#changeSchool').click();
  await page.locator('#dashboardSchool').fill(sid);
  await page.locator('#dashboardEmail').fill(loginEmail);
  await page.locator('#dashboardPassword').fill(password);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true,'Login must fit viewport');
  await page.locator('#dashboardLogin').click();
  if(success){
   await wait(page,s=>document.getElementById('schoolIdentity').textContent.includes(s),sid);
   await wait(page,()=>!document.getElementById('dashboardMetricCards').hidden);
   assert.equal(await page.locator('[data-metric="students"]').textContent(),studentCount);
   assert.equal(await page.locator('#dashboardPassword').inputValue(),'');
   assert.equal(await page.locator('#dashboardLoginFields').isVisible(),false);
   assert.equal(await page.locator('#verifiedSidebar').isVisible(),true);
   assert.equal(await page.locator('#verifiedDashboard').isVisible(),true);
   assert.equal(await page.locator('[data-post-release]:visible').count(),0);
   assert.equal(await page.locator('[data-post-release][aria-disabled="true"][tabindex="-1"]').count(),0);
   const assessmentQuick=page.locator('.quick-action[href="./primary-assessment.html"]');
   const member=(await db.doc('schools/'+sid+'/members/'+uid).get()).data();
   const teacher=member?.role==='teacher';
   if(!teacher)assert.equal(await page.locator('[data-school-module][href="./question-paper.html"][aria-disabled="false"]').count(),2);
   let teacherDuties=[];
   if(teacher){
    const snapshot=await db.collection('schools/'+sid+'/teacher_assignments').where('uid','==',uid).get();
    teacherDuties=snapshot.docs.map(d=>d.data()).filter(d=>d.active===true);
    const permitted=await page.locator('[data-school-module][aria-disabled="false"]').evaluateAll(links=>[...new Set(links.map(link=>link.getAttribute('href')))].sort());
    const expected=[];
    if(teacherDuties.some(d=>d.subjectId!=='attendance'))expected.push('./marks-entry.html','./teacher-assigned-class.html');
    if(teacherDuties.length>0)expected.push('./attendance.html'); // Daily and academic duties use separate guarded controls.
    if(teacherDuties.some(d=>d.subjectId!=='attendance'&&['8','9','10'].includes(d.classId)))expected.push('./question-paper.html');
    if(teacherDuties.some(d=>d.subjectId!=='attendance'&&['1','2','3','4','5'].includes(d.classId)))expected.push('./primary-assessment.html');
    assert.deepEqual(permitted,expected.sort(),'Teacher only has active duty navigation');
    assert.equal(await page.locator('#teacherNoDutyNotice').isVisible(),teacherDuties.length===0,'No-duty teacher must see explanation, not permissions');
    assert.equal(await page.locator('#verifiedSidebar a[href="./admin.html"]').isVisible(),false);
    assert.equal(await page.locator('.quick-action[href="./school-settings.html"]').first().isVisible(),false);
   }
   const assessmentAllowed=!teacher||teacherDuties.some(d=>d.subjectId!=='attendance'&&['1','2','3','4','5'].includes(d.classId));
   assert.equal(await assessmentQuick.isVisible(),assessmentAllowed);
   assert.equal(await page.locator('.quick-action .module-icon').count(),18);
   await wait(page,()=>!document.getElementById('dashboardClassAnalytics').hidden);
   assert.equal(await page.locator('.dashboard-lower-grid').isVisible(),true);
   if(uid.endsWith('-viewer')){
    await wait(page,()=>document.getElementById('dashboardActiveClassCount').textContent!=='—');
    assert.equal(await page.locator('#dashboardActiveClassCount').textContent(),'1');
    assert.match(await page.locator('#dashboardClassStatus').textContent(),/सक्रिय भनी चिनाइएका/);
    assert.equal(await page.locator('#dashboardCurrentAttendance').isVisible(),false);
    assert.equal(await page.locator('#schoolWorkProgress').isVisible(),false);
   }
   assert.equal(await page.locator('#dashboardMetricCards>.metric-card').count(),5);
   assert.equal(await page.locator('.quick-links[aria-label="Daily school work"] .quick-action').count(),14);
   assert.equal(await page.locator('.quick-action[aria-disabled="true"]').filter({hasText:'Question Paper Builder'}).count(),1);
   assert.equal(await page.evaluate(()=>{const ids=['dashboardClassAnalytics','dashboardCurrentAttendance','recentActivityCard','schoolMapSection','dashboardResultPanel','assessmentOverview','schoolWorkProgress','dashboardAnalytics'];return ids.every((id,i)=>i===0||document.getElementById(ids[i-1]).compareDocumentPosition(document.getElementById(id))&Node.DOCUMENT_POSITION_FOLLOWING)}),true,'V46 sections before V47 extras');
   assert.equal(await assessmentQuick.locator('.module-icon').isVisible(),assessmentAllowed);
   assert.equal(await assessmentQuick.locator('.module-icon').textContent(),'📝');
   // The owner observed invisible icons on the actual phone. Check computed
   // artwork, not merely presence of the icon's text/span.
   for(const selector of ['a[href="./grade-sheet.html"]','a[href="./marks-entry.html#settingsCreateArea"]','span[data-quick-style="7"]']){
    const icon=page.locator('.quick-links[aria-label="Daily school work"] '+selector+' .module-icon');
    assert.equal(await icon.count(),1);
    assert.match(await icon.evaluate(el=>getComputedStyle(el).backgroundImage),/data:image\/svg\+xml/);
   }
   // Empty historical chart must not reserve plot space; a populated chart
   // still uses the original graph layout. No database changes in this check.
   assert.equal(await page.locator('#dashboardResultBars').evaluate(el=>{
    const probe=el.cloneNode(false);probe.removeAttribute('aria-hidden');
    const wrapper=document.createElement('div');wrapper.style.position='absolute';
    wrapper.style.visibility='hidden';wrapper.append(probe);document.body.append(wrapper);
    try{return getComputedStyle(probe).display==='none'}finally{wrapper.remove()}
   }),true);

   assert.equal(await page.locator('.extra-modules[open]').count(),0);
   assert.equal(await page.locator('.extra-modules').count(),3);
   assert.equal(await page.locator('.assessment-table-wrap').isVisible(),false);
   assert.equal(await page.evaluate(()=>document.getElementById('dashboardMetricCards').getBoundingClientRect().top>document.querySelector('.quick-panel').getBoundingClientRect().top),true,'V46 Quick Menu precedes statistics');
   if(!teacher){
    await page.locator('.extra-modules>summary').first().click();
    assert.equal(await page.locator('.extra-modules').first().evaluate(d=>d.open),true);
    await page.locator('.extra-modules>summary').first().click();
   }
   assert.equal(await assessmentQuick.getAttribute('aria-disabled'),String(!assessmentAllowed));
   assert.equal(await page.locator('#verifiedSidebar a[href="./primary-assessment.html"]').getAttribute('aria-disabled'),String(!assessmentAllowed));
   assert.equal(await page.locator('#mobileMenuToggle').isVisible(),false);
   assert.equal(await page.locator('#schoolModuleNavigation').isVisible(),true);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true,'Dashboard must fit viewport');
   if(uid==='alpha-admin'&&!dashboardScreensCaptured){dashboardScreensCaptured=true;await captureDashboardReference(page)}
  }else{
   await wait(page,()=>document.getElementById('dashboardStatus').textContent.includes('Login असफल'));
   assert.equal(await page.locator('#schoolIdentity').textContent(),'विद्यालय प्रमाणित भएको छैन।');
   assert.equal(await page.locator('[data-school-module][aria-disabled="false"]').count(),0);
  }
 }
 async function report(page,school,role){
  // Restore only the freshly reverified same-tab dashboard school.
  await page.goto(origin+'/grade-ledger.html');
  const native=page.locator('#nativeGradeReport[data-route="grade-ledger"]');
  if(role==='teacher'){
   // The dashboard intentionally offers duty-only Teacher navigation.
   // A bare bookmark must not bypass that existing menu permission.
   await page.locator('#dashboardStatus').filter({hasText:'यो कार्यक्षेत्र खोल्ने अनुमति छैन।'}).waitFor({state:'attached'});
   assert.equal(await native.count(),0);
   assert.equal(await page.locator('#verifiedDashboard').isVisible(),true);
   console.log('PASS Teacher bare Grade Ledger bookmark respects duty-only dashboard permissions');
  }else{
   await native.locator('#reportArea').waitFor({state:'visible'});
   assert.equal(await native.locator('#schoolId').inputValue(),school.sid);
   assert.equal(await native.locator('#password').isVisible(),false);
   assert.match(await native.locator('#verifiedLabel').textContent(),new RegExp(role));
  }
  await page.goto(origin+'/grade-ledger.html?schoolId='+school.sid);
  await wait(page,()=>!document.getElementById('reportArea').hidden);
  assert.match(await page.locator('#verifiedLabel').textContent(),new RegExp(role));
  // Playwright's generic isDisabled() does not classify native OPTION as a
  // supported disabled control. Assert the actual HTMLOptionElement state.
  assert.equal(await page.locator('#reportSource option[value="draft"]').evaluate(option=>option.disabled),role!=='school_admin','Private Draft option must be disabled for '+role);
  assert.equal(await page.locator('#reportSource option[value="reviewedDraft"]').evaluate(option=>option.disabled),role!=='school_admin','Private reviewed Draft option must be disabled for '+role);
  if(role!=='school_admin'){
   const denied=await page.locator('#reportSource').evaluate(select=>{
    const draft=select.querySelector('option[value="draft"]');
    return draft.disabled&&draft.matches(':disabled');
   });
   assert.equal(denied,true,'Native disabled Draft option for '+role);
  }
  await page.locator('#term').selectOption('final');
  await page.locator('#reportSource').selectOption('sparkCommitted');
  await page.locator('#load').click();
  await wait(page,()=>!document.getElementById('ledgerArea').hidden);
  const text=await page.locator('#gradeOutput').textContent();
  assert.ok(text.includes(school.student));assert.ok(!text.includes(school.sid===schools[0].sid?schools[1].student:schools[0].student));
  await wait(page,()=>!document.getElementById('printSheet').disabled);
  assert.match(await page.frameLocator('#sheetFrame').locator('body').textContent(),/NOT VALID FOR OFFICIAL USE/);
  assert.equal(await page.locator('#gradeOutput tbody tr td').last().textContent(),'4.00');
  const sheetBody=page.frameLocator('#sheetFrame').locator('body');
  assert.match(await sheetBody.textContent(),/GPA: 4\.00/);
  const watermark=await page.frameLocator('#sheetFrame').locator('.sheet').evaluate(el=>({repeat:getComputedStyle(el,':before').backgroundRepeat,adjust:getComputedStyle(el,':before').printColorAdjust}));
  assert.equal(watermark.repeat,'repeat');assert.equal(watermark.adjust,'exact');
  const downloadPromise=page.waitForEvent('download',{timeout:30000});
  await page.locator('#exportExcel').click();const download=await downloadPromise;
  assert.match(download.suggestedFilename(),/UNAPPROVED-.*\.xlsx$/);
  const bytes=await readFile(await download.path());assert.equal(bytes.subarray(0,2).toString(),'PK');
  // Switch from a successfully rendered report to a term with no migrated
  // marks. Reuse the actual authenticated UI; do not fabricate any score.
  if(role==='school_admin'){
   await page.locator('#term').selectOption('1st');
   await page.locator('#historicalReference').click();
   const previousClass=await page.locator('#schoolClass').inputValue();
   await page.locator('#schoolClass').selectOption(previousClass==='6'?'7':'6');
   assert.equal(await page.locator('#reportSource').inputValue(),'legacy');
   assert.match(await page.locator('#progress').textContent(),/पुराना सुरक्षित V46 अङ्क मात्र/);
   assert.equal(await page.locator('#exportExcel').isDisabled(),true);
   await page.locator('#schoolClass').selectOption(previousClass);
   assert.equal(await page.locator('#reportSource').inputValue(),'legacy');
   await page.locator('#load').click();
   await wait(page,()=>document.getElementById('message').textContent.includes('0 अङ्क अभिलेख उपलब्ध'));
   assert.match(await page.locator('#message').textContent(),/पूर्ण Grade Preview तयार भएन/);
   assert.equal(await page.locator('#ledgerArea').isVisible(),false);
   assert.equal(await page.locator('#sheetArea').isVisible(),false);
   assert.equal(await page.locator('#gradeOutput').textContent(),'');
   assert.equal(await page.locator('#sheetFrame').getAttribute('srcdoc'),null);
   assert.equal(await page.locator('#exportExcel').isDisabled(),true);
   assert.equal(await page.locator('#printSheet').isDisabled(),true);
   console.log('PASS incomplete legacy term shows Nepali counts, clears previous report and disables print/export');
   // First Term has no canonical Settings in this synthetic fixture. Default
   // Settings-based report must explain the prerequisite, not fall back.
   await page.locator('#reportSource').selectOption('draft');
   await page.locator('#load').click();
   await wait(page,()=>document.getElementById('message').textContent.includes('Assessment Settings तयार छैन'));
   assert.match(await page.locator('#message').textContent(),/Historical Reference/);
   assert.equal(await page.locator('#reportSource').inputValue(),'draft');
   assert.equal(await page.locator('#gradeOutput').textContent(),'');
   assert.equal(await page.locator('#exportExcel').isDisabled(),true);
   assert.equal(await page.locator('#printSheet').isDisabled(),true);
   console.log('PASS missing canonical Settings explains next action in Nepali and keeps report fail-closed');
  }
  await page.goto(origin+'/mark-ledger.html?schoolId='+school.sid);
  await wait(page,()=>!document.getElementById('login').disabled);await page.locator('#login').click();await wait(page,()=>!document.getElementById('reportArea').hidden);
  await page.locator('#term').selectOption('final');await page.locator('#reportSource').selectOption('configuredCommitted');await page.locator('#load').click();
  await wait(page,()=>!document.getElementById('ledgerArea').hidden);
  const configuredText=await page.locator('#gradeOutput').textContent();assert.ok(configuredText.includes(school.student));assert.ok(!configuredText.includes(school.sid===schools[0].sid?schools[1].student:schools[0].student));
  assert.equal(await page.locator('#sheetArea').isVisible(),false);assert.equal(await page.locator('#printSheet').isDisabled(),true);
  assert.match(await page.locator('#gradeOutput thead').textContent(),/Full Marks/);
  // Explicit marks-only historical review must remain usable when no
  // complete historical results exist; exercise the actual authenticated DOM.
  await page.locator('#term').selectOption('1st');
  await page.locator('#historicalReference').click();
  assert.equal(await page.locator('#partialHistorical').isEnabled(),true);
  assert.equal(await page.locator('#partialHistorical').isChecked(),false);
  await wait(page,()=>!document.getElementById('partialHistoryArea').hidden);
  assert.match(await page.locator('#partialHistoryTable').textContent(),/Missing/);
  assert.ok((await page.locator('#partialHistoryTable').textContent()).includes(school.student));
  assert.ok(!(await page.locator('#partialHistoryTable').textContent()).includes(school.sid===schools[0].sid?schools[1].student:schools[0].student));
  assert.equal(await page.locator('#ledgerArea').isVisible(),false);
  assert.equal(await page.locator('#sheetArea').isVisible(),false);
  assert.equal(await page.locator('#exportExcel').isDisabled(),true);
  assert.equal(await page.locator('#printSheet').isDisabled(),true);
  console.log('PASS Mark Ledger automatic incomplete historical inventory without grade/export: '+role);
  await page.locator('#partialHistorical').check();
  await page.locator('#load').click();
  await wait(page,()=>!document.getElementById('partialHistoryArea').hidden);
  assert.match(await page.locator('#partialHistoryTable').textContent(),/Missing/);
  assert.ok((await page.locator('#partialHistoryTable').textContent()).includes(school.student));
  assert.ok(!(await page.locator('#partialHistoryTable').textContent()).includes(school.sid===schools[0].sid?schools[1].student:schools[0].student));
  assert.equal(await page.locator('#ledgerArea').isVisible(),false);
  assert.equal(await page.locator('#sheetArea').isVisible(),false);
  assert.equal(await page.locator('#exportExcel').isDisabled(),true);
  assert.equal(await page.locator('#printSheet').isDisabled(),true);
  await page.locator('#reportSource').selectOption('configuredCommitted');
  assert.equal(await page.locator('#partialHistorical').isChecked(),false);
  assert.equal(await page.locator('#partialHistorical').isDisabled(),true);
  assert.equal(await page.locator('#partialHistoryArea').isVisible(),false);
  assert.equal(await page.locator('#partialHistoryTable').textContent(),'');
  console.log('PASS actual browser historical marks-only inventory, missing cells, tenant isolation and cleared review with export/print disabled: '+role);
  // The native Mark Entry Ledger must show available historical totals even
  // when a class is incomplete, without silently treating it as a full report.
  await page.goto(origin+'/mark-entry-ledger.html?schoolId='+school.sid);
  await wait(page,()=>!document.getElementById('login').disabled);await page.locator('#login').click();await wait(page,()=>!document.getElementById('reportArea').hidden);
  await page.locator('#term').selectOption('1st');
  await page.locator('#reportSource').selectOption('legacy');
  assert.equal(await page.locator('#partialHistorical').isChecked(),false);
  await page.locator('#load').click();
  await wait(page,()=>!document.getElementById('partialHistoryArea').hidden);
  const partial=await page.locator('#partialHistoryTable').textContent();
  assert.match(partial,/Missing/);
  assert.ok(partial.includes(school.student));
  assert.ok(!partial.includes(school.sid===schools[0].sid?schools[1].student:schools[0].student));
  assert.equal(await page.locator('#ledgerArea').isVisible(),false);
  assert.equal(await page.locator('#sheetArea').isVisible(),false);
  assert.equal(await page.locator('#exportExcel').isDisabled(),true);
  assert.equal(await page.locator('#exportIemisTransfer').isDisabled(),true);
  assert.equal(await page.locator('#exportIemisTransfer').isVisible(),false);
  assert.equal(await page.locator('#printSheet').isDisabled(),true);
  await page.locator('#reportSource').selectOption('configuredCommitted');
  assert.equal(await page.locator('#partialHistoryArea').isVisible(),false);
  assert.equal(await page.locator('#partialHistoryTable').textContent(),'');
  console.log('PASS actual browser incomplete Mark Entry Ledger shows verified inventory only, no grade/Excel/IEMIS transfer: '+role);
  await page.locator('#logout').click();await wait(page,()=>document.getElementById('reportArea').hidden);
  assert.equal(await page.locator('#gradeOutput').textContent(),'');
 }
 // End-to-end configured Grade Ledger/Sheet with nonstandard saved maxima.
 // Only synthetic school A, no publication API or production write.
 {
  const sid=schools[0].sid,base='schools/'+sid,scope={schoolId:sid,classId:'9',subjectId:'configured_math',examId:'1st'};
  const id='9_configured_math_1st',studentId='configured_s1',subjectName='Mathematics';
  const components=[{key:'a',name:'Participation',fullMarks:5},{key:'b',name:'Practical/Project',fullMarks:30},{key:'c',name:'First Term Examination',fullMarks:15}];
  const entries=[{studentId,isAbsent:false,values:{a:4,b:24,c:12},totalObtained:40}];
  const pointerKey=sha(JSON.stringify(['9','configured_math','1st']));
  const common={...scope,publicationId:'pub_configured_browser',digest:sha('configured-grade-browser'),contentDigest:sha(JSON.stringify(canonical([{index:0,count:1,firstStudentId:studentId,lastStudentId:studentId,entries}]))),settingsDigest:sha(JSON.stringify(canonical({...scope,components}))),rosterCount:1};
  const fixture=new Map([
   [base+'/students/'+studentId,{schoolId:sid,class:'9',active:true,nameEnglish:'Configured Student'}],
   [base+'/subjects/configured_math',{schoolId:sid,class:'9',active:true,name:subjectName,creditHour:5}],
   [base+'/mark_settings/'+id,{...scope,id,active:true,components}],
   [base+'/class_mark_drafts/'+id,{...scope,format:'smss-v47-complete-class-draft-v1',state:'draft',settingsId:id,rosterCount:1,revision:1,updatedBy:'alpha-admin',updatedAt:new Date(),entries}],
   [base+'/official_marks_pointers/'+pointerKey,common],
   [base+'/official_read_views/'+pointerKey,{...common,format:'smss-v47-official-read-view-v1',entries}]
  ]);
  const review=await newSession(),viewer=await newSession();
  const open=async(session,route,user,first)=>{
   const p=session.page;await p.goto(origin+'/'+route+'.html?schoolId='+sid);await wait(p,()=>!document.getElementById('login').disabled);
   if(first){await p.locator('#email').fill(email(user));await p.locator('#password').fill(password)}
   await p.locator('#login').click();await wait(p,()=>!document.getElementById('reportArea').hidden);
   await p.locator('#schoolClass').selectOption('9');await p.locator('#term').selectOption('1st');
  };
  const verify=async(p,source)=>{
   await p.locator('#reportSource').selectOption(source);await p.locator('#load').click();
   await wait(p,()=>!document.getElementById('ledgerArea').hidden);
   assert.match(await p.locator('#gradeOutput').textContent(),/Configured Student/);
   assert.equal(await p.locator('#gradeOutput tbody tr td').last().textContent(),'3.60');
   await wait(p,()=>!document.getElementById('printSheet').disabled);
   const body=p.frameLocator('#sheetFrame').locator('body');
   assert.match(await body.textContent(),/40 \/ 50/);assert.match(await body.textContent(),/GPA: 3\.60/);
   assert.match(await body.textContent(),/NOT VALID FOR OFFICIAL USE/);
   assert.match(await p.locator('#sheetFrame').getAttribute('srcdoc'),/@page\{size:A5 portrait/);
   const download=p.waitForEvent('download',{timeout:30000});await p.locator('#exportExcel').click();const file=await download;
   assert.match(file.suggestedFilename(),/UNAPPROVED-.*\.xlsx$/);
   assert.match((await readFile(await file.path())).toString(),/NOT FOR OFFICIAL USE/);
  };
  try{
   const batch=db.batch();for(const [path,value] of fixture){assert.equal((await db.doc(path).get()).exists,false);batch.set(db.doc(path),value)}await batch.commit();
   const before=await Promise.all([...fixture.keys()].map(async p=>(await db.doc(p).get()).data()));
   await open(review,'grade-ledger','alpha-admin',true);
   assert.equal(await review.page.locator('#reportSource option[value="configuredGradeDraft"]').evaluate(o=>o.disabled),false);
   assert.equal(await review.page.locator('#reportSource').inputValue(),'configuredGradeDraft');
   await verify(review.page,'configuredGradeDraft');
   await open(review,'grade-sheet','alpha-admin',false);await verify(review.page,'configuredGradeCommitted');
   await open(viewer,'grade-ledger','alpha-viewer',true);
   assert.equal(await viewer.page.locator('#reportSource option[value="configuredGradeDraft"]').evaluate(o=>o.disabled),true);
   assert.equal(await viewer.page.locator('#reportSource').inputValue(),'configuredGradeCommitted');
   await verify(viewer.page,'configuredGradeCommitted');
   const missingSubject=base+'/subjects/configured_missing_settings';
   assert.equal((await db.doc(missingSubject).get()).exists,false);
   try{
    await db.doc(missingSubject).set({schoolId:sid,class:'9',active:true,name:'Synthetic missing Settings',creditHour:4});
    for(const [session,source] of [[review,'configuredGradeDraft'],[viewer,'configuredGradeCommitted']]){
     const p=session.page;
     await p.locator('#reportSource').selectOption(source);
     await p.locator('#load').click();
     await wait(p,()=>document.getElementById('message').textContent.includes('1 सक्रिय विषयको Assessment Settings तयार छैन'));
     assert.match(await p.locator('#message').textContent(),/पूर्ण Grade Ledger, GPA र Grade Sheet रोकिएको छ/);
     assert.equal(await p.locator('#ledgerArea').isVisible(),false);
     assert.equal(await p.locator('#sheetArea').isVisible(),false);
     assert.equal(await p.locator('#gradeOutput').textContent(),'');
     assert.equal(await p.locator('#sheetFrame').getAttribute('srcdoc'),null);
     assert.equal(await p.locator('#exportExcel').isDisabled(),true);
     assert.equal(await p.locator('#printSheet').isDisabled(),true);
    }
    console.log('PASS incomplete active Settings blocks both Draft and committed grade previews, clears GPA/Sheet and disables Excel/Print');
   }finally{await db.doc(missingSubject).delete()}
   await verify(viewer.page,'configuredGradeCommitted');
   await viewer.page.locator('#term').selectOption('2nd');
   assert.equal(await viewer.page.locator('#gradeOutput').textContent(),'');assert.equal(await viewer.page.locator('#exportExcel').isDisabled(),true);
   assert.deepEqual(await Promise.all([...fixture.keys()].map(async p=>(await db.doc(p).get()).data())),before);
   assert.deepEqual(review.errors,[]);assert.deepEqual(viewer.errors,[]);
   console.log('PASS real configured Grade Ledger and Grade Sheet: 40/50, GPA 3.60, Draft Admin only, committed Viewer, XLSX, unchanged stored data');
  }finally{await review.context.close();await viewer.context.close();await Promise.all([...fixture.keys()].map(p=>db.doc(p).delete()))}
 }
 // Actual NEB Final component ledger, separate schools; no GPA/print/export.
 for(const [school,userPrefix] of [[schools[0],'alpha'],[schools[1],'beta']]){
  const sid=school.sid,base='schools/'+sid,klass='12',sub='neb_ledger_math',studentId='neb_ledger_s1',missingId='neb_ledger_s2',id=klass+'_'+sub+'_final';
  const scope={schoolId:sid,classId:klass,subjectId:sub,examId:'final'};
  const components=[{key:'theory',name:'Theory',fullMarks:75},{key:'internal',name:'Internal',fullMarks:25}];
  const fixture=new Map([
   [base+'/students/'+studentId,{schoolId:sid,class:klass,active:true,nameEnglish:'NEB Assigned Student'}],
   [base+'/students/'+missingId,{schoolId:sid,class:klass,active:true,nameEnglish:'NEB Missing Assignment'}],
   [base+'/subjects/'+sub,{schoolId:sid,class:klass,active:true,name:'NEB Mathematics',creditHour:5,theoryFullMarks:75,practicalFullMarks:25}],
   [base+'/subject_assignments/'+studentId+':'+sub,{schoolId:sid,class:klass,studentId,subjectId:sub}],
   [base+'/mark_settings/'+id,{...scope,id,active:true,components}],
   [base+'/class_mark_drafts/'+id,{...scope,format:'smss-v47-complete-class-draft-v1',state:'draft',settingsId:id,rosterCount:userPrefix==='beta'?1:2,revision:1,updatedBy:userPrefix+'-admin',updatedAt:new Date(),entries:[{studentId,isAbsent:false,values:{theory:27,internal:10},totalObtained:37},...(userPrefix==='beta'?[]:[{studentId:missingId,isAbsent:false,values:{theory:75,internal:25},totalObtained:100}])]}]
  ]);
  const missingSub='neb_missing_saved_draft',missingScope={...scope,subjectId:missingSub},missingSettingsId=klass+'_'+missingSub+'_final';
  fixture.set(base+'/subjects/'+missingSub,{schoolId:sid,class:klass,active:true,name:'NEB Missing Saved Draft',creditHour:5,theoryFullMarks:75,practicalFullMarks:25});
  fixture.set(base+'/mark_settings/'+missingSettingsId,{...missingScope,id:missingSettingsId,active:true,components});
  fixture.set(base+'/subject_assignments/'+studentId+':'+missingSub,{schoolId:sid,class:klass,studentId,subjectId:missingSub});
  const termId=klass+'_'+sub+'_1st',termScope={...scope,examId:'1st'};
  const termParts=[{key:'participation',name:'Participation',fullMarks:4},{key:'project',name:'Project',fullMarks:16},{key:'exam',name:'Written',fullMarks:30}];
  fixture.set(base+'/mark_settings/'+termId,{...termScope,id:termId,active:true,components:termParts});
  fixture.set(base+'/class_mark_drafts/'+termId,{...termScope,format:'smss-v47-complete-class-draft-v1',state:'draft',settingsId:termId,rosterCount:2,revision:1,updatedBy:userPrefix+'-admin',updatedAt:new Date(),entries:[{studentId,isAbsent:false,values:{participation:4,project:12,exam:24},totalObtained:40},{studentId:missingId,isAbsent:true,values:null,totalObtained:0}]});
  const admin=await newSession(),viewer=await newSession();
  try{
   const batch=db.batch();for(const [path,value] of fixture){assert.equal((await db.doc(path).get()).exists,false);batch.set(db.doc(path),value)}await batch.commit();
   const before=await Promise.all([...fixture.keys()].map(async path=>(await db.doc(path).get()).data()));
   // Beta has no Viewer account in the shared synthetic school fixture.
   // Keep the Alpha Viewer test and independently test the Beta Admin.
   for(const [session,role] of [[admin,'admin'],...(school.accounts.some(([uid,role])=>uid===userPrefix+'-viewer'&&role==='viewer')?[[viewer,'viewer']]:[])]){
    const p=session.page;await p.goto(origin+'/grade-ledger.html?schoolId='+sid);await wait(p,()=>!document.getElementById('login').disabled);
    await p.locator('#email').fill(email(userPrefix+'-'+role));await p.locator('#password').fill(password);
    await p.locator('#login').click();await wait(p,()=>!document.getElementById('reportArea').hidden);
    await p.locator('#schoolClass').selectOption(klass);await p.locator('#term').selectOption('final');
    assert.equal(await p.locator('#reportSource option[value="nebPrivateDraft"]').evaluate(o=>o.disabled),role!=='admin');
    assert.equal(await p.locator('#historicalReference').isVisible(),false);
    assert.equal(await p.locator('#reportSource option[value="legacy"]').evaluate(o=>o.hidden),true);
    // Attempt a stale legacy source without dispatching a selection change.
    await p.evaluate(()=>{document.getElementById('reportSource').value='legacy';document.getElementById('load').click()});
    assert.equal(await p.locator('#ledgerArea').isVisible(),false);
    assert.match(await p.locator('#message').textContent(),/NEB वा V46/);
    await p.locator('#schoolClass').selectOption('10');
    assert.equal(await p.locator('#historicalReference').isVisible(),true);
    assert.equal(await p.locator('#reportSource option[value="legacy"]').evaluate(o=>o.hidden),false);
    await p.locator('#reportSource').selectOption('legacy');
    await p.locator('#schoolClass').selectOption(klass);
    assert.equal(await p.locator('#historicalReference').isVisible(),false);
    if(role!=='admin'){assert.equal(await p.locator('#reportSource').inputValue(),'');continue;}
    assert.equal(await p.locator('#reportSource').inputValue(),'nebPrivateDraft');
    await p.locator('#load').click();await wait(p,()=>!document.getElementById('ledgerArea').hidden);
    const rows=p.locator('#gradeOutput tbody tr');
    assert.equal(await rows.count(),3);
    assert.match(await rows.filter({hasText:'NEB Missing Saved Draft'}).textContent(),/Settings or Draft requires review/);
    assert.deepEqual(await rows.filter({hasText:'NEB Mathematics'}).locator('td').allTextContents(),[studentId,'NEB Assigned Student','NEB Mathematics','27','75','D','10','25','C','D/C minimum met']);
    assert.match(await rows.filter({hasText:'NEB Missing Assignment'}).textContent(),/No assigned subjects/);
    const annualDownload=p.waitForEvent('download');await p.locator('#nebPrivateExcel').click();
    const annualFile=await annualDownload;assert.equal(annualFile.suggestedFilename(),'SMSS-NEB-PRIVATE-REVIEW-'+sid+'-Class-'+klass+'-final.xlsx');
    assert.equal(await p.locator('#exportExcel').isDisabled(),true);
    await p.locator('#nebCreditReview summary').click();
    for(const template of ['nebRegistrationTemplate','nebCreditTemplate']){
     const pending=p.waitForEvent('download');await p.locator('#'+template).click();assert.equal((await pending).suggestedFilename(),'SMSS-NEB-'+template+'-BLANK.xlsx');
    }
    await p.locator('#nebRegistrationPaste').fill('School ID\\tClass\\tStudent ID\\tSubject ID\\tCredit Type\\n'+[sid,klass,studentId,sub,'regular'].join('\\t'));
    await p.locator('#nebCreditPaste').fill('School ID\\tClass\\tSubject ID\\tTH Credit\\tIN Credit\\n'+[sid,klass,sub,'3.75','1.25'].join('\\t'));
    await p.locator('#nebCompareCredits').click();await p.locator('#nebCreditOutput').filter({hasText:'Review blocked'}).waitFor({state:'visible'});
    if(userPrefix==='alpha'){
     // Synthetic emulator only: temporarily assign the second pupil so an
     // independent matching registration can exercise the positive GPA path.
     const added=db.doc(base+'/subject_assignments/'+missingId+':'+sub);
     await added.set({schoolId:sid,class:klass,studentId:missingId,subjectId:sub});
     try{
      await p.locator('#load').click();await wait(p,()=>!document.getElementById('ledgerArea').hidden);
      await p.locator('#nebCreditReview summary').click();
      const reg=['School ID\tClass\tStudent ID\tSubject ID\tCredit Type',...[ [studentId,sub],[studentId,missingSub],[missingId,sub] ].map(([student,subject])=>[sid,klass,student,subject,'regular'].join('\t'))].join('\n');
      const credit=['School ID\tClass\tSubject ID\tTH Credit\tIN Credit',...[sub,missingSub].map(subject=>[sid,klass,subject,'3.75','1.25'].join('\t'))].join('\n');
      await p.locator('#nebRegistrationPaste').fill(reg);await p.locator('#nebCreditPaste').fill(credit);
      await p.locator('#nebCompareCredits').click();await p.locator('#nebGpaSummaryExcel').waitFor({state:'visible'});
      assert.match(await p.locator('#nebCreditOutput').textContent(),/4\.0000/);
      for(const [button,kind] of [['nebGpaSummaryExcel','GPA'],['nebGpaDetailExcel','CREDIT-DETAIL']]){
       const download=p.waitForEvent('download');await p.locator('#'+button).click();assert.equal((await download).suggestedFilename(),'SMSS-NEB-PRIVATE-'+kind+'-'+sid+'-Class-'+klass+'.xlsx');
      }
      await p.locator('#nebCreditPaste').fill(credit+'\n');assert.equal(await p.locator('#nebGpaSummaryExcel').count(),0);
     }finally{await added.delete();}
    }
    assert.equal(await p.locator('#sheetArea').isVisible(),false);
    assert.equal(await p.locator('#exportExcel').isDisabled(),true);
    assert.equal(await p.locator('#printSheet').isDisabled(),true);
    await p.locator('#term').selectOption('1st');
    assert.equal(await p.locator('#gradeOutput').textContent(),'');
    assert.equal(await p.locator('#reportSource option[value="nebPrivateDraft"]').evaluate(o=>o.disabled),false);
    await p.locator('#load').click();await wait(p,()=>!document.getElementById('ledgerArea').hidden);
    assert.equal(await p.locator('#nebCreditReview').count(),0);
    assert.deepEqual(await p.locator('#gradeOutput tbody tr').filter({hasText:'NEB Mathematics'}).locator('td').allTextContents(),[studentId,'NEB Assigned Student','NEB Mathematics','Participation: 4 / 4; Project: 12 / 16; Written: 24 / 30','40','50','80','A','School term review only']);
    const termDownload=p.waitForEvent('download');await p.locator('#nebPrivateExcel').click();
    assert.equal((await termDownload).suggestedFilename(),'SMSS-NEB-PRIVATE-REVIEW-'+sid+'-Class-'+klass+'-1st.xlsx');
    assert.equal(await p.locator('#exportExcel').isDisabled(),true);
    await p.goto(origin+'/grade-sheet.html?schoolId='+sid);
    await wait(p,()=>!document.getElementById('login').disabled);
    await p.locator('#login').click();await wait(p,()=>!document.getElementById('reportArea').hidden);
    await p.locator('#sampleNebGrade11').click();
    assert.match(await p.locator('#sampleFrame').getAttribute('srcdoc'),/Extra Credit Subject/);
    await p.locator('#sampleClose').click();
    await p.locator('#schoolClass').selectOption(klass);await p.locator('#term').selectOption('final');
    await p.locator('#load').click();await wait(p,()=>!document.getElementById('sheetArea').hidden);
    await p.locator('#student').selectOption(studentId);
    const sheet=p.frameLocator('#sheetFrame').locator('body');
    await sheet.filter({hasText:'NEB Assigned Student'}).waitFor({state:'visible'});
    await wait(p,()=>document.getElementById('nebPrivatePrint')&&!document.getElementById('nebPrivatePrint').disabled);
    assert.equal(await p.locator('#printSheet').isDisabled(),true);
    assert.match(await sheet.textContent(),/Grading reference — CDC 2083/);
    await p.evaluate(()=>{const f=document.getElementById('sheetFrame');f.contentWindow.print=()=>{f.dataset.privatePrintCalled='yes'};});
    await p.locator('#nebPrivatePrint').click();await wait(p,()=>document.getElementById('sheetFrame').dataset.privatePrintCalled==='yes');
    assert.match(await sheet.textContent(),/27 \/ 75/);assert.match(await sheet.textContent(),/Not certified; not calculated here/);
    assert.equal(await p.locator('#printSheet').isDisabled(),true);assert.equal(await p.locator('#exportExcel').isDisabled(),true);
    await p.locator('#term').selectOption('1st');
    await p.locator('#load').click();await wait(p,()=>!document.getElementById('sheetArea').hidden);
    await p.locator('#student').selectOption(studentId);
    await sheet.filter({hasText:'40 / 50'}).waitFor({state:'visible'});
    await wait(p,()=>document.getElementById('nebPrivatePrint')&&!document.getElementById('nebPrivatePrint').disabled);
    assert.match(await sheet.textContent(),/Grading reference — CDC 2083/);
    assert.match(await sheet.textContent(),/annual D\/C certificate thresholds do not apply here/);
    assert.equal(await p.locator('#terminalSecondStudent').isDisabled(),true);
    assert.equal(await p.locator('#printSheet').isDisabled(),true);assert.equal(await p.locator('#exportExcel').isDisabled(),true);
    for(const [route,expected] of [['mark-ledger.html',[studentId,'NEB Assigned Student','NEB Mathematics','37','100','D/C minimum met']],['mark-entry-ledger.html',[studentId,'NEB Assigned Student','NEB Mathematics','27','75','10','25','D/C minimum met']]]){
     await p.goto(origin+'/'+route+'?schoolId='+sid);await wait(p,()=>!document.getElementById('login').disabled);
     await p.locator('#login').click();await wait(p,()=>!document.getElementById('reportArea').hidden);
     await p.locator('#schoolClass').selectOption(klass);await p.locator('#term').selectOption('final');
     assert.equal(await p.locator('#reportSource').inputValue(),'nebPrivateDraft');
     await p.locator('#load').click();await wait(p,()=>!document.getElementById('ledgerArea').hidden);
     assert.deepEqual(await p.locator('#gradeOutput tbody tr').filter({hasText:'NEB Mathematics'}).locator('td').allTextContents(),expected);
     if(await p.locator('#exportIemisTransfer').count())assert.equal(await p.locator('#exportIemisTransfer').isVisible(),false);
     const download=p.waitForEvent('download');await p.locator('#nebPrivateExcel').click();assert.match((await download).suggestedFilename(),/^SMSS-NEB-PRIVATE-REVIEW-/);
     await p.locator('#schoolClass').selectOption('10');assert.equal(await p.locator('#historicalReference').isVisible(),true);
    }
    console.log('PASS actual NEB terminal private ledger and sheet, exact school maxima, scope reset: '+sid);
   }
   assert.deepEqual(await Promise.all([...fixture.keys()].map(async path=>(await db.doc(path).get()).data())),before);
   assert.deepEqual(admin.errors,[]);assert.deepEqual(viewer.errors,[]);
   console.log('PASS actual NEB private Final component ledger, role and source guards, assigned marks only, no GPA or write: '+sid);
  }finally{await admin.context.close();await viewer.context.close();for(const path of [...fixture.keys()].reverse())await db.doc(path).delete();}
 }
 // Real first teacher draft, original marks prefill, save, reload and Admin transfer.
 {
  const school=schools[0],sid=school.sid,root='schools/'+sid,teacherUid='alpha-teacher';
  const duty=root+'/teacher_assignments/'+sid+':'+teacherUid+':1:math';
  const legacy=root+'/marks/legacy_math_s1';
  const teacherDraft=root+'/teacher_mark_drafts/'+teacherUid+'/class_drafts/1_math_final';
  const adminDraft=root+'/class_mark_drafts/1_math_final';
  await db.doc(duty).set({uid:teacherUid,schoolId:sid,classId:'1',subjectId:'math',active:true});
  const original={schoolId:sid,class:'1',term:'final',termKey:'annual',examId:'final',academicYear:'2083',subjectId:'math',subject:'Mathematics',studentId:'s1',isAbsent:false,scores:[{name:'No. of Learning Achievement',fullMarks:5,obtained:5},{name:'Full Marks',fullMarks:20,obtained:null},{name:'Obtained Learning Achievement',fullMarks:20,obtained:18}],totalFullMarks:20,totalObtained:18};
  await db.doc(legacy).set(original);
  const teacherSession=await newSession();
  try{
   const {page,errors}=teacherSession;
   page.on('console',msg=>{if(msg.type()==='error'||msg.type()==='warning')console.log('Synthetic teacher browser:',msg.text().slice(0,1500))});
   await page.goto(origin+'/teacher-assigned-class.html?schoolId='+sid);
   await wait(page,()=>!document.getElementById('login').disabled);
   await page.locator('#email').fill(email(teacherUid));await page.locator('#password').fill(password);
   await page.locator('#login').click();await wait(page,()=>!document.getElementById('work').hidden&&!document.getElementById('loadAssignments').disabled&&document.getElementById('classId').value==='1');
   assert.equal(await page.locator('#classId').inputValue(),'1','Initial teacher class comes from active duty');
   assert.deepEqual(await page.locator('#classId option').evaluateAll(opts=>opts.map(o=>o.value)),['1'],'No unassigned class choices');
   assert.equal(await page.locator('#loadAttendance').isDisabled(),true,'Subject assignment alone cannot enable attendance');
   await page.locator('#draftTerm').selectOption('weekly');await wait(page,()=>!document.getElementById('loadAssignments').disabled);
   await wait(page,()=>document.getElementById('message').textContent.includes('Settings बाँकी छ'));
   assert.equal(await page.locator('#subjectId option[value="math"]').count(),0,'Assigned subject without selected-term Settings is not an entry subject');
   await page.locator('#draftTerm').selectOption('final');await wait(page,()=>!document.getElementById('loadAssignments').disabled);
   await wait(page,()=>Array.from(document.getElementById('subjectId').options).some(o=>o.value==='math'));
   await page.locator('#subjectId').selectOption('math');
   await page.locator('#loadTeacherDraft').click();
   await wait(page,()=>document.querySelectorAll('#teacherDraftRows tr').length===1||document.getElementById('teacherDraftStatus').textContent.includes('खोल्न सकिएन'));
   assert.equal(await page.locator('#teacherDraftRows tr').count(),1,'Teacher draft load: '+await page.locator('#teacherDraftStatus').textContent()+'; browser errors: '+errors.join('; '));
   assert.equal(await page.locator('#teacherDraftRows input[data-component="count"]').inputValue(),'5');
   assert.equal(await page.locator('#teacherDraftRows input[data-component="got"]').inputValue(),'18');
   assert.match(await page.locator('#teacherDraftStatus').textContent(),/कक्षामा कुल 1 विद्यार्थी। 0 विद्यार्थीको अङ्क भर्न बाँकी/);
   const sampleDownload=page.waitForEvent('download',{timeout:30000});
   await page.locator('#teacherExcelSample').click();const sample=await sampleDownload;
   assert.match(sample.suggestedFilename(),/teacher-marks-sample.*\.xlsx$/);
   const sampleText=(await readFile(await sample.path())).toString();
   assert.match(sampleText,/Obtained Learning Achievement \(max 20\)/);assert.match(sampleText,/Alpha Student/);
   assert.equal(await page.locator('#teacherDraftRows tr td').first().textContent(),'Alpha Student');
   const {excelWorkbook}=await import('../excel-workbook.mjs');
   const headers=['Student ID','Student Name','Absent (Yes/No)','No. of Learning Achievement (max 5)','Obtained Learning Achievement (max 20)'];
   async function importTeacherExcel(got){
    const file=excelWorkbook(headers,[['s1','Alpha Student','No',5,got]],{sheetName:'Marks Entry Sample'});
    await page.locator('#teacherExcelFile').setInputFiles({name:'marks.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(await file.arrayBuffer())});
    await page.locator('#teacherExcelImport').click();
   }
   await importTeacherExcel(21);await wait(page,()=>document.getElementById('teacherDraftStatus').textContent.includes('Excel कार्य असफल'));
   assert.equal(await page.locator('#teacherDraftRows input[data-component="got"]').inputValue(),'18');
   await importTeacherExcel(18);await wait(page,()=>/Save गरिएको छैन|Excel कार्य असफल/.test(document.getElementById('teacherDraftStatus').textContent));
   assert.match(await page.locator('#teacherDraftStatus').textContent(),/Save गरिएको छैन/,'Valid sample import must succeed');
   assert.equal(await page.locator('#saveTeacherDraft').isDisabled(),true);
   assert.equal((await db.doc(teacherDraft).get()).exists,false);
   // V46 complete-subject Save policy: a blank is not zero, and an edit
   // invalidates the prior complete-class check. No partial document may save.
   const gotInput=page.locator('#teacherDraftRows input[data-component="got"]');
   await gotInput.fill('');await page.locator('#inspectTeacherDraft').click();
   assert.equal(await page.locator('#saveTeacherDraft').isDisabled(),true);
   assert.equal((await db.doc(teacherDraft).get()).exists,false);
   await gotInput.fill('0');await page.locator('#inspectTeacherDraft').click();
   await wait(page,()=>!document.getElementById('saveTeacherDraft').disabled);
   await gotInput.fill('');assert.equal(await page.locator('#saveTeacherDraft').isDisabled(),true);
   assert.equal((await db.doc(teacherDraft).get()).exists,false);
   await gotInput.fill('18');await page.locator('#inspectTeacherDraft').click();
   await wait(page,()=>!document.getElementById('saveTeacherDraft').disabled);
   page.once('dialog',d=>d.accept());await page.locator('#saveTeacherDraft').click();
   await wait(page,()=>document.getElementById('teacherDraftStatus').textContent.includes('Revision 1 सुरक्षित'));
   assert.equal((await db.doc(teacherDraft).get()).data().revision,1);
   assert.equal(await page.locator('#saveTeacherDraft').textContent(),'Update');
   await page.locator('#loadTeacherDraft').click();
   await wait(page,()=>document.getElementById('teacherDraftStatus').textContent.includes('Draft Revision 1 सुरक्षित'));
   assert.equal(await page.locator('#teacherDraftRows input[data-component="got"]').inputValue(),'18');
   assert.deepEqual(errors,[]);
   // Registered custom subjects are visible without pretending an assessment source exists.
   const dynamicSubjects=['cdc_custom_assigned','cdc_custom_unassigned','cdc_custom_inactive'];
   const dynamicDuty=root+'/teacher_assignments/'+[sid,teacherUid,'1',dynamicSubjects[0]].join(':');
   try{
    for(const id of dynamicSubjects)await db.doc(root+'/subjects/'+id).set({schoolId:sid,class:'1',name:'School Custom '+id,active:id!==dynamicSubjects[2]});
    await db.doc(dynamicDuty).set({uid:teacherUid,schoolId:sid,classId:'1',subjectId:dynamicSubjects[0],active:true});
    await page.goto(origin+'/primary-assessment.html?schoolId='+sid);
    await wait(page,()=>!document.getElementById('teacherWorksheet').hidden);
    await page.locator('#teacherGrade').selectOption('1');
    await page.locator('#teacherLoadSubjects').click();
    await page.locator('#teacherSubject option[value="cdc_custom_assigned"]').waitFor({state:'attached'});
    assert.equal(await page.locator('#teacherSubject option[value="cdc_custom_unassigned"]').count(),0);
    assert.equal(await page.locator('#teacherSubject option[value="cdc_custom_inactive"]').count(),0);
    await page.locator('#teacherSubject').selectOption(dynamicSubjects[0]);
    assert.match(await page.locator('#teacherWorksheetStatus').textContent(),/प्रमाणित मूल्याङ्कन स्रोत उपलब्ध छैन/);
    assert.equal(await page.locator('#teacherOpenWorksheet').isDisabled(),true);
    assert.equal(await page.locator('#teacherSaveDraft').isDisabled(),true);
    await page.locator('#teacherSubject').selectOption('math');
    assert.equal(await page.locator('#teacherOpenWorksheet').isEnabled(),true);
    assert.deepEqual(errors,[]);
    console.log('PASS CDC browser registered custom subject visibility, missing-source guard and teacher assignment scope');
   }finally{
    await db.doc(dynamicDuty).delete();
    for(const id of dynamicSubjects)await db.doc(root+'/subjects/'+id).delete();
   }
   // Real assessment UI served from the actual V47 Hosting output.
   await page.goto(origin+'/primary-assessment.html?schoolId='+sid);
   await wait(page,()=>!document.getElementById('teacherWorksheet').hidden||document.getElementById('status').textContent.includes('पुनः खोल्नुहोस्'));
   assert.equal(await page.locator('#teacherWorksheet').isVisible(),true,await page.locator('#status').textContent());
   assert.deepEqual(await page.locator('#teacherGrade option').evaluateAll(options=>options.map(o=>o.value)),['1'],'Only assigned primary grade is selectable');
   await page.locator('#teacherGrade').selectOption('1');
   await page.locator('#teacherLoadSubjects').click();
   await wait(page,()=>Array.from(document.getElementById('teacherSubject').options).some(o=>o.value==='math'));
   await page.locator('#teacherSubject').selectOption('math');
   await page.locator('#teacherEntryMode').selectOption('single');await page.locator('#teacherOpenWorksheet').click();
   await wait(page,()=>!document.getElementById('teacherSaveDraft').disabled);
   assert.equal(await page.locator('#teacherSaveDraft').textContent(),'Save');
   assert.equal(await page.locator('#teacherDate').inputValue(),todayAssessmentDate2083(),'Default must use Nepal-local academic year date');
   const theme=v46LowerMathReference('1')[0];
   const ratings=page.locator('#teacherDraftRows select');
   assert.equal(await ratings.count(),theme.count);
   await ratings.first().selectOption('3');
   // Invalid date must allow immediate correction, not discard the draft.
   await page.locator('#teacherDate').fill('2083-08-30');
   await page.locator('#teacherSaveDraft').click();
   assert.equal(await page.locator('#teacherSaveDraft').isEnabled(),true);
   assert.match(await page.locator('#teacherDraftSaveStatus').textContent(),/YYYY-MM-DD/);
   await page.locator('#teacherDate').fill('2083-08-10');
   await page.locator('#teacherSaveDraft').click();
   await wait(page,()=>document.getElementById('teacherDraftSaveStatus').textContent.includes('Revision 1 सुरक्षित भयो'));
   assert.equal(await page.locator('#teacherSaveDraft').textContent(),'Update');
   const themeId=sha(JSON.stringify(['ad2e3b96a22601fed9d956397a98c564b3ffb768','1',theme.theme,theme.sourceRows]));
   const draftPath=root+'/teacher_assessment_drafts/'+teacherUid+'/classes/1/subjects/math/students/s1/themes/'+themeId;
   const saved=(await db.doc(draftPath).get()).data();
   assert.equal(saved.ratings,'3'+'_'.repeat(theme.count-1));
   assert.equal(saved.date,'2083-08-10');
   assert.equal(saved.revision,1);
   await page.reload();
   await wait(page,()=>!document.getElementById('teacherWorksheet').hidden);
   await page.locator('#teacherGrade').selectOption('1');
   await page.locator('#teacherLoadSubjects').click();
   await wait(page,()=>Array.from(document.getElementById('teacherSubject').options).some(o=>o.value==='math'));
   await page.locator('#teacherSubject').selectOption('math');
   await page.locator('#teacherEntryMode').selectOption('single');await page.locator('#teacherOpenWorksheet').click();
   await wait(page,()=>document.getElementById('teacherDraftSaveStatus').textContent.includes('Revision 1 पुनः लोड भयो'));
   assert.equal(await page.locator('#teacherSaveDraft').textContent(),'Update');
   assert.equal(await ratings.first().inputValue(),'3');
   assert.equal(await page.locator('#teacherDate').inputValue(),'2083-08-10');
   assert.deepEqual((await db.doc(legacy).get()).data(),original);
   assert.equal((await db.doc(draftPath.replace(sid,schools[1].sid)).get()).exists,false);
   assert.deepEqual(errors,[]);
   await db.doc(draftPath).delete();
   console.log('PASS browser assessment reference asset, assigned Mathematics date/score save, invalid-date correction, reload and isolation');
   // Independent Grade 4 and 5 Science draft tests, synthetic fixtures only.
   for(const [grade,count,kind] of [['4',5,'science'],['5',6,'science'],['4',4,'social'],['5',4,'social'],['4',6,'nepali'],['5',6,'nepali'],['4',7,'english'],['5',7,'english'],['4',5,'health'],['5',5,'health']]){
    const subjectId=kind+grade,studentId=kind+'_student_'+grade;
    const subjectPath=root+'/subjects/'+subjectId,studentPath=root+'/students/'+studentId;
    const assignmentPath=root+'/teacher_assignments/'+[sid,teacherUid,grade,subjectId].join(':');
    const subjectKey=kind==='health'?'healthphysicalcreativeart':kind;
    const themeName=kind==='science'?'वैज्ञानिक सिकाइ':kind==='social'?'हामी र हाम्रो समुदाय':({"4":{"nepali":"क्षेत्र १ — कविता (नीतिपरक)","english":"Unit 1: Greetings, introductions and goodbyes","healthphysicalcreativeart":"व्यक्तिगत स्वच्छता"},"5":{"nepali":"क्षेत्र १ — कविता (गीत/देशप्रेम)","english":"Unit 1: Introductions and goodbyes","healthphysicalcreativeart":"व्यक्तिगत स्वच्छता"}})[grade][subjectKey];
    const sourceRows=kind==='science'?v46ScienceThemeRows(grade,themeName,count):kind==='social'?v46SocialThemeRows(grade,themeName,count):v46LanguageHealthThemeRows(grade,subjectKey,themeName,count);
    assert.equal(sourceRows.length,count);
    const scienceThemeId=sha(JSON.stringify(['ad2e3b96a22601fed9d956397a98c564b3ffb768',grade,themeName,sourceRows]));
    const sciencePath=root+'/teacher_assessment_drafts/'+teacherUid+'/classes/'+grade+'/subjects/'+subjectId+'/students/'+studentId+'/themes/'+scienceThemeId;
    const supportPath=sciencePath.replace(scienceThemeId,sha(JSON.stringify(['ad2e3b96a22601fed9d956397a98c564b3ffb768',grade,themeName,sourceRows,'support'])));
    try{
     await db.doc(subjectPath).set({schoolId:sid,class:grade,name:({science:'Science and Technology',social:'सामाजिक अध्ययन',nepali:'नेपाली',english:'English',health:'Health Physical Education and Creative Arts'})[kind],active:true});
     await db.doc(studentPath).set({schoolId:sid,class:grade,nameEnglish:'Synthetic '+kind+' '+grade,active:true});
     await db.doc(assignmentPath).set({schoolId:sid,uid:teacherUid,classId:grade,subjectId,active:true});
     await page.reload();await wait(page,()=>!document.getElementById('teacherWorksheet').hidden);
     const openScience=async()=>{
      await page.locator('#teacherGrade').selectOption(grade);
      await page.locator('#teacherLoadSubjects').click();
      await wait(page,id=>Array.from(document.getElementById('teacherSubject').options).some(o=>o.value===id),subjectId);
      await page.locator('#teacherSubject').selectOption(subjectId);
      await page.locator('#teacherEntryMode').selectOption('single');await page.locator('#teacherOpenWorksheet').click();
      await wait(page,()=>!document.getElementById('teacherSaveDraft').disabled);
     };
     await openScience();
     assert.equal(await page.locator('#teacherStudent').inputValue(),studentId);
     assert.equal(await ratings.count(),count);
     assert.ok((await page.locator('#teacherDraftRows tr').first().textContent()).includes(sourceRows[0].titleEn??sourceRows[0].title));
     assert.equal(await page.locator('#teacherDate').inputValue(),todayAssessmentDate2083());
     await ratings.first().selectOption('4');
     await page.locator('#teacherDate').fill('2083-08-11');
     await page.locator('#teacherSaveDraft').click();
     await wait(page,()=>document.getElementById('teacherDraftSaveStatus').textContent.includes('Revision 1 सुरक्षित भयो'));
     const scienceSaved=(await db.doc(sciencePath).get()).data();
     assert.equal(scienceSaved.format,'smss-v47-primary-'+kind+'-draft-v1');
     assert.equal(scienceSaved.ratings,'4'+'_'.repeat(count-1));
     assert.equal(scienceSaved.date,'2083-08-11');
     assert.equal(scienceSaved.revision,1);
     await page.reload();
     await wait(page,()=>!document.getElementById('teacherWorksheet').hidden);
     await openScience();
     assert.match(await page.locator('#teacherDraftSaveStatus').textContent(),/Revision 1 पुनः लोड भयो/);
     assert.equal(await ratings.first().inputValue(),'4');
     assert.equal(await page.locator('#teacherDate').inputValue(),'2083-08-11');
     await ratings.last().selectOption('2');
     const note='पुनः अभ्यास आवश्यक';await page.locator('#teacherDraftRows .assessment-remark').first().fill(note);
     await page.locator('#teacherSaveDraft').click();
     await wait(page,()=>document.getElementById('teacherDraftSaveStatus').textContent.includes('Revision 2 सुरक्षित भयो'));
     const updated=(await db.doc(sciencePath).get()).data();
     assert.equal(updated.revision,2);
     assert.equal(updated.ratings,'4'+'_'.repeat(count-2)+'2');assert.ok((await page.locator('#teacherDraftTotal').textContent()).replace(/[०-९]/g,d=>String('०१२३४५६७८९'.indexOf(d))).includes('75.00%'));assert.equal(updated.remarks.split('\n')[0],note);
     assert.equal(await page.locator('#teacherStage').isVisible(),true);await page.locator('#teacherStage').selectOption('support');await wait(page,()=>!document.getElementById('teacherSaveDraft').disabled);
     assert.equal(await ratings.first().inputValue(),'');assert.equal(await page.locator('#teacherDraftRows .assessment-remark').count(),0);assert.equal(await page.locator('#teacherDraftRows .assessment-remark-readonly').first().textContent(),note);await ratings.first().selectOption('3');await page.locator('#teacherDate').fill('2083-08-12');await page.locator('#teacherSaveDraft').click();await wait(page,()=>document.getElementById('teacherDraftSaveStatus').textContent.includes('Revision 1 सुरक्षित भयो'));
     const support=(await db.doc(supportPath).get()).data();assert.equal(support.format,'smss-v47-primary-'+kind+'-support-draft-v1');assert.equal(support.ratings,'3'+'_'.repeat(count-1));assert.equal(support.date,'2083-08-12');assert.deepEqual((await db.doc(sciencePath).get()).data(),updated);
     await page.locator('#teacherStage').selectOption('regular');await wait(page,()=>!document.getElementById('teacherSaveDraft').disabled);assert.equal(await ratings.first().inputValue(),'4');assert.equal(await page.locator('#teacherDraftRows .assessment-remark').first().inputValue(),note);assert.ok((await page.locator('#teacherDraftRows .assessment-peer-value').allTextContents()).includes('2083-08-12'));
     if(grade==='4'&&kind==='science'){
      await page.locator('#teacherEntryMode').selectOption('class');
      await wait(page,()=>!document.getElementById('teacherMatrixSave').disabled);
      assert.equal(await page.locator('#teacherMatrixRows [data-matrix-outcome]').count(),count);
      const first=page.locator('#teacherMatrixRows [data-matrix-outcome="0"] tr[data-student="'+studentId+'"]');
      assert.equal(await first.locator('[data-matrix-rating="regular"]').inputValue(),'4');
      assert.equal(await first.locator('[data-matrix-rating="support"]').inputValue(),'3');
      await first.locator('[data-matrix-rating="regular"]').selectOption('3');
      await first.locator('[data-matrix-date="regular"]').fill('2083-08-13');
      await first.locator('[data-matrix-rating="support"]').selectOption('4');
      await first.locator('[data-matrix-date="support"]').fill('2083-08-14');
      page.once('dialog',dialog=>dialog.dismiss());
      await page.locator('#teacherEntryMode').selectOption('single');
      assert.equal(await page.locator('#teacherEntryMode').inputValue(),'class');
      assert.equal(await first.locator('[data-matrix-rating="regular"]').inputValue(),'3');
      assert.equal(await first.locator('[data-matrix-rating="support"]').inputValue(),'4');
      assert.equal((await db.doc(sciencePath).get()).data().revision,2);
      await page.locator('#teacherMatrixSave').click();
      await wait(page,()=>document.getElementById('teacherMatrixStatus').textContent.includes('2 विद्यार्थी/चरण Draft सुरक्षित भयो'));
      const savedRegular=(await db.doc(sciencePath).get()).data(),savedSupport=(await db.doc(supportPath).get()).data();
      assert.equal(savedRegular.revision,3);assert.equal(savedSupport.revision,2);
      assert.equal(savedRegular.ratings,'3'+'_'.repeat(count-2)+'2');assert.equal(savedSupport.ratings,'4'+'_'.repeat(count-1));
      assert.equal(savedRegular.rowDates.slice(0,10),'2083-08-13');assert.equal(savedSupport.rowDates.slice(0,10),'2083-08-14');assert.equal(savedRegular.remarks,updated.remarks);
      await page.locator('#teacherMatrixClose').click();await wait(page,()=>!document.getElementById('teacherMatrixSave').disabled);
      assert.equal(await first.locator('[data-matrix-rating="regular"]').inputValue(),'3');assert.equal(await first.locator('[data-matrix-rating="support"]').inputValue(),'4');
      await page.locator('#teacherMatrixSave').click();await wait(page,()=>document.getElementById('teacherMatrixStatus').textContent.includes('नयाँ अङ्क परिवर्तन छैन'));
      assert.equal((await db.doc(sciencePath).get()).data().revision,3);assert.equal((await db.doc(supportPath).get()).data().revision,2);
      await page.locator('#teacherEntryMode').selectOption('single');await wait(page,()=>!document.getElementById('teacherSaveDraft').disabled);
      assert.equal(await ratings.first().inputValue(),'3');
      console.log('PASS class matrix both stages, all outcomes, independent dates, preserved remarks, reload and no-op save');
     }
     if(grade==='4'&&kind==='science'){const admin=await newSession();try{await login(admin.page,sid,'alpha-admin',true,'2');await admin.page.goto(origin+'/primary-assessment.html?schoolId='+sid);await wait(admin.page,()=>!document.getElementById('portfolioArea').hidden);await admin.page.locator('#portfolioGrade').selectOption(grade);await admin.page.locator('#portfolioRoster').click();await wait(admin.page,id=>Array.from(document.getElementById('portfolioStudent').options).some(o=>o.value===id),studentId);await admin.page.locator('#portfolioStudent').selectOption(studentId);await admin.page.locator('#annualReviewRead').click();await wait(admin.page,()=>document.querySelectorAll('#annualReviewRows tr').length===7);const rows=await admin.page.locator('#annualReviewRows').textContent();assert.ok(rows.includes('Science and Technology')&&rows.includes('Incomplete assessment')&&rows.includes('Subject not registered'));const dl=admin.page.waitForEvent('download',{timeout:30000});await admin.page.locator('#annualReviewExcel').click();const file=await dl;assert.ok(file.suggestedFilename().startsWith('V47-ANNUAL-REVIEW-'));const bytes=(await readFile(await file.path())).toString();assert.ok(bytes.includes('NOT official annual report')&&bytes.includes('Science and Technology'));const word=admin.page.waitForEvent('download',{timeout:30000});await admin.page.locator('#annualReviewWord').click();const wordFile=await word;const wordBytes=(await readFile(await wordFile.path())).toString();assert.ok(wordBytes.includes('अनुसूची ४')&&wordBytes.includes('सिकाइ उपलब्धि सङ्ख्या')&&wordBytes.includes('प्रधानाध्यापक'));await verifyAnnualPrint(admin.page,6,7,'annex-4-grade-4');assert.deepEqual(admin.errors,[])}finally{await admin.context.close()}}
     assert.equal((await db.doc(sciencePath.replace(sid,schools[1].sid)).get()).exists,false);
     assert.deepEqual((await db.doc(legacy).get()).data(),original);
     assert.deepEqual(errors,[]);
     console.log('PASS browser '+kind+' assessment draft Grade '+grade+': source rows, date, save, reload, update and isolation');
    }finally{
     await Promise.all([sciencePath,supportPath,assignmentPath,studentPath,subjectPath].map(p=>db.doc(p).delete()));
    }
   }
   // Lower-language stages must be independent and never overwrite migrated evidence.
   for(const grade of ['1','2','3'])for(const kind of ['nepali','english','serophero']){
    const subjectId='lower_'+kind+grade,studentId='lower_'+kind+'_student_'+grade;
    const subjectPath=root+'/subjects/'+subjectId,studentPath=root+'/students/'+studentId;
    const assignmentPath=root+'/teacher_assignments/'+[sid,teacherUid,grade,subjectId].join(':');
    const binary=kind==='serophero',blocks=({1:5,2:6,3:6})[grade];
    const themes=binary?[{theme:'म र मेरो परिवार',count:blocks*4,sourceRows:v46SeroferoThemeRows(grade,'म र मेरो परिवार',blocks)}]:v46LowerLanguageReference(grade,kind),themeIndex=themes.findIndex(t=>t.sourceRows?.length===(binary?t.count/4:t.count));
    assert.ok(themeIndex>=0,'Mapped lower-language theme required');
    const theme=themes[themeIndex],count=theme.count;
    const rowDateInputs=page.locator('#teacherDraftRows .assessment-row-date');
    const draftPaths=Object.fromEntries(['regular','support'].map(stage=>[stage,root+'/teacher_assessment_drafts/'+teacherUid+'/classes/'+grade+'/subjects/'+subjectId+'/students/'+studentId+'/themes/'+sha(JSON.stringify(['ad2e3b96a22601fed9d956397a98c564b3ffb768',grade,theme.theme,theme.sourceRows,stage]))]));
    try{
     await db.doc(subjectPath).set({schoolId:sid,class:grade,name:kind==='nepali'?'नेपाली':kind==='serophero'?'हाम्रो सेरोफेरो':'English',active:true});
     await db.doc(studentPath).set({schoolId:sid,class:grade,nameEnglish:'Synthetic lower '+kind+' '+grade,active:true});
     await db.doc(assignmentPath).set({schoolId:sid,uid:teacherUid,classId:grade,subjectId,active:true});
     await page.reload();await wait(page,()=>!document.getElementById('teacherWorksheet').hidden);
     const openLower=async()=>{
      await page.locator('#teacherGrade').selectOption(grade);
      await page.locator('#teacherLoadSubjects').click();
      await wait(page,id=>Array.from(document.getElementById('teacherSubject').options).some(o=>o.value===id),subjectId);
      await page.locator('#teacherSubject').selectOption(subjectId);
      await page.locator('#teacherEntryMode').selectOption('single');await page.locator('#teacherOpenWorksheet').click();
      await wait(page,id=>Array.from(document.getElementById('teacherStudent').options).some(o=>o.value===id),studentId);
      await page.locator('#teacherStudent').selectOption(studentId);
      await page.locator('#teacherTheme').selectOption(String(themeIndex));
      await wait(page,()=>!document.getElementById('teacherSaveDraft').disabled);
     };
     await openLower();
     assert.equal(await page.locator('#teacherStage').isVisible(),true);
     assert.equal(await ratings.count(),count);
     assert.equal(await rowDateInputs.count(),binary?count/4:count);
     const headings=await page.locator('#teacherDraftHead').textContent();
     assert.ok(headings.includes(binary?'उपलब्धि सूचक':kind==='nepali'?'परीक्षण गर्ने पक्ष':'Areas / Skills'));
     assert.equal(await page.locator('#teacherDraftHead [data-assessment-stage]').count(),2);
     assert.equal(await page.locator('#teacherDraftHead [data-assessment-stage=regular]').getAttribute('class'),'assessment-active-stage');
     if(binary){assert.equal(await page.locator('#teacherDraftRows .assessment-block-score').count(),count/4);assert.equal(await page.locator('#teacherDraftRows .assessment-block-score').first().textContent(),'—');
      for(let i=0;i<4;i++)await ratings.nth(i).selectOption('0');
      assert.equal(await page.locator('#teacherDraftRows .assessment-block-score').first().textContent(),'० / ४');
      for(let i=0;i<4;i++)await ratings.nth(i).selectOption('1');
      assert.equal(await page.locator('#teacherDraftRows .assessment-block-score').first().textContent(),'४ / ४');
      for(let i=0;i<4;i++)await ratings.nth(i).selectOption('');
     }
     assert.equal(await page.locator('#teacherDate').inputValue(),todayAssessmentDate2083());
     assert.ok((await page.locator('#teacherDraftRows tr').first().textContent()).includes(theme.sourceRows[0].title));
     for(const [stage,score,date] of [['regular',binary?'0':'2','2083-08-11'],['support',binary?'1':'4','2083-08-12']]){
      await page.locator('#teacherStage').selectOption(stage);
      await wait(page,()=>!document.getElementById('teacherSaveDraft').disabled);
      assert.equal(await ratings.first().inputValue(),'');
      await ratings.first().selectOption(score);
      await page.locator('#teacherDate').fill(date);
      await rowDateInputs.first().fill(stage==='regular'?'2083-08-09':'2083-08-10');
      await page.locator('#teacherSaveDraft').click();
      await wait(page,()=>document.getElementById('teacherDraftSaveStatus').textContent.includes('Revision 1 सुरक्षित भयो'));
      const d=(await db.doc(draftPaths[stage]).get()).data();
      assert.equal(d.format,'smss-v47-primary-lower-'+kind+'-'+stage+'-draft-v1');
      assert.equal(d.ratings,score+'_'.repeat(count-1));assert.equal(d.date,date);assert.equal(d.revision,1);
      assert.equal(d.rowDates,(stage==='regular'?'2083-08-09':'2083-08-10')+date.repeat((binary?count/4:count)-1));
      assert.equal((await db.doc(draftPaths[stage].replace(sid,schools[1].sid)).get()).exists,false);
     }
     if(grade==='1'&&binary){
      // Positive migrated evidence in the same synthetic student, plus historical
      // section and same student ID in a different school. No real data.
      const observation={schoolId:sid,studentId,academicYear:'2083',className:'कक्षा १',section:'',subject:'गणित',unit:'संख्या',topic:'Synthetic outcome',stage:'regular',date:'2083-08-09',level:3};
      const indicator={schoolId:sid,studentId,academicYear:'2083',className:'1',section:'',subject:'हाम्रो सेरोफेरो',unit:theme.theme,outcomeId:'cdc2076-g1-1',stage:'support',date:'2083-08-10',indicators:[false,false,false,false],usedTools:['','','','']};
      const migratedFixtures=[
       [root+'/cdc_observations/e2e_annual_regular',observation],
       [root+'/cdc_observations/e2e_annual_unspecified',{...observation,stage:'',level:4}],
       [root+'/cdc_observations/e2e_annual_old_section',{...observation,section:'B'}],
       [root+'/cdc_serofero_indicators/e2e_annual_zero',indicator],
       ['schools/'+schools[1].sid+'/cdc_observations/e2e_annual_foreign',{...observation,schoolId:schools[1].sid,subject:'Foreign school evidence'}],
       ['schools/'+schools[1].sid+'/cdc_serofero_indicators/e2e_annual_foreign',{...indicator,schoolId:schools[1].sid,subject:'Foreign school evidence'}]
      ];
      const review=await newSession();try{
       for(const [path,value] of migratedFixtures)await db.doc(path).set(value);
       await login(review.page,sid,'alpha-admin',true,'2');await review.page.goto(origin+'/primary-assessment.html?schoolId='+sid);await wait(review.page,()=>!document.getElementById('portfolioArea').hidden);await review.page.locator('#portfolioGrade').selectOption(grade);await review.page.locator('#portfolioRoster').click();await wait(review.page,id=>Array.from(document.getElementById('portfolioStudent').options).some(o=>o.value===id),studentId);await review.page.locator('#portfolioStudent').selectOption(studentId);await review.page.locator('#annualReviewRead').click();await wait(review.page,()=>document.querySelectorAll('#annualReviewRows tr').length===5);assert.ok((await review.page.locator('#annualReviewHead').textContent()).includes('Annual curriculum hours'));assert.match(await review.page.locator('#annualMigratedStatus').textContent(),/2 साधारण अभिलेख, 1 चार-सूचक समूह; 1 पुराना/);assert.match(await review.page.locator('#annualMigratedStatus').textContent(),/मिसाइएको छैन/);
       assert.equal(await review.page.locator('#annualMigratedRows tr').count(),2);
       const inventory=await review.page.locator('#annualMigratedRows tr').allTextContents();
       assert.ok(inventory.some(x=>x.includes('गणित')));assert.ok(inventory.some(x=>x.includes('हाम्रो सेरोफेरो')));assert.ok(inventory.every(x=>!x.includes('Foreign school evidence')));
       const ordinaryRow=review.page.locator('#annualMigratedRows tr').filter({hasText:'गणित'});
       assert.deepEqual(await ordinaryRow.locator('td').allTextContents(),['Observation','गणित','1','0','1']);
       const indicatorRow=review.page.locator('#annualMigratedRows tr').filter({hasText:'हाम्रो सेरोफेरो'});
       assert.deepEqual(await indicatorRow.locator('td').allTextContents(),['Four-indicator block','हाम्रो सेरोफेरो','0','1','0']);
       const row=review.page.locator('#annualReviewRows tr').nth(3);assert.equal(await row.locator('td').nth(2).textContent(),'256');assert.match(await row.locator('td').nth(4).textContent(),/Regular: 0 \/ \d+ \| Support: 0 \/ \d+/);assert.equal(await row.locator('td').nth(5).textContent(),'');assert.match(await row.textContent(),/Four-indicator score blocks/);const dl=review.page.waitForEvent('download',{timeout:30000});await review.page.locator('#annualReviewExcel').click();const file=await dl;const migratedBytes=(await readFile(await file.path())).toString();assert.ok(migratedBytes.includes('NOT official annual report'));assert.match(migratedBytes,/2 observations, 1 four-indicator blocks/);
       await verifyAnnualPrint(review.page,4,5,'annex-2-grade-1');
       for(const [path,value] of migratedFixtures)assert.deepEqual((await db.doc(path).get()).data(),value,'Migration evidence must remain unchanged');
       assert.deepEqual(review.errors,[]);
       console.log('PASS migrated assessment annual review: ordinary and zero indicator evidence, old-section exclusion, tenant isolation and unchanged grade');
      }finally{await review.context.close();await Promise.all(migratedFixtures.map(([path])=>db.doc(path).delete()))}}
     await page.reload();
     await wait(page,()=>!document.getElementById('teacherWorksheet').hidden);
     await openLower();
     assert.equal(await ratings.first().inputValue(),binary?'0':'2');
     assert.equal(await rowDateInputs.first().inputValue(),'2083-08-09');
     assert.equal(await page.locator('#teacherDate').inputValue(),'2083-08-11');
     const peerText=await page.locator('#teacherDraftRows .assessment-peer-value').allTextContents();
     assert.ok(peerText.includes('2083-08-10'));assert.ok(peerText.includes(binary?'सकेको':kind==='nepali'?'४':'4'));
     await page.locator('#teacherStage').selectOption('support');
     await wait(page,()=>!document.getElementById('teacherSaveDraft').disabled);
     assert.equal(await ratings.first().inputValue(),binary?'1':'4');
     assert.equal(await rowDateInputs.first().inputValue(),'2083-08-10');
     assert.equal(await page.locator('#teacherDate').inputValue(),'2083-08-12');
     const regularText=await page.locator('#teacherDraftRows .assessment-peer-value').allTextContents();
     assert.ok(regularText.includes('2083-08-09'));assert.ok(regularText.includes(binary?'नसकेको':kind==='nepali'?'२':'2'));
     assert.equal(await page.locator('#teacherDraftHead [data-assessment-stage=support]').getAttribute('class'),'assessment-active-stage');
     if(grade==='1'&&kind==='serophero'){
      const admin=await newSession();try{
       await login(admin.page,sid,'alpha-admin',true,'2');await admin.page.goto(origin+'/primary-assessment.html?schoolId='+sid);await wait(admin.page,()=>!document.getElementById('portfolioArea').hidden);
       await admin.page.locator('#portfolioGrade').selectOption(grade);await admin.page.locator('#portfolioRoster').click();await wait(admin.page,id=>Array.from(document.getElementById('portfolioStudent').options).some(o=>o.value===id),studentId);await admin.page.locator('#portfolioStudent').selectOption(studentId);await admin.page.locator('#adminDraftLoad').click();await wait(admin.page,id=>Array.from(document.getElementById('adminDraftSubject').options).some(o=>o.value===id),subjectId);await admin.page.locator('#adminDraftTeacher').selectOption(teacherUid);await admin.page.locator('#adminDraftSubject').selectOption(subjectId);await admin.page.locator('#adminDraftOpen').click();await wait(admin.page,()=>!document.getElementById('adminDraftRead').disabled);await admin.page.locator('#adminDraftTheme').selectOption(String(themeIndex));assert.equal(await admin.page.locator('#adminDraftSourceArea').isVisible(),true);assert.match(await admin.page.locator('#adminDraftSource').getAttribute('href'),/ref=1279#page=12[89]|ref=1279#page=13[0-4]/);await admin.page.locator('#adminDraftTheme').selectOption('1');assert.match(await admin.page.locator('#adminDraftSource').getAttribute('href'),/#page=129$/);await admin.page.locator('#adminDraftTheme').selectOption(String(themeIndex));await admin.page.locator('#adminDraftRead').click();await wait(admin.page,()=>document.querySelectorAll('#adminDraftRows tr').length>0);const view=await admin.page.locator('#adminDraftRows').textContent();assert.ok(view.includes('2083-08-09')&&view.includes('2083-08-10')&&view.includes('नसकेको')&&view.includes('सकेको'));await admin.page.locator('#adminDraftProgress').click();await wait(admin.page,()=>document.querySelectorAll('#adminProgressRows tr').length===20);const progress=await admin.page.locator('#adminProgressStatus').textContent();assert.ok(progress.includes('Regular: 1 / 108')&&progress.includes('Remedial: 1 / 108')&&progress.includes('0 / 27'));for(const [button,ext] of [['adminProgressExcel','xlsx'],['adminProgressWord','docx']]){const dl=admin.page.waitForEvent('download',{timeout:30000});await admin.page.locator('#'+button).click();const file=await dl;assert.ok(file.suggestedFilename().startsWith('V47-SUBJECT-PROGRESS-'));assert.ok(file.suggestedFilename().endsWith('.'+ext));const bytes=(await readFile(await file.path())).toString();assert.ok(bytes.includes('Subject Assessment Progress')&&bytes.includes('1 / 20')&&bytes.includes('NOT official assessment or grade'));await wait(admin.page,()=>!document.getElementById('adminProgressExcel').disabled)}assert.equal((await db.doc(draftPaths.regular).get()).data().revision,1);assert.equal((await db.doc(draftPaths.support).get()).data().revision,1);assert.deepEqual(admin.errors,[]);
      }finally{await admin.context.close()}
     }
     if(grade==='1'){
      for(const [button,ext] of [['teacherDraftWord','docx'],['teacherDraftExcel','xlsx']]){
       const dl=page.waitForEvent('download',{timeout:30000});await page.locator('#'+button).click();const file=await dl;assert.ok(file.suggestedFilename().endsWith('.'+ext));
       const bytes=await readFile(await file.path());assert.equal(bytes.subarray(0,2).toString(),'PK');assert.ok(bytes.toString().includes('2083-08-09'));assert.ok(bytes.toString().includes('2083-08-10'));
      }
     }
     assert.deepEqual((await db.doc(legacy).get()).data(),original);
     assert.deepEqual(errors,[]);
     console.log('PASS lower-language staged draft '+grade+' '+kind+': separate date, scores, reload and school isolation');
    }finally{await Promise.all([...Object.values(draftPaths),assignmentPath,studentPath,subjectPath].map(p=>db.doc(p).delete()));}
   }
   // Local curriculum UI: Admin registers one real source, assigned teacher saves
   // the existing student's draft, Admin reviews the same records. Emulator only.
   {
    const grade='1',subjectId='synthetic_local_1',studentId='s1',sourceText='# स्थानीय थिम\nपहिलो उपलब्धि\nदोस्रो उपलब्धि',sourceLabel='Synthetic local source 2083';
    const subjectPath=root+'/subjects/'+subjectId,sourcePath=root+'/primary_local_curricula/1_'+subjectId,assignmentPath=root+'/teacher_assignments/'+sid+':'+teacherUid+':1:'+subjectId,blankStudentPath=root+'/students/zzz_local_blank';
    const theme=parseLocalAssessmentSource(sourceText,sourceLabel)[0];
    const draftPath=root+'/teacher_assessment_drafts/'+teacherUid+'/classes/1/subjects/'+subjectId+'/students/'+studentId+'/themes/'+sha(JSON.stringify([LOCAL_SOURCE_REVISION,grade,theme.theme,theme.sourceRows]));
    const admin=await newSession();
    try{
     await db.doc(subjectPath).set({schoolId:sid,class:grade,name:'हाम्रो धुनिबेँशी',active:true});
     await db.doc(assignmentPath).set({schoolId:sid,uid:teacherUid,classId:grade,subjectId,active:true});
     await login(admin.page,sid,'alpha-admin');await admin.page.goto(origin+'/primary-assessment.html?schoolId='+sid);await wait(admin.page,()=>!document.getElementById('localSourceArea').hidden);
     assert.equal(await admin.page.locator('#referenceArea').isVisible(),true,'Local source must not open before the initial reference is ready');
     assert.ok(await admin.page.locator('#rows tr').count()>0,'Initial reference must be populated before local source actions');
     await admin.page.locator('#localSourceLoad').click();
     try{await wait(admin.page,id=>Array.from(document.getElementById('localSourceSubject').options).some(o=>o.value===id),subjectId)}catch(error){throw new Error('Local source selection failed: '+await admin.page.locator('#localSourceStatus').textContent()+'; page status: '+await admin.page.locator('#status').textContent(),{cause:error})}
     await admin.page.locator('#localSourceSubject').selectOption(subjectId);await admin.page.locator('#localSourceOpen').click();await wait(admin.page,()=>!document.getElementById('localSourcePreview').disabled);
     await admin.page.locator('#localSourceLabel').fill(sourceLabel);await admin.page.locator('#localSourceText').fill(sourceText);await admin.page.locator('#localSourcePreview').click();
     assert.ok((await admin.page.locator('#localSourceRows').textContent()).includes('8'));admin.page.once('dialog',dialog=>dialog.accept());
     await admin.page.locator('#localSourceSave').click();await wait(admin.page,()=>document.getElementById('localSourceStatus').textContent.includes('स्थानीय पाठ्यक्रम सुरक्षित भयो'));
     assert.equal((await db.doc(sourcePath).get()).data().sourceText,sourceText);
     await db.doc(blankStudentPath).set({schoolId:sid,class:grade,nameEnglish:'Synthetic Unassessed Student',active:true});
     await page.reload();await wait(page,()=>!document.getElementById('teacherWorksheet').hidden);
     await page.locator('#teacherGrade').selectOption(grade);await page.locator('#teacherLoadSubjects').click();await wait(page,id=>Array.from(document.getElementById('teacherSubject').options).some(o=>o.value===id),subjectId);
     await page.locator('#teacherSubject').selectOption(subjectId);assert.equal(await page.locator('#teacherClassExcel').isDisabled(),true);await page.locator('#teacherEntryMode').selectOption('single');await page.locator('#teacherOpenWorksheet').click();await wait(page,()=>!document.getElementById('teacherSaveDraft').disabled);await page.locator('#teacherStudent').selectOption(studentId);await wait(page,()=>!document.getElementById('teacherSaveDraft').disabled);
     assert.equal(await ratings.count(),2);await ratings.first().selectOption('3');await ratings.nth(1).selectOption('4');await page.locator('#teacherDate').fill('2083-08-10');await page.locator('#teacherDraftRows .assessment-row-date').nth(1).fill('2083-08-11');await page.locator('#teacherSaveDraft').click();await wait(page,()=>document.getElementById('teacherDraftSaveStatus').textContent.includes('Revision 1 सुरक्षित भयो'));
     assert.equal((await db.doc(draftPath).get()).data().ratings,'34');
     await page.locator('#teacherEntryMode').selectOption('class');await wait(page,()=>!document.getElementById('teacherMatrixSave').disabled);
     assert.equal(await page.locator('#teacherMatrixSave').textContent(),'Update');
     assert.equal(await page.locator('#teacherMatrixRows [data-matrix-outcome]').count(),2);
     assert.equal(await page.locator('#teacherMatrixRows [data-matrix-outcome="0"] tbody tr').count(),2);
     const studentMatrix=page.locator('#teacherMatrixRows [data-matrix-outcome="0"] tr[data-student="'+studentId+'"]');
     assert.equal(await studentMatrix.locator('select').inputValue(),'3');
     await studentMatrix.locator('select').selectOption('2');await page.locator('#teacherMatrixSave').click();
     await wait(page,()=>document.getElementById('teacherMatrixStatus').textContent.includes('Draft सुरक्षित भयो'));
     assert.equal((await db.doc(draftPath).get()).data().ratings,'24');
     await page.locator('#teacherEntryMode').selectOption('single');await wait(page,()=>!document.getElementById('teacherSaveDraft').disabled);
     assert.equal(await ratings.first().inputValue(),'2');await ratings.first().selectOption('3');await page.locator('#teacherSaveDraft').click();await wait(page,()=>document.getElementById('teacherDraftSaveStatus').textContent.includes('सुरक्षित भयो'));

     const dl=page.waitForEvent('download',{timeout:30000});await page.locator('#teacherDraftExcel').click();const file=await dl;assert.ok(file.suggestedFilename().endsWith('.xlsx'));assert.ok((await readFile(await file.path())).toString().includes('2083-08-11'));
     for(const [button,ext] of [['teacherClassExcel','xlsx'],['teacherClassWord','docx']]){const dl=page.waitForEvent('download',{timeout:30000});await page.locator('#'+button).click();const file=await dl;assert.ok(file.suggestedFilename().startsWith('V47-CLASS-DRAFT-'));assert.ok(file.suggestedFilename().endsWith('.'+ext));const bytes=await readFile(await file.path());assert.ok(bytes.toString().includes('2083-08-11'));assert.ok(bytes.toString().includes('Alpha Student'));assert.ok(bytes.toString().includes('Synthetic Unassessed Student'));assert.ok(bytes.toString().includes(ext==='docx'?'No saved draft — blank assessment form':'Not saved'));}
     await page.evaluate(()=>{window.print=()=>{window.__classPrintCapture=[...document.querySelectorAll('#portfolioPrint .assessment-print-student')].map(e=>e.textContent)}});await page.locator('#teacherClassPrint').click();await wait(page,()=>window.__classPrintCapture?.length===2);const print=await page.evaluate(()=>window.__classPrintCapture);assert.ok(print.some(s=>s.includes('Alpha Student')&&s.includes('2083-08-11')));assert.ok(print.some(s=>s.includes('Synthetic Unassessed Student')&&s.includes('No saved draft')&&!s.includes('2083-08-11')));
     await admin.page.locator('#portfolioGrade').selectOption(grade);await admin.page.locator('#portfolioRoster').click();await wait(admin.page,id=>Array.from(document.getElementById('portfolioStudent').options).some(o=>o.value===id),studentId);
     await admin.page.locator('#portfolioStudent').selectOption(studentId);await admin.page.locator('#adminDraftLoad').click();await wait(admin.page,id=>Array.from(document.getElementById('adminDraftSubject').options).some(o=>o.value===id),subjectId);await admin.page.locator('#adminDraftTeacher').selectOption(teacherUid);await admin.page.locator('#adminDraftSubject').selectOption(subjectId);await admin.page.locator('#adminDraftOpen').click();await wait(admin.page,()=>!document.getElementById('adminDraftRead').disabled);await admin.page.locator('#adminDraftRead').click();await wait(admin.page,()=>document.querySelectorAll('#adminDraftRows tr').length===2);
     assert.ok((await admin.page.locator('#adminDraftRows').textContent()).includes('2083-08-11'));
     await admin.page.locator('#adminClassCoverage').click();await wait(admin.page,()=>document.querySelectorAll('#adminClassCoverageRows tr').length===1);assert.deepEqual(await admin.page.locator('#adminClassCoverageRows tr td').allTextContents(),['Assessment','2','1','1','0','1','2 / 4','50.00%']);
     await admin.page.locator('#adminSubjectCoverage').click();await wait(admin.page,()=>document.querySelectorAll('#adminSubjectCoverageRows tr').length===1);assert.deepEqual((await admin.page.locator('#adminSubjectCoverageRows tr td').allTextContents()).slice(1),['Assessment','2','1','1','0','1','2 / 4','50.00%']);
     const coverageDownload=admin.page.waitForEvent('download',{timeout:30000});await admin.page.locator('#adminSubjectCoverageExcel').click();const coverageFile=await coverageDownload;assert.match(coverageFile.suggestedFilename(),/V47-SUBJECT-COVERAGE-/);assert.match((await readFile(await coverageFile.path())).toString(),/50.00/);
     const batchDownload=admin.page.waitForEvent('download',{timeout:30000});await admin.page.locator('#adminClassExcel').click();const batchFile=await batchDownload;const batchBytes=(await readFile(await batchFile.path())).toString();assert.ok(batchBytes.includes('Alpha Student')&&batchBytes.includes('Synthetic Unassessed Student')&&batchBytes.includes('Not saved'));
     const attendanceFixtures=['2026-04-15','2026-04-16'].map(date=>root+'/attendance/'+date+'_'+studentId).concat(['legacy_duplicate','legacy_conflict','legacy_leave','legacy_subject'].map(id=>root+'/attendance/'+id));
     try{
      await db.doc(attendanceFixtures[0]).set({schoolId:sid,studentId,class:grade,date:'2026-04-15',present:true});
      await db.doc(attendanceFixtures[1]).set({schoolId:sid,studentId,class:grade,date:'2026-04-16',present:false});
      const legacy=(date,status,type='daily')=>({schoolId:sid,date,className:'कक्षा १',academicYear:'2083',section:'',attendanceType:type,subject:type==='subject'?'Math':null,students:[{studentId,studentName:'Alpha Student',status,remark:''}],totalStudents:1,presentCount:Number(status==='present'),absentCount:Number(status==='absent'),leaveCount:Number(status==='leave')});
      await db.doc(attendanceFixtures[2]).set(legacy('2026-04-15','present'));await db.doc(attendanceFixtures[3]).set(legacy('2026-04-16','present'));await db.doc(attendanceFixtures[4]).set(legacy('2026-04-17','leave'));await db.doc(attendanceFixtures[5]).set(legacy('2026-04-18','present','subject'));
      await admin.page.locator('#annualReviewRead').click();await wait(admin.page,()=>document.querySelectorAll('#annualReviewRows tr').length===5);
      const row=admin.page.locator('#annualReviewRows tr').last();assert.equal(await row.locator('td').nth(3).textContent(),'2');assert.equal(await row.locator('td').nth(4).textContent(),'2 / 2');assert.equal(await row.locator('td').nth(5).textContent(),'A');assert.match(await row.textContent(),/87\.50%/);assert.match(await row.textContent(),/Grade review only/);
      assert.match(await admin.page.locator('#annualReviewStatus').textContent(),/1 दिन उपस्थित, 0 दिन अनुपस्थित, 1 दिन बिदा, 2 दिनको V46\/V47 दैनिक अभिलेख/);
      const download=admin.page.waitForEvent('download',{timeout:30000});await admin.page.locator('#annualReviewExcel').click();const file=await download;assert.match((await readFile(await file.path())).toString(),/1 present, 0 absent, 1 leave, 2 recorded days; 1 conflicting dates excluded; 1 duplicate entries ignored/);
     }finally{await Promise.all(attendanceFixtures.map(p=>db.doc(p).delete()))}
     assert.equal((await db.doc(draftPath).get()).data().revision,3);assert.equal((await db.doc(draftPath).get()).data().ratings,'34');assert.deepEqual(admin.errors,[]);assert.deepEqual(errors,[]);
     console.log('PASS local curriculum Admin source registration, assigned teacher assessment, Excel and Admin review');
    }finally{await admin.context.close();await Promise.all([draftPath,sourcePath,assignmentPath,subjectPath,blankStudentPath].map(p=>db.doc(p).delete()))}
   }
  }finally{await teacherSession.context.close()}
  const adminSession=await newSession();
  try{
   const {page,errors}=adminSession;
   await page.goto(origin+'/teacher-draft-review.html?schoolId='+sid);
   await wait(page,()=>!document.getElementById('login').disabled);
   await page.locator('#email').fill(email('alpha-admin'));await page.locator('#password').fill(password);
   await page.locator('#login').click();await wait(page,()=>!document.getElementById('reviewArea').hidden);
   await page.locator('#classId').selectOption('1');
   await page.locator('#loadReviewAssignments').click();
   await wait(page,()=>!document.getElementById('reviewAssignment').disabled);
   const options=await page.locator('#reviewAssignment option').allTextContents();
   assert.ok(options.some(x=>x.includes(teacherUid)&&x.includes('Mathematics')));
   const selection=await page.locator('#reviewAssignment option').evaluateAll((opts,uid)=>opts.find(o=>o.textContent.includes(uid)&&o.textContent.includes('Mathematics')).value,teacherUid);
   await page.locator('#reviewAssignment').selectOption(selection);
   assert.equal(await page.locator('#teacherUid').inputValue(),teacherUid);
   assert.equal(await page.locator('#subjectId').inputValue(),'math');
   await page.locator('#reviewAssignment').selectOption('');
   assert.equal(await page.locator('#teacherUid').inputValue(),'');
   assert.equal(await page.locator('#subjectId').inputValue(),'');
   assert.equal(await page.locator('#copyDraft').isDisabled(),true);
   assert.equal(await page.locator('#exportDraft').isDisabled(),true);
   await page.locator('#reviewAssignment').selectOption(selection);
   assert.equal(await page.locator('#teacherUid').inputValue(),teacherUid);
   assert.equal(await page.locator('#subjectId').inputValue(),'math');
   await page.locator('#examId').selectOption('final');
   await page.locator('#review').click();await wait(page,()=>!document.getElementById('copyDraft').disabled);
   page.once('dialog',d=>d.accept());await page.locator('#copyDraft').click();
   await wait(page,()=>document.getElementById('reviewStatus').textContent.includes('नयाँ Admin Draft सुरक्षित भयो'));
   assert.equal((await db.doc(adminDraft).get()).data().revision,1);
   assert.equal((await db.doc(teacherDraft).get()).data().revision,1);
   await page.locator('#review').click();await wait(page,()=>document.getElementById('adminDraftStatus').textContent.includes('फरक अङ्क भएका विद्यार्थी: 0'));
   assert.equal(await page.locator('#copyDraft').isDisabled(),true);
   assert.equal(await page.locator('#exportDraft').isEnabled(),true);
   const teacherReviewPath=adminDraft.replace('/class_mark_drafts/','/class_mark_draft_reviews/')+'/revisions/r1';
   const officialPointer=root+'/official_marks_pointers/'+sha(JSON.stringify(['1','math','final']));
   const priorPointer=(await db.doc(officialPointer).get()).data(),priorDraft=(await db.doc(adminDraft).get()).data();
   try{
    assert.equal((await db.doc(teacherReviewPath).get()).exists,false);
    assert.equal(await page.locator('#approveMatchingDraft').isEnabled(),true);
    page.once('dialog',d=>d.dismiss());await page.locator('#approveMatchingDraft').click();
    await wait(page,()=>document.getElementById('privateReviewStatus').textContent.includes('समीक्षा रद्द'));
    assert.equal((await db.doc(teacherReviewPath).get()).exists,false);
    // Simulate a real concurrent teacher edit while the confirmation dialog
    // is open. The transaction must reject even unchanged marks at revision 2.
    const priorTeacher=(await db.doc(teacherDraft).get()).data();
    try{
     page.once('dialog',async d=>{await db.doc(teacherDraft).update({revision:2});await d.accept()});
     await page.locator('#approveMatchingDraft').click();
     await wait(page,()=>document.getElementById('privateReviewStatus').textContent.includes('निजी समीक्षा पुष्टि भएन'));
     assert.equal((await db.doc(teacherReviewPath).get()).exists,false);
     assert.deepEqual((await db.doc(adminDraft).get()).data(),priorDraft);
     assert.deepEqual((await db.doc(officialPointer).get()).data(),priorPointer);
    }finally{await db.doc(teacherDraft).set(priorTeacher)}
    await page.locator('#review').click();await wait(page,()=>!document.getElementById('approveMatchingDraft').disabled);
    // Privileged maintenance could change a snapshot without bumping its
    // revision; exact nanosecond timestamp equality must still refuse it.
    try{
     page.once('dialog',async d=>{await db.doc(adminDraft).update({updatedAt:new Date(0)});await d.accept()});
     await page.locator('#approveMatchingDraft').click();
     await wait(page,()=>document.getElementById('privateReviewStatus').textContent.includes('निजी समीक्षा पुष्टि भएन'));
     assert.equal((await db.doc(teacherReviewPath).get()).exists,false);
    }finally{await db.doc(adminDraft).set(priorDraft)}
    await page.locator('#review').click();await wait(page,()=>!document.getElementById('approveMatchingDraft').disabled);
    page.once('dialog',d=>d.accept());await page.locator('#approveMatchingDraft').click();
    await wait(page,()=>document.getElementById('privateReviewStatus').textContent.includes('निजी समीक्षा पुष्टि भयो'));
    const saved=(await db.doc(teacherReviewPath).get()).data();
    assert.deepEqual(saved.draft,priorDraft);
    assert.deepEqual((await db.doc(adminDraft).get()).data(),priorDraft);
    assert.deepEqual((await db.doc(officialPointer).get()).data(),priorPointer);
    assert.equal((await db.doc(teacherDraft).get()).data().revision,1);
    page.once('dialog',d=>d.accept());await page.locator('#approveMatchingDraft').click();
    await wait(page,()=>document.getElementById('privateReviewStatus').textContent.includes('निजी समीक्षा पुष्टि भयो'));
    assert.deepEqual((await db.doc(teacherReviewPath).get()).data(),saved);
    await page.locator('#examId').selectOption('1st');
    assert.equal(await page.locator('#approveMatchingDraft').isDisabled(),true);
    await page.locator('#examId').selectOption('final');
    await page.locator('#review').click();await wait(page,()=>!document.getElementById('approveMatchingDraft').disabled);
    console.log('PASS same-page Teacher to Admin Draft private review: explicit cancel/confirm, concurrent Teacher revision and Admin snapshot changes rejected, exact saved snapshot, repeat preserved, term reset, official pointer unchanged');
   }finally{await db.doc(teacherReviewPath).delete()}
   assert.deepEqual((await page.locator('#reviewRows tr').first().locator('td').allTextContents()).slice(-3),['5','18','18']);
   const teacherReviewDownload=page.waitForEvent('download',{timeout:30000});
   await page.locator('#exportDraft').click();
   const teacherReviewFile=await teacherReviewDownload;
   assert.match((await readFile(await teacherReviewFile.path())).toString(),/<c r="L2"><v>18<\/v><\/c>/);
   assert.equal((await db.doc(teacherDraft).get()).data().entries[0].totalObtained,23);
   assert.equal((await db.doc(adminDraft).get()).data().revision,1);
   assert.deepEqual((await db.doc(legacy).get()).data(),original);
   assert.equal((await db.doc('schools/'+schools[1].sid+'/class_mark_drafts/1_math_final').get()).exists,false);
   assert.deepEqual(errors,[]);
   // Real School Admin session and saved Draft flow through the same-origin
   // authenticated review, staging, and atomic publication API. No mock HTTP.
   const pointerId=sha(JSON.stringify(['1','math','final']));
   const pointerPath=root+'/official_marks_pointers/'+pointerId;
   const previous=(await db.doc(pointerPath).get()).data();
   const otherPointer='schools/'+schools[1].sid+'/official_marks_pointers/'+pointerId;
   const otherBefore=(await db.doc(otherPointer).get()).data();
   await page.goto(origin+'/marks-entry.html?schoolId='+sid);
   await wait(page,()=>!document.getElementById('work').hidden);
   await page.locator('#schoolClass').selectOption('1');
   await page.locator('#term').selectOption('final');
   // Direct links and the native dashboard must expose the same verified grid.
   const standaloneBefore=(await db.doc(adminDraft).get()).data();
   await page.locator('#v46GridLoad').click();
   await page.locator('#v46GridBody [data-grid-row]').first().waitFor({state:'visible'});
   assert.match(await page.locator('#v46GridBody thead').textContent(),/Mathematics/);
   assert.deepEqual((await db.doc(adminDraft).get()).data(),standaloneBefore);
   await page.locator('#term').selectOption('1st');
   assert.equal(await page.locator('#v46GridBody [data-grid-row]').count(),0);
   await page.locator('#term').selectOption('final');
   console.log('PASS standalone shared-session IEMIS grid, scope reset and no writes');
   const settingPath=root+'/mark_settings/1_math_final',settingBefore=(await db.doc(settingPath).get()).data();
   await page.locator('#auditEntrySettings').click();await wait(page,()=>document.getElementById('auditEntrySettingsStatus').textContent.includes('1 वैध सेटिङ'));
   assert.match(await page.locator('#auditEntrySettingsRows').textContent(),/Mathematics.*Schema match/);
   const auditDownload=page.waitForEvent('download',{timeout:30000});await page.locator('#exportEntrySettingsAudit').click();const auditFile=await auditDownload;assert.equal(auditFile.suggestedFilename(),'V47-SETTINGS-AUDIT-'+sid+'-1-final.xlsx');
   const auditBytes=(await readFile(await auditFile.path())).toString();assert.match(auditBytes,/Schema match/);assert.match(auditBytes,/NOT verified against live IEMIS/);
   await page.locator('#term').selectOption('1st');assert.equal(await page.locator('#auditEntrySettingsRows tr').count(),0);
   await page.locator('#auditEntrySettings').click();await wait(page,()=>document.getElementById('auditEntrySettingsStatus').textContent.includes('1 समीक्षा आवश्यक'));
   assert.match(await page.locator('#auditEntrySettingsRows').textContent(),/Missing active settings/);
   const allAuditDownload=page.waitForEvent('download',{timeout:30000});await page.locator('#exportAllTermSettingsAudit').click();const allAuditFile=await allAuditDownload;assert.equal(allAuditFile.suggestedFilename(),'V47-SETTINGS-AUDIT-'+sid+'-1-ALL-TERMS.xlsx');const allAuditBytes=(await readFile(await allAuditFile.path())).toString();assert.match(allAuditBytes,/Schema match/);assert.match(allAuditBytes,/Missing active settings/);
   // Create school-defined settings in an unused term via the actual Admin UI.
   // This does not change the existing primary achievement settings in Final.
   const customSettingsPath=root+'/mark_settings/1_math_1st',customDraftPath=root+'/class_mark_drafts/1_math_1st';
   const otherSettings='schools/'+schools[1].sid+'/mark_settings/1_math_1st';
   const otherDraft='schools/'+schools[1].sid+'/class_mark_drafts/1_math_1st';
   const extraTerms=['2nd','3rd','weekly','monthly'];
   const extraPaths=extraTerms.map(term=>root+'/mark_settings/1_math_'+term);
   const foreignExtra=extraTerms.map(term=>'schools/'+schools[1].sid+'/mark_settings/1_math_'+term);
   const foreignBefore=await Promise.all(foreignExtra.map(async path=>(await db.doc(path).get()).data()));
   for(const path of extraPaths)assert.equal((await db.doc(path).get()).exists,false);
   assert.equal((await db.doc(customSettingsPath).get()).exists,false);
   assert.equal((await db.doc(customDraftPath).get()).exists,false);
   try{
    await page.locator('#loadSetupSubjects').click();
    await wait(page,()=>Array.from(document.getElementById('subjectId').options).some(o=>o.value==='math'));
    await page.locator('#subjectId').selectOption('math');
    // Primary settings calculator only fills the editor; test both languages,
    // invalid input, deliberate replacement and term/class context reset.
    await page.locator('#primaryAchievementCount').fill('३३');
    await page.locator('#fillPrimarySettings').click();
    assert.equal(await page.locator('#settingsTotal').textContent(),'Total Full Marks: 132');
    assert.equal(await page.locator('#newSettingsComponents').inputValue(),'count,No. of Learning Achievement,33\nobtained,Obtained Learning Achievement,132');
    assert.equal((await db.doc(customSettingsPath).get()).exists,false);
    await page.locator('#primaryAchievementCount').fill('0');
    await page.locator('#fillPrimarySettings').click();
    assert.match(await page.locator('#settingsCreateResult').textContent(),/सही धनात्मक/);
    assert.equal(await page.locator('#settingsTotal').textContent(),'Total Full Marks: 132');
    await page.locator('#primaryAchievementCount').fill('48');
    page.once('dialog',d=>d.dismiss());await page.locator('#fillPrimarySettings').click();
    assert.equal(await page.locator('#settingsTotal').textContent(),'Total Full Marks: 132');
    page.once('dialog',d=>d.accept());await page.locator('#fillPrimarySettings').click();
    assert.equal(await page.locator('#settingsTotal').textContent(),'Total Full Marks: 192');
    await page.locator('#term').selectOption('2nd');
    assert.equal(await page.locator('#newSettingsComponents').inputValue(),'');
    assert.equal(await page.locator('#primaryAchievementCount').inputValue(),'');
    assert.equal((await db.doc(root+'/mark_settings/1_math_2nd').get()).exists,false);
    await page.locator('#term').selectOption('1st');
    assert.equal((await db.doc(customSettingsPath).get()).exists,false);
    assert.deepEqual((await db.doc(settingPath).get()).data(),settingBefore);
    console.log('PASS primary Settings calculator browser: Nepali and English digits, derived full marks, invalid/declined input, term reset and zero writes');
    // Verify the existing V46 Settings loader through real browser + emulator.
    // Legacy rows are fixtures only; loading must not create a V47 setting.
    const otherSubjectPath=root+'/subjects/browser_settings_english';
    const legacyBase={schoolId:sid,classGroup:'1-3',subject:'Mathematics'};
    const legacyGroupPath=root+'/mark_settings/browser_legacy_group';
    const legacyExactPath=root+'/mark_settings/browser_legacy_exact';
    const legacyDupPath=root+'/mark_settings/browser_legacy_duplicate';
    const foreignLegacyPath='schools/'+schools[1].sid+'/mark_settings/browser_legacy_exact';
    const groupLegacy={...legacyBase,components:[{name:'Assessment',fullMarks:50}]};
    const exactLegacy={...legacyBase,className:'1',components:[{name:'Assessment',fullMarks:137.5},{name:'Project',fullMarks:62.5}]};
    const foreignLegacy={...exactLegacy,schoolId:schools[1].sid,components:[{name:'Assessment',fullMarks:999}]};
    try{
     await Promise.all([[legacyGroupPath,groupLegacy],[legacyExactPath,exactLegacy],[foreignLegacyPath,foreignLegacy],[otherSubjectPath,{schoolId:sid,class:'1',name:'English',active:true}]].map(([p,v])=>db.doc(p).set(v)));
     await page.locator('#loadSetupSubjects').click();await wait(page,()=>Array.from(document.getElementById('subjectId').options).some(o=>o.value==='browser_settings_english')&&!document.getElementById('loadSetupSubjects').disabled);
     await page.locator('#subjectId').selectOption('math');
     await page.locator('#loadLegacySettings').click();
     await wait(page,()=>document.getElementById('legacySettingsStatus').textContent.includes('Class-specific'));
     assert.equal(await page.locator('#newSettingsComponents').inputValue(),'component_1,Assessment,137.5\ncomponent_2,Project,62.5');
     assert.equal(await page.locator('#legacyTermCoverage').textContent(),'Existing: final | Missing: weekly, monthly, 1st, 2nd, 3rd');
     assert.equal((await db.doc(customSettingsPath).get()).exists,false);
     assert.deepEqual((await db.doc(settingPath).get()).data(),settingBefore);
     await page.locator('#additionalSettingsTerms input[value="monthly"]').check();
     await page.locator('#subjectId').selectOption('browser_settings_english');
     assert.equal(await page.locator('#newSettingsComponents').inputValue(),'');
     assert.equal(await page.locator('#legacySettingsStatus').textContent(),'');
     assert.equal(await page.locator('#legacyTermCoverage').textContent(),'');
     assert.equal(await page.locator('#additionalSettingsTerms input:checked').count(),0);
     await page.locator('#loadLegacySettings').click();
     await wait(page,()=>document.getElementById('legacySettingsStatus').textContent.includes('पुरानो Settings लोड भएन'));
     assert.equal(await page.locator('#newSettingsComponents').inputValue(),'');
     await page.locator('#subjectId').selectOption('math');
     await page.locator('#loadLegacySettings').click();
     await wait(page,()=>document.getElementById('legacySettingsStatus').textContent.includes('Class-specific'));
     await page.locator('#loadSetupSubjects').click();
     await wait(page,()=>!document.getElementById('loadSetupSubjects').disabled);
     assert.equal(await page.locator('#newSettingsComponents').inputValue(),'');
     await page.locator('#subjectId').selectOption('math');
     await page.locator('#loadLegacySettings').click();
     await wait(page,()=>document.getElementById('legacySettingsStatus').textContent.includes('Class-specific'));
     await page.locator('#term').selectOption('2nd');
     assert.equal(await page.locator('#newSettingsComponents').inputValue(),'');
     await page.locator('#term').selectOption('1st');
     const equivalentLegacy={...exactLegacy,subject:'गणित'};
     await db.doc(legacyDupPath).set(equivalentLegacy);
     page.once('dialog',d=>d.dismiss());
     await page.locator('#loadLegacySettings').click();
     await wait(page,()=>document.getElementById('legacySettingsStatus').textContent.includes('समान स्रोतको समीक्षा रद्द भयो')&&!document.getElementById('loadLegacySettings').disabled);
     assert.equal(await page.locator('#newSettingsComponents').inputValue(),'');
     let equivalentConfirmation='';
     page.once('dialog',d=>{equivalentConfirmation=d.message();return d.accept()});
     await page.locator('#loadLegacySettings').click();
     await wait(page,()=>document.getElementById('legacySettingsStatus').textContent.includes('Class-specific')&&!document.getElementById('loadLegacySettings').disabled);
     assert.match(equivalentConfirmation,/Mathematics/);assert.match(equivalentConfirmation,/गणित/);
     assert.equal(await page.locator('#newSettingsComponents').inputValue(),'component_1,Assessment,137.5\ncomponent_2,Project,62.5');
     assert.deepEqual((await db.doc(legacyExactPath).get()).data(),exactLegacy);
     assert.deepEqual((await db.doc(legacyDupPath).get()).data(),equivalentLegacy);
     assert.equal((await db.doc(customSettingsPath).get()).exists,false);
     await page.locator('#term').selectOption('2nd');
     await page.locator('#term').selectOption('1st');
     await db.doc(legacyDupPath).set({...equivalentLegacy,components:[{name:'Assessment',fullMarks:138},{name:'Project',fullMarks:62}]});
     await page.locator('#loadLegacySettings').click();
     await wait(page,()=>document.getElementById('legacySettingsStatus').textContent.includes('पुरानो Settings लोड भएन')&&!document.getElementById('loadLegacySettings').disabled);
     assert.equal(await page.locator('#newSettingsComponents').inputValue(),'');
     await db.doc(legacyDupPath).delete();
     await db.doc(legacyExactPath).delete();
     await page.locator('#loadLegacySettings').click();
     await wait(page,()=>document.getElementById('legacySettingsStatus').textContent.includes('Group fallback'));
     assert.equal(await page.locator('#newSettingsComponents').inputValue(),'component_1,Assessment,50');
     assert.equal((await db.doc(customSettingsPath).get()).exists,false);
     assert.deepEqual((await db.doc(legacyGroupPath).get()).data(),groupLegacy);
     assert.deepEqual((await db.doc(foreignLegacyPath).get()).data(),foreignLegacy);
     await page.locator('#term').selectOption('2nd');
     assert.equal(await page.locator('#newSettingsComponents').inputValue(),'');
     await page.locator('#term').selectOption('1st');
     console.log('PASS legacy Settings browser: exact precedence, equivalent review cancel/accept, conflicting duplicate refusal, fallback, term reset, tenant isolation and no writes');
     const englishLegacy=root+'/mark_settings/browser_legacy_english',englishWeekly=root+'/mark_settings/1_browser_settings_english_weekly';
     try{
      await page.locator('#term').selectOption('weekly');
      await page.locator('#previewLegacyClass').click();await wait(page,()=>document.getElementById('legacyClassStatus').textContent.includes('1 विषय'));
      const missing=page.locator('#legacyClassRows tr').filter({hasText:'English'});
      assert.equal(await missing.locator('input').count(),0);
      assert.match(await missing.textContent(),/Review required.*मिल्ने पुरानो Settings भेटिएन/);
      await db.doc(englishLegacy).set({...legacyBase,subject:'English',className:'कक्षा १',components:[{name:'Project',fullMarks:75}]});
      await db.doc(legacyExactPath).set(exactLegacy);
      await db.doc(legacyDupPath).set({...exactLegacy,subject:'गणित'});
      await page.locator('#previewLegacyClass').click();await wait(page,()=>document.getElementById('legacyClassStatus').textContent.includes('2 विषय'));
      const equivalent=page.locator('#legacyClassRows tr').filter({hasText:'Mathematics'});
      assert.match(await equivalent.textContent(),/Ready.*समान प्रमाणित स्रोत/);
      assert.match(await equivalent.textContent(),/गणित/);
      assert.equal(await equivalent.locator('input:checked').count(),0);
      assert.equal((await db.doc(root+'/mark_settings/1_math_weekly').get()).exists,false);
      await db.doc(legacyDupPath).set({...exactLegacy,subject:'गणित',components:[{name:'Assessment',fullMarks:138},{name:'Project',fullMarks:62}]});
      await page.locator('#previewLegacyClass').click();await wait(page,()=>document.getElementById('legacyClassStatus').textContent.includes('1 विषय'));
      const duplicate=page.locator('#legacyClassRows tr').filter({hasText:'Mathematics'});
      assert.equal(await duplicate.locator('input').count(),0);
      assert.match(await duplicate.textContent(),/Review required.*एकभन्दा बढी/);
      assert.match(await duplicate.textContent(),/गणित/);
      assert.match(await duplicate.textContent(),/Assessment \/ 137\.5/);
      assert.match(await duplicate.textContent(),/Full Marks: 200/);
      assert.equal((await db.doc(root+'/mark_settings/1_math_weekly').get()).exists,false);
      assert.equal((await db.doc(englishWeekly).get()).exists,false);
      await db.doc(legacyExactPath).delete();
      await db.doc(legacyDupPath).delete();
      await page.locator('#previewLegacyClass').click();await wait(page,()=>document.getElementById('legacyClassStatus').textContent.includes('2 विषय'));
      assert.equal(await page.locator('#legacyClassRows input:checked').count(),0);
      assert.equal((await db.doc(englishWeekly).get()).exists,false);
      await page.locator('#legacyClassRows input[value="math"]').check();
      page.once('dialog',d=>d.accept());await page.locator('#createLegacyClass').click();
      await wait(page,()=>document.getElementById('legacyClassStatus').textContent.includes('1 विषयका Settings सिर्जना भए'));
      assert.match(await page.locator('#legacyClassRows tr').filter({hasText:'Mathematics'}).textContent(),/Existing — protected/);
      assert.equal(await page.locator('#legacyClassRows input[value="math"]').count(),0);
      assert.equal(await page.locator('#legacyClassRows input:checked').count(),0);
      assert.equal(await page.locator('#createLegacyClass').isDisabled(),true);
      assert.equal((await db.doc(englishWeekly).get()).exists,false);
      assert.equal((await db.doc(root+'/mark_settings/1_math_weekly').get()).data().components[0].fullMarks,50);
      await page.locator('#legacyClassRows input[value="browser_settings_english"]').check();
      page.once('dialog',d=>d.accept());await page.locator('#createLegacyClass').click();
      await wait(page,()=>document.getElementById('legacyClassStatus').textContent.includes('0 विषय समीक्षा'));
      assert.equal(await page.locator('#legacyClassRows input').count(),0);
      assert.equal(await page.locator('#legacyClassRows tr').filter({hasText:'Existing — protected'}).count(),2);
      console.log('PASS class Settings successive reviewed batches: protected saved subjects, no automatic selection, remaining review retained, no reload required');
      assert.equal((await db.doc(root+'/mark_settings/1_math_weekly').get()).data().components[0].fullMarks,50);
      assert.equal((await db.doc(englishWeekly).get()).data().components[0].fullMarks,75);
      assert.deepEqual((await db.doc(settingPath).get()).data(),settingBefore);
      assert.deepEqual((await db.doc(foreignLegacyPath).get()).data(),foreignLegacy);
     }finally{await Promise.all([englishLegacy,englishWeekly,root+'/mark_settings/1_math_weekly'].map(p=>db.doc(p).delete()))}
     await page.locator('#term').selectOption('1st');
    }finally{await Promise.all([legacyGroupPath,legacyExactPath,legacyDupPath,foreignLegacyPath,otherSubjectPath].map(p=>db.doc(p).delete()))}
    await page.locator('#loadSetupSubjects').click();await wait(page,()=>!document.getElementById('loadSetupSubjects').disabled&&document.getElementById('subjectId').options.length===1);
    await page.locator('#subjectId').selectOption('math');
    await page.locator('#settingsComponentRows input[data-settings-name]').first().fill('Assessment');
    await page.locator('#settingsComponentRows input[data-settings-max]').first().fill('137.5');
    await page.locator('#addSettingsComponent').click();
    await page.locator('#settingsComponentRows input[data-settings-name]').nth(1).fill('Project');
    await page.locator('#settingsComponentRows input[data-settings-max]').nth(1).fill('62.5');
    assert.equal(await page.locator('#settingsTotal').textContent(),'Total Full Marks: 200');
    assert.equal(await page.locator('#newSettingsComponents').inputValue(),'assessment,Assessment,137.5\nproject,Project,62.5');
    let settingsConfirmation='';page.once('dialog',d=>{settingsConfirmation=d.message();return d.accept()});
    await page.locator('#createExamSettings').click();
    await wait(page,()=>document.getElementById('settingsCreateResult').textContent.includes('Settings created.'));
    assert.match(settingsConfirmation,/Mathematics/);assert.match(settingsConfirmation,/Assessment \/ 137\.5/);assert.match(settingsConfirmation,/Project \/ 62\.5/);
    const savedSettings=(await db.doc(customSettingsPath).get()).data();
    // Switching terms must not carry the previous term's manual maxima or selections.
    await page.locator('#additionalSettingsTerms input[value="weekly"]').check();
    await page.locator('#term').selectOption('2nd');
    assert.equal(await page.locator('#newSettingsComponents').inputValue(),'');
    assert.equal(await page.locator('#settingsTotal').textContent(),'Total Full Marks: —');
    assert.equal(await page.locator('#additionalSettingsTerms input:checked').count(),0);
    assert.equal(await page.locator('#settingsCreateResult').textContent(),'');
    for(const path of extraPaths)assert.equal((await db.doc(path).get()).exists,false);
    // Enter the reviewed maxima explicitly for the new term.
    await page.locator('#settingsComponentRows input[data-settings-name]').first().fill('Assessment');
    await page.locator('#settingsComponentRows input[data-settings-max]').first().fill('137.5');
    await page.locator('#addSettingsComponent').click();
    await page.locator('#settingsComponentRows input[data-settings-name]').nth(1).fill('Project');
    await page.locator('#settingsComponentRows input[data-settings-max]').nth(1).fill('62.5');
    assert.equal(await page.locator('#newSettingsComponents').inputValue(),'assessment,Assessment,137.5\nproject,Project,62.5');
    // Real multi-term UI: an existing Final setting must abort ALL new terms.
    await page.locator('#additionalSettingsTerms input[value="final"]').check();
    await page.locator('#additionalSettingsTerms input[value="weekly"]').check();
    page.once('dialog',d=>d.accept());await page.locator('#createExamSettings').click();
    await wait(page,()=>document.getElementById('settingsCreateResult').textContent.includes('सेटिङ सिर्जना भएन'));
    for(const path of extraPaths)assert.equal((await db.doc(path).get()).exists,false);
    assert.deepEqual((await db.doc(settingPath).get()).data(),settingBefore);
    // Select only missing terms. All three must retain the exact custom maxima.
    await page.locator('#additionalSettingsTerms input[value="final"]').uncheck();
    await page.locator('#additionalSettingsTerms input[value="weekly"]').uncheck();
    await page.locator('#additionalSettingsTerms input[value="3rd"]').check();
    await page.locator('#additionalSettingsTerms input[value="monthly"]').check();
    page.once('dialog',d=>d.accept());await page.locator('#createExamSettings').click();
    await wait(page,()=>/Settings created|सेटिङ सिर्जना भएन/.test(document.getElementById('settingsCreateResult').textContent));
    assert.match(await page.locator('#settingsCreateResult').textContent(),/Settings created\. 3 Term/);
    for(const term of ['2nd','3rd','monthly']){
     const cfg=(await db.doc(root+'/mark_settings/1_math_'+term).get()).data();
     assert.deepEqual(cfg,{...savedSettings,id:'1_math_'+term,examId:term});
    }
    assert.equal((await db.doc(root+'/mark_settings/1_math_weekly').get()).exists,false);
    assert.deepEqual((await db.doc(settingPath).get()).data(),settingBefore);
    assert.deepEqual(await Promise.all(foreignExtra.map(async path=>(await db.doc(path).get()).data())),foreignBefore);
    assert.equal(await page.locator('#additionalSettingsTerms input:checked').count(),0);
    await page.locator('#term').selectOption('monthly');
    await page.locator('#loadClassMarks').click();
    await wait(page,()=>!document.getElementById('inspectClassMarks').disabled);
    assert.deepEqual(await page.locator('#classMarkHeader th').allTextContents(),['Student','Absent','Assessment / 137.5','Project / 62.5']);
    assert.equal((await db.doc(root+'/class_mark_drafts/1_math_monthly').get()).exists,false);
    await page.locator('#term').selectOption('1st');
    console.log('PASS atomic selected-term Settings: collision rollback, exact maxima in three new terms, Monthly entry, existing Final and second school unchanged');
    assert.deepEqual(savedSettings.components,[{key:'assessment',name:'Assessment',fullMarks:137.5},{key:'project',name:'Project',fullMarks:62.5}]);
    await page.locator('#auditEntrySettings').click();
    await wait(page,()=>document.getElementById('auditEntrySettingsStatus').textContent.includes('1 वैध सेटिङ'));
    assert.match(await page.locator('#auditEntrySettingsRows').textContent(),/Configured settings valid/);
    assert.match(await page.locator('#auditEntrySettingsRows').textContent(),/Assessment \/ 137.5/);
    const customDownload=page.waitForEvent('download',{timeout:30000});
    await page.locator('#exportEntrySettingsAudit').click();const customFile=await customDownload;
    assert.match((await readFile(await customFile.path())).toString(),/Configured settings valid/);
    await page.locator('#loadClassMarks').click();
    await wait(page,()=>!document.getElementById('inspectClassMarks').disabled);
    assert.deepEqual(await page.locator('#classMarkHeader th').allTextContents(),['Student','Absent','Assessment / 137.5','Project / 62.5']);
    const assessment=page.locator('#classMarkRows input[data-field="assessment"]'),project=page.locator('#classMarkRows input[data-field="project"]');
    assert.equal(await assessment.getAttribute('max'),'137.5');assert.equal(await project.getAttribute('max'),'62.5');
    // Actual browser prefill against isolated migrated records. Never write
    // original marks or replace a nonblank Admin form or saved Draft.
    const prefillPath=root+'/marks/browser_admin_prefill',foreignPrefillPath='schools/'+schools[1].sid+'/marks/browser_admin_prefill';
    const matching={...original,term:'1st',termKey:'first',examId:'1st',scores:[{name:'Assessment',fullMarks:137.5,obtained:0},{name:'Project',fullMarks:62.5,obtained:62.5}],totalFullMarks:200,totalObtained:62.5};
    const mismatch={...matching,scores:[{name:'Assessment',fullMarks:138,obtained:0},matching.scores[1]],totalFullMarks:200.5};
    const foreignMark={...matching,schoolId:schools[1].sid,scores:[{name:'Assessment',fullMarks:137.5,obtained:137.5},matching.scores[1]],totalObtained:200};
    assert.equal((await db.doc(prefillPath).get()).exists,false);
    assert.equal((await db.doc(foreignPrefillPath).get()).exists,false);
    try{
     await db.doc(prefillPath).set(mismatch);await db.doc(foreignPrefillPath).set(foreignMark);
     await page.locator('#prefillAdminLegacy').click();
     await wait(page,()=>document.getElementById('adminLegacyStatus').textContent.includes('0 विद्यार्थीको अङ्क भरियो'));
     assert.match(await page.locator('#adminLegacyStatus').textContent(),/कक्षामा कुल 1 विद्यार्थी। 1 विद्यार्थीको अङ्क भर्न बाँकी। 1 पुराना अभिलेख/);
     assert.equal(await assessment.inputValue(),'');assert.equal(await project.inputValue(),'');
     await db.doc(prefillPath).set(matching);
     await assessment.fill('17');
     await page.locator('#prefillAdminLegacy').click();
     assert.match(await page.locator('#adminLegacyStatus').textContent(),/फाराममा पहिले नै अङ्क छन्/);
     assert.equal(await assessment.inputValue(),'17');assert.equal(await project.inputValue(),'');
     await assessment.fill('');
     await page.locator('#prefillAdminLegacy').click();
     await wait(page,()=>document.getElementById('adminLegacyStatus').textContent.includes('1 विद्यार्थीको अङ्क भरियो'));
     assert.match(await page.locator('#adminLegacyStatus').textContent(),/कक्षामा कुल 1 विद्यार्थी। 0 विद्यार्थीको अङ्क भर्न बाँकी/);
     assert.equal(await assessment.inputValue(),'0');assert.equal(await project.inputValue(),'62.5');
     assert.equal(await page.locator('#saveClassDraft').isDisabled(),true);
     assert.equal((await db.doc(customDraftPath).get()).exists,false);
     assert.deepEqual((await db.doc(prefillPath).get()).data(),matching);
     assert.deepEqual((await db.doc(foreignPrefillPath).get()).data(),foreignMark);
     console.log('PASS Admin V46 prefill browser: mismatched maxima refused, edits preserved, zero and decimal marks restored, no Draft created, foreign school unchanged');
    }finally{await Promise.all([prefillPath,foreignPrefillPath].map(p=>db.doc(p).delete()))}
    const sampleDownload=page.waitForEvent('download',{timeout:30000});await page.locator('#downloadClassTemplateExcel').click();const sample=await sampleDownload;
    const sampleBytes=(await readFile(await sample.path())).toString();assert.match(sampleBytes,/137.5/);assert.match(sampleBytes,/62.5/);
    await assessment.fill('138');await project.fill('62.5');await page.locator('#inspectClassMarks').click();
    await wait(page,()=>document.getElementById('draftCheckResult').textContent.includes('Class marks incomplete.'));
    assert.equal(await page.locator('#saveClassDraft').isDisabled(),true);
    assert.equal((await db.doc(customDraftPath).get()).exists,false);
    // Both required components must be entered for every student.
    await assessment.fill('0');await project.fill('');await page.locator('#inspectClassMarks').click();
    assert.equal(await page.locator('#saveClassDraft').isDisabled(),true);
    assert.equal((await db.doc(customDraftPath).get()).exists,false);
    await project.fill('62.5');await page.locator('#inspectClassMarks').click();
    await wait(page,()=>!document.getElementById('saveClassDraft').disabled);
    await project.fill('');assert.equal(await page.locator('#saveClassDraft').isDisabled(),true);
    assert.equal((await db.doc(customDraftPath).get()).exists,false);
    await project.fill('62.5');await assessment.fill('137.5');await page.locator('#inspectClassMarks').click();
    await wait(page,()=>!document.getElementById('saveClassDraft').disabled);
    const reviewDownload=page.waitForEvent('download',{timeout:30000});await page.locator('#downloadClassReviewExcel').click();const reviewFile=await reviewDownload;
    const reviewBytes=(await readFile(await reviewFile.path())).toString();assert.match(reviewBytes,/137.5/);assert.match(reviewBytes,/62.5/);
    page.once('dialog',d=>d.accept());await page.locator('#saveClassDraft').click();
    await wait(page,()=>document.getElementById('classDraftStatus').textContent.includes('Revision 1 सुरक्षित भयो'));
    const draft=(await db.doc(customDraftPath).get()).data();
    assert.equal(draft.revision,1);assert.deepEqual(draft.entries[0].values,{assessment:137.5,project:62.5});assert.equal(draft.entries[0].totalObtained,200);
    await page.locator('#loadClassMarks').click();await wait(page,()=>document.getElementById('classDraftStatus').textContent.includes('Revision 1 restored'));
    assert.equal(await assessment.inputValue(),'137.5');assert.equal(await project.inputValue(),'62.5');
    const privateReviewPath=customDraftPath.replace('/class_mark_drafts/','/class_mark_draft_reviews/')+'/revisions/r1';
    try{
     assert.equal((await db.doc(privateReviewPath).get()).exists,false);
     await assessment.fill('12');
     page.once('dialog',d=>d.dismiss());await page.locator('#privateClassReview').click();
     assert.equal((await db.doc(privateReviewPath).get()).exists,false);
     page.once('dialog',d=>d.accept());await page.locator('#privateClassReview').click();
     await wait(page,()=>document.getElementById('privateClassReviewStatus').textContent.includes('निजी समीक्षा पुष्टि भयो'));
     const snapshot=(await db.doc(privateReviewPath).get()).data();
     assert.deepEqual(snapshot.draft,draft);
     assert.deepEqual(snapshot.components,savedSettings.components);
     assert.equal(await assessment.inputValue(),'12');
     page.once('dialog',d=>d.accept());await page.locator('#privateClassReview').click();
     await wait(page,()=>document.getElementById('privateClassReviewStatus').textContent.includes('निजी समीक्षा पुष्टि भयो'));
     assert.deepEqual((await db.doc(privateReviewPath).get()).data(),snapshot);
     assert.deepEqual((await db.doc(customDraftPath).get()).data(),draft);
     // Emulator Admin deliberately simulates a conflicting imported snapshot
     // with identical marks and revision but a different source timestamp.
     // A retry must reject it rather than attest that it is the exact Draft.
     const conflicting={...snapshot,draft:{...snapshot.draft,updatedAt:new Date(0)}};
     await db.doc(privateReviewPath).set(conflicting);
     page.once('dialog',d=>d.accept());await page.locator('#privateClassReview').click();
     await wait(page,()=>document.getElementById('privateClassReviewStatus').textContent.includes('निजी समीक्षा पुष्टि भएन'));
     assert.deepEqual((await db.doc(customDraftPath).get()).data(),draft);
     assert.equal((await db.doc(privateReviewPath).get()).data().draft.updatedAt.toMillis(),0);
     await db.doc(privateReviewPath).set(snapshot);

     await page.locator('#loadClassMarks').click();await wait(page,()=>document.getElementById('classDraftStatus').textContent.includes('Revision 1 restored'));
     assert.equal(await assessment.inputValue(),'137.5');
     console.log('PASS browser Firebase-only private review: cancel, saved revision not unsaved inputs, retry, immutable copy, reload');
    }finally{await db.doc(privateReviewPath).delete()}
    assert.deepEqual((await db.doc(customSettingsPath).get()).data(),savedSettings);
    assert.deepEqual((await db.doc(settingPath).get()).data(),settingBefore);
    assert.equal((await db.doc(otherSettings).get()).exists,false);assert.equal((await db.doc(otherDraft).get()).exists,false);
    assert.equal((await db.doc(root+'/official_marks_pointers/'+sha(JSON.stringify(['1','math','1st']))).get()).exists,false);
    console.log('PASS configured custom primary maxima: Admin settings, audit, class entry, over-maximum rejection, Excel, saved draft reload and school isolation');
    // The configured ledger is a distinct read-only source; no IEMIS maxima
    // are substituted and no GPA or official grade sheet is rendered.
    const review=await newSession(),viewer=await newSession();
    const extraSubjectPath=root+'/subjects/browser_report_unconfigured',mathSubjectPath=root+'/subjects/math';
    const mathBefore=(await db.doc(mathSubjectPath).get()).data();
    assert.equal((await db.doc(extraSubjectPath).get()).exists,false);
    try{
     await db.doc(extraSubjectPath).set({schoolId:sid,class:'1',name:'Unconfigured local subject',active:true});
     for(const [session,user] of [[review,'alpha-admin'],[viewer,'alpha-viewer']]){
      await session.page.goto(origin+'/mark-ledger.html?schoolId='+sid);
      await wait(session.page,()=>!document.getElementById('login').disabled);
      await session.page.locator('#email').fill(email(user));await session.page.locator('#password').fill(password);
      await session.page.locator('#login').click();await wait(session.page,()=>!document.getElementById('reportArea').hidden);
     }
     assert.equal(await viewer.page.locator('#reportSource option[value="configuredDraft"]').evaluate(o=>o.disabled),true);
     assert.equal(await review.page.locator('#reportSource option[value="configuredDraft"]').evaluate(o=>o.disabled),false);
     for(const [route,mode] of [['mark-ledger','number'],['mark-entry-ledger','entry']]){
      if(mode==='entry'){
       await db.doc(mathSubjectPath).update({name:'गणित'});
       await review.page.goto(origin+'/'+route+'.html?schoolId='+sid);
       await wait(review.page,()=>!document.getElementById('login').disabled);
       await review.page.locator('#login').click();await wait(review.page,()=>!document.getElementById('reportArea').hidden);
      }
      await review.page.locator('#schoolClass').selectOption('1');await review.page.locator('#term').selectOption('1st');
      await review.page.locator('#reportSource').selectOption('configuredDraft');
      await review.page.locator('#load').click();await wait(review.page,()=>!document.getElementById('ledgerArea').hidden);
      const row=await review.page.locator('#gradeOutput tbody tr td').allTextContents();
      const groupHeaders=await review.page.locator('#gradeOutput thead tr').first().locator('th').allTextContents();
      assert.deepEqual(groupHeaders,['Student Details',mode==='entry'?'गणित':'Mathematics']);
      const columnHeaders=await review.page.locator('#gradeOutput thead tr').last().locator('th').allTextContents();
      assert.deepEqual(columnHeaders,mode==='entry'?['S.N','Student Name','Regd. No.','Symbol No.','IsAbsent','Assessment (137.5)','Project (62.5)']:['S.N.','Student ID','Student Name','Obtained','Full Marks']);
      if(mode==='entry'){assert.deepEqual(row.slice(0,2),['1','Alpha Student']);assert.equal(row.length,7);assert.deepEqual(row.slice(4),['No','137.5','62.5']);}else assert.deepEqual(row,['1','s1','Alpha Student','200','200']);
      assert.equal(await review.page.locator('#gradeOutput thead tr').first().locator('th').last().getAttribute('colspan'),mode==='entry'?'3':'2');
      assert.match(await review.page.locator('#progress').textContent(),/1 दर्ता भएका विषयको Settings छैन/);
      assert.equal(await review.page.locator('#gradeOutput tbody tr').count(),1);
      
      assert.equal(await review.page.locator('#configuredPageLabel').textContent(),'1–1 / 1');
      assert.equal(await review.page.locator('#sheetArea').isVisible(),false);
      assert.equal(await review.page.locator('#printSheet').isDisabled(),true);
      const dl=review.page.waitForEvent('download',{timeout:30000});await review.page.locator('#exportExcel').click();const file=await dl;
      assert.match(file.suggestedFilename(),/CONFIGURED-DRAFT-.*\.xlsx$/);
      const bytes=(await readFile(await file.path())).toString();
      assert.match(bytes,/PRIVATE DRAFT — NOT FOR OFFICIAL USE/);
      if(mode==='entry'){
       assert.match(bytes,/गणित — Assessment \(137\.5\)/);assert.match(bytes,/गणित — Project \(62\.5\)/);
       assert.match(bytes,/<v>137\.5<\/v>/);assert.match(bytes,/<v>62\.5<\/v>/);
      }else{
       assert.match(bytes,/Mathematics — Obtained/);assert.match(bytes,/Mathematics — Full Marks/);
       assert.equal((bytes.match(/<v>200<\/v>/g)||[]).length,2);
      }
      await review.page.locator('#term').selectOption('final');
      assert.equal(await review.page.locator('#gradeOutput').textContent(),'');
      assert.equal(await review.page.locator('#exportExcel').isDisabled(),true);
      assert.equal(await review.page.locator('#configuredPaging').isVisible(),false);
     }
     assert.deepEqual((await db.doc(customDraftPath).get()).data(),draft);
     assert.deepEqual((await db.doc(customSettingsPath).get()).data(),savedSettings);
     assert.equal((await db.doc(otherDraft).get()).exists,false);
     assert.deepEqual(review.errors,[]);assert.deepEqual(viewer.errors,[]);
     console.log('PASS real browser horizontal configured Mark Ledger and Entry Ledger: bilingual grouped headers, one student row, original maxima, 200/200, Excel, no grade sheet, role gate and stale selection reset');
    }finally{await Promise.all([db.doc(extraSubjectPath).delete(),db.doc(mathSubjectPath).set(mathBefore)]);await review.context.close();await viewer.context.close()}
   }finally{await Promise.all([customDraftPath,customSettingsPath,...extraPaths].map(path=>db.doc(path).delete()))}
   // The Admin catalogue retains exact active subject IDs even without term maxima.
   const catalogueFixture=root+'/subjects/browser_catalogue_science';
   await db.doc(catalogueFixture).set({schoolId:sid,class:'1',name:'School-selected Science',active:true,creditHour:4});
   try{
    await page.locator('#loadSubjects').click();
    await wait(page,()=>Array.from(document.getElementById('subjectId').options).some(o=>o.value==='browser_catalogue_science'));
    assert.equal(await page.locator('#subjectId option[value="browser_catalogue_science"]').textContent(),'School-selected Science');
    assert.match(await page.locator('#subjectScopeNotice').textContent(),/School-selected Science/);
    assert.equal((await db.doc(root+'/mark_settings/1_browser_catalogue_science_final').get()).exists,false);
   }finally{await db.doc(catalogueFixture).delete()}
   await page.locator('#term').selectOption('final');assert.deepEqual((await db.doc(settingPath).get()).data(),settingBefore);
   await page.locator('#loadSubjects').click();
   await wait(page,()=>Array.from(document.getElementById('subjectId').options).some(o=>o.value==='math'));
   await page.locator('#subjectId').selectOption('math');
   await page.locator('#loadClassMarks').click();
   await wait(page,()=>!document.getElementById('serverReviewMarks').disabled);
   assert.match(await page.locator('#classDraftStatus').textContent(),/Revision 1 restored/);
   assert.equal(await page.locator('#prefillAdminLegacy').isDisabled(),true,'Saved Admin Draft cannot be replaced by V46 prefill');
   await page.locator('#inspectClassMarks').click();
   await wait(page,()=>!document.getElementById('downloadClassReviewExcel').disabled);
   const primaryReviewDownload=page.waitForEvent('download',{timeout:30000});
   await page.locator('#downloadClassReviewExcel').click();
   const primaryReviewFile=await primaryReviewDownload;
   assert.match((await readFile(await primaryReviewFile.path())).toString(),/<c r="F2"><v>18<\/v><\/c>/);
   assert.equal((await db.doc(adminDraft).get()).data().entries[0].totalObtained,23);
   console.log('PASS primary achievement review browser: count 5, obtained 18, both actual XLSX downloads and table show 18, persisted sum 23 untouched');
   // The actual Spark Preview has no Node API. Test both a static HTML
   // fallback and a genuine read-only runtime before the enabled emulator.
   const runtimePattern='**/api/v47/runtime-status';
   const blockedRequests=[],blockedDialogs=[];
   const captureRequest=req=>{if(new URL(req.url()).pathname.startsWith('/api/v47/'))blockedRequests.push({method:req.method(),path:new URL(req.url()).pathname,hasAuthorization:!!req.headers().authorization})};
   const refuseUnexpectedDialog=async dialog=>{blockedDialogs.push(dialog.message());await dialog.dismiss()};
   const draftBeforeBlocked=(await db.doc(adminDraft).get()).data();
   const pointerBeforeBlocked=(await db.doc(pointerPath).get()).data();
   const publicationCountBefore=(await db.collection(root+'/official_marks_publications').count().get()).data().count;
   const verifyBlockedUnchanged=async()=>{
    assert.deepEqual((await db.doc(adminDraft).get()).data(),draftBeforeBlocked);
    assert.deepEqual((await db.doc(pointerPath).get()).data(),pointerBeforeBlocked);
    assert.equal((await db.collection(root+'/official_marks_publications').count().get()).data().count,publicationCountBefore);
    assert.deepEqual((await db.doc(otherPointer).get()).data(),otherBefore);
    assert.deepEqual(blockedDialogs,[]);
   };
   page.on('request',captureRequest);page.on('dialog',refuseUnexpectedDialog);
   try{
    await page.route(runtimePattern,route=>route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Static Hosting</title>'}));
    await page.locator('#serverReviewMarks').click();
    await wait(page,()=>document.getElementById('serverPublicationStatus').textContent.includes('Server review/stage blocked')&&!document.getElementById('serverReviewMarks').disabled);
    assert.deepEqual(blockedRequests,[{method:'GET',path:'/api/v47/runtime-status',hasAuthorization:false}]);
    await verifyBlockedUnchanged();
    await page.unroute(runtimePattern);
    blockedRequests.length=0;
    await page.route(runtimePattern,route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({format:'smss-v47-runtime-status-v1',version:'V47',publicationEnabled:false,atomicAttendanceEnabled:false,productionReady:false,cdcGradeApproved:false})}));
    await page.locator('#serverReviewMarks').click();
    await wait(page,()=>document.getElementById('serverPublicationStatus').textContent.includes('आधिकारिक प्रकाशन बन्द छ')&&!document.getElementById('serverReviewMarks').disabled);
    assert.deepEqual(blockedRequests,[{method:'GET',path:'/api/v47/runtime-status',hasAuthorization:false},{method:'GET',path:'/api/v47/publication-review',hasAuthorization:true}]);
    await verifyBlockedUnchanged();
    console.log('PASS Spark static and read-only runtime browser guards: no ID token to static fallback, no POST, confirmation or publication change');
   }finally{await page.unroute(runtimePattern);page.off('request',captureRequest);page.off('dialog',refuseUnexpectedDialog)}
   // Unsaved UI edits must not become published marks.
   await page.locator('#classMarkRows input[data-field="got"]').fill('1');
   const dialogs=[];
   const approve=async d=>{dialogs.push(d.message());await d.accept()};
   page.on('dialog',approve);
   try{
    await page.locator('#serverReviewMarks').click();
    await wait(page,()=>{const s=document.getElementById('serverPublicationStatus').textContent;return /Marks committed|blocked|not confirmed/.test(s)});
   }finally{page.off('dialog',approve)}
   assert.match(await page.locator('#serverPublicationStatus').textContent(),/Marks committed/);
   assert.equal(dialogs.length,2,'Separate stage and final confirmation required');
   const pointer=(await db.doc(pointerPath).get()).data();
   assert.notEqual(pointer.publicationId,previous.publicationId);
   assert.equal(pointer.rosterCount,1);
   const [header,audit,view]=await Promise.all([
    db.doc(root+'/official_marks_publications/'+pointer.publicationId).get(),
    db.doc(root+'/official_marks_audit/'+pointer.publicationId).get(),
    db.doc(root+'/official_read_views/'+pointerId).get()
   ]);
   assert.equal(header.data().state,'committed');
   assert.equal(header.data().previousPublicationId,previous.publicationId);
   assert.equal(audit.data().approvedBy,'alpha-admin');
   assert.equal(view.data().publicationId,pointer.publicationId);
   assert.equal(view.data().entries[0].values.got,18,'Only persisted revision is published');
   assert.deepEqual((await db.doc(otherPointer).get()).data(),otherBefore);
   assert.deepEqual((await db.doc(legacy).get()).data(),original);
   assert.equal((await db.doc(teacherDraft).get()).data().revision,1);
   assert.equal((await db.doc(adminDraft).get()).data().revision,1);
   assert.deepEqual(errors,[]);
   console.log('PASS real browser Admin Draft to authenticated API stage and commit; atomic pointer, audit, saved revision, original data and second school verified');
  }finally{await adminSession.context.close()}
  // Leave other existing emulator tests' fixtures unchanged.
  await Promise.all([duty,legacy,teacherDraft,adminDraft,root+'/dashboard_activity/'+teacherUid].map(path=>db.doc(path).delete()));
  console.log('PASS real browser migrated marks prefill, first teacher draft Save, reload and Admin transfer; original marks unchanged');
 }
 // A direct Attendance login must register verified activity without visiting Dashboard.
 {
  const {context,page,errors}=await newSession();
  try{
   const school=schools[0],uid='alpha-teacher',activityPath='schools/'+school.sid+'/dashboard_activity/'+uid;
   assert.equal((await db.doc(activityPath).get()).exists,false);
   const attendanceDuty=db.doc('schools/'+school.sid+'/teacher_assignments/'+[school.sid,uid,'1','attendance'].join(':'));
   const denied=await newSession();
   try{
    await denied.page.goto(origin+'/attendance.html?schoolId='+school.sid);
    await wait(denied.page,()=>!document.getElementById('login').disabled);
    await denied.page.locator('#email').fill(email(uid));await denied.page.locator('#password').fill(password);
    await denied.page.locator('#login').click();
    await wait(denied.page,()=>document.getElementById('message').textContent.includes('हाजिरी जिम्मेवारी तोकिएको छैन'));
    assert.equal(await denied.page.locator('#work').isVisible(),false);
   }finally{await denied.context.close()}
   await attendanceDuty.set({schoolId:school.sid,uid,classId:'1',subjectId:'attendance',active:true});
   await page.goto(origin+'/attendance.html?schoolId='+school.sid);
   await wait(page,()=>!document.getElementById('login').disabled);
   await page.locator('#schoolId').fill(school.sid);
   await page.locator('#email').fill(email(uid));
   await page.locator('#password').fill(password);
   await page.locator('#login').click();
   await wait(page,()=>!document.getElementById('work').hidden);
   let activity;
   for(let attempt=0;attempt<100;attempt++){activity=await db.doc(activityPath).get();if(activity.exists)break;await new Promise(r=>setTimeout(r,100))}
   assert.equal(activity.exists,true,'Direct module login must record activity');
   assert.equal(activity.data().schoolId,school.sid);assert.equal(activity.data().uid,uid);
   assert.equal((await db.doc('schools/'+schools[1].sid+'/dashboard_activity/'+uid).get()).exists,false);
   const first=activity.data().lastSeen.toMillis();
   await page.locator('#date').click();
   assert.equal((await db.doc(activityPath).get()).data().lastSeen.toMillis(),first);
   assert.deepEqual(await page.locator('#schoolClass option').evaluateAll(opts=>opts.map(o=>o.value)),['1']);
   await attendanceDuty.update({active:false});
   await page.locator('#load').click();
   await wait(page,()=>document.getElementById('message').textContent.includes('हाजिरी लोड भएन'));
   assert.equal(await page.locator('#rows tr').count(),0);
   await attendanceDuty.delete();
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
  console.log('PASS direct Attendance activity with verified tenant and throttled heartbeat');
 }
 for(const [school,uid,role] of [[schools[0],'alpha-admin','school_admin'],[schools[0],'alpha-viewer','viewer'],[schools[0],'alpha-teacher','teacher'],[schools[1],'beta-admin','school_admin']]){
  const {context,page,errors}=await newSession();
  try{
   if(role==='viewer')await page.setViewportSize({width:375,height:812});
   if(role==='teacher')await db.doc('schools/'+school.sid+'/teacher_assignments/'+[school.sid,uid,'1','math'].join(':')).set({schoolId:school.sid,uid,classId:'1',subjectId:'math',active:true});
   await login(page,school.sid,uid);
   assert.equal(await page.locator('#roleAcceptanceTest').isVisible(),role!=='school_admin');
   if(role==='teacher'){
    assert.equal(await page.locator('[data-school-module][href="./teacher-assigned-class.html"]:visible').count(),0,'Duplicate Teacher route hidden only in presentation');
    assert.equal(await page.locator('.quick-action[href="./marks-entry.html"]').isVisible(),true);
   }
   if(role!=='school_admin'){
    await page.locator('#roleAcceptanceRun').click();
    await page.locator('#roleAcceptanceDownload:enabled').waitFor({state:'visible',timeout:45000});
    const pending=page.waitForEvent('download');await page.locator('#roleAcceptanceDownload').click();
    const file=await pending;assert.equal(file.suggestedFilename(),'V47-Role-Test.json');
    const report=JSON.parse(await readFile(await file.path(),'utf8'));
    assert.equal(report.role,role);assert.equal(report.finalRoleVerified,true);assert.equal(report.releaseCertified,false);assert.equal(report.readOnly,true);assert.equal(report.publicationAllowed,false);
    assert.ok(report.rows.every(r=>r.status!=='FAIL'),JSON.stringify(report.rows));assert.ok(report.rows.some(r=>r.status==='NOT TESTED'));assert.ok(!JSON.stringify(report).includes(school.sid));assert.ok(!JSON.stringify(report).includes(uid));
    const oldViewport=page.viewportSize();await page.setViewportSize({width:375,height:812});
    try{
     const sizes=await page.locator('.diagnostic-actions button:visible').evaluateAll(nodes=>nodes.map(n=>({w:n.getBoundingClientRect().width,h:n.getBoundingClientRect().height})));
     assert.equal(sizes.length,2);assert.ok(sizes.every(n=>n.h>=44));assert.ok(Math.abs(sizes[0].w-sizes[1].w)<2);assert.ok(Math.abs(sizes[0].h-sizes[1].h)<2);
     assert.equal(await page.locator('#roleAcceptanceResult .diagnostic-row').count(),report.rows.length);
     assert.equal(await page.locator('#roleAcceptanceResult [data-status="NOT TESTED"]').count(),1);
     if(role==='viewer'){
      const labels=await page.locator('#roleAcceptanceResult .diagnostic-row-head strong').allTextContents();
      assert.equal(labels.filter(x=>x==='Marks Entry — Read-only').length,1);
      assert.equal(labels.filter(x=>x==='Teacher Draft Entry — Restricted').length,1);
      assert.equal(new Set(labels).size,labels.length);
      assert.equal(report.rows.find(r=>r.label==='teacher-assigned-class menu permission').status,'PASS');
      assert.equal(report.rows.find(r=>r.label==='marks-entry menu permission').status,'PASS');
     }
     assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'No mobile page-wide overflow');
    }finally{if(oldViewport)await page.setViewportSize(oldViewport)}
    console.log('PASS compact mobile diagnostic rows, paired buttons and role report: '+role);
   }
   if(role==='school_admin'&&school.sid===schools[0].sid){
    // Direct menu href without a schoolId query, reproduced during live acceptance.
    for(const [route,host,ready] of [['marks-entry.html','#nativeMarksEntry','work'],['subjects.html','#nativeSubjectWorkspace','catalogWork'],['exams.html','#nativeExams','work'],['mark-entry-ledger.html','#nativeGradeReport','reportArea'],['mark-ledger.html','#nativeGradeReport','reportArea'],['grade-ledger.html','#nativeGradeReport','reportArea'],['grade-sheet.html','#nativeGradeReport','reportArea']]){
     await page.goto(origin+'/'+route);
     const native=page.locator(host);
     await native.locator('#'+ready).waitFor({state:'visible'});
     assert.equal(await native.locator('#schoolId').inputValue(),school.sid);
     assert.equal(await native.locator('#password').isVisible(),false);
     assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
     assert.equal(new URL(page.url()).searchParams.has('schoolId'),false);
     assert.equal(new URL(page.url()).pathname,'/index.html');
     if(route==='marks-entry.html'){
      assert.equal(await native.locator('#term').inputValue(),'1st');
      assert.equal(await native.locator('#v46GridLoad').textContent(),'Show Students');
      assert.equal(await native.locator('#v46GridSave').textContent(),'Save');
      assert.equal(await native.locator('#save').isDisabled(),true);
     }
     if(route==='subjects.html')await native.locator('#refreshCatalog:enabled').waitFor({state:'visible'});
     if(route==='exams.html')assert.equal(await native.locator('#term').inputValue(),'1st');
    }
    await page.goto(origin+'/marks-entry.html?classId=2#settingsCreateArea');
    const settings=page.locator('#nativeMarksEntry');
    await settings.locator('#settingsCreateArea').waitFor({state:'visible'});
    assert.equal(await settings.locator('#schoolClass').inputValue(),'2');
    assert.equal(await settings.locator('#term').inputValue(),'1st');
    assert.equal(await settings.locator('#classSaveArea').isVisible(),false);
    for(const [route,ready] of [['attendance.html','work'],['primary-assessment.html','referenceArea']]){
     await page.goto(origin+'/'+route);
     await wait(page,id=>!document.getElementById(id).hidden,ready);
    }
    await page.goto(origin+'/');
    await wait(page,()=>!document.getElementById('verifiedDashboard').hidden);
    console.log('PASS seven native bare academic routes, separate Settings and two compatibility routes reuse verified same-tab school scope');
   }
   if(role!=='school_admin')assert.equal(await page.locator('[data-required-role="school_admin"][aria-disabled="false"]').count(),0);
   assert.equal(await page.locator('[data-required-role="teacher"][aria-disabled="false"]').count(),role==='teacher'?3:0);
   if(role==='teacher'){
    assert.match(await page.locator('.quick-action[href="./marks-entry.html"]').getAttribute('aria-label'),/Assigned Class Draft/);
    const denyTeacherPage=route=>route.abort();
    await page.route('**/teacher-assigned-class.html?schoolId=*',denyTeacherPage);
    const firstPaint=await page.locator('.quick-action[href="./marks-entry.html"]').evaluate(link=>{
     link.click();const root=document.getElementById('nativeTeacherAssignedClass')?.shadowRoot;
     return {mounted:!!root,hidden:root?.getElementById('work').hidden,draftHidden:root?.getElementById('teacherDraftArea').hidden};
    });
    assert.deepEqual(firstPaint,{mounted:true,hidden:true,draftHidden:true});
    const module=page.locator('#nativeTeacherAssignedClass');
    await module.locator('#work').waitFor({state:'visible'});
    assert.equal(new URL(page.url()).pathname,'/');
    assert.equal(await page.locator('#verifiedSidebar').isVisible(),true);
    assert.equal(await module.locator('#schoolId').inputValue(),school.sid);
    assert.equal(await module.locator('#password').inputValue(),'');
    assert.equal(await module.locator('#draftTerm').inputValue(),'1st');
    assert.deepEqual(await module.locator('.teacher-filters select').evaluateAll(nodes=>nodes.map(x=>x.id)),['classId','draftTerm','subjectId']);
    assert.equal(await module.locator('#loadTeacherDraft').textContent(),'Show Students');
    assert.equal(await module.locator('.teacher-secondary[open]').count(),0);
    assert.equal(await module.locator('#loadLegacyMarks').isVisible(),false);
    assert.equal(await module.locator('#saveTeacherDraft').isDisabled(),true);
    assert.equal(await module.locator('#saveTeacherDraft').textContent(),'Save');
    assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
    await page.unroute('**/teacher-assigned-class.html?schoolId=*',denyTeacherPage);
    const teacherOldViewport=page.viewportSize();
    await page.setViewportSize({width:375,height:812});
    try{
     const teacherControl=await module.locator('#classId').evaluate(el=>({height:el.getBoundingClientRect().height,font:parseFloat(getComputedStyle(el).fontSize),right:el.getBoundingClientRect().right,viewport:innerWidth}));
     assert.ok(teacherControl.height>=44,JSON.stringify(teacherControl));assert.ok(teacherControl.font>=16,JSON.stringify(teacherControl));assert.ok(teacherControl.right<=teacherControl.viewport+2,JSON.stringify(teacherControl));
     console.log('PASS teacher mobile 44px touch controls and no iOS font zoom');
    }finally{if(teacherOldViewport)await page.setViewportSize(teacherOldViewport)}
    console.log('PASS native Teacher Marks Entry immediate render with verified duty scope');
    await module.locator('#classId').selectOption('1');
    await module.locator('#draftTerm').selectOption('final');
    await module.locator('#subjectId option[value="math"]').waitFor({state:'attached'});
    await module.locator('#subjectId').selectOption('math');
    await module.locator('#loadTeacherDraft').click();
    const teacherMark=module.locator('#teacherDraftRows input[data-component]').first();
    await teacherMark.waitFor({state:'visible'});
    const teacherEdit=await teacherMark.inputValue()==='1'?'2':'1';
    await teacherMark.fill(teacherEdit);
    page.once('dialog',d=>d.dismiss());
    await module.locator('#draftTerm').selectOption('2nd');
    assert.equal(await module.locator('#draftTerm').inputValue(),'final');
    assert.equal(await teacherMark.inputValue(),teacherEdit);
    page.once('dialog',d=>d.dismiss());
    await module.locator('#loadTeacherDraft').click();
    assert.equal(await teacherMark.inputValue(),teacherEdit);
    page.once('dialog',d=>d.dismiss());
    await page.locator('#moduleWorkspaceHome').click();
    assert.equal(await module.count(),1,'Cancelled Home must preserve unsaved Teacher marks');
    assert.equal(await teacherMark.inputValue(),teacherEdit);
    page.once('dialog',d=>d.accept());
    await page.locator('#moduleWorkspaceHome').click();
    assert.equal(await page.locator('#nativeTeacherAssignedClass').count(),0);
    assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
    assert.equal(await page.locator('#verifiedOverview').isVisible(),true);
   }
   if(role==='school_admin'){
    await page.locator('#manageExamMenu > summary').click();
    // Two quick taps may have membership reads in flight. The second must win,
    // and Home must cancel both without signing the user out.
    const rapidSwitch=await page.evaluate(()=>{
     document.querySelector('#manageExamMenu a[href="./marks-entry.html"]').click();
     document.querySelector('#verifiedSidebar a[href="./school-settings.html"]').click();
     const profileMounted=!!document.getElementById('nativeSchoolProfile');
     document.getElementById('moduleWorkspaceHome').click();
     return profileMounted&&document.getElementById('moduleWorkspace').hidden;
    });
    assert.equal(rapidSwitch,true);
    const denyMarksPage=route=>route.abort();
    await page.route('**/marks-entry.html?schoolId=*',denyMarksPage);
    const firstPaint=await page.locator('#manageExamMenu a[href="./marks-entry.html"]').evaluate(link=>{
     link.click();const root=document.getElementById('nativeMarksEntry')?.shadowRoot;
     return {mounted:!!root,hidden:root?.getElementById('work').hidden,saveDisabled:root?.getElementById('save').disabled};
    });
    assert.deepEqual(firstPaint,{mounted:true,hidden:true,saveDisabled:true});
    const marks=page.locator('#nativeMarksEntry');
    const module=page.frameLocator('#moduleWorkspaceFrame');
    await marks.locator('#work').waitFor({state:'visible'});
    assert.equal(await marks.locator('#term').inputValue(),'1st');
    assert.equal(await marks.locator('#schoolClass').inputValue(),'1');
    assert.equal(await marks.locator('#loadClassMarks').textContent(),'Show Students');
    assert.equal(await marks.locator('#v46AllSubjectsMode').getAttribute('aria-pressed'),'true');
    assert.equal(await marks.locator('#classSaveArea').isVisible(),false);
    assert.equal(await marks.locator('#v46GridLoad').isVisible(),true);
    assert.equal(await marks.locator('#v46GridSave').textContent(),'Save');
    assert.equal(await marks.locator('#v46GridSample').isVisible(),true);
    assert.equal(await marks.locator('#v46GridSample').isDisabled(),true);
    assert.equal(await marks.locator('#v46GridSample').textContent(),'Sample Download');
    assert.equal(await marks.locator('#v46GridExport').isVisible(),true);
    assert.equal(await marks.locator('#v46GridFile').isVisible(),true);
    assert.equal(await marks.locator('.marks-filters label:visible').count(),2);
    assert.equal(await marks.locator('#saveClassDraft').textContent(),'Save');
    await marks.locator('#v46SingleSubjectMode').click();
    assert.equal(await marks.locator('#classSaveArea').isVisible(),true);
    assert.equal(await marks.locator('#loadClassMarks').isVisible(),true);
    assert.equal(await marks.locator('#v46GridLoad').isVisible(),false);
    await marks.locator('#v46AllSubjectsMode').click();
    assert.equal(await marks.locator('#classSaveArea').isVisible(),false);
    await marks.locator('#schoolClass').selectOption('11');
    assert.equal(await marks.locator('#v46AllSubjectsMode').isDisabled(),true);
    assert.equal(await marks.locator('#classSaveArea').isVisible(),true);
    assert.equal(await marks.locator('#v46GridLoad').isVisible(),false);
    await marks.locator('#schoolClass').selectOption('1');
    assert.equal(await marks.locator('#v46AllSubjectsMode').isDisabled(),false);
    assert.equal(await marks.locator('#v46GridLoad').isVisible(),true);
    assert.equal(await marks.locator('#settingsCreateArea').isVisible(),false);
    assert.equal(await marks.locator('#academicWorkspaceTitle').textContent(),'Marks Entry');
    assert.equal(await marks.locator('#nativeAcademicPresentation').count(),1);
    assert.equal(await marks.locator('#v46GridSave').getAttribute('data-native-save'),'');
    assert.equal(await marks.locator('#inactiveAcademicControls').isVisible(),false);
    assert.equal(await marks.locator('#inactiveAcademicControls').getAttribute('inert'),'');
    assert.equal(await marks.locator('#theory').isVisible(),false);
    assert.equal(await marks.locator('#saveClassDraft').isDisabled(),true);
    assert.equal(await marks.locator('#saveClassMarks').isDisabled(),true);
    assert.equal(await marks.locator('#password').isVisible(),false);

    assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
    await page.unroute('**/marks-entry.html?schoolId=*',denyMarksPage);
    console.log('PASS native Admin Marks Entry immediate render with raw save disabled');
    assert.equal(await page.locator('#verifiedSidebar').isVisible(),true);
    assert.equal(new URL(page.url()).pathname,'/');
    assert.equal(await marks.locator('#schoolId').inputValue(),school.sid);
    assert.equal(await marks.locator('#password').inputValue(),'');
    await marks.locator('main > h1').waitFor({state:'hidden'});
    assert.equal(await marks.locator('main > .warn').isVisible(),true,'Release warning must remain visible');
    // Exercise the original grid inside the authenticated native workspace.
    // Both schools have their own synthetic Grade 1 final Mathematics scope.
    const gridDraftRef=db.doc('schools/'+school.sid+'/class_mark_drafts/1_math_final');
    const gridBefore=(await gridDraftRef.get()).data();
    await marks.locator('#term').selectOption('final');
    await marks.locator('#v46GridLoad').click();
    const grid=marks.locator('#v46GridBody');
    await grid.locator('[data-grid-row]').first().waitFor({state:'visible'});
    assert.match(await grid.locator('thead').textContent(),/Mathematics/);
    assert.match(await grid.locator('[data-grid-row]').first().textContent(),new RegExp(school.student));
    await marks.locator('#v46GridSearch').fill('no-such-synthetic-name');
    assert.equal(await grid.locator('[data-grid-row]:visible').count(),0);
    await marks.locator('#v46GridSearch').fill(school.student);
    assert.equal(await grid.locator('[data-grid-row]:visible').count(),1);
    await marks.locator('#v46GridSearch').fill('');
    const gridScore=grid.locator('input[data-grid-key="obtained"]').first();
    const edited=await gridScore.inputValue()==='7'?'8':'7';
    await gridScore.fill(edited);
    page.once('dialog',d=>d.dismiss());
    await page.locator('#moduleWorkspaceHome').click();
    assert.equal(await marks.count(),1,'Cancelled Home must retain the unsaved marks workspace');
    assert.equal(await gridScore.inputValue(),edited);
    assert.equal(await marks.locator('#v46GridSave').textContent(),gridBefore?.revision>0?'Update':'Save');
    page.once('dialog',d=>d.dismiss());
    await page.locator('#verifiedSidebar a[href="./school-settings.html"]:not([data-required-role])').click();
    assert.equal(await marks.count(),1,'Cancelled menu switch must retain unsaved marks');
    assert.equal(await gridScore.inputValue(),edited);
    assert.deepEqual((await gridDraftRef.get()).data(),gridBefore,'Navigation must not save unsaved marks');
    page.once('dialog',d=>d.dismiss());
    await marks.locator('#term').selectOption('1st');
    assert.equal(await marks.locator('#term').inputValue(),'final');
    assert.equal(await gridScore.inputValue(),edited);
    page.once('dialog',d=>d.accept());
    await marks.locator('#term').selectOption('1st');
    assert.equal(await marks.locator('#term').inputValue(),'1st');
    assert.equal(await grid.locator('[data-grid-row]').count(),0);
    assert.deepEqual((await gridDraftRef.get()).data(),gridBefore,'Unsaved grid edits must not persist');
    console.log('PASS original V46 grid real browser load, displayed-name search, unsaved scope cancellation and tenant-local no-write: '+school.sid);
    // Test actual private Draft save and reload through the new grid, not the old editor.
    const officialKey=sha(JSON.stringify(['1','math','final']));
    const officialRef=db.doc('schools/'+school.sid+'/official_marks_pointers/'+officialKey);
    const officialBefore=(await officialRef.get()).data();
    const foreignSid=schools.find(s=>s.sid!==school.sid).sid;
    const foreignRef=db.doc('schools/'+foreignSid+'/class_mark_drafts/1_math_final');
    const foreignBefore=(await foreignRef.get()).data();
    const gridReviewRef=db.doc('schools/'+school.sid+'/class_mark_draft_reviews/1_math_final/revisions/r'+((gridBefore?.revision??0)+1));
    const gridReviewBefore=(await gridReviewRef.get()).data();
    try{
     await marks.locator('#term').selectOption('final');
     await marks.locator('#v46SingleSubjectMode').click();
     await marks.locator('#subjectId option[value="math"]').waitFor({state:'attached'});
     await marks.locator('#subjectId').selectOption('math');
     await marks.locator('#loadClassMarks').click();
     const singleMark=marks.locator('#classMarkRows input[data-field]').first();
     await singleMark.waitFor({state:'visible'});
     const singleEdit=await singleMark.inputValue()==='1'?'2':'1';
     await singleMark.fill(singleEdit);
     page.once('dialog',d=>d.dismiss());
     await marks.locator('#term').selectOption('2nd');
     assert.equal(await marks.locator('#term').inputValue(),'final');
     assert.equal(await singleMark.inputValue(),singleEdit);
     page.once('dialog',d=>d.dismiss());
     await marks.locator('#loadClassMarks').click();
     assert.equal(await singleMark.inputValue(),singleEdit);
     page.once('dialog',d=>d.accept());
     await marks.locator('#loadClassMarks').click();
     await singleMark.waitFor({state:'visible'});
     await marks.locator('#v46AllSubjectsMode').click();
     await marks.locator('#v46GridLoad').click();
     await grid.locator('[data-grid-row]').first().waitFor({state:'visible'});
     const count=grid.locator('input[data-grid-key="count"]').first();
     // Exercise the original grid's real Excel and clipboard actions with synthetic data only.
     assert.equal(await marks.locator('#v46GridSample').isVisible(),true);
     const [sampleDownload]=await Promise.all([page.waitForEvent('download'),marks.locator('#v46GridSample').click()]);
     assert.match(sampleDownload.suggestedFilename(),/Sample\.xlsx$/);
     await count.fill('5');
     await gridScore.fill('9');
     const [marksDownload]=await Promise.all([page.waitForEvent('download'),marks.locator('#v46GridExport').click()]);
     assert.match(marksDownload.suggestedFilename(),/Marks\.xlsx$/);
     const downloadedFile=await marksDownload.path();
     assert.ok(downloadedFile);
     await gridScore.fill('10');
     page.once('dialog',d=>d.accept());
     await marks.locator('#v46GridFile').setInputFiles({name:marksDownload.suggestedFilename(),mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:await readFile(downloadedFile)});
     await marks.locator('#v46GridStatus').filter({hasText:'फाराममा भरिए'}).waitFor({state:'visible'});
     assert.equal(await gridScore.inputValue(),'9');
     await count.evaluate(input=>{
      const data=new DataTransfer();data.setData('text/plain','5\t11');
      input.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,composed:true,cancelable:true,clipboardData:data}));
     });
     assert.equal(await gridScore.inputValue(),'11');
     assert.deepEqual((await gridDraftRef.get()).data(),gridBefore,'Excel and clipboard must not save marks');
     await count.fill('5');
     await gridScore.fill('');
     await marks.locator('#v46GridSave').click();
     assert.deepEqual((await gridDraftRef.get()).data(),gridBefore,'Incomplete grid must not save');
     // Keep a different but numerically identical spelling in the grid
     // after Save; Review must not require a reload just for normalization.
     await gridScore.fill(edited+'.0');
     assert.equal(await gridScore.inputValue(),edited+'.0');
     page.once('dialog',d=>d.accept());
     await marks.locator('#v46GridSave').click();
     await marks.locator('#v46GridStatus').filter({hasText:'सुरक्षित भयो'}).waitFor({state:'visible'});
     const persisted=(await gridDraftRef.get()).data();
     assert.equal(persisted.revision,(gridBefore?.revision??0)+1);
     assert.equal(await marks.locator('#v46GridSave').textContent(),'Update');
     assert.equal(persisted.entries[0].values.got,Number(edited));
     const savedShortcut=marks.locator('#v46GridSavedActions button[aria-pressed="true"]');
     await savedShortcut.waitFor({state:'visible'});
     assert.match(await savedShortcut.textContent(),new RegExp('Revision '+persisted.revision+'
     assert.equal(await marks.locator('#v46GridReview').isEnabled(),true);
     page.once('dialog',d=>d.dismiss());
     await marks.locator('#v46GridReview').click();
     await marks.locator('#v46GridReviewStatus').filter({hasText:'निजी समीक्षा रद्द भयो'}).waitFor({state:'visible'});
     assert.deepEqual((await gridReviewRef.get()).data(),gridReviewBefore,'Normalized review cancel must not write');
     console.log('PASS immediate saved decimal spelling review without reload: '+school.sid);
     await marks.locator('#v46GridLoad').click();
     await gridScore.waitFor({state:'visible'});
     assert.equal(await gridScore.inputValue(),edited);
     assert.equal(await marks.locator('#v46GridSave').textContent(),'Update');
     const reviewButton=marks.locator('#v46GridReview');
     assert.equal(await reviewButton.isEnabled(),true);
     await gridScore.fill(edited==='7'?'8':'7');
     assert.equal(await reviewButton.isDisabled(),true);
     page.once('dialog',d=>d.accept());
     await marks.locator('#v46GridLoad').click();
     await gridScore.waitFor({state:'visible'});
     assert.equal(await gridScore.inputValue(),edited);
     page.once('dialog',d=>d.dismiss());
     await reviewButton.click();
     await marks.locator('#v46GridReviewStatus').filter({hasText:'निजी समीक्षा रद्द भयो'}).waitFor({state:'visible'});
     assert.deepEqual((await gridReviewRef.get()).data(),gridReviewBefore);
     page.once('dialog',d=>d.accept());
     await reviewButton.click();
     await marks.locator('#v46GridReviewStatus').filter({hasText:'निजी समीक्षा पुष्टि भयो'}).waitFor({state:'visible'});
     const reviewed=(await gridReviewRef.get()).data();
     assert.equal(reviewed.draft.revision,persisted.revision);
     assert.deepEqual(reviewed.draft,persisted);
     assert.deepEqual((await gridDraftRef.get()).data(),persisted);
     console.log('PASS grid saved subject private review, dirty/cancel guards, exact revision and no official write: '+school.sid);
     // Edit the already saved scope and commit a second revision at the same path.
     const corrected=edited==='7'?'8':'7';
     await gridScore.fill(corrected);
     assert.equal(await marks.locator('#v46GridSave').textContent(),'Update');
     page.once('dialog',d=>d.accept());
     await marks.locator('#v46GridSave').click();
     await marks.locator('#v46GridStatus').filter({hasText:'Draft Revision '+(persisted.revision+1)+' सुरक्षित भयो'}).waitFor({state:'visible'});
     const correctedDraft=(await gridDraftRef.get()).data();
     assert.equal(correctedDraft.revision,persisted.revision+1);
     assert.equal(correctedDraft.entries.length,persisted.entries.length);
     assert.equal(correctedDraft.entries[0].values.got,Number(corrected));
     assert.deepEqual((await gridReviewRef.get()).data(),reviewed,'Prior review must remain tied to original revision');
     await marks.locator('#v46GridLoad').click();
     await gridScore.waitFor({state:'visible'});
     assert.equal(await gridScore.inputValue(),corrected);
     console.log('PASS repeated Update writes same subject draft and reloads corrected marks: '+school.sid);
     assert.deepEqual((await officialRef.get()).data(),officialBefore);
     assert.deepEqual((await foreignRef.get()).data(),foreignBefore);
     await marks.locator('#term').selectOption('1st');
     console.log('PASS original grid complete-subject Draft save, reload, revision and no official or foreign change: '+school.sid);
    }finally{
     // Restore synthetic fixture so the independent report tests see their original state.
     if(gridBefore)await gridDraftRef.set(gridBefore);else await gridDraftRef.delete();
     if(gridReviewBefore)await gridReviewRef.set(gridReviewBefore);else await gridReviewRef.delete();
    }
    const tabsBefore=page.context().pages().length;
    const nestedExam=marks.locator('main > p > a[href="./exams.html"]');
    await nestedExam.evaluate(a=>a.target='_blank');
    const examPattern='**/exams.html?schoolId=*',rejectExam=route=>route.abort();
    await page.route(examPattern,rejectExam);
    try{
     const immediately=await nestedExam.evaluate(link=>{
      link.click();const root=document.getElementById('nativeExams')?.shadowRoot;
      return {mounted:!!root,hidden:root?.getElementById('work').hidden,disabled:root?.getElementById('create').disabled,terms:root?.getElementById('terms').children.length};
     });
     assert.deepEqual(immediately,{mounted:true,hidden:true,disabled:true,terms:0});
     const exams=page.locator('#nativeExams');
     await exams.locator('#work').waitFor({state:'visible'});
     await exams.locator('#message').filter({hasText:'परीक्षा अवधि:'}).waitFor({state:'visible'});
     assert.equal(await exams.locator('#create').isDisabled(),false);
     assert.equal(await exams.locator('#schoolId').inputValue(),school.sid);
     assert.equal(await page.locator('#nativeMarksEntry').count(),0);
     assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
     assert.equal(await page.locator('#manageExamMenu a[href="./exams.html"]').getAttribute('aria-current'),'page');
     assert.equal(page.context().pages().length,tabsBefore,'Internal school topic must never open another tab');
     assert.equal(new URL(page.url()).pathname,'/');
     console.log('PASS native Examination Management with fresh verified terms and Admin control');
    }finally{await page.unroute(examPattern,rejectExam)}
    await page.locator('#moduleWorkspaceHome').click();
    assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
    assert.equal(await page.locator('#verifiedOverview').isVisible(),true);
    // School Profile now renders directly in the dashboard, even if its
    // standalone HTML is unavailable. No unauthorized profile data is painted.
    const profilePattern='**/school-settings.html?schoolId=*';
    const rejectProfile=route=>route.abort();
    await page.route(profilePattern,rejectProfile);
    try{
     const immediately=await page.locator('#verifiedSidebar').getByRole('link',{name:'School Profile',exact:true}).evaluate(link=>{
      link.click();const root=document.getElementById('nativeSchoolProfile')?.shadowRoot;
      return {mounted:!!root,hidden:root?.getElementById('settings').hidden,disabled:root?.getElementById('saveProfile').disabled,name:root?.getElementById('name').textContent};
     });
     assert.deepEqual(immediately,{mounted:true,hidden:true,disabled:true,name:''});
     const profile=page.locator('#nativeSchoolProfile');
     await profile.locator('#settings').waitFor({state:'visible'});
     assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
     await profile.locator('#password').waitFor({state:'hidden'});
     assert.equal(await profile.locator('#saveProfile').isVisible(),true);
     assert.equal(await profile.locator('#iemis').textContent(),school.sid);
     assert.equal(await page.locator('#verifiedSidebar').isVisible(),true);
     console.log('PASS native School Profile immediately mounted with verified school data and admin controls');
    }finally{await page.unroute(profilePattern,rejectProfile)}
    await page.setViewportSize({width:390,height:844});
    assert.equal(await page.locator('#moduleWorkspaceMenu').isVisible(),true);
    assert.equal(new URL(page.url()).pathname,'/');
    assert.equal(await page.locator('#verifiedSidebar').isVisible(),true);
    await page.locator('#moduleWorkspaceMenu').click();
    assert.equal(await page.locator('#verifiedSidebar').isVisible(),true);
    assert.equal(await page.locator('#schoolModuleNavigation').isVisible(),true);
    assert.equal(await page.locator('#mobileMenuToggle').getAttribute('aria-expanded'),'true');
    if(!await page.locator('#studentRecordMenu').evaluate(el=>el.open))await page.locator('#studentRecordMenu > summary').click();
    const studentPattern='**/students.html?schoolId=*',rejectStudent=route=>route.abort();
    await page.route(studentPattern,rejectStudent);
    try{
     const immediately=await page.locator('#studentRecordMenu a[href="./students.html"]').evaluate(link=>{
      link.click();const root=document.getElementById('nativeStudents')?.shadowRoot;
      return {mounted:!!root,hidden:root?.getElementById('recordsArea').hidden,createHidden:root?.getElementById('createArea').hidden,rows:root?.getElementById('students').children.length};
     });
     assert.deepEqual(immediately,{mounted:true,hidden:true,createHidden:true,rows:0});
     const studentView=page.locator('#nativeStudents');
     assert.equal(await page.locator('#nativeSchoolProfile').count(),0);
     assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
     await studentView.locator('#recordsArea').waitFor({state:'visible'});
     await studentView.locator('#password').waitFor({state:'hidden'});
     await studentView.locator('#studentClassFilter').selectOption('all');
     await studentView.locator('#students tr').first().waitFor({state:'visible'});
     assert.equal(await studentView.locator('#schoolId').inputValue(),school.sid);
     assert.equal(await studentView.locator('#createArea').isVisible(),false);
     assert.equal(await studentView.locator('#editArea').isVisible(),false);
     assert.equal(await studentView.locator('#importArea').isVisible(),false);
     await studentView.locator('#addStudentAction').click();
     assert.equal(await studentView.locator('#createArea').isVisible(),true);
     assert.equal(await studentView.locator('#recordsArea').isVisible(),false);
     assert.equal(await studentView.locator('#importArea').isVisible(),false);
     await studentView.locator('#createArea .student-back').click();
     await studentView.locator('#studentExcelAction').click();
     assert.equal(await studentView.locator('#importArea').isVisible(),true);
     assert.equal(await studentView.locator('#createArea').isVisible(),false);
     assert.equal(await studentView.locator('#recordsArea').isVisible(),false);
     await studentView.locator('#importArea .student-back').click();
     assert.ok(await studentView.locator('#recordsArea').evaluate(el=>Boolean(el.compareDocumentPosition(el.getRootNode().getElementById('createArea'))&Node.DOCUMENT_POSITION_FOLLOWING)));
     assert.equal(await studentView.locator('#recordsArea .student-list-actions button').count(),3);
     const actionGeometry=await studentView.locator('#recordsArea .student-list-actions').evaluate(el=>{
      const style=getComputedStyle(el),buttons=[...el.querySelectorAll('button')].filter(b=>!b.hidden),rects=buttons.map(b=>{const r=b.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,h:r.height}});
      return {gap:style.columnGap,rowGap:style.rowGap,rects};
     });
     assert.equal(actionGeometry.gap,'8px');assert.equal(actionGeometry.rowGap,'8px');
     assert.ok(actionGeometry.rects.every(r=>r.h>=44),JSON.stringify(actionGeometry));
     for(let i=1;i<actionGeometry.rects.length;i++){
      const a=actionGeometry.rects[i-1],b=actionGeometry.rects[i];
      if(Math.abs(a.y-b.y)<2)assert.ok(b.x-a.right>=7,JSON.stringify(actionGeometry));
      else assert.ok(b.y-a.bottom>=7,JSON.stringify(actionGeometry));
     }
     console.log('PASS academic action spacing: mobile student toolbar 8px gaps and minimum 44px controls');

     assert.equal(await studentView.locator('#addStudentAction').isVisible(),true);
     await studentView.locator('#students tr').first().getByRole('button',{name:'Delete review',exact:true}).click();
     assert.match(await studentView.locator('#protectedRecordReview').textContent(),/कुनै अभिलेख परिवर्तन वा मेटाइएको छैन/);
     assert.match(await studentView.locator('#protectedRecordReview').textContent(),/स्थायी रूपमा मेटिनेछन्/);
     assert.match(await studentView.locator('#protectedRecordReview').textContent(),/स्थायी Delete अहिले सक्रिय छैन/);
     const review=studentView.locator('#protectedRecordReview');
     assert.equal(await review.getByRole('button',{name:'Cancel',exact:true}).count(),1);
     let reviewCalls=0;
     const reviewRoute='**/api/v47/delete/review';
     const mockReview=async route=>{
      reviewCalls++;const req=route.request(),body=req.postDataJSON();
      assert.equal(req.method(),'POST');assert.equal(body.schoolId,school.sid);assert.equal(body.kind,'student');
      await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({result:{format:'smss-v47-delete-review-v1',schoolId:body.schoolId,kind:body.kind,targetId:body.targetId,counts:{student_record:1,individual_record_review:2},candidateCounts:{delete:3,replace:0},blockers:[{type:'production_delete_not_enabled'}],inventoryComplete:false,writeAuthorized:false,permanentDeletion:true}})});
     };
     await page.route(reviewRoute,mockReview);
     try{
      await review.getByRole('button',{name:'Cancel',exact:true}).click();
      assert.equal(await review.count(),0);assert.equal(reviewCalls,0);
      await studentView.locator('#students tr').first().getByRole('button',{name:'Delete review',exact:true}).click();
      await review.getByRole('button',{name:'Check related records',exact:true}).click();
      await review.getByRole('status').filter({hasText:'मेटाउने प्रस्ताव: 3'}).waitFor({state:'visible'});
      assert.equal(reviewCalls,1);
      assert.match(await review.getByRole('status').textContent(),/वास्तविक स्थायी Delete सक्रिय छैन/);
      await review.getByRole('button',{name:'Cancel',exact:true}).click();
      assert.equal(await review.count(),0);
     }finally{await page.unroute(reviewRoute,mockReview);}

     const mobileList=await studentView.locator('#students').evaluate(body=>{
      const table=body.closest('table'),wrapper=table.parentElement;
      wrapper.scrollLeft=0;wrapper.scrollLeft=wrapper.scrollWidth;
      return {tableWidth:table.getBoundingClientRect().width,wrapperWidth:wrapper.clientWidth,scrollWidth:wrapper.scrollWidth,scrollLeft:wrapper.scrollLeft,pageWidth:document.documentElement.scrollWidth,viewport:innerWidth};
     });
     assert.ok(mobileList.tableWidth>=680,JSON.stringify(mobileList));assert.ok(mobileList.scrollWidth>mobileList.wrapperWidth,JSON.stringify(mobileList));assert.ok(mobileList.scrollLeft>0,JSON.stringify(mobileList));assert.ok(mobileList.pageWidth<=mobileList.viewport+2,JSON.stringify(mobileList));
     console.log('PASS V46-style student table mobile local scrolling');
     console.log('PASS native Student Information on mobile, no standalone page request, records and Admin controls gated');
    }finally{await page.unroute(studentPattern,rejectStudent)}
    assert.equal(new URL(page.url()).pathname,'/');
    assert.equal(page.context().pages().length,tabsBefore);
    assert.equal(await page.locator('#mobileMenuToggle').getAttribute('aria-expanded'),'false');
    assert.equal(await page.locator('#schoolModuleNavigation').isVisible(),false);
    assert.equal(await page.locator('#verifiedSidebar').isVisible(),true);
    assert.match(await page.locator('#moduleWorkspaceTitle').textContent(),/Student Information/);
    await page.setViewportSize({width:1280,height:800});
    assert.equal(await page.locator('#schoolModuleNavigation').isVisible(),true);
    console.log('PASS verified school workspace grows and shrinks in the same dashboard, mobile menu reachable');
    console.log('PASS nested Exam link stays in same tab, duplicate standalone heading hidden and mobile menu switches directly to Student Information');
    // Reports previously had no auto-connect on a dashboard-selected school.
    await page.locator('#reportsMenu > summary').click();
    // Block the standalone Reports page: native rendering must not request it.
    const blockedReportPage=origin+'/report-preview.html*';
    const rejectReportPage=route=>route.abort();
    await page.route(blockedReportPage,rejectReportPage);
    try{
     const immediately=await page.locator('#reportsMenu a[href="./report-preview.html"]').evaluate(link=>{
      link.click();
      const root=document.getElementById('nativeReportView')?.shadowRoot;
      return {rendered:!!root,reportHidden:root?.getElementById('report').hidden,actionDisabled:root?.getElementById('summaryRun').disabled,counts:root?.getElementById('counts').children.length};
     });
     assert.deepEqual(immediately,{rendered:true,reportHidden:true,actionDisabled:true,counts:0},'Native screen renders synchronously but does not expose unverified data');
     const native=page.locator('#nativeReportView');
     await native.waitFor({state:'visible'});
     assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0,'Reports must render in the dashboard document');
     await native.locator('#report').waitFor({state:'visible'});
     await native.locator('#password').waitFor({state:'hidden'});
     assert.equal(new URL(page.url()).pathname,'/');
     assert.match(await native.locator('#school').textContent(),new RegExp(school.sid));
     await wait(page,()=>{const d=document.getElementById('nativeReportView')?.shadowRoot;return d&&!d.getElementById('summaryRun').disabled});
     assert.equal(await native.locator('#counts tr').count(),5);
     console.log('PASS Reports native V46-style main-document rendering, no iframe or report page request, verified school controls ready');
    }finally{await page.unroute(blockedReportPage,rejectReportPage)}

    await page.locator('#moduleWorkspaceHome').click();
    assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
    assert.equal(await page.locator('#nativeReportView').count(),0,'Native report removed on Home');
    assert.equal(await page.locator('#verifiedOverview').isVisible(),true);
    const questionLink=page.locator('#manageExamMenu a[href="./question-paper.html"]');
    if(!await questionLink.evaluate(el=>el.closest('details').open))await page.locator('#manageExamMenu > summary').click();
    const routePattern='**/question-paper.html?schoolId=*',denyQuestion=route=>route.abort();
    await page.route(routePattern,denyQuestion);
    try{
     const paint=await questionLink.evaluate(link=>{
      link.click();const root=document.getElementById('nativeQuestionPaper')?.shadowRoot;
      return {mounted:!!root,hidden:root?.getElementById('resourceArea').hidden,printDisabled:root?.getElementById('printPractice').disabled};
     });
     assert.deepEqual(paint,{mounted:true,hidden:true,printDisabled:true});
     const question=page.locator('#nativeQuestionPaper');
     await question.locator('#resourceArea').waitFor({state:'visible'});
     await question.locator('#grade9GridLibrary details').first().waitFor({state:'visible'});
     assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
     assert.equal(await question.locator('#password').isVisible(),false);
     assert.equal(await question.locator('#schoolId').inputValue(),school.sid);
     assert.match(await question.locator('main > .warn').textContent(),/NOT OFFICIAL QUESTION PAPER GENERATION/);
     await page.setViewportSize({width:390,height:844});
     assert.equal(await question.locator('#resourceArea').isVisible(),true);
     await page.setViewportSize({width:1280,height:800});
     await page.locator('#moduleWorkspaceHome').click();
     assert.equal(await question.count(),0);
     console.log('PASS native Question Paper immediate shell, verified resources and mobile');
    }finally{await page.unroute(routePattern,denyQuestion)}
    // Users & Roles mounts immediately, but no privileged fields before live verification.
    const adminPattern='**/school-admin.html?schoolId=*',denyAdmin=route=>route.abort();
    await page.route(adminPattern,denyAdmin);
    try{
     const link=page.locator('#verifiedSidebar a[href="./school-admin.html"]').first();
     const paint=await link.evaluate(el=>{el.click();const root=document.getElementById('nativeSchoolAdmin')?.shadowRoot;return {mounted:!!root,hidden:root?.getElementById('schoolArea').hidden,loginHidden:root?.getElementById('connect').closest('section').hidden}});
     assert.deepEqual(paint,{mounted:true,hidden:true,loginHidden:true});
     const view=page.locator('#nativeSchoolAdmin');
     await view.locator('#schoolArea').waitFor({state:'visible'});
     await view.locator('#members tr').first().waitFor({state:'visible'});
     const adminOldViewport=page.viewportSize();
     await page.setViewportSize({width:375,height:812});
     try{
      const memberLayout=await view.locator('#members').evaluate(body=>{
       const table=body.closest('table'),wrap=table.parentElement;wrap.scrollLeft=0;wrap.scrollLeft=wrap.scrollWidth;
       return {tableWidth:table.getBoundingClientRect().width,width:wrap.clientWidth,scrollWidth:wrap.scrollWidth,scrollLeft:wrap.scrollLeft,pageWidth:document.documentElement.scrollWidth,viewport:innerWidth};
      });
      assert.ok(memberLayout.tableWidth>=680,JSON.stringify(memberLayout));assert.ok(memberLayout.scrollWidth>memberLayout.width,JSON.stringify(memberLayout));assert.ok(memberLayout.scrollLeft>0,JSON.stringify(memberLayout));assert.ok(memberLayout.pageWidth<=memberLayout.viewport+2,JSON.stringify(memberLayout));
      console.log('PASS V46-style school member list local mobile scrolling');
     }finally{if(adminOldViewport)await page.setViewportSize(adminOldViewport)}
     assert.match(await view.locator('#schoolTitle').textContent(),new RegExp(school.sid));
     assert.match(await view.locator('#members').textContent(),new RegExp(school.accounts[0][0]));
     assert.doesNotMatch(await view.locator('#members').textContent(),new RegExp(schools.find(other=>other.sid!==school.sid).accounts[0][0]));
     assert.equal(await view.locator('#connect').isVisible(),false);
     assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
     await page.setViewportSize({width:390,height:844});
     assert.equal(await view.locator('#schoolArea').isVisible(),true);
     assert.equal(await view.locator('#teacherBatchFile').isVisible(),false);
     await view.locator('button[aria-controls="teacherBatch"]').click();
     assert.equal(await view.locator('#teacherBatchFile').isVisible(),true);
     await page.setViewportSize({width:1280,height:800});
     await page.locator('#moduleWorkspaceHome').click();
     assert.equal(await view.count(),0);
     console.log('PASS native Users & Roles school scope, verified member list, no duplicate login and mobile');
    }finally{await page.unroute(adminPattern,denyAdmin)}
    console.log('PASS Admin Marks Entry, School Profile and read-only Question Paper Resources in persistent dashboard, duplicate login hidden and Home clears child');
   }
   if(role==='school_admin'||role==='viewer'){
    const pattern='**/school-archive.html?schoolId=*',deny=route=>route.abort();
    await page.route(pattern,deny);
    try{
     const link=page.locator('#verifiedSidebar a[href="./school-archive.html"]').first();
     const paint=await link.evaluate(el=>{el.click();const root=document.getElementById('nativeSchoolArchive')?.shadowRoot;return {mounted:!!root,certHidden:root?.getElementById('certificates').hidden,galleryHidden:root?.getElementById('gallery').hidden,refreshDisabled:root?.getElementById('refresh').disabled}});
     assert.deepEqual(paint,{mounted:true,certHidden:true,galleryHidden:true,refreshDisabled:true});
     const view=page.locator('#nativeSchoolArchive');
     await view.locator('#certificates').waitFor({state:'visible'});
     assert.equal(await view.locator('#gallery').isVisible(),false);
     assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
     assert.equal(await view.locator('#rows tr').count(),1);
     assert.match(await view.locator('#rows').textContent(),new RegExp('TEST/'+school.sid));
     assert.equal(await view.locator('#photos img').count(),0);
     await view.locator('#rows button').click();
     await view.locator('#printArea').waitFor({state:'visible'});
     assert.match(await view.locator('#certificatePrint').textContent(),/ARCHIVED RECORD COPY/);
     assert.equal(await view.locator('.archive-watermarks span').count(),36);
     assert.equal(await view.locator('.archive-logo').count(),1);
     assert.equal(await view.locator('.archive-logo-watermark').count(),1);
     assert.equal(await view.locator('.archive-logo').getAttribute('src'),await view.locator('.archive-logo-watermark').getAttribute('src'));
     assert.equal(await view.locator('.archive-ornament').count(),1);
     assert.equal(await view.locator('.archive-watermarks span').first().textContent(),school.name);
     assert.equal(await view.locator('.archive-watermarks span').first().evaluate(el=>getComputedStyle(el).transform),'none');
     assert.equal(await view.locator('#certificatePrint').evaluate(el=>el.classList.contains('archive-landscape')),true);
     await page.evaluate(()=>{window.__archivePrint=null;window.print=()=>{window.__archivePrint={text:document.getElementById('nativeArchivePrint')?.textContent,isolated:document.body.classList.contains('native-archive-printing')}}});
     await view.locator('#print').click();await wait(page,()=>!!window.__archivePrint);
     const archivePrint=await page.evaluate(()=>window.__archivePrint);
     assert.equal(archivePrint.isolated,true);
     assert.match(archivePrint.text,new RegExp('TEST/'+school.sid));
     assert.match(archivePrint.text,/ARCHIVED RECORD COPY/);
     assert.equal(await page.locator('#nativeArchivePrint').count(),0);
     assert.equal(await page.locator('body').evaluate(el=>el.classList.contains('native-archive-printing')),false);
     await view.locator('#closePrint').click();
     assert.equal(await view.locator('#printArea').isVisible(),false);
     await page.setViewportSize({width:390,height:844});
     assert.equal(await view.locator('#certificates').isVisible(),true);
     assert.equal(await view.locator('#gallery').isVisible(),false);
     await page.setViewportSize({width:1280,height:800});
     await page.locator('#moduleWorkspaceHome').click();
     assert.equal(await view.count(),0);
     await page.locator('#verifiedSidebar a[href="./school-archive.html#gallery"]').first().evaluate(el=>el.click());
     await view.locator('#gallery').waitFor({state:'visible'});
     assert.equal(await view.locator('#certificates').isVisible(),false);
     assert.equal(await view.locator('#photos img').count(),1);
     assert.equal(await view.locator('#rows button').count(),0);
     assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
     await page.locator('#moduleWorkspaceHome').click();
     assert.equal(await view.count(),0);
     console.log('PASS native Certificates and Gallery verified role, mobile and cleanup: '+role);
    }finally{await page.unroute(pattern,deny)}
   }
   if(role==='school_admin'||role==='viewer'){
    const pattern='**/attendance.html?schoolId=*',deny=route=>route.abort();
    await page.route(pattern,deny);
    try{
     const paint=await page.locator('.quick-action[href="./attendance.html"]').evaluate(link=>{
      link.click();const root=document.getElementById('nativeAttendance')?.shadowRoot;
      return {mounted:!!root,hidden:root?.getElementById('work').hidden,writeHidden:root?.getElementById('writeArea').hidden,rows:root?.getElementById('rows').children.length};
     });
     assert.deepEqual(paint,{mounted:true,hidden:true,writeHidden:true,rows:0});
     const view=page.locator('#nativeAttendance');
     await view.locator('#work').waitFor({state:'visible'});
     await view.locator('#message').filter({hasText:'कक्षा र मितिअनुसार हाजिरी लोड भयो'}).waitFor({state:'visible'});
     assert.equal(await view.locator('#writeArea').isVisible(),role==='school_admin');
     assert.equal(await view.locator('#bulkArea').isVisible(),role==='school_admin');
     assert.ok(await view.locator('#rosterCount').evaluate(el=>Boolean(el.compareDocumentPosition(el.getRootNode().getElementById('writeArea'))&Node.DOCUMENT_POSITION_FOLLOWING)));
     assert.equal(await view.locator('.attendance-bs-controls #attendanceBsApply').isVisible(),true);
     assert.equal(await view.locator('#schoolId').inputValue(),school.sid);
     assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
     assert.equal(await view.locator('#attendanceModeDaily').getAttribute('aria-pressed'),'true');
     assert.equal(await view.locator('#subjectAttendancePanel').isVisible(),false);
     await view.locator('#attendanceModeHistory').click();
     assert.equal(await view.locator('#dailyAttendanceArea').isVisible(),false);
     assert.equal(await view.locator('#legacyAttendance').isVisible(),true);
     // Synthetic V46 batch only; verify read filters without changing any saved status.
     const historyDate=await view.locator('#legacyDate').inputValue();
     const historyDoc=db.doc('schools/'+school.sid+'/attendance/history_filter_fixture');
     const historyBefore=(await historyDoc.get()).data();
     const historyBatch={schoolId:school.sid,date:historyDate,className:'Class 1',section:'A',attendanceType:'subject',subject:'Filter test subject',academicYear:'2083',students:[{studentId:'s1',studentName:'Filter Leave',status:'leave',remark:'Leave note'},{studentId:'s2',studentName:'Filter Present',status:'present',remark:''}],totalStudents:2,presentCount:1,absentCount:0,leaveCount:1};
     try{
      await historyDoc.set(historyBatch);
      await view.locator('#legacyTypeFilter').selectOption('subject');
      await view.locator('#legacySubjectFilter').fill('Filter test subject');
      await view.locator('#legacyStatusFilter').selectOption('leave');
      await view.locator('#legacyLoad').click();
      await view.locator('#legacyRows tr').filter({hasText:'Filter Leave'}).waitFor({state:'visible'});
      assert.equal(await view.locator('#legacyRows tr').count(),1);
      assert.equal(await view.locator('#legacyRows tr').filter({hasText:'Filter Present'}).count(),0);
      await view.locator('#legacyStatusFilter').selectOption('present');
      assert.equal(await view.locator('#legacyRows tr').count(),0);
      await view.locator('#legacyLoad').click();
      await view.locator('#legacyRows tr').filter({hasText:'Filter Present'}).waitFor({state:'visible'});
      assert.deepEqual((await historyDoc.get()).data(),historyBatch);
     }finally{if(historyBefore)await historyDoc.set(historyBefore);else await historyDoc.delete();}
     await view.locator('#attendanceModeSubject').click();
     assert.equal(await view.locator('#legacyAttendance').isVisible(),false);
     const sa=view.locator('#subjectAttendancePanel');
     assert.equal(await sa.locator('#saSave').isVisible(),role==='school_admin');
     await sa.locator('#saClass').selectOption('1');
     await sa.locator('#saDate').fill('2026-12-08');
     await sa.locator('#saBsDate').fill('2083-08-30');
     await sa.locator('#saBsApply').click();
     assert.equal(await sa.locator('#saDate').inputValue(),'2026-12-08');
     await sa.locator('#saBsDate').fill('2083-08-23');
     await sa.locator('#saBsApply').click();
     assert.equal(await sa.locator('#saDate').inputValue(),'2026-12-09');
     await sa.locator('#saDate').fill('2026-12-08');
     assert.equal(await sa.locator('#saBsDate').inputValue(),'2083-08-22');
     const subjectDoc=db.doc('schools/'+school.sid+'/subject_attendance/1/subjects/math/days/2026-12-08/students/s1');
     const previousSubject=(await subjectDoc.get()).data();
     const dailyDoc=db.doc('schools/'+school.sid+'/attendance/2026-12-08_s1');
     const previousDaily=(await dailyDoc.get()).data();
     try{
      if(role==='viewer')await subjectDoc.set({schoolId:school.sid,classId:'1',subjectId:'math',date:'2026-12-08',studentId:'s1',status:'leave',remark:'Viewer fixture',revision:1,updatedBy:'fixture'});
      await sa.locator('#saLoadSubjects').click();
      await sa.locator('#saSubject option[value="math"]').waitFor({state:'attached'});
      await sa.locator('#saSubject').selectOption('math');
      await sa.locator('#saLoadStudents').click();
      await sa.locator('#saStudent option[value="s1"]').waitFor({state:'attached'});
      await sa.locator('#saStudent').selectOption('s1');
      await sa.locator('#saLoadRecord').click();
      await sa.locator('#saSaved').filter({hasText:role==='viewer'?'Saved: leave':'Not marked'}).waitFor({state:'visible'});
      if(role==='school_admin'){
       await sa.locator('#saStatus').selectOption('leave');await sa.locator('#saRemark').fill('Synthetic leave');
       assert.equal(await sa.locator('#saSave').textContent(),'Save');
       page.once('dialog',d=>d.accept());await sa.locator('#saSave').click();
       await sa.locator('#saSaved').filter({hasText:'Saved: leave'}).waitFor({state:'visible'});
       assert.equal((await subjectDoc.get()).data().remark,'Synthetic leave');
       await sa.locator('#saStatus').selectOption('present');
       assert.equal(await sa.locator('#saSave').textContent(),'Update');
       page.once('dialog',d=>d.accept());await sa.locator('#saSave').click();
       await sa.locator('#saSaved').filter({hasText:'Saved: present'}).waitFor({state:'visible'});
       assert.equal((await subjectDoc.get()).data().revision,2);
       await sa.locator('#saPageLoad').click();
       const row=sa.locator('#saPageRows tr[data-student-id="s1"]');
       await row.waitFor({state:'visible'});
       assert.match(await row.textContent(),/present/);
       await row.locator('select').selectOption('absent');
       await row.locator('input').fill('Class page correction');
       assert.equal(await sa.locator('#saPageSave').textContent(),'Update');
       page.once('dialog',d=>d.accept());await sa.locator('#saPageSave').click();
       await sa.locator('#saPageMessage').filter({hasText:'1 विद्यार्थी सुरक्षित भए'}).waitFor({state:'visible'});
       assert.equal((await subjectDoc.get()).data().revision,3);
       assert.equal((await subjectDoc.get()).data().remark,'Class page correction');
       await row.locator('select').selectOption('leave');
       await sa.locator('#saBsDate').fill('2083-08-23');
       page.once('dialog',d=>d.dismiss());
       await sa.locator('#saBsApply').click();
       assert.equal(await sa.locator('#saDate').inputValue(),'2026-12-08');
       assert.equal(await row.locator('select').inputValue(),'leave');
       await row.locator('select').selectOption('');
      }else{
       assert.equal(await sa.locator('#saStatus').isDisabled(),true);
       await sa.locator('#saPageLoad').click();
       const row=sa.locator('#saPageRows tr[data-student-id="s1"]');
       await row.waitFor({state:'visible'});
       assert.match(await row.textContent(),/leave/);
       assert.equal(await row.locator('select').isDisabled(),true);
       assert.equal(await sa.locator('#saPageSave').isVisible(),false);
      }
      assert.deepEqual((await dailyDoc.get()).data(),previousDaily);
     }finally{if(previousSubject)await subjectDoc.set(previousSubject);else await subjectDoc.delete();}
     await view.locator('#attendanceModeDaily').click();
     assert.equal(await sa.isVisible(),false);
     const originalAd=await view.locator('#date').inputValue();
     await view.locator('#attendanceBsDate').fill('2083-08-30');
     await view.locator('#attendanceBsApply').click();
     assert.equal(await view.locator('#date').inputValue(),originalAd);
     await view.locator('#attendanceBsDate').fill('2083-08-23');
     await view.locator('#attendanceBsApply').click();
     assert.equal(await view.locator('#date').inputValue(),'2026-12-09');
     await view.locator('#message').filter({hasText:'कक्षा र मितिअनुसार हाजिरी लोड भयो'}).waitFor({state:'visible'});
     assert.equal(await view.locator('#attendanceBsDate').inputValue(),'2083-08-23');
     if(role==='school_admin'){
      await view.locator('#schoolClass').selectOption('1');
      await view.locator('#rosterLoad').click();
      const selection=view.locator('#rosterRows select').first();
      await selection.waitFor({state:'visible'});
      const date=await view.locator('#date').inputValue();
      const fixture=db.doc('schools/'+school.sid+'/attendance/'+date+'_s1'),previous=(await fixture.get()).data();
      const stored={schoolId:school.sid,class:'1',date,studentId:'s1',present:false};
      try{
       await fixture.set(stored);
       await view.locator('#load').click();
       const savedCell=view.locator('[data-saved-attendance="s1"]');
       await savedCell.filter({hasText:'Absent'}).waitFor({state:'visible'});
       assert.equal(await selection.inputValue(),'');
       await selection.selectOption('true');
       assert.equal(await savedCell.textContent(),'Absent');
       assert.deepEqual((await fixture.get()).data(),stored,'Selecting a new status does not overwrite the saved attendance');
       await selection.selectOption('');
       const savedRow=view.locator('#rows tr').filter({hasText:'s1'});
       await savedRow.getByRole('button',{name:'Edit',exact:true}).click();
       assert.equal(await view.locator('#studentId').inputValue(),'s1');
       assert.equal(await view.locator('#present').inputValue(),'false');
       assert.equal(await view.locator('#save').textContent(),'Update');
       await view.locator('#present').selectOption('true');
       await view.locator('#save').click();
       await savedCell.filter({hasText:'Present'}).waitFor({state:'visible'});
       assert.equal((await fixture.get()).data().present,true);
       assert.equal(await view.locator('#save').textContent(),'Update');
       await savedRow.getByRole('button',{name:'Edit',exact:true}).click();
       await fixture.update({present:false}); // another synthetic session changes the row
       await view.locator('#present').selectOption('true');
       await view.locator('#save').click();
       await view.locator('#message').filter({hasText:'हाजिरी अर्को अनुरोधबाट परिवर्तन भएको छ'}).waitFor({state:'visible'});
       assert.equal((await fixture.get()).data().present,false,'Stale daily Edit must not overwrite concurrent attendance');
       await view.locator('#load').click();
       await savedCell.filter({hasText:'Absent'}).waitFor({state:'visible'});
       await savedRow.getByRole('button',{name:'Edit',exact:true}).click();
       await view.locator('#present').selectOption('true');await view.locator('#save').click();
       await savedCell.filter({hasText:'Present'}).waitFor({state:'visible'});
       assert.equal((await fixture.get()).data().present,true);
       console.log('PASS existing daily attendance Edit, stale rejection, reload and Update at same document');
      }finally{if(previous)await fixture.set(previous);else await fixture.delete();}
      await selection.selectOption('true');
      await view.locator('#attendanceBsDate').fill('2083-08-24');
      page.once('dialog',d=>d.dismiss());
      await view.locator('#attendanceBsApply').click();
      assert.equal(await view.locator('#date').inputValue(),date);
      assert.equal(await view.locator('#attendanceBsDate').inputValue(),'2083-08-23');
      assert.equal(await selection.inputValue(),'true');
      page.once('dialog',d=>d.dismiss());
      await view.locator('#date').fill(date==='2080-01-01'?'2080-01-02':'2080-01-01');
      assert.equal(await view.locator('#date').inputValue(),date);
      assert.equal(await selection.inputValue(),'true');
      page.once('dialog',d=>d.dismiss());
      await view.locator('#schoolClass').selectOption('2');
      assert.equal(await view.locator('#schoolClass').inputValue(),'1');
      assert.equal(await selection.inputValue(),'true');
      page.once('dialog',d=>d.dismiss());
      await view.locator('#rosterLoad').click();
      assert.equal(await selection.inputValue(),'true');
      page.once('dialog',d=>d.dismiss());
      await page.locator('#moduleWorkspaceHome').click();
      assert.equal(await view.count(),1);
      assert.equal(await selection.inputValue(),'true');
      page.once('dialog',d=>d.accept());
     }
     await page.locator('#moduleWorkspaceHome').click();
     assert.equal(await view.count(),0);
     console.log('PASS native Attendance immediate shell and verified controls: '+role);
    }finally{await page.unroute(pattern,deny)}
   }
   if(role==='school_admin'||role==='viewer'){
    for(const route of ['mark-entry-ledger','mark-ledger','grade-ledger','grade-sheet']){
     const pattern='**/'+route+'.html?schoolId=*',deny=route=>route.abort();
     await page.route(pattern,deny);
     try{
      const paint=await page.locator('.quick-action[href="./'+route+'.html"]').first().evaluate(link=>{
       link.click();const element=document.getElementById('nativeGradeReport'),root=element?.shadowRoot;
       return {route:element?.dataset.route,hidden:root?.getElementById('reportArea').hidden,printDisabled:root?.getElementById('printSheet').disabled,exportDisabled:root?.getElementById('exportExcel').disabled};
      });
      assert.deepEqual(paint,{route,hidden:true,printDisabled:true,exportDisabled:true});
      const view=page.locator('#nativeGradeReport');
      await view.locator('#reportArea').waitFor({state:'visible'});
      assert.equal(await view.locator('#nativeAcademicPresentation').count(),1);
      assert.equal(await view.locator('#load').isVisible(),true);
      assert.equal(await view.locator('#historicalReference').isVisible(),false);
      assert.equal(await view.locator('#reportSource').isVisible(),true);
      assert.equal(await view.locator('.report-filters select:visible').count(),3);
      assert.equal(await view.locator('.report-compact-notice').isVisible(),true);
      assert.equal(await view.locator('.report-tabs a[aria-current="page"]').getAttribute('href'),'./'+route+'.html');
      assert.equal(await view.locator('#schoolClass').isVisible(),true);
      assert.equal(await view.locator('#term').isVisible(),true);
      if(route==='grade-sheet')assert.equal(await view.locator('#layoutSampleArea').isVisible(),false);

      assert.equal(await view.locator('#schoolId').inputValue(),school.sid);
      assert.match(await view.locator('#verifiedLabel').textContent(),new RegExp(' · '+role+'$'));
      for(const source of ['draft','reviewedDraft','configuredDraft','configuredGradeDraft']){
       const option=view.locator('#reportSource option[value="'+source+'"]');
       if(await option.count())assert.equal(await option.evaluate(el=>el.disabled),role!=='school_admin','Native '+route+' '+source+' role restriction');
      }
      assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
      assert.equal(await view.locator('#password').isVisible(),false);
      if(route==='mark-entry-ledger'){
       await view.locator('#schoolClass').selectOption('1');
       await view.locator('#term').selectOption('1st');
       await view.locator('button.academic-action-button').filter({hasText:'Original exam / additional report options'}).click();
       assert.equal(await view.locator('#historicalReference').isVisible(),true);
       await view.locator('#reportSource').selectOption('legacy');
       assert.equal(await view.locator('#partialHistorical').isEnabled(),true);
       await view.locator('#partialHistorical').check();
       await view.locator('#load').click();
       await view.locator('#partialHistoryArea').waitFor({state:'visible'});
       assert.ok((await view.locator('#partialHistoryTable').textContent()).includes(school.student));
       // Physical mobile screenshot regression: readable cells and local horizontal overflow, not page overflow.
       const oldViewport=page.viewportSize();await page.setViewportSize({width:375,height:812});
       try{
        const layout=await view.locator('#partialHistoryTable').evaluate(el=>{const t=el.querySelector('table'),cells=[...t.querySelectorAll('th,td')],before=el.scrollLeft;el.scrollLeft=1000;return {width:el.clientWidth,scrollWidth:el.scrollWidth,scrollLeft:el.scrollLeft,before,minCell:Math.min(...cells.map(c=>c.getBoundingClientRect().width)),wrap:getComputedStyle(cells[0]).overflowWrap,wordBreak:getComputedStyle(cells[0]).wordBreak,pageWidth:document.documentElement.scrollWidth,viewport:innerWidth}});
        // The narrow emulator fixture may fit without scrolling. Verify its readability first.
        assert.ok(layout.minCell>=80);assert.equal(layout.wrap,'normal');assert.equal(layout.wordBreak,'normal');assert.ok(layout.pageWidth<=layout.viewport+2,JSON.stringify(layout));
        if(layout.scrollWidth>layout.width)assert.ok(layout.scrollLeft>layout.before,JSON.stringify(layout));
        // Exercise a genuinely wide ledger in the SAME rendered container using transient synthetic columns.
        // Never write these cells to Auth/Firestore or modify the saved report.
        const wide=await view.locator('#partialHistoryTable').evaluate(el=>{
         const table=el.querySelector('table'),added=[],savedScroll=el.scrollLeft;
         try{
          for(const row of table.rows)for(let i=0;i<8;i++){
           const cell=document.createElement(row.cells[0]?.tagName==='TH'?'th':'td');
           cell.textContent=row.cells[0]?.tagName==='TH'?'Synthetic subject '+(i+1):'25';
           row.append(cell);added.push(cell);
          }
          el.scrollLeft=0;const before=el.scrollLeft;el.scrollLeft=el.scrollWidth;
          return {width:el.clientWidth,scrollWidth:el.scrollWidth,before,scrollLeft:el.scrollLeft,minCell:Math.min(...added.map(c=>c.getBoundingClientRect().width)),pageWidth:document.documentElement.scrollWidth,viewport:innerWidth,wrap:getComputedStyle(added[0]).overflowWrap,wordBreak:getComputedStyle(added[0]).wordBreak};
         }finally{for(const cell of added)cell.remove();el.scrollLeft=savedScroll}
        });
        assert.ok(wide.scrollWidth>wide.width,JSON.stringify(wide));assert.ok(wide.scrollLeft>wide.before,JSON.stringify(wide));assert.ok(wide.minCell>=80,JSON.stringify(wide));assert.equal(wide.wrap,'normal');assert.equal(wide.wordBreak,'normal');assert.ok(wide.pageWidth<=wide.viewport+2,JSON.stringify(wide));
        const filter=await view.locator('#reportSource').evaluate(el=>({right:el.getBoundingClientRect().right,viewport:innerWidth}));assert.ok(filter.right<=filter.viewport+1,JSON.stringify(filter));
       }finally{if(oldViewport)await page.setViewportSize(oldViewport)}
       console.log('PASS 375px native historical ledger readable columns and contained horizontal scrolling: '+role);
       assert.equal(await view.locator('#ledgerArea').isVisible(),false);
       assert.equal(await view.locator('#sheetArea').isVisible(),false);
       assert.equal(await view.locator('#exportExcel').isDisabled(),true);
       assert.equal(await view.locator('#exportIemisTransfer').isDisabled(),true);
       assert.equal(await view.locator('#printSheet').isDisabled(),true);
       await view.locator('#reportSource').selectOption('configuredCommitted');
       assert.equal(await view.locator('#partialHistoryArea').isVisible(),false);
       assert.equal(await view.locator('#partialHistoryTable').textContent(),'');
       console.log('PASS native dashboard historical entry inventory and source reset: '+role);
       // The V46-style report tabs keep only common class/term preferences.
       await view.locator('#schoolClass').selectOption('2');
       await view.locator('#term').selectOption('2nd');
       await view.locator('.report-tabs a[href="./grade-ledger.html"]').click();
       const next=page.locator('#nativeGradeReport[data-route="grade-ledger"]');
       await next.locator('#reportArea').waitFor({state:'visible'});
       assert.equal(await next.locator('#schoolClass').inputValue(),'2');
       assert.equal(await next.locator('#term').inputValue(),'2nd');
       assert.equal(await next.locator('#reportSource').inputValue(),role==='school_admin'?'configuredGradeDraft':'configuredGradeCommitted');
       assert.equal(await next.locator('#ledgerArea').isVisible(),false);
       assert.equal(await next.locator('#exportExcel').isDisabled(),true);
       assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
       console.log('PASS native ledger tabs keep class/term, reset source/result and preserve same dashboard: '+role);
      }
      await page.locator('#moduleWorkspaceHome').click();
      assert.equal(await view.count(),0);
      console.log('PASS native '+route+' verified scoped controls: '+role);
     }finally{await page.unroute(pattern,deny)}
    }
   }
   if(role==='school_admin'||role==='viewer'){
    const pattern='**/subjects.html?schoolId=*',deny=route=>route.abort();
    await page.route(pattern,deny);
    try{
     const link=page.locator('#verifiedSidebar a[href="./subjects.html"]');
     const paint=await link.evaluate(link=>{
      link.click();const el=document.getElementById('nativeSubjectWorkspace'),root=el?.shadowRoot;
      return {route:el?.dataset.route,catalogHidden:root?.getElementById('catalogWork').hidden,writeHidden:root?.getElementById('work').hidden};
     });
     assert.deepEqual(paint,{route:'subjects',catalogHidden:true,writeHidden:true});
     const view=page.locator('#nativeSubjectWorkspace');
     await view.locator('#catalogWork').waitFor({state:'visible'});
     await view.locator('#refreshCatalog:enabled').waitFor({state:'visible'});
     assert.equal(await view.locator('#schoolId').inputValue(),school.sid);
     assert.equal(await view.locator('#work').isVisible(),false);
     assert.equal(await view.locator('#addSubjectAction').isVisible(),role==='school_admin');
     if(role==='school_admin'){
      await view.locator('#addSubjectAction').click();
      assert.equal(await view.locator('#work').isVisible(),true);
      assert.equal(await view.locator('#catalogWork').isVisible(),false);
      await view.locator('#cancelSubjectEdit').click();
      assert.equal(await view.locator('#work').isVisible(),false);
      assert.equal(await view.locator('#catalogWork').isVisible(),true);
     }
     const repair=view.locator('#repairWork');
     const repairDetails=view.locator('details').filter({has:page.locator('#repairWork')});
     assert.equal(await repairDetails.count(),1);
     assert.equal(await repair.isVisible(),false,'Advanced repair starts collapsed');
     const repairButton=view.locator('button.academic-action-button').filter({hasText:'Credit Hour Repair'});
     assert.equal(await repairButton.isVisible(),role==='school_admin');
     if(role==='school_admin'){
      await repairButton.click();
      assert.equal(await repair.isVisible(),true);
      await repairButton.click();
     }
     assert.equal(await repair.isVisible(),false,'Repair collapses again');
     assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
     if(role==='school_admin'){
      // Distinct class catalogues accept arbitrary school-defined names, not
      // a prescribed IEMIS subject count or fixed list. Synthetic fixtures only.
      const custom=[['browser_classwise_a','Classwise Robotics'],['browser_classwise_b','Classwise Music']];
      const customRefs=custom.map(([id])=>db.doc('schools/'+school.sid+'/subjects/'+id));
      for(const ref of customRefs)assert.equal((await ref.get()).exists,false);
      try{
       for(let i=0;i<custom.length;i++)await customRefs[i].set({schoolId:school.sid,class:'2',name:custom[i][1],active:true,creditHour:1,theoryFullMarks:20,practicalFullMarks:30});
       await view.locator('#catalogClass').selectOption('2');
       await view.locator('#refreshCatalog:enabled').waitFor({state:'visible'});
       assert.equal(await view.locator('#schoolClass').inputValue(),'2');
       assert.equal(await view.locator('#schoolClass').isDisabled(),true);
       for(const [,name] of custom)assert.match(await view.locator('#catalogRows').textContent(),new RegExp(name));
       assert.ok(!(await view.locator('#catalogRows').textContent()).includes(school.student));
       await view.locator('#catalogClass').selectOption('1');
       await view.locator('#refreshCatalog:enabled').waitFor({state:'visible'});
       assert.equal(await view.locator('#schoolClass').inputValue(),'1');
       for(const [,name] of custom)assert.ok(!(await view.locator('#catalogRows').textContent()).includes(name));
       await view.locator('#catalogClass').selectOption('2');
       await view.locator('#refreshCatalog:enabled').waitFor({state:'visible'});
       await view.locator('#subjectAssessmentSettingsLink').click();
       const settings=page.locator('#nativeMarksEntry');
       await settings.locator('#work').waitFor({state:'visible'});
       assert.equal(await settings.locator('#schoolClass').inputValue(),'2');
       assert.equal(await settings.locator('#academicWorkspaceTitle').textContent(),'Assessment Settings');
       assert.equal(await settings.locator('#createExamSettings').textContent(),'Save');
       assert.equal(await settings.locator('#nativeAcademicPresentation').count(),1);
       assert.equal(await settings.locator('#classSaveArea').isVisible(),false);
       assert.equal(await settings.locator('#loadClassMarks').isVisible(),false);
       assert.equal(await settings.locator('#settingsCreateArea').isVisible(),true);
       assert.equal(await settings.locator('#readSavedSettings').isVisible(),false);
       assert.equal(await settings.locator('#additionalSettingsTerms').isVisible(),false);
       await settings.locator('button.academic-action-button').filter({hasText:'Saved / Previous Term Settings'}).click();
       assert.equal(await settings.locator('#readSavedSettings').isVisible(),true);
       await settings.locator('button.academic-action-button').filter({hasText:'Saved / Previous Term Settings'}).click();
       assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
       await settings.locator('#subjectId option').filter({hasText:'Classwise Robotics'}).waitFor({state:'attached'});
       const options=await settings.locator('#subjectId option').allTextContents();
       for(const [,name] of custom)assert.ok(options.includes(name));
       await settings.locator('#loadSetupSubjects:enabled').waitFor({state:'visible'});
       await settings.locator('#schoolClass').selectOption('1');
       await settings.locator('#loadSetupSubjects:enabled').waitFor({state:'visible'});
       for(const [,name] of custom)assert.ok(!(await settings.locator('#subjectId option').allTextContents()).includes(name),'Previous class subjects must clear');
       await settings.locator('#schoolClass').selectOption('2');
       await settings.locator('#subjectId option').filter({hasText:'Classwise Robotics'}).waitFor({state:'attached'});
       await settings.locator('#loadSetupSubjects:enabled').waitFor({state:'visible'});
       const beforeTerm=await settings.locator('#subjectId option').allTextContents();
       await settings.locator('#term').selectOption('2nd');
       assert.deepEqual(await settings.locator('#subjectId option').allTextContents(),beforeTerm,'Term changes must retain registered class catalogue');
       console.log('PASS Assessment Settings automatic scoped subject load, class switch, and retained catalogue across terms');
       console.log('PASS class-specific subject catalogue, custom subject names and exact class handoff to Assessment Settings: '+school.sid);
      }finally{for(const ref of customRefs)await ref.delete();}
      await page.locator('#moduleWorkspaceHome').click();
      await page.locator('#verifiedSidebar a[href="./subjects.html"]').click();
      await view.locator('#catalogWork').waitFor({state:'visible'});
      await view.locator('#refreshCatalog:enabled').waitFor({state:'visible'});
      // The shared class catalogue must span ECD through 12, including
      // independent non-IEMIS class settings. Exercise real create-only UI
      // transactions with temporary emulator fixtures, not live school data.
      assert.deepEqual(await view.locator('#catalogClass option').allTextContents(),['ECD','LKG','UKG',...Array.from({length:12},(_,i)=>String(i+1))]);
      for(const [klass,subjectId,subjectName,full] of [['ECD','browser_ecd_scope','Play and Exploration',17],['12','browser_grade12_scope','Advanced Robotics',83]]){
       const subjectRef=db.doc('schools/'+school.sid+'/subjects/'+subjectId);
       const settingsRef=db.doc('schools/'+school.sid+'/mark_settings/'+klass+'_'+subjectId+'_1st');
       assert.equal((await subjectRef.get()).exists,false);
       assert.equal((await settingsRef.get()).exists,false);
       try{
        await view.locator('#catalogClass').selectOption(klass);
        await view.locator('#refreshCatalog:enabled').waitFor({state:'visible'});
        assert.equal(await view.locator('#schoolClass').inputValue(),klass);
        const toolbar=await view.locator('.subject-list-actions').evaluate(el=>({gap:getComputedStyle(el).columnGap,heights:[...el.querySelectorAll('button')].filter(b=>!b.hidden).map(b=>b.getBoundingClientRect().height)}));
        assert.equal(toolbar.gap,'8px');assert.ok(toolbar.heights.every(h=>h>=44),JSON.stringify(toolbar));

        await view.locator('#addSubjectAction').click();
        assert.equal(await view.locator('#catalogWork').isVisible(),false);
        await view.locator('#subjectId').fill(subjectId);
        await view.locator('#subjectName').fill(subjectName);
        await view.locator('#creditHour').fill('1');
        await view.locator('#theoryFullMarks').fill(String(full));
        await view.locator('#practicalFullMarks').fill('0');
        await view.locator('#save').click();
        await view.locator('#catalogRows tr').filter({hasText:subjectName}).waitFor({state:'visible'});
        const subject=(await subjectRef.get()).data();
        assert.equal(subject.schoolId,school.sid);assert.equal(subject.class,klass);assert.equal(subject.theoryFullMarks,full);
        const subjectRow=view.locator('#catalogRows tr').filter({hasText:subjectId});
        assert.equal(await subjectRow.locator('td').nth(1).textContent(),klass);
        assert.match(await view.locator('#catalogStatus').textContent(),new RegExp('Class '+klass+' · [0-9]+ subjects'));
        await subjectRow.getByRole('button',{name:'Edit',exact:true}).click();
        assert.equal(await view.locator('#catalogWork').isVisible(),false);
        assert.equal(await view.locator('#work').isVisible(),true);
        assert.equal(await view.locator('#save').textContent(),'Update');
        assert.equal(await view.locator('#subjectId').getAttribute('readonly'),'');
        assert.equal(await view.locator('#creditHour').getAttribute('readonly'),'');
        assert.equal(await view.locator('#theoryFullMarks').getAttribute('readonly'),'');
        await view.locator('#subjectName').fill(subjectName+' Corrected');
        page.once('dialog',dialog=>dialog.accept());await view.locator('#save').click();
        await subjectRow.filter({hasText:subjectName+' Corrected'}).waitFor({state:'visible'});
        assert.deepEqual((await subjectRef.get()).data(),{...subject,name:subjectName+' Corrected'});
        assert.equal(await view.locator('#save').textContent(),'Save');
        await subjectRow.getByRole('button',{name:'Edit',exact:true}).click();
        await view.locator('#subjectName').fill(subjectName);
        page.once('dialog',dialog=>dialog.accept());await view.locator('#save').click();
        await subjectRow.getByRole('cell',{name:subjectName,exact:true}).waitFor({state:'visible'});
        assert.deepEqual((await subjectRef.get()).data(),subject);
        await subjectRow.getByRole('button',{name:'Edit',exact:true}).click();
        await subjectRef.update({name:subjectName+' Concurrent'});
        await view.locator('#subjectName').fill(subjectName+' Stale');
        page.once('dialog',dialog=>dialog.accept());await view.locator('#save').click();
        await view.locator('#message').filter({hasText:'Update असफल'}).waitFor({state:'visible'});
        assert.deepEqual((await subjectRef.get()).data(),{...subject,name:subjectName+' Concurrent'});
        await view.locator('#cancelSubjectEdit').click();
        await subjectRef.set(subject);
        await view.locator('#refreshCatalog').click();
        await subjectRow.getByRole('cell',{name:subjectName,exact:true}).waitFor({state:'visible'});
        await view.locator('#subjectAssessmentSettingsLink').click();
        const settings=page.locator('#nativeMarksEntry');
        await settings.locator('#work').waitFor({state:'visible'});
        assert.equal(await settings.locator('#schoolClass').inputValue(),klass);
        await settings.locator('#term').selectOption('1st');
        await settings.locator('#subjectId option[value="'+subjectId+'"]').waitFor({state:'attached'});
        await settings.locator('#loadSetupSubjects:enabled').waitFor({state:'visible'});
        await settings.locator('#subjectId').selectOption(subjectId);
        await settings.locator('#settingsComponentRows input[data-settings-name]').first().fill('Assessment');
        await settings.locator('#settingsComponentRows input[data-settings-max]').first().fill(String(full));
        assert.equal(await settings.locator('#newSettingsComponents').inputValue(),'assessment,Assessment,'+full);
        page.once('dialog',dialog=>dialog.accept());
        await settings.locator('#createExamSettings').click();
        await settings.locator('#settingsCreateResult').filter({hasText:'Settings created.'}).waitFor({state:'visible'});
        const saved=(await settingsRef.get()).data();
        assert.equal(saved.schoolId,school.sid);assert.equal(saved.classId,klass);assert.equal(saved.subjectId,subjectId);assert.equal(saved.examId,'1st');
        assert.deepEqual(saved.components,[{key:'assessment',name:'Assessment',fullMarks:full}]);
        console.log('PASS ECD–12 independent custom subject and Assessment Settings UI create: '+klass+' / '+school.sid);
        if(klass==='12'){
         const annualRef=db.doc('schools/'+school.sid+'/mark_settings/'+klass+'_'+subjectId+'_final');
         assert.equal((await annualRef.get()).exists,false);
         assert.equal(await settings.locator('#nebAnnualReference').isVisible(),false);
         await settings.locator('#term').selectOption('final');
         await settings.locator('#subjectId option[value="'+subjectId+'"]').waitFor({state:'attached'});
         await settings.locator('#loadSetupSubjects:enabled').waitFor({state:'visible'});
         await settings.locator('#subjectId').selectOption(subjectId);
         await settings.locator('button[aria-controls="nebAnnualReference"]').click();
         const codes=await settings.locator('#nebReferenceCode option').evaluateAll(options=>options.map(o=>o.value));
         assert.ok(codes.includes('4281'));assert.ok(!codes.includes('4271'));
         await settings.locator('#nebReferenceCode').selectOption('4281');
         assert.match(await settings.locator('#nebReferenceSummary').textContent(),/TH 50 \/ IN 50; Credit Hours: 2.5 \+ 2.5 = 5/);
         const before=await settings.locator('#newSettingsComponents').inputValue();
         page.once('dialog',d=>d.dismiss());await settings.locator('#nebReferenceFill').click();
         assert.equal(await settings.locator('#newSettingsComponents').inputValue(),before);
         page.once('dialog',d=>d.accept());await settings.locator('#nebReferenceFill').click();
         assert.equal(await settings.locator('#newSettingsComponents').inputValue(),'theory,Theory,50\ninternal,Internal,50');
         assert.equal((await annualRef.get()).exists,false);
         assert.deepEqual((await settingsRef.get()).data(),saved);
         assert.deepEqual((await subjectRef.get()).data(),subject);
         await settings.locator('#schoolClass').selectOption('11');
         const c11=await settings.locator('#nebReferenceCode option').evaluateAll(options=>options.map(o=>o.value));
         assert.ok(c11.includes('4271'));assert.ok(!c11.includes('4281'));
         assert.equal(await settings.locator('#nebReferenceFill').isDisabled(),true);
         assert.equal(await settings.locator('#newSettingsComponents').inputValue(),'');
         await settings.locator('#schoolClass').selectOption('10');
         assert.equal(await settings.locator('#nebAnnualReference').isVisible(),false);
         console.log('PASS NEB Final reference in actual Settings UI: class codes, consent, no save, scope reset: '+school.sid);
        }
       }finally{await settingsRef.delete();await subjectRef.delete();}
       await page.locator('#moduleWorkspaceHome').click();
       await page.locator('#verifiedSidebar a[href="./subjects.html"]').click();
       await view.locator('#catalogWork').waitFor({state:'visible'});
       await view.locator('#refreshCatalog:enabled').waitFor({state:'visible'});
      }
      const assignmentPattern='**/assignments.html?schoolId=*';
      await page.route(assignmentPattern,deny);
      try{
       const immediately=await view.locator('a[href="./assignments.html"]').evaluate(link=>{
        link.click();const el=document.getElementById('nativeSubjectWorkspace'),root=el?.shadowRoot;
        return {route:el?.dataset.route,hidden:root?.getElementById('work').hidden,saveDisabled:root?.getElementById('save').disabled};
       });
       assert.deepEqual(immediately,{route:'assignments',hidden:true,saveDisabled:true});
       await view.locator('#work').waitFor({state:'visible'});
       assert.equal(await view.locator('#schoolId').inputValue(),school.sid);
       assert.equal(await view.locator('#save').isDisabled(),true);
       assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
       assert.equal(await view.locator('#nebEnrollmentArea').isVisible(),false);
       const fixtureStudents=['neb_inventory_s1','neb_inventory_s2'];
       const fixtureSubjects=['neb_inventory_math','neb_inventory_social'];
       const refs=[];
       try{
        for(const id of fixtureStudents){const ref=db.doc('schools/'+school.sid+'/students/'+id);refs.push(ref);await ref.set({schoolId:school.sid,class:'11',active:true,name:id});}
        for(const id of fixtureSubjects){const ref=db.doc('schools/'+school.sid+'/subjects/'+id);refs.push(ref);await ref.set({schoolId:school.sid,class:'11',active:true,name:id,creditHour:5,theoryFullMarks:75,practicalFullMarks:25});}
        const assignment=db.doc('schools/'+school.sid+'/subject_assignments/'+fixtureStudents[0]+':'+fixtureSubjects[0]);refs.push(assignment);
        await assignment.set({schoolId:school.sid,class:'11',studentId:fixtureStudents[0],subjectId:fixtureSubjects[0]});
        await view.locator('#schoolClass').selectOption('11');
        await view.locator('#loadNebEnrollment').click();
        await view.locator('#nebEnrollmentStatus').filter({hasText:'Registration NOT certified.'}).waitFor({state:'visible'});
        const table=view.locator('#nebEnrollmentRows');
        assert.match(await table.locator('tr').filter({hasText:fixtureStudents[0]}).textContent(),/neb_inventory_math/);
        assert.match(await table.locator('tr').filter({hasText:fixtureStudents[1]}).textContent(),/Missing assignments/);
        assert.equal(await view.locator('#save').isDisabled(),true);
        assert.equal((await assignment.get()).exists,true);
        await view.locator('#schoolClass').selectOption('10');
        assert.equal(await view.locator('#nebEnrollmentArea').isVisible(),false);
        assert.equal(await table.locator('tr').count(),0);
        console.log('PASS native NEB enrollment inventory, explicit assignment and missing student, no save, scope reset: '+school.sid);
       }finally{for(const ref of refs.reverse())await ref.delete();}
       console.log('PASS native Student Subject Assignment with guarded save and verified Admin scope');
      }finally{await page.unroute(assignmentPattern,deny)}
     }
     await page.locator('#moduleWorkspaceHome').click();
     assert.equal(await view.count(),0);
     console.log('PASS native Subject Management with verified role: '+role);
    }finally{await page.unroute(pattern,deny)}
   }
   if(role==='school_admin'||role==='viewer'){
    const pattern='**/staff.html?schoolId=*',deny=route=>route.abort();
    await page.route(pattern,deny);
    try{
     const paint=await page.locator('.quick-action[href="./staff.html"]').evaluate(link=>{
      link.click();const root=document.getElementById('nativeStaff')?.shadowRoot;
      return {mounted:!!root,recordsHidden:root?.getElementById('records').hidden,addHidden:root?.getElementById('staffAddArea').hidden,exportDisabled:root?.getElementById('exportAll').disabled,rows:root?.getElementById('staffRows').children.length};
     });
     assert.deepEqual(paint,{mounted:true,recordsHidden:true,addHidden:true,exportDisabled:true,rows:0});
     const view=page.locator('#nativeStaff');
     await view.locator('#records').waitFor({state:'visible'});
     await view.locator('#refresh:enabled').waitFor({state:'visible'});
     assert.equal(await view.locator('#schoolId').inputValue(),school.sid);
     assert.equal(await view.locator('#staffAddArea').isVisible(),role==='school_admin');
     assert.equal(await view.locator('#staffImportArea').isVisible(),role==='school_admin');
     assert.equal(await view.locator('#staffActionHeader').isVisible(),role==='school_admin');
     assert.equal(await view.locator('#password').isVisible(),false);
     assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
     await page.locator('#moduleWorkspaceHome').click();
     assert.equal(await view.count(),0);
     console.log('PASS native Staff management and scoped controls: '+role);
    }finally{await page.unroute(pattern,deny)}
   }
   if(role==='school_admin'){
    const pattern='**/teacher-draft-review.html?schoolId=*',deny=route=>route.abort();
    await page.route(pattern,deny);
    try{
     const paint=await page.locator('#verifiedSidebar a[href="./teacher-draft-review.html"]').first().evaluate(link=>{
      link.click();const root=document.getElementById('nativeTeacherDraftReview')?.shadowRoot;
      return {mounted:!!root,hidden:root?.getElementById('reviewArea').hidden,copyDisabled:root?.getElementById('copyDraft').disabled};
     });
     assert.deepEqual(paint,{mounted:true,hidden:true,copyDisabled:true});
     const review=page.locator('#nativeTeacherDraftReview');
     await review.locator('#reviewArea').waitFor({state:'visible'});
     assert.equal(await review.locator('#schoolId').inputValue(),school.sid);
     assert.equal(await review.locator('#copyDraft').isDisabled(),true);
     assert.equal(await review.locator('#approveMatchingDraft').isDisabled(),true);
     assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
     await page.locator('#moduleWorkspaceHome').click();
     assert.equal(await review.count(),0);
     console.log('PASS native Teacher Draft Review verified Admin scope and guarded transfer');
    }finally{await page.unroute(pattern,deny)}
   }
   if(role==='school_admin'||role==='viewer'){
    const pattern='**/records.html?schoolId=*',deny=route=>route.abort();
    await page.route(pattern,deny);
    try{
     const paint=await page.locator('a[data-school-module][href="./records.html"]').first().evaluate(link=>{
      link.click();const root=document.getElementById('nativeSchoolRecords')?.shadowRoot;
      return {mounted:!!root,hidden:root?.getElementById('recordsArea').hidden,rows:root?.getElementById('records').children.length};
     });
     assert.deepEqual(paint,{mounted:true,hidden:true,rows:0});
     const records=page.locator('#nativeSchoolRecords');
     await records.locator('#recordsArea').waitFor({state:'visible'});
     await records.locator('#message').filter({hasText:'हेर्न मात्र मिल्ने अभिलेख लोड भए'}).waitFor({state:'visible'});
     assert.equal(await records.locator('#schoolId').inputValue(),school.sid);
     assert.equal(await records.locator('#password').isVisible(),false);
     assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
     await page.locator('#moduleWorkspaceHome').click();
     assert.equal(await records.count(),0);
     console.log('PASS native read-only School Records: '+role);
    }finally{await page.unroute(pattern,deny)}
   }
   if(role==='school_admin'||role==='viewer'){
    for(const route of role==='school_admin'?['marks-preview','ledger-exceptions','computer-marks']:['marks-preview','ledger-exceptions']){
     const pattern='**/'+route+'.html?schoolId=*',deny=route=>route.abort();
     await page.route(pattern,deny);
     try{
      const paint=await page.locator('a[data-school-module][href="./'+route+'.html"]').first().evaluate(link=>{
       link.click();const element=document.getElementById('nativeRawDiagnostics'),root=element?.shadowRoot;
       return {route:element?.dataset.route,hidden:root?.getElementById('work').hidden,blocked:(root?.getElementById('save')??root?.getElementById('export'))?.disabled};
      });
      assert.deepEqual(paint,{route,hidden:true,blocked:true});
      const view=page.locator('#nativeRawDiagnostics');
      await view.locator('#work').waitFor({state:'visible'});
      assert.equal(await view.locator('#schoolId').inputValue(),school.sid);
      assert.equal(await view.locator('#password').isVisible(),false);
      assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
      if(route==='computer-marks')assert.equal(await view.locator('#save').isDisabled(),true);
      if(route==='ledger-exceptions')assert.equal(await view.locator('#export').isDisabled(),true);
      await page.locator('#moduleWorkspaceHome').click();
      assert.equal(await view.count(),0);
      console.log('PASS native '+route+' read-only scoped diagnostic: '+role);
     }finally{await page.unroute(pattern,deny)}
    }
   }
   {
    const pattern='**/primary-assessment.html?schoolId=*',deny=route=>route.abort();
    await page.route(pattern,deny);
    try{
     const paint=await page.locator('.quick-action[href="./primary-assessment.html"]').evaluate(link=>{
      link.click();const root=document.getElementById('nativePrimaryAssessment')?.shadowRoot;
      return {mounted:!!root,hidden:root?.getElementById('referenceArea').hidden,teacherHidden:root?.getElementById('teacherWorksheet').hidden,adminHidden:root?.getElementById('adminDraftArea').hidden};
     });
     assert.deepEqual(paint,{mounted:true,hidden:true,teacherHidden:true,adminHidden:true});
     const view=page.locator('#nativePrimaryAssessment');
     await view.locator('#referenceArea').waitFor({state:'visible'});
     assert.match(await view.locator('#identity').textContent(),new RegExp(school.sid));
     assert.equal(await view.locator('#teacherWorksheet').isVisible(),role==='teacher');
     assert.equal(await view.locator('#portfolioArea').isVisible(),role!=='teacher');
     assert.equal(await view.locator('#adminDraftArea').isVisible(),role==='school_admin');
     assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
     if(role==='teacher'){
      await view.locator('#teacherGrade').selectOption('1');
      await view.locator('#teacherLoadSubjects').click();
      await view.locator('#teacherSubject option[value="math"]').waitFor({state:'attached'});
      await view.locator('#teacherSubject').selectOption('math');
      await view.locator('#teacherEntryMode').selectOption('class');
      await view.locator('#teacherOpenWorksheet').click();
      await view.locator('#teacherMatrixSave:enabled').waitFor({state:'visible'});
      const rating=view.locator('#teacherMatrixRows select').first();
      const changed=(await rating.inputValue())==='3'?'2':'3';
      await rating.selectOption(changed);
      page.once('dialog',dialog=>dialog.dismiss());
      await page.locator('#moduleWorkspaceHome').click();
      assert.equal(await view.isVisible(),true,'Unsaved assessment must remain after declining navigation');
      assert.equal(await rating.inputValue(),changed);
      page.once('dialog',dialog=>dialog.accept());
     }
     if(role==='school_admin'&&school.sid===schools[0].sid){
      await view.locator('#portfolioGrade').selectOption('1');
      await view.locator('#portfolioRoster').click();
      await view.locator('#portfolioStudent option[value="s1"]').waitFor({state:'attached'});
      await view.locator('#portfolioStudent').selectOption('s1');
      await view.locator('#annualReviewRead').click();
      await view.locator('#annualReviewRows tr').first().waitFor({state:'visible'});
      await page.evaluate(()=>{window.__nativeAssessmentPrint=null;window.print=()=>{const article=document.querySelector('body>#portfolioPrint');window.__nativeAssessmentPrint={text:article?.textContent,isolated:document.body.classList.contains('native-assessment-printing')}}});
      await view.locator('#annualReviewPrint').click();
      await wait(page,()=>!!window.__nativeAssessmentPrint);
      const printed=await page.evaluate(()=>window.__nativeAssessmentPrint);
      assert.equal(printed.isolated,true);
      assert.match(printed.text,/NOT official annual report/);
      assert.equal(await page.locator('body > #portfolioPrint').count(),0);
      assert.equal(await page.locator('body').evaluate(b=>b.classList.contains('native-assessment-printing')),false);
     }
     await page.locator('#moduleWorkspaceHome').click();
     assert.equal(await view.count(),0);
     console.log('PASS native CDC Assessment verified role, print isolation and unsaved class navigation: '+role);
    }finally{await page.unroute(pattern,deny)}
   }
   // All verified school roles may read Manage Exam; only Admin may create.
   // No exam mutation: exercise the actual shared-session module.
   await page.goto(origin+'/exams.html?schoolId='+school.sid);
   await wait(page,()=>!document.getElementById('work').hidden&&document.getElementById('message').textContent.startsWith('परीक्षा अवधि:'));
   assert.equal(await page.locator('#create').isDisabled(),role!=='school_admin');
   assert.equal(await page.locator('#term').isDisabled(),role!=='school_admin');
   assert.equal(await page.locator('#term').inputValue(),'1st');
   assert.match(await page.locator('#examRoleNotice').textContent(),role==='school_admin'?/School Admin/:/Read-only/);
   const marksLink=new URL(await page.locator('#examMarksLink').getAttribute('href'));
   assert.equal(marksLink.searchParams.get('schoolId'),school.sid);
   assert.ok(marksLink.pathname.endsWith(role==='teacher'?'/teacher-assigned-class.html':'/marks-entry.html'));
   await page.locator('#refresh').click();
   await wait(page,()=>!document.getElementById('refresh').disabled&&document.getElementById('message').textContent.startsWith('परीक्षा अवधि:'));
   console.log('PASS Manage Exam shared session, scoped records and role-limited controls: '+role);
   await report(page,school,role);assert.deepEqual(errors,[]);
   if(role==='school_admin'){
    await page.goto(origin+'/grade-sheet.html?schoolId='+school.sid);
    await page.locator('#sampleTerminal').click();
    const sample=page.frameLocator('#sampleFrame').locator('body');
    await sample.getByText('GRADE SHEET — SAMPLE DESIGN ONLY',{exact:true}).waitFor();
    assert.match(await sample.textContent(),/GPA: —/);
    assert.ok((await page.locator('#sampleFrame').getAttribute('srcdoc')).includes('@page{size:A5 portrait'));
    await page.locator('#sampleFinal').click();
    await wait(page,()=>document.getElementById('sampleFrame').srcdoc.includes('@page{size:A4 portrait'));
    assert.equal(await page.locator('#printSheet').isDisabled(),true);
    // Same-origin avoids Chromium's sandboxed Service Worker accessor error
    // in the Playwright serviceWorkers:block harness. Scripts and modals stay forbidden.
    assert.equal(await page.locator('#sampleFrame').getAttribute('sandbox'),'allow-same-origin');
    assert.equal(await page.locator('#sampleFrame').evaluate(frame=>frame.sandbox.contains('allow-scripts')||frame.sandbox.contains('allow-modals')),false);
    await page.locator('#sampleClose').click();
    assert.equal(await page.locator('#sampleFrame').getAttribute('srcdoc'),null);
    assert.equal(await page.locator('#sampleFrame').isVisible(),false);
    assert.deepEqual(errors,[]);
   }
   // After report logout, returning to the dashboard must not restore any menu.
   await page.goto(origin+'/');
   await wait(page,()=>!document.getElementById('dashboardLogin').disabled);
   assert.equal(await page.locator('#verifiedDashboard').isVisible(),false);
   assert.equal(await page.locator('#verifiedSidebar').isVisible(),false);
   console.log('PASS browser school/report/logout for '+uid+' ('+role+')');
  }finally{await context.close()}
 }


 // Reuse the real native Attendance workspace with a confirmed calendar.
 // Only synthetic emulator records, no IEMIS website or production access.
 {
  const sid=schools[0].sid,base='schools/'+sid,student=db.doc(base+'/students/s1'),before=await student.get();
  const days=['2026-04-20','2026-04-21'];
  const rows=days.map(date=>db.doc(base+'/attendance/'+date+'_s1'));
  const previous=await Promise.all(rows.map(ref=>ref.get()));
  const a=await newSession(),v=await newSession();
  const request={mode:'attendance',examTerm:'first',context:{schoolCode:sid,year:'2083',className:'Class 1',term:'Attendance / Term',section:'All'},columns:[{subject:'Attendance',label:'Present Days(20)'}]};
  const ask=(page,req)=>page.evaluate(async req=>{try{return {ok:true,data:await window.__SMSS_IEMIS_READ_SAVED_V1__(req)}}catch(e){return {ok:false,error:String(e.message)}}},req);
  try{
   await student.update({studentIemisId:'000123'});
   for(let i=0;i<rows.length;i++)await rows[i].set({schoolId:sid,class:'1',date:days[i],studentId:'s1',present:i===0});
   for(const [session,user] of [[a,'alpha-admin'],[v,'alpha-viewer']]){
    await login(session.page,sid,user);
    await session.page.locator('.quick-action[href="./attendance.html"]').first().click();
    const view=session.page.locator('#nativeAttendance');
    await view.locator('#work').waitFor({state:'visible'});
    if(user==='alpha-viewer'){
     assert.equal((await ask(session.page,request)).ok,false);
    }else{
     assert.equal((await ask(session.page,{...request,context:{...request.context,schoolCode:schools[1].sid}})).ok,false);
     const pending=await ask(session.page,request);assert.equal(pending.ok,false);assert.match(pending.error,/Attendance Sync Calendar/);
     const panel=session.page.locator('#smss-iemis-calendar-panel');
     await panel.locator('textarea').fill(days.join('\n'));await panel.locator('input[type="checkbox"]').check();
     await panel.getByRole('button',{name:'Save Calendar'}).click();
     await panel.getByText('Calendar सुरक्षित भयो। IEMIS मा फर्केर Fetch SMSS Attendance थिच्नुहोस्।',{exact:true}).waitFor();
     session.page.once('dialog',d=>d.dismiss());assert.match((await ask(session.page,request)).error,/cancelled/);
     session.page.once('dialog',d=>d.accept());const result=await ask(session.page,request);
     assert.equal(result.ok,true,JSON.stringify(result));assert.equal(result.data.savedOnly,true);
     assert.deepEqual(result.data.grid.rows.map(r=>[r[2],r[4]]),[['000123',1]]);
     assert.equal(result.data.mode,'attendance');
    }
    await session.page.locator('#moduleWorkspaceHome').click();
    assert.equal(await session.page.evaluate(()=>typeof window.__SMSS_IEMIS_READ_SAVED_V1__),'undefined');
    assert.equal(await session.page.locator('#smss-iemis-calendar-panel').count(),0);
   }
   for(let i=0;i<rows.length;i++)assert.deepEqual((await rows[i].get()).data(),{schoolId:sid,class:'1',date:days[i],studentId:'s1',present:i===0});
   assert.deepEqual(a.errors,[]);assert.deepEqual(v.errors,[]);
   console.log('PASS real Chromium attendance Direct Sync: verified calendar, Admin consent, Viewer and foreign-school denial, saved records unchanged, disposal');
  }finally{
   await Promise.all([a.context.close(),v.context.close()]);
   await student.set(before.data());
   await Promise.all(rows.map((ref,i)=>previous[i].exists?ref.set(previous[i].data()):ref.delete()));
  }
 }
 // Direct Sync must use the exact verified saved report, including on the
 // dashboard's native Mark Entry Ledger, never unsaved inputs or foreign data.
 // All records here are synthetic, and the production network is blocked.
 {
  const sid=schools[0].sid,base='schools/'+sid,studentRef=db.doc(base+'/students/s1');
  const pointerRef=db.doc(base+'/official_marks_pointers/'+sha(JSON.stringify(['1','math','final'])));
  const viewRef=db.doc(base+'/official_read_views/'+sha(JSON.stringify(['1','math','final'])));
  const before=await studentRef.get(),pointerBefore=(await pointerRef.get()).data(),viewBefore=(await viewRef.get()).data();
  const adminSession=await newSession(),viewerSession=await newSession();
  const request={mode:'marks',examTerm:'final',context:{schoolCode:sid,year:'2083',className:'Class 1',term:'Final Term',section:'All'},columns:[{subject:'Mathematics',label:'IsAbsent'},{subject:'Mathematics',label:'No. of Learning Achievement'},{subject:'Mathematics',label:'Full Marks'},{subject:'Mathematics',label:'Obtained Learning Achievement'}]};
  const ask=(page,req)=>page.evaluate(async req=>{
   try{return {ok:true,data:await window.__SMSS_IEMIS_READ_SAVED_V1__(req)}}
   catch(error){return {ok:false,error:String(error.message)}}
  },req);
  try{
   await studentRef.update({studentIemisId:'000123'});
   for(const [session,uid] of [[adminSession,'alpha-admin'],[viewerSession,'alpha-viewer']]){
    await login(session.page,sid,uid);
    await session.page.locator('.quick-action[href="./mark-entry-ledger.html"]').first().click();
    const native=session.page.locator('#nativeGradeReport');
    await native.locator('#reportArea').waitFor({state:'visible'});
    assert.equal((await ask(session.page,request)).ok,false,'No transfer before an explicit saved-report load');
    await native.locator('#schoolClass').selectOption('1');
    await native.locator('#term').selectOption('final');
    await native.locator('button.academic-action-button').filter({hasText:'Original exam / additional report options'}).click();
    await native.locator('#reportSource').selectOption('configuredCommitted');
    await native.locator('#load').click();
    await native.locator('#ledgerArea').waitFor({state:'visible'});
    if(uid==='alpha-viewer'){
     assert.equal((await ask(session.page,request)).ok,false,'Viewer cannot send saved marks');
    }else{
     assert.equal((await ask(session.page,{...request,context:{...request.context,schoolCode:schools[1].sid}})).ok,false,'Foreign school refused before confirmation');
     session.page.once('dialog',dialog=>dialog.dismiss());
     assert.match((await ask(session.page,request)).error,/cancelled/);
     session.page.once('dialog',dialog=>dialog.accept());
     const result=await ask(session.page,request);
     assert.equal(result.ok,true,JSON.stringify(result));
     assert.equal(result.data.format,'SMSS-IEMIS-DIRECT-1');
     assert.deepEqual(result.data.grid.rows,[['1','Alpha Student','000123','','FALSE','5','20','18']]);
     assert.equal(result.data.savedOnly,true);
     await native.locator('#term').selectOption('1st');
     assert.equal((await ask(session.page,request)).ok,false,'Changed term clears the report');
    }
    await session.page.locator('#moduleWorkspaceHome').click();
    assert.equal(await session.page.evaluate(()=>typeof window.__SMSS_IEMIS_READ_SAVED_V1__),'undefined','Closed workspace removes the provider');
   }
   assert.deepEqual((await pointerRef.get()).data(),pointerBefore);
   assert.deepEqual((await viewRef.get()).data(),viewBefore);
   assert.deepEqual(adminSession.errors,[]);assert.deepEqual(viewerSession.errors,[]);
   console.log('PASS real Chromium Direct Sync: native verified report, explicit consent, Admin/Viewer, foreign scope, unchanged official marks and disposal');
  }finally{
   await Promise.all([adminSession.context.close(),viewerSession.context.close()]);
   await studentRef.set(before.data());
  }
 }
 // Reuse the existing IEMIS primary fixture, across ALL four report pages.
 // These are synthetic data only; a missing or stale review must fail closed.
 {
  const sid=schools[0].sid,base='schools/'+sid,id='1_math_final';
  const draftRef=db.doc(base+'/class_mark_drafts/'+id),reviewRef=db.doc(base+'/class_mark_draft_reviews/'+id+'/revisions/r1');
  const [previousDraft,previousReview,setting]=await Promise.all([draftRef.get(),reviewRef.get(),db.doc(base+'/mark_settings/'+id).get()]);
  const draft={format:'smss-v47-complete-class-draft-v1',state:'draft',schoolId:sid,classId:'1',subjectId:'math',examId:'final',settingsId:id,rosterCount:1,revision:1,updatedBy:'alpha-admin',updatedAt:new Date(),entries:[{studentId:'s1',isAbsent:false,values:{count:5,got:20},totalObtained:25}]};
  const {context,page,errors}=await newSession();
  try{
   await draftRef.set(draft);await reviewRef.delete();
   await login(page,sid,'alpha-admin');
   const open=async route=>{
    await page.goto(origin+'/'+route+'.html?schoolId='+sid);
    await wait(page,()=>!document.getElementById('login').disabled);
    await page.locator('#login').click();await wait(page,()=>!document.getElementById('reportArea').hidden);
    await page.locator('#schoolClass').selectOption('1');await page.locator('#term').selectOption('final');
    await page.locator('#reportSource').selectOption('reviewedDraft');
   };
   await open('grade-ledger');await page.locator('#load').click();
   await wait(page,()=>document.getElementById('message').textContent.includes('पूर्ण Grade Preview उपलब्ध छैन'));
   assert.equal(await page.locator('#exportExcel').isDisabled(),true);assert.equal(await page.locator('#printSheet').isDisabled(),true);
   const stored=(await draftRef.get()).data();
   await reviewRef.set({format:'smss-v47-private-class-review-v1',schoolId:sid,draftId:id,draft:stored,components:setting.data().components,reviewedBy:'alpha-admin',reviewedAt:new Date()});
   for(const route of ['grade-ledger','mark-ledger','mark-entry-ledger','grade-sheet']){
    await open(route);await page.locator('#load').click();
    await wait(page,()=>document.getElementById('message').textContent.includes('पुनः प्रमाणित निजी समीक्षा अभिलेख'));
    assert.match(await page.locator('#gradeOutput').textContent(),/Alpha Student/);
    assert.doesNotMatch(await page.locator('#gradeOutput').textContent(),/Beta Student/);
    await wait(page,()=>!document.getElementById('printSheet').disabled);
    assert.match(await page.frameLocator('#sheetFrame').locator('body').textContent(),/NOT VALID FOR OFFICIAL USE/);
    assert.match(await page.frameLocator('#sheetFrame').locator('body').textContent(),/GPA: 4\.00/);
   }
   await draftRef.update({revision:2});
   await page.locator('#load').click();
   await wait(page,()=>document.getElementById('message').textContent.includes('पूर्ण Grade Preview उपलब्ध छैन'));
   assert.equal(await page.locator('#gradeOutput').textContent(),'');
   assert.equal(await page.locator('#sheetFrame').getAttribute('srcdoc'),null);
   assert.equal(await page.locator('#exportExcel').isDisabled(),true);assert.equal(await page.locator('#printSheet').isDisabled(),true);
   assert.deepEqual(errors,[]);
   console.log('PASS browser reviewed Draft across all four IEMIS reports: current revision only, watermark, no cross-school student, missing/stale review denied');
  }finally{
   await context.close();
   await Promise.all([previousDraft.exists?draftRef.set(previousDraft.data()):draftRef.delete(),previousReview.exists?reviewRef.set(previousReview.data()):reviewRef.delete()]);
  }
 }
 for(const [sid,uid] of [[schools[1].sid,'alpha-viewer'],[schools[0].sid,'beta-admin']]){
  const {context,page,errors}=await newSession();try{await login(page,sid,uid,false);assert.deepEqual(errors,[])}finally{await context.close()}
 }
 // Remember only the last verified school on this browser. A remembered ID
 // is not authorization, and a failed foreign login cannot replace it.
 {
  const {context,page,errors}=await newSession();
  try{
   await page.setViewportSize({width:375,height:812});
   const alpha=schools[0].sid,beta=schools[1].sid,key='smss-v47-remembered-school-id';
   assert.equal(await page.goto(origin+'/')!==null,true);
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),null);
   await login(page,alpha,'alpha-teacher');
   assert.equal(await page.locator('#adminSystemTest').isVisible(),false);
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),alpha);
   await page.locator('#dashboardLogout').click();
   await wait(page,()=>document.getElementById('dashboardStatus').textContent.includes('Logout सफल'));
   await page.reload();await wait(page,()=>!document.getElementById('dashboardLogin').disabled);
   assert.equal(await page.locator('#dashboardSchoolField').isVisible(),false);
   assert.equal(await page.locator('#rememberedSchoolId').textContent(),alpha);
   assert.equal(await page.locator('#verifiedDashboard').isVisible(),false);
   await page.locator('#dashboardEmail').fill(email('beta-admin'));
   await page.locator('#dashboardPassword').fill(password);
   await page.locator('#dashboardLogin').click();
   await wait(page,()=>document.getElementById('dashboardStatus').textContent.includes('Login असफल'));
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),alpha);
   assert.equal(await page.locator('#verifiedDashboard').isVisible(),false);
   await page.locator('#dashboardEmail').fill(email('alpha-teacher'));
   await page.locator('#dashboardPassword').fill(password);
   await page.locator('#dashboardLogin').click();
   await wait(page,()=>!document.getElementById('verifiedDashboard').hidden);
   assert.match(await page.locator('#schoolIdentity').textContent(),/teacher/);
   await page.locator('#dashboardLogout').click();
   await wait(page,()=>document.getElementById('dashboardStatus').textContent.includes('Logout सफल'));
   await page.locator('#changeSchool').click();
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),null);
   assert.equal(await page.locator('#dashboardSchool').inputValue(),'');
   await login(page,beta,'beta-admin');
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),beta);
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
  console.log('PASS remembered school across logout/reload, foreign account denied, teacher email/password login, Change School verified');
 }
 // A fresh browser context restores only the explicitly trusted device.
 // Exported emulator state here is synthetic; no live tokens are retained.
 {
  const key='smss-v47-trusted-school-session',alpha=schools[0].sid;
  async function signInTrusted(enabled){
   const {context,page}=await newSession();
   try{
    await page.goto(origin+'/');await wait(page,()=>!document.getElementById('dashboardLogin').disabled);
    assert.equal(await page.locator('#dashboardTrustedDevice').isChecked(),false);
    if(enabled)await page.locator('#dashboardTrustedDevice').check();
    await page.locator('#dashboardSchool').fill(alpha);
    await page.locator('#dashboardEmail').fill(email('alpha-admin'));
    await page.locator('#dashboardPassword').fill(password);
    await page.locator('#dashboardLogin').click();
    await wait(page,()=>!document.getElementById('verifiedDashboard').hidden);
    assert.equal(await page.evaluate(k=>!!localStorage.getItem(k),key),enabled);
    return await context.storageState();
   }finally{await context.close()}
  }
  const trusted=await signInTrusted(true);
  // Fault injection only in the emulator SDK wrapper. Reopen a real saved
  // browser profile with a resource-exhausted verification read. The portal
  // must deny module access until the same authenticated scope rechecks.
  const recoverable=await newSession(trusted);
  try{
   await recoverable.page.addInitScript(()=>{globalThis.__v47TestQuotaReadOnce=true});
   await recoverable.page.goto(origin+'/');
   await recoverable.page.locator('#dashboardRetrySession').waitFor({state:'visible'});
   assert.equal(await recoverable.page.locator('#verifiedDashboard').isVisible(),false);
   assert.equal(await recoverable.page.locator('#verifiedSidebar').isVisible(),false);
   assert.equal(await recoverable.page.locator('#dashboardPassword').inputValue(),'');
   assert.equal(await recoverable.page.evaluate(k=>!!localStorage.getItem(k),key),true);
   await recoverable.page.locator('#dashboardRetrySession').click();
   await wait(recoverable.page,()=>!document.getElementById('verifiedDashboard').hidden);
   assert.match(await recoverable.page.locator('#schoolIdentity').textContent(),/school_admin/);
   assert.equal(await recoverable.page.locator('#dashboardRetrySession').isVisible(),false);
   // Real Admin UI, server-only synthetic-project reads and local JSON export.
   assert.equal(await recoverable.page.locator('#adminSystemTest').isVisible(),true);
   await recoverable.page.locator('#systemTestRun').click();
   await recoverable.page.locator('#systemTestDownload:enabled').waitFor({state:'visible',timeout:45000});
   const diagnosticDownload=recoverable.page.waitForEvent('download');
   await recoverable.page.locator('#systemTestDownload').click();
   const diagnosticFile=await diagnosticDownload;
   assert.equal(diagnosticFile.suggestedFilename(),'V47-System-Test.json');
   const diagnostic=JSON.parse(await readFile(await diagnosticFile.path(),'utf8'));
   assert.equal(diagnostic.finalAdminVerified,true,JSON.stringify(diagnostic.rows));
   assert.equal(diagnostic.readOnly,true);assert.equal(diagnostic.publicationAllowed,false);assert.equal(diagnostic.releaseCertified,false);
   assert.ok(diagnostic.serverRequests<=20);
   assert.equal(diagnostic.rows.filter(r=>r.kind==='synthetic'&&r.status==='PASS').length,4);
   assert.equal(diagnostic.rows.filter(r=>r.label.endsWith(' roster')&&r.status==='REVIEW'&&r.detail.includes('read skipped')).length,2);
   assert.ok(diagnostic.rows.some(r=>r.kind==='manual'&&r.status==='NOT TESTED'));
   assert.ok(!JSON.stringify(diagnostic).includes(alpha));assert.ok(!JSON.stringify(diagnostic).includes('Alpha Student'));assert.ok(!JSON.stringify(diagnostic).includes('alpha-admin'));
   console.log('PASS real Chromium Admin System Test, bounded synthetic-project server reads, local JSON export and explicit non-certification');
   assert.deepEqual(recoverable.errors,[]);
   console.log('PASS emulator quota read failure retains trusted session, denies modules until explicit verified recheck without password');
  }finally{await recoverable.context.close()}
  const restored=await newSession(trusted);
  let loggedOut;
  try{
   await restored.page.goto(origin+'/');
   await wait(restored.page,()=>!document.getElementById('verifiedDashboard').hidden);
   assert.match(await restored.page.locator('#schoolIdentity').textContent(),/school_admin/);
   await restored.page.locator('#dashboardLogout').click();
   await wait(restored.page,()=>document.getElementById('dashboardStatus').textContent.includes('Logout सफल'));
   assert.equal(await restored.page.evaluate(k=>localStorage.getItem(k),key),null);
   loggedOut=await restored.context.storageState();
   assert.deepEqual(restored.errors,[]);
  }finally{await restored.context.close()}
  async function assertSignedOut(state){
   const {context,page}=await newSession(state);
   try{
    await page.goto(origin+'/');await wait(page,()=>!document.getElementById('dashboardLogin').disabled);
    assert.equal(await page.locator('#verifiedDashboard').isVisible(),false);
    assert.equal(await page.locator('#dashboardLoginFields').isVisible(),true);
    assert.deepEqual(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null'),key),null);
   }finally{await context.close()}
  }
  await assertSignedOut(loggedOut);
  await assertSignedOut(await signInTrusted(false));
  const expired=JSON.parse(JSON.stringify(trusted));
  const item=expired.origins.find(o=>o.origin===origin).localStorage.find(x=>x.name===key);
  const record=JSON.parse(item.value);record.lastActivity=Date.now()-3600001;item.value=JSON.stringify(record);
  await assertSignedOut(expired);
  console.log('PASS private-device opt-in survives fresh browser context; logout, default session and one-hour expiry deny restore');
 }
 // Same-tab bare module URLs must reuse only the verified dashboard school
 // hint and authenticated session; neither ID nor the hint grants authority.
 for(const [school,uid,role] of [[schools[0],'alpha-admin','school_admin'],[schools[0],'alpha-viewer','viewer']]){
  const {context,page,errors}=await newSession();
  try{
   await login(page,school.sid,uid);
   assert.equal(await page.locator('#adminSystemTest').isVisible(),role==='school_admin');
   await page.goto(origin+'/school-settings.html');
   await wait(page,()=>!document.getElementById('settings').hidden);
   assert.equal(await page.locator('#iemis').textContent(),school.sid);
   assert.equal(await page.locator('#role').textContent(),role);
   assert.equal(await page.locator('#saveProfile').isVisible(),role==='school_admin');
   assert.equal(await page.locator('#password').inputValue(),'');
   // The same verified school session must survive ordinary direct links.
   for(const [route,area] of [['staff','records'],['records','recordsArea']]){
    await page.goto(origin+'/'+route+'.html');
    await wait(page,id=>!document.getElementById(id).hidden,area);
    assert.equal(await page.locator('#schoolId').inputValue(),school.sid);
    assert.equal(await page.locator('#password').inputValue(),'');
   }
   for(const [route,host,area] of [['subjects','#nativeSubjectWorkspace','catalogWork'],['exams','#nativeExams','work']]){
    await page.goto(origin+'/'+route+'.html');
    const view=page.locator(host);
    await view.locator('#'+area).waitFor({state:'visible'});
    assert.equal(await view.locator('#schoolId').inputValue(),school.sid);
    assert.equal(await view.locator('#password').isVisible(),false);
   }
   if(role==='viewer'){
    await page.goto(origin+'/marks-entry.html#settingsCreateArea');
    await wait(page,()=>!document.getElementById('verifiedDashboard').hidden);
    assert.equal(await page.locator('#nativeMarksEntry').count(),0,'Viewer bookmark cannot open Admin settings');
   }
   await page.goto(origin+'/question-paper.html');
   await wait(page,()=>document.querySelectorAll('#grade9GridLibrary details').length===11);
   if(role==='viewer')assert.equal(await page.locator('#downloadPracticeDocx').isDisabled(),true);
   await page.goto(origin+'/school-archive.html');
   await wait(page,()=>!document.getElementById('certificates').hidden);
   if(role==='school_admin'){
    await page.goto(origin+'/assignments.html');
    await wait(page,()=>!document.getElementById('work').hidden);
    assert.equal(await page.locator('#schoolId').inputValue(),school.sid);
   }
   await page.goto(origin+'/students.html');
   await wait(page,()=>!document.getElementById('recordsArea').hidden);
   assert.equal(await page.locator('#schoolId').inputValue(),school.sid);
   assert.equal(await page.locator('#createArea').isVisible(),false);
   assert.equal(await page.locator('#addStudentAction').isVisible(),role==='school_admin');
   assert.equal(await page.locator('#password').inputValue(),'');
   await page.goto(origin+'/');
   await wait(page,()=>!document.getElementById('verifiedDashboard').hidden);
   assert.match(await page.locator('#schoolIdentity').textContent(),new RegExp(school.sid));
   await page.locator('#dashboardLogout').click();
   await wait(page,()=>document.getElementById('dashboardStatus').textContent.includes('Logout सफल'));
   await page.goto(origin+'/subjects.html');
   await page.locator('#dashboardLoginForm').waitFor({state:'visible'});
   assert.equal(await page.locator('#nativeSubjectWorkspace').count(),0);
   await page.goto(origin+'/school-settings.html');
   assert.equal(await page.locator('#settings').isVisible(),false);
   assert.equal(await page.locator('#saveProfile').isDisabled(),true);
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 }
 console.log('PASS same-tab bare School Profile and Student Record routes: verified Admin/Viewer, no duplicate login, dashboard return and signed-out protection');
 // Verify actual Attendance page, default Nepal date, roster name and Viewer read-only controls.
 for(const [school,uid,role] of [[schools[0],'alpha-admin','school_admin'],[schools[0],'alpha-viewer','viewer'],[schools[1],'beta-admin','school_admin']]){
  const {context,page,errors}=await newSession();
  try{
   await login(page,school.sid,uid);
   await page.goto(origin+'/attendance.html?schoolId='+school.sid);
   await wait(page,()=>!document.getElementById('work').hidden);
   const expectedDate=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kathmandu',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
   assert.equal(await page.locator('#date').inputValue(),expectedDate);
   await page.locator('#schoolClass').selectOption('1');
   await page.locator('#rosterLoad').click();
   await wait(page,()=>document.querySelectorAll('#rosterRows tr').length===1);
   const roster=await page.locator('#rosterRows').textContent();
   assert.ok(roster.includes(school.student));assert.ok(!roster.includes(school.sid===schools[0].sid?schools[1].student:schools[0].student));
   assert.equal(await page.locator('#writeArea').isVisible(),role==='school_admin');
   assert.equal(await page.locator('#bulkArea').isVisible(),role==='school_admin');
   assert.equal(await page.locator('#teacherBulkArea').isVisible(),false);
   assert.equal(await page.locator('#rosterRows select').count(),role==='school_admin'?1:0);
   if(role==='viewer')assert.match(roster,/Read only/);
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 }
 console.log('PASS Attendance school-scoped roster, English student name, Nepal date and Viewer read-only browser controls');
 // School Admin provisions an isolated Auth account, then grants membership
 // via the existing inactive transaction. No platform role or foreign school.
 {
  const {context,page,errors}=await newSession();
  try{
   await login(page,schools[0].sid,'alpha-admin');
   await page.goto(origin+'/school-admin.html?schoolId='+schools[0].sid);
   await wait(page,()=>!document.getElementById('schoolArea').hidden);
   await page.locator('#newMemberAccount summary').click();
   const newEmail=email('alpha-new-viewer');
   await page.locator('#role').selectOption('viewer');
   await page.locator('#newMemberEmail').fill(newEmail);
   await page.locator('#newMemberPassword').fill(password);
   page.once('dialog',dialog=>dialog.accept());await page.locator('#createMemberAccount').click();
   await wait(page,()=>document.getElementById('memberUid').value.length>=6&&!document.getElementById('add').disabled);
   const newUid=await page.locator('#memberUid').inputValue();
   assert.equal((await admin.getUserByEmail(newEmail)).uid,newUid);
   assert.equal(await page.locator('#newMemberPassword').inputValue(),'');
   const membership=db.doc('schools/'+schools[0].sid+'/members/'+newUid);
   assert.equal((await membership.get()).exists,false);
   page.once('dialog',dialog=>dialog.accept());await page.locator('#add').click();
   const row=page.locator('#members tr').filter({hasText:newUid});await row.waitFor({state:'visible'});
   assert.deepEqual((await membership.get()).data(),{uid:newUid,schoolId:schools[0].sid,role:'viewer',active:false});
   const before=await newSession();try{await login(before.page,schools[0].sid,newUid,false,'1',newEmail)}finally{await before.context.close()}
   page.once('dialog',dialog=>dialog.accept());await row.getByRole('button',{name:'Activate',exact:true}).click();
   await wait(page,uid=>Array.from(document.querySelectorAll('#members tr')).some(r=>r.textContent.includes(uid)&&r.textContent.includes('Deactivate')),newUid);
   const after=await newSession();try{await login(after.page,schools[0].sid,newUid,true,'1',newEmail)}finally{await after.context.close()}
   const foreign=await newSession();try{await login(foreign.page,schools[1].sid,newUid,false,'1',newEmail)}finally{await foreign.context.close()}
   assert.equal((await db.doc('v47_super_admins/'+newUid).get()).exists,false);
   assert.equal((await db.doc('schools/'+schools[1].sid+'/members/'+newUid).get()).exists,false);
   assert.deepEqual(errors,[]);
   console.log('PASS School Admin isolated Viewer account, inactive membership, activation, tenant denial');
  }finally{await context.close()}
 }
 // Real question-paper generator and actual DOCX download, no Firestore saves.
 {
  const {context,page,errors}=await newSession();
  try{
   await login(page,schools[0].sid,'alpha-admin');
   await page.goto(origin+'/question-paper.html?schoolId='+schools[0].sid);
   await wait(page,()=>document.querySelectorAll('#grade9GridLibrary details').length===11);
   await page.locator('#generateComputer').click();
   await wait(page,()=>!document.getElementById('downloadPracticeDocx').disabled);
   const frame=page.frameLocator('#paperFrame');
   assert.match(await frame.locator('body').textContent(),/NOT AN OFFICIAL CDC QUESTION PAPER/);
   assert.equal(await frame.locator('main.sheet > ol > li').count(),25);
   const d1=page.waitForEvent('download',{timeout:30000});await page.locator('#downloadPracticeDocx').click();const file1=await d1;
   assert.match(file1.suggestedFilename(),/^UNREVIEWED-Class-9-Practice\.docx$/);
   const bytes1=await readFile(await file1.path());assert.equal(bytes1.subarray(0,2).toString(),'PK');
   assert.ok(bytes1.includes(Buffer.from('NOT AN OFFICIAL CDC QUESTION PAPER')));
   assert.ok(bytes1.includes(Buffer.from('w:orient="landscape"')));
   assert.ok(bytes1.includes(Buffer.from('w:num="2"')));
   await page.locator('#generateMathPractice').click();
   await wait(page,()=>!document.getElementById('downloadPracticeDocx').disabled);
   assert.match(await frame.locator('body').textContent(),/NOT AN OFFICIAL CDC QUESTION PAPER/);
   assert.match(await frame.locator('body').textContent(),/75/);
   const d2=page.waitForEvent('download',{timeout:30000});await page.locator('#downloadPracticeDocx').click();const file2=await d2;
   const bytes2=await readFile(await file2.path());assert.equal(bytes2.subarray(0,2).toString(),'PK');
   assert.ok(bytes2.includes(Buffer.from('NOT AN OFFICIAL CDC QUESTION PAPER')));
   assert.ok(bytes2.includes(Buffer.from('w:num="2"')));
   // Actual per-subject language controls and original curriculum generation.
   for(const [key,lang,subject] of [['science','both','Science and Technology'],['social','ne','Social Studies'],['math','both','Compulsory Mathematics'],['environment','both','Environmental Science'],['nepali','ne','Nepali'],['english','en','English'],['economics','both','Economics'],['accounting','both','Office Operation and Accounting'],['health','both','Health and Physical Education']]){
    await page.locator('#grade9CurriculumSubject').selectOption(key);
    await page.locator('#grade9CurriculumLanguage').selectOption(lang);
    const topics=page.locator('#grade9CurriculumTopics input:not([disabled])');
    assert.ok(await topics.count()>0);
    await topics.first().check();
    await page.locator('#grade9CurriculumMarks').fill('1');
    assert.equal(await page.locator('#generateGrade9Curriculum').isDisabled(),false,'Attainable one-mark selection: '+key+' '+await page.locator('#grade9CurriculumCapacity').textContent());
    await page.locator('#grade9CurriculumMarks').fill('75');
    assert.equal(await page.locator('#generateGrade9Curriculum').isDisabled(),true,'Impossible marks must remain blocked: '+key);
    await page.locator('#grade9CurriculumMarks').fill('1');
    await page.locator('#generateGrade9Curriculum').click();
    await wait(page,()=>!document.getElementById('downloadPracticeDocx').disabled);
    assert.equal(await frame.locator('main.sheet > ol > li').count(),1);
    const displaySubject=lang==='ne'?({social:'सामाजिक अध्ययन',nepali:'नेपाली'}[key]||subject):subject;
    assert.ok((await frame.locator('h2').textContent()).includes(displaySubject));
    assert.match(await frame.locator('body').textContent(),/NOT AN OFFICIAL CDC QUESTION PAPER/);
    if(['social','nepali','english'].includes(key))assert.equal(await page.locator('#grade9CurriculumLanguage option:not([disabled])').count(),1);
   }
   await page.locator('#grade9CurriculumSubject').selectOption('science');
   await page.locator('#grade9CurriculumLanguage').selectOption('both');
   await page.locator('#grade9CurriculumCoverage').selectOption('unit');
   await page.locator('#grade9SelectAll').click();
   assert.equal(await page.locator('#grade9CurriculumTopics input:checked').count(),19);
   await page.locator('#grade9CurriculumMarks').fill('75');
   assert.equal(await page.locator('#generateGrade9Curriculum').isDisabled(),false);
   await page.locator('#generateGrade9Curriculum').click();
   await wait(page,()=>!document.getElementById('downloadPracticeDocx').disabled);
   assert.match(await frame.locator('body').textContent(),/Total marks: 75/);
   await page.locator('#grade9ClearAll').click();
   assert.equal(await page.locator('#grade9CurriculumTopics input:checked').count(),0);
   assert.equal(await page.locator('#generateGrade9Curriculum').isDisabled(),true);
   console.log('PASS real browser unit selection, select all 19 science units, 75 marks and clear selection');
   console.log('PASS nine Grade 9 original curriculum subject generators and language policy');
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
  const viewer=await newSession();try{
   await login(viewer.page,schools[0].sid,'alpha-viewer');
   await viewer.page.goto(origin+'/question-paper.html?schoolId='+schools[0].sid);
   await wait(viewer.page,()=>document.querySelectorAll('#grade9GridLibrary details').length===11);
   assert.equal(await viewer.page.locator('#preview8').isDisabled(),true);
   assert.equal(await viewer.page.locator('#preview10').isDisabled(),true);
   assert.equal(await viewer.page.locator('#mathPracticeArea').isVisible(),false);
   assert.equal(await viewer.page.locator('#computerGenerateArea').isVisible(),false);
   assert.equal(await viewer.page.locator('#downloadPracticeDocx').isDisabled(),true);
   assert.deepEqual(viewer.errors,[]);
  }finally{await viewer.context.close()}
  const teacher=await newSession(),sid=schools[0].sid,uid='alpha-teacher',subjectId='question-duty-science9',base='schools/'+sid;
  const subjectRef=db.doc(base+'/subjects/'+subjectId),dutyRef=db.doc(base+'/teacher_assignments/'+[sid,uid,'9',subjectId].join(':'));
  try{
   await subjectRef.set({schoolId:sid,class:'9',name:'विज्ञान तथा प्रविधि',active:true,creditHour:4,theoryFullMarks:50,practicalFullMarks:50});
   await dutyRef.set({schoolId:sid,uid,classId:'9',subjectId,active:true});
   await login(teacher.page,sid,uid);
   const link=teacher.page.locator('#manageExamMenu a[href="./question-paper.html"]');
   if(!await link.evaluate(el=>el.closest('details').open))await teacher.page.locator('#manageExamMenu > summary').click();
   await link.click();
   const q=teacher.page.locator('#nativeQuestionPaper');
   await q.locator('#resourceArea').waitFor({state:'visible'});
   assert.deepEqual(await q.locator('#grade9CurriculumSubject option:not([disabled])').evaluateAll(a=>a.map(o=>o.value)),['science']);
   assert.equal(await q.locator('#mathPracticeArea').isVisible(),false);
   assert.equal(await q.locator('#computerGenerateArea').isVisible(),false);
   assert.equal(await q.locator('#preview8').isDisabled(),true);
   assert.equal(await q.locator('#preview10').isDisabled(),true);
   await q.locator('#grade9CurriculumTopics input:not([disabled])').first().check();
   await q.locator('#grade9CurriculumMarks').fill('1');
   await q.locator('#generateGrade9Curriculum').click();
   await q.locator('#downloadPracticeDocx:enabled').waitFor({state:'visible'});
   const download=teacher.page.waitForEvent('download',{timeout:30000});await q.locator('#downloadPracticeDocx').click();
   assert.match((await download).suggestedFilename(),/^UNREVIEWED-Class-9-Practice\.docx$/);
   await q.locator('#downloadPracticeDocx:enabled').waitFor({state:'visible'});
   await dutyRef.update({active:false});
   await q.locator('#downloadPracticeDocx').click();
   await q.locator('#downloadPracticeDocx:disabled').waitFor({state:'visible'});
   await q.locator('#message').filter({hasText:'Word निर्यात रोकियो'}).waitFor({state:'visible'});
   assert.equal(await q.locator('#grade9CurriculumArea').isVisible(),false);
   assert.equal(await q.locator('#paperFrame').getAttribute('srcdoc'),null);
   assert.deepEqual(teacher.errors,[]);
  }finally{await teacher.context.close();await dutyRef.delete();await subjectRef.delete()}
  console.log('PASS assigned Class 9 Science teacher practice and DOCX; unrelated subjects and revoked export denied');
  console.log('PASS real Question Paper browser: 11-subject library, Computer and Math generation, actual unreviewed landscape DOCX, Viewer generation denied');
 }
 // Real Staff XLSX import: same Employee ID in different schools is allowed,
 // but same-school duplicates and revoked accounts must not write anything.
 {
  const school=schools[0],foreign=schools[1],base='schools/'+school.sid,foreignBase='schools/'+foreign.sid;
  const original={schoolId:school.sid,staffId:'EXISTING-01',nameEnglish:'Existing Staff',name:'Existing Staff',position:'Teacher'};
  const foreignRecord={...original,schoolId:foreign.sid,staffId:'000071',name:'Foreign Staff',nameEnglish:'Foreign Staff'};
  await db.doc(base+'/staff/existing').set(original);
  await db.doc(foreignBase+'/staff/existing').set(foreignRecord);
  const staffRow=['000071','शिक्षक','Imported Staff','Kathmandu','Secondary','2081-01-01','Permanent','MA','Science','00123456','कार्यरत'];
  const second=['EMP-072','','Second Staff','','Primary','','','','','','कार्यरत'];
  const {context,page,errors}=await newSession();
  const upload=async rows=>{
   const blob=excelWorkbook(V46_STAFF_EXCEL_HEADERS,rows,{sheetName:'Staff'});
   await page.locator('#staffImportFile').setInputFiles({name:'staff.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(await blob.arrayBuffer())});
   await page.locator('#previewStaffImport').click();
   await wait(page,()=>!document.getElementById('previewStaffImport').disabled);
  };
  try{
   await login(page,school.sid,'alpha-admin');
   await page.goto(origin+'/staff.html?schoolId='+school.sid);
   await wait(page,()=>!document.getElementById('staffImportArea').hidden&&!document.getElementById('refresh').disabled);
   await upload([staffRow,second]);
   assert.equal(await page.locator('#saveStaffImport').isDisabled(),false,await page.locator('#staffImportSummary').textContent());
   assert.equal((await db.collection(base+'/staff').get()).size,1);
   // A cancelled confirmation never writes or invalidates the review.
   page.once('dialog',d=>d.dismiss());await page.locator('#saveStaffImport').click();
   assert.equal((await db.collection(base+'/staff').get()).size,1);
   page.once('dialog',d=>d.accept());await page.locator('#saveStaffImport').click();
   await wait(page,()=>document.getElementById('staffImportSummary').textContent.includes('2 नयाँ कर्मचारी विवरण सुरक्षित भए'));
   const records=(await db.collection(base+'/staff').get()).docs;
   assert.equal(records.length,3);
   const imported=records.find(d=>d.data().staffId==='000071').data();
   assert.deepEqual(imported,{schoolId:school.sid,staffId:'000071',name:'Imported Staff',nameEnglish:'Imported Staff',nameNepali:'शिक्षक',position:'Secondary',levelCategory:'Secondary',permanentAddress:'Kathmandu',appointmentDateBs:'2081-01-01',appointmentType:'Permanent',qualification:'MA',subject:'Science',phone:'00123456',status:'कार्यरत'});
   assert.deepEqual((await db.doc(base+'/staff/existing').get()).data(),original);
   assert.deepEqual((await db.doc(foreignBase+'/staff/existing').get()).data(),foreignRecord);
   await wait(page,()=>!document.getElementById('previewStaffImport').disabled);
   await wait(page,()=>document.getElementById('staffRows').textContent.includes('Imported Staff'));
   await page.locator('#staffRows tr').filter({hasText:'Imported Staff'}).getByRole('button',{name:'Edit',exact:true}).click();
   await wait(page,()=>!document.getElementById('staffEditArea').hidden);
   assert.equal(await page.locator('#editStaffId').inputValue(),'000071');
   await page.locator('#editStaff-email').fill('staff-profile@example.invalid');
   await page.locator('#editStaff-phone').fill('00009876');
   assert.equal(await page.locator('#saveStaffEdit').textContent(),'Update');
   page.once('dialog',d=>d.accept());await page.locator('#saveStaffEdit').click();
   await wait(page,()=>document.getElementById('message').textContent.includes('कर्मचारी विवरण सुरक्षित भयो'));
   const edit=(await db.collection(base+'/staff').get()).docs.find(d=>d.data().staffId==='000071').data();
   assert.equal(edit.email,'staff-profile@example.invalid');assert.equal(edit.phone,'00009876');assert.equal(edit.authUid,undefined);
   assert.deepEqual((await db.doc(foreignBase+'/staff/existing').get()).data(),foreignRecord);
   await upload([['emp-072',...second.slice(1)]]);
   assert.equal(await page.locator('#saveStaffImport').isDisabled(),true);
   await upload([['EMP-073',...second.slice(1)]]);
   assert.equal(await page.locator('#saveStaffImport').isDisabled(),false);
   await db.doc(base+'/members/alpha-admin').update({active:false});
   page.once('dialog',d=>d.accept());await page.locator('#saveStaffImport').click();
   await wait(page,()=>document.getElementById('staffImportSummary').textContent.includes('Import पुष्टि भएन'));
   assert.equal((await db.collection(base+'/staff').get()).size,3);
   await db.doc(base+'/members/alpha-admin').update({active:true});
   assert.deepEqual(errors,[]);
  }finally{await db.doc(base+'/members/alpha-admin').update({active:true});await context.close()}
  const viewer=await newSession();
  try{
   await login(viewer.page,school.sid,'alpha-viewer');
   await viewer.page.goto(origin+'/staff.html?schoolId='+school.sid);
   await wait(viewer.page,()=>!document.getElementById('records').hidden);
   assert.equal(await viewer.page.locator('#staffImportArea').isVisible(),false);
   assert.equal(await viewer.page.locator('#saveStaffImport').isDisabled(),true);
   await wait(viewer.page,()=>document.getElementById('staffRows').textContent.includes('Imported Staff'));
   assert.ok(!(await viewer.page.locator('#staffRows').textContent()).includes('Foreign Staff'));
   assert.deepEqual(viewer.errors,[]);
  }finally{await viewer.context.close()}
  console.log('PASS Staff XLSX import: all 11 fields, leading zeros, no overwrite, same-school duplicate, cross-school isolation, cancelled confirmation, revoked admin and Viewer read-only');
 }
 // Real XLSX upload, isolated Auth, atomic Staff link and teacher assignment.
 {
  const school=schools[0],foreign=schools[1],base='schools/'+school.sid;
  const staffRef=db.doc(base+'/staff/batch-teacher'),foreignStaff=db.doc('schools/'+foreign.sid+'/staff/batch-teacher');
  const staff={schoolId:school.sid,name:'Batch Teacher',position:'Teacher',staffId:'EMP-BATCH'};
  await staffRef.set(staff);await foreignStaff.set({...staff,schoolId:foreign.sid});
  const batchEmail=email('alpha-batch-teacher'),unmatchedEmail=email('alpha-batch-unmatched');
  const {context,page,errors}=await newSession();
  const upload=async rows=>{
   const blob=excelWorkbook(['Name','Email','Password'],rows,{sheetName:'Teacher_Accounts'});
   await page.locator('#teacherBatchFile').setInputFiles({name:'teacher-accounts.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(await blob.arrayBuffer())});
   await page.locator('#teacherBatchPreview').click();
   await wait(page,()=>!document.getElementById('teacherBatchPreview').disabled);
  };
  try{
   await login(page,school.sid,'alpha-admin');
   await page.goto(origin+'/school-admin.html?schoolId='+school.sid);
   await wait(page,()=>!document.getElementById('schoolArea').hidden);
   await page.locator('#teacherBatch summary').click();
   await upload([['Batch Teacher',batchEmail,password],['Batch Teacher',batchEmail.toUpperCase(),password]]);
   assert.equal(await page.locator('#teacherBatchCreate').isDisabled(),true);
   assert.match(await page.locator('#teacherBatchStatus').textContent(),/दोहोरिएको/);
   await assert.rejects(admin.getUserByEmail(batchEmail),e=>e.code==='auth/user-not-found');
   await upload([['Batch Teacher',batchEmail,password],['Unmatched Teacher',unmatchedEmail,password]]);
   assert.equal(await page.locator('#teacherBatchCreate').isDisabled(),false,await page.locator('#teacherBatchStatus').textContent());
   assert.match(await page.locator('#teacherBatchRows').textContent(),/Staff matched/);
   assert.match(await page.locator('#teacherBatchRows').textContent(),/No Staff match/);
   assert.ok(!(await page.locator('#teacherBatchRows').textContent()).includes(password));
   assert.equal((await staffRef.get()).data().authUid,undefined);
   await assert.rejects(admin.getUserByEmail(batchEmail),e=>e.code==='auth/user-not-found');
   page.once('dialog',dialog=>dialog.accept());await page.locator('#teacherBatchCreate').click();
   await wait(page,()=>document.getElementById('teacherBatchStatus').textContent.includes('2 निष्क्रिय सदस्यता बन्यो'));
   const linkedUid=(await admin.getUserByEmail(batchEmail)).uid,unmatchedUid=(await admin.getUserByEmail(unmatchedEmail)).uid;
   for(const uid of [linkedUid,unmatchedUid]){
    assert.deepEqual((await db.doc(base+'/members/'+uid).get()).data(),{uid,schoolId:school.sid,role:'teacher',active:false});
    assert.equal((await db.doc('schools/'+foreign.sid+'/members/'+uid).get()).exists,false);
    assert.equal((await db.doc('v47_super_admins/'+uid).get()).exists,false);
   }
   assert.deepEqual((await staffRef.get()).data(),{...staff,email:batchEmail,authUid:linkedUid});
   assert.deepEqual((await foreignStaff.get()).data(),{...staff,schoolId:foreign.sid});
   const before=await newSession();try{await login(before.page,school.sid,linkedUid,false,'1',batchEmail)}finally{await before.context.close()}
   const row=page.locator('#members tr').filter({hasText:linkedUid});await row.waitFor({state:'visible'});
   page.once('dialog',dialog=>dialog.accept());await row.getByRole('button',{name:'Activate',exact:true}).click();
   await wait(page,uid=>Array.from(document.querySelectorAll('#members tr')).some(r=>r.textContent.includes(uid)&&r.textContent.includes('Deactivate')),linkedUid);
   const after=await newSession();try{await login(after.page,school.sid,linkedUid,true,'1',batchEmail);await after.page.goto(origin+'/primary-assessment.html?schoolId='+school.sid);await wait(after.page,()=>document.getElementById('status').textContent.includes('मूल्याङ्कन जिम्मेवारी तोकिएको छैन'));assert.equal(await after.page.locator('#teacherWorksheet').isVisible(),false)}finally{await after.context.close()}
   const wrong=await newSession();try{await login(wrong.page,foreign.sid,linkedUid,false,'1',batchEmail)}finally{await wrong.context.close()}
   await page.locator('#assignmentUid').fill(linkedUid);await page.locator('#assignmentClass').selectOption('1');await page.locator('#assignmentSubject').fill('math');
   page.once('dialog',dialog=>dialog.accept());await page.locator('#assignTeacher').click();
   await wait(page,()=>!document.getElementById('assignTeacher').disabled);
   const assignment=db.doc(base+'/teacher_assignments/'+[school.sid,linkedUid,'1','math'].join(':'));
   assert.deepEqual((await assignment.get()).data(),{schoolId:school.sid,uid:linkedUid,classId:'1',subjectId:'math',active:false});
   page.once('dialog',dialog=>dialog.accept());await page.locator('#activateAssignment').click();
   await wait(page,()=>!document.getElementById('activateAssignment').disabled);
   assert.equal((await assignment.get()).data().active,true);
   const assigned=await newSession();
   try{
    await login(assigned.page,school.sid,linkedUid,true,'1',batchEmail);
    assert.equal(await assigned.page.locator('#teacherNoDutyNotice').isVisible(),false);
    assert.equal(await assigned.page.locator('.quick-action[href="./marks-entry.html"]').isVisible(),true);
    assert.equal(await assigned.page.locator('.quick-action[href="./attendance.html"]').isVisible(),true);
    await assigned.page.locator('.quick-action[href="./attendance.html"]').click();
    const av=assigned.page.locator('#nativeAttendance');
    await av.locator('#subjectAttendancePanel').waitFor({state:'visible'});
    assert.equal(await av.locator('#dailyAttendanceArea').isVisible(),false);
    assert.equal(await av.locator('#attendanceModeDaily').isVisible(),false);
    assert.equal(await av.locator('#attendanceModeSubject').getAttribute('aria-pressed'),'true');
    await av.locator('#saClass').selectOption('1');
    await av.locator('#saLoadSubjects').click();
    await av.locator('#saSubject option[value="math"]').waitFor({state:'attached'});
    await av.locator('#saSubject').selectOption('math');
    await av.locator('#saLoadStudents').click();
    await av.locator('#saStudent option[value="s1"]').waitFor({state:'attached'});
    await av.locator('#saStudent').selectOption('s1');
    await av.locator('#saLoadRecord').click();
    await av.locator('#saSaved').filter({hasText:/Not marked|Saved:/}).waitFor({state:'visible'});
    assert.equal(await av.locator('#saStatus').isEnabled(),true);
   }finally{await assigned.context.close()}
   assert.deepEqual(errors,[]);
   console.log('PASS real XLSX Teacher accounts, duplicate rejection, Staff transaction, inactive login, activation, tenant isolation and class/subject assignment');
  }finally{await context.close()}
 }
 // Real Grade 12 subject-specific private Draft entry, save and review.
 // Use temporary named-ready fixture, independent exact assignment records.
 {
  const sid=schools[0].sid,base='schools/'+sid,registry=db.doc(base),klass='12',sub='neb_sparse_browser',a='neb_sparse_a',b='neb_sparse_b',teacherUid='alpha-teacher';
  const original=(await registry.get()).data(),id=klass+'_'+sub+'_final',scope={schoolId:sid,classId:klass,subjectId:sub,examId:'final'};
  const components=[{key:'theory',name:'Theory',fullMarks:75},{key:'internal',name:'Internal',fullMarks:25}];
  const aPath=base+'/subject_assignments/'+a+':'+sub,bPath=base+'/subject_assignments/'+b+':'+sub;
  const teacherPath=base+'/teacher_mark_drafts/'+teacherUid+'/class_drafts/'+id,adminPath=base+'/class_mark_drafts/'+id,reviewPath=base+'/class_mark_draft_reviews/'+id+'/revisions/r1';
  const manifest=base+'/class_roster_manifests/'+klass;
  const fixture=new Map([
   [base+'/students/'+a,{schoolId:sid,class:klass,active:true,name:'NEB Sparse A'}],
   [base+'/students/'+b,{schoolId:sid,class:klass,active:true,name:'NEB Sparse B'}],
   [manifest,{schoolId:sid,classId:klass,version:1,ids:[a,b],names:{[a]:'NEB Sparse A',[b]:'NEB Sparse B'}}],
   [base+'/subjects/'+sub,{schoolId:sid,class:klass,active:true,name:'Custom Upper Secondary Subject',creditHour:5,theoryFullMarks:75,practicalFullMarks:25}],
   [base+'/mark_settings/'+id,{...scope,id,active:true,components}],
   [aPath,{schoolId:sid,class:klass,studentId:a,subjectId:sub}],
   [base+'/teacher_assignments/'+[sid,teacherUid,klass,sub].join(':'),{schoolId:sid,uid:teacherUid,classId:klass,subjectId:sub,active:true}]
  ]);
  const extras=[bPath,teacherPath,adminPath,reviewPath];
  const t=await newSession(),ad=await newSession();
  const login=async(page,route,uid)=>{
   await page.goto(origin+'/'+route+'.html?schoolId='+sid);await wait(page,()=>!document.getElementById('login').disabled);
   await page.locator('#email').fill(email(uid));await page.locator('#password').fill(password);await page.locator('#login').click();await wait(page,()=>!document.getElementById('work').hidden);
  };
  try{
   for(const p of [...fixture.keys(),...extras])assert.equal((await db.doc(p).get()).exists,false,p+' collision');
   const batch=db.batch();for(const [p,v] of fixture)batch.set(db.doc(p),v);await batch.commit();await registry.update({rosterManifestMode:'ready'});
   const oldMarks=(await db.collection(base+'/marks').get()).size,oldOfficial=(await db.collection(base+'/official_marks_pointers').get()).size;
   await login(t.page,'teacher-assigned-class',teacherUid);
   await t.page.locator('#classId').selectOption(klass);await t.page.locator('#draftTerm').selectOption('final');
   await wait(t.page,subject=>Array.from(document.getElementById('subjectId').options).some(o=>o.value===subject),sub);
   await t.page.locator('#subjectId').selectOption(sub);await t.page.locator('#loadTeacherDraft').click();
   await wait(t.page,()=>document.querySelectorAll('#teacherDraftRows tr').length===1);
   assert.equal(await t.page.locator('#teacherDraftRows tr').getAttribute('data-student-id'),a);
   await t.page.locator('#teacherDraftRows input[data-component="theory"]').fill('60');
   await t.page.locator('#teacherDraftRows input[data-component="internal"]').fill('20');
   await t.page.locator('#inspectTeacherDraft').click();await wait(t.page,()=>!document.getElementById('saveTeacherDraft').disabled);
   t.page.once('dialog',d=>d.accept());await t.page.locator('#saveTeacherDraft').click();
   await wait(t.page,()=>document.getElementById('teacherDraftStatus').textContent.includes('Revision 1 सुरक्षित'));
   const savedTeacher=(await db.doc(teacherPath).get()).data();
   assert.equal(savedTeacher.rosterCount,1);assert.deepEqual(savedTeacher.entries,[{studentId:a,isAbsent:false,values:{theory:60,internal:20},totalObtained:80}]);
   await t.page.locator('#loadTeacherDraft').click();await wait(t.page,()=>document.getElementById('teacherDraftStatus').textContent.includes('Draft Revision 1 सुरक्षित'));
   assert.equal(await t.page.locator('#teacherDraftRows input[data-component="theory"]').inputValue(),'60');
   await login(ad.page,'marks-entry','alpha-admin');
   await ad.page.locator('#schoolClass').selectOption(klass);await ad.page.locator('#term').selectOption('final');
   await ad.page.locator('#loadSubjects').click();await wait(ad.page,subject=>Array.from(document.getElementById('subjectId').options).some(o=>o.value===subject),sub);
   await ad.page.locator('#subjectId').selectOption(sub);await ad.page.locator('#loadClassMarks').click();
   await wait(ad.page,()=>!document.getElementById('inspectClassMarks').disabled);
   assert.equal(await ad.page.locator('#classMarkRows tr').count(),1);assert.equal(await ad.page.locator('#classMarkRows tr').getAttribute('data-student-id'),a);
   await ad.page.locator('#classMarkRows input[data-field="theory"]').fill('60');
   await ad.page.locator('#classMarkRows input[data-field="internal"]').fill('20');
   await ad.page.locator('#inspectClassMarks').click();await wait(ad.page,()=>!document.getElementById('saveClassDraft').disabled);
   ad.page.once('dialog',d=>d.accept());await ad.page.locator('#saveClassDraft').click();
   await wait(ad.page,()=>document.getElementById('classDraftStatus').textContent.includes('Revision 1 सुरक्षित भयो'));
   assert.equal(await ad.page.locator('#saveClassDraft').textContent(),'Update');
   const savedAdmin=(await db.doc(adminPath).get()).data();
   assert.equal(savedAdmin.rosterCount,1);assert.deepEqual(savedAdmin.entries,savedTeacher.entries);
   ad.page.once('dialog',d=>d.accept());await ad.page.locator('#privateClassReview').click();
   await wait(ad.page,()=>document.getElementById('privateClassReviewStatus').textContent.includes('निजी समीक्षा पुष्टि भयो'));
   assert.deepEqual((await db.doc(reviewPath).get()).data().draft,savedAdmin);
   // New assignment after the form was loaded invalidates the pinned roster.
   await ad.page.locator('#classMarkRows input[data-field="theory"]').fill('61');
   await ad.page.locator('#inspectClassMarks').click();await wait(ad.page,()=>!document.getElementById('saveClassDraft').disabled);
   await db.doc(bPath).set({schoolId:sid,class:klass,studentId:b,subjectId:sub});
   ad.page.once('dialog',d=>d.accept());await ad.page.locator('#saveClassDraft').click();
   await wait(ad.page,()=>document.getElementById('classDraftStatus').textContent.includes('Draft Save को स्थिति पुष्टि भएन'));
   assert.deepEqual((await db.doc(adminPath).get()).data(),savedAdmin);
   await db.doc(bPath).delete();
   assert.deepEqual((await db.doc(teacherPath).get()).data(),savedTeacher);
   // This is an isolated synthetic fixture. Retire only its temporary direct
   // Admin Draft/review to independently exercise the create-only Teacher handoff.
   await db.doc(reviewPath).delete();await db.doc(adminPath).delete();
   const rev=await newSession();
   try{
    const page=rev.page;await page.goto(origin+'/teacher-draft-review.html?schoolId='+sid);
    await wait(page,()=>!document.getElementById('login').disabled);
    await page.locator('#email').fill(email('alpha-admin'));await page.locator('#password').fill(password);await page.locator('#login').click();await wait(page,()=>!document.getElementById('reviewArea').hidden);
    await page.locator('#classId').selectOption(klass);await page.locator('#loadReviewAssignments').click();await wait(page,()=>!document.getElementById('reviewAssignment').disabled);
    const choice=await page.locator('#reviewAssignment option').evaluateAll((opts,uid)=>opts.find(o=>o.textContent.includes(uid)&&o.textContent.includes('Custom Upper Secondary Subject'))?.value,teacherUid);
    assert.ok(choice);await page.locator('#reviewAssignment').selectOption(choice);await page.locator('#examId').selectOption('final');
    await page.locator('#review').click();await wait(page,()=>!document.getElementById('copyDraft').disabled);
    assert.equal(await page.locator('#reviewRows tr').count(),1);
    assert.deepEqual((await page.locator('#reviewRows tr td').allTextContents()).slice(-3),['60','20','80']);
    const dl=page.waitForEvent('download',{timeout:30000});await page.locator('#exportDraft').click();const file=await dl;assert.match((await readFile(await file.path())).toString(),/DRAFT ONLY/);
    await wait(page,()=>!document.getElementById('exportDraft').disabled);
    page.once('dialog',d=>d.accept());await page.locator('#copyDraft').click();await wait(page,()=>document.getElementById('reviewStatus').textContent.includes('नयाँ Admin Draft सुरक्षित भयो'));
    const copied=(await db.doc(adminPath).get()).data();assert.deepEqual(copied.entries,savedTeacher.entries);
    await page.locator('#review').click();await wait(page,()=>!document.getElementById('approveMatchingDraft').disabled);
    assert.equal(await page.locator('#copyDraft').isDisabled(),true);
    page.once('dialog',d=>d.accept());await page.locator('#approveMatchingDraft').click();await wait(page,()=>document.getElementById('privateReviewStatus').textContent.includes('निजी समीक्षा पुष्टि भयो'));
    assert.deepEqual((await db.doc(reviewPath).get()).data().draft,copied);
    assert.deepEqual((await db.doc(teacherPath).get()).data(),savedTeacher);
    assert.deepEqual(rev.errors,[]);
    console.log('PASS actual NEB Teacher to Admin private handoff, Excel review, create-only copy and immutable matching review');
   }finally{await rev.context.close();}
   assert.equal((await db.collection(base+'/marks').get()).size,oldMarks);assert.equal((await db.collection(base+'/official_marks_pointers').get()).size,oldOfficial);
   assert.deepEqual(t.errors,[]);assert.deepEqual(ad.errors,[]);
   console.log('PASS actual NEB subject-specific Admin and Teacher private Save/reload, immutable review, stale assignment refusal and official data unchanged');
  }finally{await t.context.close();await ad.context.close();await registry.set(original);for(const p of [...extras,...fixture.keys()].reverse())await db.doc(p).delete();}
 }
 // Complete selected-class table: >100 students, empty class, fast class
 // switch and read-only Viewer action controls. Synthetic fixtures only.
 {
  const sid=schools[0].sid,base='schools/'+sid;
  const refs=Array.from({length:105},(_,i)=>db.doc(base+'/students/browser_table_'+String(i).padStart(3,'0')));
  const session=await newSession();
  try{
   const batch=db.batch();
   for(const [i,ref] of refs.entries())batch.set(ref,{schoolId:sid,class:'UKG',name:'Table Synthetic '+i,active:true,rollNo:String(i+1)});
   await batch.commit();
   const {page,errors}=session;
   await page.goto(origin+'/students.html?schoolId='+sid);
   await wait(page,()=>!document.getElementById('login').disabled);
   await page.locator('#email').fill(email('alpha-viewer'));await page.locator('#password').fill(password);await page.locator('#login').click();
   await wait(page,()=>!document.getElementById('recordsArea').hidden);
   await page.locator('#studentClassFilter').selectOption('UKG');
   await wait(page,()=>document.getElementById('count').textContent==='Class UKG · 105 students');
   assert.equal(await page.locator('#students tr').count(),105);
   assert.equal(await page.locator('#students tr').last().locator('td').first().textContent(),'105');
   assert.equal(await page.locator('#next').isVisible(),false);
   assert.equal(await page.locator('#students button').count(),0);
   await page.locator('#studentClassFilter').selectOption('LKG');
   await wait(page,()=>document.getElementById('count').textContent==='Class LKG · 0 students');
   assert.equal(await page.locator('#students tr').count(),0);
   await page.locator('#studentClassFilter').selectOption('UKG');
   await page.locator('#studentClassFilter').selectOption('LKG');
   await wait(page,()=>document.getElementById('count').textContent==='Class LKG · 0 students');
   assert.equal(await page.locator('#students tr').count(),0);
   assert.deepEqual(errors,[]);
   console.log('PASS complete selected-class Student table: 105 records across pages, empty and rapid class switching, Viewer read-only');
  }finally{await session.context.close();const batch=db.batch();for(const ref of refs)batch.delete(ref);await batch.commit();}
 }
 // Actual Student Information browser edit against the named-ready Rules.
 // Temporary synthetic record only. Restore registry and delete only fixtures.
 {
  const sid=schools[0].sid,base='schools/'+sid,registry=db.doc(base);
  const original=(await registry.get()).data(),pupil=db.doc(base+'/students/browser_edit_fixture');
  const manifest=db.doc(base+'/class_roster_manifests/12');
  assert.equal((await pupil.get()).exists,false);
  assert.equal((await manifest.get()).exists,false);
  const initial={schoolId:sid,class:'12',name:'Browser Edit Synthetic',active:true,rollNo:'4',studentNameNepali:'परीक्षण विद्यार्थी'};
  const betaRef=db.doc('schools/'+schools[1].sid+'/students/s1'),betaBefore=(await betaRef.get()).data();
  const marksBefore=(await db.collection(base+'/marks').get()).size;
  const loginStudents=async(page,uid)=>{
   await page.goto(origin+'/students.html?schoolId='+sid);
   await wait(page,()=>!document.getElementById('login').disabled);
   await page.locator('#email').fill(email(uid));await page.locator('#password').fill(password);
   await page.locator('#login').click();
   await wait(page,()=>!document.getElementById('recordsArea').hidden);
   await page.locator('#studentClassFilter').selectOption('12');
   await page.locator('#students tr[data-student-id="browser_edit_fixture"]').waitFor({state:'visible'});
   assert.equal(await page.locator('#students tr').count(),1);
   assert.equal(await page.locator('#count').textContent(),'Class 12 · 1 students');
  };
  try{
   await pupil.set(initial);
   await manifest.set({schoolId:sid,classId:'12',version:1,ids:['browser_edit_fixture'],names:{browser_edit_fixture:initial.name}});
   await registry.update({rosterManifestMode:'ready'});
   const session=await newSession();
   try{
    const {page,errors}=session;
    await loginStudents(page,'alpha-admin');
    const row=page.locator('#students tr[data-student-id="browser_edit_fixture"]');
    await row.getByRole('button',{name:'Edit',exact:true}).click();
    assert.equal(await page.locator('#editArea').isVisible(),true);
    assert.equal(await page.locator('#editName').inputValue(),initial.name);
    await page.locator('#editName').fill('Browser Corrected Synthetic');
    await page.locator('#editRoll').fill('');
    page.once('dialog',dialog=>dialog.accept());
    assert.equal(await page.locator('#saveStudentEdit').textContent(),'Update');
    await page.locator('#saveStudentEdit').click();
    await wait(page,()=>document.getElementById('editArea').hidden&&document.getElementById('message').textContent.includes('विद्यार्थीको विवरण सुरक्षित भयो'));
    assert.deepEqual((await pupil.get()).data(),{...initial,name:'Browser Corrected Synthetic',rollNo:''});
    assert.equal((await manifest.get()).data().names.browser_edit_fixture,'Browser Corrected Synthetic');
    assert.equal((await manifest.get()).data().version,2);
    await row.getByRole('button',{name:'Edit',exact:true}).click();
    const guardian=page.locator('[data-edit-student-profile="guardianName"]');
    await page.locator('#editArea .student-group-button').filter({hasText:'Basic Information'}).click();
    await page.locator('[data-edit-student-profile="section"]').fill('B');
    await page.locator('#editArea .student-group-button').filter({hasText:'Family & Contact'}).click();
    await guardian.fill('Synthetic Guardian');
    assert.equal(await page.locator('#saveStudentEdit').textContent(),'Update');
    page.once('dialog',dialog=>dialog.accept());
    await page.locator('#saveStudentEdit').click();
    await wait(page,()=>document.getElementById('editArea').hidden&&document.getElementById('message').textContent.includes('विद्यार्थीको विवरण सुरक्षित भयो'));
    assert.equal((await pupil.get()).data().guardianName,'Synthetic Guardian');
    assert.equal((await pupil.get()).data().section,'B');
    assert.equal((await manifest.get()).data().version,2,'Profile-only update must not change roster version');
    await row.getByRole('button',{name:'Edit',exact:true}).click();
    await pupil.update({rollNo:'9'}); // concurrent synthetic profile change
    await page.locator('#editRoll').fill('10');
    page.once('dialog',dialog=>dialog.accept());
    await page.locator('#saveStudentEdit').click();
    await wait(page,()=>document.getElementById('message').textContent.includes('सच्याउन सकिएन'));
    assert.equal((await pupil.get()).data().rollNo,'9');
    assert.equal((await manifest.get()).data().version,2);
    await page.locator('#cancelStudentEdit').click();
    assert.equal(await page.locator('#editArea').isVisible(),false);
    assert.deepEqual(errors,[]);
   }finally{await session.context.close()}
   const viewer=await newSession();
   try{
    await loginStudents(viewer.page,'alpha-viewer');
    assert.equal(await viewer.page.locator('#students button').count(),0);
    assert.equal(await viewer.page.locator('#createArea').isVisible(),false);
    assert.equal(await viewer.page.locator('#editArea').isVisible(),false);
    assert.deepEqual(viewer.errors,[]);
   }finally{await viewer.context.close()}
   assert.deepEqual((await betaRef.get()).data(),betaBefore);
   assert.equal((await db.collection(base+'/marks').get()).size,marksBefore);
   console.log('PASS Chromium Student Information: Admin name/optional roll edit, named manifest version, stale editor denial, Viewer read-only and foreign school/marks unchanged');
  }finally{
   await registry.set(original);
   await manifest.delete();await pupil.delete();
  }
 }
 // Trusted bootstrap proof in the actual isolated Firebase emulator.
 {
  const sid='44444004',reg=db.doc('schools/'+sid),pupil=reg.collection('students').doc('s1');
  await reg.set({id:sid,name:'Roster Bootstrap Synthetic',iemisCode:sid,active:true,rosterManifestMode:'bootstrap'});
  const args={firestore:db,schoolId:sid,projectId,emulatorHost:'127.0.0.1:8081'};
  const pupilData={schoolId:sid,class:'9',active:true,name:'Bootstrap Student',rollNo:''};
  await pupil.set({...pupilData,nameEnglish:'Conflicting alternate field'});
  try{
   await assert.rejects(bootstrapNamedRostersInEmulator(args),/reconciliation/);
   assert.equal((await reg.collection('class_roster_manifests').get()).size,0);
   assert.equal((await reg.get()).data().rosterManifestMode,'bootstrap');
   await pupil.set(pupilData);
   const collision=reg.collection('class_roster_manifests').doc('9');
   await collision.set({schoolId:sid,classId:'9',version:1,ids:[],names:{}});
   await assert.rejects(bootstrapNamedRostersInEmulator(args),/Existing roster manifest retained/);
   assert.deepEqual((await collision.get()).data().ids,[]);
   await collision.delete();
   const result=await bootstrapNamedRostersInEmulator(args);
   assert.equal(result.classes,15);assert.equal(result.students,1);
   assert.equal((await reg.get()).data().rosterManifestMode,'ready');
   assert.deepEqual((await collision.get()).data().names,{s1:pupilData.name});
   assert.deepEqual((await reg.collection('class_roster_manifests').doc('12').get()).data().ids,[]);
   assert.deepEqual((await pupil.get()).data(),pupilData);
   await assert.rejects(bootstrapNamedRostersInEmulator(args),/bootstrap lock/);
   console.log('PASS actual emulator atomic named bootstrap: all 15 classes, empty class, collision and incompatible schema refusal, existing student preserved');
   // Fresh synthetic legacy state: prove review-bound transition in one transaction.
   for(const snap of (await reg.collection('class_roster_manifests').get()).docs)await snap.ref.delete();
   await reg.update({rosterManifestMode:'legacy'});
   const plan=await previewLegacyRosterPlan({firestore:db,schoolId:sid});
   assert.equal(plan.students,1);assert.equal(plan.classes,15);assert.equal(plan.writeAuthorized,false);
   assert.equal((await reg.get()).data().rosterManifestMode,'legacy');
   assert.equal((await reg.collection('class_roster_manifests').get()).size,0);
   const reviewed={...args,confirmation:plan.confirmation,approval:'ACTIVATE SYNTHETIC ROSTERS'};
   await assert.rejects(activateReviewedLegacyRosterInEmulator({...reviewed,approval:''}),/approval/);
   await pupil.update({name:'Changed Synthetic Student'});
   await assert.rejects(activateReviewedLegacyRosterInEmulator(reviewed),/Reviewed roster changed/);
   assert.equal((await reg.collection('class_roster_manifests').get()).size,0);
   const changed=await previewLegacyRosterPlan({firestore:db,schoolId:sid});
   const activated=await activateReviewedLegacyRosterInEmulator({...reviewed,confirmation:changed.confirmation});
   assert.equal(activated.classes,15);assert.equal(activated.students,1);
   assert.equal((await reg.get()).data().rosterManifestMode,'ready');
   assert.deepEqual((await collision.get()).data().names,{s1:'Changed Synthetic Student'});
   assert.deepEqual((await pupil.get()).data(),{...pupilData,name:'Changed Synthetic Student'});
   await assert.rejects(activateReviewedLegacyRosterInEmulator({...reviewed,confirmation:changed.confirmation}),/Active legacy school required/);
   console.log('PASS exact reviewed legacy roster transition in emulator: read-only preview, no consent refusal, changed roster refusal, atomic 15 manifests and registry only, repeat refusal');

  }finally{
   const batch=db.batch();
   for(const snap of (await reg.collection('class_roster_manifests').get()).docs)batch.delete(snap.ref);
   batch.delete(pupil);batch.delete(reg);await batch.commit();
  }
 }
 // Register a third synthetic school using the actual Super Admin UI.
 const newSchoolId='33333003',newEmail=email('new-school-admin');
 {
  const {context,page,errors}=await newSession();
  try{
   await page.setViewportSize({width:375,height:812});
   await page.goto(origin+'/admin.html');
   await wait(page,()=>!document.getElementById('login').disabled);
   assert.equal(await page.locator('#adminArea').isVisible(),false);
   assert.equal(await page.locator('#connect').isVisible(),false);
   await page.locator('#email').fill(email('platform-admin'));await page.locator('#password').fill(password);
   await page.locator('#login').click();await wait(page,()=>!document.getElementById('adminArea').hidden);
   await page.locator('#newAdminAccount summary').click();await page.locator('#newAdminEmail').fill(newEmail);await page.locator('#newAdminPassword').fill(password);
   page.once('dialog',dialog=>dialog.accept());await page.locator('#createAdminAccount').click();
   try{await wait(page,()=>document.getElementById('adminUid').value.length>=6&&!document.getElementById('register').disabled)}catch(error){throw Error('Synthetic account creation failed: '+await page.locator('#accountStatus').textContent(),{cause:error})}
   assert.equal(await page.locator('#superLoginFields').isVisible(),false);
   const newUid=await page.locator('#adminUid').inputValue();
   assert.equal((await admin.getUserByEmail(newEmail)).uid,newUid);
   assert.equal(await page.locator('#newAdminPassword').inputValue(),'');
   assert.match(await page.locator('#identity').textContent(),/platform-admin/);
   assert.equal((await db.doc('schools/'+newSchoolId).get()).exists,false);
   await page.locator('#schoolId').fill(newSchoolId);assert.equal(await page.locator('#iemis').inputValue(),newSchoolId);assert.equal(await page.locator('#iemis').isVisible(),false);await page.locator('#schoolName').fill('Gamma Synthetic School');
   page.once('dialog',dialog=>dialog.accept());await page.locator('#register').click();
   const row=page.locator('#schools tr').filter({hasText:newSchoolId});
   await wait(page,id=>Array.from(document.querySelectorAll('#schools tr')).some(tr=>tr.textContent.includes(id)&&tr.textContent.includes('Inactive')),newSchoolId);
   assert.equal((await db.doc('schools/'+newSchoolId).get()).data().active,false);
   assert.equal((await db.doc('schools/'+newSchoolId+'/members/'+newUid).get()).data().role,'school_admin');
   const candidate=await newSession();try{await login(candidate.page,newSchoolId,newUid,false,'0',newEmail)}finally{await candidate.context.close()}
   page.once('dialog',dialog=>dialog.accept());await row.getByRole('button',{name:'Activate',exact:true}).click();
   await wait(page,id=>Array.from(document.querySelectorAll('#schools tr')).some(tr=>tr.textContent.includes(id)&&tr.textContent.includes('Deactivate')),newSchoolId);
   const candidate2=await newSession();try{await login(candidate2.page,newSchoolId,newUid,true,'0',newEmail)}finally{await candidate2.context.close()}
   assert.deepEqual(errors,[]);
   await db.doc('schools/legacy-browser-fixture').set({name:'Legacy synthetic school',active:true});
   await page.locator('#refresh').click();
   const legacy=page.locator('#schools tr').filter({hasText:'legacy-browser-fixture'});
   await legacy.waitFor({state:'visible'});
   assert.match(await legacy.textContent(),/Needs review/);
   assert.equal(await legacy.getByRole('button').count(),0);
   assert.equal(await page.locator('#capacityPanel').evaluate(el=>el.open),false);
   assert.equal(await legacy.locator('td').first().getAttribute('data-label'),'School ID');
   assert.equal(await legacy.evaluate(el=>getComputedStyle(el).display),'block');
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true,'Super Admin page must fit 375px viewport');
   assert.equal(await page.locator('.school-table-wrap').evaluate(el=>el.scrollWidth<=el.clientWidth),true,'School cards must fit mobile viewport');
   assert.equal(await page.locator('#schools tr').filter({hasText:newSchoolId}).getByRole('button',{name:'Deactivate'}).count(),1);
   assert.equal((await db.doc('schools/legacy-browser-fixture').get()).data().active,true);
   // Simulate returning after a suspended one-hour browser tab.
   await page.evaluate(()=>{const original=Date.now.bind(Date);Date.now=()=>original()+3600001;document.dispatchEvent(new Event('visibilitychange'));});
   await wait(page,()=>document.getElementById('adminArea').hidden);
   assert.equal(await page.locator('#schools tr').count(),0);
   assert.equal(await page.locator('#superLoginFields').isVisible(),true);
   await wait(page,()=>!document.getElementById('login').disabled);
   assert.match(await page.locator('#message').textContent(),/१ घण्टा निष्क्रिय/);
   console.log('PASS Super Admin account creation, inactive registration, blocked inactive login, activation and new-school login; malformed legacy registry shown read-only; idle session locked');
  }finally{await context.close()}
 }
 console.log('PASS real Chromium: 2 schools, 4 accounts, wrong-school login denied, shared session, Spark Grade Ledger, watermarked Grade Sheet, XLSX, logout; third school onboarding');
}finally{
 if(browser)await browser.close();
 if(server){server.closeAllConnections?.();await new Promise(r=>server.close(r))}
 await deleteApp(app);await rm(temp,{recursive:true,force:true});
}
));
     await savedShortcut.click();
     assert.deepEqual((await gridDraftRef.get()).data(),persisted,'Selecting a saved revision must not mutate it');
     assert.deepEqual((await gridReviewRef.get()).data(),gridReviewBefore,'Selecting saved subject must not confirm review');
     console.log('PASS saved subject shortcut displays exact revision and selects without writes: '+school.sid);

     assert.equal(await marks.locator('#v46GridReview').isEnabled(),true);
     page.once('dialog',d=>d.dismiss());
     await marks.locator('#v46GridReview').click();
     await marks.locator('#v46GridReviewStatus').filter({hasText:'निजी समीक्षा रद्द भयो'}).waitFor({state:'visible'});
     assert.deepEqual((await gridReviewRef.get()).data(),gridReviewBefore,'Normalized review cancel must not write');
     console.log('PASS immediate saved decimal spelling review without reload: '+school.sid);
     await marks.locator('#v46GridLoad').click();
     await gridScore.waitFor({state:'visible'});
     assert.equal(await gridScore.inputValue(),edited);
     assert.equal(await marks.locator('#v46GridSave').textContent(),'Update');
     const reviewButton=marks.locator('#v46GridReview');
     assert.equal(await reviewButton.isEnabled(),true);
     await gridScore.fill(edited==='7'?'8':'7');
     assert.equal(await reviewButton.isDisabled(),true);
     page.once('dialog',d=>d.accept());
     await marks.locator('#v46GridLoad').click();
     await gridScore.waitFor({state:'visible'});
     assert.equal(await gridScore.inputValue(),edited);
     page.once('dialog',d=>d.dismiss());
     await reviewButton.click();
     await marks.locator('#v46GridReviewStatus').filter({hasText:'निजी समीक्षा रद्द भयो'}).waitFor({state:'visible'});
     assert.deepEqual((await gridReviewRef.get()).data(),gridReviewBefore);
     page.once('dialog',d=>d.accept());
     await reviewButton.click();
     await marks.locator('#v46GridReviewStatus').filter({hasText:'निजी समीक्षा पुष्टि भयो'}).waitFor({state:'visible'});
     const reviewed=(await gridReviewRef.get()).data();
     assert.equal(reviewed.draft.revision,persisted.revision);
     assert.deepEqual(reviewed.draft,persisted);
     assert.deepEqual((await gridDraftRef.get()).data(),persisted);
     console.log('PASS grid saved subject private review, dirty/cancel guards, exact revision and no official write: '+school.sid);
     // Edit the already saved scope and commit a second revision at the same path.
     const corrected=edited==='7'?'8':'7';
     await gridScore.fill(corrected);
     assert.equal(await marks.locator('#v46GridSave').textContent(),'Update');
     page.once('dialog',d=>d.accept());
     await marks.locator('#v46GridSave').click();
     await marks.locator('#v46GridStatus').filter({hasText:'Draft Revision '+(persisted.revision+1)+' सुरक्षित भयो'}).waitFor({state:'visible'});
     const correctedDraft=(await gridDraftRef.get()).data();
     assert.equal(correctedDraft.revision,persisted.revision+1);
     assert.equal(correctedDraft.entries.length,persisted.entries.length);
     assert.equal(correctedDraft.entries[0].values.got,Number(corrected));
     assert.deepEqual((await gridReviewRef.get()).data(),reviewed,'Prior review must remain tied to original revision');
     await marks.locator('#v46GridLoad').click();
     await gridScore.waitFor({state:'visible'});
     assert.equal(await gridScore.inputValue(),corrected);
     console.log('PASS repeated Update writes same subject draft and reloads corrected marks: '+school.sid);
     assert.deepEqual((await officialRef.get()).data(),officialBefore);
     assert.deepEqual((await foreignRef.get()).data(),foreignBefore);
     await marks.locator('#term').selectOption('1st');
     console.log('PASS original grid complete-subject Draft save, reload, revision and no official or foreign change: '+school.sid);
    }finally{
     // Restore synthetic fixture so the independent report tests see their original state.
     if(gridBefore)await gridDraftRef.set(gridBefore);else await gridDraftRef.delete();
     if(gridReviewBefore)await gridReviewRef.set(gridReviewBefore);else await gridReviewRef.delete();
    }
    const tabsBefore=page.context().pages().length;
    const nestedExam=marks.locator('main > p > a[href="./exams.html"]');
    await nestedExam.evaluate(a=>a.target='_blank');
    const examPattern='**/exams.html?schoolId=*',rejectExam=route=>route.abort();
    await page.route(examPattern,rejectExam);
    try{
     const immediately=await nestedExam.evaluate(link=>{
      link.click();const root=document.getElementById('nativeExams')?.shadowRoot;
      return {mounted:!!root,hidden:root?.getElementById('work').hidden,disabled:root?.getElementById('create').disabled,terms:root?.getElementById('terms').children.length};
     });
     assert.deepEqual(immediately,{mounted:true,hidden:true,disabled:true,terms:0});
     const exams=page.locator('#nativeExams');
     await exams.locator('#work').waitFor({state:'visible'});
     await exams.locator('#message').filter({hasText:'परीक्षा अवधि:'}).waitFor({state:'visible'});
     assert.equal(await exams.locator('#create').isDisabled(),false);
     assert.equal(await exams.locator('#schoolId').inputValue(),school.sid);
     assert.equal(await page.locator('#nativeMarksEntry').count(),0);
     assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
     assert.equal(await page.locator('#manageExamMenu a[href="./exams.html"]').getAttribute('aria-current'),'page');
     assert.equal(page.context().pages().length,tabsBefore,'Internal school topic must never open another tab');
     assert.equal(new URL(page.url()).pathname,'/');
     console.log('PASS native Examination Management with fresh verified terms and Admin control');
    }finally{await page.unroute(examPattern,rejectExam)}
    await page.locator('#moduleWorkspaceHome').click();
    assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
    assert.equal(await page.locator('#verifiedOverview').isVisible(),true);
    // School Profile now renders directly in the dashboard, even if its
    // standalone HTML is unavailable. No unauthorized profile data is painted.
    const profilePattern='**/school-settings.html?schoolId=*';
    const rejectProfile=route=>route.abort();
    await page.route(profilePattern,rejectProfile);
    try{
     const immediately=await page.locator('#verifiedSidebar').getByRole('link',{name:'School Profile',exact:true}).evaluate(link=>{
      link.click();const root=document.getElementById('nativeSchoolProfile')?.shadowRoot;
      return {mounted:!!root,hidden:root?.getElementById('settings').hidden,disabled:root?.getElementById('saveProfile').disabled,name:root?.getElementById('name').textContent};
     });
     assert.deepEqual(immediately,{mounted:true,hidden:true,disabled:true,name:''});
     const profile=page.locator('#nativeSchoolProfile');
     await profile.locator('#settings').waitFor({state:'visible'});
     assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
     await profile.locator('#password').waitFor({state:'hidden'});
     assert.equal(await profile.locator('#saveProfile').isVisible(),true);
     assert.equal(await profile.locator('#iemis').textContent(),school.sid);
     assert.equal(await page.locator('#verifiedSidebar').isVisible(),true);
     console.log('PASS native School Profile immediately mounted with verified school data and admin controls');
    }finally{await page.unroute(profilePattern,rejectProfile)}
    await page.setViewportSize({width:390,height:844});
    assert.equal(await page.locator('#moduleWorkspaceMenu').isVisible(),true);
    assert.equal(new URL(page.url()).pathname,'/');
    assert.equal(await page.locator('#verifiedSidebar').isVisible(),true);
    await page.locator('#moduleWorkspaceMenu').click();
    assert.equal(await page.locator('#verifiedSidebar').isVisible(),true);
    assert.equal(await page.locator('#schoolModuleNavigation').isVisible(),true);
    assert.equal(await page.locator('#mobileMenuToggle').getAttribute('aria-expanded'),'true');
    if(!await page.locator('#studentRecordMenu').evaluate(el=>el.open))await page.locator('#studentRecordMenu > summary').click();
    const studentPattern='**/students.html?schoolId=*',rejectStudent=route=>route.abort();
    await page.route(studentPattern,rejectStudent);
    try{
     const immediately=await page.locator('#studentRecordMenu a[href="./students.html"]').evaluate(link=>{
      link.click();const root=document.getElementById('nativeStudents')?.shadowRoot;
      return {mounted:!!root,hidden:root?.getElementById('recordsArea').hidden,createHidden:root?.getElementById('createArea').hidden,rows:root?.getElementById('students').children.length};
     });
     assert.deepEqual(immediately,{mounted:true,hidden:true,createHidden:true,rows:0});
     const studentView=page.locator('#nativeStudents');
     assert.equal(await page.locator('#nativeSchoolProfile').count(),0);
     assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
     await studentView.locator('#recordsArea').waitFor({state:'visible'});
     await studentView.locator('#password').waitFor({state:'hidden'});
     await studentView.locator('#studentClassFilter').selectOption('all');
     await studentView.locator('#students tr').first().waitFor({state:'visible'});
     assert.equal(await studentView.locator('#schoolId').inputValue(),school.sid);
     assert.equal(await studentView.locator('#createArea').isVisible(),false);
     assert.equal(await studentView.locator('#editArea').isVisible(),false);
     assert.equal(await studentView.locator('#importArea').isVisible(),false);
     await studentView.locator('#addStudentAction').click();
     assert.equal(await studentView.locator('#createArea').isVisible(),true);
     assert.equal(await studentView.locator('#recordsArea').isVisible(),false);
     assert.equal(await studentView.locator('#importArea').isVisible(),false);
     await studentView.locator('#createArea .student-back').click();
     await studentView.locator('#studentExcelAction').click();
     assert.equal(await studentView.locator('#importArea').isVisible(),true);
     assert.equal(await studentView.locator('#createArea').isVisible(),false);
     assert.equal(await studentView.locator('#recordsArea').isVisible(),false);
     await studentView.locator('#importArea .student-back').click();
     assert.ok(await studentView.locator('#recordsArea').evaluate(el=>Boolean(el.compareDocumentPosition(el.getRootNode().getElementById('createArea'))&Node.DOCUMENT_POSITION_FOLLOWING)));
     assert.equal(await studentView.locator('#recordsArea .student-list-actions button').count(),3);
     const actionGeometry=await studentView.locator('#recordsArea .student-list-actions').evaluate(el=>{
      const style=getComputedStyle(el),buttons=[...el.querySelectorAll('button')].filter(b=>!b.hidden),rects=buttons.map(b=>{const r=b.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,h:r.height}});
      return {gap:style.columnGap,rowGap:style.rowGap,rects};
     });
     assert.equal(actionGeometry.gap,'8px');assert.equal(actionGeometry.rowGap,'8px');
     assert.ok(actionGeometry.rects.every(r=>r.h>=44),JSON.stringify(actionGeometry));
     for(let i=1;i<actionGeometry.rects.length;i++){
      const a=actionGeometry.rects[i-1],b=actionGeometry.rects[i];
      if(Math.abs(a.y-b.y)<2)assert.ok(b.x-a.right>=7,JSON.stringify(actionGeometry));
      else assert.ok(b.y-a.bottom>=7,JSON.stringify(actionGeometry));
     }
     console.log('PASS academic action spacing: mobile student toolbar 8px gaps and minimum 44px controls');

     assert.equal(await studentView.locator('#addStudentAction').isVisible(),true);
     await studentView.locator('#students tr').first().getByRole('button',{name:'Delete review',exact:true}).click();
     assert.match(await studentView.locator('#protectedRecordReview').textContent(),/कुनै अभिलेख परिवर्तन वा मेटाइएको छैन/);
     assert.match(await studentView.locator('#protectedRecordReview').textContent(),/स्थायी रूपमा मेटिनेछन्/);
     assert.match(await studentView.locator('#protectedRecordReview').textContent(),/स्थायी Delete अहिले सक्रिय छैन/);
     const review=studentView.locator('#protectedRecordReview');
     assert.equal(await review.getByRole('button',{name:'Cancel',exact:true}).count(),1);
     let reviewCalls=0;
     const reviewRoute='**/api/v47/delete/review';
     const mockReview=async route=>{
      reviewCalls++;const req=route.request(),body=req.postDataJSON();
      assert.equal(req.method(),'POST');assert.equal(body.schoolId,school.sid);assert.equal(body.kind,'student');
      await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({result:{format:'smss-v47-delete-review-v1',schoolId:body.schoolId,kind:body.kind,targetId:body.targetId,counts:{student_record:1,individual_record_review:2},candidateCounts:{delete:3,replace:0},blockers:[{type:'production_delete_not_enabled'}],inventoryComplete:false,writeAuthorized:false,permanentDeletion:true}})});
     };
     await page.route(reviewRoute,mockReview);
     try{
      await review.getByRole('button',{name:'Cancel',exact:true}).click();
      assert.equal(await review.count(),0);assert.equal(reviewCalls,0);
      await studentView.locator('#students tr').first().getByRole('button',{name:'Delete review',exact:true}).click();
      await review.getByRole('button',{name:'Check related records',exact:true}).click();
      await review.getByRole('status').filter({hasText:'मेटाउने प्रस्ताव: 3'}).waitFor({state:'visible'});
      assert.equal(reviewCalls,1);
      assert.match(await review.getByRole('status').textContent(),/वास्तविक स्थायी Delete सक्रिय छैन/);
      await review.getByRole('button',{name:'Cancel',exact:true}).click();
      assert.equal(await review.count(),0);
     }finally{await page.unroute(reviewRoute,mockReview);}

     const mobileList=await studentView.locator('#students').evaluate(body=>{
      const table=body.closest('table'),wrapper=table.parentElement;
      wrapper.scrollLeft=0;wrapper.scrollLeft=wrapper.scrollWidth;
      return {tableWidth:table.getBoundingClientRect().width,wrapperWidth:wrapper.clientWidth,scrollWidth:wrapper.scrollWidth,scrollLeft:wrapper.scrollLeft,pageWidth:document.documentElement.scrollWidth,viewport:innerWidth};
     });
     assert.ok(mobileList.tableWidth>=680,JSON.stringify(mobileList));assert.ok(mobileList.scrollWidth>mobileList.wrapperWidth,JSON.stringify(mobileList));assert.ok(mobileList.scrollLeft>0,JSON.stringify(mobileList));assert.ok(mobileList.pageWidth<=mobileList.viewport+2,JSON.stringify(mobileList));
     console.log('PASS V46-style student table mobile local scrolling');
     console.log('PASS native Student Information on mobile, no standalone page request, records and Admin controls gated');
    }finally{await page.unroute(studentPattern,rejectStudent)}
    assert.equal(new URL(page.url()).pathname,'/');
    assert.equal(page.context().pages().length,tabsBefore);
    assert.equal(await page.locator('#mobileMenuToggle').getAttribute('aria-expanded'),'false');
    assert.equal(await page.locator('#schoolModuleNavigation').isVisible(),false);
    assert.equal(await page.locator('#verifiedSidebar').isVisible(),true);
    assert.match(await page.locator('#moduleWorkspaceTitle').textContent(),/Student Information/);
    await page.setViewportSize({width:1280,height:800});
    assert.equal(await page.locator('#schoolModuleNavigation').isVisible(),true);
    console.log('PASS verified school workspace grows and shrinks in the same dashboard, mobile menu reachable');
    console.log('PASS nested Exam link stays in same tab, duplicate standalone heading hidden and mobile menu switches directly to Student Information');
    // Reports previously had no auto-connect on a dashboard-selected school.
    await page.locator('#reportsMenu > summary').click();
    // Block the standalone Reports page: native rendering must not request it.
    const blockedReportPage=origin+'/report-preview.html*';
    const rejectReportPage=route=>route.abort();
    await page.route(blockedReportPage,rejectReportPage);
    try{
     const immediately=await page.locator('#reportsMenu a[href="./report-preview.html"]').evaluate(link=>{
      link.click();
      const root=document.getElementById('nativeReportView')?.shadowRoot;
      return {rendered:!!root,reportHidden:root?.getElementById('report').hidden,actionDisabled:root?.getElementById('summaryRun').disabled,counts:root?.getElementById('counts').children.length};
     });
     assert.deepEqual(immediately,{rendered:true,reportHidden:true,actionDisabled:true,counts:0},'Native screen renders synchronously but does not expose unverified data');
     const native=page.locator('#nativeReportView');
     await native.waitFor({state:'visible'});
     assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0,'Reports must render in the dashboard document');
     await native.locator('#report').waitFor({state:'visible'});
     await native.locator('#password').waitFor({state:'hidden'});
     assert.equal(new URL(page.url()).pathname,'/');
     assert.match(await native.locator('#school').textContent(),new RegExp(school.sid));
     await wait(page,()=>{const d=document.getElementById('nativeReportView')?.shadowRoot;return d&&!d.getElementById('summaryRun').disabled});
     assert.equal(await native.locator('#counts tr').count(),5);
     console.log('PASS Reports native V46-style main-document rendering, no iframe or report page request, verified school controls ready');
    }finally{await page.unroute(blockedReportPage,rejectReportPage)}

    await page.locator('#moduleWorkspaceHome').click();
    assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
    assert.equal(await page.locator('#nativeReportView').count(),0,'Native report removed on Home');
    assert.equal(await page.locator('#verifiedOverview').isVisible(),true);
    const questionLink=page.locator('#manageExamMenu a[href="./question-paper.html"]');
    if(!await questionLink.evaluate(el=>el.closest('details').open))await page.locator('#manageExamMenu > summary').click();
    const routePattern='**/question-paper.html?schoolId=*',denyQuestion=route=>route.abort();
    await page.route(routePattern,denyQuestion);
    try{
     const paint=await questionLink.evaluate(link=>{
      link.click();const root=document.getElementById('nativeQuestionPaper')?.shadowRoot;
      return {mounted:!!root,hidden:root?.getElementById('resourceArea').hidden,printDisabled:root?.getElementById('printPractice').disabled};
     });
     assert.deepEqual(paint,{mounted:true,hidden:true,printDisabled:true});
     const question=page.locator('#nativeQuestionPaper');
     await question.locator('#resourceArea').waitFor({state:'visible'});
     await question.locator('#grade9GridLibrary details').first().waitFor({state:'visible'});
     assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
     assert.equal(await question.locator('#password').isVisible(),false);
     assert.equal(await question.locator('#schoolId').inputValue(),school.sid);
     assert.match(await question.locator('main > .warn').textContent(),/NOT OFFICIAL QUESTION PAPER GENERATION/);
     await page.setViewportSize({width:390,height:844});
     assert.equal(await question.locator('#resourceArea').isVisible(),true);
     await page.setViewportSize({width:1280,height:800});
     await page.locator('#moduleWorkspaceHome').click();
     assert.equal(await question.count(),0);
     console.log('PASS native Question Paper immediate shell, verified resources and mobile');
    }finally{await page.unroute(routePattern,denyQuestion)}
    // Users & Roles mounts immediately, but no privileged fields before live verification.
    const adminPattern='**/school-admin.html?schoolId=*',denyAdmin=route=>route.abort();
    await page.route(adminPattern,denyAdmin);
    try{
     const link=page.locator('#verifiedSidebar a[href="./school-admin.html"]').first();
     const paint=await link.evaluate(el=>{el.click();const root=document.getElementById('nativeSchoolAdmin')?.shadowRoot;return {mounted:!!root,hidden:root?.getElementById('schoolArea').hidden,loginHidden:root?.getElementById('connect').closest('section').hidden}});
     assert.deepEqual(paint,{mounted:true,hidden:true,loginHidden:true});
     const view=page.locator('#nativeSchoolAdmin');
     await view.locator('#schoolArea').waitFor({state:'visible'});
     await view.locator('#members tr').first().waitFor({state:'visible'});
     const adminOldViewport=page.viewportSize();
     await page.setViewportSize({width:375,height:812});
     try{
      const memberLayout=await view.locator('#members').evaluate(body=>{
       const table=body.closest('table'),wrap=table.parentElement;wrap.scrollLeft=0;wrap.scrollLeft=wrap.scrollWidth;
       return {tableWidth:table.getBoundingClientRect().width,width:wrap.clientWidth,scrollWidth:wrap.scrollWidth,scrollLeft:wrap.scrollLeft,pageWidth:document.documentElement.scrollWidth,viewport:innerWidth};
      });
      assert.ok(memberLayout.tableWidth>=680,JSON.stringify(memberLayout));assert.ok(memberLayout.scrollWidth>memberLayout.width,JSON.stringify(memberLayout));assert.ok(memberLayout.scrollLeft>0,JSON.stringify(memberLayout));assert.ok(memberLayout.pageWidth<=memberLayout.viewport+2,JSON.stringify(memberLayout));
      console.log('PASS V46-style school member list local mobile scrolling');
     }finally{if(adminOldViewport)await page.setViewportSize(adminOldViewport)}
     assert.match(await view.locator('#schoolTitle').textContent(),new RegExp(school.sid));
     assert.match(await view.locator('#members').textContent(),new RegExp(school.accounts[0][0]));
     assert.doesNotMatch(await view.locator('#members').textContent(),new RegExp(schools.find(other=>other.sid!==school.sid).accounts[0][0]));
     assert.equal(await view.locator('#connect').isVisible(),false);
     assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
     await page.setViewportSize({width:390,height:844});
     assert.equal(await view.locator('#schoolArea').isVisible(),true);
     assert.equal(await view.locator('#teacherBatchFile').isVisible(),false);
     await view.locator('button[aria-controls="teacherBatch"]').click();
     assert.equal(await view.locator('#teacherBatchFile').isVisible(),true);
     await page.setViewportSize({width:1280,height:800});
     await page.locator('#moduleWorkspaceHome').click();
     assert.equal(await view.count(),0);
     console.log('PASS native Users & Roles school scope, verified member list, no duplicate login and mobile');
    }finally{await page.unroute(adminPattern,denyAdmin)}
    console.log('PASS Admin Marks Entry, School Profile and read-only Question Paper Resources in persistent dashboard, duplicate login hidden and Home clears child');
   }
   if(role==='school_admin'||role==='viewer'){
    const pattern='**/school-archive.html?schoolId=*',deny=route=>route.abort();
    await page.route(pattern,deny);
    try{
     const link=page.locator('#verifiedSidebar a[href="./school-archive.html"]').first();
     const paint=await link.evaluate(el=>{el.click();const root=document.getElementById('nativeSchoolArchive')?.shadowRoot;return {mounted:!!root,certHidden:root?.getElementById('certificates').hidden,galleryHidden:root?.getElementById('gallery').hidden,refreshDisabled:root?.getElementById('refresh').disabled}});
     assert.deepEqual(paint,{mounted:true,certHidden:true,galleryHidden:true,refreshDisabled:true});
     const view=page.locator('#nativeSchoolArchive');
     await view.locator('#certificates').waitFor({state:'visible'});
     assert.equal(await view.locator('#gallery').isVisible(),false);
     assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
     assert.equal(await view.locator('#rows tr').count(),1);
     assert.match(await view.locator('#rows').textContent(),new RegExp('TEST/'+school.sid));
     assert.equal(await view.locator('#photos img').count(),0);
     await view.locator('#rows button').click();
     await view.locator('#printArea').waitFor({state:'visible'});
     assert.match(await view.locator('#certificatePrint').textContent(),/ARCHIVED RECORD COPY/);
     assert.equal(await view.locator('.archive-watermarks span').count(),36);
     assert.equal(await view.locator('.archive-logo').count(),1);
     assert.equal(await view.locator('.archive-logo-watermark').count(),1);
     assert.equal(await view.locator('.archive-logo').getAttribute('src'),await view.locator('.archive-logo-watermark').getAttribute('src'));
     assert.equal(await view.locator('.archive-ornament').count(),1);
     assert.equal(await view.locator('.archive-watermarks span').first().textContent(),school.name);
     assert.equal(await view.locator('.archive-watermarks span').first().evaluate(el=>getComputedStyle(el).transform),'none');
     assert.equal(await view.locator('#certificatePrint').evaluate(el=>el.classList.contains('archive-landscape')),true);
     await page.evaluate(()=>{window.__archivePrint=null;window.print=()=>{window.__archivePrint={text:document.getElementById('nativeArchivePrint')?.textContent,isolated:document.body.classList.contains('native-archive-printing')}}});
     await view.locator('#print').click();await wait(page,()=>!!window.__archivePrint);
     const archivePrint=await page.evaluate(()=>window.__archivePrint);
     assert.equal(archivePrint.isolated,true);
     assert.match(archivePrint.text,new RegExp('TEST/'+school.sid));
     assert.match(archivePrint.text,/ARCHIVED RECORD COPY/);
     assert.equal(await page.locator('#nativeArchivePrint').count(),0);
     assert.equal(await page.locator('body').evaluate(el=>el.classList.contains('native-archive-printing')),false);
     await view.locator('#closePrint').click();
     assert.equal(await view.locator('#printArea').isVisible(),false);
     await page.setViewportSize({width:390,height:844});
     assert.equal(await view.locator('#certificates').isVisible(),true);
     assert.equal(await view.locator('#gallery').isVisible(),false);
     await page.setViewportSize({width:1280,height:800});
     await page.locator('#moduleWorkspaceHome').click();
     assert.equal(await view.count(),0);
     await page.locator('#verifiedSidebar a[href="./school-archive.html#gallery"]').first().evaluate(el=>el.click());
     await view.locator('#gallery').waitFor({state:'visible'});
     assert.equal(await view.locator('#certificates').isVisible(),false);
     assert.equal(await view.locator('#photos img').count(),1);
     assert.equal(await view.locator('#rows button').count(),0);
     assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
     await page.locator('#moduleWorkspaceHome').click();
     assert.equal(await view.count(),0);
     console.log('PASS native Certificates and Gallery verified role, mobile and cleanup: '+role);
    }finally{await page.unroute(pattern,deny)}
   }
   if(role==='school_admin'||role==='viewer'){
    const pattern='**/attendance.html?schoolId=*',deny=route=>route.abort();
    await page.route(pattern,deny);
    try{
     const paint=await page.locator('.quick-action[href="./attendance.html"]').evaluate(link=>{
      link.click();const root=document.getElementById('nativeAttendance')?.shadowRoot;
      return {mounted:!!root,hidden:root?.getElementById('work').hidden,writeHidden:root?.getElementById('writeArea').hidden,rows:root?.getElementById('rows').children.length};
     });
     assert.deepEqual(paint,{mounted:true,hidden:true,writeHidden:true,rows:0});
     const view=page.locator('#nativeAttendance');
     await view.locator('#work').waitFor({state:'visible'});
     await view.locator('#message').filter({hasText:'कक्षा र मितिअनुसार हाजिरी लोड भयो'}).waitFor({state:'visible'});
     assert.equal(await view.locator('#writeArea').isVisible(),role==='school_admin');
     assert.equal(await view.locator('#bulkArea').isVisible(),role==='school_admin');
     assert.ok(await view.locator('#rosterCount').evaluate(el=>Boolean(el.compareDocumentPosition(el.getRootNode().getElementById('writeArea'))&Node.DOCUMENT_POSITION_FOLLOWING)));
     assert.equal(await view.locator('.attendance-bs-controls #attendanceBsApply').isVisible(),true);
     assert.equal(await view.locator('#schoolId').inputValue(),school.sid);
     assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
     assert.equal(await view.locator('#attendanceModeDaily').getAttribute('aria-pressed'),'true');
     assert.equal(await view.locator('#subjectAttendancePanel').isVisible(),false);
     await view.locator('#attendanceModeHistory').click();
     assert.equal(await view.locator('#dailyAttendanceArea').isVisible(),false);
     assert.equal(await view.locator('#legacyAttendance').isVisible(),true);
     // Synthetic V46 batch only; verify read filters without changing any saved status.
     const historyDate=await view.locator('#legacyDate').inputValue();
     const historyDoc=db.doc('schools/'+school.sid+'/attendance/history_filter_fixture');
     const historyBefore=(await historyDoc.get()).data();
     const historyBatch={schoolId:school.sid,date:historyDate,className:'Class 1',section:'A',attendanceType:'subject',subject:'Filter test subject',academicYear:'2083',students:[{studentId:'s1',studentName:'Filter Leave',status:'leave',remark:'Leave note'},{studentId:'s2',studentName:'Filter Present',status:'present',remark:''}],totalStudents:2,presentCount:1,absentCount:0,leaveCount:1};
     try{
      await historyDoc.set(historyBatch);
      await view.locator('#legacyTypeFilter').selectOption('subject');
      await view.locator('#legacySubjectFilter').fill('Filter test subject');
      await view.locator('#legacyStatusFilter').selectOption('leave');
      await view.locator('#legacyLoad').click();
      await view.locator('#legacyRows tr').filter({hasText:'Filter Leave'}).waitFor({state:'visible'});
      assert.equal(await view.locator('#legacyRows tr').count(),1);
      assert.equal(await view.locator('#legacyRows tr').filter({hasText:'Filter Present'}).count(),0);
      await view.locator('#legacyStatusFilter').selectOption('present');
      assert.equal(await view.locator('#legacyRows tr').count(),0);
      await view.locator('#legacyLoad').click();
      await view.locator('#legacyRows tr').filter({hasText:'Filter Present'}).waitFor({state:'visible'});
      assert.deepEqual((await historyDoc.get()).data(),historyBatch);
     }finally{if(historyBefore)await historyDoc.set(historyBefore);else await historyDoc.delete();}
     await view.locator('#attendanceModeSubject').click();
     assert.equal(await view.locator('#legacyAttendance').isVisible(),false);
     const sa=view.locator('#subjectAttendancePanel');
     assert.equal(await sa.locator('#saSave').isVisible(),role==='school_admin');
     await sa.locator('#saClass').selectOption('1');
     await sa.locator('#saDate').fill('2026-12-08');
     await sa.locator('#saBsDate').fill('2083-08-30');
     await sa.locator('#saBsApply').click();
     assert.equal(await sa.locator('#saDate').inputValue(),'2026-12-08');
     await sa.locator('#saBsDate').fill('2083-08-23');
     await sa.locator('#saBsApply').click();
     assert.equal(await sa.locator('#saDate').inputValue(),'2026-12-09');
     await sa.locator('#saDate').fill('2026-12-08');
     assert.equal(await sa.locator('#saBsDate').inputValue(),'2083-08-22');
     const subjectDoc=db.doc('schools/'+school.sid+'/subject_attendance/1/subjects/math/days/2026-12-08/students/s1');
     const previousSubject=(await subjectDoc.get()).data();
     const dailyDoc=db.doc('schools/'+school.sid+'/attendance/2026-12-08_s1');
     const previousDaily=(await dailyDoc.get()).data();
     try{
      if(role==='viewer')await subjectDoc.set({schoolId:school.sid,classId:'1',subjectId:'math',date:'2026-12-08',studentId:'s1',status:'leave',remark:'Viewer fixture',revision:1,updatedBy:'fixture'});
      await sa.locator('#saLoadSubjects').click();
      await sa.locator('#saSubject option[value="math"]').waitFor({state:'attached'});
      await sa.locator('#saSubject').selectOption('math');
      await sa.locator('#saLoadStudents').click();
      await sa.locator('#saStudent option[value="s1"]').waitFor({state:'attached'});
      await sa.locator('#saStudent').selectOption('s1');
      await sa.locator('#saLoadRecord').click();
      await sa.locator('#saSaved').filter({hasText:role==='viewer'?'Saved: leave':'Not marked'}).waitFor({state:'visible'});
      if(role==='school_admin'){
       await sa.locator('#saStatus').selectOption('leave');await sa.locator('#saRemark').fill('Synthetic leave');
       assert.equal(await sa.locator('#saSave').textContent(),'Save');
       page.once('dialog',d=>d.accept());await sa.locator('#saSave').click();
       await sa.locator('#saSaved').filter({hasText:'Saved: leave'}).waitFor({state:'visible'});
       assert.equal((await subjectDoc.get()).data().remark,'Synthetic leave');
       await sa.locator('#saStatus').selectOption('present');
       assert.equal(await sa.locator('#saSave').textContent(),'Update');
       page.once('dialog',d=>d.accept());await sa.locator('#saSave').click();
       await sa.locator('#saSaved').filter({hasText:'Saved: present'}).waitFor({state:'visible'});
       assert.equal((await subjectDoc.get()).data().revision,2);
       await sa.locator('#saPageLoad').click();
       const row=sa.locator('#saPageRows tr[data-student-id="s1"]');
       await row.waitFor({state:'visible'});
       assert.match(await row.textContent(),/present/);
       await row.locator('select').selectOption('absent');
       await row.locator('input').fill('Class page correction');
       assert.equal(await sa.locator('#saPageSave').textContent(),'Update');
       page.once('dialog',d=>d.accept());await sa.locator('#saPageSave').click();
       await sa.locator('#saPageMessage').filter({hasText:'1 विद्यार्थी सुरक्षित भए'}).waitFor({state:'visible'});
       assert.equal((await subjectDoc.get()).data().revision,3);
       assert.equal((await subjectDoc.get()).data().remark,'Class page correction');
       await row.locator('select').selectOption('leave');
       await sa.locator('#saBsDate').fill('2083-08-23');
       page.once('dialog',d=>d.dismiss());
       await sa.locator('#saBsApply').click();
       assert.equal(await sa.locator('#saDate').inputValue(),'2026-12-08');
       assert.equal(await row.locator('select').inputValue(),'leave');
       await row.locator('select').selectOption('');
      }else{
       assert.equal(await sa.locator('#saStatus').isDisabled(),true);
       await sa.locator('#saPageLoad').click();
       const row=sa.locator('#saPageRows tr[data-student-id="s1"]');
       await row.waitFor({state:'visible'});
       assert.match(await row.textContent(),/leave/);
       assert.equal(await row.locator('select').isDisabled(),true);
       assert.equal(await sa.locator('#saPageSave').isVisible(),false);
      }
      assert.deepEqual((await dailyDoc.get()).data(),previousDaily);
     }finally{if(previousSubject)await subjectDoc.set(previousSubject);else await subjectDoc.delete();}
     await view.locator('#attendanceModeDaily').click();
     assert.equal(await sa.isVisible(),false);
     const originalAd=await view.locator('#date').inputValue();
     await view.locator('#attendanceBsDate').fill('2083-08-30');
     await view.locator('#attendanceBsApply').click();
     assert.equal(await view.locator('#date').inputValue(),originalAd);
     await view.locator('#attendanceBsDate').fill('2083-08-23');
     await view.locator('#attendanceBsApply').click();
     assert.equal(await view.locator('#date').inputValue(),'2026-12-09');
     await view.locator('#message').filter({hasText:'कक्षा र मितिअनुसार हाजिरी लोड भयो'}).waitFor({state:'visible'});
     assert.equal(await view.locator('#attendanceBsDate').inputValue(),'2083-08-23');
     if(role==='school_admin'){
      await view.locator('#schoolClass').selectOption('1');
      await view.locator('#rosterLoad').click();
      const selection=view.locator('#rosterRows select').first();
      await selection.waitFor({state:'visible'});
      const date=await view.locator('#date').inputValue();
      const fixture=db.doc('schools/'+school.sid+'/attendance/'+date+'_s1'),previous=(await fixture.get()).data();
      const stored={schoolId:school.sid,class:'1',date,studentId:'s1',present:false};
      try{
       await fixture.set(stored);
       await view.locator('#load').click();
       const savedCell=view.locator('[data-saved-attendance="s1"]');
       await savedCell.filter({hasText:'Absent'}).waitFor({state:'visible'});
       assert.equal(await selection.inputValue(),'');
       await selection.selectOption('true');
       assert.equal(await savedCell.textContent(),'Absent');
       assert.deepEqual((await fixture.get()).data(),stored,'Selecting a new status does not overwrite the saved attendance');
       await selection.selectOption('');
       const savedRow=view.locator('#rows tr').filter({hasText:'s1'});
       await savedRow.getByRole('button',{name:'Edit',exact:true}).click();
       assert.equal(await view.locator('#studentId').inputValue(),'s1');
       assert.equal(await view.locator('#present').inputValue(),'false');
       assert.equal(await view.locator('#save').textContent(),'Update');
       await view.locator('#present').selectOption('true');
       await view.locator('#save').click();
       await savedCell.filter({hasText:'Present'}).waitFor({state:'visible'});
       assert.equal((await fixture.get()).data().present,true);
       assert.equal(await view.locator('#save').textContent(),'Update');
       await savedRow.getByRole('button',{name:'Edit',exact:true}).click();
       await fixture.update({present:false}); // another synthetic session changes the row
       await view.locator('#present').selectOption('true');
       await view.locator('#save').click();
       await view.locator('#message').filter({hasText:'हाजिरी अर्को अनुरोधबाट परिवर्तन भएको छ'}).waitFor({state:'visible'});
       assert.equal((await fixture.get()).data().present,false,'Stale daily Edit must not overwrite concurrent attendance');
       await view.locator('#load').click();
       await savedCell.filter({hasText:'Absent'}).waitFor({state:'visible'});
       await savedRow.getByRole('button',{name:'Edit',exact:true}).click();
       await view.locator('#present').selectOption('true');await view.locator('#save').click();
       await savedCell.filter({hasText:'Present'}).waitFor({state:'visible'});
       assert.equal((await fixture.get()).data().present,true);
       console.log('PASS existing daily attendance Edit, stale rejection, reload and Update at same document');
      }finally{if(previous)await fixture.set(previous);else await fixture.delete();}
      await selection.selectOption('true');
      await view.locator('#attendanceBsDate').fill('2083-08-24');
      page.once('dialog',d=>d.dismiss());
      await view.locator('#attendanceBsApply').click();
      assert.equal(await view.locator('#date').inputValue(),date);
      assert.equal(await view.locator('#attendanceBsDate').inputValue(),'2083-08-23');
      assert.equal(await selection.inputValue(),'true');
      page.once('dialog',d=>d.dismiss());
      await view.locator('#date').fill(date==='2080-01-01'?'2080-01-02':'2080-01-01');
      assert.equal(await view.locator('#date').inputValue(),date);
      assert.equal(await selection.inputValue(),'true');
      page.once('dialog',d=>d.dismiss());
      await view.locator('#schoolClass').selectOption('2');
      assert.equal(await view.locator('#schoolClass').inputValue(),'1');
      assert.equal(await selection.inputValue(),'true');
      page.once('dialog',d=>d.dismiss());
      await view.locator('#rosterLoad').click();
      assert.equal(await selection.inputValue(),'true');
      page.once('dialog',d=>d.dismiss());
      await page.locator('#moduleWorkspaceHome').click();
      assert.equal(await view.count(),1);
      assert.equal(await selection.inputValue(),'true');
      page.once('dialog',d=>d.accept());
     }
     await page.locator('#moduleWorkspaceHome').click();
     assert.equal(await view.count(),0);
     console.log('PASS native Attendance immediate shell and verified controls: '+role);
    }finally{await page.unroute(pattern,deny)}
   }
   if(role==='school_admin'||role==='viewer'){
    for(const route of ['mark-entry-ledger','mark-ledger','grade-ledger','grade-sheet']){
     const pattern='**/'+route+'.html?schoolId=*',deny=route=>route.abort();
     await page.route(pattern,deny);
     try{
      const paint=await page.locator('.quick-action[href="./'+route+'.html"]').first().evaluate(link=>{
       link.click();const element=document.getElementById('nativeGradeReport'),root=element?.shadowRoot;
       return {route:element?.dataset.route,hidden:root?.getElementById('reportArea').hidden,printDisabled:root?.getElementById('printSheet').disabled,exportDisabled:root?.getElementById('exportExcel').disabled};
      });
      assert.deepEqual(paint,{route,hidden:true,printDisabled:true,exportDisabled:true});
      const view=page.locator('#nativeGradeReport');
      await view.locator('#reportArea').waitFor({state:'visible'});
      assert.equal(await view.locator('#nativeAcademicPresentation').count(),1);
      assert.equal(await view.locator('#load').isVisible(),true);
      assert.equal(await view.locator('#historicalReference').isVisible(),false);
      assert.equal(await view.locator('#reportSource').isVisible(),true);
      assert.equal(await view.locator('.report-filters select:visible').count(),3);
      assert.equal(await view.locator('.report-compact-notice').isVisible(),true);
      assert.equal(await view.locator('.report-tabs a[aria-current="page"]').getAttribute('href'),'./'+route+'.html');
      assert.equal(await view.locator('#schoolClass').isVisible(),true);
      assert.equal(await view.locator('#term').isVisible(),true);
      if(route==='grade-sheet')assert.equal(await view.locator('#layoutSampleArea').isVisible(),false);

      assert.equal(await view.locator('#schoolId').inputValue(),school.sid);
      assert.match(await view.locator('#verifiedLabel').textContent(),new RegExp(' · '+role+'$'));
      for(const source of ['draft','reviewedDraft','configuredDraft','configuredGradeDraft']){
       const option=view.locator('#reportSource option[value="'+source+'"]');
       if(await option.count())assert.equal(await option.evaluate(el=>el.disabled),role!=='school_admin','Native '+route+' '+source+' role restriction');
      }
      assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
      assert.equal(await view.locator('#password').isVisible(),false);
      if(route==='mark-entry-ledger'){
       await view.locator('#schoolClass').selectOption('1');
       await view.locator('#term').selectOption('1st');
       await view.locator('button.academic-action-button').filter({hasText:'Original exam / additional report options'}).click();
       assert.equal(await view.locator('#historicalReference').isVisible(),true);
       await view.locator('#reportSource').selectOption('legacy');
       assert.equal(await view.locator('#partialHistorical').isEnabled(),true);
       await view.locator('#partialHistorical').check();
       await view.locator('#load').click();
       await view.locator('#partialHistoryArea').waitFor({state:'visible'});
       assert.ok((await view.locator('#partialHistoryTable').textContent()).includes(school.student));
       // Physical mobile screenshot regression: readable cells and local horizontal overflow, not page overflow.
       const oldViewport=page.viewportSize();await page.setViewportSize({width:375,height:812});
       try{
        const layout=await view.locator('#partialHistoryTable').evaluate(el=>{const t=el.querySelector('table'),cells=[...t.querySelectorAll('th,td')],before=el.scrollLeft;el.scrollLeft=1000;return {width:el.clientWidth,scrollWidth:el.scrollWidth,scrollLeft:el.scrollLeft,before,minCell:Math.min(...cells.map(c=>c.getBoundingClientRect().width)),wrap:getComputedStyle(cells[0]).overflowWrap,wordBreak:getComputedStyle(cells[0]).wordBreak,pageWidth:document.documentElement.scrollWidth,viewport:innerWidth}});
        // The narrow emulator fixture may fit without scrolling. Verify its readability first.
        assert.ok(layout.minCell>=80);assert.equal(layout.wrap,'normal');assert.equal(layout.wordBreak,'normal');assert.ok(layout.pageWidth<=layout.viewport+2,JSON.stringify(layout));
        if(layout.scrollWidth>layout.width)assert.ok(layout.scrollLeft>layout.before,JSON.stringify(layout));
        // Exercise a genuinely wide ledger in the SAME rendered container using transient synthetic columns.
        // Never write these cells to Auth/Firestore or modify the saved report.
        const wide=await view.locator('#partialHistoryTable').evaluate(el=>{
         const table=el.querySelector('table'),added=[],savedScroll=el.scrollLeft;
         try{
          for(const row of table.rows)for(let i=0;i<8;i++){
           const cell=document.createElement(row.cells[0]?.tagName==='TH'?'th':'td');
           cell.textContent=row.cells[0]?.tagName==='TH'?'Synthetic subject '+(i+1):'25';
           row.append(cell);added.push(cell);
          }
          el.scrollLeft=0;const before=el.scrollLeft;el.scrollLeft=el.scrollWidth;
          return {width:el.clientWidth,scrollWidth:el.scrollWidth,before,scrollLeft:el.scrollLeft,minCell:Math.min(...added.map(c=>c.getBoundingClientRect().width)),pageWidth:document.documentElement.scrollWidth,viewport:innerWidth,wrap:getComputedStyle(added[0]).overflowWrap,wordBreak:getComputedStyle(added[0]).wordBreak};
         }finally{for(const cell of added)cell.remove();el.scrollLeft=savedScroll}
        });
        assert.ok(wide.scrollWidth>wide.width,JSON.stringify(wide));assert.ok(wide.scrollLeft>wide.before,JSON.stringify(wide));assert.ok(wide.minCell>=80,JSON.stringify(wide));assert.equal(wide.wrap,'normal');assert.equal(wide.wordBreak,'normal');assert.ok(wide.pageWidth<=wide.viewport+2,JSON.stringify(wide));
        const filter=await view.locator('#reportSource').evaluate(el=>({right:el.getBoundingClientRect().right,viewport:innerWidth}));assert.ok(filter.right<=filter.viewport+1,JSON.stringify(filter));
       }finally{if(oldViewport)await page.setViewportSize(oldViewport)}
       console.log('PASS 375px native historical ledger readable columns and contained horizontal scrolling: '+role);
       assert.equal(await view.locator('#ledgerArea').isVisible(),false);
       assert.equal(await view.locator('#sheetArea').isVisible(),false);
       assert.equal(await view.locator('#exportExcel').isDisabled(),true);
       assert.equal(await view.locator('#exportIemisTransfer').isDisabled(),true);
       assert.equal(await view.locator('#printSheet').isDisabled(),true);
       await view.locator('#reportSource').selectOption('configuredCommitted');
       assert.equal(await view.locator('#partialHistoryArea').isVisible(),false);
       assert.equal(await view.locator('#partialHistoryTable').textContent(),'');
       console.log('PASS native dashboard historical entry inventory and source reset: '+role);
       // The V46-style report tabs keep only common class/term preferences.
       await view.locator('#schoolClass').selectOption('2');
       await view.locator('#term').selectOption('2nd');
       await view.locator('.report-tabs a[href="./grade-ledger.html"]').click();
       const next=page.locator('#nativeGradeReport[data-route="grade-ledger"]');
       await next.locator('#reportArea').waitFor({state:'visible'});
       assert.equal(await next.locator('#schoolClass').inputValue(),'2');
       assert.equal(await next.locator('#term').inputValue(),'2nd');
       assert.equal(await next.locator('#reportSource').inputValue(),role==='school_admin'?'configuredGradeDraft':'configuredGradeCommitted');
       assert.equal(await next.locator('#ledgerArea').isVisible(),false);
       assert.equal(await next.locator('#exportExcel').isDisabled(),true);
       assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
       console.log('PASS native ledger tabs keep class/term, reset source/result and preserve same dashboard: '+role);
      }
      await page.locator('#moduleWorkspaceHome').click();
      assert.equal(await view.count(),0);
      console.log('PASS native '+route+' verified scoped controls: '+role);
     }finally{await page.unroute(pattern,deny)}
    }
   }
   if(role==='school_admin'||role==='viewer'){
    const pattern='**/subjects.html?schoolId=*',deny=route=>route.abort();
    await page.route(pattern,deny);
    try{
     const link=page.locator('#verifiedSidebar a[href="./subjects.html"]');
     const paint=await link.evaluate(link=>{
      link.click();const el=document.getElementById('nativeSubjectWorkspace'),root=el?.shadowRoot;
      return {route:el?.dataset.route,catalogHidden:root?.getElementById('catalogWork').hidden,writeHidden:root?.getElementById('work').hidden};
     });
     assert.deepEqual(paint,{route:'subjects',catalogHidden:true,writeHidden:true});
     const view=page.locator('#nativeSubjectWorkspace');
     await view.locator('#catalogWork').waitFor({state:'visible'});
     await view.locator('#refreshCatalog:enabled').waitFor({state:'visible'});
     assert.equal(await view.locator('#schoolId').inputValue(),school.sid);
     assert.equal(await view.locator('#work').isVisible(),false);
     assert.equal(await view.locator('#addSubjectAction').isVisible(),role==='school_admin');
     if(role==='school_admin'){
      await view.locator('#addSubjectAction').click();
      assert.equal(await view.locator('#work').isVisible(),true);
      assert.equal(await view.locator('#catalogWork').isVisible(),false);
      await view.locator('#cancelSubjectEdit').click();
      assert.equal(await view.locator('#work').isVisible(),false);
      assert.equal(await view.locator('#catalogWork').isVisible(),true);
     }
     const repair=view.locator('#repairWork');
     const repairDetails=view.locator('details').filter({has:page.locator('#repairWork')});
     assert.equal(await repairDetails.count(),1);
     assert.equal(await repair.isVisible(),false,'Advanced repair starts collapsed');
     const repairButton=view.locator('button.academic-action-button').filter({hasText:'Credit Hour Repair'});
     assert.equal(await repairButton.isVisible(),role==='school_admin');
     if(role==='school_admin'){
      await repairButton.click();
      assert.equal(await repair.isVisible(),true);
      await repairButton.click();
     }
     assert.equal(await repair.isVisible(),false,'Repair collapses again');
     assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
     if(role==='school_admin'){
      // Distinct class catalogues accept arbitrary school-defined names, not
      // a prescribed IEMIS subject count or fixed list. Synthetic fixtures only.
      const custom=[['browser_classwise_a','Classwise Robotics'],['browser_classwise_b','Classwise Music']];
      const customRefs=custom.map(([id])=>db.doc('schools/'+school.sid+'/subjects/'+id));
      for(const ref of customRefs)assert.equal((await ref.get()).exists,false);
      try{
       for(let i=0;i<custom.length;i++)await customRefs[i].set({schoolId:school.sid,class:'2',name:custom[i][1],active:true,creditHour:1,theoryFullMarks:20,practicalFullMarks:30});
       await view.locator('#catalogClass').selectOption('2');
       await view.locator('#refreshCatalog:enabled').waitFor({state:'visible'});
       assert.equal(await view.locator('#schoolClass').inputValue(),'2');
       assert.equal(await view.locator('#schoolClass').isDisabled(),true);
       for(const [,name] of custom)assert.match(await view.locator('#catalogRows').textContent(),new RegExp(name));
       assert.ok(!(await view.locator('#catalogRows').textContent()).includes(school.student));
       await view.locator('#catalogClass').selectOption('1');
       await view.locator('#refreshCatalog:enabled').waitFor({state:'visible'});
       assert.equal(await view.locator('#schoolClass').inputValue(),'1');
       for(const [,name] of custom)assert.ok(!(await view.locator('#catalogRows').textContent()).includes(name));
       await view.locator('#catalogClass').selectOption('2');
       await view.locator('#refreshCatalog:enabled').waitFor({state:'visible'});
       await view.locator('#subjectAssessmentSettingsLink').click();
       const settings=page.locator('#nativeMarksEntry');
       await settings.locator('#work').waitFor({state:'visible'});
       assert.equal(await settings.locator('#schoolClass').inputValue(),'2');
       assert.equal(await settings.locator('#academicWorkspaceTitle').textContent(),'Assessment Settings');
       assert.equal(await settings.locator('#createExamSettings').textContent(),'Save');
       assert.equal(await settings.locator('#nativeAcademicPresentation').count(),1);
       assert.equal(await settings.locator('#classSaveArea').isVisible(),false);
       assert.equal(await settings.locator('#loadClassMarks').isVisible(),false);
       assert.equal(await settings.locator('#settingsCreateArea').isVisible(),true);
       assert.equal(await settings.locator('#readSavedSettings').isVisible(),false);
       assert.equal(await settings.locator('#additionalSettingsTerms').isVisible(),false);
       await settings.locator('button.academic-action-button').filter({hasText:'Saved / Previous Term Settings'}).click();
       assert.equal(await settings.locator('#readSavedSettings').isVisible(),true);
       await settings.locator('button.academic-action-button').filter({hasText:'Saved / Previous Term Settings'}).click();
       assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
       await settings.locator('#subjectId option').filter({hasText:'Classwise Robotics'}).waitFor({state:'attached'});
       const options=await settings.locator('#subjectId option').allTextContents();
       for(const [,name] of custom)assert.ok(options.includes(name));
       await settings.locator('#loadSetupSubjects:enabled').waitFor({state:'visible'});
       await settings.locator('#schoolClass').selectOption('1');
       await settings.locator('#loadSetupSubjects:enabled').waitFor({state:'visible'});
       for(const [,name] of custom)assert.ok(!(await settings.locator('#subjectId option').allTextContents()).includes(name),'Previous class subjects must clear');
       await settings.locator('#schoolClass').selectOption('2');
       await settings.locator('#subjectId option').filter({hasText:'Classwise Robotics'}).waitFor({state:'attached'});
       await settings.locator('#loadSetupSubjects:enabled').waitFor({state:'visible'});
       const beforeTerm=await settings.locator('#subjectId option').allTextContents();
       await settings.locator('#term').selectOption('2nd');
       assert.deepEqual(await settings.locator('#subjectId option').allTextContents(),beforeTerm,'Term changes must retain registered class catalogue');
       console.log('PASS Assessment Settings automatic scoped subject load, class switch, and retained catalogue across terms');
       console.log('PASS class-specific subject catalogue, custom subject names and exact class handoff to Assessment Settings: '+school.sid);
      }finally{for(const ref of customRefs)await ref.delete();}
      await page.locator('#moduleWorkspaceHome').click();
      await page.locator('#verifiedSidebar a[href="./subjects.html"]').click();
      await view.locator('#catalogWork').waitFor({state:'visible'});
      await view.locator('#refreshCatalog:enabled').waitFor({state:'visible'});
      // The shared class catalogue must span ECD through 12, including
      // independent non-IEMIS class settings. Exercise real create-only UI
      // transactions with temporary emulator fixtures, not live school data.
      assert.deepEqual(await view.locator('#catalogClass option').allTextContents(),['ECD','LKG','UKG',...Array.from({length:12},(_,i)=>String(i+1))]);
      for(const [klass,subjectId,subjectName,full] of [['ECD','browser_ecd_scope','Play and Exploration',17],['12','browser_grade12_scope','Advanced Robotics',83]]){
       const subjectRef=db.doc('schools/'+school.sid+'/subjects/'+subjectId);
       const settingsRef=db.doc('schools/'+school.sid+'/mark_settings/'+klass+'_'+subjectId+'_1st');
       assert.equal((await subjectRef.get()).exists,false);
       assert.equal((await settingsRef.get()).exists,false);
       try{
        await view.locator('#catalogClass').selectOption(klass);
        await view.locator('#refreshCatalog:enabled').waitFor({state:'visible'});
        assert.equal(await view.locator('#schoolClass').inputValue(),klass);
        const toolbar=await view.locator('.subject-list-actions').evaluate(el=>({gap:getComputedStyle(el).columnGap,heights:[...el.querySelectorAll('button')].filter(b=>!b.hidden).map(b=>b.getBoundingClientRect().height)}));
        assert.equal(toolbar.gap,'8px');assert.ok(toolbar.heights.every(h=>h>=44),JSON.stringify(toolbar));

        await view.locator('#addSubjectAction').click();
        assert.equal(await view.locator('#catalogWork').isVisible(),false);
        await view.locator('#subjectId').fill(subjectId);
        await view.locator('#subjectName').fill(subjectName);
        await view.locator('#creditHour').fill('1');
        await view.locator('#theoryFullMarks').fill(String(full));
        await view.locator('#practicalFullMarks').fill('0');
        await view.locator('#save').click();
        await view.locator('#catalogRows tr').filter({hasText:subjectName}).waitFor({state:'visible'});
        const subject=(await subjectRef.get()).data();
        assert.equal(subject.schoolId,school.sid);assert.equal(subject.class,klass);assert.equal(subject.theoryFullMarks,full);
        const subjectRow=view.locator('#catalogRows tr').filter({hasText:subjectId});
        assert.equal(await subjectRow.locator('td').nth(1).textContent(),klass);
        assert.match(await view.locator('#catalogStatus').textContent(),new RegExp('Class '+klass+' · [0-9]+ subjects'));
        await subjectRow.getByRole('button',{name:'Edit',exact:true}).click();
        assert.equal(await view.locator('#catalogWork').isVisible(),false);
        assert.equal(await view.locator('#work').isVisible(),true);
        assert.equal(await view.locator('#save').textContent(),'Update');
        assert.equal(await view.locator('#subjectId').getAttribute('readonly'),'');
        assert.equal(await view.locator('#creditHour').getAttribute('readonly'),'');
        assert.equal(await view.locator('#theoryFullMarks').getAttribute('readonly'),'');
        await view.locator('#subjectName').fill(subjectName+' Corrected');
        page.once('dialog',dialog=>dialog.accept());await view.locator('#save').click();
        await subjectRow.filter({hasText:subjectName+' Corrected'}).waitFor({state:'visible'});
        assert.deepEqual((await subjectRef.get()).data(),{...subject,name:subjectName+' Corrected'});
        assert.equal(await view.locator('#save').textContent(),'Save');
        await subjectRow.getByRole('button',{name:'Edit',exact:true}).click();
        await view.locator('#subjectName').fill(subjectName);
        page.once('dialog',dialog=>dialog.accept());await view.locator('#save').click();
        await subjectRow.getByRole('cell',{name:subjectName,exact:true}).waitFor({state:'visible'});
        assert.deepEqual((await subjectRef.get()).data(),subject);
        await subjectRow.getByRole('button',{name:'Edit',exact:true}).click();
        await subjectRef.update({name:subjectName+' Concurrent'});
        await view.locator('#subjectName').fill(subjectName+' Stale');
        page.once('dialog',dialog=>dialog.accept());await view.locator('#save').click();
        await view.locator('#message').filter({hasText:'Update असफल'}).waitFor({state:'visible'});
        assert.deepEqual((await subjectRef.get()).data(),{...subject,name:subjectName+' Concurrent'});
        await view.locator('#cancelSubjectEdit').click();
        await subjectRef.set(subject);
        await view.locator('#refreshCatalog').click();
        await subjectRow.getByRole('cell',{name:subjectName,exact:true}).waitFor({state:'visible'});
        await view.locator('#subjectAssessmentSettingsLink').click();
        const settings=page.locator('#nativeMarksEntry');
        await settings.locator('#work').waitFor({state:'visible'});
        assert.equal(await settings.locator('#schoolClass').inputValue(),klass);
        await settings.locator('#term').selectOption('1st');
        await settings.locator('#subjectId option[value="'+subjectId+'"]').waitFor({state:'attached'});
        await settings.locator('#loadSetupSubjects:enabled').waitFor({state:'visible'});
        await settings.locator('#subjectId').selectOption(subjectId);
        await settings.locator('#settingsComponentRows input[data-settings-name]').first().fill('Assessment');
        await settings.locator('#settingsComponentRows input[data-settings-max]').first().fill(String(full));
        assert.equal(await settings.locator('#newSettingsComponents').inputValue(),'assessment,Assessment,'+full);
        page.once('dialog',dialog=>dialog.accept());
        await settings.locator('#createExamSettings').click();
        await settings.locator('#settingsCreateResult').filter({hasText:'Settings created.'}).waitFor({state:'visible'});
        const saved=(await settingsRef.get()).data();
        assert.equal(saved.schoolId,school.sid);assert.equal(saved.classId,klass);assert.equal(saved.subjectId,subjectId);assert.equal(saved.examId,'1st');
        assert.deepEqual(saved.components,[{key:'assessment',name:'Assessment',fullMarks:full}]);
        console.log('PASS ECD–12 independent custom subject and Assessment Settings UI create: '+klass+' / '+school.sid);
        if(klass==='12'){
         const annualRef=db.doc('schools/'+school.sid+'/mark_settings/'+klass+'_'+subjectId+'_final');
         assert.equal((await annualRef.get()).exists,false);
         assert.equal(await settings.locator('#nebAnnualReference').isVisible(),false);
         await settings.locator('#term').selectOption('final');
         await settings.locator('#subjectId option[value="'+subjectId+'"]').waitFor({state:'attached'});
         await settings.locator('#loadSetupSubjects:enabled').waitFor({state:'visible'});
         await settings.locator('#subjectId').selectOption(subjectId);
         await settings.locator('button[aria-controls="nebAnnualReference"]').click();
         const codes=await settings.locator('#nebReferenceCode option').evaluateAll(options=>options.map(o=>o.value));
         assert.ok(codes.includes('4281'));assert.ok(!codes.includes('4271'));
         await settings.locator('#nebReferenceCode').selectOption('4281');
         assert.match(await settings.locator('#nebReferenceSummary').textContent(),/TH 50 \/ IN 50; Credit Hours: 2.5 \+ 2.5 = 5/);
         const before=await settings.locator('#newSettingsComponents').inputValue();
         page.once('dialog',d=>d.dismiss());await settings.locator('#nebReferenceFill').click();
         assert.equal(await settings.locator('#newSettingsComponents').inputValue(),before);
         page.once('dialog',d=>d.accept());await settings.locator('#nebReferenceFill').click();
         assert.equal(await settings.locator('#newSettingsComponents').inputValue(),'theory,Theory,50\ninternal,Internal,50');
         assert.equal((await annualRef.get()).exists,false);
         assert.deepEqual((await settingsRef.get()).data(),saved);
         assert.deepEqual((await subjectRef.get()).data(),subject);
         await settings.locator('#schoolClass').selectOption('11');
         const c11=await settings.locator('#nebReferenceCode option').evaluateAll(options=>options.map(o=>o.value));
         assert.ok(c11.includes('4271'));assert.ok(!c11.includes('4281'));
         assert.equal(await settings.locator('#nebReferenceFill').isDisabled(),true);
         assert.equal(await settings.locator('#newSettingsComponents').inputValue(),'');
         await settings.locator('#schoolClass').selectOption('10');
         assert.equal(await settings.locator('#nebAnnualReference').isVisible(),false);
         console.log('PASS NEB Final reference in actual Settings UI: class codes, consent, no save, scope reset: '+school.sid);
        }
       }finally{await settingsRef.delete();await subjectRef.delete();}
       await page.locator('#moduleWorkspaceHome').click();
       await page.locator('#verifiedSidebar a[href="./subjects.html"]').click();
       await view.locator('#catalogWork').waitFor({state:'visible'});
       await view.locator('#refreshCatalog:enabled').waitFor({state:'visible'});
      }
      const assignmentPattern='**/assignments.html?schoolId=*';
      await page.route(assignmentPattern,deny);
      try{
       const immediately=await view.locator('a[href="./assignments.html"]').evaluate(link=>{
        link.click();const el=document.getElementById('nativeSubjectWorkspace'),root=el?.shadowRoot;
        return {route:el?.dataset.route,hidden:root?.getElementById('work').hidden,saveDisabled:root?.getElementById('save').disabled};
       });
       assert.deepEqual(immediately,{route:'assignments',hidden:true,saveDisabled:true});
       await view.locator('#work').waitFor({state:'visible'});
       assert.equal(await view.locator('#schoolId').inputValue(),school.sid);
       assert.equal(await view.locator('#save').isDisabled(),true);
       assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
       assert.equal(await view.locator('#nebEnrollmentArea').isVisible(),false);
       const fixtureStudents=['neb_inventory_s1','neb_inventory_s2'];
       const fixtureSubjects=['neb_inventory_math','neb_inventory_social'];
       const refs=[];
       try{
        for(const id of fixtureStudents){const ref=db.doc('schools/'+school.sid+'/students/'+id);refs.push(ref);await ref.set({schoolId:school.sid,class:'11',active:true,name:id});}
        for(const id of fixtureSubjects){const ref=db.doc('schools/'+school.sid+'/subjects/'+id);refs.push(ref);await ref.set({schoolId:school.sid,class:'11',active:true,name:id,creditHour:5,theoryFullMarks:75,practicalFullMarks:25});}
        const assignment=db.doc('schools/'+school.sid+'/subject_assignments/'+fixtureStudents[0]+':'+fixtureSubjects[0]);refs.push(assignment);
        await assignment.set({schoolId:school.sid,class:'11',studentId:fixtureStudents[0],subjectId:fixtureSubjects[0]});
        await view.locator('#schoolClass').selectOption('11');
        await view.locator('#loadNebEnrollment').click();
        await view.locator('#nebEnrollmentStatus').filter({hasText:'Registration NOT certified.'}).waitFor({state:'visible'});
        const table=view.locator('#nebEnrollmentRows');
        assert.match(await table.locator('tr').filter({hasText:fixtureStudents[0]}).textContent(),/neb_inventory_math/);
        assert.match(await table.locator('tr').filter({hasText:fixtureStudents[1]}).textContent(),/Missing assignments/);
        assert.equal(await view.locator('#save').isDisabled(),true);
        assert.equal((await assignment.get()).exists,true);
        await view.locator('#schoolClass').selectOption('10');
        assert.equal(await view.locator('#nebEnrollmentArea').isVisible(),false);
        assert.equal(await table.locator('tr').count(),0);
        console.log('PASS native NEB enrollment inventory, explicit assignment and missing student, no save, scope reset: '+school.sid);
       }finally{for(const ref of refs.reverse())await ref.delete();}
       console.log('PASS native Student Subject Assignment with guarded save and verified Admin scope');
      }finally{await page.unroute(assignmentPattern,deny)}
     }
     await page.locator('#moduleWorkspaceHome').click();
     assert.equal(await view.count(),0);
     console.log('PASS native Subject Management with verified role: '+role);
    }finally{await page.unroute(pattern,deny)}
   }
   if(role==='school_admin'||role==='viewer'){
    const pattern='**/staff.html?schoolId=*',deny=route=>route.abort();
    await page.route(pattern,deny);
    try{
     const paint=await page.locator('.quick-action[href="./staff.html"]').evaluate(link=>{
      link.click();const root=document.getElementById('nativeStaff')?.shadowRoot;
      return {mounted:!!root,recordsHidden:root?.getElementById('records').hidden,addHidden:root?.getElementById('staffAddArea').hidden,exportDisabled:root?.getElementById('exportAll').disabled,rows:root?.getElementById('staffRows').children.length};
     });
     assert.deepEqual(paint,{mounted:true,recordsHidden:true,addHidden:true,exportDisabled:true,rows:0});
     const view=page.locator('#nativeStaff');
     await view.locator('#records').waitFor({state:'visible'});
     await view.locator('#refresh:enabled').waitFor({state:'visible'});
     assert.equal(await view.locator('#schoolId').inputValue(),school.sid);
     assert.equal(await view.locator('#staffAddArea').isVisible(),role==='school_admin');
     assert.equal(await view.locator('#staffImportArea').isVisible(),role==='school_admin');
     assert.equal(await view.locator('#staffActionHeader').isVisible(),role==='school_admin');
     assert.equal(await view.locator('#password').isVisible(),false);
     assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
     await page.locator('#moduleWorkspaceHome').click();
     assert.equal(await view.count(),0);
     console.log('PASS native Staff management and scoped controls: '+role);
    }finally{await page.unroute(pattern,deny)}
   }
   if(role==='school_admin'){
    const pattern='**/teacher-draft-review.html?schoolId=*',deny=route=>route.abort();
    await page.route(pattern,deny);
    try{
     const paint=await page.locator('#verifiedSidebar a[href="./teacher-draft-review.html"]').first().evaluate(link=>{
      link.click();const root=document.getElementById('nativeTeacherDraftReview')?.shadowRoot;
      return {mounted:!!root,hidden:root?.getElementById('reviewArea').hidden,copyDisabled:root?.getElementById('copyDraft').disabled};
     });
     assert.deepEqual(paint,{mounted:true,hidden:true,copyDisabled:true});
     const review=page.locator('#nativeTeacherDraftReview');
     await review.locator('#reviewArea').waitFor({state:'visible'});
     assert.equal(await review.locator('#schoolId').inputValue(),school.sid);
     assert.equal(await review.locator('#copyDraft').isDisabled(),true);
     assert.equal(await review.locator('#approveMatchingDraft').isDisabled(),true);
     assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
     await page.locator('#moduleWorkspaceHome').click();
     assert.equal(await review.count(),0);
     console.log('PASS native Teacher Draft Review verified Admin scope and guarded transfer');
    }finally{await page.unroute(pattern,deny)}
   }
   if(role==='school_admin'||role==='viewer'){
    const pattern='**/records.html?schoolId=*',deny=route=>route.abort();
    await page.route(pattern,deny);
    try{
     const paint=await page.locator('a[data-school-module][href="./records.html"]').first().evaluate(link=>{
      link.click();const root=document.getElementById('nativeSchoolRecords')?.shadowRoot;
      return {mounted:!!root,hidden:root?.getElementById('recordsArea').hidden,rows:root?.getElementById('records').children.length};
     });
     assert.deepEqual(paint,{mounted:true,hidden:true,rows:0});
     const records=page.locator('#nativeSchoolRecords');
     await records.locator('#recordsArea').waitFor({state:'visible'});
     await records.locator('#message').filter({hasText:'हेर्न मात्र मिल्ने अभिलेख लोड भए'}).waitFor({state:'visible'});
     assert.equal(await records.locator('#schoolId').inputValue(),school.sid);
     assert.equal(await records.locator('#password').isVisible(),false);
     assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
     await page.locator('#moduleWorkspaceHome').click();
     assert.equal(await records.count(),0);
     console.log('PASS native read-only School Records: '+role);
    }finally{await page.unroute(pattern,deny)}
   }
   if(role==='school_admin'||role==='viewer'){
    for(const route of role==='school_admin'?['marks-preview','ledger-exceptions','computer-marks']:['marks-preview','ledger-exceptions']){
     const pattern='**/'+route+'.html?schoolId=*',deny=route=>route.abort();
     await page.route(pattern,deny);
     try{
      const paint=await page.locator('a[data-school-module][href="./'+route+'.html"]').first().evaluate(link=>{
       link.click();const element=document.getElementById('nativeRawDiagnostics'),root=element?.shadowRoot;
       return {route:element?.dataset.route,hidden:root?.getElementById('work').hidden,blocked:(root?.getElementById('save')??root?.getElementById('export'))?.disabled};
      });
      assert.deepEqual(paint,{route,hidden:true,blocked:true});
      const view=page.locator('#nativeRawDiagnostics');
      await view.locator('#work').waitFor({state:'visible'});
      assert.equal(await view.locator('#schoolId').inputValue(),school.sid);
      assert.equal(await view.locator('#password').isVisible(),false);
      assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
      if(route==='computer-marks')assert.equal(await view.locator('#save').isDisabled(),true);
      if(route==='ledger-exceptions')assert.equal(await view.locator('#export').isDisabled(),true);
      await page.locator('#moduleWorkspaceHome').click();
      assert.equal(await view.count(),0);
      console.log('PASS native '+route+' read-only scoped diagnostic: '+role);
     }finally{await page.unroute(pattern,deny)}
    }
   }
   {
    const pattern='**/primary-assessment.html?schoolId=*',deny=route=>route.abort();
    await page.route(pattern,deny);
    try{
     const paint=await page.locator('.quick-action[href="./primary-assessment.html"]').evaluate(link=>{
      link.click();const root=document.getElementById('nativePrimaryAssessment')?.shadowRoot;
      return {mounted:!!root,hidden:root?.getElementById('referenceArea').hidden,teacherHidden:root?.getElementById('teacherWorksheet').hidden,adminHidden:root?.getElementById('adminDraftArea').hidden};
     });
     assert.deepEqual(paint,{mounted:true,hidden:true,teacherHidden:true,adminHidden:true});
     const view=page.locator('#nativePrimaryAssessment');
     await view.locator('#referenceArea').waitFor({state:'visible'});
     assert.match(await view.locator('#identity').textContent(),new RegExp(school.sid));
     assert.equal(await view.locator('#teacherWorksheet').isVisible(),role==='teacher');
     assert.equal(await view.locator('#portfolioArea').isVisible(),role!=='teacher');
     assert.equal(await view.locator('#adminDraftArea').isVisible(),role==='school_admin');
     assert.equal(await page.locator('#moduleWorkspaceFrame').count(),0);
     if(role==='teacher'){
      await view.locator('#teacherGrade').selectOption('1');
      await view.locator('#teacherLoadSubjects').click();
      await view.locator('#teacherSubject option[value="math"]').waitFor({state:'attached'});
      await view.locator('#teacherSubject').selectOption('math');
      await view.locator('#teacherEntryMode').selectOption('class');
      await view.locator('#teacherOpenWorksheet').click();
      await view.locator('#teacherMatrixSave:enabled').waitFor({state:'visible'});
      const rating=view.locator('#teacherMatrixRows select').first();
      const changed=(await rating.inputValue())==='3'?'2':'3';
      await rating.selectOption(changed);
      page.once('dialog',dialog=>dialog.dismiss());
      await page.locator('#moduleWorkspaceHome').click();
      assert.equal(await view.isVisible(),true,'Unsaved assessment must remain after declining navigation');
      assert.equal(await rating.inputValue(),changed);
      page.once('dialog',dialog=>dialog.accept());
     }
     if(role==='school_admin'&&school.sid===schools[0].sid){
      await view.locator('#portfolioGrade').selectOption('1');
      await view.locator('#portfolioRoster').click();
      await view.locator('#portfolioStudent option[value="s1"]').waitFor({state:'attached'});
      await view.locator('#portfolioStudent').selectOption('s1');
      await view.locator('#annualReviewRead').click();
      await view.locator('#annualReviewRows tr').first().waitFor({state:'visible'});
      await page.evaluate(()=>{window.__nativeAssessmentPrint=null;window.print=()=>{const article=document.querySelector('body>#portfolioPrint');window.__nativeAssessmentPrint={text:article?.textContent,isolated:document.body.classList.contains('native-assessment-printing')}}});
      await view.locator('#annualReviewPrint').click();
      await wait(page,()=>!!window.__nativeAssessmentPrint);
      const printed=await page.evaluate(()=>window.__nativeAssessmentPrint);
      assert.equal(printed.isolated,true);
      assert.match(printed.text,/NOT official annual report/);
      assert.equal(await page.locator('body > #portfolioPrint').count(),0);
      assert.equal(await page.locator('body').evaluate(b=>b.classList.contains('native-assessment-printing')),false);
     }
     await page.locator('#moduleWorkspaceHome').click();
     assert.equal(await view.count(),0);
     console.log('PASS native CDC Assessment verified role, print isolation and unsaved class navigation: '+role);
    }finally{await page.unroute(pattern,deny)}
   }
   // All verified school roles may read Manage Exam; only Admin may create.
   // No exam mutation: exercise the actual shared-session module.
   await page.goto(origin+'/exams.html?schoolId='+school.sid);
   await wait(page,()=>!document.getElementById('work').hidden&&document.getElementById('message').textContent.startsWith('परीक्षा अवधि:'));
   assert.equal(await page.locator('#create').isDisabled(),role!=='school_admin');
   assert.equal(await page.locator('#term').isDisabled(),role!=='school_admin');
   assert.equal(await page.locator('#term').inputValue(),'1st');
   assert.match(await page.locator('#examRoleNotice').textContent(),role==='school_admin'?/School Admin/:/Read-only/);
   const marksLink=new URL(await page.locator('#examMarksLink').getAttribute('href'));
   assert.equal(marksLink.searchParams.get('schoolId'),school.sid);
   assert.ok(marksLink.pathname.endsWith(role==='teacher'?'/teacher-assigned-class.html':'/marks-entry.html'));
   await page.locator('#refresh').click();
   await wait(page,()=>!document.getElementById('refresh').disabled&&document.getElementById('message').textContent.startsWith('परीक्षा अवधि:'));
   console.log('PASS Manage Exam shared session, scoped records and role-limited controls: '+role);
   await report(page,school,role);assert.deepEqual(errors,[]);
   if(role==='school_admin'){
    await page.goto(origin+'/grade-sheet.html?schoolId='+school.sid);
    await page.locator('#sampleTerminal').click();
    const sample=page.frameLocator('#sampleFrame').locator('body');
    await sample.getByText('GRADE SHEET — SAMPLE DESIGN ONLY',{exact:true}).waitFor();
    assert.match(await sample.textContent(),/GPA: —/);
    assert.ok((await page.locator('#sampleFrame').getAttribute('srcdoc')).includes('@page{size:A5 portrait'));
    await page.locator('#sampleFinal').click();
    await wait(page,()=>document.getElementById('sampleFrame').srcdoc.includes('@page{size:A4 portrait'));
    assert.equal(await page.locator('#printSheet').isDisabled(),true);
    // Same-origin avoids Chromium's sandboxed Service Worker accessor error
    // in the Playwright serviceWorkers:block harness. Scripts and modals stay forbidden.
    assert.equal(await page.locator('#sampleFrame').getAttribute('sandbox'),'allow-same-origin');
    assert.equal(await page.locator('#sampleFrame').evaluate(frame=>frame.sandbox.contains('allow-scripts')||frame.sandbox.contains('allow-modals')),false);
    await page.locator('#sampleClose').click();
    assert.equal(await page.locator('#sampleFrame').getAttribute('srcdoc'),null);
    assert.equal(await page.locator('#sampleFrame').isVisible(),false);
    assert.deepEqual(errors,[]);
   }
   // After report logout, returning to the dashboard must not restore any menu.
   await page.goto(origin+'/');
   await wait(page,()=>!document.getElementById('dashboardLogin').disabled);
   assert.equal(await page.locator('#verifiedDashboard').isVisible(),false);
   assert.equal(await page.locator('#verifiedSidebar').isVisible(),false);
   console.log('PASS browser school/report/logout for '+uid+' ('+role+')');
  }finally{await context.close()}
 }


 // Reuse the real native Attendance workspace with a confirmed calendar.
 // Only synthetic emulator records, no IEMIS website or production access.
 {
  const sid=schools[0].sid,base='schools/'+sid,student=db.doc(base+'/students/s1'),before=await student.get();
  const days=['2026-04-20','2026-04-21'];
  const rows=days.map(date=>db.doc(base+'/attendance/'+date+'_s1'));
  const previous=await Promise.all(rows.map(ref=>ref.get()));
  const a=await newSession(),v=await newSession();
  const request={mode:'attendance',examTerm:'first',context:{schoolCode:sid,year:'2083',className:'Class 1',term:'Attendance / Term',section:'All'},columns:[{subject:'Attendance',label:'Present Days(20)'}]};
  const ask=(page,req)=>page.evaluate(async req=>{try{return {ok:true,data:await window.__SMSS_IEMIS_READ_SAVED_V1__(req)}}catch(e){return {ok:false,error:String(e.message)}}},req);
  try{
   await student.update({studentIemisId:'000123'});
   for(let i=0;i<rows.length;i++)await rows[i].set({schoolId:sid,class:'1',date:days[i],studentId:'s1',present:i===0});
   for(const [session,user] of [[a,'alpha-admin'],[v,'alpha-viewer']]){
    await login(session.page,sid,user);
    await session.page.locator('.quick-action[href="./attendance.html"]').first().click();
    const view=session.page.locator('#nativeAttendance');
    await view.locator('#work').waitFor({state:'visible'});
    if(user==='alpha-viewer'){
     assert.equal((await ask(session.page,request)).ok,false);
    }else{
     assert.equal((await ask(session.page,{...request,context:{...request.context,schoolCode:schools[1].sid}})).ok,false);
     const pending=await ask(session.page,request);assert.equal(pending.ok,false);assert.match(pending.error,/Attendance Sync Calendar/);
     const panel=session.page.locator('#smss-iemis-calendar-panel');
     await panel.locator('textarea').fill(days.join('\n'));await panel.locator('input[type="checkbox"]').check();
     await panel.getByRole('button',{name:'Save Calendar'}).click();
     await panel.getByText('Calendar सुरक्षित भयो। IEMIS मा फर्केर Fetch SMSS Attendance थिच्नुहोस्।',{exact:true}).waitFor();
     session.page.once('dialog',d=>d.dismiss());assert.match((await ask(session.page,request)).error,/cancelled/);
     session.page.once('dialog',d=>d.accept());const result=await ask(session.page,request);
     assert.equal(result.ok,true,JSON.stringify(result));assert.equal(result.data.savedOnly,true);
     assert.deepEqual(result.data.grid.rows.map(r=>[r[2],r[4]]),[['000123',1]]);
     assert.equal(result.data.mode,'attendance');
    }
    await session.page.locator('#moduleWorkspaceHome').click();
    assert.equal(await session.page.evaluate(()=>typeof window.__SMSS_IEMIS_READ_SAVED_V1__),'undefined');
    assert.equal(await session.page.locator('#smss-iemis-calendar-panel').count(),0);
   }
   for(let i=0;i<rows.length;i++)assert.deepEqual((await rows[i].get()).data(),{schoolId:sid,class:'1',date:days[i],studentId:'s1',present:i===0});
   assert.deepEqual(a.errors,[]);assert.deepEqual(v.errors,[]);
   console.log('PASS real Chromium attendance Direct Sync: verified calendar, Admin consent, Viewer and foreign-school denial, saved records unchanged, disposal');
  }finally{
   await Promise.all([a.context.close(),v.context.close()]);
   await student.set(before.data());
   await Promise.all(rows.map((ref,i)=>previous[i].exists?ref.set(previous[i].data()):ref.delete()));
  }
 }
 // Direct Sync must use the exact verified saved report, including on the
 // dashboard's native Mark Entry Ledger, never unsaved inputs or foreign data.
 // All records here are synthetic, and the production network is blocked.
 {
  const sid=schools[0].sid,base='schools/'+sid,studentRef=db.doc(base+'/students/s1');
  const pointerRef=db.doc(base+'/official_marks_pointers/'+sha(JSON.stringify(['1','math','final'])));
  const viewRef=db.doc(base+'/official_read_views/'+sha(JSON.stringify(['1','math','final'])));
  const before=await studentRef.get(),pointerBefore=(await pointerRef.get()).data(),viewBefore=(await viewRef.get()).data();
  const adminSession=await newSession(),viewerSession=await newSession();
  const request={mode:'marks',examTerm:'final',context:{schoolCode:sid,year:'2083',className:'Class 1',term:'Final Term',section:'All'},columns:[{subject:'Mathematics',label:'IsAbsent'},{subject:'Mathematics',label:'No. of Learning Achievement'},{subject:'Mathematics',label:'Full Marks'},{subject:'Mathematics',label:'Obtained Learning Achievement'}]};
  const ask=(page,req)=>page.evaluate(async req=>{
   try{return {ok:true,data:await window.__SMSS_IEMIS_READ_SAVED_V1__(req)}}
   catch(error){return {ok:false,error:String(error.message)}}
  },req);
  try{
   await studentRef.update({studentIemisId:'000123'});
   for(const [session,uid] of [[adminSession,'alpha-admin'],[viewerSession,'alpha-viewer']]){
    await login(session.page,sid,uid);
    await session.page.locator('.quick-action[href="./mark-entry-ledger.html"]').first().click();
    const native=session.page.locator('#nativeGradeReport');
    await native.locator('#reportArea').waitFor({state:'visible'});
    assert.equal((await ask(session.page,request)).ok,false,'No transfer before an explicit saved-report load');
    await native.locator('#schoolClass').selectOption('1');
    await native.locator('#term').selectOption('final');
    await native.locator('button.academic-action-button').filter({hasText:'Original exam / additional report options'}).click();
    await native.locator('#reportSource').selectOption('configuredCommitted');
    await native.locator('#load').click();
    await native.locator('#ledgerArea').waitFor({state:'visible'});
    if(uid==='alpha-viewer'){
     assert.equal((await ask(session.page,request)).ok,false,'Viewer cannot send saved marks');
    }else{
     assert.equal((await ask(session.page,{...request,context:{...request.context,schoolCode:schools[1].sid}})).ok,false,'Foreign school refused before confirmation');
     session.page.once('dialog',dialog=>dialog.dismiss());
     assert.match((await ask(session.page,request)).error,/cancelled/);
     session.page.once('dialog',dialog=>dialog.accept());
     const result=await ask(session.page,request);
     assert.equal(result.ok,true,JSON.stringify(result));
     assert.equal(result.data.format,'SMSS-IEMIS-DIRECT-1');
     assert.deepEqual(result.data.grid.rows,[['1','Alpha Student','000123','','FALSE','5','20','18']]);
     assert.equal(result.data.savedOnly,true);
     await native.locator('#term').selectOption('1st');
     assert.equal((await ask(session.page,request)).ok,false,'Changed term clears the report');
    }
    await session.page.locator('#moduleWorkspaceHome').click();
    assert.equal(await session.page.evaluate(()=>typeof window.__SMSS_IEMIS_READ_SAVED_V1__),'undefined','Closed workspace removes the provider');
   }
   assert.deepEqual((await pointerRef.get()).data(),pointerBefore);
   assert.deepEqual((await viewRef.get()).data(),viewBefore);
   assert.deepEqual(adminSession.errors,[]);assert.deepEqual(viewerSession.errors,[]);
   console.log('PASS real Chromium Direct Sync: native verified report, explicit consent, Admin/Viewer, foreign scope, unchanged official marks and disposal');
  }finally{
   await Promise.all([adminSession.context.close(),viewerSession.context.close()]);
   await studentRef.set(before.data());
  }
 }
 // Reuse the existing IEMIS primary fixture, across ALL four report pages.
 // These are synthetic data only; a missing or stale review must fail closed.
 {
  const sid=schools[0].sid,base='schools/'+sid,id='1_math_final';
  const draftRef=db.doc(base+'/class_mark_drafts/'+id),reviewRef=db.doc(base+'/class_mark_draft_reviews/'+id+'/revisions/r1');
  const [previousDraft,previousReview,setting]=await Promise.all([draftRef.get(),reviewRef.get(),db.doc(base+'/mark_settings/'+id).get()]);
  const draft={format:'smss-v47-complete-class-draft-v1',state:'draft',schoolId:sid,classId:'1',subjectId:'math',examId:'final',settingsId:id,rosterCount:1,revision:1,updatedBy:'alpha-admin',updatedAt:new Date(),entries:[{studentId:'s1',isAbsent:false,values:{count:5,got:20},totalObtained:25}]};
  const {context,page,errors}=await newSession();
  try{
   await draftRef.set(draft);await reviewRef.delete();
   await login(page,sid,'alpha-admin');
   const open=async route=>{
    await page.goto(origin+'/'+route+'.html?schoolId='+sid);
    await wait(page,()=>!document.getElementById('login').disabled);
    await page.locator('#login').click();await wait(page,()=>!document.getElementById('reportArea').hidden);
    await page.locator('#schoolClass').selectOption('1');await page.locator('#term').selectOption('final');
    await page.locator('#reportSource').selectOption('reviewedDraft');
   };
   await open('grade-ledger');await page.locator('#load').click();
   await wait(page,()=>document.getElementById('message').textContent.includes('पूर्ण Grade Preview उपलब्ध छैन'));
   assert.equal(await page.locator('#exportExcel').isDisabled(),true);assert.equal(await page.locator('#printSheet').isDisabled(),true);
   const stored=(await draftRef.get()).data();
   await reviewRef.set({format:'smss-v47-private-class-review-v1',schoolId:sid,draftId:id,draft:stored,components:setting.data().components,reviewedBy:'alpha-admin',reviewedAt:new Date()});
   for(const route of ['grade-ledger','mark-ledger','mark-entry-ledger','grade-sheet']){
    await open(route);await page.locator('#load').click();
    await wait(page,()=>document.getElementById('message').textContent.includes('पुनः प्रमाणित निजी समीक्षा अभिलेख'));
    assert.match(await page.locator('#gradeOutput').textContent(),/Alpha Student/);
    assert.doesNotMatch(await page.locator('#gradeOutput').textContent(),/Beta Student/);
    await wait(page,()=>!document.getElementById('printSheet').disabled);
    assert.match(await page.frameLocator('#sheetFrame').locator('body').textContent(),/NOT VALID FOR OFFICIAL USE/);
    assert.match(await page.frameLocator('#sheetFrame').locator('body').textContent(),/GPA: 4\.00/);
   }
   await draftRef.update({revision:2});
   await page.locator('#load').click();
   await wait(page,()=>document.getElementById('message').textContent.includes('पूर्ण Grade Preview उपलब्ध छैन'));
   assert.equal(await page.locator('#gradeOutput').textContent(),'');
   assert.equal(await page.locator('#sheetFrame').getAttribute('srcdoc'),null);
   assert.equal(await page.locator('#exportExcel').isDisabled(),true);assert.equal(await page.locator('#printSheet').isDisabled(),true);
   assert.deepEqual(errors,[]);
   console.log('PASS browser reviewed Draft across all four IEMIS reports: current revision only, watermark, no cross-school student, missing/stale review denied');
  }finally{
   await context.close();
   await Promise.all([previousDraft.exists?draftRef.set(previousDraft.data()):draftRef.delete(),previousReview.exists?reviewRef.set(previousReview.data()):reviewRef.delete()]);
  }
 }
 for(const [sid,uid] of [[schools[1].sid,'alpha-viewer'],[schools[0].sid,'beta-admin']]){
  const {context,page,errors}=await newSession();try{await login(page,sid,uid,false);assert.deepEqual(errors,[])}finally{await context.close()}
 }
 // Remember only the last verified school on this browser. A remembered ID
 // is not authorization, and a failed foreign login cannot replace it.
 {
  const {context,page,errors}=await newSession();
  try{
   await page.setViewportSize({width:375,height:812});
   const alpha=schools[0].sid,beta=schools[1].sid,key='smss-v47-remembered-school-id';
   assert.equal(await page.goto(origin+'/')!==null,true);
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),null);
   await login(page,alpha,'alpha-teacher');
   assert.equal(await page.locator('#adminSystemTest').isVisible(),false);
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),alpha);
   await page.locator('#dashboardLogout').click();
   await wait(page,()=>document.getElementById('dashboardStatus').textContent.includes('Logout सफल'));
   await page.reload();await wait(page,()=>!document.getElementById('dashboardLogin').disabled);
   assert.equal(await page.locator('#dashboardSchoolField').isVisible(),false);
   assert.equal(await page.locator('#rememberedSchoolId').textContent(),alpha);
   assert.equal(await page.locator('#verifiedDashboard').isVisible(),false);
   await page.locator('#dashboardEmail').fill(email('beta-admin'));
   await page.locator('#dashboardPassword').fill(password);
   await page.locator('#dashboardLogin').click();
   await wait(page,()=>document.getElementById('dashboardStatus').textContent.includes('Login असफल'));
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),alpha);
   assert.equal(await page.locator('#verifiedDashboard').isVisible(),false);
   await page.locator('#dashboardEmail').fill(email('alpha-teacher'));
   await page.locator('#dashboardPassword').fill(password);
   await page.locator('#dashboardLogin').click();
   await wait(page,()=>!document.getElementById('verifiedDashboard').hidden);
   assert.match(await page.locator('#schoolIdentity').textContent(),/teacher/);
   await page.locator('#dashboardLogout').click();
   await wait(page,()=>document.getElementById('dashboardStatus').textContent.includes('Logout सफल'));
   await page.locator('#changeSchool').click();
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),null);
   assert.equal(await page.locator('#dashboardSchool').inputValue(),'');
   await login(page,beta,'beta-admin');
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),beta);
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
  console.log('PASS remembered school across logout/reload, foreign account denied, teacher email/password login, Change School verified');
 }
 // A fresh browser context restores only the explicitly trusted device.
 // Exported emulator state here is synthetic; no live tokens are retained.
 {
  const key='smss-v47-trusted-school-session',alpha=schools[0].sid;
  async function signInTrusted(enabled){
   const {context,page}=await newSession();
   try{
    await page.goto(origin+'/');await wait(page,()=>!document.getElementById('dashboardLogin').disabled);
    assert.equal(await page.locator('#dashboardTrustedDevice').isChecked(),false);
    if(enabled)await page.locator('#dashboardTrustedDevice').check();
    await page.locator('#dashboardSchool').fill(alpha);
    await page.locator('#dashboardEmail').fill(email('alpha-admin'));
    await page.locator('#dashboardPassword').fill(password);
    await page.locator('#dashboardLogin').click();
    await wait(page,()=>!document.getElementById('verifiedDashboard').hidden);
    assert.equal(await page.evaluate(k=>!!localStorage.getItem(k),key),enabled);
    return await context.storageState();
   }finally{await context.close()}
  }
  const trusted=await signInTrusted(true);
  // Fault injection only in the emulator SDK wrapper. Reopen a real saved
  // browser profile with a resource-exhausted verification read. The portal
  // must deny module access until the same authenticated scope rechecks.
  const recoverable=await newSession(trusted);
  try{
   await recoverable.page.addInitScript(()=>{globalThis.__v47TestQuotaReadOnce=true});
   await recoverable.page.goto(origin+'/');
   await recoverable.page.locator('#dashboardRetrySession').waitFor({state:'visible'});
   assert.equal(await recoverable.page.locator('#verifiedDashboard').isVisible(),false);
   assert.equal(await recoverable.page.locator('#verifiedSidebar').isVisible(),false);
   assert.equal(await recoverable.page.locator('#dashboardPassword').inputValue(),'');
   assert.equal(await recoverable.page.evaluate(k=>!!localStorage.getItem(k),key),true);
   await recoverable.page.locator('#dashboardRetrySession').click();
   await wait(recoverable.page,()=>!document.getElementById('verifiedDashboard').hidden);
   assert.match(await recoverable.page.locator('#schoolIdentity').textContent(),/school_admin/);
   assert.equal(await recoverable.page.locator('#dashboardRetrySession').isVisible(),false);
   // Real Admin UI, server-only synthetic-project reads and local JSON export.
   assert.equal(await recoverable.page.locator('#adminSystemTest').isVisible(),true);
   await recoverable.page.locator('#systemTestRun').click();
   await recoverable.page.locator('#systemTestDownload:enabled').waitFor({state:'visible',timeout:45000});
   const diagnosticDownload=recoverable.page.waitForEvent('download');
   await recoverable.page.locator('#systemTestDownload').click();
   const diagnosticFile=await diagnosticDownload;
   assert.equal(diagnosticFile.suggestedFilename(),'V47-System-Test.json');
   const diagnostic=JSON.parse(await readFile(await diagnosticFile.path(),'utf8'));
   assert.equal(diagnostic.finalAdminVerified,true,JSON.stringify(diagnostic.rows));
   assert.equal(diagnostic.readOnly,true);assert.equal(diagnostic.publicationAllowed,false);assert.equal(diagnostic.releaseCertified,false);
   assert.ok(diagnostic.serverRequests<=20);
   assert.equal(diagnostic.rows.filter(r=>r.kind==='synthetic'&&r.status==='PASS').length,4);
   assert.equal(diagnostic.rows.filter(r=>r.label.endsWith(' roster')&&r.status==='REVIEW'&&r.detail.includes('read skipped')).length,2);
   assert.ok(diagnostic.rows.some(r=>r.kind==='manual'&&r.status==='NOT TESTED'));
   assert.ok(!JSON.stringify(diagnostic).includes(alpha));assert.ok(!JSON.stringify(diagnostic).includes('Alpha Student'));assert.ok(!JSON.stringify(diagnostic).includes('alpha-admin'));
   console.log('PASS real Chromium Admin System Test, bounded synthetic-project server reads, local JSON export and explicit non-certification');
   assert.deepEqual(recoverable.errors,[]);
   console.log('PASS emulator quota read failure retains trusted session, denies modules until explicit verified recheck without password');
  }finally{await recoverable.context.close()}
  const restored=await newSession(trusted);
  let loggedOut;
  try{
   await restored.page.goto(origin+'/');
   await wait(restored.page,()=>!document.getElementById('verifiedDashboard').hidden);
   assert.match(await restored.page.locator('#schoolIdentity').textContent(),/school_admin/);
   await restored.page.locator('#dashboardLogout').click();
   await wait(restored.page,()=>document.getElementById('dashboardStatus').textContent.includes('Logout सफल'));
   assert.equal(await restored.page.evaluate(k=>localStorage.getItem(k),key),null);
   loggedOut=await restored.context.storageState();
   assert.deepEqual(restored.errors,[]);
  }finally{await restored.context.close()}
  async function assertSignedOut(state){
   const {context,page}=await newSession(state);
   try{
    await page.goto(origin+'/');await wait(page,()=>!document.getElementById('dashboardLogin').disabled);
    assert.equal(await page.locator('#verifiedDashboard').isVisible(),false);
    assert.equal(await page.locator('#dashboardLoginFields').isVisible(),true);
    assert.deepEqual(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null'),key),null);
   }finally{await context.close()}
  }
  await assertSignedOut(loggedOut);
  await assertSignedOut(await signInTrusted(false));
  const expired=JSON.parse(JSON.stringify(trusted));
  const item=expired.origins.find(o=>o.origin===origin).localStorage.find(x=>x.name===key);
  const record=JSON.parse(item.value);record.lastActivity=Date.now()-3600001;item.value=JSON.stringify(record);
  await assertSignedOut(expired);
  console.log('PASS private-device opt-in survives fresh browser context; logout, default session and one-hour expiry deny restore');
 }
 // Same-tab bare module URLs must reuse only the verified dashboard school
 // hint and authenticated session; neither ID nor the hint grants authority.
 for(const [school,uid,role] of [[schools[0],'alpha-admin','school_admin'],[schools[0],'alpha-viewer','viewer']]){
  const {context,page,errors}=await newSession();
  try{
   await login(page,school.sid,uid);
   assert.equal(await page.locator('#adminSystemTest').isVisible(),role==='school_admin');
   await page.goto(origin+'/school-settings.html');
   await wait(page,()=>!document.getElementById('settings').hidden);
   assert.equal(await page.locator('#iemis').textContent(),school.sid);
   assert.equal(await page.locator('#role').textContent(),role);
   assert.equal(await page.locator('#saveProfile').isVisible(),role==='school_admin');
   assert.equal(await page.locator('#password').inputValue(),'');
   // The same verified school session must survive ordinary direct links.
   for(const [route,area] of [['staff','records'],['records','recordsArea']]){
    await page.goto(origin+'/'+route+'.html');
    await wait(page,id=>!document.getElementById(id).hidden,area);
    assert.equal(await page.locator('#schoolId').inputValue(),school.sid);
    assert.equal(await page.locator('#password').inputValue(),'');
   }
   for(const [route,host,area] of [['subjects','#nativeSubjectWorkspace','catalogWork'],['exams','#nativeExams','work']]){
    await page.goto(origin+'/'+route+'.html');
    const view=page.locator(host);
    await view.locator('#'+area).waitFor({state:'visible'});
    assert.equal(await view.locator('#schoolId').inputValue(),school.sid);
    assert.equal(await view.locator('#password').isVisible(),false);
   }
   if(role==='viewer'){
    await page.goto(origin+'/marks-entry.html#settingsCreateArea');
    await wait(page,()=>!document.getElementById('verifiedDashboard').hidden);
    assert.equal(await page.locator('#nativeMarksEntry').count(),0,'Viewer bookmark cannot open Admin settings');
   }
   await page.goto(origin+'/question-paper.html');
   await wait(page,()=>document.querySelectorAll('#grade9GridLibrary details').length===11);
   if(role==='viewer')assert.equal(await page.locator('#downloadPracticeDocx').isDisabled(),true);
   await page.goto(origin+'/school-archive.html');
   await wait(page,()=>!document.getElementById('certificates').hidden);
   if(role==='school_admin'){
    await page.goto(origin+'/assignments.html');
    await wait(page,()=>!document.getElementById('work').hidden);
    assert.equal(await page.locator('#schoolId').inputValue(),school.sid);
   }
   await page.goto(origin+'/students.html');
   await wait(page,()=>!document.getElementById('recordsArea').hidden);
   assert.equal(await page.locator('#schoolId').inputValue(),school.sid);
   assert.equal(await page.locator('#createArea').isVisible(),false);
   assert.equal(await page.locator('#addStudentAction').isVisible(),role==='school_admin');
   assert.equal(await page.locator('#password').inputValue(),'');
   await page.goto(origin+'/');
   await wait(page,()=>!document.getElementById('verifiedDashboard').hidden);
   assert.match(await page.locator('#schoolIdentity').textContent(),new RegExp(school.sid));
   await page.locator('#dashboardLogout').click();
   await wait(page,()=>document.getElementById('dashboardStatus').textContent.includes('Logout सफल'));
   await page.goto(origin+'/subjects.html');
   await page.locator('#dashboardLoginForm').waitFor({state:'visible'});
   assert.equal(await page.locator('#nativeSubjectWorkspace').count(),0);
   await page.goto(origin+'/school-settings.html');
   assert.equal(await page.locator('#settings').isVisible(),false);
   assert.equal(await page.locator('#saveProfile').isDisabled(),true);
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 }
 console.log('PASS same-tab bare School Profile and Student Record routes: verified Admin/Viewer, no duplicate login, dashboard return and signed-out protection');
 // Verify actual Attendance page, default Nepal date, roster name and Viewer read-only controls.
 for(const [school,uid,role] of [[schools[0],'alpha-admin','school_admin'],[schools[0],'alpha-viewer','viewer'],[schools[1],'beta-admin','school_admin']]){
  const {context,page,errors}=await newSession();
  try{
   await login(page,school.sid,uid);
   await page.goto(origin+'/attendance.html?schoolId='+school.sid);
   await wait(page,()=>!document.getElementById('work').hidden);
   const expectedDate=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kathmandu',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
   assert.equal(await page.locator('#date').inputValue(),expectedDate);
   await page.locator('#schoolClass').selectOption('1');
   await page.locator('#rosterLoad').click();
   await wait(page,()=>document.querySelectorAll('#rosterRows tr').length===1);
   const roster=await page.locator('#rosterRows').textContent();
   assert.ok(roster.includes(school.student));assert.ok(!roster.includes(school.sid===schools[0].sid?schools[1].student:schools[0].student));
   assert.equal(await page.locator('#writeArea').isVisible(),role==='school_admin');
   assert.equal(await page.locator('#bulkArea').isVisible(),role==='school_admin');
   assert.equal(await page.locator('#teacherBulkArea').isVisible(),false);
   assert.equal(await page.locator('#rosterRows select').count(),role==='school_admin'?1:0);
   if(role==='viewer')assert.match(roster,/Read only/);
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 }
 console.log('PASS Attendance school-scoped roster, English student name, Nepal date and Viewer read-only browser controls');
 // School Admin provisions an isolated Auth account, then grants membership
 // via the existing inactive transaction. No platform role or foreign school.
 {
  const {context,page,errors}=await newSession();
  try{
   await login(page,schools[0].sid,'alpha-admin');
   await page.goto(origin+'/school-admin.html?schoolId='+schools[0].sid);
   await wait(page,()=>!document.getElementById('schoolArea').hidden);
   await page.locator('#newMemberAccount summary').click();
   const newEmail=email('alpha-new-viewer');
   await page.locator('#role').selectOption('viewer');
   await page.locator('#newMemberEmail').fill(newEmail);
   await page.locator('#newMemberPassword').fill(password);
   page.once('dialog',dialog=>dialog.accept());await page.locator('#createMemberAccount').click();
   await wait(page,()=>document.getElementById('memberUid').value.length>=6&&!document.getElementById('add').disabled);
   const newUid=await page.locator('#memberUid').inputValue();
   assert.equal((await admin.getUserByEmail(newEmail)).uid,newUid);
   assert.equal(await page.locator('#newMemberPassword').inputValue(),'');
   const membership=db.doc('schools/'+schools[0].sid+'/members/'+newUid);
   assert.equal((await membership.get()).exists,false);
   page.once('dialog',dialog=>dialog.accept());await page.locator('#add').click();
   const row=page.locator('#members tr').filter({hasText:newUid});await row.waitFor({state:'visible'});
   assert.deepEqual((await membership.get()).data(),{uid:newUid,schoolId:schools[0].sid,role:'viewer',active:false});
   const before=await newSession();try{await login(before.page,schools[0].sid,newUid,false,'1',newEmail)}finally{await before.context.close()}
   page.once('dialog',dialog=>dialog.accept());await row.getByRole('button',{name:'Activate',exact:true}).click();
   await wait(page,uid=>Array.from(document.querySelectorAll('#members tr')).some(r=>r.textContent.includes(uid)&&r.textContent.includes('Deactivate')),newUid);
   const after=await newSession();try{await login(after.page,schools[0].sid,newUid,true,'1',newEmail)}finally{await after.context.close()}
   const foreign=await newSession();try{await login(foreign.page,schools[1].sid,newUid,false,'1',newEmail)}finally{await foreign.context.close()}
   assert.equal((await db.doc('v47_super_admins/'+newUid).get()).exists,false);
   assert.equal((await db.doc('schools/'+schools[1].sid+'/members/'+newUid).get()).exists,false);
   assert.deepEqual(errors,[]);
   console.log('PASS School Admin isolated Viewer account, inactive membership, activation, tenant denial');
  }finally{await context.close()}
 }
 // Real question-paper generator and actual DOCX download, no Firestore saves.
 {
  const {context,page,errors}=await newSession();
  try{
   await login(page,schools[0].sid,'alpha-admin');
   await page.goto(origin+'/question-paper.html?schoolId='+schools[0].sid);
   await wait(page,()=>document.querySelectorAll('#grade9GridLibrary details').length===11);
   await page.locator('#generateComputer').click();
   await wait(page,()=>!document.getElementById('downloadPracticeDocx').disabled);
   const frame=page.frameLocator('#paperFrame');
   assert.match(await frame.locator('body').textContent(),/NOT AN OFFICIAL CDC QUESTION PAPER/);
   assert.equal(await frame.locator('main.sheet > ol > li').count(),25);
   const d1=page.waitForEvent('download',{timeout:30000});await page.locator('#downloadPracticeDocx').click();const file1=await d1;
   assert.match(file1.suggestedFilename(),/^UNREVIEWED-Class-9-Practice\.docx$/);
   const bytes1=await readFile(await file1.path());assert.equal(bytes1.subarray(0,2).toString(),'PK');
   assert.ok(bytes1.includes(Buffer.from('NOT AN OFFICIAL CDC QUESTION PAPER')));
   assert.ok(bytes1.includes(Buffer.from('w:orient="landscape"')));
   assert.ok(bytes1.includes(Buffer.from('w:num="2"')));
   await page.locator('#generateMathPractice').click();
   await wait(page,()=>!document.getElementById('downloadPracticeDocx').disabled);
   assert.match(await frame.locator('body').textContent(),/NOT AN OFFICIAL CDC QUESTION PAPER/);
   assert.match(await frame.locator('body').textContent(),/75/);
   const d2=page.waitForEvent('download',{timeout:30000});await page.locator('#downloadPracticeDocx').click();const file2=await d2;
   const bytes2=await readFile(await file2.path());assert.equal(bytes2.subarray(0,2).toString(),'PK');
   assert.ok(bytes2.includes(Buffer.from('NOT AN OFFICIAL CDC QUESTION PAPER')));
   assert.ok(bytes2.includes(Buffer.from('w:num="2"')));
   // Actual per-subject language controls and original curriculum generation.
   for(const [key,lang,subject] of [['science','both','Science and Technology'],['social','ne','Social Studies'],['math','both','Compulsory Mathematics'],['environment','both','Environmental Science'],['nepali','ne','Nepali'],['english','en','English'],['economics','both','Economics'],['accounting','both','Office Operation and Accounting'],['health','both','Health and Physical Education']]){
    await page.locator('#grade9CurriculumSubject').selectOption(key);
    await page.locator('#grade9CurriculumLanguage').selectOption(lang);
    const topics=page.locator('#grade9CurriculumTopics input:not([disabled])');
    assert.ok(await topics.count()>0);
    await topics.first().check();
    await page.locator('#grade9CurriculumMarks').fill('1');
    assert.equal(await page.locator('#generateGrade9Curriculum').isDisabled(),false,'Attainable one-mark selection: '+key+' '+await page.locator('#grade9CurriculumCapacity').textContent());
    await page.locator('#grade9CurriculumMarks').fill('75');
    assert.equal(await page.locator('#generateGrade9Curriculum').isDisabled(),true,'Impossible marks must remain blocked: '+key);
    await page.locator('#grade9CurriculumMarks').fill('1');
    await page.locator('#generateGrade9Curriculum').click();
    await wait(page,()=>!document.getElementById('downloadPracticeDocx').disabled);
    assert.equal(await frame.locator('main.sheet > ol > li').count(),1);
    const displaySubject=lang==='ne'?({social:'सामाजिक अध्ययन',nepali:'नेपाली'}[key]||subject):subject;
    assert.ok((await frame.locator('h2').textContent()).includes(displaySubject));
    assert.match(await frame.locator('body').textContent(),/NOT AN OFFICIAL CDC QUESTION PAPER/);
    if(['social','nepali','english'].includes(key))assert.equal(await page.locator('#grade9CurriculumLanguage option:not([disabled])').count(),1);
   }
   await page.locator('#grade9CurriculumSubject').selectOption('science');
   await page.locator('#grade9CurriculumLanguage').selectOption('both');
   await page.locator('#grade9CurriculumCoverage').selectOption('unit');
   await page.locator('#grade9SelectAll').click();
   assert.equal(await page.locator('#grade9CurriculumTopics input:checked').count(),19);
   await page.locator('#grade9CurriculumMarks').fill('75');
   assert.equal(await page.locator('#generateGrade9Curriculum').isDisabled(),false);
   await page.locator('#generateGrade9Curriculum').click();
   await wait(page,()=>!document.getElementById('downloadPracticeDocx').disabled);
   assert.match(await frame.locator('body').textContent(),/Total marks: 75/);
   await page.locator('#grade9ClearAll').click();
   assert.equal(await page.locator('#grade9CurriculumTopics input:checked').count(),0);
   assert.equal(await page.locator('#generateGrade9Curriculum').isDisabled(),true);
   console.log('PASS real browser unit selection, select all 19 science units, 75 marks and clear selection');
   console.log('PASS nine Grade 9 original curriculum subject generators and language policy');
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
  const viewer=await newSession();try{
   await login(viewer.page,schools[0].sid,'alpha-viewer');
   await viewer.page.goto(origin+'/question-paper.html?schoolId='+schools[0].sid);
   await wait(viewer.page,()=>document.querySelectorAll('#grade9GridLibrary details').length===11);
   assert.equal(await viewer.page.locator('#preview8').isDisabled(),true);
   assert.equal(await viewer.page.locator('#preview10').isDisabled(),true);
   assert.equal(await viewer.page.locator('#mathPracticeArea').isVisible(),false);
   assert.equal(await viewer.page.locator('#computerGenerateArea').isVisible(),false);
   assert.equal(await viewer.page.locator('#downloadPracticeDocx').isDisabled(),true);
   assert.deepEqual(viewer.errors,[]);
  }finally{await viewer.context.close()}
  const teacher=await newSession(),sid=schools[0].sid,uid='alpha-teacher',subjectId='question-duty-science9',base='schools/'+sid;
  const subjectRef=db.doc(base+'/subjects/'+subjectId),dutyRef=db.doc(base+'/teacher_assignments/'+[sid,uid,'9',subjectId].join(':'));
  try{
   await subjectRef.set({schoolId:sid,class:'9',name:'विज्ञान तथा प्रविधि',active:true,creditHour:4,theoryFullMarks:50,practicalFullMarks:50});
   await dutyRef.set({schoolId:sid,uid,classId:'9',subjectId,active:true});
   await login(teacher.page,sid,uid);
   const link=teacher.page.locator('#manageExamMenu a[href="./question-paper.html"]');
   if(!await link.evaluate(el=>el.closest('details').open))await teacher.page.locator('#manageExamMenu > summary').click();
   await link.click();
   const q=teacher.page.locator('#nativeQuestionPaper');
   await q.locator('#resourceArea').waitFor({state:'visible'});
   assert.deepEqual(await q.locator('#grade9CurriculumSubject option:not([disabled])').evaluateAll(a=>a.map(o=>o.value)),['science']);
   assert.equal(await q.locator('#mathPracticeArea').isVisible(),false);
   assert.equal(await q.locator('#computerGenerateArea').isVisible(),false);
   assert.equal(await q.locator('#preview8').isDisabled(),true);
   assert.equal(await q.locator('#preview10').isDisabled(),true);
   await q.locator('#grade9CurriculumTopics input:not([disabled])').first().check();
   await q.locator('#grade9CurriculumMarks').fill('1');
   await q.locator('#generateGrade9Curriculum').click();
   await q.locator('#downloadPracticeDocx:enabled').waitFor({state:'visible'});
   const download=teacher.page.waitForEvent('download',{timeout:30000});await q.locator('#downloadPracticeDocx').click();
   assert.match((await download).suggestedFilename(),/^UNREVIEWED-Class-9-Practice\.docx$/);
   await q.locator('#downloadPracticeDocx:enabled').waitFor({state:'visible'});
   await dutyRef.update({active:false});
   await q.locator('#downloadPracticeDocx').click();
   await q.locator('#downloadPracticeDocx:disabled').waitFor({state:'visible'});
   await q.locator('#message').filter({hasText:'Word निर्यात रोकियो'}).waitFor({state:'visible'});
   assert.equal(await q.locator('#grade9CurriculumArea').isVisible(),false);
   assert.equal(await q.locator('#paperFrame').getAttribute('srcdoc'),null);
   assert.deepEqual(teacher.errors,[]);
  }finally{await teacher.context.close();await dutyRef.delete();await subjectRef.delete()}
  console.log('PASS assigned Class 9 Science teacher practice and DOCX; unrelated subjects and revoked export denied');
  console.log('PASS real Question Paper browser: 11-subject library, Computer and Math generation, actual unreviewed landscape DOCX, Viewer generation denied');
 }
 // Real Staff XLSX import: same Employee ID in different schools is allowed,
 // but same-school duplicates and revoked accounts must not write anything.
 {
  const school=schools[0],foreign=schools[1],base='schools/'+school.sid,foreignBase='schools/'+foreign.sid;
  const original={schoolId:school.sid,staffId:'EXISTING-01',nameEnglish:'Existing Staff',name:'Existing Staff',position:'Teacher'};
  const foreignRecord={...original,schoolId:foreign.sid,staffId:'000071',name:'Foreign Staff',nameEnglish:'Foreign Staff'};
  await db.doc(base+'/staff/existing').set(original);
  await db.doc(foreignBase+'/staff/existing').set(foreignRecord);
  const staffRow=['000071','शिक्षक','Imported Staff','Kathmandu','Secondary','2081-01-01','Permanent','MA','Science','00123456','कार्यरत'];
  const second=['EMP-072','','Second Staff','','Primary','','','','','','कार्यरत'];
  const {context,page,errors}=await newSession();
  const upload=async rows=>{
   const blob=excelWorkbook(V46_STAFF_EXCEL_HEADERS,rows,{sheetName:'Staff'});
   await page.locator('#staffImportFile').setInputFiles({name:'staff.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(await blob.arrayBuffer())});
   await page.locator('#previewStaffImport').click();
   await wait(page,()=>!document.getElementById('previewStaffImport').disabled);
  };
  try{
   await login(page,school.sid,'alpha-admin');
   await page.goto(origin+'/staff.html?schoolId='+school.sid);
   await wait(page,()=>!document.getElementById('staffImportArea').hidden&&!document.getElementById('refresh').disabled);
   await upload([staffRow,second]);
   assert.equal(await page.locator('#saveStaffImport').isDisabled(),false,await page.locator('#staffImportSummary').textContent());
   assert.equal((await db.collection(base+'/staff').get()).size,1);
   // A cancelled confirmation never writes or invalidates the review.
   page.once('dialog',d=>d.dismiss());await page.locator('#saveStaffImport').click();
   assert.equal((await db.collection(base+'/staff').get()).size,1);
   page.once('dialog',d=>d.accept());await page.locator('#saveStaffImport').click();
   await wait(page,()=>document.getElementById('staffImportSummary').textContent.includes('2 नयाँ कर्मचारी विवरण सुरक्षित भए'));
   const records=(await db.collection(base+'/staff').get()).docs;
   assert.equal(records.length,3);
   const imported=records.find(d=>d.data().staffId==='000071').data();
   assert.deepEqual(imported,{schoolId:school.sid,staffId:'000071',name:'Imported Staff',nameEnglish:'Imported Staff',nameNepali:'शिक्षक',position:'Secondary',levelCategory:'Secondary',permanentAddress:'Kathmandu',appointmentDateBs:'2081-01-01',appointmentType:'Permanent',qualification:'MA',subject:'Science',phone:'00123456',status:'कार्यरत'});
   assert.deepEqual((await db.doc(base+'/staff/existing').get()).data(),original);
   assert.deepEqual((await db.doc(foreignBase+'/staff/existing').get()).data(),foreignRecord);
   await wait(page,()=>!document.getElementById('previewStaffImport').disabled);
   await wait(page,()=>document.getElementById('staffRows').textContent.includes('Imported Staff'));
   await page.locator('#staffRows tr').filter({hasText:'Imported Staff'}).getByRole('button',{name:'Edit',exact:true}).click();
   await wait(page,()=>!document.getElementById('staffEditArea').hidden);
   assert.equal(await page.locator('#editStaffId').inputValue(),'000071');
   await page.locator('#editStaff-email').fill('staff-profile@example.invalid');
   await page.locator('#editStaff-phone').fill('00009876');
   assert.equal(await page.locator('#saveStaffEdit').textContent(),'Update');
   page.once('dialog',d=>d.accept());await page.locator('#saveStaffEdit').click();
   await wait(page,()=>document.getElementById('message').textContent.includes('कर्मचारी विवरण सुरक्षित भयो'));
   const edit=(await db.collection(base+'/staff').get()).docs.find(d=>d.data().staffId==='000071').data();
   assert.equal(edit.email,'staff-profile@example.invalid');assert.equal(edit.phone,'00009876');assert.equal(edit.authUid,undefined);
   assert.deepEqual((await db.doc(foreignBase+'/staff/existing').get()).data(),foreignRecord);
   await upload([['emp-072',...second.slice(1)]]);
   assert.equal(await page.locator('#saveStaffImport').isDisabled(),true);
   await upload([['EMP-073',...second.slice(1)]]);
   assert.equal(await page.locator('#saveStaffImport').isDisabled(),false);
   await db.doc(base+'/members/alpha-admin').update({active:false});
   page.once('dialog',d=>d.accept());await page.locator('#saveStaffImport').click();
   await wait(page,()=>document.getElementById('staffImportSummary').textContent.includes('Import पुष्टि भएन'));
   assert.equal((await db.collection(base+'/staff').get()).size,3);
   await db.doc(base+'/members/alpha-admin').update({active:true});
   assert.deepEqual(errors,[]);
  }finally{await db.doc(base+'/members/alpha-admin').update({active:true});await context.close()}
  const viewer=await newSession();
  try{
   await login(viewer.page,school.sid,'alpha-viewer');
   await viewer.page.goto(origin+'/staff.html?schoolId='+school.sid);
   await wait(viewer.page,()=>!document.getElementById('records').hidden);
   assert.equal(await viewer.page.locator('#staffImportArea').isVisible(),false);
   assert.equal(await viewer.page.locator('#saveStaffImport').isDisabled(),true);
   await wait(viewer.page,()=>document.getElementById('staffRows').textContent.includes('Imported Staff'));
   assert.ok(!(await viewer.page.locator('#staffRows').textContent()).includes('Foreign Staff'));
   assert.deepEqual(viewer.errors,[]);
  }finally{await viewer.context.close()}
  console.log('PASS Staff XLSX import: all 11 fields, leading zeros, no overwrite, same-school duplicate, cross-school isolation, cancelled confirmation, revoked admin and Viewer read-only');
 }
 // Real XLSX upload, isolated Auth, atomic Staff link and teacher assignment.
 {
  const school=schools[0],foreign=schools[1],base='schools/'+school.sid;
  const staffRef=db.doc(base+'/staff/batch-teacher'),foreignStaff=db.doc('schools/'+foreign.sid+'/staff/batch-teacher');
  const staff={schoolId:school.sid,name:'Batch Teacher',position:'Teacher',staffId:'EMP-BATCH'};
  await staffRef.set(staff);await foreignStaff.set({...staff,schoolId:foreign.sid});
  const batchEmail=email('alpha-batch-teacher'),unmatchedEmail=email('alpha-batch-unmatched');
  const {context,page,errors}=await newSession();
  const upload=async rows=>{
   const blob=excelWorkbook(['Name','Email','Password'],rows,{sheetName:'Teacher_Accounts'});
   await page.locator('#teacherBatchFile').setInputFiles({name:'teacher-accounts.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(await blob.arrayBuffer())});
   await page.locator('#teacherBatchPreview').click();
   await wait(page,()=>!document.getElementById('teacherBatchPreview').disabled);
  };
  try{
   await login(page,school.sid,'alpha-admin');
   await page.goto(origin+'/school-admin.html?schoolId='+school.sid);
   await wait(page,()=>!document.getElementById('schoolArea').hidden);
   await page.locator('#teacherBatch summary').click();
   await upload([['Batch Teacher',batchEmail,password],['Batch Teacher',batchEmail.toUpperCase(),password]]);
   assert.equal(await page.locator('#teacherBatchCreate').isDisabled(),true);
   assert.match(await page.locator('#teacherBatchStatus').textContent(),/दोहोरिएको/);
   await assert.rejects(admin.getUserByEmail(batchEmail),e=>e.code==='auth/user-not-found');
   await upload([['Batch Teacher',batchEmail,password],['Unmatched Teacher',unmatchedEmail,password]]);
   assert.equal(await page.locator('#teacherBatchCreate').isDisabled(),false,await page.locator('#teacherBatchStatus').textContent());
   assert.match(await page.locator('#teacherBatchRows').textContent(),/Staff matched/);
   assert.match(await page.locator('#teacherBatchRows').textContent(),/No Staff match/);
   assert.ok(!(await page.locator('#teacherBatchRows').textContent()).includes(password));
   assert.equal((await staffRef.get()).data().authUid,undefined);
   await assert.rejects(admin.getUserByEmail(batchEmail),e=>e.code==='auth/user-not-found');
   page.once('dialog',dialog=>dialog.accept());await page.locator('#teacherBatchCreate').click();
   await wait(page,()=>document.getElementById('teacherBatchStatus').textContent.includes('2 निष्क्रिय सदस्यता बन्यो'));
   const linkedUid=(await admin.getUserByEmail(batchEmail)).uid,unmatchedUid=(await admin.getUserByEmail(unmatchedEmail)).uid;
   for(const uid of [linkedUid,unmatchedUid]){
    assert.deepEqual((await db.doc(base+'/members/'+uid).get()).data(),{uid,schoolId:school.sid,role:'teacher',active:false});
    assert.equal((await db.doc('schools/'+foreign.sid+'/members/'+uid).get()).exists,false);
    assert.equal((await db.doc('v47_super_admins/'+uid).get()).exists,false);
   }
   assert.deepEqual((await staffRef.get()).data(),{...staff,email:batchEmail,authUid:linkedUid});
   assert.deepEqual((await foreignStaff.get()).data(),{...staff,schoolId:foreign.sid});
   const before=await newSession();try{await login(before.page,school.sid,linkedUid,false,'1',batchEmail)}finally{await before.context.close()}
   const row=page.locator('#members tr').filter({hasText:linkedUid});await row.waitFor({state:'visible'});
   page.once('dialog',dialog=>dialog.accept());await row.getByRole('button',{name:'Activate',exact:true}).click();
   await wait(page,uid=>Array.from(document.querySelectorAll('#members tr')).some(r=>r.textContent.includes(uid)&&r.textContent.includes('Deactivate')),linkedUid);
   const after=await newSession();try{await login(after.page,school.sid,linkedUid,true,'1',batchEmail);await after.page.goto(origin+'/primary-assessment.html?schoolId='+school.sid);await wait(after.page,()=>document.getElementById('status').textContent.includes('मूल्याङ्कन जिम्मेवारी तोकिएको छैन'));assert.equal(await after.page.locator('#teacherWorksheet').isVisible(),false)}finally{await after.context.close()}
   const wrong=await newSession();try{await login(wrong.page,foreign.sid,linkedUid,false,'1',batchEmail)}finally{await wrong.context.close()}
   await page.locator('#assignmentUid').fill(linkedUid);await page.locator('#assignmentClass').selectOption('1');await page.locator('#assignmentSubject').fill('math');
   page.once('dialog',dialog=>dialog.accept());await page.locator('#assignTeacher').click();
   await wait(page,()=>!document.getElementById('assignTeacher').disabled);
   const assignment=db.doc(base+'/teacher_assignments/'+[school.sid,linkedUid,'1','math'].join(':'));
   assert.deepEqual((await assignment.get()).data(),{schoolId:school.sid,uid:linkedUid,classId:'1',subjectId:'math',active:false});
   page.once('dialog',dialog=>dialog.accept());await page.locator('#activateAssignment').click();
   await wait(page,()=>!document.getElementById('activateAssignment').disabled);
   assert.equal((await assignment.get()).data().active,true);
   const assigned=await newSession();
   try{
    await login(assigned.page,school.sid,linkedUid,true,'1',batchEmail);
    assert.equal(await assigned.page.locator('#teacherNoDutyNotice').isVisible(),false);
    assert.equal(await assigned.page.locator('.quick-action[href="./marks-entry.html"]').isVisible(),true);
    assert.equal(await assigned.page.locator('.quick-action[href="./attendance.html"]').isVisible(),true);
    await assigned.page.locator('.quick-action[href="./attendance.html"]').click();
    const av=assigned.page.locator('#nativeAttendance');
    await av.locator('#subjectAttendancePanel').waitFor({state:'visible'});
    assert.equal(await av.locator('#dailyAttendanceArea').isVisible(),false);
    assert.equal(await av.locator('#attendanceModeDaily').isVisible(),false);
    assert.equal(await av.locator('#attendanceModeSubject').getAttribute('aria-pressed'),'true');
    await av.locator('#saClass').selectOption('1');
    await av.locator('#saLoadSubjects').click();
    await av.locator('#saSubject option[value="math"]').waitFor({state:'attached'});
    await av.locator('#saSubject').selectOption('math');
    await av.locator('#saLoadStudents').click();
    await av.locator('#saStudent option[value="s1"]').waitFor({state:'attached'});
    await av.locator('#saStudent').selectOption('s1');
    await av.locator('#saLoadRecord').click();
    await av.locator('#saSaved').filter({hasText:/Not marked|Saved:/}).waitFor({state:'visible'});
    assert.equal(await av.locator('#saStatus').isEnabled(),true);
   }finally{await assigned.context.close()}
   assert.deepEqual(errors,[]);
   console.log('PASS real XLSX Teacher accounts, duplicate rejection, Staff transaction, inactive login, activation, tenant isolation and class/subject assignment');
  }finally{await context.close()}
 }
 // Real Grade 12 subject-specific private Draft entry, save and review.
 // Use temporary named-ready fixture, independent exact assignment records.
 {
  const sid=schools[0].sid,base='schools/'+sid,registry=db.doc(base),klass='12',sub='neb_sparse_browser',a='neb_sparse_a',b='neb_sparse_b',teacherUid='alpha-teacher';
  const original=(await registry.get()).data(),id=klass+'_'+sub+'_final',scope={schoolId:sid,classId:klass,subjectId:sub,examId:'final'};
  const components=[{key:'theory',name:'Theory',fullMarks:75},{key:'internal',name:'Internal',fullMarks:25}];
  const aPath=base+'/subject_assignments/'+a+':'+sub,bPath=base+'/subject_assignments/'+b+':'+sub;
  const teacherPath=base+'/teacher_mark_drafts/'+teacherUid+'/class_drafts/'+id,adminPath=base+'/class_mark_drafts/'+id,reviewPath=base+'/class_mark_draft_reviews/'+id+'/revisions/r1';
  const manifest=base+'/class_roster_manifests/'+klass;
  const fixture=new Map([
   [base+'/students/'+a,{schoolId:sid,class:klass,active:true,name:'NEB Sparse A'}],
   [base+'/students/'+b,{schoolId:sid,class:klass,active:true,name:'NEB Sparse B'}],
   [manifest,{schoolId:sid,classId:klass,version:1,ids:[a,b],names:{[a]:'NEB Sparse A',[b]:'NEB Sparse B'}}],
   [base+'/subjects/'+sub,{schoolId:sid,class:klass,active:true,name:'Custom Upper Secondary Subject',creditHour:5,theoryFullMarks:75,practicalFullMarks:25}],
   [base+'/mark_settings/'+id,{...scope,id,active:true,components}],
   [aPath,{schoolId:sid,class:klass,studentId:a,subjectId:sub}],
   [base+'/teacher_assignments/'+[sid,teacherUid,klass,sub].join(':'),{schoolId:sid,uid:teacherUid,classId:klass,subjectId:sub,active:true}]
  ]);
  const extras=[bPath,teacherPath,adminPath,reviewPath];
  const t=await newSession(),ad=await newSession();
  const login=async(page,route,uid)=>{
   await page.goto(origin+'/'+route+'.html?schoolId='+sid);await wait(page,()=>!document.getElementById('login').disabled);
   await page.locator('#email').fill(email(uid));await page.locator('#password').fill(password);await page.locator('#login').click();await wait(page,()=>!document.getElementById('work').hidden);
  };
  try{
   for(const p of [...fixture.keys(),...extras])assert.equal((await db.doc(p).get()).exists,false,p+' collision');
   const batch=db.batch();for(const [p,v] of fixture)batch.set(db.doc(p),v);await batch.commit();await registry.update({rosterManifestMode:'ready'});
   const oldMarks=(await db.collection(base+'/marks').get()).size,oldOfficial=(await db.collection(base+'/official_marks_pointers').get()).size;
   await login(t.page,'teacher-assigned-class',teacherUid);
   await t.page.locator('#classId').selectOption(klass);await t.page.locator('#draftTerm').selectOption('final');
   await wait(t.page,subject=>Array.from(document.getElementById('subjectId').options).some(o=>o.value===subject),sub);
   await t.page.locator('#subjectId').selectOption(sub);await t.page.locator('#loadTeacherDraft').click();
   await wait(t.page,()=>document.querySelectorAll('#teacherDraftRows tr').length===1);
   assert.equal(await t.page.locator('#teacherDraftRows tr').getAttribute('data-student-id'),a);
   await t.page.locator('#teacherDraftRows input[data-component="theory"]').fill('60');
   await t.page.locator('#teacherDraftRows input[data-component="internal"]').fill('20');
   await t.page.locator('#inspectTeacherDraft').click();await wait(t.page,()=>!document.getElementById('saveTeacherDraft').disabled);
   t.page.once('dialog',d=>d.accept());await t.page.locator('#saveTeacherDraft').click();
   await wait(t.page,()=>document.getElementById('teacherDraftStatus').textContent.includes('Revision 1 सुरक्षित'));
   const savedTeacher=(await db.doc(teacherPath).get()).data();
   assert.equal(savedTeacher.rosterCount,1);assert.deepEqual(savedTeacher.entries,[{studentId:a,isAbsent:false,values:{theory:60,internal:20},totalObtained:80}]);
   await t.page.locator('#loadTeacherDraft').click();await wait(t.page,()=>document.getElementById('teacherDraftStatus').textContent.includes('Draft Revision 1 सुरक्षित'));
   assert.equal(await t.page.locator('#teacherDraftRows input[data-component="theory"]').inputValue(),'60');
   await login(ad.page,'marks-entry','alpha-admin');
   await ad.page.locator('#schoolClass').selectOption(klass);await ad.page.locator('#term').selectOption('final');
   await ad.page.locator('#loadSubjects').click();await wait(ad.page,subject=>Array.from(document.getElementById('subjectId').options).some(o=>o.value===subject),sub);
   await ad.page.locator('#subjectId').selectOption(sub);await ad.page.locator('#loadClassMarks').click();
   await wait(ad.page,()=>!document.getElementById('inspectClassMarks').disabled);
   assert.equal(await ad.page.locator('#classMarkRows tr').count(),1);assert.equal(await ad.page.locator('#classMarkRows tr').getAttribute('data-student-id'),a);
   await ad.page.locator('#classMarkRows input[data-field="theory"]').fill('60');
   await ad.page.locator('#classMarkRows input[data-field="internal"]').fill('20');
   await ad.page.locator('#inspectClassMarks').click();await wait(ad.page,()=>!document.getElementById('saveClassDraft').disabled);
   ad.page.once('dialog',d=>d.accept());await ad.page.locator('#saveClassDraft').click();
   await wait(ad.page,()=>document.getElementById('classDraftStatus').textContent.includes('Revision 1 सुरक्षित भयो'));
   assert.equal(await ad.page.locator('#saveClassDraft').textContent(),'Update');
   const savedAdmin=(await db.doc(adminPath).get()).data();
   assert.equal(savedAdmin.rosterCount,1);assert.deepEqual(savedAdmin.entries,savedTeacher.entries);
   ad.page.once('dialog',d=>d.accept());await ad.page.locator('#privateClassReview').click();
   await wait(ad.page,()=>document.getElementById('privateClassReviewStatus').textContent.includes('निजी समीक्षा पुष्टि भयो'));
   assert.deepEqual((await db.doc(reviewPath).get()).data().draft,savedAdmin);
   // New assignment after the form was loaded invalidates the pinned roster.
   await ad.page.locator('#classMarkRows input[data-field="theory"]').fill('61');
   await ad.page.locator('#inspectClassMarks').click();await wait(ad.page,()=>!document.getElementById('saveClassDraft').disabled);
   await db.doc(bPath).set({schoolId:sid,class:klass,studentId:b,subjectId:sub});
   ad.page.once('dialog',d=>d.accept());await ad.page.locator('#saveClassDraft').click();
   await wait(ad.page,()=>document.getElementById('classDraftStatus').textContent.includes('Draft Save को स्थिति पुष्टि भएन'));
   assert.deepEqual((await db.doc(adminPath).get()).data(),savedAdmin);
   await db.doc(bPath).delete();
   assert.deepEqual((await db.doc(teacherPath).get()).data(),savedTeacher);
   // This is an isolated synthetic fixture. Retire only its temporary direct
   // Admin Draft/review to independently exercise the create-only Teacher handoff.
   await db.doc(reviewPath).delete();await db.doc(adminPath).delete();
   const rev=await newSession();
   try{
    const page=rev.page;await page.goto(origin+'/teacher-draft-review.html?schoolId='+sid);
    await wait(page,()=>!document.getElementById('login').disabled);
    await page.locator('#email').fill(email('alpha-admin'));await page.locator('#password').fill(password);await page.locator('#login').click();await wait(page,()=>!document.getElementById('reviewArea').hidden);
    await page.locator('#classId').selectOption(klass);await page.locator('#loadReviewAssignments').click();await wait(page,()=>!document.getElementById('reviewAssignment').disabled);
    const choice=await page.locator('#reviewAssignment option').evaluateAll((opts,uid)=>opts.find(o=>o.textContent.includes(uid)&&o.textContent.includes('Custom Upper Secondary Subject'))?.value,teacherUid);
    assert.ok(choice);await page.locator('#reviewAssignment').selectOption(choice);await page.locator('#examId').selectOption('final');
    await page.locator('#review').click();await wait(page,()=>!document.getElementById('copyDraft').disabled);
    assert.equal(await page.locator('#reviewRows tr').count(),1);
    assert.deepEqual((await page.locator('#reviewRows tr td').allTextContents()).slice(-3),['60','20','80']);
    const dl=page.waitForEvent('download',{timeout:30000});await page.locator('#exportDraft').click();const file=await dl;assert.match((await readFile(await file.path())).toString(),/DRAFT ONLY/);
    await wait(page,()=>!document.getElementById('exportDraft').disabled);
    page.once('dialog',d=>d.accept());await page.locator('#copyDraft').click();await wait(page,()=>document.getElementById('reviewStatus').textContent.includes('नयाँ Admin Draft सुरक्षित भयो'));
    const copied=(await db.doc(adminPath).get()).data();assert.deepEqual(copied.entries,savedTeacher.entries);
    await page.locator('#review').click();await wait(page,()=>!document.getElementById('approveMatchingDraft').disabled);
    assert.equal(await page.locator('#copyDraft').isDisabled(),true);
    page.once('dialog',d=>d.accept());await page.locator('#approveMatchingDraft').click();await wait(page,()=>document.getElementById('privateReviewStatus').textContent.includes('निजी समीक्षा पुष्टि भयो'));
    assert.deepEqual((await db.doc(reviewPath).get()).data().draft,copied);
    assert.deepEqual((await db.doc(teacherPath).get()).data(),savedTeacher);
    assert.deepEqual(rev.errors,[]);
    console.log('PASS actual NEB Teacher to Admin private handoff, Excel review, create-only copy and immutable matching review');
   }finally{await rev.context.close();}
   assert.equal((await db.collection(base+'/marks').get()).size,oldMarks);assert.equal((await db.collection(base+'/official_marks_pointers').get()).size,oldOfficial);
   assert.deepEqual(t.errors,[]);assert.deepEqual(ad.errors,[]);
   console.log('PASS actual NEB subject-specific Admin and Teacher private Save/reload, immutable review, stale assignment refusal and official data unchanged');
  }finally{await t.context.close();await ad.context.close();await registry.set(original);for(const p of [...extras,...fixture.keys()].reverse())await db.doc(p).delete();}
 }
 // Complete selected-class table: >100 students, empty class, fast class
 // switch and read-only Viewer action controls. Synthetic fixtures only.
 {
  const sid=schools[0].sid,base='schools/'+sid;
  const refs=Array.from({length:105},(_,i)=>db.doc(base+'/students/browser_table_'+String(i).padStart(3,'0')));
  const session=await newSession();
  try{
   const batch=db.batch();
   for(const [i,ref] of refs.entries())batch.set(ref,{schoolId:sid,class:'UKG',name:'Table Synthetic '+i,active:true,rollNo:String(i+1)});
   await batch.commit();
   const {page,errors}=session;
   await page.goto(origin+'/students.html?schoolId='+sid);
   await wait(page,()=>!document.getElementById('login').disabled);
   await page.locator('#email').fill(email('alpha-viewer'));await page.locator('#password').fill(password);await page.locator('#login').click();
   await wait(page,()=>!document.getElementById('recordsArea').hidden);
   await page.locator('#studentClassFilter').selectOption('UKG');
   await wait(page,()=>document.getElementById('count').textContent==='Class UKG · 105 students');
   assert.equal(await page.locator('#students tr').count(),105);
   assert.equal(await page.locator('#students tr').last().locator('td').first().textContent(),'105');
   assert.equal(await page.locator('#next').isVisible(),false);
   assert.equal(await page.locator('#students button').count(),0);
   await page.locator('#studentClassFilter').selectOption('LKG');
   await wait(page,()=>document.getElementById('count').textContent==='Class LKG · 0 students');
   assert.equal(await page.locator('#students tr').count(),0);
   await page.locator('#studentClassFilter').selectOption('UKG');
   await page.locator('#studentClassFilter').selectOption('LKG');
   await wait(page,()=>document.getElementById('count').textContent==='Class LKG · 0 students');
   assert.equal(await page.locator('#students tr').count(),0);
   assert.deepEqual(errors,[]);
   console.log('PASS complete selected-class Student table: 105 records across pages, empty and rapid class switching, Viewer read-only');
  }finally{await session.context.close();const batch=db.batch();for(const ref of refs)batch.delete(ref);await batch.commit();}
 }
 // Actual Student Information browser edit against the named-ready Rules.
 // Temporary synthetic record only. Restore registry and delete only fixtures.
 {
  const sid=schools[0].sid,base='schools/'+sid,registry=db.doc(base);
  const original=(await registry.get()).data(),pupil=db.doc(base+'/students/browser_edit_fixture');
  const manifest=db.doc(base+'/class_roster_manifests/12');
  assert.equal((await pupil.get()).exists,false);
  assert.equal((await manifest.get()).exists,false);
  const initial={schoolId:sid,class:'12',name:'Browser Edit Synthetic',active:true,rollNo:'4',studentNameNepali:'परीक्षण विद्यार्थी'};
  const betaRef=db.doc('schools/'+schools[1].sid+'/students/s1'),betaBefore=(await betaRef.get()).data();
  const marksBefore=(await db.collection(base+'/marks').get()).size;
  const loginStudents=async(page,uid)=>{
   await page.goto(origin+'/students.html?schoolId='+sid);
   await wait(page,()=>!document.getElementById('login').disabled);
   await page.locator('#email').fill(email(uid));await page.locator('#password').fill(password);
   await page.locator('#login').click();
   await wait(page,()=>!document.getElementById('recordsArea').hidden);
   await page.locator('#studentClassFilter').selectOption('12');
   await page.locator('#students tr[data-student-id="browser_edit_fixture"]').waitFor({state:'visible'});
   assert.equal(await page.locator('#students tr').count(),1);
   assert.equal(await page.locator('#count').textContent(),'Class 12 · 1 students');
  };
  try{
   await pupil.set(initial);
   await manifest.set({schoolId:sid,classId:'12',version:1,ids:['browser_edit_fixture'],names:{browser_edit_fixture:initial.name}});
   await registry.update({rosterManifestMode:'ready'});
   const session=await newSession();
   try{
    const {page,errors}=session;
    await loginStudents(page,'alpha-admin');
    const row=page.locator('#students tr[data-student-id="browser_edit_fixture"]');
    await row.getByRole('button',{name:'Edit',exact:true}).click();
    assert.equal(await page.locator('#editArea').isVisible(),true);
    assert.equal(await page.locator('#editName').inputValue(),initial.name);
    await page.locator('#editName').fill('Browser Corrected Synthetic');
    await page.locator('#editRoll').fill('');
    page.once('dialog',dialog=>dialog.accept());
    assert.equal(await page.locator('#saveStudentEdit').textContent(),'Update');
    await page.locator('#saveStudentEdit').click();
    await wait(page,()=>document.getElementById('editArea').hidden&&document.getElementById('message').textContent.includes('विद्यार्थीको विवरण सुरक्षित भयो'));
    assert.deepEqual((await pupil.get()).data(),{...initial,name:'Browser Corrected Synthetic',rollNo:''});
    assert.equal((await manifest.get()).data().names.browser_edit_fixture,'Browser Corrected Synthetic');
    assert.equal((await manifest.get()).data().version,2);
    await row.getByRole('button',{name:'Edit',exact:true}).click();
    const guardian=page.locator('[data-edit-student-profile="guardianName"]');
    await page.locator('#editArea .student-group-button').filter({hasText:'Basic Information'}).click();
    await page.locator('[data-edit-student-profile="section"]').fill('B');
    await page.locator('#editArea .student-group-button').filter({hasText:'Family & Contact'}).click();
    await guardian.fill('Synthetic Guardian');
    assert.equal(await page.locator('#saveStudentEdit').textContent(),'Update');
    page.once('dialog',dialog=>dialog.accept());
    await page.locator('#saveStudentEdit').click();
    await wait(page,()=>document.getElementById('editArea').hidden&&document.getElementById('message').textContent.includes('विद्यार्थीको विवरण सुरक्षित भयो'));
    assert.equal((await pupil.get()).data().guardianName,'Synthetic Guardian');
    assert.equal((await pupil.get()).data().section,'B');
    assert.equal((await manifest.get()).data().version,2,'Profile-only update must not change roster version');
    await row.getByRole('button',{name:'Edit',exact:true}).click();
    await pupil.update({rollNo:'9'}); // concurrent synthetic profile change
    await page.locator('#editRoll').fill('10');
    page.once('dialog',dialog=>dialog.accept());
    await page.locator('#saveStudentEdit').click();
    await wait(page,()=>document.getElementById('message').textContent.includes('सच्याउन सकिएन'));
    assert.equal((await pupil.get()).data().rollNo,'9');
    assert.equal((await manifest.get()).data().version,2);
    await page.locator('#cancelStudentEdit').click();
    assert.equal(await page.locator('#editArea').isVisible(),false);
    assert.deepEqual(errors,[]);
   }finally{await session.context.close()}
   const viewer=await newSession();
   try{
    await loginStudents(viewer.page,'alpha-viewer');
    assert.equal(await viewer.page.locator('#students button').count(),0);
    assert.equal(await viewer.page.locator('#createArea').isVisible(),false);
    assert.equal(await viewer.page.locator('#editArea').isVisible(),false);
    assert.deepEqual(viewer.errors,[]);
   }finally{await viewer.context.close()}
   assert.deepEqual((await betaRef.get()).data(),betaBefore);
   assert.equal((await db.collection(base+'/marks').get()).size,marksBefore);
   console.log('PASS Chromium Student Information: Admin name/optional roll edit, named manifest version, stale editor denial, Viewer read-only and foreign school/marks unchanged');
  }finally{
   await registry.set(original);
   await manifest.delete();await pupil.delete();
  }
 }
 // Trusted bootstrap proof in the actual isolated Firebase emulator.
 {
  const sid='44444004',reg=db.doc('schools/'+sid),pupil=reg.collection('students').doc('s1');
  await reg.set({id:sid,name:'Roster Bootstrap Synthetic',iemisCode:sid,active:true,rosterManifestMode:'bootstrap'});
  const args={firestore:db,schoolId:sid,projectId,emulatorHost:'127.0.0.1:8081'};
  const pupilData={schoolId:sid,class:'9',active:true,name:'Bootstrap Student',rollNo:''};
  await pupil.set({...pupilData,nameEnglish:'Conflicting alternate field'});
  try{
   await assert.rejects(bootstrapNamedRostersInEmulator(args),/reconciliation/);
   assert.equal((await reg.collection('class_roster_manifests').get()).size,0);
   assert.equal((await reg.get()).data().rosterManifestMode,'bootstrap');
   await pupil.set(pupilData);
   const collision=reg.collection('class_roster_manifests').doc('9');
   await collision.set({schoolId:sid,classId:'9',version:1,ids:[],names:{}});
   await assert.rejects(bootstrapNamedRostersInEmulator(args),/Existing roster manifest retained/);
   assert.deepEqual((await collision.get()).data().ids,[]);
   await collision.delete();
   const result=await bootstrapNamedRostersInEmulator(args);
   assert.equal(result.classes,15);assert.equal(result.students,1);
   assert.equal((await reg.get()).data().rosterManifestMode,'ready');
   assert.deepEqual((await collision.get()).data().names,{s1:pupilData.name});
   assert.deepEqual((await reg.collection('class_roster_manifests').doc('12').get()).data().ids,[]);
   assert.deepEqual((await pupil.get()).data(),pupilData);
   await assert.rejects(bootstrapNamedRostersInEmulator(args),/bootstrap lock/);
   console.log('PASS actual emulator atomic named bootstrap: all 15 classes, empty class, collision and incompatible schema refusal, existing student preserved');
   // Fresh synthetic legacy state: prove review-bound transition in one transaction.
   for(const snap of (await reg.collection('class_roster_manifests').get()).docs)await snap.ref.delete();
   await reg.update({rosterManifestMode:'legacy'});
   const plan=await previewLegacyRosterPlan({firestore:db,schoolId:sid});
   assert.equal(plan.students,1);assert.equal(plan.classes,15);assert.equal(plan.writeAuthorized,false);
   assert.equal((await reg.get()).data().rosterManifestMode,'legacy');
   assert.equal((await reg.collection('class_roster_manifests').get()).size,0);
   const reviewed={...args,confirmation:plan.confirmation,approval:'ACTIVATE SYNTHETIC ROSTERS'};
   await assert.rejects(activateReviewedLegacyRosterInEmulator({...reviewed,approval:''}),/approval/);
   await pupil.update({name:'Changed Synthetic Student'});
   await assert.rejects(activateReviewedLegacyRosterInEmulator(reviewed),/Reviewed roster changed/);
   assert.equal((await reg.collection('class_roster_manifests').get()).size,0);
   const changed=await previewLegacyRosterPlan({firestore:db,schoolId:sid});
   const activated=await activateReviewedLegacyRosterInEmulator({...reviewed,confirmation:changed.confirmation});
   assert.equal(activated.classes,15);assert.equal(activated.students,1);
   assert.equal((await reg.get()).data().rosterManifestMode,'ready');
   assert.deepEqual((await collision.get()).data().names,{s1:'Changed Synthetic Student'});
   assert.deepEqual((await pupil.get()).data(),{...pupilData,name:'Changed Synthetic Student'});
   await assert.rejects(activateReviewedLegacyRosterInEmulator({...reviewed,confirmation:changed.confirmation}),/Active legacy school required/);
   console.log('PASS exact reviewed legacy roster transition in emulator: read-only preview, no consent refusal, changed roster refusal, atomic 15 manifests and registry only, repeat refusal');

  }finally{
   const batch=db.batch();
   for(const snap of (await reg.collection('class_roster_manifests').get()).docs)batch.delete(snap.ref);
   batch.delete(pupil);batch.delete(reg);await batch.commit();
  }
 }
 // Register a third synthetic school using the actual Super Admin UI.
 const newSchoolId='33333003',newEmail=email('new-school-admin');
 {
  const {context,page,errors}=await newSession();
  try{
   await page.setViewportSize({width:375,height:812});
   await page.goto(origin+'/admin.html');
   await wait(page,()=>!document.getElementById('login').disabled);
   assert.equal(await page.locator('#adminArea').isVisible(),false);
   assert.equal(await page.locator('#connect').isVisible(),false);
   await page.locator('#email').fill(email('platform-admin'));await page.locator('#password').fill(password);
   await page.locator('#login').click();await wait(page,()=>!document.getElementById('adminArea').hidden);
   await page.locator('#newAdminAccount summary').click();await page.locator('#newAdminEmail').fill(newEmail);await page.locator('#newAdminPassword').fill(password);
   page.once('dialog',dialog=>dialog.accept());await page.locator('#createAdminAccount').click();
   try{await wait(page,()=>document.getElementById('adminUid').value.length>=6&&!document.getElementById('register').disabled)}catch(error){throw Error('Synthetic account creation failed: '+await page.locator('#accountStatus').textContent(),{cause:error})}
   assert.equal(await page.locator('#superLoginFields').isVisible(),false);
   const newUid=await page.locator('#adminUid').inputValue();
   assert.equal((await admin.getUserByEmail(newEmail)).uid,newUid);
   assert.equal(await page.locator('#newAdminPassword').inputValue(),'');
   assert.match(await page.locator('#identity').textContent(),/platform-admin/);
   assert.equal((await db.doc('schools/'+newSchoolId).get()).exists,false);
   await page.locator('#schoolId').fill(newSchoolId);assert.equal(await page.locator('#iemis').inputValue(),newSchoolId);assert.equal(await page.locator('#iemis').isVisible(),false);await page.locator('#schoolName').fill('Gamma Synthetic School');
   page.once('dialog',dialog=>dialog.accept());await page.locator('#register').click();
   const row=page.locator('#schools tr').filter({hasText:newSchoolId});
   await wait(page,id=>Array.from(document.querySelectorAll('#schools tr')).some(tr=>tr.textContent.includes(id)&&tr.textContent.includes('Inactive')),newSchoolId);
   assert.equal((await db.doc('schools/'+newSchoolId).get()).data().active,false);
   assert.equal((await db.doc('schools/'+newSchoolId+'/members/'+newUid).get()).data().role,'school_admin');
   const candidate=await newSession();try{await login(candidate.page,newSchoolId,newUid,false,'0',newEmail)}finally{await candidate.context.close()}
   page.once('dialog',dialog=>dialog.accept());await row.getByRole('button',{name:'Activate',exact:true}).click();
   await wait(page,id=>Array.from(document.querySelectorAll('#schools tr')).some(tr=>tr.textContent.includes(id)&&tr.textContent.includes('Deactivate')),newSchoolId);
   const candidate2=await newSession();try{await login(candidate2.page,newSchoolId,newUid,true,'0',newEmail)}finally{await candidate2.context.close()}
   assert.deepEqual(errors,[]);
   await db.doc('schools/legacy-browser-fixture').set({name:'Legacy synthetic school',active:true});
   await page.locator('#refresh').click();
   const legacy=page.locator('#schools tr').filter({hasText:'legacy-browser-fixture'});
   await legacy.waitFor({state:'visible'});
   assert.match(await legacy.textContent(),/Needs review/);
   assert.equal(await legacy.getByRole('button').count(),0);
   assert.equal(await page.locator('#capacityPanel').evaluate(el=>el.open),false);
   assert.equal(await legacy.locator('td').first().getAttribute('data-label'),'School ID');
   assert.equal(await legacy.evaluate(el=>getComputedStyle(el).display),'block');
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true,'Super Admin page must fit 375px viewport');
   assert.equal(await page.locator('.school-table-wrap').evaluate(el=>el.scrollWidth<=el.clientWidth),true,'School cards must fit mobile viewport');
   assert.equal(await page.locator('#schools tr').filter({hasText:newSchoolId}).getByRole('button',{name:'Deactivate'}).count(),1);
   assert.equal((await db.doc('schools/legacy-browser-fixture').get()).data().active,true);
   // Simulate returning after a suspended one-hour browser tab.
   await page.evaluate(()=>{const original=Date.now.bind(Date);Date.now=()=>original()+3600001;document.dispatchEvent(new Event('visibilitychange'));});
   await wait(page,()=>document.getElementById('adminArea').hidden);
   assert.equal(await page.locator('#schools tr').count(),0);
   assert.equal(await page.locator('#superLoginFields').isVisible(),true);
   await wait(page,()=>!document.getElementById('login').disabled);
   assert.match(await page.locator('#message').textContent(),/१ घण्टा निष्क्रिय/);
   console.log('PASS Super Admin account creation, inactive registration, blocked inactive login, activation and new-school login; malformed legacy registry shown read-only; idle session locked');
  }finally{await context.close()}
 }
 console.log('PASS real Chromium: 2 schools, 4 accounts, wrong-school login denied, shared session, Spark Grade Ledger, watermarked Grade Sheet, XLSX, logout; third school onboarding');
}finally{
 if(browser)await browser.close();
 if(server){server.closeAllConnections?.();await new Promise(r=>server.close(r))}
 await deleteApp(app);await rm(temp,{recursive:true,force:true});
}
