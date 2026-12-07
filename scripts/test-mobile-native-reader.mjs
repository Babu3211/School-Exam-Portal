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

import {createMobileConnector,ORIGINS} from '../mobile-iemis-connector/preview.mjs';
import {createNativeHost} from '../mobile-iemis-connector/native-host.mjs';
import {createPortalSession} from '../mobile-iemis-connector/portal-session.mjs';
import {createV46DirectReader} from '../iemis-direct-saved-marks.js';
// Full read-only integration: exact extension reader -> native host -> actual
// V46 saved-only provider with synthetic Firestore SDK -> review and rehearsal.
const school={iemisCode:ctx.schoolCode,academicYear:'2083'};
const user={uid:'synthetic-admin'},auth={currentUser:user},role={active:true};
let isAdmin=true,reads=0;
const records={
 classes:[{id:'c',className:'6',subject:'English'}],
 students:[{id:'s',class:'6',section:'A',studentNameEnglish:'Synthetic Student',studentIemisNo:'12345',symbolNo:'S1'}],
 exams:[{id:'e',className:'6',academicYear:'2083',term:'first'}],
 marks:[{id:'m',examId:'e',studentId:'s',className:'6',academicYear:'2083',section:'A',subject:'English',isAbsent:false,scores:[{name:'Participation',fullMarks:10,obtained:4}]}]
};
const doc=(name,value)=>({id:value.id,ref:{path:name+'/'+value.id},data:()=>structuredClone(value)});
const api={collection:(_db,name)=>name,query:(name,...args)=>({name,args}),where:(key,_op,value)=>({key,value}),limit:limit=>({limit}),orderBy:()=>({}),startAfter:()=>({}),doc:(_db,...parts)=>parts.join('/'),
 getDocFromServer:async key=>{assert.equal(key,'school_settings/main');return {exists:()=>true,data:()=>structuredClone(school)};},
 getDocsFromServer:async ({name,args})=>{reads++;let rows=records[name];for(const a of args)if(a.key)rows=rows.filter(r=>r[a.key]===a.value);return {docs:rows.map(r=>doc(name,r))};}
};
const portal=createPortalSession({origin:ORIGINS.portal,authorized:()=>isAdmin,user:()=>auth.currentUser,readSchool:async()=>structuredClone(school),nonce:()=> 'synthetic-session'});
const saved=createV46DirectReader({getWorkspace:()=>({auth,db:{},role,isAdmin:()=>isAdmin,api}),T,examTermKey:e=>e.term,subjectLabel:s=>s,optionalSlot:()=>null,studentOptional:()=>null});
f=fixture('/marks',marks.replace('value="8"','value=""'),ctx);
let generation=1;
const transport={inspect:async site=>({url:ORIGINS[site]+(site==='iemis'?'/marks':'/'),ready:true,generation}),open:async()=>{},assertSession:()=>portal.session(),verifySchool:async context=>context.schoolCode===school.iemisCode&&context.year===school.academicYear,readIemisGrid:async()=>f.read(),readPortalSaved:saved};
const connector=createMobileConnector(createNativeHost(transport));
const domBefore=f.dom.window.document.documentElement.outerHTML;
const review=await connector.preview({selection:{className:'6',kind:'marks'},examTerm:'first'});
assert.equal(review.rows[0][4],8);assert.equal(review.conversions.length,1);assert.equal(review.canWrite,false);
assert.equal(f.dom.window.document.documentElement.outerHTML,domBefore);
assert.equal((await connector.rehearse()).rehearsal,true);
assert.equal(f.dom.window.document.querySelector('input[type=number]').value,'');
assert(reads>=8);
await connector.preview();records.marks[0].scores[0].obtained=5;
await assert.rejects(connector.rehearse(),/फेरियो/);
records.marks[0].scores[0].obtained=4;
await connector.preview();generation++;
await assert.rejects(connector.rehearse(),/फेरियो/);
isAdmin=false;await assert.rejects(connector.preview(),/Admin/);isAdmin=true;
records.students[0].studentIemisNo='99999';
await assert.rejects(connector.preview(),/नम्बर/);
records.students[0].studentIemisNo='12345';
school.iemisCode='999990002';
await assert.rejects(connector.preview(),/विद्यालय/);
console.log('PASS: end-to-end native reader, trusted transport, real V46 saved-only provider with synthetic SDK, converted preview, stale data/login/ID/school guards and untouched native form.');

