import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import '../iemis-importer/transfer.js';
import {mountNativeCaptureReview,prepareWorkspaceReview} from '../mobile-iemis-connector/capture-review.mjs';
const T=globalThis.SmssIemisTransfer;
const dom=new JSDOM('<main id="root"></main>',{url:'https://exam-portal-smss-95016.web.app/',pretendToBeVisual:true});
const env=dom.window,root=env.document.querySelector('#root');
const owner={id:'synthetic',schoolCode:'999990001',year:'2083',active:true,admin:true};
const context={schoolCode:owner.schoolCode,year:'2083',className:'6',term:'First Term',section:'All'};
const columns=[{subject:'English',label:'Participation(10)',index:4},{subject:'Mathematics',label:'Participation(10)',index:5}];
const values=['1','Fictional Student','12345','S1','',''];
const grid={mode:'marks',context,columns,rows:[values],cells:[values.map((value,i)=>({value,readonly:i<4,disabled:false,unavailable:false,max:i<4?null:10}))]};
let captures=0,fetches=0;
env.Capacitor={getPlatform:()=> 'android',isNativePlatform:()=>true,isPluginAvailable:()=>true,Plugins:{SmssIemisBrowser:{open:async()=>{},capture:async()=>{captures++;return {snapshotOnly:true,grid:structuredClone(grid)};}}}};
const stop=mountNativeCaptureReview(root,{T,authorized:()=>true,user:()=>owner,session:async()=>owner,env,readSaved:async req=>{fetches++;return {format:'SMSS-IEMIS-DIRECT-1',savedOnly:true,mode:req.mode,examTerm:req.examTerm,grid:{context:req.context,columns,rows:[['1','Fictional Student','12345','S1','7','8']]}};}});
const btn=label=>[...root.querySelectorAll('button')].find(b=>b.textContent===label);
const [cls,term]=root.querySelectorAll('select'),consent=root.querySelector('input[type=checkbox]');
assert.ok(btn('Read IEMIS Data').disabled);
consent.checked=true;consent.onchange();cls.value='6';cls.onchange();term.value='first';term.onchange();
assert.equal(btn('Read IEMIS Data').disabled,false);
assert.ok(btn('Read SMSS Data').disabled);
await btn('Read IEMIS Data').onclick();
assert.equal(captures,1);assert.equal(fetches,0);assert.match(root.textContent,/IEMIS Read सफल/);
assert.match(root.querySelector('table').textContent,/English/);
assert.equal(btn('Read SMSS Data').disabled,false);
const output=root.querySelector('.mobile-results');let delta=0;output.scrollBy=o=>{delta=o.left;};
btn('Right →').onclick();assert.ok(delta>0);btn('← Left').onclick();assert.ok(delta<0);
await btn('Read SMSS Data').onclick();
assert.equal(fetches,1);assert.match(root.textContent,/SMSS: 7/);assert.match(root.textContent,/SMSS: 8/);assert.ok(btn('Fill IEMIS').disabled);
cls.value='7';cls.onchange();assert.equal(root.querySelector('table'),null);assert.ok(btn('Read SMSS Data').disabled);
await btn('Read IEMIS Data').onclick();assert.match(root.textContent,/मिलेन/);assert.equal(root.querySelector('table'),null);assert.equal(fetches,1);
stop();assert.equal(root.children.length,0);
console.log('PASS independent IEMIS capture and saved SMSS comparison, class mismatch block, both scroll controls, stale scope reset and unavailable native fill disabled');

const selection={sessionId:owner.id,schoolCode:owner.schoolCode,className:'6',term:'first',overwrite:false};
let reads=0;
const readSaved=async req=>{reads++;return {format:'SMSS-IEMIS-DIRECT-1',savedOnly:true,mode:req.mode,examTerm:req.examTerm,grid:{context:req.context,columns,rows:[['1','Fictional Student','12345','S1','7','8']]}};};
const options={T,grid,selection,session:async()=>owner,readSaved};
const packet=await prepareWorkspaceReview(options);
assert.equal(packet.result.changes.length,2);
assert.equal(packet.result.canWrite,false);
assert.equal(reads,2);
assert.match(packet.handoff.targetHash,/^[a-f0-9]{64}$/);
assert.equal(packet.handoff.request.examTerm,'first');
await assert.rejects(()=>prepareWorkspaceReview({...options,selection:{...selection,className:'7'}}),/Class mismatch/);
await assert.rejects(()=>prepareWorkspaceReview({...options,selection:{...selection,term:'second'}}),/मिलेन/);
await assert.rejects(()=>prepareWorkspaceReview({...options,session:async()=>({...owner,active:false})}),/Admin session changed/);
assert.equal(reads,2);
let revision=0;
await assert.rejects(()=>prepareWorkspaceReview({...options,readSaved:async req=>{
 const reply=await readSaved(req);
 if(++revision===2)reply.grid.rows[0][4]='6';
 return reply;
}}),/Review changed/);
console.log('PASS same-activity saved-only review, exact hashed handoff, wrong class/term/session and stale marks rejection');

