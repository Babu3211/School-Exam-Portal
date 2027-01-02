// End-to-end invented-data test: real V47 Rules/Save services, same-origin HTTP token,
// signed basis, browser IndexedDB encrypted draft, reconnect event and atomic receipt.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createBackend,memoryStorage} from '../backend.mjs';
import {createAccounts,memoryAccounts} from '../accounts.mjs';
import {createService} from '../service.mjs';
import {encode,decode} from '../values.mjs';
import {createExperimentalAcademicReplay,experimentalOfflineHandlers} from '../offline-academic-replay.mjs';
import {createExperimentalTeacherMarksReplay} from '../offline-teacher-marks-replay.mjs';
import {createExperimentalAdminMarksReplay} from '../offline-admin-marks-replay.mjs';
import {createExperimentalClassAttendanceReplay} from '../offline-class-attendance-replay.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
const schoolId='999990001',uid='invented_admin',root='schools/'+schoolId,scope={schoolId,uid},password='invented-only-password-47',phrase='separate-invented-offline-unlock-47';
const rules=readFileSync(new URL('../../v47/firestore.rules',import.meta.url),'utf8'),storage=memoryStorage(),backend=createBackend({rules,storage}),accounts=createAccounts({store:memoryAccounts()});
const boss={unrestricted:true,auth:null},admin={auth:{uid,token:{sub:uid,email:uid+'@example.invalid'}}};
const seed=(path,data)=>backend.commit(boss,[{op:'set',path,data:encode(data)}]);
const target=date=>root+'/attendance/'+date+'_pupil_1';
const row=(date,present)=>({studentId:'pupil_1',class:'8',date,present});
const current=async date=>(await backend.get(boss,[target(date)]))[0];
await seed(root,{id:schoolId,name:'Invented School',iemisCode:schoolId,active:true,rosterManifestMode:'ready',sparkReviewedClassSavesEnabled:true,sparkAssignedTeacherInternalSaveEnabled:true});
await seed(root+'/members/'+uid,{schoolId,uid,role:'school_admin',active:true});
await seed(root+'/students/pupil_1',{schoolId,id:'pupil_1',class:'8',active:true,nameEnglish:'Invented Student'});
await accounts.create({uid,email:uid+'@example.invalid',password});
const marksUid='invented_marks_teacher',marksScope={schoolId,uid:marksUid};
const marksSelection={classId:'8',subjectId:'math',examId:'1st'},marksPath=root+'/spark_reviewed_class_saves/8_math_1st';
await seed(root+'/students/pupil_2',{schoolId,id:'pupil_2',class:'8',active:true,nameEnglish:'Invented Student 2'});
await seed(root+'/members/'+marksUid,{schoolId,uid:marksUid,role:'teacher',active:true});
await seed(root+'/class_roster_manifests/8',{schoolId,classId:'8',version:1,ids:['pupil_1','pupil_2']});
await seed(root+'/subjects/math',{schoolId,class:'8',name:'Mathematics',active:true});
await seed(root+'/mark_settings/8_math_1st',{schoolId,...marksSelection,id:'8_math_1st',active:true,components:[{key:'th',name:'Theory',fullMarks:50}]});
await seed(root+'/teacher_assignments/'+schoolId+':'+marksUid+':8:math',{schoolId,uid:marksUid,classId:'8',subjectId:'math',active:true});
await accounts.create({uid:marksUid,email:marksUid+'@example.invalid',password});
const replay=createExperimentalAcademicReplay({storage,rules,signingKey:new Uint8Array(32).fill(47),allowSchool:s=>s===schoolId});
const marksReplay=createExperimentalTeacherMarksReplay({storage,rules,signingKey:new Uint8Array(32).fill(47),allowSchool:s=>s===schoolId});
const config={storage,rules,signingKey:new Uint8Array(32).fill(48),allowSchool:s=>s===schoolId};
const adminMarks=createExperimentalAdminMarksReplay(config),classAttendance=createExperimentalClassAttendanceReplay(config);
const service=createService({backend,accounts,more:experimentalOfflineHandlers(replay,marksReplay,{adminMarks,classAttendance})});
let lost=false,replayCalls=0,lostVersion;
const files=new Map(['offline-draft-vault.mjs','offline-replay-contract.mjs','offline-attendance-sync.mjs'].map(name=>['/'+name,readFileSync(new URL('../'+name,import.meta.url))]));
const server=createServer((req,res)=>{
  if(req.url.startsWith('/__smss/')){
    if(req.url==='/__smss/offline:attendanceReplay'){
      replayCalls++;
      if(!lost){
        // The first save commits, but the response is dropped. The original receipt must be
        // returned on retry without another academic write.
        let status,headers;
        const shim={headersSent:false,writeHead(n,h){status=n;headers=h;},end(body){
          if(status===200&&!lost){lost=true;void current('2027-01-01').then(r=>{lostVersion=r.version;res.destroy();});}
          else {res.writeHead(status,headers);res.end(body);}
        }};
        return void service(req,shim);
      }
    }
    return void service(req,res);
  }
  if(files.has(req.url)){res.writeHead(200,{'Content-Type':'text/javascript'});return res.end(files.get(req.url));}
  res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><title>Invented offline sync fixture</title>');
});
server.listen(0,'127.0.0.1');await once(server,'listening');
const base='http://127.0.0.1:'+server.address().port;
let browser;
try{
  browser=await chromium.launch({headless:true,executablePath:process.env.SMSS_CHROMIUM_PATH||undefined,args:['--no-sandbox']});
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  let page=await context.newPage();await page.goto(base);
  const init=async (p,create,owner=scope,allowTeacherMarks=false,allowAdminMarks=false,allowClassAttendance=false)=>p.evaluate(async({scope,password,phrase,create,allowTeacherMarks,allowAdminMarks,allowClassAttendance})=>{
    const r=await fetch('/__smss/accounts:signInWithPassword',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:scope.uid+'@example.invalid',password})});
    if(!r.ok)throw Error('Invented login failed');
    window.session={...scope,token:(await r.json()).token};
    const vault=await import('/offline-draft-vault.mjs'),sync=await import('/offline-attendance-sync.mjs');
    window.vault=await vault.openExperimentalDraftVault({scope,phrase,create});
    window.transport=sync.createOfflineAttendanceTransport({allowTeacherMarks,allowAdminMarks,allowClassAttendance});
    window.statuses=[];
    window.syncer=sync.createExperimentalAttendanceSync({scope,vault:window.vault,transport:window.transport,getSession:async()=>window.session,retryMs:100,allowTeacherMarks,allowAdminMarks,allowClassAttendance,onStatus:s=>statuses.push(s)});
  },{scope:owner,password,phrase,create,allowTeacherMarks,allowAdminMarks,allowClassAttendance});
  await init(page,true);
  const capture=async date=>page.evaluate(async ({scope,entry})=>{
    window.entry=entry;window.basis=await transport.basis({scope,entry},session.token);
  },{scope,entry:row(date,true)});
  const add=()=>page.evaluate(()=>vault.add({module:'attendance',basis,payload:entry}));
  // Playwright's predicate polling must not treat an unresolved Promise as a
  // truthy settlement; explicitly await each actual IndexedDB read.
  const waitSettlement=async(id,kind)=>{
    const deadline=Date.now()+20000;
    while(Date.now()<deadline){
      const found=await page.evaluate(async({id,kind})=>(await vault.listSyncEntries()).some(e=>e.draft.id===id&&e.settlement?.kind===kind),{id,kind});
      if(found)return;
      await new Promise(r=>setTimeout(r,50));
    }
    throw Error('Timed out waiting for '+kind+': '+JSON.stringify(await page.evaluate(async id=>({statuses:statuses.slice(-6),settlement:(await vault.listSyncEntries()).find(e=>e.draft.id===id)?.settlement?.kind??null}),id)));
  };
  const reconnect=async()=>{await context.setOffline(false);await page.evaluate(()=>window.dispatchEvent(new Event('online')));};

  await capture('2027-01-01');await context.setOffline(true);const id=await add();
  await page.evaluate(()=>syncer.start());
  assert.equal((await current('2027-01-01')).version,'0');
  await reconnect();await waitSettlement(id,'receipt');
  assert(lost&&replayCalls>=2);assert.equal((await current('2027-01-01')).version,lostVersion);
  assert.equal(decode((await current('2027-01-01')).data).present,true);
  assert.equal(await page.evaluate(async id=>(await vault.list()).some(d=>d.id===id),id),true);
  console.log('PASS real Chromium reconnect: offline encrypted attendance draft, dropped response, exact receipt retry');

  await capture('2027-01-02');await context.setOffline(true);const stale=await add();
  await backend.commit(admin,[{op:'set',path:target('2027-01-02'),data:encode({...row('2027-01-02',false),schoolId})}]);
  await reconnect();await waitSettlement(stale,'review');
  assert.equal(decode((await current('2027-01-02')).data).present,false);
  assert.equal(await page.evaluate(async id=>(await vault.listSyncEntries()).find(e=>e.draft.id===id).settlement.reason,stale),'conflict');
  const callsAfterConflict=replayCalls;
  await page.evaluate(()=>syncer.sync());
  assert.equal(replayCalls,callsAfterConflict); // no endless automatic conflict replays

  // A different active account must not send this account's pending operation.
  await capture('2027-01-03');await context.setOffline(true);const pending=await add();
  await page.evaluate(()=>{window.originalSession=session;window.session={...session,uid:'different_user'};});
  await reconnect();await page.waitForFunction(()=>statuses.some(s=>s.state==='login-required'));
  assert.equal((await current('2027-01-03')).version,'0');assert.equal(replayCalls,callsAfterConflict);
  // Close without uploading. Unlock on next foreground open and start: original operation syncs.
  await page.evaluate(()=>{syncer.stop();vault.lock();});await page.close();
  page=await context.newPage();await page.goto(base);await init(page,false);
  assert.equal(await page.evaluate(async id=>(await vault.listSyncEntries()).find(e=>e.draft.id===id).settlement.kind,id),'receipt');
  assert.equal(await page.evaluate(async id=>(await vault.listSyncEntries()).find(e=>e.draft.id===id).settlement.reason,stale),'conflict');
  await page.evaluate(()=>syncer.start());await waitSettlement(pending,'receipt');
  assert.equal(decode((await current('2027-01-03')).data).present,true);
  assert.equal(await page.evaluate(async()=>{const e=await vault.listSyncEntries();return e.length===3&&e.filter(x=>x.settlement.kind==='receipt').length===2;}),true);
  await page.evaluate(()=>{syncer.stop();vault.lock();});await page.close();
  console.log('PASS stale conflict retained, account switch blocked, close/reopen sync and durable encrypted settlements');

  // Opt-in assigned-teacher marks transport uses the same reconnect coordinator and vault.
  page=await context.newPage();await page.goto(base);await init(page,true,marksScope,true);
  await page.evaluate(async ({scope,selection})=>{
    window.basis=await transport.teacherMarksBasis({scope,selection},session.token);
    window.selection=selection;
  },{scope:marksScope,selection:marksSelection});
  await context.setOffline(true);
  const markId=await page.evaluate(()=>vault.add({module:'marks',basis,payload:{selection,drafts:[{studentId:'pupil_1',values:{th:42}},{studentId:'pupil_2',isAbsent:true}]}}));
  assert.equal((await backend.get(boss,[marksPath]))[0].version,'0');
  await page.evaluate(()=>syncer.start());await reconnect();await waitSettlement(markId,'receipt');
  const marks=decode((await backend.get(boss,[marksPath]))[0].data);
  assert.equal(marks.saveRevision,1);assert.equal(marks.draft.entries.pupil_1.values.th,42);assert.equal(marks.draft.entries.pupil_2.isAbsent,true);
  assert.equal(await page.evaluate(async id=>(await vault.listSyncEntries()).find(e=>e.draft.id===id).settlement.receipt.result.official,markId),false);
  await page.evaluate(()=>{syncer.stop();vault.lock();});
  await page.close();
  console.log('PASS assigned Teacher full-class marks: browser offline draft, reconnect, original Main Ledger, encrypted receipt, no publication');
  // Previously saved Teacher Main Ledger is reviewed and updated by the Admin
  // through the existing three-stage workflow, plus a whole-class attendance draft.
  page=await context.newPage();await page.goto(base);await init(page,false,scope,false,true,true);
  const classSelection={classId:'8',date:'2027-01-04'};
  await page.evaluate(async ({scope,marksSelection,classSelection})=>{
    window.adminBasis=await transport.adminMarksBasis({scope,selection:marksSelection},session.token);
    window.bulkBasis=await transport.classAttendanceBasis({scope,selection:classSelection},session.token);
  },{scope,marksSelection,classSelection});
  await context.setOffline(true);
  const [adminId,bulkId]=await page.evaluate(async ({marksSelection,classSelection})=>[
    await vault.add({module:'admin-marks',basis:adminBasis,payload:{selection:marksSelection,drafts:[{studentId:'pupil_1',values:{th:44}},{studentId:'pupil_2',isAbsent:true}],confirmedDraft:true,confirmedReview:true,confirmedSave:true}}),
    await vault.add({module:'class-attendance',basis:bulkBasis,payload:{selection:classSelection,confirmed:true,entries:[{studentId:'pupil_1',class:'8',date:classSelection.date,present:true},{studentId:'pupil_2',class:'8',date:classSelection.date,present:false}]}})
  ],{marksSelection,classSelection});
  assert.equal(decode((await backend.get(boss,[marksPath]))[0].data).saveRevision,1);
  assert.equal((await current(classSelection.date)).version,'0');
  await page.evaluate(()=>syncer.start());await reconnect();await waitSettlement(adminId,'receipt');await waitSettlement(bulkId,'receipt');
  const adminSaved=decode((await backend.get(boss,[marksPath]))[0].data);
  assert.equal(adminSaved.saveRevision,2);assert.equal(adminSaved.draft.entries[0].values.th,44);
  assert.equal(adminSaved.draft.format,'smss-v47-complete-class-draft-v1');
  const reviewed=decode((await backend.get(boss,[root+'/class_mark_draft_reviews/8_math_1st/revisions/r1']))[0].data);
  assert.equal(reviewed.reviewedBy,uid);
  const allRows=await backend.get(boss,[target(classSelection.date),root+'/attendance/'+classSelection.date+'_pupil_2']);
  assert.equal(allRows[0].version,allRows[1].version);assert.equal(decode(allRows[1].data).present,false);
  await page.evaluate(()=>{syncer.stop();vault.lock();});await context.close();
  console.log('PASS Admin Marks Draft/Review/Ledger and complete class attendance: encrypted offline drafts, foreground reconnect, verified atomic receipts');

}finally{
  await browser?.close();await new Promise(resolve=>server.close(resolve));
}