import {createLoadGate} from '../mobile-iemis-connector/load-gate.mjs';
const gate=createLoadGate();
const observed={url:ORIGINS.iemis+'/marks',sessionId:'native-school-session',generation:1,gridRevision:2,ready:true,loading:false,loginPage:false,context:ctx};
const loaded={...observed,gridRevision:3};
assert.throws(()=>gate.observation(observed),/फेरि Load/);
gate.begin(observed);assert.throws(()=>gate.complete(observed),/Load/);
gate.begin(observed);gate.complete(loaded);
assert.deepEqual(gate.observation(loaded),{loadConfirmed:true,route:'/marks',context:ctx});
for(const change of [
 {context:{...ctx,className:'7'}},{context:{...ctx,term:'Second Term'}},{context:{...ctx,schoolCode:'999990002'}},
 {sessionId:'other'},{generation:2},{gridRevision:4},{loading:true},{loginPage:true},{ready:false},{url:ORIGINS.iemis+'/other'},{url:'https://example.test/marks'}
]){
 gate.begin(observed);gate.complete(loaded);assert.throws(()=>gate.observation({...loaded,...change}));
 assert.throws(()=>gate.observation(loaded));
}
gate.begin(observed);assert.throws(()=>gate.complete({...loaded,context:{...ctx,className:'7'}}),/Load/);
gate.begin(observed);gate.complete(loaded);gate.clear();assert.throws(()=>gate.observation(loaded));
console.log('PASS: native Load gate rejects missing or stale form, selection, navigation, session, login and origin changes.');

assert.equal(fixture('/marks',marks,ctx).read({context:{section:'All',term:'First Term',className:'6',year:'2083',schoolCode:'999990001'}}).rows[0][4],'8');
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const temp=mkdtempSync(join(tmpdir(),'smss-native-reader-'));
try{
 const dest=join(temp,'smss-iemis-reader.js');
 execFileSync(process.execPath,['mobile-iemis-connector/emit-reader.mjs',dest]);
 assert.equal(readFileSync(dest,'utf8'),src+'\n');
}finally{rmSync(temp,{recursive:true,force:true});}
const android=readFileSync('mobile-iemis-connector/android/ConnectorBrowser.java','utf8');
const ios=readFileSync('mobile-iemis-connector/ios/ConnectorBrowser.swift','utf8');
assert(android.includes('getAssets().open("smss-iemis-reader.js")'));
assert(android.includes('after.generation != before.generation'));
assert(!android.includes('addJavascriptInterface('));
assert(ios.includes('in: .defaultClient'));
assert(ios.includes('after.generation == before.generation'));
assert(!ios.includes('addScriptMessageHandler('));
for(const file of ['mobile-iemis-connector/android/SmssIemisBrowserPlugin.java','mobile-iemis-connector/ios/SmssIemisBrowserPlugin.swift']){
 assert(!readFileSync(file,'utf8').includes('readVerifiedForm'));
}
console.log('PASS: exact pinned native reader asset, native JSON ordering, private execution boundaries and navigation guards.');

