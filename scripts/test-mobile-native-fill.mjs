import assert from 'node:assert/strict';
import vm from 'node:vm';
import {JSDOM} from 'jsdom';
import {webcrypto} from 'node:crypto';
import {buildReaderSource} from '../mobile-iemis-connector/build-reader.mjs';
import {buildMobileWriterSource} from '../mobile-iemis-connector/build-mobile-writer.mjs';
import {prepareMobileFill} from '../mobile-iemis-connector/mobile-fill-handoff.mjs';
import {reviewCapturedMarks} from '../mobile-iemis-connector/capture-review.mjs';
import '../iemis-importer/transfer.js';
const T=globalThis.SmssIemisTransfer;
const context={schoolCode:'999990001',year:'2083',className:'6',term:'First Term',section:'All'};
const owner={id:'fictional-admin',schoolCode:context.schoolCode,year:'2083',admin:true,active:true};
const fields='<input disabled value="999990001 | Synthetic School">'+[['ddlYear','2083'],['ddlClass','6'],['ddlTerm','First Term'],['ddlSections','All']].map(([id,v])=>'<select id="'+id+'"><option>'+v+'</option></select>').join('');
const html=fields+'<button>Load</button><form><table><thead><tr><th rowspan="2">Select</th><th rowspan="2">S.N</th><th rowspan="2">Student Name</th><th rowspan="2">Regd. No.</th><th rowspan="2">Symbol No.</th><th>English</th></tr><tr><th>Participation(20)</th></tr></thead><tbody><tr><td><input type="checkbox"></td><td>1</td><td>Synthetic Student</td><td>12345</td><td>S1</td><td><input type="number" max="20" value=""></td></tr></tbody></table><button type="submit">Save</button></form>';
const observation={loadConfirmed:true,route:'/marks',context};
function fixture(origin='https://emis.cehrd.gov.np',markup=html){
 const dom=new JSDOM(markup,{url:origin+'/marks',runScripts:'outside-only',pretendToBeVisual:true});
 Object.defineProperty(dom.window.HTMLElement.prototype,'innerText',{configurable:true,get(){return this.textContent;}});
 dom.window.HTMLElement.prototype.getBoundingClientRect=()=>({height:20,width:100});
 Object.defineProperty(dom.window,'crypto',{value:webcrypto});dom.window.TextEncoder=TextEncoder;dom.window.structuredClone=structuredClone;
 const d=dom.window.document;let saves=0;d.querySelector('form').onsubmit=e=>{e.preventDefault();saves++;};
 const read=vm.runInContext(buildReaderSource(),dom.getInternalVMContext()),write=vm.runInContext(buildMobileWriterSource(),dom.getInternalVMContext());
 return {dom,d,read,write,saves:()=>saves};
}
let f=fixture(),grid=f.read(observation),value='8',active=true;
const readSaved=async()=>({format:'SMSS-IEMIS-DIRECT-1',savedOnly:true,mode:'marks',examTerm:'first',grid:{context,columns:[{subject:'English',label:'Participation(20)',index:4}],rows:[['1','Synthetic Student','12345','S1',value]]}});
const session=async()=>({...owner,active});
const review=await reviewCapturedMarks({T,grid,owner,session,readSaved});
const args={T,grid,owner,session,readSaved,review};
const draft=await prepareMobileFill(args);
assert.equal(draft.confirmed,false);
await assert.rejects(f.write(observation,draft),/Explicit/);
const packet={...draft,confirmed:true};
const result=await f.write(observation,packet);
assert.equal(result.filled,true);assert.equal(result.saved,false);assert.equal(f.d.querySelector('input[type=number]').value,'8');assert.equal(f.saves(),0);
f=fixture();f.d.querySelector('input[type=number]').value='7';await assert.rejects(f.write(observation,packet),/changed/);assert.equal(f.d.querySelector('input[type=number]').value,'7');
f=fixture('https://example.test');await assert.rejects(f.write(observation,packet),/Official/);
f=fixture();await assert.rejects(f.write({...observation,loadConfirmed:false},packet),/Verified loaded/);
f=fixture();const stale=structuredClone(packet);stale.source.rows[0][4]='9';await assert.rejects(f.write(observation,stale),/changed/);assert.equal(f.saves(),0);
value='9';await assert.rejects(prepareMobileFill(args),/Review changed/);value='8';
active=false;await assert.rejects(prepareMobileFill(args),/Login/);
console.log('PASS: mobile candidate bundled DOM writer, reviewed saved-only handoff, exact origin, stale source/target, explicit confirmation and zero Save submissions');

