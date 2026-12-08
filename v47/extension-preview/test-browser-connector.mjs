// Exercise actual unpacked Chromium extension and real Chrome message transport
// against intercepted synthetic pages. Never contact either live host.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {prepareConfiguredMarksReview} from '../configured-marks-review.mjs';
import {savedReportDirectIemisGrid} from '../iemis-transfer-workbook.mjs';
const extension=resolve(process.argv[2]),profile=await mkdtemp(join(tmpdir(),'smss-v47-connector-'));
const preview='https://smss-exam-portal-v47--v47-test-mkxgy83q.web.app',iemis='https://emis.cehrd.gov.np',portalUrl=preview+'/',iemisUrl=iemis+'/result-processing/result-entry';
const sid='999999999',studentId='synthetic1',classNo='6';
const students=[{id:studentId,schoolId:sid,class:classNo,active:true,nameEnglish:'Synthetic Student',studentIemisId:'000123',symbolNo:'001'}];
const subjects=[{id:'nepali',schoolId:sid,class:classNo,active:true,name:'Nepali'}];
const components=[{key:'p',name:'Participation',fullMarks:4},{key:'pr',name:'Practical/Project',fullMarks:36},{key:'t',name:'First Term Examination',fullMarks:10}];
const bySubject=new Map([['nepali',{components,entries:[{studentId,isAbsent:false,values:{p:0,pr:23,t:8},totalObtained:31}]}]]);
const grid=prepareConfiguredMarksReview({schoolId:sid,classNo,term:'1st',students,subjects,bySubject}).iemisTransferGridFor();
const request={mode:'marks',examTerm:'first',context:{...grid.context,term:'First Term'},columns:grid.columns};
const expected=savedReportDirectIemisGrid(request,grid);
let context;
try{
 context=await chromium.launchPersistentContext(profile,{channel:'chromium',headless:true,args:['--disable-extensions-except='+extension,'--load-extension='+extension,'--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 await context.route('**/*',route=>{
   const url=route.request().url();
   if(url===portalUrl||url===iemisUrl)return route.fulfill({contentType:'text/html',body:'<!doctype html><html><body><h1>Synthetic test page</h1></body></html>'});
   return route.abort();
 });
 const worker=context.serviceWorkers()[0]??await context.waitForEvent('serviceworker',{timeout:15000});
 assert.ok(worker.url().startsWith('chrome-extension://'));
 const portal=context.pages()[0]??await context.newPage();
 await portal.goto(portalUrl);
 await portal.evaluate(({request,expected})=>{
   window.syntheticReadCount=0;
   window.__SMSS_IEMIS_READ_SAVED_V1__=async r=>{
    window.syntheticReadCount++;
    if(r.context.schoolCode!==request.context.schoolCode||r.examTerm!==request.examTerm||r.context.year!==request.context.year)throw Error('Synthetic scope mismatch');
    return expected;
   };
 },{request,expected});
 const government=await context.newPage();
 await government.goto(iemisUrl);
 await government.locator('#smss-exam-importer').waitFor({state:'attached'});
 const manifest=await worker.evaluate(()=>chrome.runtime.getManifest());
 assert.equal(manifest.version,'1.7.0');
 assert.deepEqual(manifest.host_permissions,[preview+'/*',iemis+'/*']);
 const send=message=>worker.evaluate(async ({iemisUrl,message})=>{
  const tabs=await chrome.tabs.query({url:iemisUrl});
  if(tabs.length!==1)throw Error('Synthetic IEMIS tab not unique');
  const result=await chrome.scripting.executeScript({target:{tabId:tabs[0].id,frameIds:[0]},world:'ISOLATED',func:msg=>chrome.runtime.sendMessage(msg),args:[message]});
  return result[0]?.result;
 },{iemisUrl,message});
 const message={type:'smss-direct',version:'v47',request};
 const response=await send(message);
 assert.equal(response.ok,true,response.error);
 assert.deepEqual(response.data,expected);
 assert.equal(await portal.evaluate(()=>window.syntheticReadCount),1);
 const foreign=await send({...message,request:{...request,context:{...request.context,schoolCode:'999999998'}}});
 assert.equal(foreign.ok,false);
 const wrong=await send({...message,version:'v46'});assert.equal(wrong.ok,false);
 const second=await context.newPage();await second.goto(portalUrl);
 assert.equal((await send(message)).ok,false);await second.close();
 await portal.evaluate(()=>delete window.__SMSS_IEMIS_READ_SAVED_V1__);
 assert.equal((await send(message)).ok,false);
 console.log('PASS unpacked V47 candidate in actual Chromium: real extension service worker, exact host permissions, cross-tab Direct Sync, wrong school, wrong version, duplicate tabs and missing provider; intercepted synthetic pages only, no native Fill or Save');
}finally{await context?.close();await rm(profile,{recursive:true,force:true});}
