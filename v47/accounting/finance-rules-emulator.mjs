import {readAcademicRulesBase} from './read-academic-rules-base.mjs';
import {mountCommonChartDemo} from './finance-common-chart-demo-ui.mjs';
import {COMMON_MAPPING_HEADERS,COMMON_BUDGET_HEADERS} from './finance-common-chart-review.mjs';
import {excelWorkbook} from '../excel-workbook.mjs';
import {transactSyntheticChartDraft,createSyntheticChartDraftService} from './finance-common-chart-draft-transaction.mjs';
import {runTransaction} from 'firebase/firestore';
import {mountCommonLedgerDemo} from './finance-browser-common-ledger-demo-ui.mjs';
import {initializeBoundedYear as initializeCommonYear} from './finance-bounded-ordinary.mjs';
import {mountAtomicDemo} from './finance-browser-atomic-demo-ui.mjs';
import {createAtomicDemoClient} from './finance-browser-atomic-demo-client.mjs';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {mountBrowserMonthDemo} from './finance-browser-month-demo-ui.mjs';
import {createBrowserMonthlyClient,buildMonthlyProposal} from './finance-browser-month-client.mjs';
import {createSalaryFormProposalSaver,mapSalaryFormProposal,createFullSalaryFormDraftSaver} from './finance-browser-salary-form-bridge.mjs';
import {createBrowserSalaryClient,salaryBrowserProposal,createFullSalaryDraftInboxClient} from './finance-browser-salary-client.mjs';
import {getDocFromServer,getDocsFromServer} from 'firebase/firestore';
import {TEACHER_SCALE_2083,PAYROLL_COMPONENTS} from './nepal-payroll-2083.mjs';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertSucceeds,assertFails} from '@firebase/rules-unit-testing';
import {doc,collection,getDoc,getDocs,setDoc,updateDoc,deleteDoc,serverTimestamp,query,where,orderBy,documentId,limit,startAfter,writeBatch} from 'firebase/firestore';
// Only execute against an explicit demo emulator project. Never use live Firebase.
const projectId='demo-smss-v47-accounting';
if(process.env.GCLOUD_PROJECT!==projectId||process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8081')throw Error('Local accounting emulator required');
await import('./finance-common-chart-xlsx-check.mjs');
const {baseRules:base}=readAcademicRulesBase(),fragment=readFileSync(new URL('./finance-access-rules.fragment',import.meta.url),'utf8');
const anchor='    match /schools/{sid} {';
assert.equal(base.split(anchor).length,2);
const browserSalary=readFileSync(new URL('./finance-browser-salary-candidate.fragment',import.meta.url),'utf8');
const browserAtomic=readFileSync(new URL('./finance-browser-atomic-posting-demo.fragment',import.meta.url),'utf8');
const browserMulti=readFileSync(new URL('./finance-browser-multi-posting-demo.fragment',import.meta.url),'utf8');
const rules=base.replace(anchor,()=>anchor+'\n'+fragment+'\n'+browserSalary+'\n'+browserAtomic+'\n'+browserMulti);
// Replacement callback preserves literal Firestore $(...) path variables.
assert.ok(rules.includes(fragment));
const env=await initializeTestEnvironment({projectId,firestore:{host:'127.0.0.1',port:8081,rules}});
const a='000000001',b='000000002',inactive='000000003';
const grant=(sid,uid,role,active=true)=>({schoolId:sid,uid,role,active});
const gp=(sid,uid)=>'schools/'+sid+'/accounting_members/'+uid;
const yp=sid=>'schools/'+sid+'/accounting_years/2083-84';
const db=uid=>env.authenticatedContext(uid).firestore();
const payrollRoot=yp(a)+'/auxiliary/payroll';
const privateFundCollections=['fund_identifiers','fund_identifier_refs','fund_identifier_audit'];
const privateSalaryCollections=["accounting_salary_draft_control","accounting_salary_drafts","accounting_salary_draft_reviews","accounting_salary_draft_activation_receipts","accounting_payroll_years"];
const privateProductionYear="schools/"+a+"/accounting_payroll_years/2083-84";
let n=0;const yes=async p=>{await assertSucceeds(p);n++},no=async p=>{await assertFails(p);n++};
try{
 await env.withSecurityRulesDisabled(async ctx=>{
  const d=ctx.firestore();
  const seed={
   ['schools/'+a]:{id:a,active:true},['schools/'+b]:{id:b,active:true},['schools/'+inactive]:{id:inactive,active:false},
   [gp(a,'maker-1')]:grant(a,'maker-1','accountant'),
   [gp(a,'head-1')]:grant(a,'head-1','approver'),
   [gp(a,'audit-1')]:grant(a,'audit-1','auditor'),
   [gp(a,'inactive-1')]:grant(a,'inactive-1','accountant',false),
   [gp(a,'wrong-role')]:grant(a,'wrong-role','teacher'),
   [gp(a,'wrong-scope')]:grant(b,'wrong-scope','accountant'),
   [gp(a,'wrong-uid')]:grant(a,'someone-else','accountant'),
   [gp(a,'extra-field')]:{...grant(a,'extra-field','accountant'),extra:true},
   [gp(b,'other-maker')]:grant(b,'other-maker','accountant'),
   [gp(inactive,'inactive-school')]:grant(inactive,'inactive-school','accountant'),
   ['schools/'+a+'/members/admin-1']:grant(a,'admin-1','school_admin'),
   ['schools/'+a+'/members/teacher-1']:grant(a,'teacher-1','teacher'),
   ['schools/'+a+'/members/viewer-1']:grant(a,'viewer-1','viewer'),
   ['schools/'+a+'/classes/1']:{schoolId:a,id:'1'},
   ['v47_super_admins/super-1']:{active:true},
   [yp(a)]:{schoolId:a,mode:'sandbox'},[yp(a)+'/records/r1']:{schoolId:a,amountPaisa:100},
   [yp(a)+'/audit/a1']:{schoolId:a},[yp(a)+'/references/ref-r1']:{schoolId:a},
   [yp(a)+'/private_operator_receipts/r1-r2']:{schoolId:a,syntheticOnly:true,postingAuthorized:false},
   [yp(a)+'/payroll_posting_rehearsal/state']:{schoolId:a,syntheticOnly:true,postingAuthorized:false},
   [yp(a)+'/payroll_posting_receipts/r1']:{schoolId:a,syntheticOnly:true,postingAuthorized:false},
   ['schools/'+a+'/accounting_audit/a1']:{schoolId:a},
   [payrollRoot]:{schoolId:a,module:'payroll'},
   [payrollRoot+'/fund_identifiers/synthetic-record']:{schoolId:a,number:'012345678',status:'approved'},
   [payrollRoot+'/fund_identifier_refs/synthetic-record']:{schoolId:a,staffId:'synthetic-staff'},
   [payrollRoot+'/fund_identifier_audit/synthetic-record']:{schoolId:a,action:'approve'}
  };
  for(const name of privateSalaryCollections){seed['schools/'+a+'/'+name+'/synthetic-record']={schoolId:a,syntheticOnly:true};seed['schools/'+a+'/'+name+'/synthetic-record/nested/child']={schoolId:a,syntheticOnly:true};}
  for(const path of [privateProductionYear,privateProductionYear+'/configuration/current',privateProductionYear+'/activation_receipts/draft1'])seed[path]={schoolId:a,syntheticOnly:true};
  for(const [path,value] of Object.entries(seed))await setDoc(doc(d,path),value);
 });

 // Private chart draft: trusted transaction rehearsal; browser access remains denied.
 const chartRoot=yp(a)+'/chart_demo',chartAudit=yp(a)+'/chart_demo_audit';
 const chartYear=initializeCommonYear({schoolId:a,fiscalYear:'2083/84',asOf:'2083-09-30',
  accounts:[['salary','expense'],['bank','bank']].map(([id,type])=>({id,type,name:id,schoolId:a,fiscalYear:'2083/84',active:true})),
  budgets:[{schoolId:a,fiscalYear:'2083/84',accountId:'salary',approvedPaisa:1000000}]});
 const chartSource={mappingRows:[['expense:basePlusGrade','salary','00001','grant','synthetic source'],['bank:netSalary','bank','','','synthetic source']],budgetRows:[['salary','00001','grant',1000000,'synthetic source']],classificationReference:'synthetic class',budgetReference:'synthetic budget',accountingBasisReference:'synthetic basis'};
 await env.withSecurityRulesDisabled(async ctx=>{
  const d=ctx.firestore(),api={doc,runTransaction,serverTimestamp};
  await setDoc(doc(d,chartRoot+'/year'),{syntheticOnly:true,year:chartYear});
  const run=(actorUid,command)=>transactSyntheticChartDraft({db:d,api,schoolId:a,fiscalYear:'2083/84',actorUid,command});
  const cmd={action:'save',expectedRevision:0,expectedOrdinaryRevision:0,source:chartSource};
  await assert.rejects(()=>run('other-maker',cmd));
  await assert.rejects(()=>run('head-1',cmd));
  const first=await run('maker-1',cmd);
  assert.equal(first.revision,1);
  assert.equal((await getDoc(doc(d,chartAudit+'/r1'))).data().actorUid,'maker-1');
  await assert.rejects(()=>run('maker-1',{action:'review',expectedRevision:1,expectedOrdinaryRevision:0}));
  await setDoc(doc(d,chartRoot+'/year'),{syntheticOnly:true,year:{...chartYear,revision:1}});
  await assert.rejects(()=>run('head-1',{action:'review',expectedRevision:1,expectedOrdinaryRevision:0}));
  assert.equal((await getDoc(doc(d,chartRoot+'/draft'))).data().revision,1);
  assert.equal((await getDoc(doc(d,chartAudit+'/r2'))).exists(),false);
  const changedSource={...chartSource,budgetRows:[['salary','00001','grant',900000,'synthetic corrected allocation']]};
  await assert.rejects(()=>run('maker-1',{...cmd,expectedRevision:1}));
  const revised={...cmd,source:changedSource,expectedRevision:1,expectedOrdinaryRevision:1};
  const races=await Promise.allSettled([run('maker-1',revised),run('maker-1',revised)]);
  assert.equal(races.filter(x=>x.status==='fulfilled').length,1);
  let verified={schoolId:a,uid:'head-1',role:'approver'};
  const service=createSyntheticChartDraftService({db:d,api,verifiedSession:async()=>verified});
  assert.equal((await service.read(a)).revision,2);
  assert.equal((await service.loadSnapshot(a)).year.revision,1);
  await assert.rejects(()=>service.read(b));
  await assert.rejects(()=>service.execute(a,{action:'review',expectedRevision:2,expectedOrdinaryRevision:0}));
  verified={...verified,role:'accountant'};
  await assert.rejects(()=>service.read(a));
  await assert.rejects(()=>service.execute(a,{action:'save',expectedRevision:2,expectedOrdinaryRevision:1,source:chartSource}));
  verified={...verified,role:'approver'};
  const reviewed=await service.execute(a,{action:'review',expectedRevision:2,expectedOrdinaryRevision:1});
  assert.equal(reviewed.status,'reviewed');assert.equal(reviewed.approvalVerified,false);
  assert.equal((await getDoc(doc(d,chartAudit+'/r3'))).data().actorUid,'head-1');
  assert.equal((await getDocs(collection(d,chartAudit))).size,3);
  const a1=(await getDoc(doc(d,chartAudit+'/r1'))).data();
  const a2=(await getDoc(doc(d,chartAudit+'/r2'))).data();
  const a3=(await getDoc(doc(d,chartAudit+'/r3'))).data();
  assert.equal(a1.previousDraft,null);
  assert.deepEqual(a2.previousDraft,a1.nextDraft);
  assert.deepEqual(a3.previousDraft,a2.nextDraft);
  assert.deepEqual(a3.nextDraft,(await getDoc(doc(d,chartRoot+'/draft'))).data());
  assert.equal(a1.nextDraft.source.budgetRows[0].cells[3],1000000);
  assert.equal(a2.nextDraft.source.budgetRows[0].cells[3],900000);
  assert.equal(a3.nextDraft.source.mappingRows[0].cells[2],'00001');
  for(const event of [a1,a2,a3])assert.ok(typeof event.createdAt.toMillis==='function');
  // Wire the same local form to the real demo Firestore transaction service.
  const chartFlowDom=new JSDOM('<main></main>',{url:'http://127.0.0.1:8080/'}),cw=chartFlowDom.window,cr=cw.document.querySelector('main');
  cw.URL.createObjectURL=()=> 'blob:chart-service';cw.URL.revokeObjectURL=()=>{};
  const oldParser=globalThis.DOMParser;globalThis.DOMParser=cw.DOMParser;
  const flow=mountCommonChartDemo({root:cr,verifiedSession:async()=>verified,loadSnapshot:service.loadSnapshot,draftService:service});
  const until=async pred=>{for(let i=0;i<250&&!pred();i++)await new Promise(r=>setTimeout(r,20));assert.ok(pred(),cr.textContent);};
  const click=action=>{const button=cr.querySelector('[data-action="'+action+'"]');assert.ok(button);button.click();};
  try{
   await flow.show();assert.match(cr.textContent,/Revision: 3/);
   cr.querySelector('[name=returnReason]').value='Verify allocation again';
   click('return');await until(()=>cr.textContent.includes('Revision: 4'));
   assert.equal((await service.read(a)).status,'returned');
   verified={schoolId:a,uid:'maker-1',role:'accountant'};
   await flow.show();assert.match(cr.textContent,/Verify allocation again/);
   const makeFile=(headers,rows)=>{const blob=excelWorkbook(headers,rows);return {name:'chart.xlsx',size:blob.size,arrayBuffer:()=>blob.arrayBuffer()};};
   const inputs={mappingFile:makeFile(COMMON_MAPPING_HEADERS,chartSource.mappingRows),budgetFile:makeFile(COMMON_BUDGET_HEADERS,changedSource.budgetRows)};
   for(const [k,v] of Object.entries(inputs))Object.defineProperty(cr.querySelector('[name='+k+']'),'files',{value:[v],configurable:true});
   for(const k of ['classificationReference','budgetReference','accountingBasisReference'])cr.querySelector('[name='+k+']').value=chartSource[k];
   cr.querySelector('form').dispatchEvent(new cw.Event('submit',{bubbles:true,cancelable:true}));
   await until(()=>!!cr.querySelector('[data-action=save]'));
   click('save');await until(()=>cr.textContent.includes('Revision: 5'));
   assert.equal((await service.read(a)).status,'draft');
   flow.reset();verified={schoolId:a,uid:'head-1',role:'approver'};await flow.show();
   assert.equal(cr.querySelector('form').hidden,true);
   click('review');await until(()=>cr.textContent.includes('Revision: 6'));
   const confirmed=await service.read(a);assert.equal(confirmed.status,'reviewed');assert.equal(confirmed.approvalVerified,false);
   assert.equal((await getDoc(doc(d,chartAudit+'/r6'))).data().actorUid,'head-1');
   assert.equal((await getDocs(collection(d,chartAudit))).size,6);
   console.log('PASS chart form to trusted demo Firestore service: return, XLSX resave, reopen, independent review and durable audit');
  }finally{flow.reset();chartFlowDom.window.close();if(oldParser===undefined)delete globalThis.DOMParser;else globalThis.DOMParser=oldParser;}


 });
 for(const uid of ['maker-1','head-1','audit-1','admin-1','super-1','other-maker']){
  const d=db(uid);
  for(const p of [chartRoot+'/year',chartRoot+'/draft',chartAudit+'/r1']){
   await no(getDoc(doc(d,p)));await no(updateDoc(doc(d,p),{tampered:true}));await no(deleteDoc(doc(d,p)));
  }
  await no(setDoc(doc(d,chartAudit+'/r7'),{syntheticOnly:true}));
 }
 console.log('PASS private synthetic chart atomic save and audit, concurrent revisions, stale budget, and browser denial');
 for(const uid of ['maker-1','head-1','audit-1'])await yes(getDoc(doc(db(uid),gp(a,uid))));
 await yes(getDoc(doc(db('other-maker'),gp(b,'other-maker'))));
 for(const uid of ['inactive-1','wrong-role','wrong-scope','wrong-uid','extra-field','missing-user'])await no(getDoc(doc(db(uid),gp(a,uid))));
 await no(getDoc(doc(db('inactive-school'),gp(inactive,'inactive-school'))));
 await no(getDoc(doc(env.unauthenticatedContext().firestore(),gp(a,'maker-1'))));
 for(const uid of ['head-1','admin-1','teacher-1','viewer-1','super-1','other-maker'])await no(getDoc(doc(db(uid),gp(a,'maker-1'))));
 await no(getDoc(doc(db('maker-1'),gp(b,'other-maker'))));
 for(const uid of ['maker-1','head-1','audit-1','admin-1','super-1']){
  const d=db(uid);
  await no(getDocs(collection(d,'schools/'+a+'/accounting_members')));
  await no(setDoc(doc(d,gp(a,uid+'-new')),grant(a,uid+'-new','accountant')));
  await no(updateDoc(doc(d,gp(a,'maker-1')),{role:'approver'}));
  await no(deleteDoc(doc(d,gp(a,'maker-1'))));
  for(const path of [yp(a),yp(a)+'/records/r1',yp(a)+'/audit/a1',yp(a)+'/references/ref-r1','schools/'+a+'/accounting_audit/a1']){
   await no(getDoc(doc(d,path)));await no(updateDoc(doc(d,path),{tampered:true}));await no(deleteDoc(doc(d,path)));
  }
  await no(setDoc(doc(d,yp(a)+'/records/new'),{schoolId:a}));
  await no(getDocs(collection(d,yp(a)+'/records')));
 }
 // Nested sensitive identifiers cannot be accessed by any browser identity,
 // including same-school finance users or academic/super administrators.
 for(const uid of ['maker-1','head-1','audit-1','admin-1','teacher-1','viewer-1','super-1','other-maker','inactive-1','missing-user',null]){
  const d=uid===null?env.unauthenticatedContext().firestore():db(uid);
  for(const name of privateSalaryCollections){const p='schools/'+a+'/'+name;
   await no(getDoc(doc(d,p+'/synthetic-record')));await no(getDocs(collection(d,p)));
   await no(setDoc(doc(d,p+'/new'),{schoolId:a}));await no(updateDoc(doc(d,p+'/synthetic-record'),{tampered:true}));await no(deleteDoc(doc(d,p+'/synthetic-record')));
   await no(getDoc(doc(d,p+'/synthetic-record/nested/child')));await no(setDoc(doc(d,p+'/synthetic-record/nested/new'),{schoolId:a}));
  }
  for(const path of [privateProductionYear,privateProductionYear+'/configuration/current',privateProductionYear+'/activation_receipts/draft1']){
   await no(getDoc(doc(d,path)));await no(updateDoc(doc(d,path),{tampered:true}));await no(deleteDoc(doc(d,path)));
  }
  for(const col of ['configuration','activation_receipts']){await no(getDocs(collection(d,privateProductionYear+'/'+col)));await no(setDoc(doc(d,privateProductionYear+'/'+col+'/new'),{schoolId:a}));}
  await no(getDoc(doc(d,payrollRoot)));
  for(const [collectionName,docId] of [['payroll_posting_rehearsal','state'],['payroll_posting_receipts','r1']]){const q=yp(a)+'/'+collectionName;await no(getDoc(doc(d,q+'/'+docId)));await no(getDocs(collection(d,q)));await no(setDoc(doc(d,q+'/new'),{schoolId:a}));await no(updateDoc(doc(d,q+'/'+docId),{tampered:true}));await no(deleteDoc(doc(d,q+'/'+docId)));}
  const receiptRoot=yp(a)+'/private_operator_receipts';
  await no(getDoc(doc(d,receiptRoot+'/r1-r2')));await no(getDocs(collection(d,receiptRoot)));await no(setDoc(doc(d,receiptRoot+'/new'),{schoolId:a}));await no(updateDoc(doc(d,receiptRoot+'/r1-r2'),{tampered:true}));await no(deleteDoc(doc(d,receiptRoot+'/r1-r2')));
  for(const name of privateFundCollections){const p=payrollRoot+'/'+name;
   await no(getDoc(doc(d,p+'/synthetic-record')));await no(getDocs(collection(d,p)));
   await no(setDoc(doc(d,p+'/new'),{schoolId:a,number:'012345678'}));
   await no(updateDoc(doc(d,p+'/synthetic-record'),{tampered:true}));await no(deleteDoc(doc(d,p+'/synthetic-record')));
  }
 }
 // Finance-only identities do not become academic members.
 for(const uid of ['maker-1','head-1','audit-1']){
  await no(getDoc(doc(db(uid),'schools/'+a+'/classes/1')));
  await no(setDoc(doc(db(uid),'schools/'+a+'/classes/2'),{schoolId:a}));
 }
 for(const uid of ['admin-1','teacher-1','viewer-1','super-1'])await yes(getDoc(doc(db(uid),'schools/'+a+'/classes/1')));

 // Candidate private intake: synthetic only, no posting authority.
 const packetId='a'.repeat(32),secondId='b'.repeat(32),thirdId='c'.repeat(32);
 const intake=(sid,id)=>'schools/'+sid+'/accounting_intake/'+id;
 const decision=(sid,id)=>'schools/'+sid+'/accounting_intake_decisions/'+id;
 const packet=(id,o={})=>({schoolId:a,fiscalYear:'2083/84',packetId:id,makerUid:'maker-1',approverUid:'head-1',schema:'ordinary-intake-candidate-v1',createdAt:serverTimestamp(),source:{kind:'expense',amountPaisa:12345,date:'2083-04-01',reference:'SYNTHETIC-1',cashAccountId:'bank',otherAccountId:'expense',description:'Synthetic expense'},...o});
 const approval=(id,o={})=>({schoolId:a,fiscalYear:'2083/84',packetId:id,makerUid:'maker-1',approverUid:'head-1',decision:'approve',createdAt:serverTimestamp(),...o});
 const mk=db('maker-1'),hd=db('head-1');
 await yes(setDoc(doc(mk,intake(a,packetId)),packet(packetId)));
 for(const uid of ['maker-1','head-1'])await yes(getDoc(doc(db(uid),intake(a,packetId))));
 for(const uid of ['audit-1','admin-1','teacher-1','viewer-1','super-1','other-maker','inactive-1','missing-user'])await no(getDoc(doc(db(uid),intake(a,packetId))));
 await no(getDoc(doc(env.unauthenticatedContext().firestore(),intake(a,packetId))));
 await no(getDocs(collection(hd,'schools/'+a+'/accounting_intake')));
 await no(updateDoc(doc(mk,intake(a,packetId)),{'source.amountPaisa':1}));
 await no(deleteDoc(doc(mk,intake(a,packetId))));
 await no(setDoc(doc(hd,intake(a,secondId)),packet(secondId)));
 await no(setDoc(doc(mk,intake(b,secondId)),packet(secondId)));
 await no(setDoc(doc(mk,intake(a,secondId)),packet(secondId,{approverUid:'maker-1'})));
 await no(setDoc(doc(mk,intake(a,secondId)),packet(secondId,{approverUid:'audit-1'})));
 await no(setDoc(doc(mk,intake(a,secondId)),packet(secondId,{schoolId:b})));
 await no(setDoc(doc(mk,intake(a,secondId)),packet(secondId,{source:{...packet(secondId).source,amountPaisa:-1}})));
 await no(setDoc(doc(mk,intake(a,secondId)),packet(secondId,{source:{...packet(secondId).source,date:'2082-04-01'}})));
 await no(setDoc(doc(mk,intake(a,secondId)),packet(secondId,{postingAuthorized:true})));
 await no(setDoc(doc(mk,decision(a,packetId)),approval(packetId)));
 await no(setDoc(doc(hd,decision(a,secondId)),approval(secondId)));
 await no(setDoc(doc(hd,decision(a,packetId)),approval(packetId,{makerUid:'other-maker'})));
 await no(setDoc(doc(hd,decision(a,packetId)),approval(packetId,{postingAuthorized:true})));
 await yes(setDoc(doc(hd,decision(a,packetId)),approval(packetId)));
 await yes(getDoc(doc(mk,decision(a,packetId))));
 await yes(getDoc(doc(hd,decision(a,packetId))));
 for(const uid of ['audit-1','admin-1','super-1','other-maker'])await no(getDoc(doc(db(uid),decision(a,packetId))));
 await no(getDocs(collection(hd,'schools/'+a+'/accounting_intake_decisions')));
 await no(updateDoc(doc(hd,decision(a,packetId)),{decision:'reject'}));
 await no(deleteDoc(doc(hd,decision(a,packetId))));
 await yes(setDoc(doc(mk,intake(a,secondId)),packet(secondId)));
 await yes(setDoc(doc(hd,decision(a,secondId)),approval(secondId,{decision:'reject'})));
 await yes(setDoc(doc(mk,intake(a,thirdId)),packet(thirdId)));
 await env.withSecurityRulesDisabled(async ctx=>updateDoc(doc(ctx.firestore(),gp(a,'head-1')),{active:false}));
 await no(getDoc(doc(hd,intake(a,thirdId))));
 await no(setDoc(doc(hd,decision(a,thirdId)),approval(thirdId)));
 await env.withSecurityRulesDisabled(async ctx=>updateDoc(doc(ctx.firestore(),gp(a,'head-1')),{active:true}));
 await no(setDoc(doc(hd,yp(a)+'/records/'+packetId),{schoolId:a,amountPaisa:12345}));
 await no(getDoc(doc(hd,yp(a)+'/records/r1')));
 // Role-filtered queue: a bounded query is not a school-wide list.
 await env.withSecurityRulesDisabled(async ctx=>{
  const d=ctx.firestore();
  await setDoc(doc(d,gp(a,'maker-2')),grant(a,'maker-2','accountant'));
  await setDoc(doc(d,gp(a,'head-2')),grant(a,'head-2','approver'));
 });
 const foreignId='d'.repeat(32),foreignMaker=db('maker-2'),foreignHead=db('head-2');
 await yes(setDoc(doc(foreignMaker,intake(a,foreignId)),packet(foreignId,{makerUid:'maker-2',approverUid:'head-2'})));
 const queue=(d,sid,field,uid,max=20,cursor=null)=>query(collection(d,'schools/'+sid+'/accounting_intake'),where('schoolId','==',sid),where('fiscalYear','==','2083/84'),where(field,'==',uid),orderBy(documentId()),...(cursor?[startAfter(cursor)]:[]),limit(max));
 const ids=async (q,label)=>{try{const snapshot=await assertSucceeds(getDocs(q));n++;return snapshot.docs.map(s=>s.id);}catch(e){throw new Error('Intake queue expected success: '+label,{cause:e});}};
 const equal=(a,b)=>{assert.deepEqual(a,b);n++;};
 equal(await ids(queue(mk,a,'makerUid','maker-1'),'own maker'),[packetId,secondId,thirdId]);
 equal(await ids(queue(hd,a,'approverUid','head-1'),'assigned approver'),[packetId,secondId,thirdId]);
 equal(await ids(queue(foreignHead,a,'approverUid','head-2'),'other approver'),[foreignId]);
 equal(await ids(queue(hd,a,'approverUid','head-1',2),'first page'),[packetId,secondId]);
 equal(await ids(queue(hd,a,'approverUid','head-1',2,secondId),'next page'),[thirdId]);
 await no(getDocs(queue(hd,a,'approverUid','head-1',21)));
 await no(getDocs(queue(hd,a,'approverUid','head-2')));
 await no(getDocs(queue(mk,a,'approverUid','head-1')));
 await no(getDocs(queue(hd,b,'approverUid','head-1')));
 for(const uid of ['audit-1','admin-1','super-1','other-maker','inactive-1'])await no(getDocs(queue(db(uid),a,'approverUid',uid)));
 await no(getDocs(query(collection(hd,'schools/'+a+'/accounting_intake'),limit(20))));
 await no(getDocs(query(collection(hd,'schools/'+a+'/accounting_intake'),where('schoolId','==',a),where('approverUid','==','head-1'),limit(20))));
 await no(getDocs(query(collection(hd,'schools/'+a+'/accounting_intake'),where('schoolId','==',a),where('fiscalYear','==','2083/84'),where('approverUid','==','head-1'))));
 await env.withSecurityRulesDisabled(async ctx=>updateDoc(doc(ctx.firestore(),gp(a,'head-1')),{active:false}));
 await no(getDocs(queue(hd,a,'approverUid','head-1')));
 await env.withSecurityRulesDisabled(async ctx=>updateDoc(doc(ctx.firestore(),gp(a,'head-1')),{active:true}));

 // Browser-only salary proposal and review; separate collections, no activation.
 const sr='schools/'+a+'/',sp=id=>sr+'accounting_salary_browser_proposals/'+id,sd=id=>sr+'accounting_salary_browser_decisions/'+id;
 const sc=sr+'accounting_salary_browser_control/2083-84',st=sr+'staff/synthetic-salary-staff';
 const sid1='1'.repeat(32),sid2='2'.repeat(32),sid3='3'.repeat(32);
 const salaryPacket=(id,o={})=>({schoolId:a,fiscalYear:'2083/84',proposalId:id,makerUid:'maker-1',approverUid:'head-1',staffId:'synthetic-salary-staff',fromPeriod:1,toPeriod:12,fixedPaisa:3000000,appointmentReference:'SYNTHETIC-APPOINTMENT',decisionReference:'SYNTHETIC-DECISION',createdAt:serverTimestamp(),schema:'browser-fixed-salary-proposal-v1',...o});
 const salaryDecision=(id,o={})=>({schoolId:a,fiscalYear:'2083/84',proposalId:id,makerUid:'maker-1',approverUid:'head-1',decision:'approve',reason:'',createdAt:serverTimestamp(),schema:'browser-fixed-salary-decision-v1',...o});
 const adminSet=async(path,value)=>env.withSecurityRulesDisabled(async ctx=>setDoc(doc(ctx.firestore(),path),value));
 await adminSet(sr+'members/maker-1',grant(a,'maker-1','teacher'));
 await adminSet(sr+'members/head-1',grant(a,'head-1','school_admin'));
 await adminSet(st,{schoolId:a,status:'कार्यरत',active:true});
 // No control means no write, even if all identities are valid.
 await no(setDoc(doc(mk,sp(sid1)),salaryPacket(sid1)));
 const control={schoolId:a,fiscalYear:'2083/84',status:'open',schema:'browser-fixed-salary-proposal-v1'};
 await adminSet(sc,control);
 await no(getDoc(doc(mk,sc)));await no(setDoc(doc(hd,sc),control));
 await yes(setDoc(doc(mk,sp(sid1)),salaryPacket(sid1)));
 await yes(getDoc(doc(mk,sp(sid1))));await yes(getDoc(doc(hd,sp(sid1))));
 for(const uid of ['admin-1','teacher-1','viewer-1','super-1','other-maker','audit-1',null]){
  const d=uid===null?env.unauthenticatedContext().firestore():db(uid);
  await no(getDoc(doc(d,sp(sid1))));await no(setDoc(doc(d,sp(sid2)),salaryPacket(sid2)));
 }
 for(const bad of [{schoolId:b},{fixedPaisa:-1},{fixedPaisa:1.5},{fixedPaisa:1000000001},{fromPeriod:0},{fromPeriod:8,toPeriod:7},{toPeriod:13},{staffId:'missing'},{makerUid:'head-1'},{approverUid:'maker-1'},{approverUid:'audit-1'},{createdAt:new Date(0)},{postingAuthorized:true},{pan:'123456789'},{appointmentReference:''}]){
  await no(setDoc(doc(mk,sp(sid2)),salaryPacket(sid2,bad)));
 }
 await no(setDoc(doc(mk,'schools/'+b+'/accounting_salary_browser_proposals/'+sid2),salaryPacket(sid2)));
 await no(getDocs(collection(mk,sr+'accounting_salary_browser_proposals')));
 await no(updateDoc(doc(mk,sp(sid1)),{fixedPaisa:1}));
 await no(deleteDoc(doc(mk,sp(sid1))));
 await no(setDoc(doc(mk,sd(sid1)),salaryDecision(sid1)));
 await no(setDoc(doc(hd,sd(sid2)),salaryDecision(sid2)));
 await no(setDoc(doc(hd,sd(sid1)),salaryDecision(sid1,{decision:'return'})));
 await no(setDoc(doc(hd,sd(sid1)),salaryDecision(sid1,{profileActivated:true})));
 await yes(setDoc(doc(hd,sd(sid1)),salaryDecision(sid1)));
 await yes(getDoc(doc(mk,sd(sid1))));await yes(getDoc(doc(hd,sd(sid1))));
 await no(updateDoc(doc(hd,sd(sid1)),{decision:'return'}));await no(deleteDoc(doc(hd,sd(sid1))));
 await no(getDocs(collection(hd,sr+'accounting_salary_browser_decisions')));
 await yes(setDoc(doc(mk,sp(sid2)),salaryPacket(sid2)));
 await adminSet(sc,{...control,status:'closed'});
 await no(setDoc(doc(mk,sp(sid3)),salaryPacket(sid3)));
 await no(setDoc(doc(hd,sd(sid2)),salaryDecision(sid2)));
 await adminSet(sc,control);
 await adminSet(st,{schoolId:a,status:'retired',active:false});
 await no(setDoc(doc(hd,sd(sid2)),salaryDecision(sid2)));
 await no(setDoc(doc(mk,sp(sid3)),salaryPacket(sid3)));
 await adminSet(st,{schoolId:a,status:'active',active:true});
 await adminSet(sr+'members/head-1',grant(a,'head-1','school_admin',false));
 await no(getDoc(doc(hd,sp(sid1))));await no(getDoc(doc(mk,sd(sid1))));
 await no(setDoc(doc(hd,sd(sid2)),salaryDecision(sid2)));
 await adminSet(sr+'members/head-1',grant(a,'head-1','school_admin'));
 await yes(setDoc(doc(hd,sd(sid2)),salaryDecision(sid2,{decision:'return',reason:'Synthetic review'})));
 await no(setDoc(doc(hd,privateProductionYear+'/configuration/current'),{schoolId:a,active:true}));
 await no(setDoc(doc(hd,yp(a)+'/records/'+sid1),{schoolId:a,amountPaisa:3000000}));
 // Check every Annex 7 row against existing verified reference; no extra document reads.
 const annexPacket=(id,scale,grades,o={})=>{
  const {fixedPaisa,...p}=salaryPacket(id);
  return {...p,schema:'browser-annex7-salary-proposal-v1',scaleId:scale.id,earnedGrades:grades,monthlyPaisa:scale.basePaisa+scale.gradePaisa*grades,eligibilityReference:'SYNTHETIC-ELIGIBILITY',...o};
 };
 for(let i=0;i<TEACHER_SCALE_2083.length;i++){
  const scale=TEACHER_SCALE_2083[i],id=(100+i).toString(16).padStart(32,'0');
  await yes(setDoc(doc(mk,sp(id)),annexPacket(id,scale,scale.maxGrades)));
  const stored=await getDoc(doc(hd,sp(id)));assert.equal(stored.data().monthlyPaisa,scale.maxPaisa);n++;
  await yes(setDoc(doc(hd,sd(id)),salaryDecision(id)));
 }
 const scale=TEACHER_SCALE_2083[0],invalidScale='f'.repeat(32);
 for(const bad of [{scaleId:'fake'},{earnedGrades:-1},{earnedGrades:scale.maxGrades+1},{earnedGrades:1.5},{monthlyPaisa:1},{eligibilityReference:''},{fixedPaisa:1},{postingAuthorized:true}]){
  await no(setDoc(doc(mk,sp(invalidScale)),annexPacket(invalidScale,scale,1,bad)));
 }
 await yes(setDoc(doc(mk,sp(invalidScale)),annexPacket(invalidScale,scale,0)));
 // Actual modular Web SDK transport: direct emulator writes, no HTTP or Admin SDK.
 const sdk={doc,setDoc,getDocFromServer,serverTimestamp,collection,where,orderBy,documentId,limit,startAfter,query,getDocsFromServer};
 const session=(uid,role)=>async()=>({schoolId:a,uid,role});
 const makerClient=createBrowserSalaryClient({db:mk,api:sdk,verifiedSession:session('maker-1','accountant')});
 const headClient=createBrowserSalaryClient({db:hd,api:sdk,verifiedSession:session('head-1','approver')});
 const clientId='9'.repeat(32),input={schoolId:a,proposalId:clientId,staffId:'synthetic-salary-staff',approverUid:'head-1',fromPeriod:1,toPeriod:3,appointmentReference:'SYNTHETIC',decisionReference:'SYNTHETIC',payBasis:'annex7',scaleId:scale.id,earnedGrades:2,eligibilityReference:'SYNTHETIC'};
 assert.equal((await makerClient.save(input)).proposalStored,true);n++;
 assert.equal((await headClient.read(a,clientId)).monthlyPaisa,scale.basePaisa+2*scale.gradePaisa);n++;
 await no(makerClient.save(input));
 await assert.rejects(()=>makerClient.review({schoolId:a,proposalId:clientId,decision:'approve',reason:''}));n++;
 assert.equal((await headClient.review({schoolId:a,proposalId:clientId,decision:'approve',reason:''})).profileActivated,false);n++;
 await no(headClient.review({schoolId:a,proposalId:clientId,decision:'approve',reason:''}));
 assert.throws(()=>salaryBrowserProposal({...input,monthlyPaisa:1},'maker-1'));n++;
 assert.throws(()=>createBrowserSalaryClient({db:{app:{options:{projectId:'smss-exam-portal-v47'}}},api:sdk,verifiedSession:session('maker-1','accountant')}));n++;
 // Existing form payload, unchanged shape, mapped into a direct immutable proposal.
 const formProfile={schoolId:a,fiscalYear:'2083/84',id:'synthetic-profile',version:1,staffId:'synthetic-salary-staff',appointment:'permanent',fromMonth:'2083-04',toMonth:'2084-03',appointmentReference:'SYNTHETIC',payDecisionReference:'SYNTHETIC',payBasis:'annex7',earnedGrades:2,scaleId:scale.id,scaleEligibilityReference:'SYNTHETIC',incentiveEligible:false,rules:[]};
 const formId='8'.repeat(32),saver=createSalaryFormProposalSaver({client:makerClient,schoolId:a,approverUid:'head-1'});
 assert.equal((await saver(formProfile,formId)).proposalStored,true);n++;
 const formSaved=await headClient.read(a,formId);assert.equal(formSaved.toPeriod,12);assert.equal(formSaved.monthlyPaisa,scale.basePaisa+2*scale.gradePaisa);n++;
 for(const bad of [{...formProfile,incentiveEligible:true},{...formProfile,rules:[{componentId:'tax'}]},{...formProfile,schoolId:b}]){
  assert.throws(()=>mapSalaryFormProposal(bad,{schoolId:a,approverUid:'head-1',proposalId:formId}));n++;
 }
 // Full profile draft inbox: actual demo SDK write, readback, and strict separation.
 const inboxId='a1'.repeat(16),inboxPath=sr+'accounting_salary_full_profile_inbox/'+inboxId,inboxControl=sr+'accounting_salary_full_profile_control/2083-84';
 const inboxStaff={id:formProfile.staffId,schoolId:a,active:true,appointment:'permanent',name:'Synthetic salary staff'};
 const inboxProfile={...formProfile,incentiveEligible:true,incentiveReference:'SYNTHETIC INCENTIVE',rules:[{componentId:'pfEmployee',method:'rate',basisPoints:1000,basis:'basePlusGrade',reference:'SYNTHETIC PF',prorate:true},{componentId:'dearness',method:'fixed',amountPaisa:500000,reference:'SYNTHETIC ALLOWANCE',prorate:true}]};
 const inboxMaker=createFullSalaryDraftInboxClient({db:mk,api:sdk,verifiedSession:session('maker-1','accountant')}),inboxHead=createFullSalaryDraftInboxClient({db:hd,api:sdk,verifiedSession:session('head-1','approver')});
 const inboxCtx={schoolId:a,staff:inboxStaff,approverUid:'head-1',proposalId:inboxId};
 await no(inboxMaker.save(inboxProfile,inboxCtx));
 await adminSet(inboxControl,{schoolId:a,fiscalYear:'2083/84',status:'open',schema:'browser-full-salary-inbox-v1'});
 const receipt=await inboxMaker.save(inboxProfile,inboxCtx);assert.equal(receipt.draftStored,true);assert.equal(receipt.serverFinancialValidation,false);assert.equal(receipt.proposalStored,false);n++;
 const reviewed=await inboxHead.read(a,inboxId,inboxStaff);assert.deepEqual(reviewed.proposal.profile,inboxProfile);assert.equal(reviewed.monthly.length,12);assert.equal(reviewed.profileActivated,false);n++;
 const savedInbox=(await getDoc(doc(hd,inboxPath))).data();
 // Simulate a connection failure after the server has committed the original ID.
 const lostReceiptId='a6'.repeat(16),lostCtx={...inboxCtx,proposalId:lostReceiptId};
 let writeAttempts=0;
 const uncertainClient=createFullSalaryDraftInboxClient({db:mk,api:{...sdk,setDoc:async(...args)=>{writeAttempts++;await sdk.setDoc(...args);throw Error('Synthetic lost response');}},verifiedSession:session('maker-1','accountant')});
 await assert.rejects(()=>uncertainClient.save(inboxProfile,lostCtx));n++;
 assert.equal(writeAttempts,1);n++;
 const recovered=await uncertainClient.reconcile(inboxProfile,lostCtx);
 assert.equal(recovered.proposalId,lostReceiptId);assert.equal(recovered.draftStored,true);assert.equal(recovered.proposalStored,false);assert.equal(recovered.serverFinancialValidation,false);assert.equal(recovered.profileActivated,false);assert.equal(recovered.postingAuthorized,false);assert.equal(recovered.paymentAuthorized,false);n++;
 assert.equal(writeAttempts,1);n++;
 await assert.rejects(()=>uncertainClient.reconcile({...inboxProfile,payDecisionReference:'DIFFERENT'},lostCtx));n++;
 await assert.rejects(()=>uncertainClient.reconcile(inboxProfile,{...lostCtx,proposalId:'a7'.repeat(16)}));n++;
 await assert.rejects(()=>inboxHead.reconcile(inboxProfile,lostCtx));n++;
 assert.equal(writeAttempts,1);n++;
 console.log('PASS lost salary Save response reconciled by exact immutable ID without repeated write; changed input, missing ID and approver refused');
 // The actual form adapter's Verify Save must use only the read-only SDK path.
 const verifyFullForm=createFullSalaryFormDraftSaver({client:uncertainClient,schoolId:a,approverUid:'head-1',loadStaff:async(s,id)=>{assert.equal(s,a);assert.equal(id,inboxStaff.id);return inboxStaff;},readOnly:true});
 const verifiedFormReceipt=await verifyFullForm(inboxProfile,lostReceiptId);
 assert.deepEqual(verifiedFormReceipt,recovered);n++;
 assert.equal(writeAttempts,1);n++;
 await assert.rejects(()=>verifyFullForm({...inboxProfile,payDecisionReference:'CHANGED'},lostReceiptId));n++;
 await assert.rejects(()=>verifyFullForm(inboxProfile,'a7'.repeat(16)));n++;
 await assert.rejects(()=>verifyFullForm({...inboxProfile,schoolId:b},lostReceiptId));n++;
 assert.equal(writeAttempts,1);n++;
 console.log('PASS shared Verify Save adapter reconciles original immutable receipt without issuing another write');

 await no(inboxMaker.save(inboxProfile,inboxCtx));await no(updateDoc(doc(mk,inboxPath),{profileJson:'{}'}));await no(deleteDoc(doc(hd,inboxPath)));
 await no(getDocs(collection(hd,sr+'accounting_salary_full_profile_inbox')));await no(getDoc(doc(db('other-maker'),inboxPath)));await no(getDoc(doc(db('admin-1'),inboxPath)));
 const tamperId='a2'.repeat(16),tamperPath=sr+'accounting_salary_full_profile_inbox/'+tamperId;
 for(const bad of [{schoolId:b},{staffId:'missing'},{approverUid:'maker-1'},{profileJson:''},{profileJson:'x'.repeat(48001)},{profileActivated:true}])await no(setDoc(doc(mk,tamperPath),{...savedInbox,proposalId:tamperId,createdAt:serverTimestamp(),...bad}));
 // The envelope deliberately accepts untrusted input; semantic read refuses it.
 await yes(setDoc(doc(mk,tamperPath),{...savedInbox,proposalId:tamperId,profileJson:'{}',createdAt:serverTimestamp()}));
 await assert.rejects(()=>inboxHead.read(a,tamperId,inboxStaff));n++;
 await no(setDoc(doc(hd,sd(inboxId)),salaryDecision(inboxId)));
 await no(setDoc(doc(hd,privateProductionYear+'/configuration/current'),{schoolId:a,active:true}));
 // The exact shared form adapter must preserve the complete profile and scoped staff.
 const formInboxId='a4'.repeat(16);
 const fullFormSaver=createFullSalaryFormDraftSaver({client:inboxMaker,schoolId:a,approverUid:'head-1',loadStaff:async(s,id)=>{assert.equal(s,a);assert.equal(id,inboxStaff.id);return inboxStaff;}});
 assert.equal((await fullFormSaver(inboxProfile,formInboxId)).draftStored,true);n++;
 assert.deepEqual((await inboxHead.read(a,formInboxId,inboxStaff)).proposal.profile,inboxProfile);n++;
 await assert.rejects(()=>fullFormSaver({...inboxProfile,schoolId:b},'a5'.repeat(16)));n++;
 for(const staff of [{...inboxStaff,schoolId:b},{...inboxStaff,id:'wrong'},{...inboxStaff,active:false},{...inboxStaff,appointment:'relief'},null]){
  const rejected=createFullSalaryFormDraftSaver({client:inboxMaker,schoolId:a,approverUid:'head-1',loadStaff:async()=>staff});
  await assert.rejects(()=>rejected(inboxProfile,'a5'.repeat(16)));n++;
 }
 const falseReceipt=createFullSalaryFormDraftSaver({client:{save:async()=>({proposalId:'a5'.repeat(16),draftStored:true,proposalStored:true,serverFinancialValidation:false,profileActivated:false,postingAuthorized:false,paymentAuthorized:false})},schoolId:a,approverUid:'head-1',loadStaff:async()=>inboxStaff});
 await assert.rejects(()=>falseReceipt(inboxProfile,'a5'.repeat(16)));n++;
 await no(getDoc(doc(hd,sr+'accounting_salary_full_profile_inbox/'+'a5'.repeat(16))));
 console.log('PASS scoped full salary form adapter and SDK round trip; denied foreign/inactive staff and false approval receipt');
 await adminSet(inboxControl,{schoolId:a,fiscalYear:'2083/84',status:'closed',schema:'browser-full-salary-inbox-v1'});
 await no(inboxMaker.save(inboxProfile,{...inboxCtx,proposalId:'a3'.repeat(16)}));
 assert.throws(()=>createFullSalaryDraftInboxClient({db:{app:{options:{projectId:'smss-exam-portal-v47'}}},api:sdk,verifiedSession:session('maker-1','accountant')}));n++;
 console.log('PASS full-profile draft inbox SDK receipt and validation, school/role isolation, immutable storage and no activation');
 // Fixed monthly components; no automatic statutory rate or disbursement.
 const monthId='2083-84-synthetic-salary-staff-01',mp=id=>sr+'accounting_salary_browser_months/'+id,mr=id=>sr+'accounting_salary_browser_month_reviews/'+id;
 const month=(o={})=>({schoolId:a,fiscalYear:'2083/84',monthId,proposalId:sid1,staffId:'synthetic-salary-staff',period:1,makerUid:'maker-1',approverUid:'head-1',basePlusGradePaisa:3000000,earnings:{dearness:100000},deductions:{tax:10000,pfEmployee:300000},employer:{pfEmployer:300000},earningPaisa:100000,deductionPaisa:310000,employerPaisa:300000,grossPaisa:3100000,netPaisa:2790000,totalCostPaisa:3400000,reference:'SYNTHETIC-MONTH',schema:'browser-salary-month-proposal-v1',createdAt:serverTimestamp(),...o});
 const review=(o={})=>({schoolId:a,fiscalYear:'2083/84',monthId,makerUid:'maker-1',approverUid:'head-1',decision:'approve',reason:'',schema:'browser-salary-month-review-v1',createdAt:serverTimestamp(),...o});
 // A summary cannot be saved until all immutable component records exist.
 const mg=kind=>sr+'accounting_salary_browser_month_groups/'+monthId+'-'+kind;
 const group=(kind,values,totalPaisa,o={})=>({schoolId:a,fiscalYear:'2083/84',monthId,proposalId:sid1,staffId:'synthetic-salary-staff',period:1,makerUid:'maker-1',approverUid:'head-1',basePlusGradePaisa:3000000,kind,values,totalPaisa,reference:'SYNTHETIC-GROUP',schema:'browser-salary-month-group-v1',createdAt:serverTimestamp(),...o});
 const ma=id=>sr+'accounting_salary_browser_month_anchors/'+id;
 const anchor=(o={})=>({schoolId:a,fiscalYear:'2083/84',monthId,proposalId:sid1,staffId:'synthetic-salary-staff',period:1,makerUid:'maker-1',approverUid:'head-1',basePlusGradePaisa:3000000,paySchema:'browser-fixed-salary-proposal-v1',schema:'browser-salary-month-anchor-v1',createdAt:serverTimestamp(),...o});
 await no(setDoc(doc(mk,mg('earnings')),group('earnings',{dearness:100000},100000)));
 for(const bad of [{proposalId:sid2},{basePlusGradePaisa:1},{paySchema:'browser-annex7-salary-proposal-v1'},{staffId:'missing'}])await no(setDoc(doc(mk,ma(monthId)),anchor(bad)));
 await no(setDoc(doc(hd,ma(monthId)),anchor()));
 console.log('Monthly valid anchor');
 await yes(setDoc(doc(mk,ma(monthId)),anchor()));
 await no(updateDoc(doc(mk,ma(monthId)),{basePlusGradePaisa:1}));
 await no(deleteDoc(doc(mk,ma(monthId))));
 await no(setDoc(doc(mk,mp(monthId)),month()));
 for(const g of [group('earnings',{unknown:100000},100000),group('earnings',{incentive:100000},100000),group('earnings',{dearness:100000},1),group('earnings',{dearness:-1},-1),group('earnings',{dearness:1.5},1.5),group('earnings',{dearness:100000},100000,{proposalId:sid2}),group('earnings',{dearness:100000},100000,{basePlusGradePaisa:1})]){
  await no(setDoc(doc(mk,mg('earnings')),g));
 }
 await no(setDoc(doc(hd,mg('earnings')),group('earnings',{dearness:100000},100000)));
 console.log('Monthly valid earnings group');
 await yes(setDoc(doc(mk,mg('earnings')),group('earnings',{dearness:100000},100000)));
 await yes(getDoc(doc(hd,mg('earnings'))));
 await no(updateDoc(doc(mk,mg('earnings')),{totalPaisa:1}));
 await no(deleteDoc(doc(hd,mg('earnings'))));
 await no(setDoc(doc(mk,mg('deductions')),group('deductions',{cit:100,savingsGrowthEmployee:100},200)));
 await no(setDoc(doc(mk,mg('deductions')),group('deductions',{tax:10000,pfEmployee:300000},310000)));
 await no(setDoc(doc(mk,mg('deductionA')),group('deductionA',{cit:100,savingsGrowthEmployee:100},200)));
 await no(setDoc(doc(mk,mg('deductionA')),group('deductionA',{loan:100},100)));
 await no(setDoc(doc(mk,mg('deductionB')),group('deductionB',{tax:100},100)));
 console.log('Monthly valid deduction part A');
 await yes(setDoc(doc(mk,mg('deductionA')),group('deductionA',{tax:10000,pfEmployee:300000},310000)));
 console.log('Monthly valid deduction part B');
 await yes(setDoc(doc(mk,mg('deductionB')),group('deductionB',{},0)));
 await no(setDoc(doc(mk,mg('deductions')),group('deductions',{tax:10001,pfEmployee:300000},310001)));
 await no(setDoc(doc(mk,mg('deductions')),group('deductions',{tax:10000,pfEmployee:300000,loan:0},310000)));
 await no(setDoc(doc(mk,mg('deductions')),group('deductions',{tax:10000},10000)));
 await no(setDoc(doc(mk,mg('deductions')),group('deductions',{tax:11000,pfEmployee:299000},310000)));
 console.log('Monthly valid deductions group');
 await yes(setDoc(doc(mk,mg('deductions')),group('deductions',{tax:10000,pfEmployee:300000},310000)));
 await no(setDoc(doc(mk,mp(monthId)),month()));
 console.log('Monthly valid employer group');
 await yes(setDoc(doc(mk,mg('employer')),group('employer',{pfEmployer:300000},300000)));
 for(const bad of [{proposalId:sid2},{proposalId:invalidScale},{basePlusGradePaisa:1},{netPaisa:1},{totalCostPaisa:1},{deductions:{tax:-1}},{deductions:{tax:1.5}},{earnings:{unknown:100000}},{earnings:{incentive:100000}},{period:13},{period:2},{postingAuthorized:true},{staffId:'missing'},{deductions:{cit:10000,savingsGrowthEmployee:300000}}]){
  await no(setDoc(doc(mk,mp(monthId)),month(bad)));
 }
 await no(setDoc(doc(hd,mp(monthId)),month()));
 await no(setDoc(doc(hd,mr(monthId)),review()));
 console.log('Monthly valid summary');
 await yes(setDoc(doc(mk,mp(monthId)),month()));
 await yes(getDoc(doc(hd,mp(monthId))));await no(getDoc(doc(db('other-maker'),mp(monthId))));
 await no(setDoc(doc(mk,mp(monthId)),month()));await no(updateDoc(doc(mk,mp(monthId)),{netPaisa:1}));
 await no(setDoc(doc(mk,mr(monthId)),review()));await no(setDoc(doc(hd,mr(monthId)),review({paymentAuthorized:true})));
 await yes(setDoc(doc(hd,mr(monthId)),review()));await yes(getDoc(doc(mk,mr(monthId))));
 await no(deleteDoc(doc(hd,mr(monthId))));await no(setDoc(doc(hd,mr(monthId)),review()));
 await no(setDoc(doc(hd,yp(a)+'/records/'+monthId),{schoolId:a,amountPaisa:2790000}));
 // Simulate interrupted Save after one group, then resume the exact payload using real SDK.
 const monthClient=createBrowserMonthlyClient({db:mk,api:sdk,verifiedSession:session('maker-1','accountant')});
 const monthInput={schoolId:a,proposalId:sid1,period:2,earnings:{dearness:100000},deductions:{tax:10000,pfEmployee:300000},employer:{pfEmployer:300000},reference:'SYNTHETIC-RESUME'};
 const plan=buildMonthlyProposal(monthInput,await makerClient.read(a,sid1),'maker-1'),group0=plan.groups[0];
 const groupPath=sr+'accounting_salary_browser_month_groups/'+group0.monthId+'-'+group0.kind;
 await yes(setDoc(doc(mk,ma(plan.anchor.monthId)),{...plan.anchor,createdAt:serverTimestamp()}));
 await yes(setDoc(doc(mk,groupPath),{...group0,createdAt:serverTimestamp()}));
 await assert.rejects(()=>monthClient.save({...monthInput,earnings:{dearness:100001}}));n++;
 assert.equal((await monthClient.save(monthInput)).monthId,plan.summary.monthId);n++;
 assert.equal((await monthClient.save(monthInput)).proposalStored,true);n++;
 const result=await getDocFromServer(doc(hd,mp(plan.summary.monthId)));assert.equal(result.data().netPaisa,2790000);n++;
 await assert.rejects(()=>monthClient.save({...monthInput,deductions:{tax:999999999}}));n++;
 // Exercise every catalog component, including both exclusive legacy/current alternatives
 // across separate months. All values are synthetic, not statutory entitlements.
 const allKeys=type=>Object.fromEntries(PAYROLL_COMPONENTS.filter(x=>x.type===type&&x.id!=='grade').map(x=>[x.id,100]));
 const allInput={schoolId:a,proposalId:clientId,period:3,earnings:allKeys('earning'),deductions:{...allKeys('deduction'),cit:0},employer:allKeys('employerContribution'),reference:'SYNTHETIC-ALL-COMPONENTS'};
 assert.equal(Object.keys(allInput.earnings).length+Object.keys(allInput.deductions).length+Object.keys(allInput.employer).length,39);n++;
 const allPlan=buildMonthlyProposal(allInput,await makerClient.read(a,clientId),'maker-1');
 assert.equal((await monthClient.save(allInput)).monthId,allPlan.summary.monthId);n++;
 const monthlyHead=createBrowserMonthlyClient({db:hd,api:sdk,verifiedSession:session('head-1','approver')});
 const full=await monthlyHead.read(a,allPlan.summary.monthId);
 assert.equal(full.netPaisa,allPlan.summary.netPaisa);assert.deepEqual(full.deductions,allInput.deductions);n+=2;
 const monthlyApproval={schoolId:a,monthId:allPlan.summary.monthId,decision:'approve',reason:''};
 await assert.rejects(()=>monthClient.review(monthlyApproval));n++;
 assert.equal((await monthlyHead.review(monthlyApproval)).reviewRecorded,true);n++;
 assert.equal((await monthlyHead.review(monthlyApproval)).reviewRecorded,true);n++;
 await assert.rejects(()=>monthlyHead.review({...monthlyApproval,decision:'return',reason:'changed'}));n++;
 assert.equal((await monthClient.readReview(a,monthlyApproval.monthId)).decision,'approve');n++;
 const otherMonth={...monthInput,period:4,deductions:{cit:100,savingsGrowthEmployee:0},reference:'SYNTHETIC-LEGACY-CIT'};
 const otherReceipt=await monthClient.save(otherMonth);
 assert.equal((await monthlyHead.review({schoolId:a,monthId:otherReceipt.monthId,decision:'return',reason:'Synthetic correction required'})).decision,'return');n++;
 await assert.rejects(()=>monthlyHead.review({schoolId:a,monthId:otherReceipt.monthId,decision:'approve',reason:''}));n++;
 await assert.rejects(()=>monthlyHead.read(b,monthlyApproval.monthId));n++;
 // Corrections are deterministic successors of a returned version only.
 const revised={...otherMonth,revision:1,deductions:{tax:200},reference:'SYNTHETIC-CORRECTION'};
 const revisedPlan=buildMonthlyProposal(revised,await makerClient.read(a,sid1),'maker-1');
 for(const bad of [{...monthInput,revision:1},{...allInput,revision:1},{...otherMonth,revision:2},{...otherMonth,revision:4}]){
  await assert.rejects(()=>monthClient.save(bad));n++;
 }
 for(const blocked of [{...monthInput,revision:1},{...allInput,revision:1},{...otherMonth,revision:2}]){
  const bp=buildMonthlyProposal(blocked,await makerClient.read(a,blocked.proposalId),'maker-1');
  await no(setDoc(doc(mk,ma(bp.anchor.monthId)),{...bp.anchor,createdAt:serverTimestamp()}));
 }
 assert.equal((await monthClient.save(revised)).monthId,otherReceipt.monthId+'-r1');n++;
 assert.equal((await monthClient.save(revised)).proposalStored,true);n++;
 await assert.rejects(()=>monthClient.save({...revised,deductions:{tax:201}}));n++;
 assert.equal((await monthlyHead.read(a,revisedPlan.summary.monthId)).netPaisa,revisedPlan.summary.netPaisa);n++;
 assert.equal((await monthClient.readReview(a,otherReceipt.monthId)).decision,'return');n++;
 await no(updateDoc(doc(mk,mp(otherReceipt.monthId)),{netPaisa:1}));
 assert.equal((await monthlyHead.review({schoolId:a,monthId:revisedPlan.summary.monthId,decision:'approve',reason:''})).decision,'approve');n++;
 await assert.rejects(()=>monthClient.save({...revised,revision:2}));n++;
 console.log('PASS returned monthly correction, deterministic successor, immutable history, approved and skipped revision denial');

 console.log('PASS full 39-component monthly payload and direct SDK independent review, exact replay, return and cross-school denial');
 const dom=new JSDOM('<main id="app"></main>',{url:'http://127.0.0.1:8080/'});
 const root=dom.window.document.getElementById('app'),event=()=>new dom.window.Event('submit',{cancelable:true,bubbles:true});
 const waitStatus=async expected=>{for(let j=0;j<250;j++){if(root.querySelector('[data-month-status]').textContent.includes(expected))return;await new Promise(r=>setTimeout(r,20));}throw Error('Monthly UI status: '+root.querySelector('[data-month-status]').textContent);};
 const makerUi=mountBrowserMonthDemo({root,client:monthClient,verifiedSession:session('maker-1','accountant')});await makerUi.show();
 root.querySelector('[name=proposalId]').value=sid1;root.querySelector('[name=period]').value='5';root.querySelector('[name=reference]').value='SYNTHETIC-UI';root.querySelector('[name=dearness]').value='1000';root.querySelector('[name=tax]').value='100';
 root.querySelector('form').dispatchEvent(event());await waitStatus('प्रस्ताव सुरक्षित भयो');
 const savedUiId=root.querySelector('[name=monthId]').value;assert.equal(savedUiId,'2083-84-synthetic-salary-staff-05');n++;
 makerUi.reset();const headUi=mountBrowserMonthDemo({root,client:monthlyHead,verifiedSession:session('head-1','approver')});await headUi.show();
 assert.equal(root.querySelector('form').hidden,true);n++;
 root.querySelector('[name=monthId]').value=savedUiId;root.querySelectorAll('form')[1].dispatchEvent(event());await waitStatus('तलब प्रस्ताव खुल्यो');
 assert.ok(root.textContent.includes('खुद तलब रु. 30900.00'));n++;
 root.querySelectorAll('form')[2].dispatchEvent(event());await waitStatus('स्वीकृति सुरक्षित भयो');
 assert.equal((await monthClient.readReview(a,savedUiId)).decision,'approve');n++;
 // Complete the correction loop through the local form (not only direct SDK calls).
 const uiOriginal=await monthClient.save({...monthInput,period:6,reference:'SYNTHETIC-UI-RETURN'});
 await monthlyHead.review({schoolId:a,monthId:uiOriginal.monthId,decision:'return',reason:'Synthetic amount correction'});
 headUi.reset();const correctionUi=mountBrowserMonthDemo({root,client:monthClient,verifiedSession:session('maker-1','accountant')});await correctionUi.show();
 root.querySelector('[name=monthId]').value=uiOriginal.monthId;root.querySelectorAll('form')[1].dispatchEvent(event());
 await waitStatus('तलब प्रस्ताव खुल्यो');
 let editButton;for(let j=0;j<250&&!editButton;j++){editButton=[...root.querySelectorAll('button')].find(b=>b.textContent==='तलब सच्याउनुहोस्');if(!editButton||editButton.disabled){editButton=null;await new Promise(r=>setTimeout(r,20));}}
 assert.ok(editButton);editButton.click();assert.equal(root.querySelector('[name=proposalId]').readOnly,true);assert.equal(root.querySelector('[name=period]').value,'6');n+=3;
 root.querySelector('[name=tax]').value='200';root.querySelector('form').dispatchEvent(event());await waitStatus('प्रस्ताव सुरक्षित भयो');
 assert.equal(root.querySelector('[name=monthId]').value,uiOriginal.monthId+'-r1');n++;
 assert.equal((await monthClient.readReview(a,uiOriginal.monthId)).decision,'return');n++;
 assert.equal((await monthlyHead.read(a,uiOriginal.monthId+'-r1')).deductions.tax,20000);n++;
 await monthlyHead.review({schoolId:a,monthId:uiOriginal.monthId+'-r1',decision:'approve',reason:''});
 correctionUi.reset();
 console.log('PASS local monthly form returned correction and reapproval with immutable prior history');
 // Bank evidence is not a payment. Only one immutable receipt per staff/month,
 // even when the approved salary is a corrected version.
 const beBase=uiOriginal.monthId,beVersion=beBase+'-r1',beRow=await monthlyHead.read(a,beVersion);
 const bePath=id=>sr+'accounting_salary_browser_bank_evidence/'+id,berPath=id=>sr+'accounting_salary_browser_bank_evidence_reviews/'+id;
 const be=(o={})=>({schoolId:a,fiscalYear:'2083/84',evidenceId:beBase,monthId:beVersion,staffId:beRow.staffId,period:beRow.period,makerUid:'maker-1',approverUid:'head-1',amountPaisa:beRow.netPaisa,bankReference:'SYNTHETIC-BANK-REFERENCE',depositDate:'2083-09-15',schema:'browser-salary-bank-evidence-v1',createdAt:serverTimestamp(),...o});
 const ber=(o={})=>({schoolId:a,fiscalYear:'2083/84',evidenceId:beBase,monthId:beVersion,makerUid:'maker-1',approverUid:'head-1',decision:'approve',reason:'',schema:'browser-salary-bank-evidence-review-v1',createdAt:serverTimestamp(),...o});
 await no(setDoc(doc(hd,berPath(beBase)),ber()));
 for(const bad of [{monthId:beBase},{amountPaisa:beRow.netPaisa+1},{amountPaisa:0},{depositDate:'2083-08-30'},{depositDate:'2084-04-01'},{bankReference:''},{staffId:'missing'},{period:5},{paymentAuthorized:true},{bankAccount:'synthetic'}])await no(setDoc(doc(mk,bePath(beBase)),be(bad)));
 await no(setDoc(doc(mk,bePath(beVersion)),be({evidenceId:beVersion})));
 await no(setDoc(doc(hd,bePath(beBase)),be()));
 await yes(setDoc(doc(mk,bePath(beBase)),be()));
 await yes(getDoc(doc(hd,bePath(beBase))));
 await no(getDoc(doc(db('other-maker'),bePath(beBase))));
 await no(updateDoc(doc(mk,bePath(beBase)),{amountPaisa:1}));
 await no(deleteDoc(doc(mk,bePath(beBase))));
 await no(setDoc(doc(mk,berPath(beBase)),ber()));
 await no(setDoc(doc(hd,berPath(beBase)),ber({monthId:beBase})));
 await no(setDoc(doc(hd,berPath(beBase)),ber({decision:'return'})));
 await yes(setDoc(doc(hd,berPath(beBase)),ber()));
 await yes(getDoc(doc(mk,berPath(beBase))));
 await no(updateDoc(doc(hd,berPath(beBase)),{decision:'return'}));
 await no(setDoc(doc(hd,yp(a)+'/records/'+beBase),{schoolId:a,amountPaisa:beRow.netPaisa}));
 console.log('PASS approved corrected monthly bank evidence, exact net/date, independent review, no payment or posting');
 // Real SDK: save another approved month's evidence, retry and independently review.
 const bankInput={schoolId:a,monthId:savedUiId,bankReference:'SYNTHETIC-SDK-BANK',depositDate:'2083-08-20'};
 await assert.rejects(()=>monthlyHead.saveBankEvidence(bankInput));n++;
 await assert.rejects(()=>monthClient.saveBankEvidence({...bankInput,depositDate:'2083-07-30'}));n++;
 await assert.rejects(()=>monthClient.saveBankEvidence({...bankInput,amountPaisa:1}));n++;
 await assert.rejects(()=>monthClient.saveBankEvidence({...bankInput,monthId:otherReceipt.monthId}));n++;
 const bankSaved=await monthClient.saveBankEvidence(bankInput);assert.equal(bankSaved.evidenceStored,true);n++;
 assert.equal((await monthClient.saveBankEvidence(bankInput)).evidenceId,bankSaved.evidenceId);n++;
 await assert.rejects(()=>monthClient.saveBankEvidence({...bankInput,bankReference:'CHANGED'}));n++;
 assert.equal((await monthlyHead.readBankEvidence(a,savedUiId)).amountPaisa,3090000);n++;
 const bankDecision={schoolId:a,monthId:savedUiId,decision:'approve',reason:''};
 await assert.rejects(()=>monthClient.reviewBankEvidence(bankDecision));n++;
 assert.equal((await monthlyHead.reviewBankEvidence(bankDecision)).reviewRecorded,true);n++;
 assert.equal((await monthlyHead.reviewBankEvidence(bankDecision)).decision,'approve');n++;
 await assert.rejects(()=>monthlyHead.reviewBankEvidence({...bankDecision,decision:'return',reason:'changed'}));n++;
 console.log('PASS direct bank evidence SDK exact net, retry, independent decision, immutable receipt');
 // All fourteen explicitly mapped fund types from the full component proposal.
 const fundPath=eid=>sr+'accounting_salary_browser_fund_evidence/'+eid;
 const fundReviewPath=eid=>sr+'accounting_salary_browser_fund_evidence_reviews/'+eid;
 const fundRow=full, fundBase=full.monthId;
 const fund=(fundId,employeePaisa,employerPaisa,o={})=>({schoolId:a,fiscalYear:'2083/84',evidenceId:fundBase+'-'+fundId,monthId:fundBase,staffId:fundRow.staffId,period:fundRow.period,makerUid:'maker-1',approverUid:'head-1',fundId,employeePaisa,employerPaisa,amountPaisa:employeePaisa+employerPaisa,remittanceReference:'SYNTHETIC-FUND-REF',depositDate:'2083-07-15',schema:'browser-salary-fund-evidence-v1',createdAt:serverTimestamp(),...o});
 const fundReview=(fundId,o={})=>({schoolId:a,fiscalYear:'2083/84',evidenceId:fundBase+'-'+fundId,monthId:fundBase,fundId,makerUid:'maker-1',approverUid:'head-1',decision:'approve',reason:'',schema:'browser-salary-fund-evidence-review-v1',createdAt:serverTimestamp(),...o});
 const epfId=fundBase+'-epf';
 await no(setDoc(doc(hd,fundReviewPath(epfId)),fundReview('epf')));
 for(const bad of [{amountPaisa:201},{employeePaisa:99,employerPaisa:101},{amountPaisa:0},{depositDate:'2083-05-30'},{depositDate:'2084-04-01'},{remittanceReference:''},{staffId:'missing'},{monthId:otherReceipt.monthId},{postingAuthorized:true},{fundId:'tax'}])await no(setDoc(doc(mk,fundPath(epfId)),fund('epf',100,100,bad)));
 await no(setDoc(doc(mk,fundPath(fundBase+'-r1-epf')),fund('epf',100,100,{evidenceId:fundBase+'-r1-epf'})));
 await no(setDoc(doc(hd,fundPath(epfId)),fund('epf',100,100)));
 for(const f of ['loan','other','citLegacy'])await no(setDoc(doc(mk,fundPath(fundBase+'-'+f)),fund(f,100,0)));
 for(const [f,employeeKey,employerKey] of [["epf","pfEmployee","pfEmployer"],["teacherInsurance","teacherInsuranceEmployee","teacherInsuranceEmployer"],["savingsGrowth","savingsGrowthEmployee","savingsGrowthEmployer"],["citPension","citPensionEmployee","citPensionEmployer"],["pension","pensionEmployee","pensionEmployer"],["ssf","ssfEmployee","ssfEmployer"],["insurance","insuranceEmployee","insuranceEmployer"],["health","healthInsuranceEmployee","healthInsuranceEmployer"],["accident","accidentInsuranceEmployee","accidentInsuranceEmployer"],["gratuity",null,"gratuityEmployer"],["epfLoan","pfLoan",null],["citLoan","citLoan",null],["ssfLoan","ssfLoan",null],["tax","tax",null]]){
  const eid=fundBase+'-'+f,employee=full.deductions[employeeKey]??0,employer=full.employer[employerKey]??0;
  await yes(setDoc(doc(mk,fundPath(eid)),fund(f,employee,employer)));
  await yes(getDoc(doc(hd,fundPath(eid))));
  await no(setDoc(doc(mk,fundReviewPath(eid)),fundReview(f)));
  await yes(setDoc(doc(hd,fundReviewPath(eid)),fundReview(f)));
  await yes(getDoc(doc(mk,fundReviewPath(eid))));
 }
 await no(getDoc(doc(db('other-maker'),fundPath(epfId))));
 await no(updateDoc(doc(mk,fundPath(epfId)),{amountPaisa:1}));
 await no(deleteDoc(doc(mk,fundPath(epfId))));
 await no(setDoc(doc(hd,fundReviewPath(epfId)),fundReview('epf')));
 await no(updateDoc(doc(hd,fundReviewPath(epfId)),{decision:'return'}));
 await no(setDoc(doc(hd,yp(a)+'/records/'+epfId),{schoolId:a,amountPaisa:200}));
 console.log('PASS fourteen direct fund evidence types, exact employee and employer components, independent reviews and locked ledger');
 const fundInput={schoolId:a,monthId:beVersion,fundId:'epf',remittanceReference:'SYNTHETIC-SDK-EPF',depositDate:'2083-09-20'};
 await assert.rejects(()=>monthlyHead.saveFundEvidence(fundInput));n++;
 await assert.rejects(()=>monthClient.saveFundEvidence({...fundInput,amountPaisa:1}));n++;
 await assert.rejects(()=>monthClient.saveFundEvidence({...fundInput,monthId:beBase}));n++;
 await assert.rejects(()=>monthClient.saveFundEvidence({...fundInput,fundId:'other'}));n++;
 await assert.rejects(()=>monthClient.saveFundEvidence({...fundInput,depositDate:'2083-08-30'}));n++;
 const fsaved=await monthClient.saveFundEvidence(fundInput);assert.equal(fsaved.evidenceId,beBase+'-epf');n++;
 assert.equal((await monthClient.saveFundEvidence(fundInput)).evidenceStored,true);n++;
 await assert.rejects(()=>monthClient.saveFundEvidence({...fundInput,remittanceReference:'CHANGED'}));n++;
 const fstored=await monthlyHead.readFundEvidence(a,beVersion,'epf');assert.equal(fstored.employeePaisa,300000);assert.equal(fstored.employerPaisa,300000);n+=2;
 const fdecision={schoolId:a,monthId:beVersion,fundId:'epf',decision:'approve',reason:''};
 await assert.rejects(()=>monthClient.reviewFundEvidence(fdecision));n++;
 assert.equal((await monthlyHead.reviewFundEvidence(fdecision)).reviewRecorded,true);n++;
 assert.equal((await monthlyHead.reviewFundEvidence(fdecision)).decision,'approve');n++;
 assert.equal((await monthClient.readFundReview(a,beVersion,'epf')).decision,'approve');n++;
 await assert.rejects(()=>monthlyHead.reviewFundEvidence({...fdecision,decision:'return',reason:'changed'}));n++;
 await assert.rejects(()=>monthlyHead.readFundEvidence(b,beVersion,'epf'));n++;
 console.log('PASS direct fund SDK exact components, corrected revision, immutable replay and independent review');
 // Atomic budget+bank+expense state and unique voucher, single-expense demo.
 const atomicMonth=await monthClient.save({...monthInput,period:7,earnings:{},deductions:{},employer:{},reference:'SYNTHETIC-ATOMIC'});
 const atomicMid=atomicMonth.monthId;
 await monthlyHead.review({schoolId:a,monthId:atomicMid,decision:'approve',reason:''});
 await monthClient.saveBankEvidence({schoolId:a,monthId:atomicMid,bankReference:'SYNTHETIC-ATOMIC-BANK',depositDate:'2083-10-12'});
 await monthlyHead.reviewBankEvidence({schoolId:a,monthId:atomicMid,decision:'approve',reason:''});
 const atomicStatePath=sr+'accounting_salary_atomic_demo_state/2083-84',atomicVoucherPath=id=>sr+'accounting_salary_atomic_demo_vouchers/'+id;
 const atomicSource=await monthlyHead.read(a,atomicMid),amt=atomicSource.netPaisa;
 const seedAtomic={schema:'atomic-single-expense-demo-state-v1',syntheticOnly:true,schoolId:a,fiscalYear:'2083/84',status:'open',makerUid:'maker-1',approverUid:'head-1',expenseAccountId:'synthetic-expense',bankAccountId:'synthetic-bank',economicCode:'00001',fundingSourceId:'synthetic-grant',revision:0,lastVoucherId:'',lastDate:'',budgetRemainingPaisa:amt*2,bankBalancePaisa:amt*2,expensePaisa:0};
 await env.withSecurityRulesDisabled(ctx=>setDoc(doc(ctx.firestore(),atomicStatePath),seedAtomic));
 const atomicV=(o={})=>({schoolId:a,fiscalYear:'2083/84',voucherId:atomicMid,monthId:atomicMid,staffId:atomicSource.staffId,period:7,makerUid:'maker-1',approverUid:'head-1',amountPaisa:amt,date:'2083-10-12',expenseAccountId:seedAtomic.expenseAccountId,bankAccountId:seedAtomic.bankAccountId,economicCode:'00001',fundingSourceId:'synthetic-grant',stateRevision:1,schema:'atomic-single-expense-demo-voucher-v1',syntheticOnly:true,createdAt:serverTimestamp(),...o});
 const nextAtomic={...seedAtomic,revision:1,lastVoucherId:atomicMid,lastDate:'2083-10-12',budgetRemainingPaisa:amt,bankBalancePaisa:amt,expensePaisa:amt};
 function atomicBatch(actor,v=atomicV(),s=nextAtomic){const batch=writeBatch(actor);batch.set(doc(actor,atomicVoucherPath(v.voucherId)),v);batch.set(doc(actor,atomicStatePath),s);return batch.commit();}
 await no(setDoc(doc(hd,atomicVoucherPath(atomicMid)),atomicV()));
 await no(setDoc(doc(hd,atomicStatePath),nextAtomic));
 await no(atomicBatch(mk));
 for(const bad of [{amountPaisa:amt+1},{economicCode:'00002'},{date:'2083-10-13'},{stateRevision:2},{schoolId:b},{syntheticOnly:false},{monthId:beVersion},{voucherId:atomicMid+'-r1'}])await no(atomicBatch(hd,atomicV(bad)));
 for(const bad of [{bankBalancePaisa:amt+1},{budgetRemainingPaisa:amt+1},{expensePaisa:amt-1},{revision:2},{lastVoucherId:'fake'},{economicCode:'00002'},{status:'closed'}])await no(atomicBatch(hd,atomicV(),{...nextAtomic,...bad}));
 await env.withSecurityRulesDisabled(ctx=>updateDoc(doc(ctx.firestore(),atomicStatePath),{budgetRemainingPaisa:amt-1}));
 await no(atomicBatch(hd,atomicV(),{...nextAtomic,budgetRemainingPaisa:-1}));
 await env.withSecurityRulesDisabled(ctx=>updateDoc(doc(ctx.firestore(),atomicStatePath),{budgetRemainingPaisa:amt*2,bankBalancePaisa:amt-1}));
 await no(atomicBatch(hd,atomicV(),{...nextAtomic,bankBalancePaisa:-1}));
 await env.withSecurityRulesDisabled(ctx=>setDoc(doc(ctx.firestore(),atomicStatePath),seedAtomic));
 await yes(atomicBatch(hd));
 assert.equal((await getDocFromServer(doc(hd,atomicStatePath))).data().expensePaisa,amt);n++;
 assert.equal((await getDocFromServer(doc(hd,atomicVoucherPath(atomicMid)))).data().amountPaisa,amt);n++;
 await no(atomicBatch(hd));
 await no(deleteDoc(doc(hd,atomicVoucherPath(atomicMid))));
 await no(updateDoc(doc(hd,atomicStatePath),{expensePaisa:0}));
 await no(getDoc(doc(db('other-maker'),atomicStatePath)));
 await no(setDoc(doc(hd,yp(a)+'/records/'+atomicMid),{schoolId:a,amountPaisa:amt}));
 console.log('PASS atomic direct single-expense salary demo: matched evidence, one voucher, exact budget/bank/expense update, insufficient funds and replay denied');
 // Two separately approved months compete for the last available budget.
 // Both use the same observed state revision; exactly one batch may commit.
 const raceRows=[];
 for(const period of [8,9]){
  const saved=await monthClient.save({...monthInput,period,earnings:{},deductions:{},employer:{},reference:'SYNTHETIC-ATOMIC-RACE'});
  const monthId=saved.monthId,date=period===8?'2083-11-12':'2083-12-12';
  await monthlyHead.review({schoolId:a,monthId,decision:'approve',reason:''});
  await monthClient.saveBankEvidence({schoolId:a,monthId,bankReference:'SYNTHETIC-RACE-'+period,depositDate:date});
  await monthlyHead.reviewBankEvidence({schoolId:a,monthId,decision:'approve',reason:''});
  raceRows.push({v:atomicV({voucherId:monthId,monthId,period,date,stateRevision:2}),s:{...nextAtomic,revision:2,lastVoucherId:monthId,lastDate:date,budgetRemainingPaisa:0,bankBalancePaisa:0,expensePaisa:amt*2}});
 }
 const raced=await Promise.allSettled(raceRows.map(({v,s})=>atomicBatch(hd,v,s)));
 assert.equal(raced.filter(x=>x.status==='fulfilled').length,1);n++;
 assert.equal(raced.filter(x=>x.status==='rejected').length,1);n++;
 const finalAtomic=(await getDocFromServer(doc(hd,atomicStatePath))).data();
 assert.equal(finalAtomic.revision,2);assert.equal(finalAtomic.expensePaisa,amt*2);assert.equal(finalAtomic.budgetRemainingPaisa,0);assert.equal(finalAtomic.bankBalancePaisa,0);n+=4;
 const winner=raceRows.find(x=>x.v.voucherId===finalAtomic.lastVoucherId),loser=raceRows.find(x=>x!==winner);
 assert.ok(winner&&loser);n++;
 assert.equal((await getDocFromServer(doc(hd,atomicVoucherPath(winner.v.voucherId)))).data().stateRevision,2);n++;
 await env.withSecurityRulesDisabled(async ctx=>{assert.equal((await getDoc(doc(ctx.firestore(),atomicVoucherPath(loser.v.voucherId)))).exists(),false);n++;});
 await no(atomicBatch(hd,{...loser.v,stateRevision:3},{...finalAtomic,revision:3,lastVoucherId:loser.v.voucherId,lastDate:loser.v.date,budgetRemainingPaisa:-amt,bankBalancePaisa:-amt,expensePaisa:amt*3}));
 console.log('PASS concurrent distinct approved salary vouchers: exactly one last-budget winner, rejected voucher absent, no negative balances');
 // Multi-component fixture uses an already approved corrected month and bank proof.
 const multi=await monthlyHead.read(a,beVersion),multiVid=beBase;
 const multiGroups=[["earnings",["basePlusGrade","incentive","dearness","headship","local","festival","dress","technical","arrears","municipalTopup","provinceTopup","schoolTopup","otherEarning"],"earnings","expense"],["employerExpense",["pfEmployer","pensionEmployer","ssfEmployer","insuranceEmployer","teacherInsuranceEmployer","savingsGrowthEmployer","citPensionEmployer","healthInsuranceEmployer","accidentInsuranceEmployer","gratuityEmployer","otherEmployer"],"employer","expense"],["employeeLiability",["tax","pfEmployee","pensionEmployee","ssfEmployee","cit","savingsGrowthEmployee","citPensionEmployee","teacherInsuranceEmployee","insuranceEmployee","healthInsuranceEmployee","accidentInsuranceEmployee","loan","pfLoan","citLoan","ssfLoan","otherDeduction"],"deductions","liability"],["employerLiability",["pfEmployer","pensionEmployer","ssfEmployer","insuranceEmployer","teacherInsuranceEmployer","savingsGrowthEmployer","citPensionEmployer","healthInsuranceEmployer","accidentInsuranceEmployer","gratuityEmployer","otherEmployer"],"employer","liability"]];
 const multiPath=k=>sr+'accounting_salary_multi_demo_state/'+k,multiVP=sr+'accounting_salary_multi_demo_vouchers/'+multiVid;
 const multiSeeds=Object.fromEntries(multiGroups.map(([kind,keys,field,type])=>[kind,{schema:'atomic-multi-demo-state-v1',syntheticOnly:true,schoolId:a,fiscalYear:'2083/84',status:'open',makerUid:'maker-1',approverUid:'head-1',kind,revision:0,lastVoucherId:'',lastDate:'',amounts:Object.fromEntries(keys.map(k=>[k,0])),limits:type==='expense'?Object.fromEntries(keys.map(k=>[k,10000000])):{},bankBalancePaisa:kind==='earnings'?10000000:0}]));
 for(const [k,s] of Object.entries(multiSeeds))await adminSet(multiPath(k),s);
 const multiNext=Object.fromEntries(multiGroups.map(([kind,keys,field])=>[kind,{...multiSeeds[kind],revision:1,lastVoucherId:multiVid,lastDate:'2083-09-15',amounts:Object.fromEntries(keys.map(k=>[k,k==='basePlusGrade'?multi.basePlusGradePaisa:multi[field][k]??0])),bankBalancePaisa:kind==='earnings'?10000000-multi.netPaisa:0}]));
 const multiVoucher={schoolId:a,fiscalYear:'2083/84',voucherId:multiVid,monthId:beVersion,staffId:multi.staffId,period:multi.period,makerUid:'maker-1',approverUid:'head-1',earnings:multi.earnings,deductions:multi.deductions,employer:multi.employer,basePlusGradePaisa:multi.basePlusGradePaisa,netPaisa:multi.netPaisa,totalCostPaisa:multi.totalCostPaisa,date:'2083-09-15',stateRevision:1,schema:'atomic-multi-demo-voucher-v1',syntheticOnly:true,createdAt:serverTimestamp()};
 function multiBatch(actor,v=multiVoucher,states=multiNext,omit=[]){const batch=writeBatch(actor);if(!omit.includes('voucher'))batch.set(doc(actor,multiVP),v);for(const [k,s] of Object.entries(states))if(!omit.includes(k))batch.set(doc(actor,multiPath(k)),s);return batch.commit();}
 for(const k of ['voucher',...Object.keys(multiSeeds)])await no(multiBatch(hd,multiVoucher,multiNext,[k]));
 await no(multiBatch(mk));
 for(const bad of [{netPaisa:1},{earnings:{}},{deductions:{}},{employer:{}},{monthId:beBase},{totalCostPaisa:1},{stateRevision:2}])await no(multiBatch(hd,{...multiVoucher,...bad}));
 for(const [k,key] of [['earnings','basePlusGrade'],['employerExpense','pfEmployer'],['employeeLiability','tax'],['employerLiability','pfEmployer']]){
  await no(multiBatch(hd,multiVoucher,{...multiNext,[k]:{...multiNext[k],amounts:{...multiNext[k].amounts,[key]:multiNext[k].amounts[key]+1}}}));
 }
 await no(multiBatch(hd,multiVoucher,{...multiNext,earnings:{...multiNext.earnings,bankBalancePaisa:1}}));
 await no(multiBatch(hd,multiVoucher,{...multiNext,employeeLiability:{...multiNext.employeeLiability,amounts:{...multiNext.employeeLiability.amounts,tax:multiNext.employeeLiability.amounts.tax+0.5}}}));
 await no(multiBatch(hd,multiVoucher,{...multiNext,earnings:{...multiNext.earnings,schoolId:b}}));
 await no(multiBatch(hd,multiVoucher,{...multiNext,earnings:{...multiNext.earnings,limits:{...multiNext.earnings.limits,basePlusGrade:99999999}}}));
 await adminSet(multiPath('earnings'),{...multiSeeds.earnings,limits:{...multiSeeds.earnings.limits,basePlusGrade:1}});
 await no(multiBatch(hd));await adminSet(multiPath('earnings'),multiSeeds.earnings);
 await yes(multiBatch(hd));
 for(const [k,s] of Object.entries(multiNext)){const actual=(await getDocFromServer(doc(hd,multiPath(k)))).data();assert.deepEqual(actual,s);n++;}
 await no(multiBatch(hd));await no(deleteDoc(doc(hd,multiVP)));await no(getDoc(doc(db('other-maker'),multiVP)));
 await no(setDoc(doc(hd,yp(a)+'/records/'+multiVid),{schoolId:a,amountPaisa:multi.totalCostPaisa}));
 console.log('PASS atomic multi-component salary demo: every expense and liability slot, bank debit, missing group rollback, budget and tampering denial');
 // Settle the already independently approved EPF receipt from corrected salary.
 const settleId=beBase+'-epf',settlePath=sr+'accounting_salary_multi_demo_settlements/'+settleId;
 const fundE=await monthlyHead.readFundEvidence(a,beVersion,'epf');
 const settleVoucher={schoolId:a,fiscalYear:'2083/84',voucherId:settleId,salaryVoucherId:multiVid,monthId:beVersion,staffId:multi.staffId,period:multi.period,makerUid:'maker-1',approverUid:'head-1',fundId:'epf',employeePaisa:fundE.employeePaisa,employerPaisa:fundE.employerPaisa,amountPaisa:fundE.amountPaisa,date:fundE.depositDate,stateRevision:2,schema:'atomic-multi-demo-settlement-v1',syntheticOnly:true,createdAt:serverTimestamp()};
 const settleNext=Object.fromEntries(Object.entries(multiNext).map(([k,s])=>[k,{...s,revision:2,lastVoucherId:settleId,lastDate:fundE.depositDate,amounts:{...s.amounts}}]));
 settleNext.earnings.bankBalancePaisa-=fundE.amountPaisa;
 settleNext.employeeLiability.amounts.pfEmployee-=fundE.employeePaisa;
 settleNext.employerLiability.amounts.pfEmployer-=fundE.employerPaisa;
 function settleBatch(actor,v=settleVoucher,states=settleNext,omit=[]){const batch=writeBatch(actor);if(!omit.includes('voucher'))batch.set(doc(actor,settlePath),v);for(const [k,s] of Object.entries(states))if(!omit.includes(k))batch.set(doc(actor,multiPath(k)),s);return batch.commit();}
 for(const k of ['voucher',...Object.keys(multiSeeds)])await no(settleBatch(hd,settleVoucher,settleNext,[k]));
 await no(settleBatch(mk));
 for(const bad of [{amountPaisa:1},{employeePaisa:fundE.employeePaisa-1,employerPaisa:fundE.employerPaisa+1},{monthId:beBase},{salaryVoucherId:atomicMid},{fundId:'tax'},{date:'2083-09-19'},{stateRevision:3}])await no(settleBatch(hd,{...settleVoucher,...bad}));
 await no(settleBatch(hd,settleVoucher,{...settleNext,earnings:{...settleNext.earnings,amounts:{...settleNext.earnings.amounts,basePlusGrade:multi.basePlusGradePaisa+fundE.amountPaisa}}}));
 await no(settleBatch(hd,settleVoucher,{...settleNext,employeeLiability:{...settleNext.employeeLiability,amounts:{...settleNext.employeeLiability.amounts,tax:0}}}));
 await no(settleBatch(hd,settleVoucher,{...settleNext,earnings:{...settleNext.earnings,bankBalancePaisa:settleNext.earnings.bankBalancePaisa+1}}));
 await yes(settleBatch(hd));
 for(const [k,s] of Object.entries(settleNext)){assert.deepEqual((await getDocFromServer(doc(hd,multiPath(k)))).data(),s);n++;}
 assert.equal(settleNext.employeeLiability.amounts.pfEmployee,0);assert.equal(settleNext.employerLiability.amounts.pfEmployer,0);n+=2;
 await no(settleBatch(hd));await no(deleteDoc(doc(hd,settlePath)));await no(getDoc(doc(db('other-maker'),settlePath)));
 console.log('PASS atomic fund settlement demo: exact approved EPF receipt, bank debit and both liabilities reduced, expense unchanged, missing group/replay denied');
 // All named funds, including employee-only and employer-only categories,
 // are settled against the SAME advancing ledger rather than reset fixtures.
 const supportedD=Object.fromEntries(PAYROLL_COMPONENTS.filter(c=>c.type==='deduction'&&!['cit','loan','otherDeduction'].includes(c.id)).map(c=>[c.id,100]));
 const supportedE=Object.fromEntries(PAYROLL_COMPONENTS.filter(c=>c.type==='employerContribution'&&c.id!=='otherEmployer').map(c=>[c.id,200]));
 const supportedPay=await monthClient.save({...monthInput,period:10,earnings:{dearness:1000},deductions:supportedD,employer:supportedE,reference:'SYNTHETIC-ALL-FUND-SETTLEMENT'});
 const supportedMid=supportedPay.monthId;
 await monthlyHead.review({schoolId:a,monthId:supportedMid,decision:'approve',reason:''});
 await monthClient.saveBankEvidence({schoolId:a,monthId:supportedMid,bankReference:'SYNTHETIC-ALL-FUND-BANK',depositDate:'2084-01-10'});
 await monthlyHead.reviewBankEvidence({schoolId:a,monthId:supportedMid,decision:'approve',reason:''});
 const supported=await monthlyHead.read(a,supportedMid);
 const allFundPairs=[["epf","pfEmployee","pfEmployer"],["teacherInsurance","teacherInsuranceEmployee","teacherInsuranceEmployer"],["savingsGrowth","savingsGrowthEmployee","savingsGrowthEmployer"],["citPension","citPensionEmployee","citPensionEmployer"],["pension","pensionEmployee","pensionEmployer"],["ssf","ssfEmployee","ssfEmployer"],["insurance","insuranceEmployee","insuranceEmployer"],["health","healthInsuranceEmployee","healthInsuranceEmployer"],["accident","accidentInsuranceEmployee","accidentInsuranceEmployer"],["gratuity",null,"gratuityEmployer"],["epfLoan","pfLoan",null],["citLoan","citLoan",null],["ssfLoan","ssfLoan",null],["tax","tax",null]];
 const originalFundState=structuredClone(settleNext);
 const supportedVoucher={...multiVoucher,voucherId:supportedMid,monthId:supportedMid,staffId:supported.staffId,period:supported.period,earnings:supported.earnings,deductions:supported.deductions,employer:supported.employer,basePlusGradePaisa:supported.basePlusGradePaisa,netPaisa:supported.netPaisa,totalCostPaisa:supported.totalCostPaisa,date:'2084-01-10',stateRevision:3,createdAt:serverTimestamp()};
 function lifecycleBatch(v,states,collection){const batch=writeBatch(hd);batch.set(doc(hd,sr+collection+'/'+v.voucherId),v);for(const [k,s] of Object.entries(states))batch.set(doc(hd,multiPath(k)),s);return batch.commit();}
 let lifecycle=Object.fromEntries(multiGroups.map(([kind,keys,field])=>[kind,{...originalFundState[kind],revision:3,lastVoucherId:supportedMid,lastDate:supportedVoucher.date,amounts:Object.fromEntries(keys.map(k=>[k,originalFundState[kind].amounts[k]+(k==='basePlusGrade'?supported.basePlusGradePaisa:supported[field][k]??0)])),bankBalancePaisa:originalFundState[kind].bankBalancePaisa-(kind==='earnings'?supported.netPaisa:0)}]));
 await yes(lifecycleBatch(supportedVoucher,lifecycle,'accounting_salary_multi_demo_vouchers'));
 const accrued=structuredClone(lifecycle);
 let paidFunds=0;
 for(const [fundId,employeeKey,employerKey] of allFundPairs){
  const depositDate='2084-01-11',evidenceId=supportedMid+'-'+fundId;
  await monthClient.saveFundEvidence({schoolId:a,monthId:supportedMid,fundId,remittanceReference:'SYNTHETIC-ALL-FUND-'+fundId,depositDate});
  await monthlyHead.reviewFundEvidence({schoolId:a,monthId:supportedMid,fundId,decision:'approve',reason:''});
  const e=await monthlyHead.readFundEvidence(a,supportedMid,fundId);
  const employee=supportedD[employeeKey]??0,employer=supportedE[employerKey]??0;
  assert.equal(e.employeePaisa,employee);assert.equal(e.employerPaisa,employer);n+=2;
  const v={...settleVoucher,voucherId:evidenceId,salaryVoucherId:supportedMid,monthId:supportedMid,staffId:supported.staffId,period:supported.period,fundId,employeePaisa:employee,employerPaisa:employer,amountPaisa:employee+employer,date:depositDate,stateRevision:lifecycle.earnings.revision+1,createdAt:serverTimestamp()};
  const next=Object.fromEntries(Object.entries(lifecycle).map(([k,s])=>[k,{...s,revision:v.stateRevision,lastVoucherId:evidenceId,lastDate:depositDate,amounts:{...s.amounts}}]));
  next.earnings.bankBalancePaisa-=v.amountPaisa;
  if(employeeKey)next.employeeLiability.amounts[employeeKey]-=employee;
  if(employerKey)next.employerLiability.amounts[employerKey]-=employer;
  await yes(lifecycleBatch(v,next,'accounting_salary_multi_demo_settlements'));
  await no(lifecycleBatch(v,next,'accounting_salary_multi_demo_settlements'));
  lifecycle=next;paidFunds+=v.amountPaisa;
 }
 assert.equal(paidFunds,supported.deductionPaisa+supported.employerPaisa);n++;
 assert.equal(lifecycle.earnings.bankBalancePaisa,originalFundState.earnings.bankBalancePaisa-supported.totalCostPaisa);n++;
 assert.deepEqual(lifecycle.earnings.amounts,accrued.earnings.amounts);assert.deepEqual(lifecycle.employerExpense.amounts,accrued.employerExpense.amounts);n+=2;
 assert.deepEqual(lifecycle.employeeLiability.amounts,originalFundState.employeeLiability.amounts);assert.deepEqual(lifecycle.employerLiability.amounts,originalFundState.employerLiability.amounts);n+=2;
 for(const [k,s] of Object.entries(lifecycle)){assert.deepEqual((await getDocFromServer(doc(hd,multiPath(k)))).data(),s);n++;}
 assert.equal(lifecycle.earnings.revision,17);n++;
 console.log('PASS all fourteen named funds atomic lifecycle: prior unpaid liabilities preserved, full bank reconciliation, no repeated expense or duplicate settlement');
 const atomicClient=createAtomicDemoClient({db:hd,api:{...sdk,writeBatch},verifiedSession:session('head-1','approver')});
 const wrongAtomicClient=createAtomicDemoClient({db:mk,api:{...sdk,writeBatch},verifiedSession:session('maker-1','accountant')});
 assert.throws(()=>createAtomicDemoClient({db:{app:{options:{projectId:'smss-exam-portal-v47'}},_databaseId:{projectId:'smss-exam-portal-v47'}},api:{...sdk,writeBatch},verifiedSession:session('head-1','approver')}));n++;
 const newSalary=await monthClient.save({...monthInput,period:11,reference:'SYNTHETIC-ATOMIC-SDK'});
 await monthlyHead.review({schoolId:a,monthId:newSalary.monthId,decision:'approve',reason:''});
 await monthClient.saveBankEvidence({schoolId:a,monthId:newSalary.monthId,bankReference:'SYNTHETIC-ATOMIC-SDK-BANK',depositDate:'2084-02-10'});
 await monthlyHead.reviewBankEvidence({schoolId:a,monthId:newSalary.monthId,decision:'approve',reason:''});
 const sdkInput={schoolId:a,monthId:newSalary.monthId,expectedRevision:17};
 await assert.rejects(()=>wrongAtomicClient.postSalary(sdkInput));n++;
 await assert.rejects(()=>atomicClient.postSalary({...sdkInput,expectedRevision:16}));n++;
 const sdkPosted=await atomicClient.postSalary(sdkInput);assert.equal(sdkPosted.stateRevision,18);n++;
 const sdkVoucher=await atomicClient.readVoucher(a,newSalary.monthId);assert.equal(sdkVoucher.stateRevision,18);n++;
 await assert.rejects(()=>atomicClient.postSalary(sdkInput));n++;
 await monthClient.saveFundEvidence({schoolId:a,monthId:newSalary.monthId,fundId:'epf',remittanceReference:'SYNTHETIC-ATOMIC-SDK-EPF',depositDate:'2084-02-11'});
 await monthlyHead.reviewFundEvidence({schoolId:a,monthId:newSalary.monthId,fundId:'epf',decision:'approve',reason:''});
 const sdkFund={schoolId:a,monthId:newSalary.monthId,fundId:'epf',expectedRevision:18};
 const sdkSettled=await atomicClient.settleFund(sdkFund);assert.equal(sdkSettled.stateRevision,19);n++;
 assert.equal((await atomicClient.readVoucher(a,newSalary.monthId,'epf')).amountPaisa,600000);n++;
 await assert.rejects(()=>atomicClient.settleFund(sdkFund));n++;
 assert.equal((await getDocFromServer(doc(hd,multiPath('earnings')))).data().revision,19);n++;
 console.log('PASS direct atomic SDK salary and fund settlement, stale revision rejection, immutable voucher readback and production project denial');
 const ledgerReadInput={schoolId:a,monthId:newSalary.monthId,fundIds:['epf']};
 const ledgerEntry=await monthlyHead.readApprovedLedgerEntry(ledgerReadInput);
 assert.equal(ledgerEntry.month.monthId,newSalary.monthId);assert.equal(ledgerEntry.review.decision,'approve');assert.equal(ledgerEntry.bankReview.decision,'approve');assert.equal(ledgerEntry.receipts.length,1);assert.equal(ledgerEntry.receipts[0].evidence.amountPaisa,600000);n+=5;
 assert.equal((await monthlyHead.readBankReview(a,newSalary.monthId)).decision,'approve');n++;
 assert.deepEqual((await monthClient.readApprovedLedgerEntry(ledgerReadInput)).month.monthId,ledgerEntry.month.monthId);n++;
 assert.equal((await monthlyHead.readApprovedLedgerEntry({...ledgerReadInput,fundIds:[]})).receipts.length,0);n++;
 await assert.rejects(()=>monthlyHead.readApprovedLedgerEntry({...ledgerReadInput,fundIds:['epf','epf']}));n++;
 await assert.rejects(()=>monthlyHead.readApprovedLedgerEntry({...ledgerReadInput,fundIds:['other']}));n++;
 await assert.rejects(()=>monthlyHead.readApprovedLedgerEntry({...ledgerReadInput,schoolId:b}));n++;
 await assert.rejects(()=>monthlyHead.readApprovedLedgerEntry({...ledgerReadInput,monthId:newSalary.monthId+'-r1'}));n++;
 console.log('PASS direct common ledger source reads: approved salary, bank and selected funds via server SDK, scope and duplicate checks; incomplete selections explicitly bounded');
 const reportDom=new JSDOM('<div id="common"></div>',{url:'http://127.0.0.1:8080/'});
 const reportRoot=reportDom.window.document.querySelector('#common'),w=reportDom.window;
 let issued=0,revoked=0,reportBlob=null;
 w.URL.createObjectURL=b=>{reportBlob=b;return 'blob:synthetic-'+(++issued);};w.URL.revokeObjectURL=()=>{revoked++;};
 const commonAccounts=[['bank','bank'],['salary','expense'],['epf','liability'],['tax','liability'],['capital','equity']].map(([id,type])=>({id,type,name:id,schoolId:a,active:true}));
 const commonScope={schoolId:a,fiscalYear:'2083/84'};
 const commonYear=initializeCommonYear({...commonScope,asOf:'2084-03-30',accounts:commonAccounts,opening:[{...commonScope,accountId:'bank',debitPaisa:10000000,creditPaisa:0},{...commonScope,accountId:'capital',debitPaisa:0,creditPaisa:10000000}],budgets:[{...commonScope,accountId:'salary',approvedPaisa:9000000}]});
 const mappingRow=(role,accountId,economicCode=null,fundingSourceId=null)=>({role,accountId,economicCode,fundingSourceId,evidenceReference:'Synthetic mapping'});
 const commonChart={...commonScope,basis:'school-cash-payment',classificationReference:'Synthetic classification',budgetReference:'Synthetic budget',accountingBasisReference:'Synthetic basis',accounts:commonAccounts.filter(x=>x.type!=='equity').map(x=>({accountId:x.id,schoolId:a,type:x.type,active:true})),mappings:[mappingRow('expense:basePlusGrade','salary','00001','grant'),mappingRow('expense:dearness','salary','00002','grant'),mappingRow('expense:pfEmployer','salary','00003','grant'),mappingRow('bank:netSalary','bank'),mappingRow('bank:remit:epf','bank'),mappingRow('payable:epf','epf'),mappingRow('payable:tax','tax')],budgets:['00001','00002','00003'].map(economicCode=>({accountId:'salary',economicCode,fundingSourceId:'grant',availablePaisa:3000000,evidenceReference:'Synthetic allocation'}))};
 let reportSession={schoolId:a,uid:'head-1',role:'approver'};
 const reportUI=mountCommonLedgerDemo({root:reportRoot,client:monthlyHead,verifiedSession:async()=>reportSession,loadSnapshot:async()=>({syntheticOnly:true,year:commonYear,chart:commonChart}),loadSelection:async()=>[ledgerReadInput]});
 await reportUI.show();
 const reportSelect=reportRoot.querySelector('select');reportSelect.value='trial';
 reportRoot.querySelector('form').requestSubmit();
 for(let i=0;i<250&&reportRoot.querySelector('a').hidden&&!reportRoot.textContent.includes('पुष्टि भएन');i++)await new Promise(r=>setTimeout(r,20));
 assert.equal(reportRoot.querySelector('a').hidden,false);assert.match(reportRoot.querySelector('a').download,/preview-common-trial/);assert.ok(reportBlob);n+=3;
 assert.deepEqual([...new Uint8Array(await reportBlob.arrayBuffer()).slice(0,4)],[80,75,3,4]);n++;
 reportSelect.value='budget';reportSelect.dispatchEvent(new w.Event('change'));
 assert.equal(reportRoot.querySelector('a').hidden,true);assert.equal(revoked,1);n+=2;
 reportSession={...reportSession,schoolId:b};reportRoot.querySelector('form').requestSubmit();
 for(let i=0;i<250&&!reportRoot.textContent.includes('पुष्टि भएन');i++)await new Promise(r=>setTimeout(r,20));
 assert.match(reportRoot.textContent,/पुष्टि भएन/);assert.equal(issued,1);n+=2;
 reportUI.reset();assert.equal(reportRoot.querySelector('form').hidden,true);n++;
 reportDom.window.close();
 console.log('PASS local common ledger Excel UI using approved emulator reads, native link preparation, report change revocation and changed-school denial');


 const atomicDom=new JSDOM('<div id="atomic"></div>',{url:'http://127.0.0.1:8080/'});
 const atomicRoot=atomicDom.window.document.querySelector('#atomic');
 const atomicUI=mountAtomicDemo({root:atomicRoot,client:atomicClient,verifiedSession:session('head-1','approver')});
 await atomicUI.show();
 assert.match(atomicRoot.textContent,/अभिलेख संस्करण 19/);n++;
 atomicRoot.querySelector('[name=monthId]').value=newSalary.monthId;
 atomicRoot.querySelector('[name=fundId]').value='epf';
 [...atomicRoot.querySelectorAll('button')].find(x=>x.textContent==='सुरक्षित भौचर हेर्नुहोस्').click();
 for(let i=0;i<100&&!atomicRoot.textContent.includes('सुरक्षित नमुना भौचर पढियो');i++)await new Promise(r=>setTimeout(r,20));
 assert.match(atomicRoot.textContent,/रकम रु. 6000.00/);n++;
 assert.match(atomicRoot.textContent,/सुरक्षित नमुना भौचर पढियो/);n++;
 atomicUI.reset();assert.equal(atomicRoot.querySelector('form').hidden,true);n++;
 const deniedUI=mountAtomicDemo({root:atomicRoot,client:wrongAtomicClient,verifiedSession:session('maker-1','accountant')});
 await assert.rejects(()=>deniedUI.show());n++;
 assert.equal(atomicRoot.querySelector('form').hidden,true);n++;
 atomicDom.window.close();
 console.log('PASS local atomic UI reads verified ledger and immutable fund voucher; accountant and remote posting remain blocked');
 const queueInput={schoolId:a,counterpartUid:'maker-1',pageSize:3};
 const page1=await monthlyHead.listAssignedMonths(queueInput);
 assert.equal(page1.rows.length,3);assert.equal(page1.nextMonthId,page1.rows.at(-1).monthId);n+=2;
 const page2=await monthlyHead.listAssignedMonths({...queueInput,afterMonthId:page1.nextMonthId});
 assert.ok(page2.rows.length>0&&page2.rows.every(r=>!page1.rows.some(p=>p.monthId===r.monthId)));n++;
 const makerPage=await monthClient.listAssignedMonths({...queueInput,counterpartUid:'head-1'});assert.deepEqual(makerPage.rows,page1.rows);n++;
 const mq=collection(hd,sr+'accounting_salary_browser_months');
 const exactQueue=[where('schoolId','==',a),where('fiscalYear','==','2083/84'),where('makerUid','==','maker-1'),where('approverUid','==','head-1')];
 await no(getDocs(query(mq,...exactQueue)));
 await no(getDocs(query(mq,...exactQueue,limit(21))));
 await no(getDocs(query(mq,...exactQueue.slice(0,2),limit(3))));
 await no(getDocs(query(mq,...exactQueue.filter((_,i)=>i!==2),limit(3))));
 await no(getDocs(query(mq,...exactQueue.filter((_,i)=>i!==1),limit(3))));
 await assert.rejects(()=>monthlyHead.listAssignedMonths({...queueInput,schoolId:b}));n++;
 await assert.rejects(()=>monthlyHead.listAssignedMonths({...queueInput,pageSize:21}));n++;
 await env.withSecurityRulesDisabled(ctx=>updateDoc(doc(ctx.firestore(),gp(a,'maker-1')),{active:false}));
 await assert.rejects(()=>monthlyHead.listAssignedMonths(queueInput));n++;
 await env.withSecurityRulesDisabled(ctx=>updateDoc(doc(ctx.firestore(),gp(a,'maker-1')),{active:true}));
 console.log('PASS bounded assigned monthly proposal queue, exact pair scope, pagination and revoked counterpart denial');
 const queueDom=new JSDOM('<div id="queue"></div>',{url:'http://127.0.0.1:8080/'});
 const queueRoot=queueDom.window.document.querySelector('#queue');
 const queueUI=mountBrowserMonthDemo({root:queueRoot,client:monthlyHead,verifiedSession:session('head-1','approver'),counterpartUid:'maker-1'});
 await queueUI.show();
 [...queueRoot.querySelectorAll('button')].find(x=>x.textContent==='मेरो तलब अभिलेख').click();
 for(let i=0;i<250&&!queueRoot.querySelector('[data-month-id]:not(:disabled)');i++)await new Promise(r=>setTimeout(r,20));
 const firstMonth=queueRoot.querySelector('[data-month-id]:not(:disabled)');
 assert.ok(firstMonth);n++;
 const pickedMonth=firstMonth.dataset.monthId;
 firstMonth.click();
 for(let i=0;i<100&&!queueRoot.textContent.includes('तलब प्रस्ताव खुल्यो।');i++)await new Promise(r=>setTimeout(r,20));
 assert.equal(queueRoot.querySelector('[name=monthId]').value,pickedMonth);n++;
 assert.match(queueRoot.textContent,/तलब प्रस्ताव खुल्यो/);n++;
 queueUI.reset();assert.equal(queueRoot.querySelector('[data-month-id]'),null);n++;
 queueDom.window.close();
 console.log('PASS local monthly queue selection opens assigned salary without manual record ID; reset clears rows');













 dom.window.close();
 console.log('PASS local monthly form Save/read/approve via real emulator SDK');
 console.log('PASS monthly direct SDK interrupted-save reconciliation, exact replay, changed payload refusal');
 console.log('PASS direct monthly salary component arithmetic and immutable independent review; no payment or posting');
 console.log('PASS direct Firestore Web SDK salary save/read/review, immutable replay and wrong project denial');
 console.log('PASS all eleven Annex 7 salary proposal scale/grade checks; tampered amounts denied; no activation');
 console.log('PASS direct browser fixed-salary proposal and independent review; no payroll activation or posting');

 await env.withSecurityRulesDisabled(async ctx=>updateDoc(doc(ctx.firestore(),gp(a,'maker-1')),{active:false}));
 await no(getDoc(doc(db('maker-1'),gp(a,'maker-1'))));
 console.log('PASS '+n+' Firebase emulator finance grant and locked-record assertions');
}finally{await env.cleanup();}
