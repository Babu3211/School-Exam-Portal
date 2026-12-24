// Excel sample, upload and export of the Students and Teacher/Staff pages, inside the portal:
// real Chromium, canonical V47 Rules and synthetic data only.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {once} from 'node:events';
import {mkdtemp,writeFile,readFile,rm,mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {recordWorkbook} from '../record-excel-file.mjs';
import {STUDENT_FILE_HEADERS,STUDENT_FILE_EXTRA_HEADERS} from '../v46-student-excel-schema.mjs';
import {nepaliName} from '../nepali-name.mjs';
import {V46_STAFF_EXCEL_HEADERS} from '../v46-staff-excel-schema.mjs';
import {createV47ApiServer} from '../../src/v47/node-api-server.mjs';
import {createV47StaticHandler} from '../../v47-runtime/static-handler.mjs';
const projectId='demo-smss-v47-browser';
if(process.env.GCLOUD_PROJECT!==projectId||process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8081'||process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9099')
 throw Error('Refuse browser E2E without exact synthetic project and local emulators');
const requireAdmin=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
const {initializeApp,deleteApp}=requireAdmin('firebase-admin/app');
const app=initializeApp({projectId},'records-excel-e2e');
const admin=requireAdmin('firebase-admin/auth').getAuth(app),db=requireAdmin('firebase-admin/firestore').getFirestore(app);
const sid='33333005',base='schools/'+sid,password='Synthetic-Test-Only-47!',email=u=>u+'@example.invalid',shots='v47-online-result-artifacts';
let browser,server;const temp=await mkdtemp(resolve('.v47-records-sdk-'));
const FULL=[...STUDENT_FILE_HEADERS,...STUDENT_FILE_EXTRA_HEADERS],kid=o=>FULL.map(h=>o[h]??''),person=o=>V46_STAFF_EXCEL_HEADERS.map(h=>o[h]??'');
const file=async(name,headers,rows)=>({name,mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(await recordWorkbook({sheetName:'List',headers,rows}).arrayBuffer())});
try{
 await db.doc(base).set({id:sid,iemisCode:sid,name:'Excel Synthetic School',active:true,rosterManifestMode:'ready',academicWriteFrozen:false,sparkReviewedClassSavesEnabled:true});
 for(const [uid,role] of [['xl-admin','school_admin'],['xl-viewer','viewer']]){await admin.createUser({uid,email:email(uid),password});await db.doc(base+'/members/'+uid).set({uid,schoolId:sid,role,active:true})}
 const old={schoolId:sid,class:'1',name:'Asha Rai',rollNo:'1',studentIemisId:'0000000101',active:true,fatherName:'Bir Rai'};
 const old2={schoolId:sid,class:'1',name:'Binod Thapa',rollNo:'2',active:true};
 await db.doc(base+'/students/old1').set(old);await db.doc(base+'/students/old2').set(old2);
 for(const c of ['ECD','LKG','UKG',...Array.from({length:12},(_,i)=>String(i+1))])await db.doc(base+'/class_roster_manifests/'+c).set({schoolId:sid,classId:c,version:1,ids:c==='1'?['old1','old2']:[],names:c==='1'?{old1:'Asha Rai',old2:'Binod Thapa'}:{}});
 for(const [id,name] of [['opt1','Optional I Mathematics'],['opt2','Optional II Computer']])await db.doc(base+'/subjects/'+id).set({schoolId:sid,class:'9',name,creditHour:4,active:true});
 const oldStaff={schoolId:sid,staffId:'T-01',name:'Gita Magar',nameEnglish:'Gita Magar',nameNepali:'गीता मगर',position:'Teacher',phone:'9800000001',authUid:'someone'};
 await db.doc(base+'/staff/old').set(oldStaff);
 const sources={
  'firebase-app.js':"export * from 'firebase/app';",
  'firebase-auth.js':"export * from 'firebase/auth'; import {getAuth as actual,connectAuthEmulator} from 'firebase/auth'; const seen=new WeakSet(); export function getAuth(app){const auth=actual(app);if(!seen.has(auth)){connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});seen.add(auth)}return auth}",
  'firebase-firestore.js':"export * from 'firebase/firestore'; import {getFirestore as actual,connectFirestoreEmulator} from 'firebase/firestore'; const seen=new WeakSet(); export function getFirestore(app){const db=actual(app);if(!seen.has(db)){connectFirestoreEmulator(db,'127.0.0.1',8081);seen.add(db)}return db}"
 };
 for(const [n,s] of Object.entries(sources))await writeFile(join(temp,n),s);
 const out=join(temp,'out'),root=resolve('v47/dist');
 await build({entryPoints:Object.keys(sources).map(n=>join(temp,n)),outdir:out,bundle:true,splitting:true,format:'esm',platform:'browser',target:'es2022',logLevel:'warning'});
 server=createV47ApiServer({auth:admin,firestore:db,publicationEnabled:false,staticHandler:await createV47StaticHandler(root)});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const origin='http://127.0.0.1:'+server.address().port,cdn='https://www.gstatic.com/firebasejs/11.10.0/';
 const config='export const V47_FIREBASE_CONFIG=Object.freeze('+JSON.stringify({apiKey:'fake-api-key',authDomain:projectId+'.firebaseapp.com',projectId,appId:'1:123:web:synthetic'})+');';
 browser=await chromium.launch({headless:true});
 const session=async options=>{
  const context=await browser.newContext({serviceWorkers:'block',acceptDownloads:true,...options});
  await context.route('**/*',async route=>{
   const url=route.request().url();
   if(url.startsWith(cdn)){const n=url.slice(cdn.length);return /^[A-Za-z0-9_-]+\.js$/.test(n)?route.fulfill({contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:await readFile(join(out,n))}):route.abort()}
   if(url===origin+'/v47-firebase-config.mjs')return route.fulfill({contentType:'application/javascript',body:config});
   if(url===origin+'/school-firebase-client.mjs')return route.fulfill({contentType:'application/javascript',body:(await readFile(join(root,'school-firebase-client.mjs'),'utf8')).replaceAll('smss-exam-portal-v47',projectId)});
   return /^http:\/\/127\.0\.0\.1:(8081|9099)\//.test(url)||url.startsWith(origin+'/')?route.continue():route.abort();
  });
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(20000);
  return {context,page,errors};
 };
 await mkdir(shots,{recursive:true});
 const enter=async(uid,options)=>{
  const s=await session(options),q=s.page;await q.goto(origin+'/');await q.waitForFunction(()=>!document.getElementById('dashboardLogin').disabled);
  await q.locator('#dashboardSchool').fill(sid);await q.locator('#dashboardEmail').fill(email(uid));await q.locator('#dashboardPassword').fill(password);await q.locator('#dashboardLogin').click();
  await q.waitForFunction(()=>!document.getElementById('verifiedSidebar').hidden);
  return {...s,open:href=>q.evaluate(h=>document.querySelector('a[href="'+h+'"]').click(),href)};
 };
 const save=async(q,button,go=true)=>{const said=[];const on=d=>{said.push(d.type());return go?d.accept():d.dismiss()};q.on('dialog',on);await button.click();if(go)for(let i=0;i<200&&said.at(-1)!=='alert';i++)await q.waitForTimeout(100);q.off('dialog',on);return said};
 const download=async(q,button)=>{const wait=q.waitForEvent('download');await button.click();const d=await wait;return {name:d.suggestedFilename(),bytes:[...await readFile(await d.path())]}};
 const table=(q,bytes)=>q.evaluate(async b=>{const {readV47StudentXlsx}=await import('/read-v47-student-xlsx.mjs');return readV47StudentXlsx(new File([new Uint8Array(b)],'x.xlsx'),{columns:60,everyday:true})},bytes);
 const list=async name=>(await db.collection(base+'/'+name).get()).docs.map(d=>({id:d.id,...d.data()}));
 const a=await enter('xl-admin',{viewport:{width:390,height:844}}),p=a.page,wide=async()=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'no sideways page scroll');
 // Students
 await a.open('./students.html');const s=p.locator('#nativeStudents');await s.locator('#students tr').first().waitFor();
 for(const id of ['addStudentAction','exportExcel','studentExcelAction','sampleExcel','refresh'])assert.ok(await s.locator('#'+id).isVisible(),id);
 await wide();await p.waitForTimeout(2500);await p.screenshot({path:shots+'/excel-students-phone.png'});
 const sample=await download(p,s.locator('#sampleExcel'));assert.equal(sample.name,'Students_Sample.xlsx');
 assert.deepEqual((await table(p,sample.bytes))[0].filter(Boolean),[...STUDENT_FILE_HEADERS]);
 const chooser=p.waitForEvent('filechooser');await s.locator('#studentExcelAction').click();
 const rows=[
  {'S.N':'1','Student Name':'Asha Rai','Class':'1','Student IEMIS Id':'0000000101','Father Name':'Somebody Else'},
  {'S.N':'2','Student Name':'binod thapa','Class':'Class 1'},
  {'S.N':'3','Student Name':'Chandra Magar','Class':'१','Guardian Contact Number':'098000000','DOB':'62098','Student Name in Nepali':'चन्द्र मगर'},
  {'S.N':'4','Student Name':'Dawa Sherpa','Class':'1','Admission Number':'A-4'},
  {'S.N':'2','Student Name':'Eka Rai','Class':'1'},
  {'S.N':'9','Student Name':'Fulmaya Tamang','Class':'13'},
  {'S.N':'1','Student Name':'Gopal Khadka','Class':'9','Optional Subject I':'optional i mathematics','Optional Subject II':'Optional II Computer'},
  {'S.N':'2','Student Name':'Hira Bista','Class':'9','Optional Subject I':'Astronomy'},
  {'S.N':'77'}];
 const upload=await file('students.xlsx',FULL,rows.map(kid));
 await (await chooser).setFiles(upload);
 const button=s.locator('#saveStudentImport');await button.waitFor();assert.equal(await button.textContent(),'4 विद्यार्थी थप्नुहोस्');
 assert.match(await s.locator('.upload-counts').textContent(),/सच्याउनुपर्ने: 2 जना.*नयाँ, थपिन्छ: 4 जना.*पहिले नै छ, छोडिन्छ: 2 जना/);
 assert.match(await s.locator('#importResults').textContent(),/कक्षा "13" मिलेन.*"Astronomy" मिलेन/s);
 await wide();await p.screenshot({path:shots+'/excel-students-upload-phone.png',fullPage:true});
 await save(p,button,false);assert.equal((await list('students')).length,2,'cancel saves nothing');
 assert.deepEqual(await save(p,button),['confirm','confirm','alert']);
 await s.locator('#message').filter({hasText:'4 नयाँ विद्यार्थी थपिए। सच्याउनुपर्ने 2'}).waitFor();
 const now=await list('students'),by=n=>now.find(x=>x.name===n);assert.equal(now.length,6);
 {const {id,...x}=by('Chandra Magar');assert.deepEqual(x,{schoolId:sid,active:true,name:'Chandra Magar',class:'1',phone:'098000000',dob:'2070-01-05',studentNameNepali:'चन्द्र मगर'})}
 assert.deepEqual([by('Gopal Khadka').optionalSubject1,by('Gopal Khadka').optionalSubject2],['Optional I Mathematics','Optional II Computer']);
 assert.deepEqual((await db.doc(base+'/students/old1').get()).data(),old);assert.deepEqual((await db.doc(base+'/students/old2').get()).data(),old2);
 const roster=(await db.doc(base+'/class_roster_manifests/1').get()).data();assert.equal(roster.version,4);assert.equal(by('Dawa Sherpa').studentNameNepali,nepaliName('Dawa Sherpa'));assert.deepEqual(Object.values(roster.names).sort(),['Asha Rai','Binod Thapa','Chandra Magar','Dawa Sherpa','Eka Rai']);
 const nine=(await db.doc(base+'/class_roster_manifests/9').get()).data();
 for(const id of ['opt1','opt2']){const e=(await db.doc(base+'/elective_roster_manifests/9_'+id).get()).data();assert.deepEqual([e.ids,e.classVersion],[nine.ids,nine.version],'optional subject list follows')}
 // The same file again adds nobody.
 const choose=async f=>{if(await s.locator('#importArea').isHidden())await s.locator('#studentExcelAction').click();await s.locator('#importXlsx').setInputFiles(f);await s.locator('.upload-counts span').first().waitFor()};
 await choose(upload);assert.match(await s.locator('.upload-counts').textContent(),/छोडिन्छ: 6 जना/);assert.equal(await button.isVisible(),false);
 // A stop midway keeps what was saved; the same file then adds only the rest.
 const more=await file('more.xlsx',FULL,['Indra Lama','Jyoti Karki','Kiran Oli'].map((n,i)=>kid({'S.N':String(i+1),'Student Name':n,Class:'2'})));
 await choose(more);let commits=0;const stop=r=>++commits>=2?r.abort():r.continue();
 await p.route('**/__smss/commit',stop);const yes=d=>d.accept();p.on('dialog',yes);await button.click();
 await s.locator('#importSummary').filter({hasText:'3 मध्ये 1 विद्यार्थी थपिए'}).waitFor();p.off('dialog',yes);await p.unroute('**/__smss/commit',stop);
 assert.equal((await list('students')).filter(x=>x.class==='2').length,1);
 await s.locator('#importXlsx').setInputFiles(more);await button.waitFor();assert.equal(await button.textContent(),'2 विद्यार्थी थप्नुहोस्');await save(p,button);
 await s.locator('#message').filter({hasText:'2 नयाँ विद्यार्थी थपिए।'}).waitFor();assert.equal((await list('students')).filter(x=>x.class==='2').length,3);
 // A file that is not ours, and a file without the headings.
 await s.locator('#studentExcelAction').click();await s.locator('#importXlsx').setInputFiles({name:'old.xls',mimeType:'application/vnd.ms-excel',buffer:Buffer.from('not excel')});
 await s.locator('#importSummary').filter({hasText:'.xlsx) फाइल छान्नुहोस्'}).waitFor();
 await s.locator('#importXlsx').setInputFiles(await file('x.xlsx',['Colour'],[['Red']]));await s.locator('#importSummary').filter({hasText:'शीर्षक भेटिएन'}).waitFor();
 await s.locator('#importArea .student-back').click();
 // Export: the chosen class, or everyone; what comes out can go back in.
 await s.locator('#studentClassFilter').selectOption('1');await s.locator('#students tr').nth(3).waitFor();
 const one=await download(p,s.locator('#exportExcel'));assert.equal(one.name,'Students_2083_1.xlsx');
 const oneTable=await table(p,one.bytes);assert.deepEqual(oneTable.slice(1).map(r=>[r[0],r[4],r[9]]),[['1','Asha Rai','1'],['2','Binod Thapa','1'],['3','Chandra Magar','1'],['4','Dawa Sherpa','1'],['5','Eka Rai','1']]);
 await s.locator('#studentClassFilter').selectOption('all');await s.locator('#exportAllExcel:enabled').waitFor();
 const all=await download(p,s.locator('#exportAllExcel'));assert.equal(all.name,'Students_2083_All.xlsx');assert.equal((await table(p,all.bytes)).length,10);
 await choose({name:all.name,mimeType:upload.mimeType,buffer:Buffer.from(all.bytes)});assert.equal(await s.locator('.upload-counts').textContent(),'पहिले नै छ, छोडिन्छ: 9 जना');
 // A class list as IEMIS gives it, unchanged: its file name, ECD/PPC, double spaces and NaN.
 {const iemis=await file('Students_2083_ECDPPC.xlsx',STUDENT_FILE_HEADERS,['Lalit  Rai','Mina  Oli'].map((n,i)=>STUDENT_FILE_HEADERS.map(h=>({'S.N':String(i+1),'IEMIS Code':sid,'Student IEMIS Id':'000000020'+i,'Student Name':n,Class:'ECD/PPC',DOB:'2079-1-5',Age:'NaN','Guardian Contact Number':'NaN'})[h]??'')));
 await choose(iemis);assert.equal(await button.textContent(),'2 विद्यार्थी थप्नुहोस्');await save(p,button);await s.locator('#message').filter({hasText:'2 नयाँ विद्यार्थी थपिए।'}).waitFor();
 const {id,...x}=(await list('students')).find(k=>k.name==='Lalit Rai');assert.deepEqual(x,{schoolId:sid,active:true,name:'Lalit Rai',class:'ECD',dob:'2079-01-05',studentIemisId:'0000000200',studentNameNepali:nepaliName('Lalit Rai')});
 assert.equal(await s.locator('#studentClassFilter').inputValue(),'ECD');await s.locator('#exportExcel:enabled').waitFor();const back=await download(p,s.locator('#exportExcel'));assert.equal(back.name,'Students_2083_ECDPPC.xlsx');
 const sheet=(await table(p,back.bytes)).map(r=>r.slice(0,21));assert.deepEqual(sheet[0],[...STUDENT_FILE_HEADERS]);assert.deepEqual([sheet[1][2],sheet[1][4],sheet[1][9]],['Excel Synthetic School','Lalit Rai','ECD/PPC']);await choose(iemis);assert.match(await s.locator('.upload-counts').textContent(),/छोडिन्छ: 2 जना/);}
 // The list is A to Z and the roll number is the place in it; the Nepali name is written from the English one.
 await s.locator('#importArea .student-back').click();await s.locator('#studentClassFilter').selectOption('1');await s.locator('#students tr').nth(4).waitFor();
 const seen=()=>s.locator('#students tr').evaluateAll(l=>l.map(r=>[...r.cells].slice(0,3).map(c=>c.textContent).join(' ')));
 await s.locator('#addStudentAction').click();assert.equal(await s.locator('#newRoll').count(),0);
 await s.locator('#newName').pressSequentially('Bikash Lama');const nepali=s.locator('[data-student-field="studentNameNepali"]');assert.equal(await nepali.inputValue(),nepaliName('Bikash Lama'));assert.ok(await nepali.isVisible());
 await wide();await p.screenshot({path:shots+'/student-add-phone.png'});await save(p,s.locator('#createStudent'));
 await s.locator('#students tr').nth(5).waitFor();assert.deepEqual(await seen(),['1 1 Asha Rai','2 2 Bikash Lama','3 3 Binod Thapa','4 4 Chandra Magar','5 5 Dawa Sherpa','6 6 Eka Rai']);
 // Corrected English spelling: a made Nepali name follows, one typed by hand stays.
 const edit=n=>s.locator('#students tr').filter({hasText:n}).getByRole('button',{name:'Edit',exact:true}).click(),box=s.locator('[data-edit-student-profile="studentNameNepali"]');
 await edit('Bikash Lama');await s.locator('#editName').fill('Yam Lama');assert.equal(await box.inputValue(),nepaliName('Yam Lama'));await save(p,s.locator('#saveStudentEdit'));
 await s.locator('#students tr').filter({hasText:'Yam Lama'}).waitFor();assert.deepEqual(await seen(),['1 1 Asha Rai','2 2 Binod Thapa','3 3 Chandra Magar','4 4 Dawa Sherpa','5 5 Eka Rai','6 6 Yam Lama']);
 await edit('Yam Lama');await box.fill('हातले लेखेको');await s.locator('#editName').fill('Yam Lamaa');assert.equal(await box.inputValue(),'हातले लेखेको');await s.locator('#cancelStudentEdit').click();
 // Students registered earlier without a Nepali name: all at once, after a look.
 const names=s.locator('#nepaliNamesAction');assert.equal(await names.textContent(),'नेपाली नाम बनाउने (२)');await names.click();
 const made=s.locator('.nepali-names input');assert.deepEqual(await made.evaluateAll(l=>l.map(i=>i.value)),[nepaliName('Asha Rai'),nepaliName('Binod Thapa')]);
 await made.nth(1).fill('विनोद थापा');await wide();await p.screenshot({path:shots+'/nepali-names-phone.png'});await s.locator('.save-names').click();
 await s.locator('#message').filter({hasText:'2 विद्यार्थीको नेपाली नाम सुरक्षित भयो।'}).waitFor();assert.equal(await names.isVisible(),false);
 assert.deepEqual((await db.doc(base+'/students/old1').get()).data(),{...old,studentNameNepali:nepaliName('Asha Rai')});assert.deepEqual((await db.doc(base+'/students/old2').get()).data(),{...old2,studentNameNepali:'विनोद थापा'});
 await s.locator('.student-table-scroll').evaluate(e=>{e.scrollLeft=0});await p.waitForTimeout(300);await p.screenshot({path:shots+'/student-list-phone.png'});
 await s.locator('#studentClassFilter').selectOption('all');await s.locator('#students tr').nth(9).waitFor();assert.deepEqual((await seen()).slice(7,10),['8 6 Yam Lama','9 1 Indra Lama','10 2 Jyoti Karki']);await s.locator('#studentExcelAction').click();
 console.log('PASS Students: A to Z, automatic roll numbers, Nepali name from the English one, missing Nepali names for a whole class');
 console.log('PASS Students Excel: sample, reviewed upload, only new students, roster and optional lists, stop and resume, export of a class and of all');
 // Teacher / Staff
 await s.locator('#importArea .student-back').click();await a.open('./staff.html');const t=p.locator('#nativeStaff');await t.locator('#staffRows tr').first().waitFor();
 for(const id of ['addStaffAction','exportAll','staffExcelAction','downloadStaffTemplate','refresh'])assert.ok(await t.locator('#'+id).isVisible(),id);
 for(const id of ['staffAddArea','staffEditArea','staffImportArea'])assert.equal(await t.locator('#'+id).isVisible(),false);
 await wide();await p.screenshot({path:shots+'/excel-staff-phone.png'});
 const staffSample=await download(p,t.locator('#downloadStaffTemplate'));assert.equal(staffSample.name,'Teacher-Staff-Sample.xlsx');assert.deepEqual((await table(p,staffSample.bytes))[0].slice(0,11),[...V46_STAFF_EXCEL_HEADERS]);
 const H=V46_STAFF_EXCEL_HEADERS,staffFile=await file('staff.xlsx',H,[
  {[H[0]]:'T-01',[H[2]]:'Gita Magar',[H[3]]:'Changed Address'},{[H[0]]:'T-01',[H[2]]:'Hari Rai'},
  {[H[2]]:'Ram Bahadur Thapa',[H[4]]:'माध्यमिक द्वितीय',[H[5]]:'62098',[H[6]]:'स्थायी',[H[9]]:'0980000002'},{[H[0]]:'0007',[H[2]]:'Sita Karki'},{[H[1]]:'मात्र नेपाली'}].map(person));
 const open=p.waitForEvent('filechooser');await t.locator('#staffExcelAction').click();await (await open).setFiles(staffFile);
 const add=t.locator('#saveStaffImport');await add.waitFor();assert.equal(await add.textContent(),'2 कर्मचारी थप्नुहोस्');
 assert.match(await t.locator('#staffImportRows').textContent(),/Employee ID T-01 "Gita Magar" को हो.*Name \(English\) लेखिएको छैन/s);
 await wide();await p.screenshot({path:shots+'/excel-staff-upload-phone.png',fullPage:true});
 await save(p,add,false);assert.equal((await list('staff')).length,1);
 await save(p,add);await t.locator('#message').filter({hasText:'2 नयाँ कर्मचारी थपिए। सच्याउनुपर्ने 2'}).waitFor();
 const staff=await list('staff'),ram=staff.find(x=>x.name==='Ram Bahadur Thapa');assert.equal(staff.length,3);
 assert.match(ram.staffId,/^STF-[0-9A-F]{8}$/);assert.deepEqual([ram.nameNepali,ram.appointmentDateBs,ram.phone,ram.status,ram.levelCategory],['राम बहादुर थापा','2070-01-05','0980000002','कार्यरत','माध्यमिक द्वितीय']);
 assert.equal(staff.find(x=>x.name==='Sita Karki').staffId,'0007');assert.deepEqual((await db.doc(base+'/staff/old').get()).data(),oldStaff);
 const staffOut=await download(p,t.locator('#exportAll'));assert.equal(staffOut.name,'Teacher-Staff-'+sid+'.xlsx');assert.equal((await table(p,staffOut.bytes)).length,4);
 await t.locator('#staffExcelAction').click();await t.locator('#staffImportFile').setInputFiles({name:'again.xlsx',mimeType:upload.mimeType,buffer:Buffer.from(staffOut.bytes)});
 await t.locator('.upload-counts span').first().waitFor();assert.equal(await t.locator('.upload-counts').textContent(),'पहिले नै छ, छोडिन्छ: 3 जना');await t.locator('#staffImportArea .staff-back').click();
 await t.locator('#addStaffAction').click();assert.equal(await t.locator('#records').isVisible(),false);await wide();await p.screenshot({path:shots+'/excel-staff-add-phone.png',fullPage:true});await t.locator('#staffAddArea .staff-back').click();
 await p.setViewportSize({width:1280,height:900});await p.screenshot({path:shots+'/excel-staff-computer.png'});
 await a.open('./students.html');await s.locator('#students tr').first().waitFor();await p.screenshot({path:shots+'/excel-students-computer.png'});
 assert.deepEqual(a.errors,[]);await a.context.close();
 const v=await enter('xl-viewer',{viewport:{width:390,height:844}});
 await v.open('./students.html');const vs=v.page.locator('#nativeStudents');await vs.locator('#students tr').first().waitFor();
 for(const id of ['addStudentAction','studentExcelAction','sampleExcel','importArea'])assert.equal(await vs.locator('#'+id).isVisible(),false,id);assert.ok(await vs.locator('#exportExcel').isVisible());
 await v.open('./staff.html');const vt=v.page.locator('#nativeStaff');await vt.locator('#staffRows tr').first().waitFor();
 for(const id of ['addStaffAction','staffExcelAction','downloadStaffTemplate','staffImportArea'])assert.equal(await vt.locator('#'+id).isVisible(),false,id);assert.ok(await vt.locator('#exportAll').isVisible());
 assert.deepEqual(v.errors,[]);await v.context.close();
 console.log('PASS Teacher/Staff Excel: sample, reviewed upload, only new staff, made IDs and Nepali names, export; a Viewer can only export');
}finally{
 await browser?.close();server?.close();await rm(temp,{recursive:true,force:true});await deleteApp(app);
}
