import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
import {JSDOM} from 'jsdom';
import '../iemis-importer/transfer.js';
import {buildReaderSource} from '../mobile-iemis-connector/build-reader.mjs';
import {reviewCapturedForm} from '../mobile-iemis-connector/capture-review.mjs';
import {requestFor} from '../mobile-iemis-connector/preview.mjs';
import {fillDigest,fillSource,fillTarget,fillChanges} from '../mobile-iemis-connector/fill-handoff.mjs';
import {prepareAttendanceReview} from './attendance-review.mjs';
import {attendancePeriods,verifyAttendanceCalendar} from './attendance-period.cjs';
import './build-attendance-bundles.mjs';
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
const bundle=n=>readFileSync(new URL('./bundles/'+n+'.js',import.meta.url),'utf8');
const observer=w.eval(bundle('observer'))(true),reader=w.eval(buildReaderSource()),writer=w.eval(bundle('attendance-writer'));
assert.throws(()=>observer.confirm(),/LOAD_NOT_OBSERVED/);
assert.throws(()=>observer.beginNativeLoad('999990002'),/FORM_SCOPE/);
assert.equal(observer.beginNativeLoad(owner.schoolCode),true);
const proof=observer.confirm(),grid={...reader(proof),loadVerified:true};
assert.equal(grid.mode,'attendance');assert.equal(grid.context.nativeExamTerm,'first');assert.equal(grid.columns.length,1);assert.equal(grid.rows[0][2],'111');
let changed=false;
const readSaved=async request=>({format:'SMSS-IEMIS-DIRECT-1',savedOnly:true,mode:'attendance',examTerm:request.examTerm,grid:{context:request.context,columns:request.columns.map((c,i)=>({...c,index:i+4})),rows:[['2','Fictional Two','222','',changed?21:20],['1','Fictional One','111','',0]]}});
const calendarKey='smss-iemis-attendance-calendar-v1:'+JSON.stringify(['v46','fictional',T.normalizeContext(grid.context),'first',grid.columns.map(c=>c.label)]);
let days=[['2026-04-15','2026-04-16']];
const storage={length:1,key:()=>calendarKey,getItem:()=>JSON.stringify(days)};
const verifyCalendar=(request,months,allowMissing)=>verifyAttendanceCalendar({T,request,months,allowMissing,storage,convert:date=>({year:2083,month:date.startsWith('2026-04')?1:2}),digest:fillDigest});
const opts={T,grid,owner,attendancePeriods,verifyCalendar,examTerm:'first',overwrite:false,session:async()=>owner,readSaved,reviewCapturedForm,requestFor,fillDigest,fillSource,fillTarget,fillChanges};
const prepared=await prepareAttendanceReview(opts);
assert.deepEqual(Array.from(prepared.handoff.months),[1]);
assert.equal(attendancePeriods(grid,'1').columns.length,1);
assert.throws(()=>attendancePeriods(grid,'2'),/not loaded/);
assert.throws(()=>attendancePeriods({...grid,columns:[{subject:'Attendance',label:'Jestha'}]}),/month mismatch/);
const allGrid={...grid,context:{...grid.context,term:'Attendance / All'},columns:[{subject:'Attendance',label:'Baisakh'},{subject:'Attendance',label:'Jestha'}]};
assert.deepEqual(Array.from(attendancePeriods(allGrid).months),[1,2]);
assert.deepEqual(Array.from(attendancePeriods(allGrid,'2').months),[2]);
await assert.rejects(()=>prepareAttendanceReview({...opts,grid:{...grid,context:{...grid.context,year:'2082'}}}),/scope and term/);
days=[['2026-05-20']];await assert.rejects(()=>prepareAttendanceReview(opts),/outside selected BS year\/month/);days=[['2026-04-15','2026-04-16']];
assert.equal(prepared.result.rows[0][4],0);assert.equal(prepared.result.rows[1][4],20);
await assert.rejects(()=>prepareAttendanceReview({...opts,examTerm:'second'}),/scope and term/);
await assert.rejects(()=>prepareAttendanceReview({...opts,grid:{...grid,loadVerified:false}}),/scope and term/);
changed=true;const fresh=await prepareAttendanceReview(opts);assert.notEqual(fresh.handoff.sourceHash,prepared.handoff.sourceHash);
await assert.rejects(()=>writer(proof,{handoff:prepared.handoff,source:fresh.source,confirmed:true},()=>true),/reviewed data changed/);
assert.deepEqual([...d.querySelectorAll('tbody input')].map(i=>i.value),['','8','','9']);
await assert.rejects(()=>writer(proof,{handoff:prepared.handoff,source:prepared.source,confirmed:false},()=>true),/Explicit attendance review/);
const result=await writer(proof,{handoff:prepared.handoff,source:prepared.source,confirmed:true},()=>true);
assert.equal(result.filled,true);assert.equal(result.saved,false);assert.deepEqual([...d.querySelectorAll('tbody input')].map(i=>i.value),['0','8','20','9']);assert.equal(saves,0);assert.equal(loads,1);
observer.dispose();fixture.window.close();
console.log('PASS exact attendance reader and writer, verified official Load, shuffled registration IDs, zero present days, meal values untouched, stale data and term rejection, zero Save calls; fictional only');