import {observeMarkLoad} from '../mobile-iemis-connector/dom-load-observer.mjs';
// Deliberately synthetic event/DOM doubles: do not claim live trusted events.
const handlers=new Map(), winHandlers=new Map();
let activeContext={...ctx},currentRoute='/marks',passwordVisible=false;
const visible=()=>({height:20,width:100});
const button={textContent:'Load',disabled:false,getBoundingClientRect:visible};
const head={innerText:'S.N Student Name Regd. No. Symbol No.'};
const initialTable={tHead:head,tBodies:[{rows:[{}]}],getBoundingClientRect:visible};
let nativeTable=initialTable,mutationCallback,disconnected=false;
const fakeWindow={location:{origin:ORIGINS.iemis},MutationObserver:class{constructor(fn){mutationCallback=fn;}observe(){}disconnect(){disconnected=true;}},addEventListener:(n,fn)=>winHandlers.set(n,fn),removeEventListener:n=>winHandlers.delete(n)};
fakeWindow.top=fakeWindow;
const fakeDoc={defaultView:fakeWindow,documentElement:{},querySelectorAll:q=>q==='button'?[button]:q==='table'?[nativeTable]:q==='input[type=password]'&&passwordVisible?[{getBoundingClientRect:visible}]:[],addEventListener:(n,fn)=>handlers.set(n,fn),removeEventListener:n=>handlers.delete(n)};
const observer=observeMarkLoad(fakeDoc,()=>activeContext,()=>currentRoute);
const click=trusted=>handlers.get('click')({isTrusted:trusted,target:{closest:()=>button}});
const changeGrid=()=>{nativeTable={...initialTable,tBodies:[{rows:[{}]}]};mutationCallback();};
assert.throws(()=>observer.confirm(),/Fresh/);
click(false);changeGrid();assert.throws(()=>observer.confirm(),/Fresh/);
click(true);assert.throws(()=>observer.confirm(),/Fresh/);
click(true);changeGrid();button.disabled=true;assert.throws(()=>observer.confirm(),/Fresh/);button.disabled=false;
click(true);changeGrid();assert.deepEqual(observer.confirm(),{loadConfirmed:true,route:'/marks',context:ctx});
assert.deepEqual(observer.observation().context,ctx);
handlers.get('input')();assert.throws(()=>observer.observation(),/Fresh/);
click(true);changeGrid();observer.confirm();activeContext={...ctx,className:'7'};assert.throws(()=>observer.observation(),/Fresh/);activeContext={...ctx};
click(true);changeGrid();observer.confirm();changeGrid();assert.throws(()=>observer.observation(),/Fresh/);
click(true);changeGrid();observer.confirm();passwordVisible=true;assert.throws(()=>observer.observation(),/Official/);passwordVisible=false;
click(true);changeGrid();observer.confirm();winHandlers.get('pagehide')();assert.throws(()=>observer.observation(),/Fresh/);
observer.dispose();assert(disconnected);assert.equal(handlers.size,0);assert.equal(winHandlers.size,0);
console.log('PASS: synthetic Load observation rejects untrusted click, unchanged grid, disabled Load, edits, wrong context, navigation and login page.');

import {buildMarkObserverSource} from '../mobile-iemis-connector/build-reader.mjs';
const observerSource=buildMarkObserverSource();
assert.throws(()=>buildMarkObserverSource(Buffer.from('modified')),/Unreviewed/);
assert(!observerSource.includes('chrome.runtime'));
assert(!observerSource.includes('function setValue('));
const observerFixture=fixture('/marks',marks,ctx);
const createObserver=vm.runInContext(observerSource,observerFixture.dom.getInternalVMContext());
const observerInstance=createObserver();
assert.throws(()=>observerInstance.confirm(),/Fresh/);
observerFixture.dom.window.document.querySelector('button').click();
assert.throws(()=>observerInstance.confirm(),/Fresh/);
assert.equal(observerFixture.dom.window.SmssIemisTransfer,undefined);
observerInstance.dispose();
const badObserverFixture=fixture('/marks',marks,ctx,'https://evil.example');
assert.throws(()=>vm.runInContext(observerSource,badObserverFixture.dom.getInternalVMContext())(),/Official/);
console.log('PASS: pinned native Load observer factory uses the archived context parser, rejects synthetic click and wrong origin, and exposes no bridge.');

// Special forms are enabled in this offline observer factory only. The native
// bundled asset still uses the default marks-only factory.
const specialObserverSource=buildMarkObserverSource(undefined,{specialForms:true});
for(const [route,html,context,mode] of [
 ['/student-records/student-attendance',attendance,aCtx,'attendance'],
 ['/class5-final',primary,pCtx,'class5']
]){
 const sample=fixture(route,'<button>Load</button>'+html,context);
 const syntheticDoc=sample.dom.window.document;
 const originalAdd=syntheticDoc.addEventListener.bind(syntheticDoc);
 let listener;
 syntheticDoc.addEventListener=(type,fn,...rest)=>{if(type==='click')listener=fn;return originalAdd(type,fn,...rest);};
 const specialObserver=vm.runInContext(specialObserverSource,sample.dom.getInternalVMContext())();
 const b=syntheticDoc.querySelector('button');
 const click=trusted=>listener({target:b,isTrusted:trusted});
 const replace=()=>{const body=syntheticDoc.querySelector('tbody');body.replaceWith(body.cloneNode(true));};
 click(false);replace();assert.throws(()=>specialObserver.confirm(),/Fresh/);
 click(true);assert.throws(()=>specialObserver.confirm(),/Fresh/);
 click(true);replace();const observation=specialObserver.confirm();
 assert.equal(observation.context.term,context.term);
 assert.equal(sample.read(observation).mode,mode);
 specialObserver.dispose();
 const defaultObserver=vm.runInContext(observerSource,sample.dom.getInternalVMContext())();
 click(true);replace();assert.throws(()=>defaultObserver.confirm());
 defaultObserver.dispose();
}
console.log('PASS: offline special-form Load observation candidate and pinned parser; native default remains marks-only.');
