// Exact V1.7.1 generated unpacked extension; synthetic pages intercepted before network.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {prepareConfiguredMarksReview} from '../configured-marks-review.mjs';
import {savedReportDirectIemisGrid} from '../iemis-transfer-workbook.mjs';
const extension=resolve(process.argv[2]),profile=await mkdtemp(join(tmpdir(),'smss-v47-fill-'));
const preview='https://smss-exam-portal-v47--v47-test-mkxgy83q.web.app',iemis='https://emis.cehrd.gov.np',portalUrl=preview+'/',iemisUrl=iemis+'/result-processing/result-entry';
const sid='999999999',studentId='synthetic1',classNo='6';
const students=[{id:studentId,schoolId:sid,class:classNo,active:true,nameEnglish:'Synthetic Student',studentIemisId:'000123',symbolNo:'001'}];
const subjects=[{id:'nepali',schoolId:sid,class:classNo,active:true,name:'Nepali'}];
const components=[{key:'p',name:'Participation',fullMarks:4},{key:'pr',name:'Practical/Project',fullMarks:36},{key:'t',name:'First Term Examination',fullMarks:10}];
const bySubject=new Map([['nepali',{components,entries:[{studentId,isAbsent:false,values:{p:0,pr:23,t:8},totalObtained:31}]}]]);
const grid=prepareConfiguredMarksReview({schoolId:sid,classNo,term:'1st',students,subjects,bySubject}).iemisTransferGridFor();
const request={mode:'marks',examTerm:'first',context:{...grid.context,term:'First Term'},columns:grid.columns};
const expected=savedReportDirectIemisGrid(request,grid);
const html=`<!doctype html><html><body>
<input disabled value="999999999 | Synthetic School">
<select id="ddlYear"><option>2083</option></select><select id="ddlClass"><option>6</option><option>9</option></select>
<select id="ddlTerm"><option>First Term</option><option>Second Term</option></select><select id="ddlSections"><option>All</option></select>
<form id="native-form"><button type="button" id="native-load">Load</button><button id="native-save" type="submit">Save</button>
<table id="native-grid"><thead><tr><th rowspan="2"></th><th rowspan="2">S.N</th><th rowspan="2">Student Name</th><th rowspan="2">Regd. No.</th><th rowspan="2">Symbol No.</th><th colspan="4">Nepali</th></tr>
<tr><th>IsAbsent</th><th>Participation(4)</th><th>Practical/Project(36)</th><th>First Term Examination(10)</th></tr></thead>
<tbody><tr><td><input type="checkbox"></td><td>1</td><td>Synthetic Student</td><td>000123</td><td>001</td><td><input type="checkbox"></td><td><input type="number" min="0" max="4"></td><td><input type="number" min="0" max="36"></td><td><input type="number" min="0" max="10"></td></tr></tbody></table></form>
<script>window.saves=0;window.edits=0;document.getElementById('native-form').addEventListener('submit',e=>{e.preventDefault();window.saves++});document.getElementById('native-save').addEventListener('click',()=>window.saves++);document.getElementById('native-grid').addEventListener('input',()=>window.edits++);</script>
</body></html>`;
let context;
try{
 context=await chromium.launchPersistentContext(profile,{channel:'chromium',headless:true,args:['--disable-extensions-except='+extension,'--load-extension='+extension,'--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 await context.route('**/*',route=>{
  const url=route.request().url();
  if(url===portalUrl||url===iemisUrl)return route.fulfill({contentType:'text/html',body:url===iemisUrl?html:'<!doctype html><body>Synthetic SMSS</body>'});
  return route.abort();
 });
 const worker=context.serviceWorkers()[0]??await context.waitForEvent('serviceworker',{timeout:15000});
 assert.equal((await worker.evaluate(()=>chrome.runtime.getManifest())).version,'1.7.1');
 const portal=context.pages()[0]??await context.newPage();await portal.goto(portalUrl);
 await portal.evaluate(({request,expected})=>{
  window.syntheticReadCount=0;window.syntheticGrid=structuredClone(expected);window.syntheticLoggedIn=true;
  window.__SMSS_IEMIS_READ_SAVED_V1__=async r=>{
   window.syntheticReadCount++;
   if(!window.syntheticLoggedIn)throw Error('Synthetic login expired');
   if(r.context.schoolCode!==request.context.schoolCode||r.context.year!==request.context.year||r.examTerm!==request.examTerm)throw Error('Synthetic scope mismatch');
   return structuredClone(window.syntheticGrid);
  };
 },{request,expected});
 const target=await context.newPage();target.on('dialog',d=>d.accept());
 // Interact with the extension's own isolated DOM even when its shadow root is closed.
 const control=(selector,action='inspect')=>worker.evaluate(async ({iemisUrl,selector,action})=>{
  const tabs=await chrome.tabs.query({url:iemisUrl});if(tabs.length!==1)throw Error('Synthetic tab not unique');
  const results=await chrome.scripting.executeScript({target:{tabId:tabs[0].id,frameIds:[0]},world:'ISOLATED',func:({selector,action})=>{
   const host=document.getElementById('smss-exam-importer');
   const shadow=host&&(host.shadowRoot||chrome.dom?.openOrClosedShadowRoot(host));
   const e=shadow?.querySelector(selector);
   if(!e)return null;
   const info={disabled:!!e.disabled,hidden:!!e.hidden,text:e.textContent};
   if(action==='click'){if(e.disabled)throw Error('Disabled '+selector);e.click();}
   return info;
  },args:[{selector,action}]});
  return results[0]?.result;
 },{iemisUrl,selector,action});
 const poll=async(fn,label)=>{let last;for(let i=0;i<100;i++){last=await fn();if(last)return last;await new Promise(r=>setTimeout(r,100));}throw Error('Timed out: '+label)};
 const status=async pattern=>poll(async()=>{const s=await control('#status');return s&&pattern.test(s.text)?s:null},String(pattern));
 async function load(){
  await target.goto(iemisUrl);await target.locator('#smss-exam-importer').waitFor({state:'attached'});
  await poll(()=>control('.launch'),'launcher');await control('.launch','click');
  await control('#read','click');await status(/Form पढियो/);
  await control('#smss-fetch','click');await status(/SMSS बाट सुरक्षित डेटा आयो/);
  await control('#preview','click');await poll(async()=>{const x=await control('#apply');return x&&!x.hidden&&!x.disabled?x:null},'Fill enabled');
 }
 const native=()=>target.evaluate(()=>({values:[...document.querySelectorAll('#native-grid tbody input[type=number]')].map(e=>e.value),selected:document.querySelector('#native-grid tbody input[type=checkbox]').checked,edits:window.edits,saves:window.saves}));
 await load();
 assert.deepEqual(await native(),{values:['','',''],selected:false,edits:0,saves:0});
 await portal.evaluate(()=>{window.syntheticGrid.grid.rows[0][5]='1'});
 await control('#apply','click');await status(/Login फेरियो/);
 assert.deepEqual(await native(),{values:['','',''],selected:false,edits:0,saves:0});
 await portal.evaluate(expected=>{window.syntheticGrid=structuredClone(expected)},expected);
 await load();await portal.evaluate(()=>{window.syntheticLoggedIn=false});
 await control('#apply','click');await status(/Login फेरियो/);
 assert.deepEqual(await native(),{values:['','',''],selected:false,edits:0,saves:0});
 await portal.evaluate(()=>{window.syntheticLoggedIn=true});
 await load();await control('#apply','click');await status(/QA परीक्षण मात्र/);
 const filled=await native();assert.deepEqual(filled.values,['0','23','8']);assert.equal(filled.selected,true);assert.equal(filled.saves,0);assert.ok(filled.edits>=3);
 assert.equal(await portal.evaluate(()=>window.syntheticReadCount),6);
 console.log('PASS exact V1.7.1 unpacked extension UI: direct Fetch, Preview, changed source and logout refusal, fresh confirmed native Fill, zero Save; synthetic intercepted pages only');
}finally{await context?.close();await rm(profile,{recursive:true,force:true});}
