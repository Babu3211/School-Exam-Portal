import assert from 'node:assert/strict';
import {webcrypto,createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {JSDOM} from 'jsdom';
import '../iemis-importer/transfer.js';
import {buildMobileExcelSource} from '../mobile-iemis-connector/build-mobile-excel.mjs';
import {buildMobileAttendanceObserverSource} from '../mobile-iemis-connector/build-mobile-attendance-observer.mjs';
import {buildReaderSource} from '../mobile-iemis-connector/build-reader.mjs';
import {buildMobileWriterSource} from '../mobile-iemis-connector/build-mobile-writer.mjs';
import {buildMobileAttendanceWriterSource} from '../mobile-iemis-connector/build-mobile-attendance-writer.mjs';
import {allowSelectedYear,buildMobileSavedProviderSource} from '../mobile-iemis-connector/build-mobile-selected-year.mjs';
const require=createRequire(import.meta.url),ExcelJS=require('exceljs'),T=globalThis.SmssIemisTransfer;
globalThis.ExcelJS=ExcelJS;
if(!globalThis.crypto)Object.defineProperty(globalThis,'crypto',{value:webcrypto});
const codec=eval(buildMobileExcelSource()),tools={T,ExcelJS};
const exportSample=async ({grid,selection='',blank=false})=>Buffer.from((await codec({operation:'export',grid,selection,blank})).base64,'base64');
const prepareExcel=async ({grid,selection='',examTerm,overwrite=false,bytes})=>codec({operation:'import',grid,selection,term:examTerm,overwrite,base64:Buffer.from(bytes).toString('base64')});
const workbookDigest=bytes=>createHash('sha256').update(bytes).digest('hex');
const header=`<input disabled value="999990001 | Fictional School"><select id="ddlYear"><option>2083</option></select><select id="ddlClass"><option>3</option></select><select id="ddlTerm"><option>First Term</option></select><select id="ddlSections"><option>All</option></select><button id="load">Load</button><button id="save">Save</button>`;
function setup(mode,body,year='2083'){
 const dom=new JSDOM('<!doctype html><body>' +header.replace('<option>2083</option>','<option>'+year+'</option>')+body+'</body>',{url:'https://emis.cehrd.gov.np/'+(mode==='attendance'?'student-records/student-attendance':'result-processing/result-entry'),runScripts:'outside-only',pretendToBeVisual:true});
 const w=dom.window,d=w.document;
 Object.defineProperty(w.HTMLElement.prototype,'innerText',{get(){return this.textContent;}});
 w.HTMLElement.prototype.getBoundingClientRect=()=>({height:20});
 Object.defineProperty(w,'crypto',{value:webcrypto});
 w.TextEncoder=TextEncoder;w.structuredClone=structuredClone;
 let saves=0;d.querySelector('#save').onclick=()=>saves++;
 d.querySelector('#load').onclick=()=>{const b=d.querySelector('tbody');b.replaceWith(b.cloneNode(true));};
 const observer=w.eval(allowSelectedYear(buildMobileAttendanceObserverSource()))(true),reader=w.eval(allowSelectedYear(buildReaderSource())),writer=w.eval(allowSelectedYear(mode==='attendance'?buildMobileAttendanceWriterSource().replace('const manual=false;',"const manual=h.sourceKind==='excel';"):buildMobileWriterSource()));
 assert.equal(observer.beginNativeLoad('999990001'),true);
 const proof=observer.confirm(),grid=JSON.parse(JSON.stringify({...reader(proof),loadVerified:true}));
 assert.equal(grid.mode,mode);
 return {w,d,observer,proof,grid,writer,saves:()=>saves,close:()=>{observer.dispose();w.close();}};
}
async function edit(bytes,fn){
 const book=new ExcelJS.Workbook();await book.xlsx.load(bytes);
 fn(book,book.getWorksheet('Marks'),book.getWorksheet('Context'));
 return Buffer.from(await book.xlsx.writeBuffer());
}
const marksFixture=`<label><input type="checkbox" checked>All</label><label><input type="checkbox" checked>Nepali</label><label><input type="checkbox" checked>English</label>
<table><thead><tr><th rowspan="2"></th><th rowspan="2">S.N</th><th rowspan="2">Student Name</th><th rowspan="2">Regd. No.</th><th rowspan="2">Symbol No.</th><th colspan="4">Nepali</th><th colspan="4">English</th></tr><tr><th>IsAbsent</th><th>No. Of Learning Achievement</th><th>Full Marks</th><th>Obtained Learning Achievement</th><th>IsAbsent</th><th>No. Of Learning Achievement</th><th>Full Marks</th><th>Obtained Learning Achievement</th></tr></thead><tbody><tr><td><input type="checkbox" checked></td><td>1</td><td>Fictional Student</td><td>000123</td><td>S1</td><td><input type="checkbox"></td><td><input type="number" value="5"></td><td><input type="number" readonly value="20"></td><td><input id="nepali" type="number" max="20" value="16"></td><td><input type="checkbox"></td><td><input type="number" value="5"></td><td><input type="number" readonly value="20"></td><td><input id="english" type="number" max="20" value="17"></td></tr></tbody></table>`;
const marks=setup('marks',marksFixture);
const nepali=marks.grid.columns.find(c=>T.subjectKey(c.subject)==='nepali').subject;
const markBytes=await exportSample({...tools,grid:marks.grid,selection:nepali});
const parsed=await T.workbookData(ExcelJS,markBytes);
assert.equal(parsed.rows[0][2],'000123');assert.equal(parsed.rows[0][7],'16');assert.equal(parsed.columns.length,4);
const blank=await exportSample({...tools,grid:marks.grid,selection:nepali,blank:true});
assert.equal((await T.workbookData(ExcelJS,blank)).rows[0][7],'');
const changed=await edit(markBytes,(_b,s)=>{s.getCell('H3').value=0;});
const opts={...tools,grid:marks.grid,selection:nepali,examTerm:'first',overwrite:true};
const prepared=await prepareExcel({...opts,bytes:changed});
assert.equal(prepared.result.sourceKind,'excel');assert.equal(prepared.handoff.workbookHash,workbookDigest(changed));assert.equal(prepared.result.changes.length,1);
assert.equal(prepared.result.changes[0].value,0);
assert.equal(marks.d.querySelector('#nepali').value,'16');
await assert.rejects(()=>prepareExcel({...opts,overwrite:false,bytes:changed}),/Replace Existing/);
for(const [fn,re] of [
 [(_b,s)=>{s.getCell('C3').value='999';},/Student identity/],
 [(_b,s)=>{s.getCell('B3').value='Wrong Name';},/Student identity/],
 [(_b,s)=>{s.getCell('H3').value=21;},/पूर्णाङ्क|Full Marks and Learning Achievement count/],
 [(_b,s)=>{s.getCell('H3').value={formula:'1+1',result:2};},/Formula/],
 [(_b,_s,c)=>{c.getCell('B3').value='2082';},/Academic Year/],
 [(_b,s)=>{s.getCell('E1').value='English';},/headings changed/]
]){const wrong=await edit(markBytes,fn);await assert.rejects(()=>prepareExcel({...opts,bytes:wrong}),re);}
await assert.rejects(()=>prepareExcel({...opts,grid:{...marks.grid,loadVerified:false},bytes:changed}),/Verified official Load|Verified IEMIS scope required/);
assert.notEqual(workbookDigest(markBytes),workbookDigest(changed));
const filled=await marks.writer(marks.proof,{handoff:prepared.handoff,source:prepared.source,confirmed:true},()=>true);
assert.equal(filled.filled,true);assert.equal(filled.saved,false);assert.equal(marks.d.querySelector('#nepali').value,'0');assert.equal(marks.d.querySelector('#english').value,'17');assert.equal(marks.saves(),0);
const historical=setup('marks',marksFixture,'2082');
assert.equal(historical.grid.context.year,'2082');
const historicalExcel=await exportSample({...tools,grid:historical.grid,selection:nepali});
assert.equal((await T.workbookData(ExcelJS,historicalExcel)).context.year,'2082');
const historicalEdited=await edit(historicalExcel,(_b,s)=>{s.getCell('H3').value=11;});
const historicalReview=await prepareExcel({...opts,grid:historical.grid,bytes:historicalEdited});
await assert.rejects(()=>prepareExcel({...opts,grid:historical.grid,bytes:changed}),/Academic Year/);
const historicalFill=await historical.writer(historical.proof,{handoff:historicalReview.handoff,source:historicalReview.source,confirmed:true},()=>true);
assert.equal(historicalFill.filled,true);assert.equal(historical.d.querySelector('#nepali').value,'11');assert.equal(historical.saves(),0);historical.close();marks.close();
const att=setup('attendance',`<select id="ddlMonth"><option>All</option></select><table><thead><tr><th>S.N</th><th>Student Name</th><th>ID</th><th>Baisakh Attendance</th><th>Jestha Attendance</th><th>Day Meal Attendance</th></tr></thead><tbody><tr><td>1</td><td>Fictional One</td><td>111</td><td><input id="first" type="number" max="31" value="12"></td><td><input id="second" type="number" max="31" value="15"></td><td><input id="meal" type="number" max="31" value="8"></td></tr><tr><td>2</td><td>Fictional Two</td><td>222</td><td><input id="first2" type="number" max="31" value="4"></td><td><input id="second2" type="number" max="31" value="6"></td><td><input id="meal2" type="number" max="31" value="5"></td></tr></tbody></table>`,'2084');
assert.equal(att.grid.context.year,'2084');assert.equal(att.grid.columns.length,2);
const all=await exportSample({...tools,grid:att.grid,selection:''});assert.equal((await T.workbookData(ExcelJS,all)).columns.length,2);
const month=await exportSample({...tools,grid:att.grid,selection:att.grid.columns[1].label});assert.equal((await T.workbookData(ExcelJS,month)).columns.length,1);
const revised=await edit(month,(_b,s)=>{s.getCell('E3').value=0;s.getCell('E4').value='';});
const ao={...tools,grid:att.grid,selection:att.grid.columns[1].label,examTerm:'first',overwrite:true};
const ap=await prepareExcel({...ao,bytes:revised});
assert.deepEqual(ap.handoff.months,[2]);assert.equal(ap.result.changes.length,1);assert.equal(ap.result.changes[0].value,0);
await assert.rejects(()=>prepareExcel({...ao,selection:att.grid.columns[0].label,bytes:revised}),/headings changed/);
const tooMany=await edit(month,(_b,s)=>{s.getCell('E3').value=32;});await assert.rejects(()=>prepareExcel({...ao,bytes:tooMany}),/official limit/);
const ar=await att.writer(att.proof,{handoff:ap.handoff,source:ap.source,confirmed:true},()=>true);
assert.equal(ar.filled,true);assert.equal(ar.saved,false);assert.equal(att.d.querySelector('#first').value,'12');assert.equal(att.d.querySelector('#second').value,'0');assert.equal(att.d.querySelector('#second2').value,'6');assert.equal(att.d.querySelector('#meal').value,'8');assert.equal(att.saves(),0);att.close();
console.log('PASS real XLSX download/edit/upload/preview/form-only Fill for Marks and Attendance, selected scopes, zero vs blank, invalid ID/year/column/formula/limits rejection, unrelated subject/month/meal untouched, no Save; fictional only');

const historicalGrid={mode:'attendance',context:{schoolCode:'999990001',year:'2084',term:'Attendance / Baisakh',className:'3',section:'All'},columns:[{subject:'Attendance',label:'Baisakh'}],rows:[['1','Fictional','001','',12]]};
const provider=eval(buildMobileSavedProviderSource());
await assert.rejects(()=>provider(historicalGrid,'2084').session(),/provider unavailable/);
globalThis.__SMSS_IEMIS_DESKTOP_SESSION_V2__=async()=>({id:'fictional',schoolCode:'999990001',year:'2083',admin:true,active:true});
globalThis.__SMSS_IEMIS_DESKTOP_READ_V2__=async request=>{assert.equal(request.context.year,'2084');assert.deepEqual(request.desktopMonths,[1]);assert.equal(request.desktopRoster[0][2],'001');return {ok:true};};
const p=provider(historicalGrid,'2084');
assert.equal((await p.session()).year,'2084');
assert.deepEqual(await p.readSaved({mode:'attendance',context:historicalGrid.context,columns:historicalGrid.columns}),{ok:true});
console.log('PASS selected academic year provider and fail-closed missing-provider fallback');
