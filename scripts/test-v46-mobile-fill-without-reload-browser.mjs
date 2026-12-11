import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {execFileSync} from 'node:child_process';
import {buildAutoOfficialScrollSource} from '../mobile-iemis-connector/mobile-official-layout.mjs';
import {buildReaderSource,buildMarkObserverSource} from '../mobile-iemis-connector/build-reader.mjs';
import {buildMobileAttendanceObserverSource} from '../mobile-iemis-connector/build-mobile-attendance-observer.mjs';
import {buildMobileWriterSource} from '../mobile-iemis-connector/build-mobile-writer.mjs';
import {buildMobileMarkReviewSource} from '../mobile-iemis-connector/mobile-mark-review.mjs';
import {readFileSync} from 'node:fs';
const browser=await chromium.launch({executablePath:execFileSync('which',['google-chrome'],{encoding:'utf8'}).trim(),args:['--no-sandbox']});
try{
 for(const [count,full,obtained,targetCount,term,termKey,expectedMark,lateObserver=false] of [
 [10,40,32,0,'1st Term','first',32],
 [75,300,250,0,'1st Term','first',250],
 [23,92,87,0,'1st Term','first',87],
 [75,300,250,10,'1st Term','first',33],
 [10,40,32,20,'2nd Term','second',64],
 [23,92,87,15,'Final Term','final',57],
 [10,40,32,0,'1st Term','first',32,true]
 ]){
 const targetFull=targetCount*4;
 const page=await browser.newPage({viewport:{width:360,height:700},isMobile:true,hasTouch:true});
 const html=`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}main{width:320px;overflow:hidden}table{width:1200px}td,th{min-width:90px;white-space:nowrap}</style><body><input disabled value="999990001 | Fictional School"><select id="ddlYear"><option>2083</option></select><select id="ddlClass"><option>3</option></select><select id="ddlTerm"><option>${term}</option></select><select id="ddlSections"><option>All</option></select><button id="load">Load</button><button id="save">Save</button><label><input id="english" type="checkbox" checked>English</label><label><input id="other" type="checkbox">Nepali</label><main></main><template><table><thead><tr><th rowspan="2"></th><th rowspan="2">S.N</th><th rowspan="2">Student Name</th><th rowspan="2">Regd. No.</th><th rowspan="2">Symbol No.</th><th colspan="4">English</th></tr><tr><th>IsAbsent</th><th>No. Of Learning Achievement</th><th>Full Marks</th><th>Obtained Learning Achievement</th></tr></thead><tbody><tr><td><input type="checkbox"></td><td>1</td><td>Fictional Student</td><td>12345</td><td>S1</td><td><input type="checkbox"></td><td><input type="number" value="${targetCount}"></td><td><span>${targetFull}</span></td><td><input type="number" max="${targetFull}" value="${targetCount?'':'0'}"></td></tr></tbody></table></template><script>window.saves=0;window.loads=0;document.querySelector('#save').onclick=()=>saves++;const render=()=>{document.querySelector('main').replaceChildren(document.querySelector('template').content.cloneNode(true));const row=document.querySelector('tbody tr');const count=row.cells[6].querySelector('input'),full=row.cells[7].querySelector('span'),om=row.cells[8].querySelector('input');window.fullWrites=0;full.addEventListener('input',()=>fullWrites++);full.addEventListener('change',()=>fullWrites++);count.addEventListener('input',()=>{full.textContent=String(Number(count.value)*4);om.max=full.textContent;});};const hide=()=>{render();const t=document.querySelector('table');while(t.tHead.rows[0].cells.length>5)t.tHead.rows[0].deleteCell(5);t.tHead.rows[1].replaceChildren();for(const row of t.tBodies[0].rows)while(row.cells.length>5)row.deleteCell(5);};document.querySelector('#load').onclick=()=>{loads++;const b=document.querySelector('#load');b.disabled=true;const select=document.querySelector('#ddlClass');const parent=select.parentNode,next=select.nextSibling;select.remove();setTimeout(()=>{parent.insertBefore(select,next);b.disabled=false;},100);};document.querySelector('#english').onchange=()=>{if(document.querySelector('#english').checked)render();else hide();};document.querySelector('#english').checked=false;hide();</script></body>`;
 await page.route('https://emis.cehrd.gov.np/**',r=>r.fulfill({contentType:'text/html',body:html}));
 await page.goto('https://emis.cehrd.gov.np/result-processing/result-entry');
 await page.evaluate(({auto,observer})=>{eval(auto)(document);window.obs=eval(observer)(true);},{auto:buildAutoOfficialScrollSource(),observer:buildMobileAttendanceObserverSource()});
 // User performs the official Load exactly once; the application only reads.
 await page.locator('#load').click();
 await page.waitForFunction(()=>!document.querySelector('#load').disabled);
 await page.evaluate(({reader})=>{let rejected=false;try{eval(reader)(obs.marksPreflight('999990001'),true);}catch{rejected=true;}if(!rejected)throw Error('Incomplete headings accepted');},{reader:buildReaderSource()});
 await page.locator('#english').check();
 await page.evaluate(({reader})=>{const p=obs.marksPreflight('999990001');const grid=eval(reader)(p,true);const confirmed=eval(reader)(obs.confirm());if(JSON.stringify(grid)!==JSON.stringify(confirmed)||loads!==1)throw Error('Manual Load proof / current form mismatch');},{reader:buildReaderSource()});
 if(lateObserver){
  await page.evaluate(async observer=>{obs.dispose();window.obs=eval(observer)(true);let rejected=false;try{obs.confirm();}catch(e){rejected=e.message==='LOAD_NOT_OBSERVED';}if(!rejected)throw Error('R03 not reproduced');const p=await obs.verifyCurrentForm('999990001');if(p.loadConfirmed||p.currentFormConfirmed!==true||loads!==1)throw Error('Attestation must not fabricate Load evidence');},buildMobileAttendanceObserverSource());
 }
 await page.waitForFunction(()=>document.querySelector('table')?.style.overflowX==='scroll');
 const range=await page.evaluate(()=>{const t=document.querySelector('table');return t.scrollWidth-t.clientWidth;});assert.ok(range>200);
 const session=await page.context().newCDPSession(page);
 const box=await page.locator('table').boundingBox();const y=Math.round(box.y+Math.min(30,box.height/2));
 await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:250,y}]});
 for(const x of [220,190,160,130,100,70])await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y}]});
 await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 await page.waitForFunction(()=>document.querySelector('table').scrollLeft>20);
 const result=await page.evaluate(async({reader,writer,review,transfer,assessment,expectedTerm})=>{
  eval(transfer);
  const proof=obs.confirm(),grid={...eval(reader)(proof),loadVerified:true};
  const owner={id:'fictional',schoolCode:'999990001',year:'2083',admin:true,active:true};
  const provider=async r=>{if(r.examTerm!==expectedTerm)throw Error('Wrong terminal saved marks requested');return {format:'SMSS-IEMIS-DIRECT-1',savedOnly:true,mode:'marks',examTerm:r.examTerm,grid:{context:r.context,columns:r.columns.map((c,i)=>({...c,index:i+4})),rows:[['1','Fictional Student','12345','S1','FALSE',...assessment]]}};};
  globalThis.__SMSS_IEMIS_READ_SAVED_V1__=provider;globalThis.__SMSS_IEMIS_MOBILE_SESSION_V1__=async()=>owner;
  const packet=await eval(review)({grid,selection:{sessionId:owner.id,schoolCode:owner.schoolCode,formFirst:true,overwrite:false},session:async()=>owner,readSaved:provider});
  if(!packet.handoff)throw Error('Expected verified handoff '+JSON.stringify(packet));
  const source=(await provider(packet.handoff.request)).grid;
  const observed=obs.observation();obs.dispose();
  const filled=await eval(writer)(observed,{handoff:packet.handoff,source,confirmed:true},()=>true);
  const row=document.querySelector('tbody tr');
  return {filled,conversions:packet.result.conversions,sourceValues:packet.result.sourceValues,term:packet.handoff.request.examTerm,count:row.cells[6].querySelector('input').value,full:row.cells[7].querySelector('span').textContent,fullWrites,mark:row.cells[8].querySelector('input').value,selected:row.cells[0].querySelector('input').checked,saves,loads,other:document.querySelector('#other').checked,scroll:document.querySelector('table').scrollLeft};
 },{reader:buildReaderSource().replace('observation.loadConfirmed!==true&&!(allowSnapshot','observation.loadConfirmed!==true&&observation.currentFormConfirmed!==true&&!(allowSnapshot'),writer:buildMobileWriterSource().replace('observation.loadConfirmed!==true&&!(allowSnapshot','observation.loadConfirmed!==true&&observation.currentFormConfirmed!==true&&!(allowSnapshot'),review:buildMobileMarkReviewSource(),transfer:readFileSync(new URL('../iemis-importer/transfer.js',import.meta.url),'utf8'),assessment:[count,full,obtained],expectedTerm:termKey});
 assert.equal(result.filled.filled,true);assert.equal(result.filled.saved,false);assert.equal(result.term,termKey);assert.equal(result.count,String(targetCount||count));assert.equal(result.full,String(targetFull||full));assert.equal(result.fullWrites,0);assert.equal(result.mark,String(expectedMark));assert.equal(result.sourceValues[0][2],full);if(targetFull&&targetFull!==full){assert.equal(result.conversions.length,1);assert.deepEqual([result.conversions[0].from,result.conversions[0].to,result.conversions[0].after],[full,targetFull,expectedMark]);}assert.equal(result.selected,true);assert.equal(result.saves,0);assert.equal(result.loads,1);assert.equal(result.other,false);assert.ok(result.scroll>20);
 console.log('PASS Chromium: '+(lateObserver?'R03 late observer explicit current-form recovery · ':'')+termKey+' saved source '+obtained+'/'+full+' -> IEMIS '+expectedMark+'/'+(targetFull||full)+'; one manual official Load only, exact current subject, dynamic target scale, zero Save (fictional)');
 await page.close();
 }
}finally{await browser.close();}
