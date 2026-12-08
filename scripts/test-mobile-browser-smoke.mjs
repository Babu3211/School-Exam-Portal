// Real browser-engine smoke test with intercepted, fictional records only.
// This is not a real SMSS/IEMIS login, real device or production test.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium,webkit,devices} from 'playwright';
const origin='https://exam-portal-smss-95016--iemis-direct-v46-kxkg2wbo.web.app';
const html=await readFile('index.html','utf8');
const desktop=JSON.parse(html.match(/^if\(p==="iemis-importer"\)h=head\(.*?\)\+(".*");$/m)[1]);
const fixture='<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:8px;font:16px system-ui}main{min-width:0}.panel{padding:8px;border:1px solid #aaa;margin:8px 0;box-sizing:border-box}table{border-collapse:collapse}td,th{padding:5px;white-space:nowrap}</style></head><body><header class="top" style="background:#6259ca;display:flex"><div class="topwelcome"><h1>Marks Importer Mobile</h1></div><div class="topright" style="display:flex;white-space:nowrap"><span id="smssVersionBadge">SMSS Exam Portal · V46</span><span id="topUserName">Fictional Administrator With A Long Name</span></div></header><button id="mobile">Mobile</button><button id="desktop">Desktop</button><button id="logout">Logout</button><button id="native-fixture">Native fixture</button><button id="change-fixture">Change fictional score</button><main id="view"></main><script type="module" src="/browser-smoke-fixture.mjs"></script></body></html>';
const boot=[
"import './iemis-importer/transfer.js';",
"import {mountInlineImporter} from './iemis-inline-importer.js';",
"import {mountPortalMobileEntry} from './mobile-iemis-connector/portal-entry.mjs';",
"import {mountMobileSavedExport,mountManualWorkbook} from './mobile-iemis-connector/manual-workbook.mjs';",
"import {mountNativeCaptureReview} from './mobile-iemis-connector/capture-review.mjs';",
"const T=globalThis.SmssIemisTransfer, user={uid:'fictional'}, view=document.querySelector('#view');",
"let active=true, cleanup=()=>{}, score='4';globalThis.fixtureSends=0;",
"const session=async()=>({id:'fictional',schoolCode:'999990001',year:'2083',active:true,admin:true});",
"const readSaved=async req=>({format:'SMSS-IEMIS-DIRECT-1',savedOnly:true,mode:req.mode,examTerm:req.examTerm,grid:{context:req.context,columns:req.columns.map((c,i)=>({...c,label:T.componentKey(c.label)==='participation'?'Participation(10)':c.label,index:i+4})),rows:[['1','Synthetic Student','12345','S1',...req.columns.map(c=>req.mode==='attendance'?0:T.componentKey(c.label)==='absent'?'FALSE':score)]]}});",
"const excel=async()=>{if(!globalThis.ExcelJS)await import('./iemis-importer/vendor/exceljs.min.js');return globalThis.ExcelJS;};",
"const common={T,authorized:()=>active,session:()=>user,readSaved,verifyScope:async()=>true,excel};",
"function clear(){cleanup();view.replaceChildren();cleanup=()=>{};}",
"document.querySelector('#mobile').onclick=()=>{clear();if(!active)return;const root=document.createElement('div');root.id='mobileIemisRoot';view.append(root);const a=mountPortalMobileEntry(root,common);const b=mountMobileSavedExport(root,{...common,user:()=>user,session,readSubjects:async()=>['English']});const c=mountManualWorkbook(root,common);const n=mountNativeCaptureReview(root,{...common,user:()=>user,session});cleanup=()=>{n();c();b();a();};};",
"document.querySelector('#desktop').onclick=()=>{clear();if(!active)return;view.innerHTML="+JSON.stringify(desktop)+";cleanup=mountInlineImporter(view.querySelector('#inlineIemisRoot'),common);};",
"document.querySelector('#change-fixture').onclick=()=>{score=score==='4'?'5':'4';};",
"document.querySelector('#native-fixture').onclick=()=>{const context={schoolCode:'999990001',year:'2083',className:'6',term:'First Term',section:'All'};const values=['1','Synthetic Student','12345','S1',''];const grid={mode:'marks',context,columns:[{subject:'English',label:'Participation(20)',index:4}],rows:[values],cells:[values.map((value,i)=>({value,readonly:i<4,disabled:false,unavailable:false,max:i===4?20:null}))]};globalThis.Capacitor={getPlatform:()=>/iPhone/.test(navigator.userAgent)?'ios':'android',isNativePlatform:()=>true,isPluginAvailable:()=>true,Plugins:{SmssIemisBrowser:{open:async()=>{},capture:async()=>({snapshotOnly:true,grid:structuredClone(grid)}),getFillCapability:async()=>({enabled:true,qaOnly:true}),fillReviewedMarks:async args=>{if(Object.keys(args).sort().join(',')!=='handoff,sessionId'||args.sessionId!=='fictional')throw Error('Unexpected fixture handoff');globalThis.fixtureSends++;return {filled:true,saved:false};}}}};document.querySelector('#mobile').click();};",
"document.querySelector('#logout').onclick=()=>{active=false;clear();};document.querySelector('#mobile').click();"
].join('\n');
const files=new Set(['iemis-importer/transfer.js','iemis-importer/vendor/exceljs.min.js','iemis-inline-importer.js','mobile-iemis-connector/portal-entry.mjs','mobile-iemis-connector/manual-workbook.mjs','mobile-iemis-connector/preview.mjs','mobile-iemis-connector/capture-review.mjs','mobile-iemis-connector/mobile-fill-handoff.mjs','mobile-iemis-connector/fill-handoff.mjs']);
for(const [engine,profile] of [[chromium,'Pixel 7'],[webkit,'iPhone 13']]){
 const browser=await engine.launch();
 try{
  const context=await browser.newContext({...devices[profile],acceptDownloads:true,serviceWorkers:'block'});
  await context.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.origin!==origin)return route.abort();
   const name=u.pathname.slice(1);
   if(!name)return route.fulfill({contentType:'text/html; charset=utf-8',body:fixture});
   if(name==='browser-smoke-fixture.mjs')return route.fulfill({contentType:'text/javascript; charset=utf-8',body:boot});
   if(files.has(name))return route.fulfill({contentType:'text/javascript; charset=utf-8',body:await readFile(name)});
   return route.abort();
  });
  const page=await context.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(origin);
  const src=page.locator('[aria-label="Mobile saved SMSS export"]');
  await src.waitFor();
  assert.equal(await page.locator('#inlineIemisRoot').count(),0);
  assert.equal(await page.getByRole('button',{name:'Read IEMIS Form'}).count(),0);
  await src.getByLabel('Subject',{exact:true}).locator('option[value="English"]').waitFor({state:'attached'});assert.equal(await src.getByLabel('Subject',{exact:true}).inputValue(),'');
  await src.getByLabel('Class',{exact:true}).selectOption('6');
  const fetch=src.getByRole('button',{name:'Fetch Saved SMSS',exact:true}),download=src.getByRole('button',{name:'Download Source Excel'});
  assert(await fetch.isDisabled());assert.equal(await fetch.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(232, 237, 244)');assert(await download.isDisabled());assert.equal(await download.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(232, 237, 244)');assert.equal(await page.locator('.top').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(23, 105, 210)');assert.equal(await page.locator('.top').evaluate(e=>e.scrollWidth<=e.clientWidth+2),true);assert(await src.getByRole('button',{name:'Clear Source'}).isDisabled());assert.equal(await src.getByLabel('Form',{exact:true}).evaluate(e=>Math.abs(e.getBoundingClientRect().width-e.parentElement.getBoundingClientRect().width)<2&&e.parentElement.parentElement===e.closest('section')),true);
  await src.getByLabel('Subject',{exact:true}).selectOption('English');
  await src.getByRole('checkbox',{name:'IsAbsent'}).uncheck();
  await src.getByRole('checkbox',{name:'Term Examination'}).uncheck();
  await src.getByRole('checkbox',{name:'Participation'}).check();
  await fetch.click();
  await src.getByText('Synthetic Student',{exact:true}).waitFor();
  const downloadEvent=page.waitForEvent('download');
  await download.click();
  const exported=await downloadEvent;
  assert.match(exported.suggestedFilename(),/\.xlsx$/);
  const bytes=await readFile(await exported.path());
  assert.equal(bytes.subarray(0,2).toString(),'PK');
  await src.getByRole('button',{name:'Prepare Source Copy Table'}).click();
  const copy=src.getByLabel('Saved source Copy Table');
  await copy.waitFor({state:'visible'});
  const text=await copy.inputValue();
  assert.match(text,/SMSS-IEMIS-1\tmarks\tfirst/);
  assert.match(text,/Synthetic Student/);
  await src.getByRole('button',{name:'Select Text to Copy'}).click();
  assert.equal(await copy.evaluate(e=>e.selectionEnd-e.selectionStart),text.length);
  const root=page.locator('#mobileIemisRoot');assert.equal(await root.evaluate(e=>e.scrollWidth<=e.clientWidth+2),true);assert.equal(await fetch.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(23, 105, 210)');assert.equal(await fetch.evaluate(e=>getComputedStyle(e).color),'rgb(255, 255, 255)');assert.equal(await src.getByRole('button',{name:'Load Subjects'}).evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(23, 105, 210)');assert.equal(await root.getByRole('link',{name:'Open Official IEMIS (Optional)'}).evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(23, 105, 210)');assert.equal(await src.getByLabel('Subject',{exact:true}).evaluate(e=>Math.abs(e.getBoundingClientRect().width-e.parentElement.getBoundingClientRect().width)<2),true);
  const manual=page.getByLabel('Scoped IEMIS Copy Table');assert(!await manual.isVisible());await page.getByText('Mobile Excel Review (Optional)',{exact:true}).click();assert(await manual.isVisible());
  const target=text.replace('Participation(10)','Participation(20)').replace(/\t4$/,'\t');
  await manual.fill(target);
  await page.getByRole('button',{name:'Fetch Saved SMSS & Review'}).click();
  await page.getByRole('heading',{name:'Full Marks Conversion Review'}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Download Reviewed Excel'}).isEnabled(),true);assert.equal(await page.getByRole('button',{name:'Download Reviewed Excel'}).evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(23, 105, 210)');
  await page.getByText('Mobile Excel Review (Optional)',{exact:true}).click();assert(!await manual.isVisible());
  await src.getByLabel('Term',{exact:true}).selectOption('second');
  assert(await download.isDisabled());
  assert.equal(await copy.inputValue(),'');
  await src.getByLabel('Form',{exact:true}).selectOption('class5');
  assert.equal(await src.getByLabel('Class',{exact:true}).inputValue(),'5');
  assert(await src.getByLabel('Class',{exact:true}).isDisabled());
  assert.equal(await src.getByLabel('Term',{exact:true}).inputValue(),'final');
  assert(await src.getByLabel('Term',{exact:true}).isDisabled());
  await src.getByLabel('Form',{exact:true}).selectOption('attendance');
  assert(await fetch.isDisabled());
  await src.getByLabel('IEMIS attendance column heading').fill('Present Days(60)');
  await fetch.click();
  await src.getByText('Synthetic Student',{exact:true}).waitFor();
  assert.equal(await src.locator('tbody tr td:last-child').textContent(),'0');
  await page.getByRole('button',{name:'Desktop',exact:true}).click();
  await page.getByRole('button',{name:'Read IEMIS Form'}).waitFor();
  assert.equal(await src.count(),0);assert.equal(await page.locator('body').evaluate(e=>e.classList.contains('smss-mobile-importer-active')),false);assert.equal(await page.locator('.top').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(98, 89, 202)');
  assert(await page.locator('[data-import="fill"]').isDisabled());
  await page.getByRole('button',{name:'Mobile',exact:true}).click();
  await src.waitFor();
  assert.equal(await page.locator('#inlineIemisRoot').count(),0);
  await page.getByRole('button',{name:'Native fixture',exact:true}).click();
  const native=page.locator('[aria-label="Native Marks Review Pilot"]');
  await native.waitFor();
  const send=native.getByRole('button',{name:'Send to IEMIS'}),capture=native.getByRole('button',{name:'Read IEMIS Marks & Fetch SMSS'});
  assert(await send.isDisabled());
  await native.locator('input[type=checkbox]').first().check();
  await capture.click();await native.getByText('Synthetic Student',{exact:true}).waitFor();
  assert.equal(await native.locator('tbody td:last-child').textContent(),'8');
  assert(await send.isEnabled());
  await send.click();await native.getByText(/Native Fill reported complete/).waitFor();
  assert.equal(await page.evaluate(()=>globalThis.fixtureSends),1);assert(await send.isDisabled());
  await capture.click();await native.getByText('Synthetic Student',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Change fictional score',exact:true}).click();
  await send.click();await native.getByText(/Review changed/).waitFor();
  assert.equal(await page.evaluate(()=>globalThis.fixtureSends),1);assert(await send.isDisabled());
  await page.getByRole('button',{name:'Desktop',exact:true}).click();assert.equal(await native.count(),0);
  await page.getByRole('button',{name:'Mobile',exact:true}).click();await native.waitFor();assert(await send.isDisabled());
  await page.getByRole('button',{name:'Logout',exact:true}).click();
  assert.equal(await page.locator('#view').textContent(),'');assert.equal(await page.locator('body').evaluate(e=>e.classList.contains('smss-mobile-importer-active')),false);
  assert.deepEqual(errors,[]);
  console.log('PASS '+profile+': browser engine, source fetch, XLSX download, text selection, worksheet review, Class 5, attendance zero, independent menu, mock native Send, stale score rejection and logout (fictional records only).');
  await context.close();
 }finally{await browser.close();}
}
