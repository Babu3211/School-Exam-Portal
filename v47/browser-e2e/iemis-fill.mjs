// Offline, synthetic-only Chromium test of V47 workbook -> existing importer -> IEMIS-shaped DOM.
// No IEMIS network, accounts, live student records, or native Save.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {fileURLToPath} from 'node:url';
import {prepareConfiguredMarksReview} from '../configured-marks-review.mjs';
const schoolId='999999999',classNo='6',term='1st',studentId='synthetic1';
function workbook(sid=schoolId,values={p:0,pr:23,t:8}){
 const students=[{id:studentId,schoolId:sid,class:classNo,active:true,nameEnglish:'Synthetic Student',studentIemisId:'000123',symbolNo:'001'}];
 const subjects=[{id:'nepali',schoolId:sid,class:classNo,active:true,name:'Nepali'}];
 const components=[{key:'p',name:'Participation',fullMarks:4},{key:'pr',name:'Practical/Project',fullMarks:36},{key:'t',name:'First Term Examination',fullMarks:10}];
 const bySubject=new Map([['nepali',{components,entries:[{studentId,isAbsent:false,values,totalObtained:Object.values(values).reduce((a,b)=>a+b,0)}]}]]);
 return prepareConfiguredMarksReview({schoolId:sid,classNo,term,students,subjects,bySubject}).iemisTransferExcelFor();
}
const html=`<!doctype html><body>
<input disabled value="999999999 | Synthetic School">
<select id="ddlYear"><option>2083</option></select><select id="ddlClass"><option>6</option><option>9</option></select>
<select id="ddlTerm"><option>1st Term</option><option>Final Term</option></select><select id="ddlSections"><option>All</option></select>
<button id="native-load">Load</button><button id="native-save">Save</button>
<table id="native-grid"><thead><tr><th rowspan="2"></th><th rowspan="2">S.N</th><th rowspan="2">Student Name</th><th rowspan="2">Regd. No.</th><th rowspan="2">Symbol No.</th><th colspan="4">Nepali</th></tr>
<tr><th>IsAbsent</th><th>Participation(4)</th><th>Practical/Project(36)</th><th>First Term Examination(10)</th></tr></thead>
<tbody><tr><td><input type="checkbox"></td><td>1</td><td>Synthetic Student</td><td>000123</td><td>001</td><td><input type="checkbox"></td><td><input type="number" min="0" max="4"></td><td><input type="number" min="0" max="36"></td><td><input type="number" min="0" max="10"></td></tr></tbody></table>
</body>`;
const browser=await chromium.launch({headless:true});
try{
 const context=await browser.newContext({serviceWorkers:'block',viewport:{width:1280,height:900}});
 const target='https://iemis-synthetic.invalid/result-processing/result-entry';
 let network=0;
 await context.route('**/*',route=>{if(route.request().url()===target&&route.request().isNavigationRequest())return route.fulfill({contentType:'text/html',body:html});network++;return route.abort();});
 const page=await context.newPage();
 await page.addInitScript(()=>{const attach=Element.prototype.attachShadow;Element.prototype.attachShadow=function(options){return attach.call(this,{...options,mode:'open'})};});
 await page.goto(target);
 await page.evaluate(()=>{window.saved=0;window.edits=0;document.getElementById('native-save').onclick=()=>window.saved++;document.getElementById('native-grid').addEventListener('input',()=>window.edits++);});
 for(const name of ['vendor/exceljs.min.js','transfer.js','content.js'])await page.addScriptTag({path:fileURLToPath(new URL('../../iemis-importer/'+name,import.meta.url))});
 const ui=page.locator('#smss-exam-importer'),$=id=>ui.locator('#'+id);
 await ui.locator('.launch').click();
 const read=async()=>{$('read');await $('read').click();await $('status').filter({hasText:'Form पढियो'}).waitFor({state:'visible'});};
 const upload=async blob=>{await $('file').setInputFiles({name:'v47.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(await blob.arrayBuffer())});await $('status').filter({hasText:'पङ्क्ति पढियो'}).waitFor({state:'visible'});await $('preview').click();};
 const scores=page.locator('#native-grid tbody input[type=number]');
 const values=()=>scores.evaluateAll(es=>es.map(e=>e.value));
 await read();await upload(workbook());assert.equal(await $('apply').isEnabled(),true);
 await $('apply').click();await $('status').filter({hasText:'IEMIS मा अंक जाँचेर'}).waitFor({state:'visible'});
 assert.deepEqual(await values(),['0','23','8']);assert.equal(await page.locator('#native-grid tbody input[type=checkbox]').first().isChecked(),true);
 assert.equal(await page.evaluate(()=>window.saved),0);assert.ok(await page.evaluate(()=>window.edits)>=3);
 await read();await upload(workbook('999999998'));assert.equal(await $('apply').isEnabled(),false);assert.deepEqual(await values(),['0','23','8']);
 await read();await $('replace').check();await upload(workbook(schoolId,{p:1,pr:24,t:9}));assert.equal(await $('apply').isEnabled(),true);
 await scores.first().evaluate(e=>e.value='2');await $('apply').click();await $('status').filter({hasText:'Preview पछि form बदलिएको'}).waitFor({state:'visible'});
 assert.deepEqual(await values(),['2','23','8']);assert.equal(await page.evaluate(()=>window.saved),0);
 assert.equal(network,0,'No external requests allowed');
 console.log('PASS V47 generated XLSX -> existing importer -> actual Chromium native-form fill; zero, maxima, identity, foreign-school rejection, stale preview rejection, no native Save and no network');
}finally{await browser.close();}
