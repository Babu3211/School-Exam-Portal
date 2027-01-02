// Real browser, actual local account login, invented data and no production server.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {bsToday} from '../../v47/bs-today.mjs';
import {admitDocId} from '../../v47/admit-card.mjs';
import {createExperimentalOfflineFinance,experimentalFinanceHandlers} from '../offline-finance-server.mjs';
import {emptyBook,cleanBook,bookForStorage} from '../../v47/salary-book-store.mjs';
import {emptyAccountBook} from '../../v47/accounts-store.mjs';
import {createExperimentalOfflineCards,experimentalCardHandlers} from '../offline-id-card-server.mjs';
import {createExperimentalOfflineReports,experimentalReportHandlers} from '../offline-report-server.mjs';
import {createExperimentalAdminMarksReplay} from '../offline-admin-marks-replay.mjs';
import {generateKeyPairSync} from 'node:crypto';
import {createRequire} from 'node:module';
import {createBackend,memoryStorage} from '../backend.mjs';
import {createAccounts,memoryAccounts} from '../accounts.mjs';
import {createService} from '../service.mjs';
import {encode,decode} from '../values.mjs';
import {createExperimentalProfileEdits} from '../offline-profile-edit-replay.mjs';
import {createExperimentalAcademicReplay,experimentalOfflineHandlers} from '../offline-academic-replay.mjs';
import {createExperimentalOfflineDevices,experimentalDeviceHandlers} from '../offline-device-server.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
const rules=readFileSync(new URL('../../v47/firestore.rules',import.meta.url),'utf8'),schoolId='999990096',uid='invented_offline_admin',scope={schoolId,uid},base='schools/'+schoolId,password='invented-only-password-47',phrase='different-local-vault-phrase-47';
const storage=memoryStorage(),backend=createBackend({rules,storage}),accounts=createAccounts({store:memoryAccounts()}),boss={unrestricted:true,auth:null};
const seed=(path,data)=>backend.commit(boss,[{op:'set',path,data:encode(data)}]);
await seed(base,{id:schoolId,active:true,rosterManifestMode:'ready',sparkReviewedClassSavesEnabled:true,name:'Invented School',iemisCode:schoolId});
await seed(base+'/members/'+uid,{schoolId,uid,role:'school_admin',active:true});
await seed(base+'/class_roster_manifests/8',{schoolId,classId:'8',version:1,ids:['pupil_a']});
await seed(base+'/students/pupil_a',{schoolId,class:'8',name:'Synthetic Pupil Directory Name',rollNo:'1',active:true,phone:'Excluded private phone'});
await seed(base+'/staff/staff_a',{schoolId,name:'Synthetic Staff Directory Name',position:'Teacher',subject:'Math',status:'Active',email:'excluded email'});
await accounts.create({uid,email:uid+'@example.invalid',password});
const signingKey=generateKeyPairSync('ec',{namedCurve:'prime256v1'}).privateKey,devices=createExperimentalOfflineDevices({storage,rules,signingKey,allowSchool:s=>s===schoolId,grantTtlMs:60000});
const opts={storage,rules,signingKey:new Uint8Array(32).fill(49),allowSchool:s=>s===schoolId};
const finance=createExperimentalOfflineFinance({...opts,signingKey});
const profiles=createExperimentalProfileEdits(opts),attendance=createExperimentalAcademicReplay(opts);
const cards=createExperimentalOfflineCards({...opts,signingKey});
const reports=createExperimentalOfflineReports({...opts,signingKey}),adminMarks=createExperimentalAdminMarksReplay(opts);
const admin={auth:{uid,token:{sub:uid,email:uid+'@example.invalid',email_verified:true}}},exam={classId:'8',subjectId:'math',examId:'1st'};
await seed(base+'/subjects/math',{schoolId,class:'8',name:'Mathematics',active:true,creditHour:4});
const admitYear=bsToday().slice(0,4)||'2083',admitDate=admitYear+'-09-15';
await seed(base+'/school_settings/'+admitDocId(admitYear,'1st'),{schoolId,year:admitYear,term:'1st',classes:{'8':{time:'11 AM',note:'Bring admit card',timeEn:'11 AM',noteEn:'Bring admit card',subjects:{math:{date:admitDate,off:false}}}}});
await seed(base+'/mark_settings/8_math_1st',{schoolId,...exam,id:'8_math_1st',active:true,components:[{key:'th',name:'Theory',fullMarks:50}]});
const markBasis=await adminMarks.adminMarksBasis(admin,{scope,selection:exam});
await adminMarks.replayAdminMarks(admin,{schema:1,id:crypto.randomUUID(),scope,module:'admin-marks',createdAt:Date.now(),basis:markBasis,payload:{selection:exam,drafts:[{studentId:'pupil_a',values:{th:42}}],confirmedDraft:true,confirmedReview:true,confirmedSave:true}});
 const fy='2083-84',salaryPath=base+'/salary_books/'+fy,accountPath=base+'/account_books/'+fy,monthPath=accountPath+'/months/09';
 const sampleSalary=emptyBook('2083/84');sampleSalary.staff=[{id:'salary_a',name:'Invented salary user',scale:38000,rank:'Primary',appType:'स्थायी',epfPercent:20,account:'private_salary_account',pan:'private_pan'}];
 const salary=cleanBook(sampleSalary),account=emptyAccountBook();account.banks[0].accountNo='private_school_account';
 await seed(salaryPath,{schoolId,fiscalYear:fy,version:1,book:bookForStorage(salary),updatedBy:uid,updatedAt:Date.now()});
 await seed(accountPath,{schoolId,fiscalYear:fy,version:1,book:account,updatedBy:uid,updatedAt:Date.now()});
 const salaryInput={fromMonth:9,toMonth:9,festivalOption:'no',staffIds:['salary_a']};
 const voucherInput={type:'expense',date:'2083-09-15',headId:account.heads.expense[0].id,mode:'bank',bankId:'main',source:'internal',amount:245000,tds:10000,party:'Invented voucher party',narration:'Invented expense draft'};
 const financeBefore=await backend.get(boss,[salaryPath,accountPath,monthPath]);
