import assert from 'node:assert/strict';
import vm from 'node:vm';
import {JSDOM} from 'jsdom';
import {buildReaderSource} from '../mobile-iemis-connector/build-reader.mjs';
import '../iemis-importer/transfer.js';
import {validateTarget} from '../iemis-inline-importer.js';
const src=buildReaderSource(),T=globalThis.SmssIemisTransfer;
assert(!src.includes('chrome.runtime'));
assert(!src.includes('function setValue('));
assert(!src.includes('function openPanel('));
assert(!src.includes('table.cloneNode(true)'));
assert.throws(()=>buildReaderSource(Buffer.from('modified')),/Unreviewed/);
const ctx={schoolCode:'999990001',year:'2083',className:'6',term:'First Term',section:'All'};
const identity='<th rowspan="2">S.N</th><th rowspan="2">Student Name</th><th rowspan="2">Regd. No.</th><th rowspan="2">Symbol No.</th>';
const cells='<td>1</td><td>Synthetic Student</td><td>12345</td><td>S1</td>';
function fields(c,month=''){
 return '<input disabled value="'+c.schoolCode+' | Synthetic School">'+[['ddlYear',c.year],['ddlClass',c.className],['ddlTerm',c.nativeExamTerm==='second'?'Second Term':c.term.startsWith('Class 5')?'Final Term':c.term],['ddlSections',c.section],...(month?[['ddlMonth',month]]:[])].map(([id,value])=>'<select id="'+id+'"><option>'+value+'</option></select>').join('');
}
function fixture(path,html,c,origin='https://emis.cehrd.gov.np'){
 const dom=new JSDOM(html,{url:origin+path,runScripts:'outside-only'});
 Object.defineProperty(dom.window.HTMLElement.prototype,'innerText',{configurable:true,get(){return this.textContent;}});
 dom.window.HTMLElement.prototype.getBoundingClientRect=function(){return {height:20,width:100};};
 const reader=vm.runInContext(src,dom.getInternalVMContext());
 const observation={loadConfirmed:true,route:path,context:c};
 const read=(patch={})=>reader({...observation,...patch});
 return {dom,read,observation};
}
const marks=fields(ctx)+'<button>Load</button><table><thead><tr><th rowspan="2">Select</th>'+identity+'<th>English</th></tr><tr><th>Participation(20)</th></tr></thead><tbody><tr><td><input type="checkbox"></td>'+cells+'<td><input type="number" max="20" value="8"></td></tr></tbody></table>';
let f=fixture('/marks',marks,ctx);
const before=f.dom.window.document.documentElement.outerHTML;
let g=f.read();assert.equal(g.mode,'marks');assert.equal(g.rows[0][4],'8');assert.equal(validateTarget(T,g).columns[0].index,4);assert.equal(f.dom.window.document.documentElement.outerHTML,before);
assert.equal(f.dom.window.SmssIemisTransfer,undefined);
assert.throws(()=>f.read({loadConfirmed:false}),/Verified loaded/);
assert.throws(()=>f.read({route:'/other'}),/Verified loaded/);
assert.throws(()=>f.read({context:{...ctx,className:'7'}}),/फेरिएको/);
f.dom.window.document.querySelector('button').disabled=true;assert.throws(()=>f.read(),/Load/);
assert.throws(()=>fixture('/marks',marks,ctx,'https://evil.example').read(),/Official/);
assert.throws(()=>fixture('/marks',marks+'<input type="password">',ctx).read(),/Login page/);
const aCtx={...ctx,term:'Attendance / Asar',nativeExamTerm:'second'};
const attendance=fields(aCtx,'Asar')+'<table><thead><tr><th>S.N</th><th>Student Name</th><th>Regd. No.</th><th>Symbol No.</th><th>Asar Attendance (30)</th><th>Day Meal Attendance</th></tr></thead><tbody><tr>'+cells+'<td><input type="number" max="30" value="0"></td><td><input value="25"></td></tr></tbody></table>';
f=fixture('/student-records/student-attendance',attendance,aCtx);g=f.read();assert.equal(g.mode,'attendance');assert.equal(g.columns.length,1);assert.equal(g.rows[0][4],'0');validateTarget(T,g);
const pCtx={...ctx,className:'5',term:'Class 5 Final / Final Term'};
const primary=fields(pCtx)+'<table><thead><tr>'+identity+'<th colspan="3">English</th></tr><tr><th>No. Of Learning Achievement</th><th>Full Marks</th><th>Obtained Learning Achievement</th></tr></thead><tbody><tr>'+cells+'<td><input value="4"></td><td>16</td><td><input value="12"></td></tr></tbody></table>';
f=fixture('/class5-final',primary,pCtx);g=f.read();assert.equal(g.mode,'class5');assert.deepEqual(Array.from(g.rows[0].slice(4)),['4','16','12']);validateTarget(T,g);
console.log('PASS: packaged V1.7.0 read-only parser for synthetic native Marks, Attendance and Class 5 DOM, exact load scope and no live DOM writes.');
