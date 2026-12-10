import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {JSDOM} from 'jsdom';
import {buildReaderSource} from '../mobile-iemis-connector/build-reader.mjs';
import {buildMobileAttendanceObserverSource} from '../mobile-iemis-connector/build-mobile-attendance-observer.mjs';
const owner={schoolCode:'999990001'};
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
const observer=w.eval(buildMobileAttendanceObserverSource())(true),reader=w.eval(buildReaderSource());
assert.throws(()=>observer.confirm(),/LOAD_NOT_OBSERVED/);
assert.throws(()=>observer.visibleSnapshot(owner.schoolCode),/SNAPSHOT_SCOPE/);
assert.throws(()=>observer.beginNativeLoad('999990002'),/FORM_SCOPE/);
assert.equal(observer.beginNativeLoad(owner.schoolCode),true);
const proof=observer.confirm(),grid=reader(proof);
assert.equal(grid.mode,'attendance');assert.equal(grid.context.year,'2083');
assert.equal(grid.context.nativeExamTerm,'first');
assert.equal(grid.columns.length,1);assert.equal(grid.rows[0][2],'111');
assert.equal(grid.rows[1][2],'222');
assert.deepEqual([...d.querySelectorAll('tbody input')].map(i=>i.value),['','8','','9']);
assert.equal(loads,1);assert.equal(saves,0);
d.querySelector('#ddlClass').value='7';
assert.throws(()=>observer.observation(),/Fresh native Load/);
observer.dispose();fixture.window.close();
console.log('PASS mobile verified attendance read, exact school/year/class scope, no unverified fallback, no meal columns, no field writes, no Save (fictional)');
