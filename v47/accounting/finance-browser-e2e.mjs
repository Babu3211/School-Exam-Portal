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
try{
 const base=await readFile('v47/firestore.rules','utf8'),fragment=await readFile('v47/accounting/finance-access-rules.fragment','utf8');
 env=await initializeTestEnvironment({projectId,firestore:{host:'127.0.0.1',port:8081,rules:base.replace('    match /schools/{sid} {','    match /schools/{sid} {\n'+fragment)}});
 for(const schoolId of [sid,other])await db.doc('schools/'+schoolId).set({id:schoolId,iemisCode:schoolId,name:'Synthetic School',active:true});
 for(const [uid,role,collection] of [['browser-admin','school_admin','members'],['browser-teacher','teacher','members'],['browser-maker','accountant','accounting_members']]){
  await auth.createUser({uid,email:uid+'@example.test',password});
  await db.doc('schools/'+sid+'/'+collection+'/'+uid).set({uid,schoolId:sid,role,active:true});
 }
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
 const fixture='export const V47_FIREBASE_CONFIG=Object.freeze('+JSON.stringify({apiKey:'fake-api-key',authDomain:projectId+'.firebaseapp.com',projectId,appId:'1:123:web:synthetic'})+');';
 server=createServer(async(req,res)=>{
  try{
   const path=(req.url??'').split('?')[0].slice(1);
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
 const route=origin+'/accounting/dashboard-preview.html?schoolId='+sid;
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
 const nav=key=>page.locator('#nav button[data-key="'+key+'"]').click();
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
 await nav('reports');await page.locator('#reportBasis').selectOption('approved');for(const report of ['voucher','cash','ledger','budget','advance','deposit','trial','incomeExpense','advanceLedger','depositLedger']){
  await page.locator('#reportChoice').selectOption(report);await fits();
  const dl=page.waitForEvent('download');await page.locator('#excelReport').click();const file=await dl;ok(file.suggestedFilename().endsWith('.xlsx'));ok((await readFile(await file.path())).subarray(0,2).toString()==='PK');
 }
 await nav('dashboard');await page.locator('#quickBank').click();ok((await page.locator('#bankBook').textContent()).includes('5,000.00'));await page.locator('#bankStatement').fill('5000');await page.locator('#bankCalculate').click();ok((await page.locator('#bankResult').textContent()).includes('गणितीय हिसाब मिल्यो'));
 await nav('dashboard');await page.locator('#quickImport').click();
 const row=['2083/84','2083-04-10','आम्दानी','बैंक','सरकारी अनुदान','250','browser-2','नमुना Excel'];
 const workbook=excelWorkbook([...IMPORT_HEADERS],[row],{sheetName:'Accounting Import'});
 await page.locator('#importFile').setInputFiles({name:'sample.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(await workbook.arrayBuffer())});await page.locator('#importCheck').click();await page.locator('#importApply:enabled').waitFor();await page.locator('#importApply').click();ok((await page.locator('#importMessage').textContent()).includes('मस्यौदामा थपिए'));
 await nav('dashboard');await page.locator('#demoTools summary').click();await page.locator('#sample').click();ok((await page.locator('#tiles').textContent()).includes('5,00,000.00'));
 await nav('reports');await page.locator('#reportBasis').selectOption('all');for(const report of ['voucher','cash','ledger','budget','advance','deposit','trial','incomeExpense','advanceLedger','depositLedger']){await page.locator('#reportChoice').selectOption(report);await fits();}
 await nav('inventory');await fits();await nav('payroll');await fits();ok(s.errors.length===0);
 await s.context.close();
 console.log('PASS '+n+' real Chromium accounting login, responsive layout, reports and XLSX assertions');
}finally{await browser?.close();if(server)await new Promise(resolve=>server.close(resolve));await env?.cleanup();await db.terminate();await deleteApp(app);await rm(temp,{recursive:true,force:true});}