import {buildMobileRefreshSource} from '../mobile-iemis-connector/build-mobile-refresh.mjs';
const portalDom=new JSDOM('',{url:'https://exam-portal-smss-95016--iemis-direct-v46-kxkg2wbo.web.app/',runScripts:'outside-only'});
const refresh=vm.runInContext(buildMobileRefreshSource(),portalDom.getInternalVMContext());
active=true;value='8';
portalDom.window.__SMSS_IEMIS_MOBILE_SESSION_V1__=session;
portalDom.window.__SMSS_IEMIS_READ_SAVED_V1__=readSaved;
const fresh=await refresh(draft.handoff,owner.id);
assert.equal(fresh.confirmed,true);assert.equal(fresh.source.rows[0][4],'8');
active=false;await assert.rejects(refresh(draft.handoff,owner.id),/session changed/);active=true;
await assert.rejects(refresh(draft.handoff,'other'),/session changed/);
await assert.rejects(refresh(draft.handoff,owner.id,()=>false),/Portal changed/);
const stopped=fixture();await assert.rejects(stopped.write(observation,packet,()=>false),/Explicit/);assert.equal(stopped.saves(),0);
console.log('PASS: synthetic native refresh session and cancellation guards');


 // Eight fictional loaded subjects in one reviewed transaction, with source
 // student order and subject order deliberately different from IEMIS.
 const subjects=['Nepali','English','Mathematics','Science','Social Studies','Health','Computer','Local Subject'];
 const maxima=[4,36,10], labels=['Participation(4)','Practical(36)','First Term Examination(10)'];
 const identityHeader='<th rowspan="2">Select</th><th rowspan="2">S.N</th><th rowspan="2">Student Name</th><th rowspan="2">Regd. No.</th><th rowspan="2">Symbol No.</th>';
 const targetRows=[['1','Synthetic Alpha','12345','S1'],['2','Synthetic Beta','54321','S2']];
 const values=(student,subject)=>[(student+subject)%5,(student*11+subject*3)%37,(student*3+subject)%11];
 const multiHtml=fields+'<button>Load</button><form><table><thead><tr>'+identityHeader+subjects.map(s=>'<th colspan="3">'+s+'</th>').join('')+'</tr><tr>'+subjects.map(()=>labels.map(l=>'<th>'+l+'</th>').join('')).join('')+'</tr></thead><tbody>'+targetRows.map(r=>'<tr><td><input type="checkbox"></td>'+r.map(x=>'<td>'+x+'</td>').join('')+subjects.map(()=>maxima.map(m=>'<td><input type="number" max="'+m+'" value=""></td>').join('')).join('')+'</tr>').join('')+'</tbody></table><button type="submit">Save</button></form>';
 const multi=fixture('https://emis.cehrd.gov.np',multiHtml);
 const multiGrid=multi.read(observation);
 assert.equal(multiGrid.columns.length,24);
 const reversedSubjects=[...subjects].reverse();
 const multiSource={context,columns:reversedSubjects.flatMap(subject=>labels.map(label=>({subject,label}))).map((col,i)=>({...col,index:i+4})),rows:[1,0].map(i=>[String(90+i),...targetRows[i].slice(1),...reversedSubjects.flatMap(s=>values(i,subjects.indexOf(s)))])};
 const replyFor=source=>async()=>({format:'SMSS-IEMIS-DIRECT-1',savedOnly:true,mode:'marks',examTerm:'first',grid:structuredClone(source)});
 const multiArgs={T,grid:multiGrid,owner,session,readSaved:replyFor(multiSource)};
 active=true;
 const multiReview=await reviewCapturedMarks(multiArgs);
 assert.equal(multiReview.matchedStudents,2);
 assert.equal(multiReview.changes.length,48);
 const multiDraft=await prepareMobileFill({...multiArgs,review:multiReview});
 const multiResult=await multi.write(observation,{...multiDraft,confirmed:true});
 assert.equal(multiResult.filled,true);assert.equal(multiResult.saved,false);
 for(const [i,row] of [...multi.d.querySelectorAll('tbody tr')].entries()){
  assert.deepEqual([...row.querySelectorAll('input[type=number]')].map(x=>Number(x.value)),subjects.flatMap((_,j)=>values(i,j)));
 }
 assert.equal(multi.saves(),0);
 // Even a matching name or symbol must not rescue a missing/wrong IEMIS ID.
 for(const invalidId of ['', '99999', multiSource.rows[1][2]]){
  const bad=structuredClone(multiSource);bad.rows[0][2]=invalidId;
  await assert.rejects(reviewCapturedMarks({...multiArgs,readSaved:replyFor(bad)}),/विद्यार्थी|ID/);
 }
 const badName=structuredClone(multiSource);badName.rows[0][1]='Wrong Synthetic Name';
 await assert.rejects(reviewCapturedMarks({...multiArgs,readSaved:replyFor(badName)}),/नाम/);
 console.log('PASS: eight loaded subjects, 48 score cells, reversed student/subject order, strict registration IDs, mismatch rejection, zero Save (fictional DOM only).');

 // Optional CI-only fixture for the offline Android instrumentation APK.
 // Contains fictional data only and is never part of the application package.
 if(process.argv[2]==='--emit-offline-fixture'){
  if(!process.argv[3])throw Error('Fixture path required');
  const {writeFileSync}=await import('node:fs');
  writeFileSync(process.argv[3],JSON.stringify({html:'<!doctype html><html><body>'+html+'<script>window.fixtureSaves=0;document.querySelector("form").addEventListener("submit",e=>{e.preventDefault();window.fixtureSaves++;});</script></body></html>',observation,packet}));
 }
