import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {JSDOM} from 'jsdom';
import '../iemis-importer/transfer.js';
import {buildReaderSource} from '../mobile-iemis-connector/build-reader.mjs';
import {buildMobileAttendanceObserverSource} from '../mobile-iemis-connector/build-mobile-attendance-observer.mjs';
import {buildMobileAttendanceFillSource} from '../mobile-iemis-connector/mobile-attendance-compare.mjs';
import {buildMobileAttendanceWriterSource} from '../mobile-iemis-connector/build-mobile-attendance-writer.mjs';
const T=globalThis.SmssIemisTransfer;
const owner={id:'fictional',schoolCode:'999990001',year:'2083',active:true,admin:true};
const fixture=new JSDOM(`<!doctype html><body>
<input disabled value="999990001 | Fictional School">
<select id="ddlYear"><option>2083</option></select>
<select id="ddlClass"><option>6</option><option>7</option></select>
<select id="ddlTerm"><option>First Term</option></select>
<select id="ddlSections"><option>All</option></select>
<select id="ddlMonth"><option>Baisakh</option></select>
<button id="load">Load</button><button id="save">Save</button>
<table><thead><tr><th>S.N</th><th>Student Name</th><th>ID</th><th>Attendance</th><th>Day Meal Attendance</th></tr></thead>
<tbody><tr><td>1</td><td>Fictional One</td><td>111</td><td><input type="number" max="31" value=""></td><td><input type="number" max="31" value="8"></td></tr>
<tr><td>2</td><td>Fictional Two</td><td>222</td><td><input type="number" max="31" value=""></td><td><input type="number" max="31" value="9"></td></tr></tbody></table></body>`,{url:'https://emis.cehrd.gov.np/student-records/student-attendance',runScripts:'outside-only',pretendToBeVisual:true});
const w=fixture.window,d=w.document;
Object.defineProperty(w.HTMLElement.prototype,'innerText',{get(){return this.textContent;}});
w.HTMLElement.prototype.getBoundingClientRect=()=>({height:20});
Object.defineProperty(w,'crypto',{value:webcrypto});
w.TextEncoder=TextEncoder;w.structuredClone=structuredClone;
let loads=0,saves=0;
d.querySelector('#save').onclick=()=>saves++;
d.querySelector('#load').onclick=()=>{loads++;const body=d.querySelector('tbody');body.replaceWith(body.cloneNode(true));};
const observer=w.eval(buildMobileAttendanceObserverSource())(true),reader=w.eval(buildReaderSource()),writer=w.eval(buildMobileAttendanceWriterSource());
assert.throws(()=>observer.confirm(),/LOAD_NOT_OBSERVED/);
assert.throws(()=>observer.beginNativeLoad('999990002'),/FORM_SCOPE/);
assert.equal(observer.beginNativeLoad(owner.schoolCode),true);
const proof=observer.confirm(),grid={...reader(proof),loadVerified:true};
assert.equal(grid.mode,'attendance');assert.equal(grid.context.nativeExamTerm,'first');assert.equal(grid.columns.length,1);assert.equal(grid.rows[0][2],'111');
let changed=false;
const readSaved=async request=>({format:'SMSS-IEMIS-DIRECT-1',savedOnly:true,mode:'attendance',examTerm:request.examTerm,grid:{context:request.context,columns:request.columns.map((c,i)=>({...c,index:i+4})),rows:[['2','Fictional Two','222','',changed?21:20],['1','Fictional One','111','',0]]}});
const calendarKey='smss-iemis-attendance-calendar-v1:'+JSON.stringify(['v46','fictional',T.normalizeContext(grid.context),'first',grid.columns.map(c=>c.label)]);
let days=[['2026-04-15','2026-04-16']];

w.SmssIemisTransfer=T;
w.DateConverter=class{constructor(date){this.date=date;}toBs(){return {year:2083,month:this.date.startsWith('2026-04')?1:2};}};
w.localStorage.setItem(calendarKey,JSON.stringify(days));
const prepare=w.eval(buildMobileAttendanceFillSource());
const opts={grid,sessionId:owner.id,schoolCode:owner.schoolCode,term:'first',overwrite:false,session:async()=>owner,readSaved};
const prepared=await prepare(opts);
assert.ok(prepared.handoff);
assert.deepEqual(Array.from(prepared.handoff.months),[1]);
assert.equal(prepared.result.rows[0][4],0);
assert.equal(prepared.result.rows[1][4],20);
await assert.rejects(()=>prepare({...opts,term:'second'}),/scope and term/);
await assert.rejects(()=>prepare({...opts,grid:{...grid,loadVerified:false}}),/Verified attendance/);
await assert.rejects(()=>prepare({...opts,monthLabel:'Not loaded'}),/Selected month/);
changed=true;
await assert.rejects(()=>prepare({...opts,expected:prepared.handoff}),/Attendance review changed/);
changed=false;
w.localStorage.setItem(calendarKey,JSON.stringify([['2026-04-15']]));
await assert.rejects(()=>prepare({...opts,expected:prepared.handoff}),/Attendance review changed/);
w.localStorage.setItem(calendarKey,JSON.stringify(days));
const packet=await prepare({...opts,expected:prepared.handoff});
await assert.rejects(()=>writer(proof,{...packet,confirmed:false},()=>true),/Explicit attendance review/);
const result=await writer(proof,packet,()=>true);
assert.equal(result.filled,true);assert.equal(result.saved,false);
assert.deepEqual([...d.querySelectorAll('tbody input')].map(i=>i.value),['0','8','20','9']);
assert.equal(saves,0);assert.equal(loads,1);
observer.dispose();fixture.window.close();
console.log('PASS mobile bundled attendance review, calendar and source recheck, form-only Fill, meal fields unchanged and zero Save (fictional)');