const service=createService({backend,accounts,more:{...experimentalDeviceHandlers(devices),...experimentalOfflineHandlers(attendance,null,{profiles}),...experimentalReportHandlers(reports),...experimentalCardHandlers(cards),...experimentalFinanceHandlers(finance)}});
const files=new Map(['offline-device-client.mjs','offline-marks-contract.mjs','offline-device-contract.mjs','offline-replay-contract.mjs','offline-profile-edit-contract.mjs','offline-report-contract.mjs','offline-id-card-contract.mjs','offline-finance-contract.mjs','offline-draft-vault.mjs','offline-attendance-sync.mjs'].map(name=>['/'+name,readFileSync(new URL('../'+name,import.meta.url))]));
for(const n of ['bs-today.mjs','nepal-date.mjs','class-scope.mjs','configured-mark-preflight.mjs'])files.set('/v47/'+n,readFileSync(new URL('../../v47/'+n,import.meta.url)));
const {build}=createRequire(import.meta.url)('esbuild');
const bundle=await build({entryPoints:[fileURLToPath(new URL('../offline-report-print.mjs',import.meta.url))],bundle:true,write:false,format:'esm',platform:'browser'});
files.set('/report-print-fixture.mjs',bundle.outputFiles[0].contents);
const cardsBundle=await build({entryPoints:[fileURLToPath(new URL('../offline-id-card-print.mjs',import.meta.url))],bundle:true,write:false,format:'esm',platform:'browser'});
files.set('/card-print-fixture.mjs',cardsBundle.outputFiles[0].contents);
const financeBundle=await build({entryPoints:[fileURLToPath(new URL('../offline-finance-preview.mjs',import.meta.url))],bundle:true,write:false,format:'esm',platform:'browser'});
files.set('/finance-preview-fixture.mjs',financeBundle.outputFiles[0].contents);
const server=createServer((req,res)=>{
 if(req.url.startsWith('/__smss/'))return void service(req,res);
 if(files.has(req.url)){res.writeHead(200,{'Content-Type':'text/javascript'});return res.end(files.get(req.url));}
 res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><title>Invented device fixture</title>');
});
server.listen(0,'127.0.0.1');await once(server,'listening');
const origin='http://127.0.0.1:'+server.address().port;let browser;
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.SMSS_CHROMIUM_PATH||undefined,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 let page=await context.newPage();await page.goto(origin);
 const params={scope,password,phrase,serverPublicKey:devices.publicKey,selection:{classId:'8',includeStaff:true}};
 const bootstrap=async(p,{login=true,create=false,consent=false}={})=>p.evaluate(async({scope,password,phrase,serverPublicKey,selection,login,create,consent})=>{
  window.config={scope,phrase,serverPublicKey,create,explicitConsent:consent};
  window.selection=selection;
  window.client=await import('/offline-device-client.mjs');
  window.transport=client.createOfflineDeviceTransport();
  window.clockShift=0;
  window.config.now=()=>Date.now()+clockShift;
  if(login){
   const r=await fetch('/__smss/accounts:signInWithPassword',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:scope.uid+'@example.invalid',password})});
   if(!r.ok)throw Error('Fixture login failed');
   window.session={...scope,token:(await r.json()).token};
  }
  window.getSession=async()=>window.session;
  window.device=await client.openExperimentalOfflineDevice(config);
 },{...params,login,create,consent});
 await bootstrap(page,{create:true,consent:true});
 await assert.rejects(page.evaluate(()=>device.directory()));
 const initial=await page.evaluate(()=>device.refresh({selection,getSession,transport,enroll:true,confirmEnrollment:true}));
 assert(initial.readOnly);assert.equal(initial.students[0].name,'Synthetic Pupil Directory Name');assert.equal(initial.staff[0].name,'Synthetic Staff Directory Name');
 assert(!JSON.stringify(initial).includes('Excluded private phone'));assert(!JSON.stringify(initial).includes('excluded email'));
 const prepared=await page.evaluate(async()=>{
  window.reportSelection={classId:'8',term:'1st'};
  window.prints=await import('/report-print-fixture.mjs');
  return device.downloadReport({selection:reportSelection,getSession,transport,confirmed:true});
 });
 assert.equal(prepared.selection.term,'1st');
 await page.evaluate(async()=>{
  window.cardPrint=await import('/card-print-fixture.mjs');
  window.cardSelection={kind:'teacher'};
  await device.downloadCards({selection:cardSelection,getSession,transport,confirmed:true});
 });
 const printCards=async(kind,paper,design)=>page.evaluate(async({kind,paper,design})=>{
  const selection=kind==='teacher'?{kind}:{kind,classId:'8'},frame=document.createElement('iframe');document.body.append(frame);
  const snapshot=await device.cachedCards(selection),id=snapshot.data.people[0].id;
  const info=await cardPrint.showOfflineCards({device,selection,frame,design,paper,language:'en',photos:new Map([[id,'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII=']])});
  let printed=0;frame.contentWindow.print=()=>{printed++};await cardPrint.printOfflineCards({device,frame});
  const d=frame.contentDocument,qr=d.querySelector('.wallet-qr svg, .st-qr svg'),card=d.querySelector('.wallet'),rect=card.getBoundingClientRect();
  const result={text:d.body.innerText,qr:!!qr,layout:card.dataset.design,printed,css:d.querySelector('style').textContent,photo:!!d.querySelector('img[src^="data:image/png"]'),width:rect.width,height:rect.height,sandbox:frame.getAttribute('sandbox'),issuedAt:info.issuedAt};
  cardPrint.clearOfflineCards(frame);frame.remove();return result;
 },{kind,paper,design});
 await context.setOffline(true);
 const teacherCard=await printCards('teacher','pvc','id-2');
 assert(teacherCard.qr&&teacherCard.photo&&teacherCard.printed===1&&teacherCard.text.includes('Synthetic Staff Directory Name')&&teacherCard.css.includes('size:85.6mm 54mm')&&teacherCard.width>teacherCard.height);
 await context.setOffline(false);
 await page.evaluate(async()=>{window.cardSelection={kind:'student',classId:'8'};await device.downloadCards({selection:cardSelection,getSession,transport,confirmed:true});});
 await assert.rejects(page.evaluate(()=>device.cachedCards({kind:'teacher'})));
 await page.evaluate(async()=>{
  window.admitSelection={kind:'admit',classId:'8',term:'1st'};
  await device.downloadCards({selection:admitSelection,getSession,transport,confirmed:true});
 });
 // Separate packet: preparing admit cards must not evict the student/teacher ID packet.
 assert.equal(await page.evaluate(async()=>(await device.cachedCards(cardSelection)).data.people.length),1);
 await page.evaluate(async({fy,salaryInput,voucherInput})=>{
  window.finPreview=await import('/finance-preview-fixture.mjs');
  window.salarySelect={kind:'salary',fy};window.accountsSelect={kind:'accounts',fy,month:9};
  window.salaryInput=salaryInput;window.voucherInput=voucherInput;
  for(const selection of [salarySelect,accountsSelect])await device.downloadFinance({selection,getSession,transport,confirmed:true});
 },{fy,salaryInput,voucherInput});
 const raw=await page.evaluate(async()=>{
  const db=await new Promise((ok,no)=>{const r=indexedDB.open('smss-v47-offline-device-experimental-v1');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});
  const rows=await new Promise((ok,no)=>{const r=db.transaction('device','readonly').objectStore('device').getAll();r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});db.close();
  const row=rows[0],plain=new TextDecoder().decode(row.grant.ciphertext);
  return {count:rows.length,cipherBytes:row.grant.ciphertext.byteLength,extractable:row.privateKey.extractable,hasPlain:plain.includes('Synthetic Pupil Directory Name')||JSON.stringify(row).includes('Synthetic Pupil Directory Name'),hasToken:JSON.stringify(row).includes(session.token),financeEncrypted:row.salary?.ciphertext?.byteLength>100&&row.accounting?.ciphertext?.byteLength>100&&!JSON.stringify(row).includes('private_salary_account'),admitEncrypted:row.admit?.ciphertext?.byteLength>100&&!JSON.stringify(row).includes('Bring admit card'),cardsEncrypted:row.cards?.ciphertext?.byteLength>100&&!JSON.stringify(row).includes('Excluded private phone'),reportEncrypted:row.report?.ciphertext?.byteLength>100&&!JSON.stringify(row).includes('OFFLINE COPY')};
 });
 assert.equal(raw.count,1);assert(raw.cipherBytes>100);assert.equal(raw.extractable,false);assert.equal(raw.hasPlain,false);assert.equal(raw.hasToken,false);assert(raw.reportEncrypted);assert(raw.cardsEncrypted);assert(raw.admitEncrypted);assert(raw.financeEncrypted);
 await page.evaluate(async()=>{
  const {openExperimentalDraftVault}=await import('/offline-draft-vault.mjs');
  const {createOfflineAttendanceTransport,createExperimentalAttendanceSync}=await import('/offline-attendance-sync.mjs');
  window.vault=await openExperimentalDraftVault({scope:config.scope,phrase:config.phrase,create:true});
  window.profileTransport=createOfflineAttendanceTransport({allowProfileEdits:true,device});
  window.profileSelection={kind:'student',id:'pupil_a',classId:'8'};
  window.profileBasis=await profileTransport.profileBasis({scope:config.scope,selection:profileSelection},session.token);
  window.statuses=[];
  window.coordinator=createExperimentalAttendanceSync({vault,scope:config.scope,getSession,transport:profileTransport,allowProfileEdits:true,onStatus:s=>statuses.push(s)});
 });
 await context.setOffline(true);
 assert.deepEqual(await page.evaluate(()=>device.directory()),initial);
 await assert.rejects(page.evaluate(()=>device.refresh({selection,getSession,transport})));
 const financeDrafts=await page.evaluate(async()=>{
  const s=await device.cachedFinance(salarySelect),a=await device.cachedFinance(accountsSelect);
  const payroll=finPreview.previewFinanceDraft(s,salaryInput),voucher=finPreview.previewFinanceDraft(a,voucherInput);
  const one=await device.saveFinanceDraft({selection:salarySelect,input:salaryInput,confirmed:true});
  const two=await device.saveFinanceDraft({selection:accountsSelect,input:voucherInput,confirmed:true});
  const d1=await device.readFinanceDraft(salarySelect),d2=await device.readFinanceDraft(accountsSelect);
  return {one,two,d1,d2,total:payroll.totals.netPayable,debit:voucher.debit,credit:voucher.credit,privateFields:JSON.stringify([s,a]).includes('private_')};
 });
 assert(financeDrafts.total>0&&financeDrafts.debit===245000&&financeDrafts.credit===245000&&!financeDrafts.privateFields);
 assert(financeDrafts.d1.status==='current'&&financeDrafts.d2.status==='current'&&!financeDrafts.one.postingAuthorized&&!financeDrafts.two.postingAuthorized);
 await assert.rejects(page.evaluate(()=>device.saveFinanceDraft({selection:salarySelect,input:salaryInput,confirmed:true}))); // no silent replacement
 assert.deepEqual(await backend.get(boss,[salaryPath,accountPath,monthPath]),financeBefore);
 const encryptedDraft=await page.evaluate(async()=>{
  const db=await new Promise((ok,no)=>{const r=indexedDB.open('smss-v47-offline-device-experimental-v1');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});
  const rows=await new Promise((ok,no)=>{const r=db.transaction('device','readonly').objectStore('device').getAll();r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});db.close();
  const row=rows[0];return row.salaryDraft?.ciphertext?.byteLength>100&&row.accountingDraft?.ciphertext?.byteLength>100&&!JSON.stringify(row).includes('Invented expense draft');
 });
 assert(encryptedDraft);
 await page.evaluate(()=>{
  window.financeStatuses=[];
  window.financeCoordinator=finPreview.createFinanceReviewCoordinator({device,selections:[salarySelect],getSession,transport,confirmed:true,onStatus:s=>financeStatuses.push(s)});
  financeCoordinator.start();
 });
 await context.setOffline(false);
 await page.waitForFunction(()=>financeStatuses.some(s=>s.status==='ready-for-online-review'),null,{timeout:10000});
 await page.evaluate(()=>financeCoordinator.stop());
 const ready=await page.evaluate(()=>device.reviewFinanceDraft({selection:salarySelect,getSession,transport,confirmed:true}));
 assert.equal(ready.status,'ready-for-online-review');assert.equal(ready.paymentAuthorized,false);
 // Simulate another user posting a new voucher online. The offline draft must
 // survive a changed version without any automatic posting/overwrite.
 await seed(monthPath,{schoolId,fiscalYear:fy,month:9,version:1,vouchers:[{narration:'Other online record'}],updatedBy:uid,updatedAt:Date.now()});
 const afterOtherOnline=await backend.get(boss,[salaryPath,accountPath,monthPath]);
 const conflictFinance=await page.evaluate(()=>device.reviewFinanceDraft({selection:accountsSelect,getSession,transport,confirmed:true}));
 assert(conflictFinance.status==='conflict'&&conflictFinance.id===financeDrafts.two.id&&!conflictFinance.postingAuthorized);
 assert.deepEqual(await backend.get(boss,[salaryPath,accountPath,monthPath]),afterOtherOnline);
 await context.setOffline(true);
 assert.equal(await page.evaluate(async()=>(await device.readFinanceDraft(accountsSelect)).status),'conflict');
 console.log('PASS Chromium encrypted offline salary and ordinary voucher drafts, fresh reconnect review, version conflict retained, no postings');
 const studentCard=await printCards('student','a4','id-1');
 assert(studentCard.qr&&studentCard.photo&&studentCard.printed===1&&studentCard.text.includes('Synthetic Pupil Directory Name')&&studentCard.css.includes('size:A4 portrait')&&studentCard.height>studentCard.width&&studentCard.sandbox==='allow-same-origin allow-modals');
 await assert.rejects(page.evaluate(()=>device.cachedCards({kind:'student',classId:'9'})));
 console.log('PASS Chromium offline student and teacher ID cards, original QR, local photo, A4/PVC explicit print, encrypted cache');
 const admitResult=await page.evaluate(async()=>{
  const frame=document.createElement('iframe');document.body.append(frame);
  const output=[];
  for(const form of ['simple','routine']){
   await cardPrint.showOfflineCards({device,selection:admitSelection,frame,form,language:'en'});
   let printed=0;frame.contentWindow.print=()=>{printed++};await cardPrint.printOfflineCards({device,frame});
   const doc=frame.contentDocument;
   output.push({text:doc.body.innerText,css:doc.querySelector('style').textContent,printed,layout:!!doc.querySelector(form==='simple'?'.page.quarters .xadmit':'.page.admits .admit'),sandbox:frame.getAttribute('sandbox')});
  }
  cardPrint.clearOfflineCards(frame);frame.remove();return output;
 });
 assert(admitResult[0].text.includes('ADMIT-CARD')&&admitResult[0].css.includes('size:A4 landscape')&&admitResult[0].layout&&admitResult[0].printed===1);
 assert(admitResult[1].text.includes('ADMIT CARD')&&admitResult[1].text.includes('Mathematics')&&admitResult[1].text.includes(admitDate)&&admitResult[1].css.includes('size:A4 portrait')&&admitResult[1].layout&&admitResult[1].printed===1);
 assert(admitResult.every(r=>r.text.toUpperCase().includes('SYNTHETIC PUPIL DIRECTORY NAME')&&r.sandbox==='allow-same-origin allow-modals'));
 await assert.rejects(page.evaluate(()=>device.cachedCards({...admitSelection,term:'2nd'})));
 console.log('PASS Chromium encrypted Offline Admit Cards both original A4 layouts, complete saved routine, isolated cache and explicit print');
 const result=await page.evaluate(async()=>{
  const cached=await device.cachedReport(reportSelection),frame=document.createElement('iframe');frame.id='offline-report';document.body.append(frame);
  const show=async id=>{
   await prints.showOfflineReport({device,selection:reportSelection,studentId:id,frame});
   for(let i=0;i<100;i++){
    const d=frame.contentDocument;if(d?.readyState==='complete'&&d.body?.innerText.toUpperCase().includes(id?'SYNTHETIC PUPIL DIRECTORY NAME':'GRADEWISE LEDGER')&&!!d.querySelector(id?'.smss-offline-copy':'.v46-ledger-heading'))break;
    await new Promise(r=>setTimeout(r,50));
   }
   let printed=0;frame.contentWindow.print=()=>{printed++};
   await prints.printOfflineReport({device,frame});
   if(printed!==1)throw Error('Explicit print helper not called');
   const d=frame.contentDocument;
   return {text:d.body.innerText,css:d.querySelector('style').textContent,sandbox:frame.getAttribute('sandbox'),csp:!!d.querySelector('meta[http-equiv="Content-Security-Policy"]')};
  };
  const sheet=await show('pupil_a'),ledger=await show(null);
  return {sheet,ledger,internal:cached.data.internalOnly,snapshotId:cached.snapshotId};
 });
 assert(result.internal);assert(/^[a-f0-9]{128}$/.test(result.snapshotId));assert(result.sheet.text.toUpperCase().includes('SYNTHETIC PUPIL DIRECTORY NAME'),result.sheet.text.slice(0,1000));assert(result.sheet.text.includes('OFFLINE COPY'));assert(result.sheet.css.includes('size:A4 portrait'));assert(result.sheet.sandbox==='allow-same-origin allow-modals'&&result.sheet.csp);
 assert(result.ledger.text.includes('GRADEWISE LEDGER'));assert(result.ledger.text.includes('OFFLINE COPY'));assert(result.ledger.text.includes('School Code: '+schoolId));assert(result.ledger.css.includes('size:A4'));
 await page.evaluate(()=>{const f=document.getElementById('offline-report');prints.clearOfflineReport(f);f.remove();});
 await assert.rejects(page.evaluate(()=>device.cachedReport({classId:'8',term:'2nd'})));
 console.log('PASS Chromium encrypted Offline Grade Sheet and Grade Ledger with original A4 print layout');
 // Prepare an encrypted profile change while truly offline, then sync using the
 // existing authorized account and proof of possession of the same device.
 const pending=await page.evaluate(async()=>{
  const id=await vault.add({module:'profile-edit',basis:profileBasis,payload:{selection:profileSelection,changes:{section:'B'},confirmed:true}});
  coordinator.start();return id;
 });
 assert.equal(decode((await backend.get(boss,[base+'/students/pupil_a']))[0].data).section,undefined);
 await context.setOffline(false);
 async function settle(id,kind){
  for(let i=0;i<100;i++){
   const found=await page.evaluate(async id=>(await vault.listSyncEntries()).find(e=>e.draft.id===id)?.settlement,id);
   if(found?.kind===kind)return found;
   await new Promise(r=>setTimeout(r,100));
  }
  throw Error('Profile settlement not received: '+JSON.stringify(await page.evaluate(()=>statuses)));
 }
 assert.equal((await settle(pending,'receipt')).receipt.result.atomic,true);
 assert.equal(decode((await backend.get(boss,[base+'/students/pupil_a']))[0].data).section,'B');
 await page.evaluate(async()=>{window.profileBasis=await profileTransport.profileBasis({scope:config.scope,selection:profileSelection},session.token);});
 await context.setOffline(true);
 const conflict=await page.evaluate(()=>vault.add({module:'profile-edit',basis:profileBasis,payload:{selection:profileSelection,changes:{section:'C'},confirmed:true}}));
 const current=decode((await backend.get(boss,[base+'/students/pupil_a']))[0].data);
 await seed(base+'/students/pupil_a',{...current,phone:'Changed online'});
 await context.setOffline(false);
 assert.equal((await settle(conflict,'review')).reason,'conflict');
 assert.equal(decode((await backend.get(boss,[base+'/students/pupil_a']))[0].data).section,'B');
 await page.evaluate(()=>{coordinator.stop();vault.lock();});
 console.log('PASS Chromium private-device offline profile edit, reconnect proof/receipt and stale edit retained');
 // Reload document from local fixture (not claiming an App Shell test here).
 await page.evaluate(()=>device.lock());await context.setOffline(false);await page.close();
 page=await context.newPage();await page.goto(origin);await bootstrap(page,{login:false});
 // Load the test module before disconnecting (the separate shell test covers
 // offline navigation); then reopen the device vault with no network/session.
 await page.evaluate(()=>device.lock());await context.setOffline(true);
 await page.evaluate(async()=>{window.device=await client.openExperimentalOfflineDevice(config);});
 assert.equal((await page.evaluate(()=>device.directory())).students[0].name,initial.students[0].name);
 assert.equal(await page.evaluate(async()=>(await device.cachedReport({classId:'8',term:'1st'})).data.sheets[0].name),initial.students[0].name);
 await assert.rejects(page.evaluate(async()=>{await client.openExperimentalOfflineDevice({...config,phrase:'wrong-local-passphrase'});}));
 await assert.rejects(page.evaluate(async()=>{await client.openExperimentalOfflineDevice({...config,scope:{...config.scope,uid:'different_account'}});}));
 await page.evaluate(()=>{clockShift=-10000;});await assert.rejects(page.evaluate(()=>device.directory()));await page.evaluate(()=>{clockShift=0;});
 await assert.rejects(page.evaluate(()=>device.directory())); // rollback suspicion remains locked
 await assert.rejects(page.evaluate(()=>device.cachedReport({classId:'8',term:'1st'})));
 // Renew after fresh login, then independently test expiration and persistent lock.
 await context.setOffline(false);await page.close();page=await context.newPage();await page.goto(origin);await bootstrap(page);
 await page.evaluate(()=>device.refresh({selection,getSession,transport}));
 await assert.rejects(page.evaluate(()=>device.cachedReport({classId:'8',term:'1st'}))); // old grant serial invalid
 await assert.rejects(page.evaluate(()=>device.cachedCards({kind:'student',classId:'8'})));
 await assert.rejects(page.evaluate(()=>device.cachedCards({kind:'admit',classId:'8',term:'1st'})));
 await assert.rejects(page.evaluate(()=>device.cachedFinance({kind:'salary',fy:'2083-84'})));
 const retainedFinance=await page.evaluate(()=>device.reviewFinanceDraft({selection:{kind:'accounts',fy:'2083-84',month:9},getSession,transport,confirmed:true}));
 assert.equal(retainedFinance.status,'conflict');assert.equal(retainedFinance.id,financeDrafts.two.id);
 await context.setOffline(true);await page.evaluate(()=>{clockShift=120000;});await assert.rejects(page.evaluate(()=>device.directory()));await page.evaluate(()=>{clockShift=0;});
 await assert.rejects(page.evaluate(()=>device.directory()));
 await page.evaluate(()=>device.suspend());await assert.rejects(page.evaluate(()=>device.directory()));
 // A local logout/suspension must remain locked after reopening until fresh online authentication.
 await page.evaluate(()=>device.lock());await context.setOffline(false);await page.close();page=await context.newPage();await page.goto(origin);await bootstrap(page);
 await assert.rejects(page.evaluate(()=>device.directory()));
 assert.equal((await page.evaluate(()=>device.refresh({selection,getSession,transport}))).students.length,1);
 // Server-side role revocation denies refresh and persists local suspension.
 await seed(base+'/members/'+uid,{schoolId,uid,role:'viewer',active:true});
 await assert.rejects(page.evaluate(()=>device.refresh({selection,getSession,transport})));
 await assert.rejects(page.evaluate(()=>device.directory()));
 // Owner can revoke even after role changes; no draft deletion. A new key requires explicit consent.
 await page.evaluate(()=>device.revoke({getSession,transport,confirmed:true}));
 await seed(base+'/members/'+uid,{schoolId,uid,role:'school_admin',active:true});
 await page.close();page=await context.newPage();await page.goto(origin);await bootstrap(page,{create:true,consent:true});
 const renewed=await page.evaluate(()=>device.refresh({selection,getSession,transport,enroll:true,confirmEnrollment:true}));
 assert.equal(renewed.students.length,1);
 // Tampering with encrypted snapshot is detected.
 await page.evaluate(async()=>{
  const db=await new Promise((ok,no)=>{const r=indexedDB.open('smss-v47-offline-device-experimental-v1');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});
  await new Promise((ok,no)=>{const t=db.transaction('device','readwrite'),s=t.objectStore('device'),r=s.getAll();t.oncomplete=ok;t.onerror=no;r.onsuccess=()=>{const row=r.result[0],b=new Uint8Array(row.grant.ciphertext);b[0]^=1;s.put({...row,grant:{...row.grant,ciphertext:b.buffer}});};});db.close();
 });
 await assert.rejects(page.evaluate(()=>device.directory()));
 await context.close();
 console.log('PASS Chromium encrypted directory: online login/enroll, offline read/reopen, wrong passphrase/account, clock rollback/expiry, persisted suspension, role revocation, re-enrollment, tamper rejection');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
