// Chromium acceptance against real Auth/Firestore demo emulators only.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {mkdtemp,writeFile,readFile,rm,readdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {excelWorkbook} from '../excel-workbook.mjs';
import {IMPORT_HEADERS} from './transaction-import-preview.mjs';
import {APPOINTMENT_TYPES} from '../staff-appointment-types.mjs';
import {initializeBoundedYear} from './finance-bounded-ordinary.mjs';
import {commitBoundedEmulator} from './finance-bounded-emulator.mjs';
import {createFinanceEmulatorHttpHandler,FINANCE_TEST_ROUTE,FINANCE_READ_ROUTE,FINANCE_BOUNDED_READ_ROUTE,FINANCE_BOUNDED_WRITE_ROUTE,FINANCE_AUX_READ_ROUTE,FINANCE_AUX_WRITE_ROUTE,FINANCE_SALARY_PROFILE_READ_ROUTE,FINANCE_SALARY_PROFILE_WRITE_ROUTE,FINANCE_MONTHLY_PAYROLL_PREVIEW_ROUTE,FINANCE_PAYROLL_DOCUMENTS_ROUTE,FINANCE_BANK_SETTINGS_READ_ROUTE,FINANCE_BANK_SETTINGS_WRITE_ROUTE,FINANCE_ANNUAL_PAYROLL_ROUTE,FINANCE_BANK_EVIDENCE_READ_ROUTE,FINANCE_BANK_EVIDENCE_WRITE_ROUTE,FINANCE_FUND_EVIDENCE_READ_ROUTE,FINANCE_FUND_EVIDENCE_WRITE_ROUTE,FINANCE_PAYROLL_JOURNAL_ROUTE,FINANCE_FUND_ID_READ_ROUTE,FINANCE_FUND_ID_WRITE_ROUTE,FINANCE_IDENTIFIED_FUND_ROUTE,FINANCE_IRD_REVIEW_ROUTE,FINANCE_PAYROLL_LEDGER_ROUTE} from './finance-http-emulator.mjs';
import {initializeTestEnvironment} from '@firebase/rules-unit-testing';
const projectId='demo-smss-v47-accounting';
if(process.env.GCLOUD_PROJECT!==projectId||process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8081'||process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9099')throw Error('Local accounting browser emulators required');
const requireAdmin=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
const {initializeApp,deleteApp}=requireAdmin('firebase-admin/app'),{getAuth}=requireAdmin('firebase-admin/auth'),{getFirestore}=requireAdmin('firebase-admin/firestore');
const app=initializeApp({projectId},'accounting-browser-test'),auth=getAuth(app),db=getFirestore(app);
const sid='000000031',other='000000032',password='Synthetic-Only-47!';
const root=resolve('v47/dist'),temp=await mkdtemp(resolve('.v47-accounting-browser-'));
const cdn='https://www.gstatic.com/firebasejs/11.10.0/';
let browser,server,env,n=0;
const ok=x=>{assert.ok(x);n++};
// Chromium rate-limits bursts of frame downloads; test realistic sequential user actions.
// Keep every real download event, filename and file-byte assertion. No permission bypass.
const paceDownload=()=>new Promise(resolve=>setTimeout(resolve,250));
try{
 const base=await readFile('v47/firestore.rules','utf8'),fragment=await readFile('v47/accounting/finance-access-rules.fragment','utf8');
 env=await initializeTestEnvironment({projectId,firestore:{host:'127.0.0.1',port:8081,rules:base.replace('    match /schools/{sid} {',()=> '    match /schools/{sid} {\n'+fragment)}});
 for(const schoolId of [sid,other])await db.doc('schools/'+schoolId).set({id:schoolId,iemisCode:schoolId,name:'Synthetic School',active:true});
 for(const [uid,role,collection] of [['browser-admin','school_admin','members'],['browser-teacher','teacher','members'],['browser-maker','accountant','accounting_members']]){
  await auth.createUser({uid,email:uid+'@example.test',password});
  await db.doc('schools/'+sid+'/'+collection+'/'+uid).set({uid,schoolId:sid,role,active:true});
 }
 const fy='2083/84',yearPath='schools/'+sid+'/accounting_years/2083-84';
 for(const [uid,role] of [['browser-head','approver'],['browser-audit','auditor']]){
  await auth.createUser({uid,email:uid+'@example.test',password});
  await db.doc('schools/'+sid+'/accounting_members/'+uid).set({schoolId:sid,uid,role,active:true});
 }
 await db.doc(yearPath).set({schoolId:sid,fiscalYear:fy,status:'open',mode:'sandbox',revision:0,recordCount:0,asOf:'2083-04-30',accounts:[['bank','बैंक','bank'],['grant','सरकारी अनुदान','income'],['expense','कार्यालय खर्च','expense']].map(([id,name,type])=>({schoolId:sid,id,name,type,active:true})),parties:[],budgets:[],opening:[]});
 const financeHttp=createFinanceEmulatorHttpHandler({auth,db});
 const sources={
 'firebase-app.js':"export * from 'firebase/app';",
 'firebase-auth.js':"export * from 'firebase/auth'; import {getAuth as actual,connectAuthEmulator} from 'firebase/auth'; const seen=new WeakSet(); export function getAuth(app){const a=actual(app);if(!seen.has(a)){connectAuthEmulator(a,'http://127.0.0.1:9099',{disableWarnings:true});seen.add(a)}return a}",
 'firebase-firestore.js':"export * from 'firebase/firestore'; import {getFirestore as actual,connectFirestoreEmulator} from 'firebase/firestore'; const seen=new WeakSet(); export function getFirestore(app){const d=actual(app);if(!seen.has(d)){connectFirestoreEmulator(d,'127.0.0.1',8081);seen.add(d)}return d}"
 };
 for(const [name,source] of Object.entries(sources))await writeFile(join(temp,name),source);
 const out=join(temp,'out');
 await build({entryPoints:Object.keys(sources).map(n=>join(temp,n)),outdir:out,bundle:true,splitting:true,format:'esm',platform:'browser',target:'es2022',logLevel:'warning'});
 // Test-only loopback server, exact built files allowlist (including nested Accounting).
 const names=new Set((await readdir(root,{withFileTypes:true})).filter(e=>e.isFile()).map(e=>e.name));
 for(const e of await readdir(join(root,'accounting'),{withFileTypes:true}))if(e.isFile())names.add('accounting/'+e.name);
 // The original-format public DOC no longer imports the private DOCX renderer.
 // Keep the renderer available only to this loopback emulator, never public hosting.
 assert(!names.has('accounting/bank-letter-docx-renderer.mjs'),'Private DOCX renderer leaked into hosting');
 const fixture='export const V47_FIREBASE_CONFIG=Object.freeze('+JSON.stringify({apiKey:'fake-api-key',authDomain:projectId+'.firebaseapp.com',projectId,appId:'1:123:web:synthetic'})+');';
 server=createServer(async(req,res)=>{
  if([FINANCE_TEST_ROUTE,FINANCE_READ_ROUTE,FINANCE_BOUNDED_READ_ROUTE,FINANCE_BOUNDED_WRITE_ROUTE,FINANCE_AUX_READ_ROUTE,FINANCE_AUX_WRITE_ROUTE,FINANCE_SALARY_PROFILE_READ_ROUTE,FINANCE_SALARY_PROFILE_WRITE_ROUTE,FINANCE_MONTHLY_PAYROLL_PREVIEW_ROUTE,FINANCE_PAYROLL_DOCUMENTS_ROUTE,FINANCE_BANK_SETTINGS_READ_ROUTE,FINANCE_BANK_SETTINGS_WRITE_ROUTE,FINANCE_ANNUAL_PAYROLL_ROUTE,FINANCE_BANK_EVIDENCE_READ_ROUTE,FINANCE_BANK_EVIDENCE_WRITE_ROUTE,FINANCE_FUND_EVIDENCE_READ_ROUTE,FINANCE_FUND_EVIDENCE_WRITE_ROUTE,FINANCE_PAYROLL_JOURNAL_ROUTE,FINANCE_FUND_ID_READ_ROUTE,FINANCE_FUND_ID_WRITE_ROUTE,FINANCE_IDENTIFIED_FUND_ROUTE,FINANCE_IRD_REVIEW_ROUTE,FINANCE_PAYROLL_LEDGER_ROUTE].includes(req.url))return financeHttp(req,res);
  try{
   const path=(req.url??'').split('?')[0].slice(1);
   if(['accounting/finance-persistent-emulator.html','accounting/finance-persistent-emulator.mjs','accounting/finance-private-intake-ui.mjs','accounting/finance-auxiliary-report.mjs','accounting/nepal-payroll-settings-ui.mjs','accounting/nepal-monthly-payroll-ui.mjs','accounting/nepal-payroll-fund-report.mjs','accounting/nepal-payroll-documents-ui.mjs','accounting/fund-export-readiness-display.mjs','accounting/nepal-legacy-excel-review.mjs','accounting/nepal-payroll-epf-fatwari-review.mjs','accounting/nepal-payroll-ssf-collection-review.mjs','accounting/nepal-payroll-teacher-insurance-fatwari-review.mjs','accounting/nepal-payroll-savings-growth-fatwari-review.mjs','accounting/nepal-payroll-cit-pension-review.mjs','accounting/nepal-payroll-ird-historical-layout-review.mjs','accounting/nepal-payroll-monthly-documents.mjs','accounting/bank-letter-docx-renderer.mjs','accounting/nepal-payroll-2083.mjs','accounting/nepal-payroll-bank-settings-ui.mjs','accounting/nepal-salary-demand-draft.mjs','accounting/nepal-payroll-annual-summary.mjs','accounting/nepal-payroll-bank-evidence-ui.mjs','accounting/nepal-payroll-fund-evidence-ui.mjs','accounting/nepal-payroll-journal-report.mjs','accounting/nepal-payroll-cashbook-draft.mjs'].includes(path)){
    res.setHeader('Content-Type',path.endsWith('.html')?'text/html; charset=utf-8':'text/javascript; charset=utf-8');
    return res.end(await readFile(join('v47',path)));
   }
   if(!names.has(path)){res.writeHead(404);return res.end();}
   const ext=path.split('.').at(-1);
   res.setHeader('Content-Type',({html:'text/html; charset=utf-8',mjs:'text/javascript; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css',png:'image/png',json:'application/json'})[ext]??'application/octet-stream');
   if(path==='v47-firebase-config.mjs')return res.end(fixture);
   if(['school-firebase-client.mjs','accounting/finance-firebase-identity.mjs'].includes(path))return res.end((await readFile(join(root,path),'utf8')).replaceAll('smss-exam-portal-v47',projectId));
   res.end(await readFile(join(root,path)));
  }catch{res.writeHead(500);res.end();}
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');const origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true});
 async function session(width,height){
  const context=await browser.newContext({viewport:{width,height},serviceWorkers:'block',acceptDownloads:true});
  await context.route('**/*',async route=>{
   const url=route.request().url();
   if(url.startsWith(cdn)){
    const file=url.slice(cdn.length);
    if(!/^[A-Za-z0-9_-]+\.js$/.test(file))return route.abort();
    return route.fulfill({contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:await readFile(join(out,file))});
   }
   if(url.startsWith(origin+'/')||url.startsWith('http://127.0.0.1:8081/')||url.startsWith('http://127.0.0.1:9099/'))return route.continue();
   return route.abort();
  });
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  return {context,page,errors};
 }
 async function schoolLogin(page,uid){
  await page.goto(origin+'/accounting/finance-login.html');
  await page.evaluate(async({sid,email,password})=>{
   const {connectSchoolFirebase,startVerifiedSchoolActivity}=await import('/school-firebase-client.mjs');
   const {auth,authSdk}=await connectSchoolFirebase();
   await authSdk.signInWithEmailAndPassword(auth,email,password);
   startVerifiedSchoolActivity();sessionStorage.setItem('smss-v47-dashboard-school',sid);
  },{sid,email:uid+'@example.test',password});
 }
 // Exercise actual dashboard login and guarded links, rather than only a seeded session.
 const navigation=await session(1280,900),navPage=navigation.page;
 await navPage.goto(origin+'/index.html');
 if(await navPage.locator('#dashboardConnect').isVisible())await navPage.locator('#dashboardConnect').click();
 await navPage.waitForFunction(()=>!document.getElementById('dashboardLogin').disabled);
 await navPage.locator('#dashboardSchool').fill(sid);
 await navPage.locator('#dashboardEmail').fill('browser-admin@example.test');
 await navPage.locator('#dashboardPassword').fill(password);
 await navPage.locator('#dashboardLogin').click();
 const openFinanceFromDashboard=async(menu,href,hash)=>{
  const link=navPage.locator('#'+menu+' a[href="'+href+'"]').first();
  await navPage.waitForFunction(({menu,href})=>document.querySelector('#'+menu+' a[href="'+href+'"]')?.getAttribute('aria-disabled')==='false',{menu,href});
  if(!await navPage.locator('#'+menu).evaluate(el=>el.open))await navPage.locator('#'+menu+' > summary').click();
  if(!await link.evaluate(el=>el.closest('details').open))await link.locator('..').locator('summary').first().click();
  await link.click();
  const workspace=navPage.frameLocator('#moduleWorkspaceFrame');
  await workspace.locator('#accountingWorkspace').waitFor({state:'visible'});
  ok(await workspace.locator('#accountingGate').isHidden());
  ok(await navPage.locator('#moduleWorkspaceFrame').evaluate(el=>el.style.visibility==='visible'&&!el.inert));
  if(menu==='salaryMenu'){ok(await workspace.locator('#salarySubmenu').isHidden());ok(await workspace.locator('#salaryNavToggle').isHidden());}
  else ok(await workspace.locator('.accounting-sidebar').isHidden());
  ok(new URL(navPage.url()).pathname.endsWith('/index.html'));
  ok(await navPage.locator('#verifiedSidebar').isVisible());
  const frameUrl=new URL(await navPage.locator('#moduleWorkspaceFrame').evaluate(el=>el.contentWindow.location.href));
  ok(frameUrl.searchParams.get('schoolId')===sid&&frameUrl.hash===hash);
 };
 await openFinanceFromDashboard('salaryMenu','./accounting/salary-setup-preview.html#staff','#staff');
 await navPage.locator('#moduleWorkspaceHome').click();
 ok(await navPage.locator('#moduleWorkspaceFrame').count()===0);
 await openFinanceFromDashboard('accountingMenu','./accounting/dashboard-preview.html#entry','#entry');
 ok(navigation.errors.length===0);
 await navigation.context.close();
 console.log('PASS actual dashboard Admin login and guarded Salary/Accounting menu navigation without repeated password');
 const route=origin+'/accounting/dashboard-preview.html?schoolId='+sid;
 const salaryRoute=origin+'/accounting/salary-setup-preview.html?schoolId='+sid;
 const menuPreview=await session(390,844);await menuPreview.page.goto(origin+'/index.html');
 const menuEvidence=await menuPreview.page.evaluate(()=>{
  const sidebar=document.getElementById('verifiedSidebar'),root=document.getElementById('schoolModuleNavigation');
  // Presentation fixture only: do not unlock links or fake a Firebase session.
  document.body.classList.add('verified-school');sidebar.hidden=false;
  const result=[];
  for(const id of ['salaryMenu','accountingMenu']){
   const group=document.getElementById(id);group.open=true;
   const items=[...group.querySelectorAll('a')];
   const first=items[0];first.closest('details').open=true;
   result.push({count:items.length,visible:items.filter(a=>a.getClientRects().length>0).length,groups:group.querySelectorAll('details').length,icons:items.filter(a=>a.querySelector('svg.finance-menu-icon')).length,bullet:getComputedStyle(first,'::before').content,color:getComputedStyle(first).color,iconColor:getComputedStyle(first.querySelector('svg.finance-menu-icon')).color,locked:first.getAttribute('aria-disabled')});
  }
  return result;
 });
 ok(menuEvidence[0].count===13&&menuEvidence[0].icons===13&&menuEvidence[0].visible===13&&menuEvidence[0].groups===0);ok(menuEvidence[1].count===31&&menuEvidence[1].icons===31);
 ok(menuEvidence.every(v=>v.bullet==='none'&&v.color==='rgb(40, 102, 166)'&&v.iconColor==='rgb(23, 105, 210)'&&v.locked==='true'));
 const mainMenuEvidence=await menuPreview.page.evaluate(()=>{
  const root=document.getElementById('schoolModuleNavigation');
  const rows=[...root.querySelectorAll(':scope>a,:scope>details>summary,:scope>#sidebarLogout')];
  const home=root.querySelector('.portal-home'),icon=home.querySelector('.sidebar-icon');
  return {blueBold:rows.every(row=>getComputedStyle(row).color==='rgb(40, 102, 166)'&&getComputedStyle(row).fontWeight==='700'),originalIcons:rows.every(row=>{const s=getComputedStyle(row.querySelector('span.sidebar-icon,span.module-icon'));return s.filter==='none'&&s.fontFamily.includes('Color Emoji')}),artwork:rows.map(row=>row.querySelector('span.sidebar-icon,span.module-icon').textContent),sidebarBackground:getComputedStyle(document.getElementById('verifiedSidebar')).backgroundColor,homeBackground:getComputedStyle(home).backgroundColor,iconSize:getComputedStyle(icon).fontSize,iconWidth:getComputedStyle(icon).width};
 });
 ok(mainMenuEvidence.blueBold&&mainMenuEvidence.originalIcons);ok(mainMenuEvidence.sidebarBackground==='rgb(255, 255, 255)');ok(['⚡','🏫','🎓','📝','👩‍🏫','📈','💵','🧾','⚙️'].every(icon=>mainMenuEvidence.artwork.includes(icon)));ok(mainMenuEvidence.homeBackground==='rgb(218, 223, 239)');ok(mainMenuEvidence.iconSize==='26px'&&mainMenuEvidence.iconWidth==='28px');
 await menuPreview.page.evaluate(()=>{for(const item of document.querySelectorAll('#schoolModuleNavigation>details'))item.open=false;});
 const compactMenu=async()=>menuPreview.page.evaluate(()=>{
  const root=document.getElementById('schoolModuleNavigation'),home=root.querySelector('.portal-home'),s=getComputedStyle(home);
  return {columns:getComputedStyle(root).gridTemplateColumns.split(' ').length,size:s.fontSize,minHeight:s.minHeight,gap:s.gap};
 });
 const phoneMenu=await compactMenu();ok(phoneMenu.columns===2&&phoneMenu.size==='12.8px'&&phoneMenu.minHeight==='44px'&&phoneMenu.gap==='6px');
 await menuPreview.page.setViewportSize({width:375,height:812});ok((await compactMenu()).columns===1);
 await menuPreview.page.setViewportSize({width:1024,height:768});const desktopMenu=await compactMenu();ok(desktopMenu.size==='12.8px'&&desktopMenu.minHeight==='34px');
 await menuPreview.context.close();

 for(const [id,name] of Object.entries(APPOINTMENT_TYPES))await db.doc('schools/'+sid+'/staff/registered-'+id).set({schoolId:sid,staffId:'EMP-'+id,nameEnglish:'Synthetic '+name,appointmentType:name,status:'कार्यरत',...(id==='permanent'?{levelCategory:'Head Teacher',nameNepali:'नमुना प्रधानाध्यापक'}:id==='schoolAssistant'?{position:'लेखापाल',nameNepali:'नमुना लेखापाल'}:{})});
 await db.doc('schools/'+sid+'/staff/not-active').set({schoolId:sid,staffId:'INACTIVE',nameEnglish:'Inactive Synthetic',appointmentType:'स्थायी',status:'retired'});
 await db.doc('schools/'+sid+'/staff/unknown-category').set({schoolId:sid,staffId:'UNKNOWN',nameEnglish:'Unknown Synthetic',appointmentType:'unverified',status:'कार्यरत'});
 await db.doc('schools/'+other+'/staff/foreign').set({schoolId:other,staffId:'FOREIGN',nameEnglish:'Other school synthetic',appointmentType:'स्थायी',status:'कार्यरत'});
 const salaryDenied=await session(390,844);await salaryDenied.page.goto(salaryRoute);await salaryDenied.page.locator('#accountingGate').getByText('Salary Setup परीक्षण खोल्न',{exact:false}).waitFor();ok(await salaryDenied.page.locator('#accountingWorkspace').isHidden());await salaryDenied.context.close();
 const salaryTeacher=await session(390,844);await schoolLogin(salaryTeacher.page,'browser-teacher');await salaryTeacher.page.goto(salaryRoute);await salaryTeacher.page.locator('#accountingGate').getByText('Salary Setup परीक्षण खोल्न',{exact:false}).waitFor();ok(await salaryTeacher.page.locator('#accountingWorkspace').isHidden());await salaryTeacher.context.close();
 const salaryAdmin=await session(390,844),salaryPage=salaryAdmin.page;await schoolLogin(salaryPage,'browser-admin');await salaryPage.goto(salaryRoute);await salaryPage.locator('#psStaffMaster').waitFor();ok(await salaryPage.locator('#payrollSettings').isVisible());ok(await salaryPage.locator('.reference-salary-stats').count()===0);ok(await salaryPage.locator('#referenceSalaryPage').isHidden());const expectedRoutes=['staff','scale','reference-import','monthly','salary-sheet','monthly-advance','paid-period','restricted-epfFatwari','restricted-insuranceFatwari','reference-cit','reference-tds','bank-letter','reference-backup'];assert.deepEqual(await salaryPage.locator('#salarySubmenu button[data-salary-view]').evaluateAll(rows=>rows.map(r=>r.dataset.salaryView)),expectedRoutes);ok(await salaryPage.locator('#salarySubmenu details,#salarySubmenu summary').count()===0);await salaryPage.locator('#salaryNavToggle').click();await salaryPage.locator('#salarySubmenu [data-salary-view="scale"]').click();await salaryPage.locator('#salaryMasterTables').waitFor();ok(await salaryPage.locator('#salaryMasterTables').isVisible());ok(await salaryPage.locator('#referenceSalaryScalePanel').isVisible());ok(await salaryPage.locator('#unifiedSalaryMasterWrap').isHidden());await salaryPage.getByRole('button',{name:'सरकारी तथा नियुक्ति स्केल',exact:true}).click();ok(await salaryPage.locator('#referenceSalaryScalePanel').isHidden());ok(await salaryPage.locator('#unifiedSalaryMasterWrap').isVisible());ok(await salaryPage.locator('#payrollSettings').isHidden());ok(await salaryPage.locator('#simpleMonthly').isHidden());ok(await salaryPage.locator('#salaryNavToggle').isVisible());ok(await salaryPage.locator('#salarySubmenu').isHidden());ok(await salaryPage.locator('#scaleRevisionPanel').evaluate(e=>e.open));ok(await salaryPage.locator('#psCategoryTemplates').evaluate(e=>e.open));ok(await salaryPage.locator('#unifiedSalaryMasterTable #scaleRevisionRows tr').count()===11);ok(await salaryPage.locator('#unifiedSalaryMasterTable #psTemplateRows tr').count()===20);ok(await salaryPage.locator('#salaryColumnGroup').isHidden());ok(await salaryPage.locator('#referenceSalaryScalePanel tbody tr').count()===15);ok(await salaryPage.locator('#unifiedSalaryMasterTable thead th').count()===4);ok(await salaryPage.locator('[data-appointment="ecd"] td').count()===4);ok(await salaryPage.locator('[data-appointment="ecd"] .salary-reference-rate').textContent()==='संघीय अनुदान निर्णय रु. 17,000.00');ok(await salaryPage.locator('[data-appointment="ecd"] [data-template-field="base"]').inputValue()==='');ok((await salaryPage.locator('[data-appointment="schoolAssistant"] .salary-reference-rate').textContent()).includes('20,000.00'));ok((await salaryPage.locator('[data-appointment="officeHelper"] .salary-reference-rate').textContent()).includes('15,000.00'));await salaryPage.locator('[data-appointment="ecd"] summary').click();await salaryPage.locator('[data-appointment="ecd"] [data-reference-rate="1700000"]').click();ok(await salaryPage.locator('[data-appointment="ecd"] [data-template-field="base"]').inputValue()==='17000');ok(await salaryPage.locator('[data-appointment="ecd"] [data-template-field="reference"]').inputValue()==='');await salaryPage.locator('[data-appointment="ecd"] [data-template-field="base"]').fill('');ok(await salaryPage.locator('[data-appointment="ecd"] [data-template-field="pfEmployee"]').isVisible());await salaryPage.locator('[data-appointment="ecd"] summary').click();ok(await salaryPage.locator('[data-appointment="ecd"] [data-template-field="pfEmployee"]').isHidden());ok(await salaryPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));ok(await salaryPage.locator('#salarySubmenu button:not([hidden])').count()===13);ok(await salaryPage.locator('#psAppointment option').count()===20);ok(await salaryPage.locator('#psStaff option').count()===20);ok(await salaryPage.locator('#psStaffMasterRows tr').count()===20);ok(await salaryPage.locator('#psComponentRows tr').count()===40);ok((await salaryPage.locator('#staffRosterStatus').textContent()).includes('22'));ok(await salaryPage.locator('#psAppointment').isDisabled());ok(await salaryPage.locator('#psStaff option[value="registered-contract"]').count()===1);ok(await salaryPage.locator('#psStaff option[value="foreign"]').count()===0);ok(await salaryPage.locator('#psStaff option[value="not-active"]').count()===0);ok(await salaryPage.locator('#psScale option').count()===11);ok(await salaryPage.locator('#salarySubmenu button').count()===13);ok(await salaryPage.locator('#salarySubmenu details').count()===0);ok(await salaryPage.locator('#salarySubmenu button .finance-menu-icon').count()===13);ok(await salaryPage.locator('#salarySubmenu').evaluate(el=>getComputedStyle(el).flexDirection==='column'));ok(await salaryPage.locator('#salarySubmenu button[aria-pressed=true]').evaluate(el=>getComputedStyle(el).borderRightColor==='rgb(98, 89, 202)'));for(const label of await salaryPage.locator('#salarySubmenu button').allTextContents())ok(/[A-Za-z]/.test(label)&&/[\u0900-\u097f]/.test(label));const salaryNav=async view=>{const b=salaryPage.locator('#salarySubmenu [data-salary-view="'+view+'"]');if(await b.count()===0){await salaryPage.evaluate(v=>location.hash=v,view);await salaryPage.waitForFunction(v=>location.hash==='#'+v,view);return;}if(await salaryPage.locator('#salaryNavToggle').isVisible()&&await salaryPage.locator('#salarySubmenu').isHidden())await salaryPage.locator('#salaryNavToggle').click();await b.click();};await salaryNav('reference-import');ok(await salaryPage.locator('#referenceSalaryImportPanel').isVisible());ok(await salaryPage.locator('#payrollSettings').isHidden());await salaryPage.evaluate(()=>{location.hash='reference-school';});await salaryPage.waitForFunction(()=>location.hash==='#staff');await salaryPage.locator('#psStaffMaster').waitFor({state:'visible'});ok(await salaryPage.locator('#psStaffMaster').isVisible());ok(await salaryPage.locator('#referenceSalaryPage').isHidden());await salaryNav('reference-backup');ok(await salaryPage.locator('#referenceBackupPage').isVisible());ok(await salaryPage.locator('#referenceBackupPage').getByRole('button',{name:'Backup डाउनलोड (नमुना)',exact:true}).isVisible());ok(await salaryPage.locator('#referenceBackupPage #referenceSalaryScalePanel').count()===0);ok(await salaryPage.locator('#salaryDraftBackup').getByRole('button',{name:'तलब सेटिङ Backup डाउनलोड (नमुना)'}).isVisible());ok(await salaryPage.locator('#salaryDraftBackup input[type=file]').isVisible());await salaryNav('scale');ok(await salaryPage.locator('#salaryMasterTables #referenceSalaryScalePanel').isVisible());for(const component of await salaryPage.locator('#psComponentRows [data-component-id]').evaluateAll(rows=>rows.map(r=>r.dataset.componentId))){await salaryNav('component-'+component);ok(await salaryPage.locator('#psComponentRows [data-component-id="'+component+'"]').evaluate(el=>el.classList.contains('salary-component-selected')));ok(await salaryPage.locator('#psComponentRows .salary-component-selected').count()===1);ok(await salaryPage.locator('#psRules > *').count()===0);}await salaryPage.evaluate(()=>location.hash='component-pfEmployee');await salaryPage.waitForFunction(()=>document.querySelector('#psComponentRows [data-component-id="pfEmployee"]').classList.contains('salary-component-selected'));await salaryNav('restricted-irdReview');ok(await salaryPage.locator('#salaryRestrictedReport').isVisible());ok(await salaryPage.locator('#salaryFundTemplate button').isVisible());await salaryNav('restricted-epfFatwari');ok(await salaryPage.locator('#salaryFundTemplate a[href$="Fatwari-Data-Import-Form-4f1f.xls"]').count()===1);await salaryNav('restricted-insuranceFatwari');ok(await salaryPage.locator('#salaryFundTemplate button').isVisible());await salaryNav('staff');ok(await salaryPage.locator('#referenceSalaryImportPanel').isHidden());ok(new URL(salaryPage.url()).hash==='#staff');ok(await salaryPage.locator('#salaryMasterTables').isHidden());ok(await salaryPage.locator('#payrollSettings').isVisible());await salaryNav('bank-letter');ok(await salaryPage.locator('#payrollSettings').isHidden());ok(await salaryPage.locator('#simpleMonthly').isHidden());ok(await salaryPage.locator('#salarySubmenu').isHidden());await salaryPage.locator('#sampleLetterDate').fill('2083-08-16');ok(await salaryPage.locator('#sampleSalaryDocument .owner-bank-table th').count()===6);ok(await salaryPage.locator('#sampleSalaryDocument .owner-bank-table tbody tr:last-child td[colspan="4"]').textContent()==='जम्मा');ok(await salaryPage.locator('#sampleSalaryDocument .owner-letterhead').isVisible());ok(await salaryPage.locator('#sampleSalaryDocument .owner-bank-scroll').isVisible());ok(await salaryPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));ok((await salaryPage.locator('#sampleSalaryDocument').textContent()).includes('45000.00'));ok((await salaryPage.locator('#sampleSalaryDocument').textContent()).includes('परीक्षण मस्यौदा'));ok(await salaryPage.locator('#sampleReportWord').isVisible());ok(await salaryPage.locator('#sampleSalaryDocument .owner-bank-table th').first().evaluate(el=>getComputedStyle(el).backgroundColor==='rgb(241, 245, 249)'));await paceDownload();const letterDownload=salaryPage.waitForEvent('download',{timeout:10000});await salaryPage.locator('#sampleReportWord').click();const letterFile=await letterDownload;ok(letterFile.suggestedFilename()==='sample-bank-letter-2083-04.doc');const letterText=await readFile(await letterFile.path(),'utf8');ok(letterText.includes('@page{size:A4;margin:1cm;}')&&letterText.includes('colspan="4"')&&letterText.includes('45000.00')&&letterText.includes('नमुना प्रधानाध्यापक')&&letterText.includes('नमुना लेखापाल'));await salaryNav('salary-sheet');ok(await salaryPage.locator('#sampleSalaryDocument .owner-salary-sheet th').count()===27);ok(await salaryPage.locator('#sampleSalaryDocument .owner-salary-sheet th').nth(0).textContent()==='क्र.सं.');ok(await salaryPage.locator('#sampleSalaryDocument .owner-salary-sheet th').nth(1).textContent()==='शिक्षक तथा कर्मचारीको नाम थर');ok(await salaryPage.locator('#sampleReportWord').isHidden());ok((await salaryPage.locator('#sampleSalaryDocument').textContent()).includes('तलबी भरपाई'));await salaryNav('bank-list');ok((await salaryPage.locator('#sampleSalaryDocument').textContent()).includes('DEMO-001'));for(const view of ['salary-sheet','bank-letter','bank-list']){await salaryNav(view);await paceDownload();const dl=salaryPage.waitForEvent('download',{timeout:10000});await salaryPage.locator('#sampleReportExcel').click();const file=await dl;ok(file.suggestedFilename()==='sample-'+view+'-2083-04.xlsx');const bytes=await readFile(await file.path());ok(bytes.subarray(0,2).toString()==='PK');ok(bytes.toString('utf8').includes('2083-04'));ok(bytes.toString('utf8').includes('<v>45000</v>'));}await salaryNav('salary-sheet');await salaryPage.locator('#sampleMonthChecks input[value="2083-05"]').check();await salaryPage.locator('#sampleMonthChecks input[value="2083-06"]').check();ok(await salaryPage.locator('#sampleSelectedMonths').textContent()==='साउन, भदौ, असोज');await salaryPage.locator('#sampleReportStaff input[value="sample-staff"]').uncheck();ok((await salaryPage.locator('#sampleSalaryDocument').textContent()).includes('81,000.00'));await salaryNav('bank-letter');ok(await salaryPage.locator('#sampleReportSelection').isHidden());ok(await salaryPage.locator('#sampleSelectedMonths').textContent()==='साउन, भदौ, असोज');ok(await salaryPage.locator('#sampleBankLogo').count()===0);ok(await salaryPage.locator('#sampleLetterAccountant').count()===0);ok(await salaryPage.locator('#sampleLetterHeadteacher').count()===0);ok((await salaryPage.locator('.owner-letter-signatures').textContent()).includes('नमुना लेखापाल'));ok((await salaryPage.locator('.owner-letter-signatures').textContent()).includes('नमुना प्रधानाध्यापक'));await salaryPage.locator('#sampleLetterDate').fill('2083-08-16');ok((await salaryPage.locator('#sampleSalaryDocument').textContent()).includes('81000.00'));ok((await salaryPage.locator('#sampleSalaryDocument').textContent()).includes('2083-08-16'));ok((await salaryPage.locator('#sampleSalaryDocument').textContent()).includes('Synthetic School'));ok(!(await salaryPage.locator('#sampleSalaryDocument').textContent()).includes('DEMO-002'));ok(await salaryPage.locator('#sampleReportExcel').getAttribute('href')==='#');await salaryNav('restricted-irdReview');ok(await salaryPage.locator('#sampleSalaryReports').isHidden());ok(await salaryPage.locator('#sampleReportExcel').getAttribute('href')==='#');await salaryNav('scale');await salaryPage.getByRole('button',{name:'सरकारी तथा नियुक्ति स्केल',exact:true}).click();ok(await salaryPage.locator('#scaleRevisionPanel').evaluate(e=>e.open));await salaryPage.locator('#scaleRevisionPanel > summary').click();await salaryNav('staff');ok(await salaryPage.locator('#salarySubmenu [data-salary-view="staff"]').getAttribute('aria-pressed')==='true');
 await salaryPage.locator('#psStaffSearch').fill('Synthetic करार');ok(await salaryPage.locator('#psStaffMasterRows tr').count()===1);await salaryPage.locator('#psStaffMasterRows button').click();ok(await salaryPage.locator('#psStaff').inputValue()==='registered-contract');ok(await salaryPage.locator('#psNewComponent optgroup').count()===3);for(const id of ['dearness','pfEmployee','teacherInsuranceEmployee','cit','savingsGrowthEmployee','ssfEmployee','tax','municipalTopup','provinceTopup','schoolTopup'])ok(await salaryPage.locator('#psNewComponent option[value="'+id+'"]').count()===1);for(const id of ['psAdjustScale','psAddMunicipal','psAddProvince','psAddSchool','psReferenceQuickFields'])ok(await salaryPage.locator('#'+id).count()===0);await salaryPage.locator('#psNewComponent').selectOption('dearness');await salaryPage.locator('#psAddRule').click();ok(await salaryPage.locator('#psRules [data-field="component"]').inputValue()==='dearness');await salaryPage.locator('#psAddRule').click();ok(await salaryPage.locator('#psRules article').count()===1);await salaryPage.locator('#psRules article button').click();ok(await salaryPage.locator('#psRules article').count()===0);await salaryPage.locator('#psStaffSearch').fill('');await salaryPage.locator('#psStaffFilter').selectOption('contract');ok(await salaryPage.locator('#psStaff option').count()===1);ok(await salaryPage.locator('#psAppointment').inputValue()==='contract');await salaryPage.locator('#psBasis').selectOption('fixed');await salaryPage.locator('#psFixed').fill('30000');await salaryPage.locator('#psAppointmentRef').fill('SAMPLE-APPOINTMENT');await salaryPage.locator('#psDecisionRef').fill('SAMPLE-DECISION');await salaryPage.locator('#psSave').click();await salaryPage.locator('#psRows article').waitFor();ok((await salaryPage.locator('#psRows').textContent()).includes('30,000.00'));await salaryPage.locator('#psMasterStatus').selectOption('configured');ok(await salaryPage.locator('#psStaffMasterRows tr').count()===1);ok((await salaryPage.locator('#psStaffMasterRows').textContent()).includes('30,000.00'));await salaryPage.locator('#psMasterStatus').selectOption('');ok(await salaryPage.getByRole('button',{name:'सेटिङ स्वीकृतिका लागि पठाउनुहोस्'}).count()===0);ok(await salaryPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await salaryNav('reference-backup');await paceDownload();const draftDownload=salaryPage.waitForEvent('download');await salaryPage.locator('#salaryDraftBackup').getByRole('button',{name:'तलब सेटिङ Backup डाउनलोड (नमुना)',exact:true}).click();const draftFile=await draftDownload;assert.equal(draftFile.suggestedFilename(),'SMSS_Salary_Settings_SAMPLE_2083.json');const draftBytes=await readFile(await draftFile.path()),draftData=JSON.parse(draftBytes.toString());assert.equal(draftData.schoolId,sid);assert.equal(draftData.sampleOnly,true);assert.equal(draftData.profiles.length,1);assert.equal(draftData.profiles[0].fixedPaisa,3000000);const restoreInput=salaryPage.locator('#salaryDraftBackup input[type=file]');await restoreInput.setInputFiles({name:'foreign.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...draftData,schoolId:sid==='999999999'?'888888888':'999999999'}))});await salaryPage.locator('#salaryDraftBackup [role=status]').getByText('पुरानो सेटिङ यथावत् छ।',{exact:false}).waitFor();await restoreInput.setInputFiles({name:'valid.json',mimeType:'application/json',buffer:draftBytes});await salaryPage.locator('#salaryDraftBackup [role=status]').getByText('1 नमुना तलब सेटिङ र',{exact:false}).waitFor();await salaryNav('staff');ok((await salaryPage.locator('#psRows').textContent()).includes('30,000.00'));console.log('PASS private salary draft browser download, wrong school refusal and valid restore recalculation');await db.doc('schools/'+sid+'/staff/newly-registered').set({schoolId:sid,staffId:'NEW-EMP',nameEnglish:'New registered synthetic',appointmentType:'कार्यालय सहयोगी',status:'कार्यरत'});await salaryPage.reload();await salaryPage.locator('#accountingWorkspace').waitFor();await salaryNav('staff');await salaryPage.locator('#psForm').waitFor();ok(await salaryPage.locator('#psStaff option').count()===21);ok(await salaryPage.locator('#psStaff option[value="newly-registered"]').count()===1);ok(await salaryPage.locator('#psRows article').count()===0);await salaryPage.locator('#psStaffFilter').selectOption('ecd');ok(await salaryPage.locator('#psAppointment').inputValue()==='ecd');ok(await salaryPage.locator('#psBasis').inputValue()==='fixed');await salaryNav('scale');await salaryPage.getByRole('button',{name:'सरकारी तथा नियुक्ति स्केल',exact:true}).click();await salaryPage.locator('#psCategoryTemplates').evaluate(e=>e.open=true);ok(await salaryPage.locator('#psTemplateRows tr').count()===20);await salaryPage.locator('[data-appointment="ecd"] [data-template-field="base"]').fill('15000');await salaryPage.locator('[data-appointment="ecd"] summary').click();await salaryPage.locator('[data-appointment="ecd"] [data-template-field="municipal"]').fill('5000');await salaryPage.locator('[data-appointment="ecd"] [data-template-field="reference"]').fill('SAMPLE-DECISION');await salaryPage.locator('#psTemplateSave').click();await salaryNav('staff');ok(await salaryPage.locator('#psFixed').inputValue()==='15000');await salaryPage.locator('#psStaffFilter').selectOption('contract');ok(await salaryPage.locator('#psFixed').inputValue()==='');ok(await salaryPage.locator('#psRules > *').count()===0);await salaryPage.locator('#psStaffFilter').selectOption('ecd');ok(await salaryPage.locator('#psFixed').inputValue()==='15000');ok(await salaryPage.locator('#psRules [data-field="component"]').inputValue()==='municipalTopup');await salaryPage.locator('#psAppointmentRef').fill('SAMPLE');await salaryPage.locator('#psSave').click();await salaryPage.locator('#psRows article').waitFor();ok((await salaryPage.locator('#psRows').textContent()).includes('20,000.00'));await salaryNav('paid-period');ok(await salaryPage.locator('#salaryPeriodCalculation').isHidden());ok(await salaryPage.locator('#simpleMonthlyForm').isHidden());ok(await salaryPage.locator('#periodChangeAdvance').isHidden());await salaryPage.locator('#periodChangeStaff').selectOption('registered-ecd');await salaryPage.locator('#periodChangeMonth').selectOption('2083-04');await salaryPage.locator('#periodChangeFull').fill('30');await salaryPage.locator('#periodChangePaid').fill('15');await salaryPage.locator('#periodChangeReference').fill('SAMPLE-DAYS');await salaryPage.locator('#periodChangeApply').click();ok((await salaryPage.locator('#periodAdjustmentEditor table').textContent()).includes('15/30'));await salaryNav('monthly-advance');ok(await salaryPage.locator('#periodChangePaid').isHidden());ok(await salaryPage.locator('#periodChangeAdvance').isVisible());await salaryPage.locator('#periodChangeAdvance').fill('1000');await salaryPage.locator('#periodChangeReference').fill('SAMPLE-DAYS AND ADVANCE');await salaryPage.locator('#periodChangeApply').click();ok((await salaryPage.locator('#periodAdjustmentEditor table').textContent()).includes('1,000.00'));await salaryNav('monthly');ok(await salaryPage.locator('#periodAdjustmentEditor').isHidden());ok(await salaryPage.locator('#simpleMonthlyForm').isHidden());ok(await salaryPage.locator('#salaryPeriodCalculation').isVisible());await salaryPage.locator('#periodTo').selectOption('2083-06');await salaryPage.locator('#periodAll').click();await salaryPage.locator('#periodReference').fill('SAMPLE PERIOD');await salaryPage.locator('#salaryPeriodForm button[type="submit"]').click();await salaryPage.locator('#periodStatus').getByText('3 महिना · 1 जना',{exact:false}).waitFor();ok((await salaryPage.locator('#periodResult').textContent()).includes('51,500.00'));await salaryNav('monthly-advance');await salaryPage.locator('#periodAdjustmentEditor table button').click();await salaryNav('paid-period');ok((await salaryPage.locator('#periodAdjustmentEditor table').textContent()).includes('15/30'));await salaryPage.locator('#periodAdjustmentEditor table button').click();await salaryNav('monthly');await salaryPage.locator('#periodAll').click();await salaryPage.locator('#salaryPeriodForm button[type="submit"]').click();await salaryPage.locator('#periodStatus').getByText('3 महिना · 1 जना',{exact:false}).waitFor();ok((await salaryPage.locator('#periodResult').textContent()).includes('60,000.00'));await salaryPage.locator('#periodResult').getByRole('button',{name:'तलबी भरपाई हेर्नुहोस्',exact:true}).click();ok((await salaryPage.locator('#sampleSalaryDocument').textContent()).includes('60,000.00'));ok(await salaryPage.locator('#sampleReportSelection').isHidden());await salaryNav('bank-letter');await salaryPage.locator('#sampleLetterDate').fill('2083-08-16');ok(await salaryPage.locator('#sampleReportExcel').isVisible());ok(await salaryPage.locator('#sampleReportWord').isVisible());ok((await salaryPage.locator('#sampleSalaryDocument').textContent()).includes('60000.00'));ok((await salaryPage.locator('#sampleSalaryDocument').textContent()).includes('बैंकमा पेश नगर्नुहोस्'));ok((await salaryPage.locator('#sampleSalaryDocument').textContent()).includes('कुनै रकम जम्मा गर्ने अनुरोध होइन'));ok(await salaryPage.locator('#sampleSalaryDocument .owner-bank-table tbody tr').first().locator('td').nth(3).textContent()==='');ok(await salaryPage.locator('#sampleSalaryDocument .owner-bank-scroll').isVisible());ok(await salaryPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await salaryNav('bank-list');ok((await salaryPage.locator('#sampleSalaryDocument').textContent()).includes('60,000.00'));await salaryNav('reference-tds');ok(await salaryPage.locator('#sampleSalaryDocument th').count()===7);ok((await salaryPage.locator('#sampleSalaryDocument').textContent()).includes('IRD Upload का लागि होइन'));await salaryNav('restricted-epfFatwari');ok(await salaryPage.locator('#sampleSalaryDocument th').count()===7);ok((await salaryPage.locator('#sampleSalaryDocument').textContent()).includes('कोष परिचय नम्बर खाली छन्'));ok(await salaryPage.locator('#sampleSalaryDocument .calculated-fund-directory a[href$="Fatwari-Data-Import-Form-4f1f.xls"]').count()===1);await salaryNav('reference-cit');ok(await salaryPage.locator('#sampleSalaryDocument th').count()===5);await salaryNav('monthly');await salaryPage.locator('#periodNone').click();ok(await salaryPage.locator('#periodResult table').count()===0);await salaryNav('scale');await salaryPage.getByRole('button',{name:'सरकारी तथा नियुक्ति स्केल',exact:true}).click();await salaryPage.locator('#scaleRevisionPanel').evaluate(e=>e.open=true);ok(await salaryPage.locator('#scaleRevisionRows tr').count()===11);await salaryPage.locator('#scaleRevisionMonth').selectOption('2083-08');await salaryPage.locator('[data-scale-id="secondary-3"] [data-scale-field="base"]').fill('50000');await salaryPage.locator('[data-scale-id="primary-3"] [data-scale-field="base"]').fill('38000');await salaryPage.locator('#scaleRevisionReference').fill('SAMPLE-SCALE');await salaryPage.locator('#scaleRevisionForm button[type="submit"]').click();await salaryPage.locator('#scaleRevisionMessage').getByText('नयाँ नमुना संस्करण थपियो।',{exact:false}).waitFor();ok((await salaryPage.locator('#scaleRevisionHistory').textContent()).includes('50,000.00'));ok((await salaryPage.locator('#scaleRevisionHistory').textContent()).includes('38,000.00'));ok(await salaryPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));ok(salaryAdmin.errors.length===0);await salaryAdmin.context.close();
 console.log('PASS separate Salary Setup admin preview, all appointment types, sample-only save, no approval, refresh and mobile checks');
 const denied=await session(390,844);await denied.page.goto(route);
 await denied.page.locator('#accountingGate').getByText('Accounting परीक्षण खोल्न',{exact:false}).waitFor();
 ok(await denied.page.locator('#accountingWorkspace').isHidden());await denied.context.close();
 const teacher=await session(390,844);await schoolLogin(teacher.page,'browser-teacher');await teacher.page.goto(route);
 await teacher.page.locator('#accountingGate').getByText('Accounting परीक्षण खोल्न',{exact:false}).waitFor();
 ok(await teacher.page.locator('#accountingWorkspace').isHidden());await teacher.context.close();
 const finance=await session(390,844),fp=finance.page;await fp.goto(origin+'/accounting/finance-login.html');
 await fp.locator('#financeSubmit:enabled').waitFor();await fp.locator('#financeSchool').fill(other);await fp.locator('#financeEmail').fill('browser-maker@example.test');await fp.locator('#financePassword').fill(password);await fp.locator('#financeSubmit').click();
 await fp.getByText('Login वा Accounting अनुमति पुष्टि भएन।',{exact:false}).waitFor();ok(await fp.locator('#financeVerified').isHidden());
 await fp.locator('#financeSchool').fill(sid);await fp.locator('#financePassword').fill(password);await fp.locator('#financeSubmit').click();await fp.locator('#financeVerified').waitFor();
 ok((await fp.locator('#financeRole').textContent()).includes('लेखापाल'));ok(await fp.locator('#financePassword').inputValue()==='');
 await fp.locator('#financeLogout').click();await fp.locator('#financeLogin').waitFor();ok(await fp.locator('#financeVerified').isHidden());ok(finance.errors.length===0);await finance.context.close();
 const s=await session(1280,800),page=s.page;await schoolLogin(page,'browser-admin');await page.goto(route);await page.locator('#accountingWorkspace').waitFor();
 // Legacy overview retained for earlier bookmarks and regression checks, not a menu.
 const nav=async key=>{if(key==='dashboard'){await page.evaluate(()=>{history.replaceState(null,'',location.pathname+location.search);location.hash='dashboard';});await page.locator('#dashboard').waitFor();}else await page.locator('#nav button[data-key="'+key+'"]').click();};
 await page.locator('#entry').waitFor();ok(await page.locator('#dashboard').isHidden());ok(await page.locator('#nav [data-key="dashboard"]').count()===0);ok(await page.locator('#nav button .finance-menu-icon').count()===31);ok(await page.locator('#nav').evaluate(el=>getComputedStyle(el).flexDirection==='column'));ok(await page.locator('#nav button .finance-menu-ne').count()===31);
 for(const selector of ['#nav button[data-key]','#nav button[data-subroute]','#nav summary','#reportShortcuts button','#reportChoice option']){const labels=await page.locator(selector).allTextContents();ok(labels.length>0&&labels.every(label=>/[A-Za-z]/.test(label)&&/[\u0900-\u097f]/.test(label)));}
 // Every existing transaction and report has a direct submenu destination.
 for(const kind of ['income','expense','advance-issue','advance-settlement','deposit-receive','deposit-refund']){await page.evaluate(kind=>location.hash='entry-'+kind,kind);await page.waitForFunction(kind=>document.querySelector('#kind').value===kind&&!document.querySelector('#entry').hidden,kind);ok(await page.locator('#nav [data-subroute="entry-'+kind+'"]').getAttribute('aria-pressed')==='true');}
 for(const report of ['voucher','voucherIncome2076','voucherExpense2076','cash','ledger','budget','advance','deposit','trial','auditReconciliation','balanceSheetDraft','incomeExpense','periodIncomeExpense','monthlyIncome','monthlyExpense','advanceLedger','depositLedger']){await page.evaluate(report=>location.hash='report-'+report,report);await page.waitForFunction(report=>document.querySelector('#reportChoice').value===report&&!document.querySelector('#reports').hidden,report);ok(await page.locator('#nav [data-subroute="report-'+report+'"]').getAttribute('aria-pressed')==='true');}
 await page.evaluate(()=>location.hash='dashboard');await page.waitForFunction(()=>!document.querySelector('#dashboard').hidden);for(const group of await page.locator('#nav details').all())await group.evaluate(el=>el.open=false);
 const fill=async values=>{for(const [id,value] of Object.entries(values))await page.locator('#'+id).fill(String(value))};
 const fits=async()=>ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 for(const [width,height] of [[1280,800],[1024,768],[768,1024],[390,844],[360,740]]){
  await page.setViewportSize({width,height});await nav('dashboard');await fits();await nav('entry');await fits();await nav('reports');await fits();
 }
 await page.setViewportSize({width:390,height:844});await nav('dashboard');await page.locator('[data-entry-kind="income"]').click();
 await fill({amount:'5000',reference:'browser-1',description:'नमुना अनुदान'});await page.locator('#form button[type=submit]').click();
 await page.locator('#entryFeedback .status').waitFor();ok((await page.locator('#entryFeedback').textContent()).includes('मस्यौदा भौचर'));
 await nav('dashboard');await page.locator('#quickReview').click();await page.locator('#reviewRole').selectOption('maker');await page.getByRole('button',{name:'स्वीकृतिका लागि पठाउनुहोस्'}).click();
 await page.locator('#reviewRole').selectOption('head');await page.getByRole('button',{name:'स्वीकृत गर्नुहोस्',exact:true}).click();ok((await page.locator('#approvedSummary').textContent()).includes('5,000.00'));
 await nav('dashboard');await page.locator('#dashboard [data-open-report="periodIncomeExpense"]').click();ok(await page.locator('#reportChoice').inputValue()==='periodIncomeExpense');ok(await page.locator('#periodReportFields').isVisible());ok(await page.locator('#reportShortcuts button').count()===17);await fits();await page.locator('#reportBasis').selectOption('approved');await page.locator('#reportShortcuts [data-open-report="auditReconciliation"]').click();ok(await page.locator('#reportChoice').inputValue()==='auditReconciliation');ok(await page.locator('#reportShortcuts [data-open-report="auditReconciliation"]').getAttribute('aria-pressed')==='true');{await paceDownload();const dl=page.waitForEvent('download',{timeout:10000});await page.locator('#excelReport').click();await page.locator('#reportMessage').getByText('नमुना Excel तयार भयो।',{exact:true}).waitFor({timeout:5000});ok((await readFile(await (await dl).path())).subarray(0,2).toString()==='PK');}for(const report of ['voucher','cash','ledger','budget','advance','deposit','trial','incomeExpense','advanceLedger','depositLedger']){
  // Use actual non-download user interaction before each download, not a burst of programmatic selects.
  await page.locator('#reportShortcuts [data-open-report="'+report+'"]').click();ok(await page.locator('#reportChoice').inputValue()===report);await fits();
  console.log('CHECK actual report download '+report);ok(await page.locator('#excelReport').getAttribute('href')==='#');await paceDownload();const dl=page.waitForEvent('download');await page.locator('#excelReport').click();await page.locator('#reportMessage').getByText('नमुना Excel तयार भयो।',{exact:true}).waitFor({timeout:5000});const file=await dl;ok(file.suggestedFilename().endsWith('.xlsx'));ok((await readFile(await file.path())).subarray(0,2).toString()==='PK');
 }
 await page.locator('#reportChoice').selectOption('auditReconciliation');ok((await page.locator('#reportBody').textContent()).includes('फरक 0।'));ok((await page.locator('#reportBody').textContent()).includes('प्रमाण आवश्यक'));await fits();

 await page.locator('#reportShortcuts [data-open-report="periodIncomeExpense"]').click();await page.locator('#reportPeriodMode').selectOption('month');await page.locator('#reportFrom').selectOption('2083-04');ok((await page.locator('#reportBody').textContent()).includes('5,000.00'));await fits();await page.locator('#reportFrom').selectOption('2083-05');ok(!(await page.locator('#reportBody tbody tr').first().textContent()).includes('साउन'));ok((await page.locator('#reportBody').textContent()).includes('2083-05'));
 await page.locator('#reportPeriodMode').selectOption('four');ok(await page.locator('#reportBody tbody tr').count()===5);await page.locator('#reportPeriodMode').selectOption('year');ok(await page.locator('#reportBody tbody tr').count()===13);await fits();
 await page.locator('#reportShortcuts [data-open-report="voucherIncome2076"]').click();ok(await page.locator('#reportBody table').first().locator('th').count()===6);ok((await page.locator('#reportBody').textContent()).includes('फाराम नं. 5'));await fits();
 await paceDownload();let voucherDownload=page.waitForEvent('download');await page.locator('#excelReport').click();await page.locator('#reportMessage').getByText('नमुना Excel तयार भयो।',{exact:true}).waitFor({timeout:5000});ok((await readFile(await (await voucherDownload).path())).subarray(0,2).toString()==='PK');
 await page.locator('#reportShortcuts [data-open-report="voucherExpense2076"]').click();ok(await page.locator('#excelReport').isDisabled());ok(await page.locator('#print').isDisabled());
 await nav('dashboard');await page.locator('#quickBank').click();ok((await page.locator('#bankBook').textContent()).includes('5,000.00'));await page.locator('#bankStatement').fill('5000');await page.locator('#bankCalculate').click();ok((await page.locator('#bankResult').textContent()).includes('गणितीय हिसाब मिल्यो'));
 await nav('dashboard');await page.locator('#quickImport').click();
 const row=['2083/84','2083-04-10','आम्दानी','बैंक','सरकारी अनुदान','250','browser-2','नमुना Excel'];
 const workbook=excelWorkbook([...IMPORT_HEADERS],[row],{sheetName:'Accounting Import'});
 await page.locator('#importFile').setInputFiles({name:'sample.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(await workbook.arrayBuffer())});await page.locator('#importCheck').click();await page.locator('#importApply:enabled').waitFor();await page.locator('#importApply').click();ok((await page.locator('#importMessage').textContent()).includes('मस्यौदामा थपिए'));
 await nav('dashboard');await page.locator('#demoTools summary').click();await page.locator('#sample').click();ok((await page.locator('#tiles').textContent()).includes('5,00,000.00'));
 await nav('reports');await page.locator('#reportBasis').selectOption('all');for(const report of ['voucher','cash','ledger','budget','advance','deposit','trial','incomeExpense','advanceLedger','depositLedger']){await page.locator('#reportChoice').selectOption(report);await fits();}
 await page.locator('#reportShortcuts [data-open-report="voucherExpense2076"]').click();ok(await page.locator('#reportBody table').first().locator('th').count()===11);ok(await page.locator('#excelReport').isEnabled());await fits();await page.locator('#reportChoice').selectOption('auditReconciliation');ok((await page.locator('#reportBody').textContent()).includes('फरक 0।'));await fits();await page.locator('#manual2076Group').locator('xpath=ancestor::details').locator('summary').click();ok(await page.locator('#manual2076Rows tr').count()===40);await page.locator('#manual2076Group').selectOption('inventory');ok(await page.locator('#manual2076Rows tr').count()===9);await fits();
 await page.locator('#reportShortcuts [data-open-report="balanceSheetDraft"]').click();ok((await page.locator('#reportBody').textContent()).includes('वासलात मिलान'));await fits();await nav('bank');await fits();await nav('settings');await fits();await nav('review');await fits();await nav('import');await fits();await nav('inventory');await fits();await nav('payroll');await fits();ok(s.errors.length===0);
 await s.context.close();
 console.log('PASS '+n+' real Chromium accounting login, responsive layout, reports and XLSX assertions');
 let persistentChecks=0;const check=x=>{assert.ok(x);persistentChecks++};
 async function openPersistent(uid,width=390,mode='',year=fy,school=sid){
  const s=await session(width,844),page=s.page;await page.goto(origin+'/accounting/finance-persistent-emulator.html'+(mode?'?mode='+mode:''));
  await page.locator('#loginButton:enabled').waitFor();
  for(const [id,value] of Object.entries({school,year,email:uid+'@example.test',password}))await page.locator('#'+id).fill(value);
  await page.locator('#loginButton').click();await page.locator('#workspace').waitFor();
  check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));return s;
 }
 const maker=await openPersistent('browser-maker'),mp=maker.page;
 for(const [id,value] of Object.entries({amount:'5000',reference:'persistent-1',description:'नमुना सुरक्षित अनुदान'}))await mp.locator('#'+id).fill(value);
 await mp.locator('#save').click();await mp.getByText('persistent-1 · मस्यौदा',{exact:true}).waitFor();
 check((await db.doc(yearPath).get()).data().recordCount===1);
 check((await mp.locator('#summary').textContent()).includes('आम्दानी रु. 0.00'));
 const draftAudit=await openPersistent('browser-audit');check(await draftAudit.page.locator('#records article').count()===0);check(await draftAudit.page.locator('#entry').isHidden());await draftAudit.context.close();
 await mp.locator('#logout').click();await mp.locator('#loginPanel').waitFor();check(await mp.locator('#workspace').isHidden());check(await mp.locator('#records article').count()===0);await maker.context.close();
 const reopened=await openPersistent('browser-maker',1280),rp=reopened.page;await rp.getByText('persistent-1 · मस्यौदा',{exact:true}).waitFor();check((await rp.locator('#records').textContent()).includes('5000'));
 await rp.getByRole('button',{name:'सच्याउनुहोस्',exact:true}).click();await rp.locator('#description').fill('सच्याइएको नमुना');await rp.locator('#save').click();await rp.getByText('सच्याइएको नमुना',{exact:false}).waitFor();
 await rp.getByRole('button',{name:'स्वीकृतिका लागि पठाउनुहोस्',exact:true}).click();await rp.getByText('persistent-1 · पेश गरिएको',{exact:true}).waitFor();check((await db.doc(yearPath).get()).data().revision===3);
 const head=await openPersistent('browser-head'),hp=head.page;check(await hp.locator('#entry').isHidden());await hp.getByRole('button',{name:'स्वीकृत गर्नुहोस्',exact:true}).click();await hp.getByText('persistent-1 · स्वीकृत',{exact:true}).waitFor();check((await hp.locator('#summary').textContent()).includes('5,000.00'));
 await rp.locator('#refresh').click();await rp.getByText('persistent-1 · स्वीकृत',{exact:true}).waitFor();check(await rp.getByRole('button',{name:'सच्याउनुहोस्',exact:true}).count()===0);
 const audit=await openPersistent('browser-audit');await audit.page.getByText('persistent-1 · स्वीकृत',{exact:true}).waitFor();check(await audit.page.locator('#records button').count()===0);check((await audit.page.locator('#summary').textContent()).includes('5,000.00'));
 check((await db.doc(yearPath).get()).data().revision===4);check((await db.collection(yearPath+'/audit').get()).size===4);
 await db.doc('schools/'+sid+'/accounting_members/browser-maker').update({active:false});await rp.locator('#refresh').click();await rp.locator('#loginPanel').waitFor();check(await rp.locator('#workspace').isHidden());check(await rp.locator('#records article').count()===0);
 for(const s of [reopened,head,audit]){check(s.errors.length===0);await s.context.close();}
 console.log('PASS '+persistentChecks+' persistent browser Save, reload, role separation and audit assertions');
 // Separate synthetic fiscal year: no migration or replacement of the original sandbox.
 const boundedFy='2084/85',boundedScope={schoolId:sid,fiscalYear:boundedFy},boundedPath='schools/'+sid+'/accounting_years/2084-85';
 await db.doc(boundedPath).set(initializeBoundedYear({...boundedScope,asOf:'2084-04-30',accounts:[['bank','बैंक','bank'],['grant','सरकारी अनुदान','income']].map(([id,name,type])=>({schoolId:sid,id,name,type,active:true}))}));
 await db.doc('schools/'+sid+'/accounting_members/browser-maker').update({active:true});
 let boundedChecks=0;const bok=x=>{assert.ok(x);boundedChecks++};
 const bm=await openPersistent('browser-maker',390,'bounded',boundedFy),bp=bm.page;
 bok(await bp.locator('#pageControls').isVisible());bok(await bp.locator('#pageNext').isDisabled());
 for(const [id,value] of Object.entries({amount:'5000',reference:'bounded-ui-1',description:'नमुना कम पठन'}))await bp.locator('#'+id).fill(value);
 await bp.locator('#save').click();await bp.getByText('bounded-ui-1 · मस्यौदा',{exact:true}).waitFor();
 await bp.getByRole('button',{name:'स्वीकृतिका लागि पठाउनुहोस्',exact:true}).click();await bp.getByText('bounded-ui-1 · पेश गरिएको',{exact:true}).waitFor();
 const bh=await openPersistent('browser-head',390,'bounded',boundedFy),bhp=bh.page;
 await bhp.getByRole('button',{name:'स्वीकृत गर्नुहोस्',exact:true}).click();await bhp.getByText('अभिलेख सुरक्षित भयो।',{exact:true}).waitFor();
 bok(await bhp.locator('#records article').count()===0);
 await bhp.locator('#recordView').selectOption('approved');await bhp.getByText('bounded-ui-1 · स्वीकृत',{exact:true}).waitFor();bok((await bhp.locator('#summary').textContent()).includes('5,000.00'));
 let rev=(await db.doc(boundedPath).get()).data().revision;
 for(let i=0;i<25;i++){
  const id='b-'+String(i).padStart(2,'0'),source={type:'transaction',data:{...boundedScope,id,date:'2084-04-01',kind:'income',amount:'100',reference:'seed-'+id,description:'नमुना',cashAccountId:'bank',otherAccountId:'grant'}};
  for(const [action,actorUid,expectedRevision] of [['create','browser-maker',0],['submit','browser-maker',1],['approve','browser-head',2]]){
   const result=await commitBoundedEmulator({db,...boundedScope,actorUid,command:{action,recordId:id,expectedRevision,expectedYearRevision:rev,...(action==='create'?{source}:{})}});rev=result.yearRevision;
  }
 }
 const ba=await openPersistent('browser-audit',390,'bounded',boundedFy),bap=ba.page;
 bok(await bap.locator('#records article').count()===25);bok(await bap.locator('#pagePrev').isDisabled());bok((await bap.locator('#summary').textContent()).includes('7,500.00'));
 const first=await bap.locator('#records h3').allTextContents();
 await bap.locator('#pageNext').click();await bap.locator('#pageInfo').getByText('पृष्ठ 2',{exact:false}).waitFor();
 bok(await bap.locator('#records article').count()===1);bok(await bap.locator('#pageNext').isDisabled());bok(!first.includes(await bap.locator('#records h3').textContent()));
 await bap.locator('#pagePrev').click();await bap.locator('#pageInfo').getByText('पृष्ठ 1',{exact:false}).waitFor();bok(JSON.stringify(await bap.locator('#records h3').allTextContents())===JSON.stringify(first));bok(await bap.locator('#records button').count()===0);
 await bp.locator('#refresh').click();await bp.getByText('अभिलेख पुनः खोलियो।',{exact:true}).waitFor();
 for(const [id,value] of Object.entries({amount:'1',reference:'bounded-ui-new',description:'नयाँ मस्यौदा'}))await bp.locator('#'+id).fill(value);
 await bp.locator('#save').click();await bp.getByText('अभिलेख सुरक्षित भयो।',{exact:true}).waitFor();
 await bap.locator('#pageNext').click();await bap.getByText('सूची परिवर्तन भयो वा अनुमति समाप्त भयो। अभिलेख पुनः खोल्नुहोस्।',{exact:true}).waitFor();bok(await bap.locator('#records article').count()===0);
 await bap.locator('#refresh').click();await bap.getByText('अभिलेख पुनः खोलियो।',{exact:true}).waitFor();bok(await bap.locator('#records article').count()===25);
 bok((await db.doc(boundedPath).get()).data().recordCount===27);bok((await db.doc(yearPath).get()).data().revision===4);
 for(const item of [bm,bh,ba]){bok(item.errors.length===0);await item.context.close();}
 console.log('PASS '+boundedChecks+' bounded browser Save, pagination, role view and stale cursor assertions');
 {
  // Separate demo school with current-year bounded chart. Browser submits
  // the real candidate rules packet; no ledger mutation is performed.
  const intakeSchool='000000033',intakeYear='schools/'+intakeSchool+'/accounting_years/2083-84';
  await db.doc('schools/'+intakeSchool).set({id:intakeSchool,iemisCode:intakeSchool,name:'Synthetic Intake School',active:true});
  for(const [uid,role] of [['browser-maker','accountant'],['browser-head','approver'],['browser-audit','auditor']])await db.doc('schools/'+intakeSchool+'/accounting_members/'+uid).set({schoolId:intakeSchool,uid,role,active:true});
  await db.doc(intakeYear).set(initializeBoundedYear({schoolId:intakeSchool,fiscalYear:fy,asOf:'2084-03-30',accounts:[['bank','बैंक','bank'],['grant','अनुदान','income']].map(([id,name,type])=>({schoolId:intakeSchool,id,name,type,active:true}))}));
  const m=await openPersistent('browser-maker',390,'bounded',fy,intakeSchool),h=await openPersistent('browser-head',1280,'bounded',fy,intakeSchool),a=await openPersistent('browser-audit',390,'bounded',fy,intakeSchool);
  let nIntake=0;const ck=v=>{assert.ok(v);nIntake++};
  ck(await a.page.locator('#privateIntake').isHidden());
  await m.page.locator('#privateIntake summary').click();await h.page.locator('#privateIntake summary').click();
  for(const [id,value] of Object.entries({intakeAmount:'123.45',intakeReference:'INTAKE-BROWSER-1',intakeDescription:'Synthetic income',intakeApprover:'browser-head'}))await m.page.locator('#'+id).fill(value);
  await m.page.locator('#intakeSubmit').click();await m.page.locator('#intakeStatus').getByText(/प्रस्ताव सुरक्षित भयो/).waitFor();
  const id=await m.page.locator('#intakeId').inputValue();ck(/^[a-f0-9]{32}$/.test(id));ck(await m.page.locator('#intakeSubmit').isDisabled());
  const packet=(await db.doc('schools/'+intakeSchool+'/accounting_intake/'+id).get()).data();ck(packet.source.amountPaisa===12345&&packet.makerUid==='browser-maker');
  ck(await h.page.locator('#intakeEntry').isHidden());
  await h.page.locator('#intakeQueueRefresh').click();await h.page.locator('#intakeQueueInfo').getByText('पृष्ठ 1 · 1 प्रस्ताव',{exact:true}).waitFor();
  ck(await h.page.locator('#intakeQueue article').count()===1);
  ck(await h.page.locator('#intakeQueueNext').isDisabled());
  await h.page.locator('#intakeQueue article button').click();await h.page.locator('#intakeStatus').getByText('प्रस्ताव खुल्यो।',{exact:true}).waitFor();
  ck(await h.page.locator('#intakeId').inputValue()===id);
  ck((await h.page.locator('#intakePreview').textContent()).includes('123.45'));
  await h.page.locator('#intakeApprove').click();await h.page.locator('#intakeStatus').getByText(/निर्णय सुरक्षित भयो/).waitFor();
  ck(await h.page.locator('#intakeDecision').isHidden());
  await m.page.locator('#intakeQueueRefresh').click();await m.page.locator('#intakeQueueInfo').getByText('पृष्ठ 1 · 1 प्रस्ताव',{exact:true}).waitFor();
  await m.page.locator('#intakeQueue article button').click();await m.page.locator('#intakeStatus').getByText('प्रस्ताव खुल्यो।',{exact:true}).waitFor();
  ck((await m.page.locator('#intakePreview').textContent()).includes('प्रस्ताव स्वीकृत (Posting भएको छैन)'));
  ck((await db.doc(intakeYear).get()).data().revision===0);
  ck((await db.collection(intakeYear+'/records').get()).empty);
  ck((await db.doc('schools/'+intakeSchool+'/accounting_intake_decisions/'+id).get()).data().decision==='approve');
  await m.page.locator('#logout').click();await m.page.locator('#loginPanel').waitFor();ck((await m.page.locator('#intakeId').inputValue())==='');ck((await m.page.locator('#intakePreview').textContent())==='');ck(await m.page.locator('#intakeQueue article').count()===0);
  for(const item of [m,h,a]){ck(item.errors.length===0);ck(await item.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await item.context.close();}
  console.log('PASS '+nIntake+' private intake browser submission, independent approval, no posting, logout and layout assertions');
 }

 // Current-year advance/deposit workspace in an isolated third synthetic year.
 const subFy='2085/86',subScope={schoolId:sid,fiscalYear:subFy},subPath='schools/'+sid+'/accounting_years/2085-86';
 const subAccounts=[['bank','बैंक','bank'],['grant','सरकारी अनुदान','income'],['expense','कार्यालय खर्च','expense'],['adv','पेश्की','advance'],['dep','धरौटी','deposit']].map(([id,name,type])=>({schoolId:sid,id,name,type,active:true}));
 await db.doc(subPath).set(initializeBoundedYear({...subScope,asOf:'2085-04-30',accounts:subAccounts,parties:[{schoolId:sid,id:'staff1',name:'नमुना कर्मचारी',type:'staff',active:true}],budgets:[{...subScope,accountId:'expense',approvedPaisa:1000000}]}));
 const source={type:'transaction',data:{...subScope,id:'opening-income',kind:'income',amount:'10000',date:'2085-04-01',reference:'opening-income',description:'नमुना',cashAccountId:'bank',otherAccountId:'grant'}};
 let srev=0;
 for(const [action,actorUid,expectedRevision] of [['create','browser-maker',0],['submit','browser-maker',1],['approve','browser-head',2]]){
  srev=(await commitBoundedEmulator({db,...subScope,actorUid,command:{action,recordId:source.data.id,expectedRevision,expectedYearRevision:srev,...(action==='create'?{source}:{})}})).yearRevision;
 }
 const sm=await openPersistent('browser-maker',390,'bounded',subFy),sp=sm.page,sh=await openPersistent('browser-head',390,'bounded',subFy),hp2=sh.page;
 let subChecks=0;const sok=x=>{assert.ok(x);subChecks++};
 async function fillSub(values){for(const [id,v] of Object.entries(values))await sp.locator('#'+id).fill(v);}
 async function saveApprove(reference){
  await sp.locator('#save').click();await sp.getByText(reference+' · मस्यौदा',{exact:true}).waitFor();
  const card=sp.locator('#records article').filter({hasText:reference+' · मस्यौदा'});
  await card.getByRole('button',{name:'स्वीकृतिका लागि पठाउनुहोस्',exact:true}).click();await sp.getByText(reference+' · पेश गरिएको',{exact:true}).waitFor();
  await hp2.locator('#refresh').click();await hp2.getByText(reference+' · पेश गरिएको',{exact:true}).waitFor();await hp2.locator('#records article').filter({hasText:reference+' · पेश गरिएको'}).getByRole('button',{name:'स्वीकृत गर्नुहोस्',exact:true}).click();await hp2.getByText('अभिलेख सुरक्षित भयो।',{exact:true}).waitFor();
  await sp.locator('#refresh').click();await sp.getByText(reference+' · स्वीकृत',{exact:true}).waitFor();
 }
 await sp.locator('#kind').selectOption('issue');sok(await sp.locator('#partyField').isVisible());sok(await sp.locator('#accountField').isVisible());
 await fillSub({date:'2085-04-02',amount:'2000',reference:'adv-ui',description:'नमुना पेश्की'});await saveApprove('adv-ui');
 await sp.locator('#recordView').selectOption('advance');await sp.getByText('adv-ui · नमुना कर्मचारी',{exact:true}).waitFor();sok((await sp.locator('#records').textContent()).includes('बाँकी रु. 2,000.00'));
 await sp.getByRole('button',{name:'फर्छ्योट गर्नुहोस्',exact:true}).click();sok(await sp.locator('#settlementField').isVisible());sok(await sp.locator('#amount').isDisabled());sok((await sp.locator('#linkedInfo').textContent()).includes('2,000.00'));
 await fillSub({date:'2085-04-03',settlement:'1000',refund:'500',bill:'bill-ui',reference:'settle-ui',description:'फर्छ्योट'});await saveApprove('settle-ui');
 await sp.locator('#recordView').selectOption('advance');await sp.getByText('adv-ui · नमुना कर्मचारी',{exact:true}).waitFor();sok((await sp.locator('#records').textContent()).includes('बाँकी रु. 500.00'));
 await sp.locator('#kind').selectOption('receive');sok(await sp.locator('#partyField').isVisible());sok(await sp.locator('#accountField').isHidden());
 await fillSub({date:'2085-04-04',amount:'3000',reference:'dep-ui',description:'नमुना धरौटी'});await saveApprove('dep-ui');
 await sp.locator('#recordView').selectOption('deposit');await sp.getByText('dep-ui · नमुना कर्मचारी',{exact:true}).waitFor();
 await sp.getByRole('button',{name:'धरौटी फिर्ता गर्नुहोस्',exact:true}).click();await fillSub({date:'2085-04-05',amount:'1000',reference:'refund-ui',description:'धरौटी फिर्ता'});await saveApprove('refund-ui');
 await sp.locator('#recordView').selectOption('deposit');await sp.getByText('dep-ui · नमुना कर्मचारी',{exact:true}).waitFor();sok((await sp.locator('#records').textContent()).includes('बाँकी रु. 2,000.00'));sok((await sp.locator('#summary').textContent()).includes('बाँकी पेश्की रु. 500.00'));sok((await sp.locator('#summary').textContent()).includes('बाँकी धरौटी रु. 2,000.00'));
 const sa=await openPersistent('browser-audit',390,'bounded',subFy);await sa.page.locator('#recordView').selectOption('advance');await sa.page.getByText('adv-ui · नमुना कर्मचारी',{exact:true}).waitFor();sok(await sa.page.locator('#records button').count()===0);sok(await sa.page.locator('#entry').isHidden());
 sok((await db.doc(subPath).get()).data().approvedCount===5);sok((await db.doc(subPath).get()).data().revision===15);
 // Approved synthetic register fixtures for browser report rendering only;
 // actual auxiliary approval persistence is independently exercised in bounded E2E.
 for(const module of ['inventory','payroll'])await db.doc(subPath+'/auxiliary/'+module).set({...subScope,module,mode:'auxiliary-sandbox-v1',revision:3});
 await db.doc(subPath+'/auxiliary/inventory/registers/desk').set({...subScope,itemId:'desk',postingAuthorized:false,register:{itemId:'desk',name:'नमुना डेस्क',unit:'वटा',warehouseQty:7,assignedQty:3,totalOnHandQty:10,consumedQty:0,disposedQty:0,purchasePaisa:100000}});
 await db.doc(subPath+'/auxiliary/payroll/registers/2085-04_staff1').set({...subScope,month:'2085-04',staffId:'staff1',postingAuthorized:false,paymentAuthorized:false,statutoryRatesVerified:false,row:{staffId:'staff1',staffName:'नमुना कर्मचारी',basicPaisa:3100000,allowancePaisa:200000,grossPaisa:3300000,deductionPaisa:100000,netPaisa:3200000,employerContributionPaisa:0,totalEmployerCostPaisa:3300000}});
 const ap=sa.page;let auxChecks=0;const aok=x=>{assert.ok(x);auxChecks++};
 await ap.locator('#auxReports summary').click();await ap.locator('#auxLoad').click();await ap.locator('#auxRows').getByText('नमुना डेस्क',{exact:true}).waitFor();
 aok(await ap.locator('#auxRows').getByText('7',{exact:true}).isVisible());aok(await ap.locator('#auxExcel').isEnabled());
 await paceDownload();let dl=ap.waitForEvent('download');await ap.locator('#auxExcel').click();let file=await dl;aok(file.suggestedFilename()==='inventory-page-2085-86.xlsx');aok((await readFile(await file.path())).subarray(0,2).toString()==='PK');
 await ap.locator('#auxModule').selectOption('payroll');aok(await ap.locator('#auxExcel').isDisabled());await ap.locator('#auxLoad').click();await ap.locator('#auxRows').getByText('32000',{exact:true}).waitFor();
 await paceDownload();dl=ap.waitForEvent('download');await ap.locator('#auxExcel').click();file=await dl;aok(file.suggestedFilename()==='payroll-page-2085-86.xlsx');aok((await readFile(await file.path())).subarray(0,2).toString()==='PK');
 aok(await ap.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 console.log('PASS '+auxChecks+' auxiliary approved report browser and XLSX download assertions');
 for(const item of [sm,sh,sa]){sok(item.errors.length===0);await item.context.close();}
 console.log('PASS '+subChecks+' persistent advance/deposit browser entry, settlement, refund and read-only obligation assertions');
 // Separate school and 2083/84 synthetic year; preserve the earlier ordinary records.
 const payrollYear='schools/'+other+'/accounting_years/2083-84',payrollRoot=payrollYear+'/auxiliary/payroll';
 await db.doc(payrollYear).set(initializeBoundedYear({schoolId:other,fiscalYear:fy,asOf:'2083-04-30',accounts:[{schoolId:other,id:'bank',name:'बैंक',type:'bank',active:true},{schoolId:other,id:'grant',name:'अनुदान',type:'income',active:true}]}));
 for(const [uid,role] of [['browser-maker','accountant'],['browser-head','approver'],['browser-audit','auditor']])await db.doc('schools/'+other+'/accounting_members/'+uid).set({schoolId:other,uid,role,active:true});
 await db.doc(payrollRoot).set({schoolId:other,fiscalYear:fy,module:'payroll',mode:'auxiliary-sandbox-v1',payrollPolicy:'nepal-2083-v1',staff:[{schoolId:other,id:'teacher1',name:'नमुना शिक्षक',active:true},{schoolId:other,id:'ecd1',name:'नमुना बालविकास',active:true}],profiles:[]});
 const pm=await openPersistent('browser-maker',390,'bounded',fy,other),pmp=pm.page,ph=await openPersistent('browser-head',390,'bounded',fy,other),php=ph.page;
 // Private menu routes only select existing panels; never fetch or export on click.
 check(await pmp.locator('#privateSalaryNav').isVisible());check(await pmp.locator('#privateSalaryNav button').count()===23);const privateSalaryButton=pmp.locator('[data-private-salary="irdReview"]');await privateSalaryButton.evaluate(e=>e.closest('details').open=true);await privateSalaryButton.click();check(await pmp.locator('#pdKind').inputValue()==='irdReview');check(await pmp.locator('#pdExcel').isDisabled());for(const kind of ['epfFatwari','ssfCollection','insuranceFatwari','savingsFatwari','citPensionReview','irdReview','fundIndividual']){await pmp.locator('#pdKind').selectOption(kind);check(await pmp.locator('#pdExportReadiness').isVisible());check(await pmp.locator('#pdReadinessRequirements li').count()===3);check(await pmp.locator('#pdExcel').isDisabled());}await pmp.locator('#pdKind').selectOption('salary');check(await pmp.locator('#pdExportReadiness').isHidden());await pmp.locator('#payrollDocuments').evaluate(e=>e.open=false);await pmp.locator('#pdKind').evaluate(e=>{e.value='salary';e.dispatchEvent(new Event('change'));});
 let psChecks=0;const psok=x=>{assert.ok(x);psChecks++};
 for(const pg of [pmp,php]){await pg.locator('#payrollSettings > summary').click();await pg.locator('#psLoad').click();await pg.locator('#psMessage').getByText('तलब सेटिङ खुल्यो।',{exact:true}).waitFor();}
 psok(await pmp.locator('#psStaff option').count()===2);psok(await pmp.locator('#psAppointment option').count()===20);psok(await pmp.locator('#psScale option').count()===11);psok(await php.locator('#psForm').isHidden());
 await pmp.locator('#psScale').selectOption('secondary-3');await pmp.locator('#psGrade').fill('3');await pmp.locator('#psIncentive').selectOption('yes');
 for(const [id,value] of Object.entries({psAppointmentRef:'synthetic appointment',psDecisionRef:'synthetic decision',psEligibility:'synthetic eligibility',psIncentiveRef:'synthetic incentive'}))await pmp.locator('#'+id).fill(value);
 psok((await pmp.locator('#psBase').textContent()).includes('52,864.00'));
 await pmp.locator('#psNewComponent').selectOption('dearness');await pmp.locator('#psAddRule').click();const rule=pmp.locator('#psRules article').first();await rule.locator('[data-field=component]').selectOption('dearness');await rule.locator('[data-field=amount]').fill('5000');await rule.locator('[data-field=reference]').fill('synthetic allowance');
 await pmp.locator('#psSave').click();await pmp.locator('#psRows').getByText('नमुना शिक्षक · मस्यौदा',{exact:true}).waitFor();
 await pmp.locator('#psRows').getByRole('button',{name:'सेटिङ स्वीकृतिका लागि पठाउनुहोस्',exact:true}).click();await pmp.locator('#psRows').getByText('नमुना शिक्षक · पेश गरिएको',{exact:true}).waitFor();
 await php.locator('#psLoad').click();await php.locator('#psRows').getByText('नमुना शिक्षक · पेश गरिएको',{exact:true}).waitFor();
 await php.locator('#psRows').getByRole('button',{name:'सेटिङ स्वीकृत गर्नुहोस्',exact:true}).click();await php.locator('#psMessage').getByText('तलब सेटिङ सुरक्षित भयो।',{exact:true}).waitFor();
 await pmp.locator('#psLoad').click();await pmp.locator('#psRows').getByText('नमुना शिक्षक · स्वीकृत',{exact:true}).waitFor();psok(await pmp.locator('#psRows').getByRole('button',{name:'सेटिङ सच्याउनुहोस्',exact:true}).count()===0);
 await pmp.locator('#psStaff').selectOption('ecd1');await pmp.locator('#psAppointment').selectOption('ecd');await pmp.locator('#psBasis').selectOption('fixed');psok(await pmp.locator('#psScaleField').isHidden());psok(await pmp.locator('#psFixedField').isVisible());
 await pmp.locator('#psFixed').fill('17000');await pmp.locator('#psAppointmentRef').fill('synthetic appointment');await pmp.locator('#psDecisionRef').fill('synthetic grant release');await pmp.locator('#psSave').click();await pmp.locator('#psRows').getByText('नमुना बालविकास · मस्यौदा',{exact:true}).waitFor();
 const auditProfile=await openPersistent('browser-audit',390,'bounded',fy,other),pab=auditProfile.page;check(await pab.locator('[data-private-salary="fundIdentifiers"]').isHidden());check(await pab.locator('[data-private-salary="bank"]').isHidden());check(await pab.locator('[data-private-salary="letter"]').isHidden());await pab.locator('#payrollSettings > summary').click();await pab.locator('#psLoad').click();await pab.locator('#psRows').getByText('नमुना शिक्षक · स्वीकृत',{exact:true}).waitFor();psok(await pab.locator('#psForm').isHidden());psok(await pab.locator('#psRows article').count()===1);psok(await pab.locator('#psRows button').count()===0);
 const config=(await db.doc(payrollRoot).get()).data();psok(config.profiles.length===1);psok(config.profiles[0].earnedGrades===3);psok(config.profiles[0].rules[0].amountPaisa===500000);
 // Monthly calculation uses only the approved teacher, not the pending ECD setting.
 let mpChecks=0;const mpok=x=>{assert.ok(x);mpChecks++};
 // One authorized profile read supplies both the monthly roster and the component catalogue.
 const monthlyProfileViews=[];const observeMonthlyProfile=req=>{if(req.url().endsWith('/api/v47/accounting/emulator/payroll/profile/read'))monthlyProfileViews.push(req.postDataJSON().view);};
 pmp.on('request',observeMonthlyProfile);
 for(const pg of [pmp,php,pab]){await pg.locator('#monthlyPayroll summary').click();await pg.locator('#mpLoad').click();await pg.locator('#mpMessage').getByText('तलब अभिलेख खुल्यो।',{exact:true}).waitFor();}
 pmp.off('request',observeMonthlyProfile);mpok(JSON.stringify(monthlyProfileViews)===JSON.stringify(['monthly']));
 mpok(await pmp.locator('#mpStaff option').count()===1);mpok(await pmp.locator('#mpStaff').inputValue()==='teacher1');mpok(await php.locator('#mpForm').isHidden());mpok(await pab.locator('#mpForm').isHidden());
 await pmp.locator('#mpPeriodRef').fill('synthetic attendance');await pmp.locator('#mpRef').fill('monthly-ui');
 await pmp.locator('#mpQuickAdvance').click();const adj=pmp.locator('#mpAdjustments article').first();psok(await adj.locator('[data-field=component]').inputValue()==='loan');await adj.locator('[data-field=component]').selectOption('tax');await adj.locator('[data-field=amount]').fill('1000');await adj.locator('[data-field=reference]').fill('synthetic reviewed tax');
 await pmp.locator('#mpCalculate').click();await pmp.locator('#mpMessage').getByText('तलब गणना भयो। स्रोत रकम पुष्टि गर्नुहोस्।',{exact:true}).waitFor();
 mpok((await pmp.locator('#mpAmounts').textContent()).includes('खुद तलब रु. 61,669.80'));mpok((await pmp.locator('#mpAmounts').textContent()).includes('कुल लागत रु. 62,669.80'));
 const fund=pmp.locator('#mpFunding article').first();await fund.locator('[data-field=amount]').fill('60000');await fund.locator('[data-field=reference]').fill('synthetic federal release');
 await pmp.locator('#mpSave').click();await pmp.locator('#mpMessage').getByText('स्रोत जम्मा र कुल लागत मिलाउनुहोस्।',{exact:true}).waitFor();mpok((await db.collection(payrollRoot+'/records').get()).empty);
 await pmp.locator('#mpAddFunding').click();const extraFund=pmp.locator('#mpFunding article').last();await extraFund.locator('[data-field=type]').selectOption('municipal');await extraFund.locator('[data-field=amount]').fill('2669.80');await extraFund.locator('[data-field=reference]').fill('synthetic municipal release');
 await pmp.locator('#mpSave').click();await pmp.locator('#mpRecords').getByText('monthly-ui · मस्यौदा',{exact:true}).waitFor();
 await pmp.locator('#mpRecords').getByRole('button',{name:'तलब स्वीकृतिका लागि पठाउनुहोस्',exact:true}).click();await pmp.locator('#mpRecords').getByText('monthly-ui · पेश गरिएको',{exact:true}).waitFor();
 await php.locator('#mpLoad').click();await php.locator('#mpRecords').getByText('monthly-ui · पेश गरिएको',{exact:true}).waitFor();
 await php.locator('#mpRecords').getByRole('button',{name:'तलब स्वीकृत गर्नुहोस्',exact:true}).click();await php.locator('#mpMessage').getByText('तलब अभिलेख सुरक्षित भयो।',{exact:true}).waitFor();
 await pmp.locator('#mpLoad').click();await pmp.locator('#mpRecords').getByText('monthly-ui · स्वीकृत',{exact:true}).waitFor();
 await pab.locator('#mpLoad').click();await pab.locator('#mpRecords').getByText('monthly-ui · स्वीकृत',{exact:true}).waitFor();mpok(await pab.locator('#mpRecords button').count()===0);
 const monthlyRegister=(await db.doc(payrollRoot+'/registers/2083-04_teacher1').get()).data();mpok(monthlyRegister.row.netPaisa===6166980);mpok(monthlyRegister.funding.length===2);mpok(monthlyRegister.paymentAuthorized===false);mpok(monthlyRegister.postingAuthorized===false);
 mpok((await db.doc(payrollYear).get()).data().revision===0);mpok(await pmp.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 console.log('PASS '+mpChecks+' monthly salary browser calculation, funding, Save and approval assertions');
 // All requested schemes are separate selectable settings and the approved
 // monthly payroll has a reconciled downloadable fund schedule.
 let fundChecks=0;const fok=x=>{assert.ok(x);fundChecks++};
 await pmp.locator('#psLoad').click();await pmp.locator('#psMessage').getByText('तलब सेटिङ खुल्यो।',{exact:true}).waitFor();
 await pmp.locator('#psAddRule').click();const fundOptions=await pmp.locator('#psRules article').first().locator('[data-field=component] option').evaluateAll(opts=>opts.map(o=>o.value));
 for(const id of ['pfEmployee','pfEmployer','teacherInsuranceEmployee','teacherInsuranceEmployer','savingsGrowthEmployee','savingsGrowthEmployer','pensionEmployee','pensionEmployer','ssfEmployee','ssfEmployer','citPensionEmployee','gratuityEmployer','healthInsuranceEmployee','accidentInsuranceEmployer'])fok(fundOptions.includes(id));
 await pab.locator('#auxReports summary').click();await pab.locator('#auxModule').selectOption('payroll');await pab.locator('#auxLoad').click();await pab.locator('#auxFundsExcel').waitFor({state:'visible'});
 await paceDownload();const fundDl=pab.waitForEvent('download');await pab.locator('#auxFundsExcel').click();const fundFile=await fundDl;fok(fundFile.suggestedFilename()==='payroll-funds-page-2083-84.xlsx');fok((await readFile(await fundFile.path())).subarray(0,2).toString()==='PK');
 console.log('PASS '+fundChecks+' separate payroll fund settings and approved fund Excel browser assertions');

 // Full-month reports, not just a page. The second active worker must be approved.
 let docChecks=0;const dok=x=>{assert.ok(x);docChecks++};
 await pmp.locator('#payrollDocuments > summary').click();await pmp.locator('#pdLoad').click();await pmp.locator('#pdStatus').getByText(/अपूर्ण महिना · 1\/2 स्वीकृत/).waitFor();
 dok(await pmp.locator('#pdPreview').getByText('तलबी भरपाई',{exact:true}).isVisible());dok((await pmp.locator('#pdPreview').textContent()).includes('61,669.80'));
 await pmp.locator('#pdKind').selectOption('bank');await pmp.locator('#pdLoad').click();await pmp.locator('#pdStatus').getByText(/सम्पूर्ण तलब र प्रमाणित बैंक सेटिङ आवश्यक छ/).waitFor();dok(await pmp.locator('#pdExcel').isDisabled());
 // Approve the pending ECD profile and monthly salary through the same UI.
 const ecdCard=pmp.locator('#psRows article').filter({hasText:'नमुना बालविकास · मस्यौदा'});
 await ecdCard.getByRole('button',{name:'सेटिङ स्वीकृतिका लागि पठाउनुहोस्',exact:true}).click();await pmp.locator('#psRows').getByText('नमुना बालविकास · पेश गरिएको',{exact:true}).waitFor();
 await php.locator('#psLoad').click();await php.locator('#psRows').getByText('नमुना बालविकास · पेश गरिएको',{exact:true}).waitFor();await php.locator('#psRows').getByRole('button',{name:'सेटिङ स्वीकृत गर्नुहोस्',exact:true}).click();await php.locator('#psMessage').getByText('तलब सेटिङ सुरक्षित भयो।',{exact:true}).waitFor();
 await pmp.locator('#mpLoad').click();await pmp.locator('#mpMessage').getByText('तलब अभिलेख खुल्यो।',{exact:true}).waitFor();await pmp.locator('#mpStaff').selectOption('ecd1');await pmp.locator('#mpPeriodRef').fill('synthetic attendance');await pmp.locator('#mpRef').fill('ecd-monthly-ui');
 await pmp.locator('#mpCalculate').click();await pmp.locator('#mpMessage').getByText('तलब गणना भयो। स्रोत रकम पुष्टि गर्नुहोस्।',{exact:true}).waitFor();await pmp.locator('#mpFunding article [data-field=reference]').fill('synthetic release');await pmp.locator('#mpSave').click();await pmp.locator('#mpRecords').getByText('ecd-monthly-ui · मस्यौदा',{exact:true}).waitFor();
 await pmp.locator('#mpRecords article').filter({hasText:'ecd-monthly-ui · मस्यौदा'}).getByRole('button',{name:'तलब स्वीकृतिका लागि पठाउनुहोस्',exact:true}).click();await pmp.locator('#mpRecords').getByText('ecd-monthly-ui · पेश गरिएको',{exact:true}).waitFor();
 await php.locator('#mpLoad').click();await php.locator('#mpRecords').getByText('ecd-monthly-ui · पेश गरिएको',{exact:true}).waitFor();await php.locator('#mpRecords').getByRole('button',{name:'तलब स्वीकृत गर्नुहोस्',exact:true}).click();await php.locator('#mpMessage').getByText('तलब अभिलेख सुरक्षित भयो।',{exact:true}).waitFor();
 // Build verified synthetic bank directory through actual maker/checker UI.
 let bankChecks=0;const bankok=x=>{assert.ok(x);bankChecks++};
 bankok(await pab.locator('#bankSettings').isHidden());
 for(const pg of [pmp,php]){await pg.locator('#bankSettings summary').click();await pg.locator('#bsLoad').click();await pg.locator('#bsMessage').getByText('बैंक सेटिङ खुल्यो।',{exact:true}).waitFor();}
 bankok(await php.locator('#bsForm').isHidden());bankok(await pmp.locator('#bsStaffField').isHidden());
 async function bankFlow(kind,staffId,name,number,label){
  await pmp.locator('#bsKind').selectOption(kind);
  if(kind==='staff')await pmp.locator('#bsStaff').selectOption(staffId);
  for(const [key,value] of Object.entries({bsName:name,bsBank:'Demo Bank',bsBranch:'Demo Branch',bsNumber:number,bsEvidence:'Synthetic verified account'}))await pmp.locator('#'+key).fill(value);
  await pmp.locator('#bsSave').click();await pmp.locator('#bsMessage').getByText('बैंक सेटिङ सुरक्षित भयो।',{exact:true}).waitFor();
  const card=pmp.locator('#bsRows article').filter({hasText:label+' · मस्यौदा'});
  bankok(!(await card.textContent()).includes(number));
  await card.getByRole('button',{name:'खाता नम्बर हेर्नुहोस्',exact:true}).click();bankok((await card.textContent()).includes(number));
  await card.getByRole('button',{name:'खाता स्वीकृतिका लागि पठाउनुहोस्',exact:true}).click();await pmp.locator('#bsRows').getByText(label+' · पेश गरिएको',{exact:true}).waitFor();
  await php.locator('#bsLoad').click();await php.locator('#bsRows').getByText(label+' · पेश गरिएको',{exact:true}).waitFor();
  await php.locator('#bsRows article').filter({hasText:label+' · पेश गरिएको'}).getByRole('button',{name:'खाता स्वीकृत गर्नुहोस्',exact:true}).click();await php.locator('#bsMessage').getByText('बैंक सेटिङ सुरक्षित भयो।',{exact:true}).waitFor();
  await pmp.locator('#bsLoad').click();await pmp.locator('#bsRows').getByText(label+' · स्वीकृत',{exact:true}).waitFor();bankok(await pmp.locator('#bsRows article').filter({hasText:label+' · स्वीकृत'}).getByRole('button',{name:'खाता सच्याउनुहोस्',exact:true}).count()===0);
 }
 await bankFlow('school','','Demo School','DEMO-SCHOOL','विद्यालयको खाता');
 await pmp.locator('#pdLoad').click();await pmp.locator('#pdStatus').getByText(/सम्पूर्ण तलब र प्रमाणित बैंक सेटिङ आवश्यक छ/).waitFor();bankok(await pmp.locator('#pdExcel').isDisabled());
 await bankFlow('staff','teacher1','Demo Teacher','00000123','नमुना शिक्षक');
 await bankFlow('staff','ecd1','Demo ECD','00000456','नमुना बालविकास');
 const directory=(await db.doc(payrollRoot).get()).data().paymentDirectory;bankok(directory.version===3);bankok(directory.staffAccounts.length===2);bankok(directory.staffAccounts.find(a=>a.staffId==='teacher1').accountNumber==='00000123');bankok((await db.collection(payrollRoot+'/bank_audit').get()).size===9);
 console.log('PASS '+bankChecks+' bank settings browser entry, masked directory, independent approval and bank document readiness assertions');
 await pmp.locator('#pdLoad').click();await pmp.locator('#pdStatus').getByText(/सम्पूर्ण महिना · 2\/2 स्वीकृत/).waitFor();dok((await pmp.locator('#pdPreview').textContent()).includes('78,669.80'));dok((await pmp.locator('#pdPreview').textContent()).includes('00000123'));
 await paceDownload();let bdl=pmp.waitForEvent('download');await pmp.locator('#pdExcel').click();let bfile=await bdl;dok(bfile.suggestedFilename()==='bank-deposit-draft-2083-04.xlsx');dok((await readFile(await bfile.path())).subarray(0,2).toString()==='PK');
 dok(await pmp.locator('#pdQuickReports [data-pd-kind]').count()===17);await pmp.locator('#pdQuickReports [data-pd-kind="letter"]').click();dok(await pmp.locator('#pdKind').inputValue()==='letter');dok(await pmp.locator('#pdExcel').isDisabled());await pmp.locator('#pdDate').fill('2083-04-30');await pmp.locator('#pdDispatch').fill('DEMO-LETTER');await pmp.locator('#pdLoad').click();await pmp.locator('#pdPreview').getByText(/श्री शाखा प्रबन्धकज्यू, Demo Bank/).waitFor();dok((await pmp.locator('#pdPreview').textContent()).includes('DEMO-SCHOOL'));dok((await pmp.locator('#pdPreview').textContent()).includes('78,669.80'));
 await pmp.evaluate(()=>{window.print=()=>{window.__payrollPrint=document.getElementById('payrollPrintRoot').textContent;};});await pmp.locator('#pdPrint').click();await pmp.waitForFunction(()=>!!window.__payrollPrint);dok((await pmp.evaluate(()=>window.__payrollPrint)).includes('DEMO-LETTER'));dok(await pmp.locator('#pdWord').isEnabled());await paceDownload();const wordDownload=pmp.waitForEvent('download');await pmp.locator('#pdWord').click();const wordFile=await wordDownload;dok(wordFile.suggestedFilename()==='bank-letter-draft-2083-04.docx');const wordBytes=await readFile(await wordFile.path());dok(wordBytes.subarray(0,2).toString()==='PK');dok(wordBytes.toString('utf8').includes('78,669.80'));dok(wordBytes.toString('utf8').includes('DEMO-LETTER'));
 await pmp.locator('#pdQuickReports [data-pd-kind="salary"]').click();dok(await pmp.locator('#pdKind').inputValue()==='salary');dok(await pmp.locator('#pdPrint').isDisabled());dok(await pmp.locator('#pdWord').isHidden());await pmp.locator('#pdLoad').click();await pmp.locator('#pdPreview').getByText('तलबी भरपाई',{exact:true}).waitFor();await paceDownload();bdl=pmp.waitForEvent('download');await pmp.locator('#pdExcel').click();bfile=await bdl;dok(bfile.suggestedFilename()==='salary-sheet-2083-04.xlsx');dok((await readFile(await bfile.path())).subarray(0,2).toString()==='PK');
 await pmp.locator('#pdBatch').check();await pmp.locator('#pdLoad').click();await pmp.locator('#pdBatchStaff input').first().waitFor();dok(await pmp.locator('#pdBatchStaff input').count()===2);await pmp.locator('#pdBatchStaff input:not([value="teacher1"])').uncheck();await pmp.locator('#pdLoad').click();await pmp.locator('#pdPreview').getByText('तलबी भरपाई — छानिएको अवधि',{exact:true}).waitFor();dok((await pmp.locator('#pdPreview').textContent()).includes('61,669.80'));await pmp.locator('#pdKind').selectOption('bank');await pmp.locator('#pdLoad').click();await pmp.locator('#pdStatus').getByText(/छानिएका 1 महिना · 1 जना/).waitFor();dok((await pmp.locator('#pdPreview').textContent()).includes('61,669.80'));await pmp.locator('#pdKind').selectOption('letter');dok(await pmp.locator('#pdBatchSummary').isVisible());dok(await pmp.locator('#pdMonth').isHidden());await pmp.locator('#pdDate').fill('2083-04-30');await pmp.locator('#pdDispatch').fill('SAMPLE-BATCH');await pmp.locator('#pdLoad').click();await pmp.locator('#pdPreview').getByText(/विषय :- रकम जम्मा/).waitFor();dok((await pmp.locator('#pdPreview').textContent()).includes('ठेगाना उपलब्ध छैन'));dok((await pmp.locator('#pdPreview').textContent()).includes('61,669.80'));dok(await pmp.locator('#pdWord').isEnabled());dok((await pmp.locator('#pdPreview').textContent()).includes('अक्षरेपी:'));await pmp.locator('#pdKind').selectOption('salary');await pmp.locator('#pdBatch').uncheck();await pmp.locator('#pdKind').selectOption('slip');await pmp.locator('#pdLoad').click();await pmp.locator('#pdPreview').getByText('व्यक्तिगत तलब पर्चा (Payslip)',{exact:true}).waitFor();dok(await pmp.locator('#pdStaff option').count()===2);await pmp.locator('#pdStaff').selectOption('teacher1');await pmp.locator('#pdLoad').click();await pmp.locator('#pdPreview').getByText(/नमुना शिक्षक · स्थायी/).waitFor();dok((await pmp.locator('#pdPreview').textContent()).includes('61,669.80'));
 await pab.locator('#payrollDocuments > summary').click();await pab.locator('#pdKind').selectOption('bank');await pab.locator('#pdLoad').click();await pab.locator('#pdStatus').getByText(/लेखापरीक्षकका लागि बैंक खाता निर्यात उपलब्ध छैन/).waitFor();dok(await pab.locator('#pdExcel').isDisabled());dok(!(await pab.locator('#payrollDocuments').textContent()).includes('00000123'));
 dok((await db.doc(payrollYear).get()).data().revision===0);dok(await pmp.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 console.log('PASS '+docChecks+' whole-month payroll document, bank letter, payslip, print action and XLSX browser assertions');
 let demandChecks=0;const demok=x=>{assert.ok(x);demandChecks++};
 await pmp.locator('#pdKind').selectOption('demand');await pmp.locator('#pdAnnual').fill('100000');await pmp.locator('#pdReleased').fill('50000');await pmp.locator('#pdBudgetRef').fill('Synthetic approved budget');await pmp.locator('#pdLoad').click();await pmp.locator('#pdStatus').getByText(/कागजात बनाउन अनुमति/).waitFor();demok(await pmp.locator('#pdExcel').isDisabled());
 await pmp.locator('#pdAnnual').fill('1000000');await pmp.locator('#pdLoad').click();await pmp.locator('#pdPreview').getByText(/शिक्षक तलब माग फाराम — परीक्षण मस्यौदा/).waitFor();demok(await pmp.locator('#pdPreview th').count()===21);demok((await pmp.locator('#pdPreview').textContent()).includes('79,669.80'));
 await paceDownload();const demdl=pmp.waitForEvent('download');await pmp.locator('#pdExcel').click();const demfile=await demdl;demok(demfile.suggestedFilename()==='salary-demand-draft-2083-04.xlsx');demok((await readFile(await demfile.path())).subarray(0,2).toString()==='PK');
 console.log('PASS '+demandChecks+' salary demand draft budget limit and Excel browser assertions');
 let annualChecks=0;const anok=x=>{assert.ok(x);annualChecks++};
 await pmp.locator('#pdKind').selectOption('annual');await pmp.locator('#pdMonth').selectOption('2083-05');await pmp.locator('#pdLoad').click();await pmp.locator('#pdStatus').getByText(/स्वीकृत अभिलेखको वार्षिक विवरण/).waitFor();
 anok((await pmp.locator('#pdPreview').textContent()).includes('78,669.80'));anok((await pmp.locator('#pdPreview').textContent()).includes('तलब बाँकी'));anok((await pmp.locator('#pdPreview').textContent()).includes('जानकारी छैन'));
 await paceDownload();const andl=pmp.waitForEvent('download');await pmp.locator('#pdExcel').click();const anfile=await andl;anok(anfile.suggestedFilename()==='annual-payroll-2083-84.xlsx');anok((await readFile(await anfile.path())).subarray(0,2).toString()==='PK');anok(!(await pmp.locator('#pdPreview').textContent()).includes('00000123'));
 console.log('PASS '+annualChecks+' annual payroll browser partial-year report and XLSX assertions');
 let evidenceChecks=0;const eok=x=>{assert.ok(x);evidenceChecks++};
 for(const pg of [pmp,php,pab]){await pg.locator('#bankEvidence summary').click();await pg.locator('#beLoad').click();await pg.locator('#beStatus').getByText('बैंक प्रमाण अभिलेख खुल्यो।',{exact:true}).waitFor();}
 eok(await pmp.locator('#beForm').isVisible());eok(await php.locator('#beForm').isHidden());eok(await pab.locator('#beForm').isHidden());
 await pmp.locator('#beDate').fill('2083-04-30');await pmp.locator('#beReference').fill('DEMO-BATCH-001');await pmp.locator('#beStatement').fill('Synthetic statement 1');await pmp.locator('#beAmount').fill('1');
 await pmp.locator('#beSave').click();await pmp.locator('#beStatus').getByText('स्वीकृत खुद तलब र बैंक प्रमाण रकम मिलेन।',{exact:true}).waitFor();eok(!(await db.doc(payrollRoot+'/bank_evidence/2083-04').get()).exists);
 await pmp.locator('#beAmount').fill('78669.80');eok((await pmp.locator('#beDifference').textContent()).includes('0.00'));await pmp.locator('#beSave').click();await pmp.locator('#beStatus').getByText('बैंक प्रमाण सुरक्षित भयो।',{exact:true}).waitFor();await pmp.locator('#beRecord').getByText('बैंक प्रमाण · मस्यौदा',{exact:true}).waitFor();
 await pmp.locator('#beRecord').getByRole('button',{name:'प्रमाण स्वीकृतिका लागि पठाउनुहोस्',exact:true}).click();await pmp.locator('#beRecord').getByText('बैंक प्रमाण · पेश गरिएको',{exact:true}).waitFor();
 await php.locator('#beLoad').click();await php.locator('#beRecord').getByText('बैंक प्रमाण · पेश गरिएको',{exact:true}).waitFor();await php.locator('#beRecord').getByRole('button',{name:'प्रमाण स्वीकृत गर्नुहोस्',exact:true}).click();await php.locator('#beStatus').getByText('बैंक प्रमाण सुरक्षित भयो।',{exact:true}).waitFor();
 await pab.locator('#beLoad').click();await pab.locator('#beRecord').getByText('बैंक प्रमाण · स्वीकृत',{exact:true}).waitFor();eok(!(await pab.locator('#beRecord').textContent()).includes('DEMO-BATCH-001'));eok(await pab.locator('#beRecord button').count()===0);
 const e=(await db.doc(payrollRoot+'/bank_evidence/2083-04').get()).data();eok(e.status==='approved');eok(e.paymentAuthorized===false);eok(e.snapshot.totalPaisa===7866980);eok((await db.doc(payrollYear).get()).data().revision===0);
 console.log('PASS '+evidenceChecks+' bank payment evidence browser entry, amount check, review and privacy assertions');
 let fundEvidenceChecks=0;const feok=x=>{assert.ok(x);fundEvidenceChecks++};
 for(const pg of [pmp,php,pab]){await pg.locator('#fundEvidence summary').click();await pg.locator('#feLoad').click();await pg.locator('#feStatus').getByText('कोष प्रमाण अभिलेख खुल्यो।',{exact:true}).waitFor();}
 await pmp.locator('#feFund').selectOption('tax');feok(await pmp.locator('#feForm').isVisible());feok((await pmp.locator('#feSummary').textContent()).includes('1,000.00'));feok(await php.locator('#feForm').isHidden());feok(await pab.locator('#feForm').isHidden());
 await pmp.locator('#feDate').fill('2083-04-30');await pmp.locator('#feRecipient').fill('Synthetic tax office');await pmp.locator('#feReceipt').fill('DEMO-TAX-001');await pmp.locator('#feStatement').fill('Synthetic receipt');await pmp.locator('#feAmount').fill('1');await pmp.locator('#feSave').click();await pmp.locator('#feStatus').getByText('दाखिला प्रमाण र कोषको जम्मा रकम मिलेन।',{exact:true}).waitFor();feok(!(await db.doc(payrollRoot+'/fund_evidence/2083-04_tax').get()).exists);
 await pmp.locator('#feAmount').fill('1000');await pmp.locator('#feSave').click();await pmp.locator('#feStatus').getByText('कोष प्रमाण सुरक्षित भयो।',{exact:true}).waitFor();await pmp.locator('#feRecord').getByText('कोष प्रमाण · मस्यौदा',{exact:true}).waitFor();
 await pmp.locator('#feRecord').getByRole('button',{name:'कोष प्रमाण स्वीकृतिका लागि पठाउनुहोस्',exact:true}).click();await pmp.locator('#feRecord').getByText('कोष प्रमाण · पेश गरिएको',{exact:true}).waitFor();
 await php.locator('#feLoad').click();await php.locator('#feFund').selectOption('tax');await php.locator('#feRecord').getByText('कोष प्रमाण · पेश गरिएको',{exact:true}).waitFor();await php.locator('#feRecord').getByRole('button',{name:'कोष प्रमाण स्वीकृत गर्नुहोस्',exact:true}).click();await php.locator('#feStatus').getByText('कोष प्रमाण सुरक्षित भयो।',{exact:true}).waitFor();
 await pab.locator('#feLoad').click();await pab.locator('#feFund').selectOption('tax');await pab.locator('#feRecord').getByText('कोष प्रमाण · स्वीकृत',{exact:true}).waitFor();feok(!(await pab.locator('#feRecord').textContent()).includes('DEMO-TAX-001'));feok(await pab.locator('#feRecord button').count()===0);
 const fEv=(await db.doc(payrollRoot+'/fund_evidence/2083-04_tax').get()).data();feok(fEv.status==='approved');feok(fEv.remittanceAuthorized===false);feok(fEv.snapshot.totalPaisa===100000);feok((await db.doc(payrollYear).get()).data().revision===0);
 console.log('PASS '+fundEvidenceChecks+' fund evidence browser entry, amount match, review and privacy assertions');
 let journalChecks=0;const jcheck=x=>{assert.ok(x);journalChecks++};
 await pmp.locator('#pdMonth').selectOption('2083-04');await pmp.locator('#pdKind').selectOption('journal');await pmp.locator('#pdLoad').click();await pmp.locator('#pdStatus').getByText(/तलब गोश्वारा भौचर मस्यौदा/).waitFor();
 jcheck((await pmp.locator('#pdPreview').textContent()).includes('79,669.80'));jcheck((await pmp.locator('#pdStatus').textContent()).includes('रु. 0.00'));jcheck((await pmp.locator('#pdPreview').textContent()).includes('सरकारी खाता कोड'));jcheck(!(await pmp.locator('#pdPreview').textContent()).includes('00000123'));
 await paceDownload();const jdl=pmp.waitForEvent('download');await pmp.locator('#pdExcel').click();const jf=await jdl;jcheck(jf.suggestedFilename()==='payroll-journal-draft-2083-04.xlsx');jcheck((await readFile(await jf.path())).subarray(0,2).toString()==='PK');
 jcheck((await db.doc(payrollYear).get()).data().revision===0);
 console.log('PASS '+journalChecks+' payroll journal browser preview, settlement totals, privacy and XLSX assertions');
 let cashChecks=0;const cok=x=>{assert.ok(x);cashChecks++};
 await pmp.locator('#pdKind').selectOption('cashbook');await pmp.locator('#pdLoad').click();await pmp.locator('#pdStatus').getByText(/तलब बैंक नगदी किताब मस्यौदा/).waitFor();cok((await pmp.locator('#pdStatus').textContent()).includes('79,669.80'));cok((await pmp.locator('#pdPreview').textContent()).includes('78,669.80'));cok((await pmp.locator('#pdPreview').textContent()).includes('1,000.00'));
 await paceDownload();const cdl=pmp.waitForEvent('download');await pmp.locator('#pdExcel').click();const cf=await cdl;cok(cf.suggestedFilename()==='payroll-bank-draft-2083-04.xlsx');cok((await readFile(await cf.path())).subarray(0,2).toString()==='PK');cok((await db.doc(payrollYear).get()).data().revision===0);
 console.log('PASS '+cashChecks+' payroll cashbook browser preview and XLSX assertions');
 let fiChecks=0;const fiok=x=>{assert.ok(x);fiChecks++};
 fiok(await pab.locator('#fiSettings').isHidden());
 // Open the approver's parent before the nested member settings.
 await php.locator('#payrollDocuments > summary').click();
 for(const pg of [pmp,php]){
  await pg.locator('#fiSettings summary').click();await pg.locator('#fiKind').selectOption('tax');await pg.locator('#fiList').click();
  await pg.locator('#fiStaff option[value="teacher1"]').waitFor({state:'attached'});await pg.locator('#fiStaff').selectOption('teacher1');await pg.locator('#fiRead').click();
  await pg.locator('#fiStatus').getByText('नयाँ सदस्य सेटिङ।',{exact:true}).waitFor();
 }
 await pmp.locator('#fiNumber').fill('012345678');await pmp.locator('#fiEvidence').fill('Synthetic PAN evidence');await pmp.locator('#fiSave').click();
 await pmp.locator('#fiStatus').getByText(/अवस्था: draft/).waitFor();fiok(await pmp.locator('#fiApprove').isDisabled());
 await pmp.locator('#fiSubmit').click();await pmp.locator('#fiStatus').getByText(/अवस्था: submitted/).waitFor();
 await php.locator('#fiRead').click();await php.locator('#fiStatus').getByText(/अवस्था: submitted/).waitFor();fiok(await php.locator('#fiNumber').inputValue()==='012345678');
 await php.locator('#fiApprove').click();await php.locator('#fiStatus').getByText(/अवस्था: approved/).waitFor();fiok(await php.locator('#fiNumber').inputValue()==='');
 await pmp.locator('#pdKind').selectOption('fundIndividual');await pmp.locator('#pdFund').selectOption('tax');await pmp.locator('#pdLoad').click();
 await pmp.locator('#pdStatus').getByText(/1\/1 सदस्य नम्बर/).waitFor();fiok((await pmp.locator('#pdPreview').textContent()).includes('012345678'));fiok((await pmp.locator('#pdStatus').textContent()).includes('प्रत्यक्ष Import प्रमाणित छैन'));
 await paceDownload();const fidl=pmp.waitForEvent('download');await pmp.locator('#pdExcel').click();const fif=await fidl;fiok(fif.suggestedFilename()==='entry-draft-tax-2083-04.xlsx');fiok((await readFile(await fif.path())).subarray(0,2).toString()==='PK');
 await pab.locator('#pdKind').selectOption('fundIndividual');await pab.locator('#pdFund').selectOption('tax');await pab.locator('#pdLoad').click();
 await pab.locator('#pdStatus').getByText(/Online Entry मस्यौदा/).waitFor();fiok(!(await pab.locator('#pdPreview').textContent()).includes('012345678'));
 fiok((await db.collection(payrollRoot+'/fund_identifier_audit').get()).size===3);fiok((await db.doc(payrollYear).get()).data().revision===0);
 console.log('PASS '+fiChecks+' fund identifiers browser review, separate export and auditor privacy assertions');

 // Real authenticated endpoint first: this fixture has tax but no EPF members.
 let epfChecks=0;const epok=x=>{assert.ok(x);epfChecks++};
 await pmp.locator('#pdKind').selectOption('epfFatwari');await pmp.locator('#pdLoad').click();
 await pmp.locator('#pdStatus').getByText(/कर्मचारी वा प्रमाणित PF नम्बर बाँकी/).waitFor();epok(await pmp.locator('#pdEpf').isDisabled());
 await pab.locator('#pdKind').selectOption('epfFatwari');await pab.locator('#pdLoad').click();
 await pab.locator('#pdStatus').getByText(/कागजात बनाउन अनुमति/).waitFor();epok(await pab.locator('#pdEpf').isDisabled());
 // Isolated browser response fixture for populated EPF data. The separate
 // authenticated bounded emulator tests cover actual payroll/fund data reads.
 let epfRevision=7,epfReads=0;
 const epfPath=origin+FINANCE_IDENTIFIED_FUND_ROUTE;
 const epfStub=async route=>{
  const q=route.request().postDataJSON();assert.equal(q.schoolId,other);assert.equal(q.fiscalYear,fy);assert.equal(q.month,'2083-04');assert.equal(q.fundId,'epf');epfReads++;
  const report={fundId:'epf',filename:'entry-draft-epf-2083-04.xlsx',participantCount:1,identifierCount:1,missingIdentifierCount:0,employeePaisa:100025,employerPaisa:100025,totalPaisa:200050,officialImportVerified:false,uploadReady:false,postingAuthorized:false,paymentAuthorized:false,rows:[[1,'Teacher','Synthetic A','1234567',1000.25,1000.25,2000.50]]};
  await route.fulfill({contentType:'application/json',body:JSON.stringify({format:'smss-identified-fund-sheet-v1',schoolId:other,fiscalYear:fy,month:'2083-04',monthName:'श्रावण',role:'accountant',schoolName:'Synthetic School',schoolAddress:'Synthetic Address',revision:epfRevision,complete:true,emulatorOnly:true,postingAuthorized:false,paymentAuthorized:false,report,readiness:{templateStructureVerified:true,officialImportVerified:false,uploadReady:false}})});
 };
 await pmp.route(epfPath,epfStub);
 await pmp.locator('#pdLoad').click();await pmp.locator('#pdStatus').getByText(/कार्यालय कोड, मिति र प्रमाणित रकम/).waitFor();
 await pmp.locator('#epfOffice').fill('1234567');await pmp.locator('#epfDate').fill('2083-04-30');await pmp.locator('#epfAmount').fill('1');
 await pmp.locator('#pdLoad').click();await pmp.locator('#pdStatus').getByText(/कागजात बनाउन अनुमति/).waitFor();epok(await pmp.locator('#pdEpf').isDisabled());
 await pmp.locator('#epfAmount').fill('2000.50');await pmp.locator('#pdLoad').click();await pmp.locator('#pdStatus').getByText(/EPF Fatwari रुजु मस्यौदा/).waitFor();
 epok((await pmp.locator('#pdPreview').textContent()).includes('1234567'));epok(await pmp.locator('#pdExcel').isDisabled());
 await paceDownload();const edl=pmp.waitForEvent('download');await pmp.locator('#pdEpf').click();const ef=await edl;epok(ef.suggestedFilename()==='epf-fatwari-review-2083-04.xls');epok((await readFile(await ef.path())).subarray(0,8).toString('hex')==='d0cf11e0a1b11ae1');
 epfRevision++;await pmp.locator('#pdEpf').click();await pmp.locator('#pdStatus').getByText(/कागजात बनाउन अनुमति/).waitFor();epok(await pmp.locator('#pdEpf').isDisabled());
 await pmp.locator('#pdLoad').click();await pmp.locator('#pdStatus').getByText(/EPF Fatwari रुजु मस्यौदा/).waitFor();
 await pmp.locator('#epfDate').fill('');epok(await pmp.locator('#pdEpf').isDisabled());epok(epfReads>=6);await pmp.unroute(epfPath,epfStub);
 epok((await db.doc(payrollYear).get()).data().revision===0);
 console.log('PASS '+epfChecks+' EPF Fatwari browser review assertions (populated response fixture; real empty/role denial)');
 let ssfChecks=0;const ssok=x=>{assert.ok(x);ssfChecks++};
 await pmp.locator('#pdKind').selectOption('ssfCollection');await pmp.locator('#pdLoad').click();
 await pmp.locator('#pdStatus').getByText(/कर्मचारी वा प्रमाणित SSFID बाँकी/).waitFor();ssok(await pmp.locator('#pdExcel').isDisabled());
 await pab.locator('#pdKind').selectOption('ssfCollection');await pab.locator('#pdLoad').click();
 await pab.locator('#pdStatus').getByText(/कागजात बनाउन अनुमति/).waitFor();ssok(await pab.locator('#pdExcel').isDisabled());
 let ssfRev=8,ssfReads=0;
 const ssfStub=async route=>{
  const q=route.request().postDataJSON();assert.equal(q.schoolId,other);assert.equal(q.fiscalYear,fy);assert.equal(q.month,'2083-04');assert.equal(q.fundId,'ssf');ssfReads++;
  const report={fundId:'ssf',filename:'entry-draft-ssf-2083-04.xlsx',participantCount:1,identifierCount:1,missingIdentifierCount:0,employeePaisa:330000,employerPaisa:600000,totalPaisa:930000,officialImportVerified:false,uploadReady:false,postingAuthorized:false,paymentAuthorized:false,rows:[['000123456789','Synthetic A',30000,3300,6000,9300]]};
  await route.fulfill({contentType:'application/json',body:JSON.stringify({format:'smss-identified-fund-sheet-v1',schoolId:other,fiscalYear:fy,month:'2083-04',monthName:'श्रावण',role:'accountant',schoolName:'Synthetic School',schoolAddress:'Synthetic Address',revision:ssfRev,complete:true,emulatorOnly:true,postingAuthorized:false,paymentAuthorized:false,report,readiness:{collectionManualVerified:true,collectionImportTemplateVerified:false,officialImportVerified:false,uploadReady:false}})});
 };
 await pmp.route(epfPath,ssfStub);await pmp.locator('#pdLoad').click();await pmp.locator('#pdStatus').getByText(/SOSYS बाट रकम भरेर/).waitFor();
 ssok((await pmp.locator('#ssfRows').textContent()).includes('000123456789'));
 await pmp.locator('#ssfRows [data-field=basic]').fill('30000');await pmp.locator('#ssfRows [data-field=contribution]').fill('9299.99');await pmp.locator('#ssfGrand').fill('9299.99');await pmp.locator('#ssfReference').fill('Synthetic portal evidence');
 await pmp.locator('#pdLoad').click();await pmp.locator('#pdStatus').getByText(/फरक वा छुट्टै रुजु आवश्यक/).waitFor();
 ssok((await pmp.locator('#pdPreview').textContent()).includes('-0.01'));
 await pmp.locator('#ssfRows [data-field=contribution]').fill('9300');ssok(await pmp.locator('#pdExcel').isDisabled());await pmp.locator('#ssfGrand').fill('9300');
 await pmp.locator('#pdLoad').click();await pmp.locator('#pdStatus').getByText(/हिसाब मिल्यो/).waitFor();
 await paceDownload();const sdl=pmp.waitForEvent('download');await pmp.locator('#pdExcel').click();const sf=await sdl;ssok(sf.suggestedFilename()==='ssf-collection-review-2083-04.xlsx');ssok((await readFile(await sf.path())).subarray(0,2).toString()==='PK');
 await pmp.locator('#ssfPenalty').fill('50');await pmp.locator('#ssfArrears').fill('100');await pmp.locator('#ssfGrand').fill('9450');await pmp.locator('#pdLoad').click();await pmp.locator('#pdStatus').getByText(/फरक वा छुट्टै रुजु आवश्यक/).waitFor();ssok((await pmp.locator('#pdPreview').textContent()).includes('जरिवाना रु. 50'));
 ssfRev++;await pmp.locator('#pdExcel').click();await pmp.locator('#pdStatus').getByText(/कागजात बनाउन अनुमति/).waitFor();ssok(await pmp.locator('#pdExcel').isDisabled());ssok(await pmp.locator('#ssfRows article').count()===0);
 ssok(ssfReads>=6);await pmp.unroute(epfPath,ssfStub);ssok((await db.doc(payrollYear).get()).data().revision===0);
 console.log('PASS '+ssfChecks+' SSF Collection browser review assertions (populated response fixture; real empty/role denial)');
 let insChecks=0;const insok=x=>{assert.ok(x);insChecks++};
 await pmp.locator('#pdKind').selectOption('insuranceFatwari');await pmp.locator('#pdLoad').click();
 await pmp.locator('#pdStatus').getByText(/कर्मचारी वा प्रमाणित बीमा नम्बर बाँकी/).waitFor();insok(await pmp.locator('#pdExcel').isDisabled());
 await pab.locator('#pdKind').selectOption('insuranceFatwari');await pab.locator('#pdLoad').click();
 await pab.locator('#pdStatus').getByText(/कागजात बनाउन अनुमति/).waitFor();insok(await pab.locator('#pdExcel').isDisabled());
 let insRev=9,insReads=0;
 const insStub=async route=>{
  const q=route.request().postDataJSON();assert.equal(q.schoolId,other);assert.equal(q.fiscalYear,fy);assert.equal(q.month,'2083-04');assert.equal(q.fundId,'teacherInsurance');insReads++;
  const report={fundId:'teacherInsurance',filename:'entry-draft-teacherInsurance-2083-04.xlsx',participantCount:1,identifierCount:1,missingIdentifierCount:0,employeePaisa:55000,employerPaisa:40000,totalPaisa:95000,officialImportVerified:false,uploadReady:false,postingAuthorized:false,paymentAuthorized:false,rows:[[1,'Teacher','Synthetic A','000001',550,400,950]]};
  await route.fulfill({contentType:'application/json',body:JSON.stringify({format:'smss-identified-fund-sheet-v1',schoolId:other,fiscalYear:fy,month:'2083-04',monthName:'श्रावण',role:'accountant',schoolName:'Synthetic School',schoolAddress:'Synthetic Address',revision:insRev,complete:true,emulatorOnly:true,postingAuthorized:false,paymentAuthorized:false,report})});
 };
 await pmp.route(epfPath,insStub);await pmp.locator('#pdLoad').click();await pmp.locator('#pdStatus').getByText(/बीमा विवरण प्रमाणबाट/).waitFor();
 insok((await pmp.locator('#insRows').textContent()).includes('000001'));
 for(const [key,value] of Object.entries({insOfficeCode:'0012',insPhone:'0000000000',insFormDate:'2083-05-02',insDepositDate:'2083-05-01',insBank:'Synthetic Bank',insAmount:'949.99',insReference:'Synthetic voucher'}))await pmp.locator('#'+key).fill(value);
 for(const [key,value] of Object.entries({roll:'000101',regular:'400',additional:'150',code:'0012'}))await pmp.locator('#insRows [data-field='+key+']').fill(value);
 await pmp.locator('#insRows [data-field=membership]').selectOption('transfer');
 await pmp.locator('#pdLoad').click();await pmp.locator('#pdStatus').getByText(/कागजात बनाउन अनुमति/).waitFor();insok(await pmp.locator('#pdExcel').isDisabled());
 await pmp.locator('#insAmount').fill('950');await pmp.locator('#pdLoad').click();await pmp.locator('#pdStatus').getByText(/कागजात बनाउन अनुमति/).waitFor();
 await pmp.locator('#insRows [data-field=remarks]').fill('Synthetic transfer evidence');
 await pmp.locator('#pdLoad').click();await pmp.locator('#pdStatus').getByText(/बीमा फाँटवारी रुजु मस्यौदा/).waitFor();
 insok((await pmp.locator('#pdPreview').textContent()).includes('000101'));insok((await pmp.locator('#pdPreview').textContent()).includes('950.00'));
 await paceDownload();const insDl=pmp.waitForEvent('download');await pmp.locator('#pdExcel').click();const insFile=await insDl;insok(insFile.suggestedFilename()==='teacher-insurance-fatwari-review-2083-04.xlsx');insok((await readFile(await insFile.path())).subarray(0,2).toString()==='PK');
 insRev++;await pmp.locator('#pdExcel').click();await pmp.locator('#pdStatus').getByText(/कागजात बनाउन अनुमति/).waitFor();insok(await pmp.locator('#pdExcel').isDisabled());insok(await pmp.locator('#insRows article').count()===0);
 insok(insReads>=6);await pmp.unroute(epfPath,insStub);insok((await db.doc(payrollYear).get()).data().revision===0);
 console.log('PASS '+insChecks+' insurance Annex 2 browser review assertions (populated response fixture; real empty/role denial)');
 let kbbChecks=0;const kbok=x=>{assert.ok(x);kbbChecks++};
 await pmp.locator('#pdKind').selectOption('savingsFatwari');await pmp.locator('#pdLoad').click();
 await pmp.locator('#pdStatus').getByText(/कर्मचारी वा प्रमाणित सदस्य नम्बर बाँकी/).waitFor();kbok(await pmp.locator('#pdExcel').isDisabled());
 await pab.locator('#pdKind').selectOption('savingsFatwari');await pab.locator('#pdLoad').click();
 await pab.locator('#pdStatus').getByText(/कागजात बनाउन अनुमति/).waitFor();kbok(await pab.locator('#pdExcel').isDisabled());
 let kbbRev=10,kbbReads=0;
 const kbbStub=async route=>{
  const q=route.request().postDataJSON();assert.equal(q.schoolId,other);assert.equal(q.fiscalYear,fy);assert.equal(q.month,'2083-04');assert.equal(q.fundId,'savingsGrowth');kbbReads++;
  const report={fundId:'savingsGrowth',filename:'entry-draft-savingsGrowth-2083-04.xlsx',participantCount:1,identifierCount:1,missingIdentifierCount:0,employeePaisa:100050,employerPaisa:0,totalPaisa:100050,officialImportVerified:false,uploadReady:false,postingAuthorized:false,paymentAuthorized:false,rows:[[1,'Teacher','Synthetic A','001KBB0001',1000.50,0,1000.50]]};
  await route.fulfill({contentType:'application/json',body:JSON.stringify({format:'smss-identified-fund-sheet-v1',schoolId:other,fiscalYear:fy,month:'2083-04',monthName:'श्रावण',role:'accountant',schoolName:'Synthetic School',schoolAddress:'Synthetic Address',revision:kbbRev,complete:true,emulatorOnly:true,postingAuthorized:false,paymentAuthorized:false,report})});
 };
 await pmp.route(epfPath,kbbStub);await pmp.locator('#pdLoad').click();await pmp.locator('#pdStatus').getByText(/बचत वृद्धि मञ्जुरी प्रमाण भरेर/).waitFor();
 kbok((await pmp.locator('#kbbRows').textContent()).includes('001KBB0001'));kbok(await pmp.locator('#kbbDeposit').isHidden());
 await pmp.locator('#kbbOffice').fill('0012');await pmp.locator('#kbbRows [data-field=consent]').fill('1000.49');await pmp.locator('#kbbRows [data-field=reference]').fill('Synthetic consent');await pmp.locator('#kbbRows [data-field=membership]').selectOption('existing');
 await pmp.locator('#pdLoad').click();await pmp.locator('#pdStatus').getByText(/कागजात बनाउन अनुमति/).waitFor();kbok(await pmp.locator('#pdExcel').isDisabled());
 await pmp.locator('#kbbRows [data-field=consent]').fill('1000.50');await pmp.locator('#pdLoad').click();await pmp.locator('#pdStatus').getByText(/बचत वृद्धि प्रविष्टि तयारी मस्यौदा/).waitFor();
 await paceDownload();const kdl=pmp.waitForEvent('download');await pmp.locator('#pdExcel').click();const kf=await kdl;kbok(kf.suggestedFilename()==='savings-growth-entry-review-2083-04.xlsx');kbok((await readFile(await kf.path())).subarray(0,2).toString()==='PK');
 await pmp.locator('#kbbStage').selectOption('deposit');kbok(await pmp.locator('#pdExcel').isDisabled());kbok(await pmp.locator('#kbbDeposit').isVisible());
 for(const [key,value] of Object.entries({kbbEntry:'000123',kbbDate:'2083-05-01',kbbVoucher:'Synthetic voucher',kbbAmount:'1000.50'}))await pmp.locator('#'+key).fill(value);
 await pmp.locator('#kbbMethod').selectOption('SUTRA');await pmp.locator('#pdLoad').click();await pmp.locator('#pdStatus').getByText(/बचत वृद्धि दाखिला रुजु मस्यौदा/).waitFor();
 kbok((await pmp.locator('#pdPreview').textContent()).includes('000123'));
 await paceDownload();const kd=pmp.waitForEvent('download');await pmp.locator('#pdExcel').click();const kdf=await kd;kbok(kdf.suggestedFilename()==='savings-growth-deposit-review-2083-04.xlsx');
 kbbRev++;await pmp.locator('#pdExcel').click();await pmp.locator('#pdStatus').getByText(/कागजात बनाउन अनुमति/).waitFor();kbok(await pmp.locator('#pdExcel').isDisabled());kbok(await pmp.locator('#kbbRows article').count()===0);kbok(await pmp.locator('#kbbEntry').inputValue()==='');
 kbok(kbbReads>=7);await pmp.unroute(epfPath,kbbStub);kbok((await db.doc(payrollYear).get()).data().revision===0);
 console.log('PASS '+kbbChecks+' KBB entry/deposit browser review assertions (populated response fixture; real empty/role denial)');
 let citChecks=0;const ctok=x=>{assert.ok(x);citChecks++};
 await pmp.locator('#pdKind').selectOption('citPensionReview');await pmp.locator('#pdLoad').click();
 await pmp.locator('#pdStatus').getByText(/कर्मचारी वा प्रमाणित सदस्य नम्बर बाँकी/).waitFor();ctok(await pmp.locator('#pdExcel').isDisabled());
 await pab.locator('#pdKind').selectOption('citPensionReview');await pab.locator('#pdLoad').click();
 await pab.locator('#pdStatus').getByText(/कागजात बनाउन अनुमति/).waitFor();ctok(await pab.locator('#pdExcel').isDisabled());
 let citRev=11,citReads=0;
 const citStub=async route=>{
  const q=route.request().postDataJSON();assert.equal(q.schoolId,other);assert.equal(q.fiscalYear,fy);assert.equal(q.month,'2083-04');assert.equal(q.fundId,'citPension');citReads++;
  const report={fundId:'citPension',filename:'entry-draft-citPension-2083-04.xlsx',participantCount:1,identifierCount:1,missingIdentifierCount:0,employeePaisa:100000,employerPaisa:25000,totalPaisa:125000,officialImportVerified:false,uploadReady:false,postingAuthorized:false,paymentAuthorized:false,rows:[[1,'Teacher','Synthetic A','000001',1000,250,1250]]};
  await route.fulfill({contentType:'application/json',body:JSON.stringify({format:'smss-identified-fund-sheet-v1',schoolId:other,fiscalYear:fy,month:'2083-04',monthName:'श्रावण',role:'accountant',schoolName:'Synthetic School',schoolAddress:'Synthetic Address',revision:citRev,complete:true,emulatorOnly:true,postingAuthorized:false,paymentAuthorized:false,report})});
 };
 await pmp.route(epfPath,citStub);await pmp.locator('#pdLoad').click();await pmp.locator('#pdStatus').getByText(/नागरिक पेन्सन योगदान अवधि/).waitFor();
 ctok((await pmp.locator('#citRows').textContent()).includes('000001'));ctok(await pmp.locator('#citDeposit').isHidden());
 await pmp.locator('#citRows [data-field=frequency]').selectOption('quarterly');
 for(const [key,value] of Object.entries({from:'2083-04',to:'2083-05',consent:'1000',reference:'Synthetic consent',employer:'Synthetic employer authority'}))await pmp.locator('#citRows [data-field='+key+']').fill(value);
 await pmp.locator('#pdLoad').click();await pmp.locator('#pdStatus').getByText(/कागजात बनाउन अनुमति/).waitFor();ctok(await pmp.locator('#pdExcel').isDisabled());
 await pmp.locator('#citRows [data-field=to]').fill('2083-06');await pmp.locator('#citRows [data-field=employer]').fill('');
 await pmp.locator('#pdLoad').click();await pmp.locator('#pdStatus').getByText(/कागजात बनाउन अनुमति/).waitFor();ctok(await pmp.locator('#pdExcel').isDisabled());
 await pmp.locator('#citRows [data-field=employer]').fill('Synthetic employer authority');await pmp.locator('#pdLoad').click();await pmp.locator('#pdStatus').getByText(/नागरिक पेन्सन प्रविष्टि तयारी मस्यौदा/).waitFor();
 await paceDownload();const ctdl=pmp.waitForEvent('download');await pmp.locator('#pdExcel').click();const ctf=await ctdl;ctok(ctf.suggestedFilename()==='cit-pension-entry-review-2083-04.xlsx');ctok((await readFile(await ctf.path())).subarray(0,2).toString()==='PK');
 await pmp.locator('#citStage').selectOption('deposit');ctok(await pmp.locator('#pdExcel').isDisabled());ctok(await pmp.locator('#citDeposit').isVisible());
 for(const [key,value] of Object.entries({citDate:'2083-05-01',citAmount:'1250',citReference:'Synthetic pension receipt'}))await pmp.locator('#'+key).fill(value);
 await pmp.locator('#pdLoad').click();await pmp.locator('#pdStatus').getByText(/नागरिक पेन्सन दाखिला रुजु मस्यौदा/).waitFor();
 ctok((await pmp.locator('#pdPreview').textContent()).includes('Synthetic pension receipt'));
 await paceDownload();const ctd=pmp.waitForEvent('download');await pmp.locator('#pdExcel').click();const ctdf=await ctd;ctok(ctdf.suggestedFilename()==='cit-pension-deposit-review-2083-04.xlsx');
 citRev++;await pmp.locator('#pdExcel').click();await pmp.locator('#pdStatus').getByText(/कागजात बनाउन अनुमति/).waitFor();ctok(await pmp.locator('#pdExcel').isDisabled());ctok(await pmp.locator('#citRows article').count()===0);ctok(await pmp.locator('#citReference').inputValue()==='');
 ctok(citReads>=8);await pmp.unroute(epfPath,citStub);ctok((await db.doc(payrollYear).get()).data().revision===0);
 console.log('PASS '+citChecks+' citizen pension entry/deposit browser assertions (populated response fixture; real empty/role denial)');





 let irdChecks=0;const irdo=x=>{assert.ok(x);irdChecks++};
 await pmp.locator('#pdKind').selectOption('irdReview');await pmp.locator('#pdLoad').click();
 await pmp.locator('#pdStatus').getByText(/भुक्तानी विवरण भरेर/).waitFor();
 irdo(await pmp.locator('#irdRows article').count()===1);irdo(await pmp.locator('#pdExcel').isDisabled());
 const ir=pmp.locator('#irdRows article').first();irdo((await ir.textContent()).includes('PAN स्वीकृत'));
 await ir.locator('[data-field=date]').fill('2083-04-30');await ir.locator('[data-field=payment]').fill('1');await ir.locator('[data-field=type]').fill('Synthetic TDS type');await ir.locator('[data-field=reference]').fill('Synthetic payroll payment');
 await pmp.locator('#pdLoad').click();await pmp.locator('#pdStatus').getByText(/कागजात बनाउन अनुमति/).waitFor();irdo(await pmp.locator('#pdExcel').isDisabled());
 await ir.locator('[data-field=payment]').fill(String(monthlyRegister.row.grossPaisa/100));await pmp.locator('#pdLoad').click();await pmp.locator('#pdStatus').getByText(/IRD रुजु मस्यौदा/).waitFor();
 irdo((await pmp.locator('#pdPreview').textContent()).includes('012345678'));irdo((await pmp.locator('#pdStatus').textContent()).includes('1,000.00'));
 await paceDownload();const idl=pmp.waitForEvent('download');await pmp.locator('#pdExcel').click();const ifile=await idl;irdo(ifile.suggestedFilename()==='ird-review-draft-2083-04.xlsx');irdo((await readFile(await ifile.path())).subarray(0,2).toString()==='PK');
 await paceDownload();const ldl=pmp.waitForEvent('download');await pmp.locator('#pdLegacy').click();const lf=await ldl;irdo(lf.suggestedFilename()==='ird-review-draft-2083-04.xls');irdo((await readFile(await lf.path())).subarray(0,8).toString('hex')==='d0cf11e0a1b11ae1');

 let historicChecks=0;const hiok=x=>{assert.ok(x);historicChecks++};
 await pmp.locator('#irdHistoricalSettings summary').click();
 hiok(await pmp.locator('#pdHistorical').isDisabled());
 await pmp.locator('#irdWithholder').fill('999999999');await pmp.locator('#irdCodeEvidence').fill('Synthetic code evidence');
 await pmp.locator('#irdHistoricalPreview').click();await pmp.locator('#pdStatus').getByText(/कागजात बनाउन अनुमति/).waitFor();hiok(await pmp.locator('#pdHistorical').isDisabled());
 await ir.locator('[data-field=type]').fill('33');await pmp.locator('#pdLoad').click();await pmp.locator('#pdStatus').getByText(/IRD रुजु मस्यौदा/).waitFor();
 await pmp.locator('#irdWithholder').fill('012345678');await pmp.locator('#irdHistoricalPreview').click();await pmp.locator('#pdStatus').getByText(/कागजात बनाउन अनुमति/).waitFor();hiok(await pmp.locator('#pdHistorical').isDisabled());
 await pmp.locator('#irdWithholder').fill('999999999');await pmp.locator('#pdLoad').click();await pmp.locator('#pdStatus').getByText(/IRD रुजु मस्यौदा/).waitFor();
 await pmp.locator('#irdHistoricalPreview').click();await pmp.locator('#irdHistoricalStatus').getByText(/सात स्तम्भ रुजु मस्यौदा/).waitFor();
 hiok(await pmp.locator('#irdHistoricalTable th').count()===7);hiok((await pmp.locator('#irdHistoricalTable').textContent()).includes('012345678'));hiok(!await pmp.locator('#pdHistorical').isDisabled());
 await paceDownload();const hdl=pmp.waitForEvent('download');await pmp.locator('#pdHistorical').click();const hf=await hdl;hiok(hf.suggestedFilename()==='ird-historical-layout-REVIEW-ONLY-2083-04.xls');hiok((await readFile(await hf.path())).subarray(0,8).toString('hex')==='d0cf11e0a1b11ae1');
 await pmp.locator('#irdCodeEvidence').fill('');hiok(await pmp.locator('#pdHistorical').isDisabled());hiok(await pmp.locator('#irdHistoricalTable th').count()===0);hiok(!await pmp.locator('#pdLegacy').isDisabled());
 console.log('PASS '+historicChecks+' historical IRD seven-column browser review, PAN, evidence, XLS and invalidation assertions');
 await ir.locator('[data-field=type]').fill('');irdo(await pmp.locator('#pdExcel').isDisabled());irdo(await pmp.locator('#pdLegacy').isDisabled());
 await pab.locator('#pdKind').selectOption('irdReview');await pab.locator('#pdLoad').click();await pab.locator('#pdStatus').getByText(/कागजात बनाउन अनुमति/).waitFor();irdo(await pab.locator('#irdRows article').count()===0);irdo(await pab.locator('#pdExcel').isDisabled());
 irdo((await db.doc(payrollYear).get()).data().revision===0);
 console.log('PASS '+irdChecks+' IRD review input, validation, Excel and auditor privacy assertions');
 let ledgerChecks=0;const lgo=x=>{assert.ok(x);ledgerChecks++};
 // The first synthetic chart intentionally lacks expense/liability accounts.
 await pmp.locator('#pdKind').selectOption('ledgerProjection');await pmp.locator('#pdLoad').click();
 await pmp.locator('#pdStatus').getByText(/आवश्यक खाता छैन/).waitFor();lgo(await pmp.locator('#pdExcel').isDisabled());
 // Replace only the untouched synthetic fixture, never a real ledger.
 const lgScope={schoolId:other,fiscalYear:fy};
 const lgAccounts=[['bank','बैंक','bank'],['grant','अनुदान','income'],['salary','तलब खर्च','expense'],['tax','कर दायित्व','liability'],['capital','सुरु मौज्दात','equity']].map(([id,name,type])=>({schoolId:other,id,name,type,active:true}));
 const lgYear=initializeBoundedYear({...lgScope,asOf:'2083-04-30',accounts:lgAccounts,opening:[{...lgScope,accountId:'bank',debitPaisa:10000000,creditPaisa:0},{...lgScope,accountId:'capital',debitPaisa:0,creditPaisa:10000000}],budgets:[{...lgScope,accountId:'salary',approvedPaisa:10000000}]});
 await db.doc(payrollYear).set(lgYear);
 await pmp.locator('#ledgerReload').click();await pmp.locator('#pdStatus').getByText(/खाता छनोट गरी/).waitFor();
 await pmp.locator('#ledgerMapping select[data-role="bank-clearing"]').selectOption('bank');
 await pmp.locator('#ledgerMapping select[data-role="salary-expense"]').selectOption('salary');
 await pmp.locator('#ledgerMapping select[data-role="deduction-payable:tax"]').selectOption('tax');
 await pmp.locator('#pdLoad').click();await pmp.locator('#pdStatus').getByText(/तलबसहित लेखा मस्यौदा/).waitFor();
 lgo((await pmp.locator('#pdStatus').textContent()).includes('79,669.80'));lgo((await pmp.locator('#pdStatus').textContent()).includes('कट्टी बाँकी रु. 0.00'));
 await pmp.locator('#ledgerReport').selectOption('budget');lgo(await pmp.locator('#pdExcel').isDisabled());await pmp.locator('#pdLoad').click();
 await pmp.locator('#pdPreview').getByText('बजेट खाता — तलबसहित',{exact:true}).waitFor();lgo((await pmp.locator('#pdPreview').textContent()).includes('20,330.20'));
 await paceDownload();const lgdl=pmp.waitForEvent('download');await pmp.locator('#pdExcel').click();const lgf=await lgdl;lgo(lgf.suggestedFilename()==='payroll-Budget-2083-84-2083-04.xlsx');lgo((await readFile(await lgf.path())).subarray(0,2).toString()==='PK');
 lgo(JSON.stringify((await db.doc(payrollYear).get()).data())===JSON.stringify(lgYear)||JSON.stringify((await db.doc(payrollYear).get()).data().totals)===JSON.stringify(lgYear.totals));
 lgo((await db.doc(payrollYear).get()).data().revision===0);
 console.log('PASS '+ledgerChecks+' payroll ledger mapping, missing accounts, budget, XLSX and no-posting browser assertions');
 let ytdChecks=0;const yt=x=>{assert.ok(x);ytdChecks++};
 await pmp.locator('#ledgerPeriod').selectOption('through');yt(await pmp.locator('#pdExcel').isDisabled());
 await pmp.locator('#pdLoad').click();await pmp.locator('#pdStatus').getByText(/खाता छनोट गरी/).waitFor();
 await pmp.locator('#ledgerMapping select[data-role="bank-clearing"]').selectOption('bank');
 await pmp.locator('#ledgerMapping select[data-role="salary-expense"]').selectOption('salary');
 await pmp.locator('#ledgerMapping select[data-role="deduction-payable:tax"]').selectOption('tax');
 await pmp.locator('#pdLoad').click();await pmp.locator('#pdStatus').getByText(/तलबसहित लेखा मस्यौदा/).waitFor();
 yt((await pmp.locator('#pdStatus').textContent()).includes('1 महिना'));yt((await pmp.locator('#pdPreview').textContent()).includes('साउनदेखि'));
 await paceDownload();const ydl=pmp.waitForEvent('download');await pmp.locator('#pdExcel').click();const yf=await ydl;yt(yf.suggestedFilename()==='payroll-Budget-2083-84-through-2083-04.xlsx');yt((await readFile(await yf.path())).subarray(0,2).toString()==='PK');yt((await pmp.locator('#pdPreview').textContent()).includes('लेखा मितिसम्म सबै तलब स्रोत समावेश छन्।'));
 // The next month falls beyond the cutoff; no partial data may masquerade as an annual report.
 await pmp.locator('#pdMonth').selectOption('2083-05');await pmp.locator('#pdLoad').click();
 await pmp.locator('#pdStatus').getByText(/कागजात बनाउन अनुमति/).waitFor();yt(await pmp.locator('#pdExcel').isDisabled());
 // Even with the cutoff extended, May has no complete approved payroll.
 await db.doc(payrollYear).update({asOf:'2083-05-30'});
 await pmp.locator('#ledgerReload').click();await pmp.locator('#pdStatus').getByText(/कागजात बनाउन अनुमति/).waitFor();
 yt(await pmp.locator('#pdExcel').isDisabled());yt((await db.doc(payrollYear).get()).data().revision===0);
 yt(JSON.stringify((await db.doc(payrollYear).get()).data().totals)===JSON.stringify(lgYear.totals));
 console.log('PASS '+ytdChecks+' fiscal year-to-date payroll UI and incomplete-month denial assertions');










 for(const item of [pm,ph,auditProfile]){psok(item.errors.length===0);psok(await item.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await item.context.close();}
 console.log('PASS '+psChecks+' salary settings browser setup, conditional fields and independent approval assertions');




}finally{await browser?.close();if(server)await new Promise(resolve=>server.close(resolve));await env?.cleanup();await db.terminate();await deleteApp(app);await rm(temp,{recursive:true,force:true});}