const direct=await prepareWorkspaceReview({...options,selection:{sessionId:owner.id,schoolCode:owner.schoolCode,formFirst:true,overwrite:false}});
assert.equal(direct.handoff.request.examTerm,'first');
assert.equal(direct.handoff.request.context.className,'6');
await assert.rejects(()=>prepareWorkspaceReview({...options,selection:{sessionId:owner.id,schoolCode:'999990002',formFirst:true}}),/Admin session changed/);
let opened;
env.Capacitor.Plugins.SmssIemisBrowser.getWorkspaceCapability=async()=>({enabled:true,qaOnly:true,formFirst:true});
env.Capacitor.Plugins.SmssIemisBrowser.openMarksWorkspace=async payload=>{opened=payload;return {closed:true,saved:false};};
const cleanup=mountNativeCaptureReview(root,{T,authorized:()=>true,user:()=>owner,session:async()=>owner,env,readSaved});
await new Promise(resolve=>setTimeout(resolve,0));
assert.equal(root.querySelector('select').closest('.mobile-two').hidden,true);
assert.equal(btn('Read IEMIS Data').hidden,true);
const approve=root.querySelector('input[type=checkbox]');approve.checked=true;approve.onchange();
assert.equal(btn('Open IEMIS Marks Workspace').disabled,false);
await btn('Open IEMIS Marks Workspace').onclick();
assert.equal(opened.formFirst,true);
assert.equal(Object.hasOwn(opened,'className'),false);
assert.equal(Object.hasOwn(opened,'term'),false);
cleanup();
console.log('PASS single native launch without duplicate class or term selection; verified official scope drives SMSS read');

const {observeMarkLoad}=await import('../mobile-iemis-connector/dom-load-observer.mjs');
const fixture=new JSDOM('<button>Load</button><label><input id="subject" type="checkbox">English</label><table><thead><tr><th>Student Name</th><th>Regd. No.</th></tr></thead><tbody><tr><td>Fictional old</td><td>123</td><td><input value="2"></td></tr></tbody></table>',{url:'https://emis.cehrd.gov.np/result-entry'});
const doc=fixture.window.document,handlers=new Map();
fixture.window.HTMLElement.prototype.getBoundingClientRect=()=>({height:20});
const add=doc.addEventListener.bind(doc);
doc.addEventListener=(name,fn,...args)=>{if(['click','input','change'].includes(name))handlers.set(name,fn);return add(name,fn,...args);};
let formScope={schoolCode:owner.schoolCode,year:'2083',className:'3',term:'1st Term',section:'All'};
const obs=observeMarkLoad(doc,()=>formScope,()=>fixture.window.location.pathname,()=> 'marks',{formFirst:true});
const load=doc.querySelector('button'),row=doc.querySelector('tbody tr'),subject=doc.querySelector('#subject');
const click=(target,isTrusted=true)=>handlers.get('click')({target,isTrusted});
assert.throws(()=>obs.confirm(),/LOAD_NOT_OBSERVED/);
click(load,false);assert.throws(()=>obs.confirm(),/LOAD_NOT_OBSERVED/);
click(load);assert.throws(()=>obs.confirm(),/LOAD_GRID_UNCHANGED/);
row.cells[0].textContent='Fictional class 3 student';
assert.equal(obs.confirm().context.className,'3');
assert.equal(obs.observation().context.term,'1st Term');
click(subject);handlers.get('change')({target:subject,isTrusted:true});
assert.throws(()=>obs.confirm(),/SUBJECT_GRID_NOT_READY/);
row.cells[2].querySelector('input').value='4';
assert.equal(obs.confirm().context.className,'3');
handlers.get('input')({target:row.cells[2].querySelector('input'),isTrusted:true});
assert.throws(()=>obs.observation(),/Fresh native Load/);
click(load);row.cells[2].querySelector('input').value='5';
assert.equal(obs.confirm().context.className,'3');
formScope={...formScope,className:'4'};
assert.throws(()=>obs.observation(),/Fresh native Load/);
obs.dispose();fixture.window.close();
console.log('PASS official trusted Load, in-place row update, post-Load subjects, stale scope/edit rejection and no synthetic Load');

