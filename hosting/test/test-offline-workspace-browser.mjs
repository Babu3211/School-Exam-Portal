// Actual workspace DOM, same-origin pilot server and invented account, no live data.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {readFileSync} from 'node:fs';
import {generateKeyPairSync,createPublicKey,randomBytes} from 'node:crypto';
import {createRequire} from 'node:module';
import {createBackend,memoryStorage} from '../backend.mjs';
import {createAccounts,memoryAccounts} from '../accounts.mjs';
import {createService} from '../service.mjs';
import {encode,decode} from '../values.mjs';
import {createOfflinePilotHandlers} from '../offline-pilot-server.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
const sourceTest=process.env.SMSS_WORKSPACE_SOURCE_TEST==='1';
const schoolId='999990097',uid='invented_workspace_admin',scope={schoolId,uid},base='schools/'+schoolId,password='invented-only-password',phrase='invented-offline-phrase-47',date='2027-01-02';
const rules=readFileSync('v47/firestore.rules','utf8'),storage=memoryStorage(),backend=createBackend({rules,storage}),accounts=createAccounts({store:memoryAccounts()}),boss={unrestricted:true,auth:null};
const seed=(path,data)=>backend.commit(boss,[{op:'set',path,data:encode(data)}]);
await seed(base,{id:schoolId,active:true,rosterManifestMode:'ready',sparkReviewedClassSavesEnabled:true,sparkAssignedTeacherInternalSaveEnabled:true,name:'Invented School',iemisCode:schoolId});
await seed(base+'/members/'+uid,{schoolId,uid,role:'school_admin',active:true});
await seed(base+'/class_roster_manifests/8',{schoolId,classId:'8',version:1,ids:['pupil_a','pupil_b']});
for(const [id,name,rollNo] of [['pupil_a','Invented Student A','1'],['pupil_b','Invented Student B','2']])await seed(base+'/students/'+id,{schoolId,class:'8',name,rollNo,active:true});
const teacherUid='invented_workspace_teacher',teacherScope={schoolId,uid:teacherUid};
await seed(base+'/members/'+teacherUid,{schoolId,uid:teacherUid,role:'teacher',active:true});
const settings=(term,fullMarks=50)=>({schoolId,classId:'8',examId:term,subjectId:'math',id:'8_math_'+term,active:true,components:[{key:'th',name:'Theory',fullMarks}]});
for(const term of ['1st','2nd','3rd'])await seed(base+'/mark_settings/8_math_'+term,settings(term));
await seed(base+'/subjects/math',{schoolId,class:'8',name:'Mathematics',active:true});
await seed(base+'/subjects/science',{schoolId,class:'8',name:'Science',active:true});
await seed(base+'/teacher_assignments/'+[schoolId,teacherUid,'8','math'].join(':'),{schoolId,uid:teacherUid,classId:'8',subjectId:'math',active:true});
await accounts.create({uid,email:uid+'@example.invalid',password});
await accounts.create({uid:teacherUid,email:teacherUid+'@example.invalid',password});
const privateKey=generateKeyPairSync('ec',{namedCurve:'prime256v1'}).privateKey,publicKey=createPublicKey(privateKey).export({type:'spki',format:'der'}).subarray(-65).toString('hex');
const config={allowSchools:[schoolId],replayKey:randomBytes(32).toString('hex'),devicePrivateKey:privateKey.export({type:'pkcs8',format:'pem'})},site={publicKey};
assert.deepEqual(createOfflinePilotHandlers({storage,rules}),{});
assert.throws(()=>createOfflinePilotHandlers({storage,rules,site,config,inventedData:false}));
assert.throws(()=>createOfflinePilotHandlers({storage,rules,site:{publicKey:'04'+'0'.repeat(128)},config,inventedData:true}));
const more=createOfflinePilotHandlers({storage,rules,site,config,inventedData:true});
assert.equal(Object.keys(more).length,9);
const service=createService({backend,accounts,more});
const bundle=sourceTest?null:await createRequire(import.meta.url)('esbuild').build({entryPoints:['hosting/offline-workspace-client.mjs'],bundle:true,write:false,format:'esm',platform:'browser'});
const html=readFileSync('hosting/offline-workspace.html','utf8').replace('__PUBLIC_KEY__',publicKey).replace('__WORKSPACE_SCRIPT__','/workspace.mjs').replace('<script type="module" src="/workspace.mjs"></script>', '<script>globalThis.__SMSS_OFFLINE_FIXTURE__=true</script><script type="module">import {mountOfflineWorkspace} from "/workspace.mjs"; mountOfflineWorkspace({getSession:async()=>window.session||null});</script>');
const server=createServer((req,res)=>{
 if(req.url.startsWith('/__smss/'))return void service(req,res);
 if(req.url==='/workspace.mjs'){res.writeHead(200,{'Content-Type':'text/javascript'});return res.end(sourceTest?readFileSync('hosting/offline-workspace-client.mjs'):bundle.outputFiles[0].contents);}
 if(sourceTest&&/^\/offline-[a-z-]+\.mjs$/.test(req.url)){res.writeHead(200,{'Content-Type':'text/javascript'});return res.end(readFileSync('hosting'+req.url));}
 if(sourceTest&&/^\/v47\/(class-scope|configured-mark-preflight)\.mjs$/.test(req.url)){res.writeHead(200,{'Content-Type':'text/javascript'});return res.end(readFileSync('.'+req.url));}
 res.writeHead(200,{'Content-Type':'text/html'});res.end(html);
});
server.listen(0,'127.0.0.1');await once(server,'listening');
let browser;
try{
 browser=await chromium.launch({headless:true,args:['--no-sandbox'],executablePath:process.env.SMSS_CHROMIUM_PATH||undefined});
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const page=await ctx.newPage();await page.goto('http://127.0.0.1:'+server.address().port);
 await page.waitForFunction(()=>document.querySelector('#classId').options.length>0);
 await page.evaluate(async({scope,password})=>{
  const r=await fetch('/__smss/accounts:signInWithPassword',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:scope.uid+'@example.invalid',password})});
  if(!r.ok)throw Error('Fixture login failed');window.session={...scope,token:(await r.json()).token};
 },{scope,password});
 await page.locator('#classId').selectOption('8');await page.locator('#phrase').fill(phrase);await page.locator('#consent').check();await page.locator('#unlock').click();
 await page.waitForFunction(()=>document.querySelector('#directoryStatus').textContent.includes('2 students'));
 await page.locator('#date').fill(date);await page.locator('#prepare').click();await page.locator('#student-pupil_a').waitFor();
 await ctx.setOffline(true);
 await page.locator('#lock').click();await page.locator('#phrase').fill(phrase);await page.locator('#unlock').click();
 await page.locator('#student-pupil_a').waitFor(); // cached basis survived lock and offline unlock
 await page.locator('#student-pupil_a').selectOption('present');
 await page.locator('#save').click();await page.waitForFunction(()=>document.querySelector('#message').textContent.includes('Select every'));
 await page.locator('#student-pupil_b').selectOption('absent');await page.locator('#review').check();await page.locator('#save').click();
 await page.waitForFunction(()=>document.querySelector('#drafts').textContent.includes('Pending sync'));
 const paths=['pupil_a','pupil_b'].map(id=>base+'/attendance/'+date+'_'+id);
 assert((await backend.get(boss,paths)).every(r=>!r.data));
 await ctx.setOffline(false);
 await page.waitForFunction(()=>document.querySelector('#drafts').textContent.includes('Synced (server confirmed)'),{},{timeout:20000});
 const saved=await backend.get(boss,paths);assert.equal(decode(saved[0].data).present,true);assert.equal(decode(saved[1].data).present,false);
 // Admin: catalog, actual marks settings, offline reload, above-full-mark rejection,
 // three explicit approvals and atomic private draft + review + internal ledger receipt.
 await page.locator('#loadSubjects').click();
 await page.waitForFunction(()=>Array.from(document.querySelector('#marksSubject').options).some(o=>o.value==='math'));
 await page.locator('#marksSubject').selectOption('math');await page.locator('#marksTerm').selectOption('1st');await page.locator('#prepareMarks').click();
 await page.locator('#mark-status-pupil_a').waitFor();
 await ctx.setOffline(true);await page.locator('#lock').click();await page.locator('#phrase').fill(phrase);await page.locator('#unlock').click();
 await page.locator('#mark-status-pupil_a').waitFor();
 await page.locator('#mark-status-pupil_a').selectOption('marks');await page.locator('#mark-pupil_a-th').fill('51');
 await page.locator('#mark-status-pupil_b').selectOption('absent');
 await page.locator('#saveMarks').click();await page.waitForFunction(()=>document.querySelector('#message').textContent.includes('correct invalid'));
 await page.locator('#mark-pupil_a-th').fill('42');await page.locator('#marksReview').check();
 await page.locator('#saveMarks').click();await page.waitForFunction(()=>document.querySelector('#message').textContent.includes('Confirm all required'));
 await page.locator('#marksDraftConfirm').check();await page.locator('#marksLedgerConfirm').check();await page.locator('#saveMarks').click();
 await page.waitForFunction(()=>document.querySelector('#drafts').textContent.includes('Marks · math · 1st · Class 8 · Pending sync'));
 const markPath=term=>base+'/spark_reviewed_class_saves/8_math_'+term;
 assert(!(await backend.get(boss,[markPath('1st')]))[0].data);
 await ctx.setOffline(false);
 await page.waitForFunction(()=>document.querySelector('#drafts').textContent.includes('Marks · math · 1st · Class 8 · Synced'),{},{timeout:20000});
 const adminSaved=decode((await backend.get(boss,[markPath('1st')]))[0].data);
 assert.equal(adminSaved.draft.entries.find(r=>r.studentId==='pupil_a').values.th,42);
 assert.equal(adminSaved.draft.entries.find(r=>r.studentId==='pupil_b').isAbsent,true);
 assert((await backend.get(boss,[base+'/class_mark_draft_reviews/8_math_1st/revisions/r1']))[0].data);
 // Teacher gets only assigned subject; direct original internal ledger save in another term.
 const tc=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const tp=await tc.newPage();await tp.goto('http://127.0.0.1:'+server.address().port);
 await tp.waitForFunction(()=>document.querySelector('#classId').options.length>0);
 await tp.evaluate(async({scope,password})=>{
  const r=await fetch('/__smss/accounts:signInWithPassword',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:scope.uid+'@example.invalid',password})});
  if(!r.ok)throw Error('Fixture teacher sign-in failed');window.session={...scope,token:(await r.json()).token};
 },{scope:teacherScope,password});
 await tp.locator('#classId').selectOption('8');await tp.locator('#phrase').fill(phrase);await tp.locator('#consent').check();await tp.locator('#unlock').click();
 await tp.waitForFunction(()=>document.querySelector('#directoryStatus').textContent.includes('2 students'));
 await tp.locator('#loadSubjects').click();
 await tp.waitForFunction(()=>Array.from(document.querySelector('#marksSubject').options).some(o=>o.value==='math'));
 assert.deepEqual(await tp.locator('#marksSubject option').evaluateAll(opts=>opts.map(o=>o.value)),['','math']);
 const prepareTeacher=async term=>{
  await tp.locator('#marksSubject').selectOption('math');await tp.locator('#marksTerm').selectOption(term);await tp.locator('#prepareMarks').click();
  await tp.locator('#mark-status-pupil_a').waitFor();assert(await tp.locator('#adminMarkConfirmations').isHidden());
 };
 const teacherDraft=async()=>{
  await tp.locator('#mark-status-pupil_a').selectOption('marks');await tp.locator('#mark-pupil_a-th').fill('38');await tp.locator('#mark-status-pupil_b').selectOption('absent');await tp.locator('#marksReview').check();
  await tp.locator('#saveMarks').click();
 };
 await prepareTeacher('2nd');await tc.setOffline(true);await teacherDraft();
 await tp.waitForFunction(()=>document.querySelector('#drafts').textContent.includes('Marks · math · 2nd · Class 8 · Pending sync'));
 assert(!(await backend.get(boss,[markPath('2nd')]))[0].data);
 await tc.setOffline(false);
 await tp.waitForFunction(()=>document.querySelector('#drafts').textContent.includes('Marks · math · 2nd · Class 8 · Synced'),{},{timeout:20000});
 const teacherSaved=decode((await backend.get(boss,[markPath('2nd')]))[0].data);assert.equal(teacherSaved.draft.entries.pupil_a.values.th,38);assert.equal(teacherSaved.draft.entries.pupil_b.isAbsent,true);
 // Changed settings after offline preparation cannot silently overwrite or publish.
 await prepareTeacher('3rd');await tc.setOffline(true);await teacherDraft();
 await tp.waitForFunction(()=>document.querySelector('#drafts').textContent.includes('Marks · math · 3rd · Class 8 · Pending sync'));
 await seed(base+'/mark_settings/8_math_3rd',settings('3rd',60));await tc.setOffline(false);
 await tp.waitForFunction(()=>document.querySelector('#drafts').textContent.includes('Marks · math · 3rd · Class 8 · Review required: conflict'),{},{timeout:20000});
 assert(!(await backend.get(boss,[markPath('3rd')]))[0].data);await tc.close();
 await page.locator('#lock').click();assert.equal(await page.locator('#roster').textContent(),'');
 await page.locator('#phrase').fill('incorrect-separate-phrase');await page.locator('#unlock').click();
 await page.waitForFunction(()=>document.querySelector('#message').textContent.includes('Unable')||document.querySelector('#message').textContent.includes('Permission'));
 assert(await page.locator('#workspaceControls').isHidden());
 console.log('PASS: opt-in pilot, actual mobile workspace DOM, encrypted offline unlock, complete attendance, Admin/assigned Teacher marks, component maxima, distinct approvals, stale settings conflict, reconnect receipt and wrong-passphrase rejection');
}finally{await browser?.close();server.close();}