const snapshotPacket=await prepareWorkspaceReview({...options,grid:{...grid,loadVerified:false},selection:{sessionId:owner.id,schoolCode:owner.schoolCode,formFirst:true}});
assert.equal(snapshotPacket.result.loadVerified,false);
assert.equal(snapshotPacket.result.changes.length,2);
assert.equal(snapshotPacket.handoff,null,'Late-attached snapshot must never authorize Fill');
const {buildReaderSource,buildMarkObserverSource}=await import('../mobile-iemis-connector/build-reader.mjs');
const bundled=new JSDOM(`<!doctype html><body>
<input disabled value="999990001 | Fictional School">
<select id="ddlYear"><option>2083</option></select>
<select id="ddlClass"><option>3</option><option>4</option></select>
<select id="ddlTerm"><option>1st Term</option></select>
<select id="ddlSections"><option>All</option></select>
<button id="load">Load</button><button id="save">Save</button>
<label><input type="checkbox" checked>All</label>
<label><input type="checkbox" checked>Nepali</label>
<table><thead><tr><th rowspan="2"></th><th rowspan="2">S.N</th><th rowspan="2">Student Name</th><th rowspan="2">Regd. No.</th><th rowspan="2">Symbol No.</th><th colspan="4">Nepali</th></tr>
<tr><th>IsAbsent</th><th>No. Of Learning Achievement</th><th>Full Marks</th><th>Obtained Learning Achievement</th></tr></thead>
<tbody><tr><td><input type="checkbox" checked></td><td>1</td><td>Fictional Student</td><td>12345</td><td>S1</td><td><input type="checkbox"></td><td><input type="number" value="5"></td><td><input type="number" readonly value="20"></td><td><input type="number" value="16"></td></tr></tbody></table></body>`,{url:'https://emis.cehrd.gov.np/result-processing/result-entry',runScripts:'outside-only',pretendToBeVisual:true});
const bw=bundled.window,bd=bw.document;
Object.defineProperty(bw.HTMLElement.prototype,'innerText',{get(){return this.textContent;}});
bw.HTMLElement.prototype.getBoundingClientRect=()=>({height:20});
const realReader=bw.eval(buildReaderSource()),realObserver=bw.eval(buildMarkObserverSource())(true);
let loadCount=0,saveCount=0;
bd.querySelector('#save').onclick=()=>saveCount++;
bd.querySelector('#load').onclick=()=>{loadCount++;bd.querySelector('tbody input[type=number]:last-child')?.setAttribute('data-fixture','new');const r=bd.querySelector('tbody tr');r.replaceWith(r.cloneNode(true));};
const readOnly=realObserver.visibleSnapshot('999990001');
assert.equal(readOnly.snapshotOnly,true);
assert.notEqual(readOnly.loadConfirmed,true);
assert.throws(()=>realReader(readOnly),/Verified loaded form required/);
const visible=realReader(readOnly,true);
assert.equal(visible.context.className,'3');
assert.equal(visible.rows.length,1);
assert.equal(visible.columns.length,4);
assert.throws(()=>realObserver.beginNativeLoad('999990002'),/FORM_SCOPE/);
assert.equal(loadCount,0);
assert.equal(realObserver.beginNativeLoad('999990001'),true);
const verified=realObserver.confirm();
assert.equal(verified.loadConfirmed,true);
assert.equal(realReader(verified).rows.length,1);
assert.equal(loadCount,1);
assert.equal(saveCount,0);
bd.querySelector('#ddlClass').value='4';
assert.throws(()=>realObserver.observation(),/Fresh native Load/);
realObserver.dispose();bw.close();
console.log('PASS exact bundled Class 3 reader, late-attach read-only inspection, explicit same-page official Load, wrong-school rejection, stale scope and no Save');
