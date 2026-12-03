import {validateYearPostingBackup} from './finance-year-posting-backup-preview.mjs';
import {sealYearPostingBackup,previewEncryptedYearPostingRestore} from './finance-encrypted-backup-preview.mjs';
import {validatePrivatePostingBackup} from './finance-private-posting-backup-preview.mjs';
import {validateUnifiedYearCoreBackup} from './finance-unified-year-core-backup-preview.mjs';
import {sealUnifiedYearCoreBackup,previewEncryptedUnifiedYearCoreRestore} from './finance-encrypted-backup-preview.mjs';
import {validateCombinedPayrollBackup,PAYROLL_BACKUP_COLLECTIONS} from './finance-combined-payroll-backup-preview.mjs';
import {sealCombinedPayrollBackup,previewEncryptedCombinedPayrollRestore} from './finance-encrypted-backup-preview.mjs';
import {validateBankDirectoryBackup} from './finance-bank-directory-backup-preview.mjs';
import {validateSalaryProfileBackup} from './finance-salary-profile-backup-preview.mjs';
import {validateFundIdentifierBackup} from './finance-fund-id-backup-preview.mjs';
import {validatePayrollEvidenceBackup} from './finance-payroll-evidence-backup-preview.mjs';
import {sealPayrollCoreBackup,previewEncryptedPayrollCoreRestore,previewEncryptedInventoryRestore} from './finance-encrypted-backup-preview.mjs';
import {randomBytes as payrollBackupRandomBytes} from 'node:crypto';
import {validatePayrollCoreBackup} from './finance-payroll-core-backup-preview.mjs';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readBoundedFinancePage} from './finance-bounded-page-emulator.mjs';
import {readAuxiliaryPage} from './finance-auxiliary-page-emulator.mjs';
import {auxiliaryExcelPage} from './finance-auxiliary-report.mjs';
import {excelWorkbook} from '../excel-workbook.mjs';
import {commitBankSettingEmulator,readBankSettingsEmulator} from './nepal-payroll-bank-settings-emulator.mjs';
import {readPayrollJournalPreview} from './nepal-payroll-journal-emulator.mjs';
import {commitFundIdentifierEmulator,readIdentifiedFundSheetEmulator} from './nepal-payroll-fund-identifiers-emulator.mjs';
import {epfFatwariReviewWorkbook} from './nepal-payroll-epf-fatwari-review.mjs';
import {ssfCollectionReview} from './nepal-payroll-ssf-collection-review.mjs';
import {teacherInsuranceFatwariReview} from './nepal-payroll-teacher-insurance-fatwari-review.mjs';
import {savingsGrowthFatwariReview} from './nepal-payroll-savings-growth-fatwari-review.mjs';
import {citizenPensionContributionReview} from './nepal-payroll-cit-pension-review.mjs';
import {preparePayrollPostingRehearsal,commitPayrollPostingRehearsal} from './nepal-payroll-posting-emulator.mjs';
import {commitPayrollFundEvidence,readPayrollFundEvidence} from './nepal-payroll-fund-evidence-emulator.mjs';
import {commitPayrollBankEvidence,readPayrollBankEvidence} from './nepal-payroll-bank-evidence-emulator.mjs';
import {readAnnualPayrollEmulator,readMonthlyPayrollDocuments} from './nepal-payroll-documents-emulator.mjs';
import {readSalaryProfilePage} from './nepal-payroll-profile-page-emulator.mjs';
import {activateReviewedSalaryEmulator} from './finance-private-salary-activation-emulator.mjs';
import {reviewSalaryDraftEmulator,salaryDraftDigest} from './finance-private-salary-draft-review.mjs';
import {transactPrivateSalaryDraftCandidate} from './finance-private-salary-draft-candidate.mjs';
import {verifyFinanceEmulatorToken} from './finance-auth-transaction-emulator.mjs';
import {commitSalaryProfileEmulator} from './nepal-payroll-profile-emulator.mjs';
import {commitAuxiliaryEmulator} from './finance-auxiliary-emulator.mjs';
import {initializeBoundedYear} from './finance-bounded-ordinary.mjs';
import {preparePrivateFinanceEmulatorReview,rehearsePrivateFinanceApproval} from './finance-private-operator-emulator.mjs';
import {commitBoundedEmulator,commitVerifiedBoundedEmulator} from './finance-bounded-emulator.mjs';
import {financeStoragePaths} from './finance-storage-plan.mjs';
import {FINANCE_DEMO_PROJECT as projectId} from './finance-transaction-emulator.mjs';
import {buildUnifiedAccountingPreview} from './unified-preview.mjs';
import {projectJournal} from './journal-preview.mjs';
import {createVoucherDraft} from './voucher-draft.mjs';
import {initializeApp as initClient,deleteApp as deleteClient} from 'firebase/app';
import {getAuth as clientAuth,connectAuthEmulator,signInWithEmailAndPassword} from 'firebase/auth';
if(process.env.GCLOUD_PROJECT!==projectId||process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8081'||process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9099')throw Error('Local emulator only');
const requireV47=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
const {initializeApp,deleteApp}=requireV47('firebase-admin/app'),{getFirestore}=requireV47('firebase-admin/firestore'),{getAuth}=requireV47('firebase-admin/auth');
const app=initializeApp({projectId},'bounded-finance-e2e'),db=getFirestore(app),auth=getAuth(app);
const schoolId='000000051',fiscalYear='2083/84',scope={schoolId,fiscalYear},p=financeStoragePaths(schoolId,fiscalYear),other=financeStoragePaths('000000052',fiscalYear);
const accounts=[['bank','bank'],['cash','cash'],['grant','income'],['expense','expense']].map(([id,type])=>({schoolId,id,name:id,type,active:true}));
const budgets=[{...scope,accountId:'expense',approvedPaisa:10000000}],asOf='2084-03-30';
const initial=initializeBoundedYear({...scope,accounts,budgets,asOf});
const source=(id,kind='income',amount='100',date='2083-04-01',reference=id,cashAccountId='bank')=>({type:'transaction',data:{...scope,id,kind,amount,date,reference,cashAccountId,otherAccountId:kind==='income'?'grant':'expense',description:'नमुना'}});
const put=(path,data)=>db.doc(path).set(data),get=async path=>(await db.doc(path).get()).data();
let checks=0,maxReads=0,maxWrites=0,rev=0;const ok=x=>{assert.ok(x);checks++},reject=async fn=>{await assert.rejects(fn);checks++};
const apps=[];
async function login(uid,role){
 const email=uid+'@example.test',password='Synthetic-only-47!';
 await auth.createUser({uid,email,password});if(role)await put(p.grants+'/'+uid,{schoolId,uid,role,active:true});
 const a=initClient({apiKey:'demo-key',projectId,authDomain:projectId+'.firebaseapp.com'},uid);apps.push(a);
 const ca=clientAuth(a);connectAuthEmulator(ca,'http://127.0.0.1:9099',{disableWarnings:true});return (await signInWithEmailAndPassword(ca,email,password)).user.getIdToken();
}
const command=(action,recordId,expectedRevision,src)=>({action,recordId,expectedRevision,expectedYearRevision:rev,...(src?{source:src}:{})});
const run=(token,c)=>commitVerifiedBoundedEmulator({auth,db,idToken:token,request:{...scope,command:c}});
async function commit(token,c){
 const r=await run(token,c);rev=r.yearRevision;maxReads=Math.max(maxReads,r.documentReads);maxWrites=Math.max(maxWrites,r.documentWrites);
 return r;
}
try{
 await put(p.school,{id:schoolId,active:true});await put(p.year,initial);await put(other.year,{marker:'untouched'});
 const maker=await login('bounded-maker','accountant'),head=await login('bounded-head','approver'),audit=await login('bounded-audit','auditor'),outsider=await login('bounded-outsider',null);
 await reject(()=>run(audit,command('create','x',0,source('x'))));await reject(()=>run(outsider,command('create','x',0,source('x'))));
 // Seed 201 approved synthetic records and matching aggregates through the
 // planner-derived state; then execute real transactions above the old limit.
 // The fixture is intentionally generated by actual commits to prove scaling.
 const approved=[];
 for(let i=0;i<201;i++){
  const id='i-'+i,s=source(id);
  const a=await commit(maker,command('create',id,0,s));
  const b=await commit(maker,command('submit',id,a.record.revision));
  await commit(head,command('approve',id,b.record.revision));approved.push(s.data);
 }
 ok((await get(p.year)).recordCount===201);ok(rev===603);
 const a=await commit(maker,command('create','e1',0,source('e1','expense','250','2083-04-02')));
 await reject(()=>run(maker,command('create','duplicate',0,source('duplicate','income','1','2083-04-02','i-0'))));
 const b=await commit(maker,command('submit','e1',a.record.revision));
 await reject(()=>run(maker,command('approve','e1',b.record.revision)));
 const c=await commit(head,command('approve','e1',b.record.revision));approved.push(c.record.source.data);
 const full=projectJournal({...scope,accounts,budgets,asOf,vouchers:approved.map(d=>({...createVoucherDraft({...d,accounts}),draftId:d.id}))});
 ok(c.summary.incomePaisa===full.summary.incomePaisa);ok(c.summary.expensePaisa===full.summary.expensePaisa);ok(c.summary.cashBankPaisa===full.summary.cashBankPaisa);ok(c.summary.trialBalance.debitPaisa===full.trialBalance.debitPaisa);
 const d=await commit(maker,command('create','edit-1',0,source('edit-1','income','10','2083-04-03','old-ref')));
 await commit(maker,command('edit','edit-1',d.record.revision,source('edit-1','income','10','2083-04-03','new-ref')));
 ok(!(await db.doc(p.references+'/ref-old-ref').get()).exists);ok((await get(p.references+'/ref-new-ref')).recordId==='edit-1');
 const competing=await Promise.allSettled([run(maker,command('create','r1',0,source('r1','income','1','2083-04-03','same-ref'))),run(maker,command('create','r2',0,source('r2','income','1','2083-04-03','same-ref')))]);
 ok(competing.filter(x=>x.status==='fulfilled').length===1);rev=(await get(p.year)).revision;
 const x=await commit(maker,command('create','cash-over',0,source('cash-over','expense','1','2083-04-03','cash-over','cash')));
 const y=await commit(maker,command('submit','cash-over',x.record.revision));
 await reject(()=>run(head,command('approve','cash-over',y.record.revision)));ok((await get(p.year)).revision===rev);
 // Enumerate the approved ledger using stable, bounded pages. No drafts leak to auditors.
 const read=(token,view='approved',cursor=null,pageSize=25,extra={})=>readBoundedFinancePage({auth,db,idToken:token,request:{...scope,view,cursor,pageSize,...extra}});
 let page=await read(audit),cursor=page.nextCursor,seen=new Set(page.records.map(r=>r.id)),pageCount=1;
 ok(page.records.length===25);ok(page.documentReads===29);ok(page.summary.incomePaisa===full.summary.incomePaisa);
 const stale=cursor;
 while(cursor){page=await read(audit,'approved',cursor);for(const record of page.records){assert.ok(!seen.has(record.id));assert.equal(record.status,'approved');seen.add(record.id);}assert.ok(page.documentReads<=29);cursor=page.nextCursor;pageCount++;}
 ok(seen.size===202);ok(pageCount===9);ok(!seen.has('edit-1'));ok(!seen.has('cash-over'));
 const own=await read(maker,'own',null,50);ok(own.records.length===50);ok(own.records.every(r=>r.own));ok(own.documentReads<=54);
 const submitted=await read(head,'submitted');ok(submitted.records.length===1);ok(submitted.records[0].id==='cash-over');
 await reject(()=>read(audit,'own'));await reject(()=>read(audit,'submitted'));await reject(()=>read(maker,'submitted'));await reject(()=>read(outsider));await reject(()=>read(audit,'approved',null,51));await reject(()=>read(head,'approved',stale));await reject(()=>read(audit,'approved',stale,25,{schoolId:'000000052'}));
 const extra=await commit(maker,command('create','page-change',0,source('page-change','income','1','2083-04-03')));
 ok(extra.record.status==='draft');await reject(()=>read(audit,'approved',stale));ok((await read(audit)).yearRevision===rev);
 await put(p.grants+'/bounded-maker',{schoolId,uid:'bounded-maker',role:'accountant',active:false});
 await reject(()=>read(maker,'own'));
 await reject(()=>run(maker,command('create','revoked',0,source('revoked'))));
 ok((await get(other.year)).marker==='untouched');ok(maxReads===7);ok(maxWrites===5);
 ok((await db.collection(p.audit).get()).size===rev);
 await reject(()=>commitBoundedEmulator({db:{projectId:'real'},...scope,actorUid:'bounded-maker',command:command('create','x',0,source('x'))}));
 console.log('PASS '+checks+' real bounded finance emulator assertions; 201+ persisted vouchers; max '+maxReads+' document reads and '+maxWrites+' writes per transaction attempt');
 // One-time private operator approval rehearsal on the existing synthetic year.
 await put(p.grants+'/bounded-maker',{schoolId,uid:'bounded-maker',role:'accountant',active:true});
 let privateChecks=0;const po=x=>{assert.ok(x);privateChecks++},pn=async fn=>{await assert.rejects(fn);privateChecks++};
 const opId='private-op-1',opSource=source(opId,'income','37','2083-04-03');
 const opDraft=await commit(maker,command('create',opId,0,opSource));
 await commit(maker,command('submit',opId,opDraft.record.revision));
 const opArgs={auth,db,idToken:head,...scope,recordId:opId,privateKey:'ab'.repeat(32)},reviewedCommit='a'.repeat(40);
 const prepare=()=>preparePrivateFinanceEmulatorReview({...opArgs,reviewedCommit});
 const reviewed=await prepare(),reviewed2=await prepare();
 const capVector=(reads=0,writes=0,deletes=0,storageBytes=0)=>({reads,writes,deletes,storageBytes});
 const capacityEvidence={usage:{projectId:'smss-exam-portal-v47',edition:'standard',plan:'spark',observedAt:new Date().toISOString(),sourceReference:'Synthetic usage evidence',counts:capVector(1000,500,0,10000000)},academicReserve:capVector(1000,500,0,10000000),workloads:[{schoolId,operationId:opId,count:1,maxAttempts:5,unitCost:capVector(30,12,0,4194304),measurementReference:'Synthetic review allowance'}]};
 const execute=(review=reviewed,overrides={})=>rehearsePrivateFinanceApproval({...opArgs,request:review.request,ownerApproval:{phrase:'APPROVE SYNTHETIC FINANCE REVIEW ONLY',approvalDigest:review.approvalDigest},expectedCommit:reviewedCommit,capacityEvidence,...overrides});
 const opBefore=await get(p.year);
 await pn(()=>preparePrivateFinanceEmulatorReview({...opArgs,idToken:maker,reviewedCommit}));
 await pn(()=>preparePrivateFinanceEmulatorReview({...opArgs,idToken:audit,reviewedCommit}));
 await pn(()=>execute(reviewed,{idToken:outsider}));
 await pn(()=>execute(reviewed,{ownerApproval:{phrase:'approve',approvalDigest:reviewed.approvalDigest}}));
 await pn(()=>execute(reviewed,{capacityEvidence:null}));
 await pn(()=>execute(reviewed,{capacityEvidence:{...capacityEvidence,workloads:[{...capacityEvidence.workloads[0],unitCost:capVector(30,11,0,4194304)}]}}));
 await pn(()=>execute(reviewed,{capacityEvidence:{...capacityEvidence,workloads:[{...capacityEvidence.workloads[0],operationId:'wrong-record'}]}}));
 await pn(()=>execute(reviewed,{capacityEvidence:{...capacityEvidence,workloads:[{...capacityEvidence.workloads[0],maxAttempts:1}]}}));
 await pn(()=>execute(reviewed,{capacityEvidence:{...capacityEvidence,usage:{...capacityEvidence.usage,observedAt:new Date(Date.now()-3600000).toISOString()}}}));
 await pn(()=>execute(reviewed,{capacityEvidence:{...capacityEvidence,academicReserve:capVector(35000,14000)}}));
 await pn(()=>execute(reviewed,{expectedCommit:'b'.repeat(40)}));
 await pn(()=>execute(reviewed,{schoolId:'000000052'}));
 await put(p.grants+'/bounded-maker',{schoolId,uid:'bounded-maker',role:'accountant',active:false});
 await pn(()=>execute());await put(p.grants+'/bounded-maker',{schoolId,uid:'bounded-maker',role:'accountant',active:true});
 po((await get(p.year)).revision===opBefore.revision);
 const compete=await Promise.allSettled([execute(reviewed),execute(reviewed2)]);
 po(compete.filter(r=>r.status==='fulfilled').length===1);
 const winner=compete.find(r=>r.status==='fulfilled').value;po(winner.postflightVerified===true);po(winner.capacityReviewed===true);po(winner.quotaReserved===false);po(winner.postingAuthorized===false);po(winner.executionAllowed===false);
 const opAfter=await get(p.year);rev=opAfter.revision;
 po(rev===opBefore.revision+1);po(opAfter.approvedCount===opBefore.approvedCount+1);
 po(opAfter.totals.find(r=>r.accountId==='bank').debitPaisa-opBefore.totals.find(r=>r.accountId==='bank').debitPaisa===3700);
 po((await get(p.records+'/'+opId)).status==='approved');po((await get(p.audit+'/'+opId+'-r3')).action==='approve');
 po((await db.collection(p.year+'/private_operator_receipts').get()).size===1);
 await pn(()=>execute());await pn(()=>prepare());po((await get(p.year)).revision===rev);
 po((await get(other.year)).marker==='untouched');
 console.log('PASS '+privateChecks+' private finance operator emulator assertions; one receipt, one approval, independent postflight');
 // New synthetic year uses separate subledger mode; existing ordinary year stays unchanged.
 const subFy='2084/85',subScope={schoolId,fiscalYear:subFy},subPath=financeStoragePaths(schoolId,subFy);
 const subAccounts=[...accounts,{schoolId,id:'advance',name:'पेश्की',type:'advance',active:true},{schoolId,id:'deposit',name:'धरौटी',type:'deposit',active:true}];
 const parties=[{schoolId,id:'staff1',name:'Synthetic staff',type:'staff',active:true},{schoolId,id:'org1',name:'Synthetic organization',type:'organization',active:true}];
 const subBudgets=[{...subScope,accountId:'expense',approvedPaisa:10000000}],cutoff='2084-04-30';
 await put(subPath.year,initializeBoundedYear({...subScope,asOf:cutoff,accounts:subAccounts,parties,budgets:subBudgets}));
 await put(p.grants+'/bounded-maker',{schoolId,uid:'bounded-maker',role:'accountant',active:true});
 let subChecks=0,srev=0,subReads=0,subWrites=0;const sok=x=>{assert.ok(x);subChecks++},sno=async f=>{await assert.rejects(f);subChecks++};
 const tx=(id,kind,amount,date)=>({type:'transaction',data:{...subScope,id,kind,amount,date,reference:id,description:'Synthetic',cashAccountId:'bank',otherAccountId:kind==='income'?'grant':'expense'}});
 const src=(type,id,kind,date,fields)=>({type,data:{...subScope,id,kind,date,reference:id,description:'Synthetic',cashAccountId:'bank',...fields}});
 const ai=src('advance','adv1','issue','2084-04-02',{partyId:'staff1',advanceAccountId:'advance',expenseAccountId:'expense',amountPaisa:200000});
 const as=src('advance','settle1','settle','2084-04-04',{partyId:'staff1',advanceId:'adv1',advanceAccountId:'advance',expenseAccountId:'expense',expensePaisa:100000,refundPaisa:50000,billReference:'bill-1'});
 const dr=src('deposit','dep1','receive','2084-04-03',{partyId:'org1',depositAccountId:'deposit',amountPaisa:300000});
 const df=src('deposit','refund1','refund','2084-04-05',{partyId:'org1',depositId:'dep1',depositAccountId:'deposit',amountPaisa:100000});
 const inc=tx('income1','income','10000','2084-04-01');
 const scommand=(action,id,expectedRevision,source)=>({action,recordId:id,expectedRevision,expectedYearRevision:srev,...(source?{source}:{})});
 const sr=(actorUid,command)=>commitBoundedEmulator({db,...subScope,actorUid,command});
 async function sc(actorUid,command){const x=await sr(actorUid,command);srev=x.yearRevision;subReads=Math.max(subReads,x.documentReads);subWrites=Math.max(subWrites,x.documentWrites);return x;}
 async function workflow(s){
  const id=s.data.id;
  await sc('bounded-maker',scommand('create',id,0,s));await sc('bounded-maker',scommand('submit',id,1));
  return sc('bounded-head',scommand('approve',id,2));
 }
 await workflow(inc);
 await sno(()=>sr('bounded-maker',scommand('create','settle1',0,as)));
 await sc('bounded-maker',scommand('create','adv1',0,ai));
 sok(!(await db.doc(subPath.year+'/subledgers/advance-adv1').get()).exists);
 await sc('bounded-maker',scommand('submit','adv1',1));await sc('bounded-head',scommand('approve','adv1',2));
 sok((await get(subPath.year+'/subledgers/advance-adv1')).outstandingPaisa===200000);
 await workflow(dr);await workflow(as);const out=await workflow(df);
 const adv=await get(subPath.year+'/subledgers/advance-adv1'),dep=await get(subPath.year+'/subledgers/deposit-dep1');
 sok(adv.outstandingPaisa===50000);sok(adv.expensePaisa===100000);sok(adv.refundedPaisa===50000);sok(dep.outstandingPaisa===200000);sok(dep.refundedPaisa===100000);
 const expected=buildUnifiedAccountingPreview({...subScope,asOf:cutoff,accounts:subAccounts,parties,budgets:subBudgets,transactions:[inc.data],advanceEvents:[ai.data,as.data],depositEvents:[dr.data,df.data]});
 for(const key of ['incomePaisa','expensePaisa','cashBankPaisa','advancePaisa','depositPaisa','voucherCount'])sok(out.summary[key]===expected.summary[key]);
 const over={...as,data:{...as.data,id:'over',reference:'over',date:'2084-04-06',expensePaisa:50001,refundPaisa:0}};
 await sno(()=>sr('bounded-maker',scommand('create','over',0,over)));
 const bad={...df,data:{...df.data,id:'bad',reference:'bad',date:'2084-04-06',partyId:'staff1'}};
 await sno(()=>sr('bounded-maker',scommand('create','bad',0,bad)));
 const first={...df,data:{...df.data,id:'f2',reference:'f2',date:'2084-04-06',amountPaisa:150000}},second={...first,data:{...first.data,id:'f3',reference:'f3'}};
 for(const f of [first,second]){await sc('bounded-maker',scommand('create',f.data.id,0,f));await sc('bounded-maker',scommand('submit',f.data.id,1));}
 await sc('bounded-head',scommand('approve','f2',2));await sno(()=>sr('bounded-head',scommand('approve','f3',2)));
 sok((await get(subPath.year+'/subledgers/deposit-dep1')).outstandingPaisa===50000);
 await sc('bounded-head',{...scommand('return','f3',2),reason:'बाँकी रकम कम छ'});
 sok((await get(subPath.records+'/f3')).status==='returned');sok((await get(subPath.year)).revision===srev);
 sok((await get(p.year)).revision===rev);sok(subReads<=8);sok(subWrites<=6);
 console.log('PASS '+subChecks+' bounded advance and deposit emulator assertions; max '+subReads+' reads and '+subWrites+' writes per transaction attempt');
 // Auxiliary records remain separate from the approved financial journal.
 const auxScope=subScope,stock=subPath.year+'/auxiliary/inventory',salary=subPath.year+'/auxiliary/payroll';
 const item={schoolId,id:'desk',name:'नमुना डेस्क',unit:'वटा',type:'durable',active:true},custodian={schoolId,id:'room1',name:'नमुना कोठा',active:true};
 await put(stock,{...auxScope,module:'inventory',mode:'auxiliary-sandbox-v1',asOf:cutoff,items:[item],custodians:[custodian]});
 await put(salary,{...auxScope,module:'payroll',mode:'auxiliary-sandbox-v1',staff:[{schoolId,id:'staff1',name:'नमुना कर्मचारी',active:true}],components:[{...auxScope,id:'allowance',name:'भत्ता',type:'earning',active:true},{...auxScope,id:'deduction',name:'कट्टी',type:'deduction',active:true}]});
 const aux=(token,module,recordId,action,expectedRevision,source,reason)=>commitAuxiliaryEmulator({auth,db,idToken:token,request:{...auxScope,module,recordId,action,expectedRevision,...(source?{source}:{}),...(reason?{reason}:{})}});
 let auxChecks=0;const aok=x=>{assert.ok(x);auxChecks++},ano=async f=>{await assert.rejects(f);auxChecks++};
 const event=(id,kind,quantity,date,extra={})=>({...auxScope,id,kind,quantity,date,itemId:'desk',reference:id,description:'नमुना जिन्सी',...extra});
 async function auxFlow(module,id,source){await aux(maker,module,id,'create',0,source);await aux(maker,module,id,'submit',1);return aux(head,module,id,'approve',2);}
 const purchase=event('stock1','purchase',10,'2084-04-02',{purchasePaisa:100000});
 await aux(maker,'inventory','stock1','create',0,purchase);
 aok(!(await db.doc(stock+'/registers/desk').get()).exists);
 await aux(maker,'inventory','stock1','submit',1);
 await ano(()=>aux(maker,'inventory','stock1','approve',2));
 await aux(head,'inventory','stock1','approve',2);
 await auxFlow('inventory','stock2',event('stock2','issue',4,'2084-04-03',{custodianId:'room1'}));
 await auxFlow('inventory','stock3',event('stock3','return',1,'2084-04-04',{custodianId:'room1'}));
 const stockRegister=await get(stock+'/registers/desk');
 aok(stockRegister.register.warehouseQty===7);aok(stockRegister.register.assignedQty===3);aok(stockRegister.register.purchasePaisa===100000);
 await ano(()=>aux(maker,'inventory','stock4','create',0,event('stock4','issue',8,'2084-04-05',{custodianId:'room1'})));
 await ano(()=>aux(maker,'inventory','stock5','create',0,event('stock5','return',4,'2084-04-05',{custodianId:'room1'})));
 await ano(()=>aux(maker,'inventory','stock6','create',0,event('stock6','dispose',1,'2084-04-05')));
 await ano(()=>aux(audit,'inventory','stock7','create',0,event('stock7','donation',1,'2084-04-05')));
 const pay={...auxScope,month:'2084-04',staffId:'staff1',basicPaisa:3000000,reference:'salary1',lines:[{componentId:'allowance',amountPaisa:200000},{componentId:'deduction',amountPaisa:100000}]};
 await aux(maker,'payroll','salary1','create',0,pay);
 await ano(()=>aux(maker,'payroll','salary2','create',0,{...pay,reference:'salary2'}));
 aok(!(await db.doc(salary+'/registers/2084-04_staff1').get()).exists);
 await aux(maker,'payroll','salary1','submit',1);await aux(head,'payroll','salary1','return',2,undefined,'रकम जाँच');
 await aux(maker,'payroll','salary1','edit',3,{...pay,basicPaisa:3100000});await aux(maker,'payroll','salary1','submit',4);const paid=await aux(head,'payroll','salary1','approve',5);
 aok(paid.paymentAuthorized===false);aok(paid.postingAuthorized===false);const salaryRegister=await get(salary+'/registers/2084-04_staff1');
 aok(salaryRegister.row.netPaisa===3200000);aok(salaryRegister.statutoryRatesVerified===false);
 await ano(()=>aux(maker,'payroll','salary1','edit',6,pay));
 await ano(()=>aux(outsider,'payroll','salary3','create',0,pay));
 aok((await db.collection(stock+'/audit').get()).size===9);aok((await db.collection(salary+'/audit').get()).size===6);
 aok((await get(subPath.year)).revision===srev);aok((await get(p.year)).revision===rev);
 console.log('PASS '+auxChecks+' auxiliary inventory and payroll authenticated emulator assertions');
 let pageChecks=0;const pok=x=>{assert.ok(x);pageChecks++},pno=async f=>{await assert.rejects(f);pageChecks++};
 const auxRead=(token,module,view='register',extra={})=>readAuxiliaryPage({auth,db,idToken:token,request:{...auxScope,module,view,...extra}});
 const ip=await auxRead(audit,'inventory'),pp=await auxRead(audit,'payroll');
 pok(ip.rows.length===1);pok(ip.rows[0].warehouseQty===7);pok(ip.rows[0].assignedQty===3);pok(!Object.hasOwn(ip.rows[0],'events'));pok(ip.documentReads===5);
 pok(pp.rows.length===1);pok(pp.rows[0].netPaisa===3200000);pok(pp.paymentAuthorized===false);
 const iExcel=auxiliaryExcelPage(ip),pExcel=auxiliaryExcelPage(pp);
 pok(iExcel.rows[0].at(-1)===1000);pok(pExcel.rows[0][10]===32000);pok(iExcel.rows[0][0].includes('हालको पृष्ठ मात्र'));
 for(const report of [iExcel,pExcel]){const b=excelWorkbook(report.headers,report.rows,{sheetName:report.sheetName});pok(Buffer.from(await b.arrayBuffer()).subarray(0,2).toString()==='PK');}
 await pno(()=>auxRead(audit,'inventory','own'));await pno(()=>auxRead(audit,'payroll','submitted'));await pno(()=>auxRead(outsider,'payroll'));await pno(()=>auxRead(maker,'inventory','register',{schoolId:'000000052'}));await pno(()=>auxRead(audit,'inventory','register',{pageSize:51}));
 const ownPage=await auxRead(maker,'inventory','own',{pageSize:1});pok(ownPage.rows.length===1);pok(!!ownPage.nextCursor);pok(ownPage.rows[0].own);
 const next=await auxRead(maker,'inventory','own',{pageSize:1,cursor:ownPage.nextCursor});pok(next.rows.length===1);pok(next.rows[0].id!==ownPage.rows[0].id);pok(next.documentReads<=6);
 await pno(()=>auxRead(head,'inventory','approved',{cursor:ownPage.nextCursor}));await pno(()=>auxRead(maker,'payroll','own',{cursor:ownPage.nextCursor}));
 await aux(maker,'inventory','stock8','create',0,event('stock8','donation',1,'2084-04-05'));
 await pno(()=>auxRead(maker,'inventory','own',{pageSize:1,cursor:ownPage.nextCursor}));
 pok((await auxRead(audit,'inventory')).rows[0].warehouseQty===7);
 pok((await auxRead(maker,'inventory','own')).rows.length===4);
 console.log('PASS '+pageChecks+' auxiliary register pagination and numeric XLSX emulator assertions');
 // FY 2083/84 teacher salary configuration, independent of the older manual sandbox.
 const policyPath=p.year+'/auxiliary/payroll',teacher={schoolId,id:'teacher1',name:'Synthetic teacher',position:'Teacher',active:true};
 const profile={...scope,id:'teacher-profile',version:1,staffId:teacher.id,active:true,appointment:'permanent',appointmentReference:'Synthetic appointment',payDecisionReference:'Synthetic decision',fromMonth:'2083-04',toMonth:'2084-03',payBasis:'annex7',scaleId:'secondary-3',earnedGrades:3,scaleEligibilityReference:'Synthetic scale',incentiveEligible:true,incentiveReference:'Synthetic eligibility',rules:[]};
 await put(policyPath,{...scope,module:'payroll',mode:'auxiliary-sandbox-v1',payrollPolicy:'nepal-2083-v1',staff:[teacher],profiles:[profile]});
 const input={...scope,month:'2083-04',staffId:teacher.id,reference:'policy-pay',profileId:profile.id,profileVersion:1,period:{unit:'month',fullUnits:1,paidUnits:1,reference:'Synthetic attendance'},funding:[{id:'grant',type:'federal',reference:'Synthetic funding',amountPaisa:5766980}]};
 const policy=(token,action,expectedRevision,source)=>commitAuxiliaryEmulator({auth,db,idToken:token,request:{...scope,module:'payroll',recordId:'policy-pay',action,expectedRevision,...(source?{source}:{})}});
 let policyChecks=0;const qok=x=>{assert.ok(x);policyChecks++},qno=async f=>{await assert.rejects(f);policyChecks++};
 await qno(()=>policy(maker,'create',0,{...input,basicPaisa:1}));await qno(()=>policy(maker,'create',0,{...input,profileVersion:2}));
 const policyDraft=await policy(maker,'create',0,input);qok(policyDraft.record.source.basicPaisa===4805800);qok(policyDraft.record.source.lines.some(l=>l.componentId==='incentive'&&l.amountPaisa===480580));
 await policy(maker,'submit',1);
 await db.doc(policyPath).update({profiles:[{...profile,earnedGrades:2}]});
 await qno(()=>policy(head,'approve',2));qok((await get(policyPath+'/records/policy-pay')).status==='submitted');
 await db.doc(policyPath).update({profiles:[profile]});
 await policy(head,'approve',2);const policyRegister=await get(policyPath+'/registers/2083-04_teacher1');
 qok(policyRegister.row.netPaisa===5766980);qok(policyRegister.profileVersion===1);qok(policyRegister.funding[0].type==='federal');qok(policyRegister.statutoryRatesVerified===false);qok(policyRegister.paymentAuthorized===false);
 qok((await get(p.year)).revision===rev);
 console.log('PASS '+policyChecks+' FY2083 policy-backed teacher payroll authenticated emulator assertions');
 // Inspect actual approved synthetic payroll records at the core-only checkpoint.
 let payrollBackupChecks=0;const pbk=x=>{assert.ok(x);payrollBackupChecks++},pbn=fn=>{assert.throws(fn);payrollBackupChecks++};
 async function payrollCoreSnapshot(root){
  const documents=new Map([[root,await get(root)]]);
  for(const name of ['records','audit','slots','registers']){
   const snap=await db.collection(root+'/'+name).get();
   for(const d of snap.docs)documents.set(root+'/'+name+'/'+d.id,d.data());
  }
  return documents;
 }
 const payrollCore=await payrollCoreSnapshot(policyPath),payrollCoreBefore=structuredClone(payrollCore);
 const payrollCoreVerified=validatePayrollCoreBackup({...scope,documents:payrollCore});
 pbk(payrollCoreVerified.recordCount===1);pbk(payrollCoreVerified.auditCount===3);pbk(payrollCoreVerified.approvedCount===1);pbk(payrollCoreVerified.registerCount===1);
 pbk(payrollCoreVerified.registersReconciled===true&&payrollCoreVerified.actualRestoreVerified===false&&payrollCoreVerified.executionAllowed===false);
 const manualPayrollCore=await payrollCoreSnapshot(salary),manualPayrollCoreVerified=validatePayrollCoreBackup({...auxScope,documents:manualPayrollCore});
 pbk(manualPayrollCoreVerified.auditCount===6&&manualPayrollCoreVerified.approvedCount===1&&manualPayrollCoreVerified.registerCount===1);
 const corruptPayrollCore=fn=>{const documents=structuredClone(payrollCore);fn(documents);return {...scope,documents};};
 pbn(()=>validatePayrollCoreBackup(corruptPayrollCore(d=>d.get(policyPath+'/registers/2083-04_teacher1').row.netPaisa++)));
 pbn(()=>validatePayrollCoreBackup(corruptPayrollCore(d=>d.get(policyPath+'/audit/policy-pay-r3').actorUid='bounded-maker')));
 pbn(()=>validatePayrollCoreBackup(corruptPayrollCore(d=>d.delete(policyPath+'/audit/policy-pay-r2'))));
 pbn(()=>validatePayrollCoreBackup(corruptPayrollCore(d=>d.delete(policyPath+'/slots/2083-04_teacher1'))));
 pbn(()=>validatePayrollCoreBackup(corruptPayrollCore(d=>d.get(policyPath).profiles[0].earnedGrades=2)));
 pbn(()=>validatePayrollCoreBackup(corruptPayrollCore(d=>d.set(policyPath+'/bank_evidence/2083-04',{...scope}))));
 pbn(()=>validatePayrollCoreBackup(corruptPayrollCore(d=>d.get(policyPath).revision++)));
 pbn(()=>validatePayrollCoreBackup({...scope,schoolId:'000000052',documents:payrollCore}));
 assert.deepEqual(payrollCore,payrollCoreBefore);payrollBackupChecks++;
 console.log('PASS '+payrollBackupChecks+' authenticated emulator payroll core backup, actual policy/manual register and corrupted snapshot assertions');
 const payrollBackupKey=payrollBackupRandomBytes(32).toString('hex'),payrollBackupEnvelope=sealPayrollCoreBackup({...scope,documents:payrollCore,privateKey:payrollBackupKey});
 const payrollRestoreTarget=new Map([[other.year,{marker:'untouched'}]]),payrollRestoreArgs={...scope,envelope:payrollBackupEnvelope,privateKey:payrollBackupKey,targetDocuments:payrollRestoreTarget};
 const payrollRestore=previewEncryptedPayrollCoreRestore(payrollRestoreArgs);
 pbk(payrollRestore.encryptedEnvelopeVerified===true&&payrollRestore.registersReconciled===true&&payrollRestore.actualRestoreVerified===false);
 pbk(payrollRestore.approvedCount===1&&payrollRestore.registerCount===1&&payrollRestore.bankFundEvidenceIncluded===false);
 pbk(!payrollBackupEnvelope.includes(teacher.name)&&!payrollBackupEnvelope.includes(payrollBackupKey));
 pbn(()=>previewEncryptedPayrollCoreRestore({...payrollRestoreArgs,schoolId:'000000052'}));
 pbn(()=>previewEncryptedPayrollCoreRestore({...payrollRestoreArgs,fiscalYear:'2084/85'}));
 pbn(()=>previewEncryptedPayrollCoreRestore({...payrollRestoreArgs,targetDocuments:payrollCore}));
 pbn(()=>previewEncryptedPayrollCoreRestore({...payrollRestoreArgs,privateKey:payrollBackupRandomBytes(32).toString('hex')}));
 pbn(()=>previewEncryptedInventoryRestore(payrollRestoreArgs));
 for(const field of ['iv','tag','ciphertext']){const e=JSON.parse(payrollBackupEnvelope),b=Buffer.from(e[field],'base64');b[0]^=1;e[field]=b.toString('base64');pbn(()=>previewEncryptedPayrollCoreRestore({...payrollRestoreArgs,envelope:JSON.stringify(e)}));}
 pbk(payrollRestoreTarget.size===1&&payrollRestoreTarget.get(other.year).marker==='untouched');
 assert.deepEqual(payrollCore,payrollCoreBefore);payrollBackupChecks++;
 console.log('PASS '+payrollBackupChecks+' authenticated emulator payroll core and encrypted restore review assertions (cumulative)');


 // Approve a second staff salary profile through the authenticated workflow,
 // then consume it in the existing monthly payroll engine.
 const staff2={schoolId,id:'staff2',name:'Synthetic ECD facilitator',active:true};
 await db.doc(policyPath).update({staff:[teacher,staff2]});
 const setting={...scope,id:'ecd-profile',version:1,staffId:'staff2',appointment:'ecd',appointmentReference:'Synthetic appointment',payDecisionReference:'Synthetic grant release',fromMonth:'2083-04',toMonth:'2083-09',payBasis:'fixed',fixedPaisa:1700000,earnedGrades:0,incentiveEligible:false,rules:[]};
 const settings=(token,recordId,action,expectedRevision,profile,reason)=>commitSalaryProfileEmulator({auth,db,idToken:token,request:{...scope,recordId,action,expectedRevision,...(profile?{profile}:{}),...(reason?{reason}:{})}});
 let settingsChecks=0;const vok=x=>{assert.ok(x);settingsChecks++},vno=async f=>{await assert.rejects(f);settingsChecks++};
 await vno(()=>settings(audit,setting.id,'create',0,setting));
 await vno(()=>settings(maker,setting.id,'create',0,{...setting,active:true}));
 await vno(()=>settings(maker,setting.id,'create',0,{...setting,staffId:'unknown'}));
 await vno(()=>settings(maker,setting.id,'create',0,{...setting,earnedGrades:1}));
 await settings(maker,setting.id,'create',0,setting);
 vok((await get(policyPath)).profiles.length===1);
 await settings(maker,setting.id,'submit',1);
 await vno(()=>settings(maker,setting.id,'approve',2));
 await settings(head,setting.id,'return',2,undefined,'Synthetic review');
 await settings(maker,setting.id,'edit',3,{...setting,fixedPaisa:1800000});
 await settings(maker,setting.id,'submit',4);
 const approval=await settings(head,setting.id,'approve',5);
 vok(approval.record.status==='approved');vok(approval.postingAuthorized===false);
 const approvedSetting=(await get(policyPath)).profiles.find(x=>x.id===setting.id);
 vok(approvedSetting.fixedPaisa===1800000);vok(approvedSetting.active===true);vok(approvedSetting.approval.approvedBy==='bounded-head');
 await vno(()=>settings(maker,setting.id,'edit',6,setting));
 await vno(()=>settings(maker,'overlap','create',0,{...setting,id:'overlap'}));
 const future={...setting,id:'future-profile',fromMonth:'2083-10',toMonth:'2084-03'};
 await settings(maker,future.id,'create',0,future);await settings(maker,future.id,'submit',1);await settings(head,future.id,'approve',2);
 vok((await get(policyPath)).profiles.length===3);
 const secondInput={...input,staffId:'staff2',reference:'ecd-monthly',profileId:setting.id,funding:[{id:'grant',type:'federal',reference:'Synthetic grant release',amountPaisa:1800000}]};
 const secondPay=(token,action,expectedRevision,source)=>commitAuxiliaryEmulator({auth,db,idToken:token,request:{...scope,module:'payroll',recordId:'ecd-monthly',action,expectedRevision,...(source?{source}:{})}});
 const payDraft=await secondPay(maker,'create',0,secondInput);vok(payDraft.record.source.basicPaisa===1800000);
 await secondPay(maker,'submit',1);await secondPay(head,'approve',2);
 vok((await get(policyPath+'/registers/2083-04_staff2')).row.netPaisa===1800000);
 vok((await db.collection(policyPath+'/profile_audit').get()).size===9);
 vok((await get(p.year)).revision===rev);
 console.log('PASS '+settingsChecks+' salary profile maker-checker, effective period and immutable approved payroll assertions');
 let profileBackupChecks=0;const sbk=x=>{assert.ok(x);profileBackupChecks++},sbn=fn=>{assert.throws(fn);profileBackupChecks++};
 const profileBackupDocs=new Map();
 for(const name of ['profile_reviews','profile_audit']){
  const snap=await db.collection(policyPath+'/'+name).get();
  for(const d of snap.docs)profileBackupDocs.set(policyPath+'/'+name+'/'+d.id,d.data());
 }
 const profileBackupArgs={...scope,config:await get(policyPath),documents:profileBackupDocs},profileBackupBefore=structuredClone(profileBackupArgs);
 const profileBackupResult=validateSalaryProfileBackup(profileBackupArgs);
 sbk(profileBackupResult.approvedCount===2);sbk(profileBackupResult.seededCount===1);sbk(profileBackupResult.auditCount===9);sbk(profileBackupResult.documentCount===11);sbk(profileBackupResult.seededProfileProvenanceVerified===false&&profileBackupResult.actualRestoreVerified===false);
 const corruptProfileBackup=fn=>{const a=structuredClone(profileBackupArgs);fn(a);return a;};
 sbn(()=>validateSalaryProfileBackup(corruptProfileBackup(a=>a.config.profiles.find(p=>p.id===setting.id).fixedPaisa++)));
 sbn(()=>validateSalaryProfileBackup(corruptProfileBackup(a=>a.documents.delete(policyPath+'/profile_audit/'+setting.id+'-r2'))));
 sbn(()=>validateSalaryProfileBackup(corruptProfileBackup(a=>a.documents.get(policyPath+'/profile_audit/'+setting.id+'-r6').actorUid='bounded-maker')));
 sbn(()=>validateSalaryProfileBackup(corruptProfileBackup(a=>a.config.profiles.find(p=>p.id===future.id).fromMonth='2083-09')));
 sbn(()=>validateSalaryProfileBackup(corruptProfileBackup(a=>a.config.profiles=a.config.profiles.filter(p=>p.id!==setting.id))));
 sbn(()=>validateSalaryProfileBackup(corruptProfileBackup(a=>a.documents.set(policyPath+'/unknown/doc',{...scope}))));
 assert.deepEqual(profileBackupArgs,profileBackupBefore);profileBackupChecks++;
 console.log('PASS '+profileBackupChecks+' authenticated salary profile backup, effective period and approval reconciliation assertions');

 let profilePageChecks=0;const profileOk=x=>{assert.ok(x);profilePageChecks++},profileNo=async f=>{await assert.rejects(f);profilePageChecks++};
 const readProfiles=(token,view,extra={})=>readSalaryProfilePage({auth,db,idToken:token,request:{...scope,view,...extra}});
 const approvedProfiles=await readProfiles(audit,'approved',{pageSize:1});
 profileOk(approvedProfiles.rows.length===1);profileOk(!!approvedProfiles.nextCursor);
 const nextProfile=await readProfiles(audit,'approved',{pageSize:1,cursor:approvedProfiles.nextCursor});
 profileOk(nextProfile.rows.length===1);profileOk(nextProfile.rows[0].id!==approvedProfiles.rows[0].id);profileOk(nextProfile.nextCursor===null);
 profileOk(!Object.hasOwn(approvedProfiles,'staff'));profileOk((await readProfiles(maker,'own')).scales.length===11);
 const apr=await readProfiles(maker,'monthly',{month:'2083-04'}),jan=await readProfiles(maker,'monthly',{month:'2083-10'});
 profileOk(apr.rows.find(x=>x.staffId==='staff2').id==='ecd-profile');profileOk(jan.rows.find(x=>x.staffId==='staff2').id==='future-profile');profileOk(!Object.hasOwn(apr.rows[0],'fixedPaisa'));profileOk(Array.isArray(apr.components)&&apr.components.some(x=>x.id==='loan'));profileOk(JSON.stringify(apr.components)===JSON.stringify(jan.components));profileOk(!Object.hasOwn(apr,'staff')&&!Object.hasOwn(apr,'scales')&&!Object.hasOwn(approvedProfiles,'components'));
 await profileNo(()=>readProfiles(audit,'own'));await profileNo(()=>readProfiles(head,'monthly',{month:'2083-04'}));await profileNo(()=>readProfiles(outsider,'approved'));await profileNo(()=>readProfiles(maker,'approved',{cursor:approvedProfiles.nextCursor}));
 await profileNo(()=>readProfiles(maker,'approved',{schoolId:'000000052'}));
 console.log('PASS '+profilePageChecks+' role-scoped salary profile list and monthly selection emulator assertions');
 let bankChecks=0;const bk=x=>{assert.ok(x);bankChecks++},bn=async f=>{await assert.rejects(f);bankChecks++};
 const bank=(token,recordId,action,expectedRevision,target,account,reason)=>commitBankSettingEmulator({auth,db,idToken:token,request:{...scope,recordId,action,expectedRevision,...(target?{target,account}:{}),...(reason?{reason}:{})}});
 const bankRead=(token,view,extra={})=>readBankSettingsEmulator({auth,db,idToken:token,request:{...scope,view,...extra}});
 const bankDetails={accountName:'Synthetic School',bankName:'Demo Bank',branch:'Demo Branch',accountNumber:'DEMO-001',verificationReference:'Synthetic verification'};
 const schoolTarget={kind:'school'},staffTarget={kind:'staff',staffId:'teacher1'},otherTarget={kind:'staff',staffId:'staff2'};
 const teacherBank={...bankDetails,accountName:'Synthetic teacher',accountNumber:'00001234'},ecdBank={...bankDetails,accountName:'Synthetic ECD',accountNumber:'00005678'};
 await bn(()=>bank(audit,'bank-school','create',0,schoolTarget,bankDetails));
 await bn(()=>bank(outsider,'bank-school','create',0,schoolTarget,bankDetails));
 await bn(()=>bank(maker,'bank-bad','create',0,{kind:'staff',staffId:'unknown'},teacherBank));
 await bn(()=>bank(maker,'bank-bad','create',0,staffTarget,{...teacherBank,verificationReference:''}));
 await bank(maker,'bank-school','create',0,schoolTarget,bankDetails);
 await bank(maker,'bank-teacher','create',0,staffTarget,teacherBank);
 bk(!(await get(policyPath)).paymentDirectory);
 await bank(maker,'bank-school','submit',1);
 await bn(()=>bank(maker,'bank-school','approve',2));
 await bank(head,'bank-school','approve',2);
 bk((await get(policyPath)).paymentDirectory.version===1);
 await bn(()=>bank(maker,'bank-teacher','submit',1));
 await bank(maker,'bank-teacher','edit',1,staffTarget,teacherBank);
 await bank(maker,'bank-teacher','submit',2);
 await bank(head,'bank-teacher','approve',3);
 await bn(()=>bank(maker,'bank-duplicate','create',0,otherTarget,teacherBank));
 await bank(maker,'bank-ecd','create',0,otherTarget,ecdBank);
 await bank(maker,'bank-ecd','submit',1);
 await bank(head,'bank-ecd','return',2,undefined,undefined,'Check bank evidence');
 await bank(maker,'bank-ecd','edit',3,otherTarget,ecdBank);
 await bank(maker,'bank-ecd','submit',4);
 await bank(head,'bank-ecd','approve',5);
 const bd=(await get(policyPath)).paymentDirectory;
 bk(bd.version===3);bk(bd.staffAccounts.length===2);bk(bd.staffAccounts.find(a=>a.staffId==='teacher1').accountNumber==='00001234');
 await bn(()=>bank(maker,'bank-ecd','edit',6,otherTarget,ecdBank));
 await bn(()=>bankRead(audit,'approved'));await bn(()=>bankRead(outsider,'approved'));await bn(()=>bankRead(head,'own'));
 const masked=await bankRead(maker,'approved',{pageSize:1});
 bk(masked.directory.staffAccounts.find(a=>a.staffId==='teacher1').accountSuffix==='1234');bk(!Object.hasOwn(masked.directory.staffAccounts[0],'accountNumber'));bk(!!masked.nextCursor);
 await bn(()=>bankRead(head,'approved',{cursor:masked.nextCursor}));
 const bpage=await bankRead(maker,'approved',{pageSize:1,cursor:masked.nextCursor});bk(bpage.rows.length===1);
 const report=token=>readMonthlyPayrollDocuments({auth,db,idToken:token,request:{...scope,month:'2083-04'}});
 const bankReport=await report(maker);bk(bankReport.complete===true);bk(bankReport.bank.totalPaisa===7566980);bk(bankReport.bank.payments.length===2);
 const auditReport=await report(audit);bk(auditReport.bank===null);bk(!JSON.stringify(auditReport).includes('00001234'));
 await bn(()=>report(outsider));bk((await get(p.year)).revision===rev);
 console.log('PASS '+bankChecks+' authenticated bank settings, stale proposal, duplicate prevention, masked directory and monthly report assertions');
 let bankBackupChecks=0;const bbk=x=>{assert.ok(x);bankBackupChecks++},bbn=fn=>{assert.throws(fn);bankBackupChecks++};
 const bankBackupDocs=new Map();
 for(const name of ['bank_reviews','bank_audit']){
  const snap=await db.collection(policyPath+'/'+name).get();
  for(const d of snap.docs)bankBackupDocs.set(policyPath+'/'+name+'/'+d.id,d.data());
 }
 const bankBackupArgs={...scope,config:await get(policyPath),documents:bankBackupDocs},bankBackupBefore=structuredClone(bankBackupArgs);
 const bankBackupResult=validateBankDirectoryBackup(bankBackupArgs);
 bbk(bankBackupResult.approvedCount===3);bbk(bankBackupResult.recordCount===3);bbk(bankBackupResult.auditCount===13);bbk(bankBackupResult.documentCount===16);
 bbk(bankBackupResult.directoryReconciled===true&&bankBackupResult.externalBankVerified===false&&bankBackupResult.actualRestoreVerified===false);
 const corruptBankBackup=fn=>{const a=structuredClone(bankBackupArgs);fn(a);return a;};
 bbn(()=>validateBankDirectoryBackup(corruptBankBackup(a=>a.config.paymentDirectory.staffAccounts[0].accountNumber='00009999')));
 bbn(()=>validateBankDirectoryBackup(corruptBankBackup(a=>a.documents.delete(policyPath+'/bank_audit/bank-ecd-r3'))));
 bbn(()=>validateBankDirectoryBackup(corruptBankBackup(a=>a.documents.get(policyPath+'/bank_audit/bank-ecd-r6').actorUid='bounded-maker')));
 bbn(()=>validateBankDirectoryBackup(corruptBankBackup(a=>a.config.paymentDirectory.version++)));
 bbn(()=>validateBankDirectoryBackup(corruptBankBackup(a=>a.documents.get(policyPath+'/bank_audit/bank-teacher-r4').directoryVersion=0)));
 bbn(()=>validateBankDirectoryBackup(corruptBankBackup(a=>a.config.paymentDirectory.staffAccounts[0].approval.approvedBy='bounded-maker')));
 bbn(()=>validateBankDirectoryBackup(corruptBankBackup(a=>a.documents.get(policyPath+'/bank_reviews/bank-school').schoolId='000000052')));
 bbn(()=>validateBankDirectoryBackup(corruptBankBackup(a=>a.documents.set(policyPath+'/unknown/doc',{...scope}))));
 assert.deepEqual(bankBackupArgs,bankBackupBefore);bankBackupChecks++;
 console.log('PASS '+bankBackupChecks+' authenticated bank directory backup, revision and approval reconciliation assertions');

 let evidenceChecks=0;const ek=x=>{assert.ok(x);evidenceChecks++},en=async f=>{await assert.rejects(f);evidenceChecks++};
 const evidence={depositDate:'2083-04-30',bankReference:'Synthetic batch 001',statementReference:'Synthetic statement page 1',confirmedPaisa:7566980};
 const ev=(token,action,expectedRevision,data,reason)=>commitPayrollBankEvidence({auth,db,idToken:token,request:{...scope,month:'2083-04',action,expectedRevision,...(data?{evidence:data}:{}),...(reason?{reason}:{})}});
 const er=token=>readPayrollBankEvidence({auth,db,idToken:token,request:{...scope,month:'2083-04'}});
 await en(()=>ev(audit,'create',0,evidence));await en(()=>ev(outsider,'create',0,evidence));await en(()=>ev(maker,'create',0,{...evidence,confirmedPaisa:1}));await en(()=>ev(maker,'create',0,{...evidence,depositDate:'2083-03-30'}));
 const ed=await ev(maker,'create',0,evidence);ek(ed.record.snapshot.totalPaisa===7566980);ek(ed.record.snapshot.count===2);ek(ed.record.status==='draft');ek(ed.paymentAuthorized===false);ek((await er(audit)).record===null);
 await ev(maker,'submit',1);await en(()=>ev(maker,'approve',2));ek((await er(head)).record.status==='submitted');
 await ev(head,'return',2,undefined,'Review statement');await ev(maker,'edit',3,evidence);await ev(maker,'submit',4);
 const oldDir=(await get(policyPath)).paymentDirectory;
 await db.doc(policyPath).update({paymentDirectory:{...oldDir,staffAccounts:oldDir.staffAccounts.map(a=>a.staffId==='teacher1'?{...a,accountNumber:'00009999'}:a)}});
 await en(()=>ev(head,'approve',5));await db.doc(policyPath).update({paymentDirectory:oldDir});
 await ev(head,'approve',5);const approvedEvidence=await er(audit);ek(approvedEvidence.record.status==='approved');ek(approvedEvidence.record.evidence.bankReference==='गोप्य');ek(approvedEvidence.record.totalPaisa===7566980);
 await en(()=>ev(maker,'edit',6,evidence));await en(()=>ev(maker,'create',0,evidence));await en(()=>er(outsider));
 ek((await db.collection(policyPath+'/bank_evidence_audit').get()).size===6);ek((await get(p.year)).revision===rev);
 const annualReport=await readAnnualPayrollEmulator({auth,db,idToken:maker,request:{...scope,throughMonth:'2083-05'}});
 ek(annualReport.postingAuthorized===false);ek(annualReport.months[0].status==='complete');ek(annualReport.months[1].status==='incomplete');ek(annualReport.totals.netPaisa===7566980);
 console.log('PASS '+evidenceChecks+' bank deposit evidence reconciliation, independent approval, privacy and annual endpoint assertions');
 // A separate synthetic month exercises distinct statutory and optional funds.
 const fundMonth='2083-05',fundRule=(componentId,amountPaisa)=>({componentId,method:'fixed',amountPaisa,reference:'Synthetic approved adjustment',prorate:false,month:fundMonth});
 const fundInput={...input,month:fundMonth,reference:'fund-teacher-month',adjustments:[fundRule('pfEmployee',100000),fundRule('pfEmployer',100000),fundRule('teacherInsuranceEmployee',20000),fundRule('savingsGrowthEmployee',30000)],funding:[{id:'grant',type:'federal',reference:'Synthetic grant',amountPaisa:5866980}]};
 const ecdFundInput={...secondInput,month:fundMonth,reference:'fund-ecd-month'};
 for(const [recordId,source] of [['fund-teacher-month',fundInput],['fund-ecd-month',ecdFundInput]]){
  const run=(token,action,expectedRevision)=>commitAuxiliaryEmulator({auth,db,idToken:token,request:{...scope,module:'payroll',recordId,action,expectedRevision,...(action==='create'?{source}:{})}});
  await run(maker,'create',0);await run(maker,'submit',1);await run(head,'approve',2);
 }
 let fundEvChecks=0;const feq=x=>{assert.ok(x);fundEvChecks++},feno=async f=>{await assert.rejects(f);fundEvChecks++};
 const fe=(token,fundId,action,expectedRevision,evidence,reason)=>commitPayrollFundEvidence({auth,db,idToken:token,request:{...scope,month:fundMonth,fundId,action,expectedRevision,...(evidence?{evidence}:{}),...(reason?{reason}:{})}});
 const fer=token=>readPayrollFundEvidence({auth,db,idToken:token,request:{...scope,month:fundMonth}});
 const initialFunds=await fer(maker);feq(initialFunds.complete);feq(initialFunds.rows.length===3);feq(initialFunds.rows.find(x=>x.fundId==='epf').employeePaisa===100000);feq(initialFunds.rows.find(x=>x.fundId==='epf').employerPaisa===100000);
 const proof={depositDate:'2083-05-30',recipient:'Synthetic fund',receiptReference:'DEMO-FUND-1',statementReference:'Synthetic statement',confirmedPaisa:200000};
 await feno(()=>fe(audit,'epf','create',0,proof));await feno(()=>fe(outsider,'epf','create',0,proof));await feno(()=>fe(maker,'ssf','create',0,proof));await feno(()=>fe(maker,'epf','create',0,{...proof,confirmedPaisa:1}));
 const fd=await fe(maker,'epf','create',0,proof);feq(fd.record.snapshot.totalPaisa===200000);feq(fd.remittanceAuthorized===false);feq((await fer(audit)).rows.find(x=>x.fundId==='epf').record===null);
 await fe(maker,'epf','submit',1);await feno(()=>fe(maker,'epf','approve',2));await fe(head,'epf','return',2,undefined,'Check proof');await fe(maker,'epf','edit',3,proof);await fe(maker,'epf','submit',4);await fe(head,'epf','approve',5);
 const ar=(await fer(audit)).rows.find(x=>x.fundId==='epf').record;feq(ar.status==='approved');feq(ar.evidence.receiptReference==='गोप्य');feq(ar.totalPaisa===200000);
 await feno(()=>fe(maker,'epf','edit',6,proof));await feno(()=>fe(maker,'teacherInsurance','create',0,{...proof,confirmedPaisa:20000}));
 await fe(maker,'teacherInsurance','create',0,{...proof,receiptReference:'DEMO-FUND-2',confirmedPaisa:20000});await fe(maker,'teacherInsurance','submit',1);await fe(head,'teacherInsurance','approve',2);
 feq((await fer(maker)).rows.find(x=>x.fundId==='savingsGrowth').record===null);feq((await db.collection(policyPath+'/fund_evidence_audit').get()).size===9);feq((await get(p.year)).revision===rev);await feno(()=>fer(outsider));
 console.log('PASS '+fundEvChecks+' fund evidence distinct schemes, exact totals, duplicate receipt, approval and privacy assertions');
 // Reconcile actual synthetic approved bank/fund evidence, including returned
 // and edited histories. No live credentials or actual financial records.
 let evidenceBackupChecks=0;const ebk=x=>{assert.ok(x);evidenceBackupChecks++},ebn=fn=>{assert.throws(fn);evidenceBackupChecks++};
 const evidenceBackupDocs=new Map();
 for(const name of ['bank_evidence','bank_evidence_audit','bank_evidence_refs','fund_evidence','fund_evidence_audit','fund_evidence_refs']){
  const snap=await db.collection(policyPath+'/'+name).get();
  for(const d of snap.docs)evidenceBackupDocs.set(policyPath+'/'+name+'/'+d.id,d.data());
 }
 const evidenceBackupArgs={...scope,config:await get(policyPath),registers:(await db.collection(policyPath+'/registers').get()).docs.map(d=>d.data()),documents:evidenceBackupDocs};
 const evidenceBackupBefore=structuredClone(evidenceBackupArgs),evidenceBackupReview=validatePayrollEvidenceBackup(evidenceBackupArgs);
 ebk(evidenceBackupReview.bankCount===1);ebk(evidenceBackupReview.fundCount===2);ebk(evidenceBackupReview.approvedCount===3);ebk(evidenceBackupReview.auditCount===15);ebk(evidenceBackupReview.documentCount===21);
 ebk(evidenceBackupReview.currentSnapshotsReconciled===true&&evidenceBackupReview.externalDepositVerified===false&&evidenceBackupReview.actualRestoreVerified===false);
 const corruptEvidenceBackup=fn=>{const a=structuredClone(evidenceBackupArgs);fn(a);return a;};
 ebn(()=>validatePayrollEvidenceBackup(corruptEvidenceBackup(a=>a.documents.get(policyPath+'/bank_evidence/2083-04').evidence.confirmedPaisa++)));
 ebn(()=>validatePayrollEvidenceBackup(corruptEvidenceBackup(a=>a.documents.get(policyPath+'/fund_evidence/'+fundMonth+'_epf').snapshot.totalPaisa++)));
 ebn(()=>validatePayrollEvidenceBackup(corruptEvidenceBackup(a=>a.documents.delete(policyPath+'/fund_evidence_audit/'+fundMonth+'_epf-r2'))));
 ebn(()=>validatePayrollEvidenceBackup(corruptEvidenceBackup(a=>a.documents.get(policyPath+'/bank_evidence_audit/2083-04-r6').actorUid='bounded-maker')));
 ebn(()=>validatePayrollEvidenceBackup(corruptEvidenceBackup(a=>a.documents.delete([...a.documents.keys()].find(k=>k.includes('/fund_evidence_refs/'))))));
 ebn(()=>validatePayrollEvidenceBackup(corruptEvidenceBackup(a=>a.documents.get(policyPath+'/fund_evidence/'+fundMonth+'_epf').schoolId='000000052')));
 ebn(()=>validatePayrollEvidenceBackup(corruptEvidenceBackup(a=>a.config.paymentDirectory.staffAccounts[0].accountNumber='00009998')));
 ebn(()=>validatePayrollEvidenceBackup(corruptEvidenceBackup(a=>a.registers.splice(0,1))));
 ebn(()=>validatePayrollEvidenceBackup(corruptEvidenceBackup(a=>a.documents.set(policyPath+'/unknown/doc',{...scope}))));
 assert.deepEqual(evidenceBackupArgs,evidenceBackupBefore);evidenceBackupChecks++;
 console.log('PASS '+evidenceBackupChecks+' authenticated synthetic bank/fund evidence backup reconciliation assertions');

 let journalEvChecks=0;const jok=x=>{assert.ok(x);journalEvChecks++},jdeny=async f=>{await assert.rejects(f);journalEvChecks++};
 const jr=(token,month)=>readPayrollJournalPreview({auth,db,idToken:token,request:{...scope,month}});
 const ja=await jr(maker,'2083-04');jok(ja.recognition.totalDebitPaisa===7566980);jok(ja.settledPaisa===7566980);jok(ja.outstandingPaisa===0);jok(ja.postingAuthorized===false);
 const jm=await jr(audit,fundMonth);jok(jm.totalCostPaisa===7666980);jok(jm.settledPaisa===220000);jok(jm.outstandingPaisa===7446980);jok(jm.settlements.length===2);jok(!JSON.stringify(jm).includes('DEMO-FUND-1'));jok(jm.accountMappingVerified===false);
 await jdeny(()=>jr(outsider,fundMonth));await jdeny(()=>jr(maker,'2083-06'));
 jok((await get(p.year)).revision===rev);
 console.log('PASS '+journalEvChecks+' authenticated nonposting payroll journal and approved evidence assertions');

 // Extend only this synthetic fixture's chart before creating the separate
 // payroll rehearsal overlay. Existing ordinary vouchers stay untouched.
 let postChecks=0;const pk=x=>{assert.ok(x);postChecks++},pn2=async f=>{await assert.rejects(f);postChecks++};
 const preChart=await get(p.year);
 const additional=[['salary','expense'],['employer','expense'],['epf','liability'],['teacherInsurance','liability'],['savingsGrowth','liability'],['capital','equity']].map(([id,type])=>({schoolId,id,name:id,type,active:true}));
 const chart={...preChart,accounts:[...preChart.accounts,...additional],totals:[...preChart.totals,...additional.map(a=>({accountId:a.id,debitPaisa:0,creditPaisa:0}))],opening:[...preChart.opening,{...scope,accountId:'bank',debitPaisa:20000000,creditPaisa:0},{...scope,accountId:'capital',debitPaisa:0,creditPaisa:20000000}],budgets:[...preChart.budgets,{...scope,accountId:'salary',approvedPaisa:20000000},{...scope,accountId:'employer',approvedPaisa:1000000}]};
 await put(p.year,chart);
 const mapRows=[['bank-clearing','bank'],['salary-expense','salary'],['employer-contribution-expense','employer'],['deduction-payable:epf','epf'],['deduction-payable:teacherInsurance','teacherInsurance'],['deduction-payable:savingsGrowth','savingsGrowth']].map(([role,accountId])=>({role,accountId}));
 const postArgs={auth,db,...scope,mapping:mapRows,reviewedCommit:'c'.repeat(40),privateKey:'cd'.repeat(32)};
 const prep=(month,expectedRevision,overrides={})=>preparePayrollPostingRehearsal({...postArgs,idToken:maker,month,expectedRevision,...overrides});
 const payrollCapacity=review=>({...capacityEvidence,usage:{...capacityEvidence.usage,observedAt:new Date().toISOString()},workloads:[{schoolId,operationId:'payroll-'+review.request.month+'-r'+review.request.expectedRevision,count:1,maxAttempts:5,unitCost:capVector(700,6,0,2097152),measurementReference:'Synthetic bounded payroll budget'}]});
 const apply=(review,overrides={})=>commitPayrollPostingRehearsal({...postArgs,idToken:head,month:review.request.month,expectedRevision:review.request.expectedRevision,request:review.request,ownerApproval:{phrase:'APPROVE SYNTHETIC PAYROLL REHEARSAL ONLY',approvalDigest:review.approvalDigest},capacityEvidence:payrollCapacity(review),...overrides});
 const statePath=p.year+'/payroll_posting_rehearsal/state',receipts=p.year+'/payroll_posting_receipts';
 await pn2(()=>prep('2083-04',0,{idToken:audit}));await pn2(()=>prep(fundMonth,0)); // May has no approved bank evidence yet.
 const firstReview=await prep('2083-04',0),competingReview=await prep('2083-04',0);
 await pn2(()=>apply(firstReview,{idToken:maker}));await pn2(()=>apply(firstReview,{idToken:outsider}));await pn2(()=>apply(firstReview,{ownerApproval:{phrase:'approve',approvalDigest:firstReview.approvalDigest}}));
 await pn2(()=>apply(firstReview,{mapping:mapRows.slice(0,-1)}));
 await pn2(()=>apply(firstReview,{capacityEvidence:null}));
 const firstCapacity=payrollCapacity(firstReview);
 await pn2(()=>apply(firstReview,{capacityEvidence:{...firstCapacity,workloads:[{...firstCapacity.workloads[0],operationId:'payroll-2083-04-r1'}]}}));
 await pn2(()=>apply(firstReview,{capacityEvidence:{...firstCapacity,workloads:[{...firstCapacity.workloads[0],unitCost:capVector(699,6,0,2097152)}]}}));
 await pn2(()=>apply(firstReview,{capacityEvidence:{...firstCapacity,academicReserve:capVector(35000,14000)}}));
 await pn2(()=>apply(firstReview,{capacityEvidence:{...firstCapacity,usage:{...firstCapacity.usage,observedAt:new Date(Date.now()-3600000).toISOString()}}}));
 pk(!(await db.doc(statePath).get()).exists);
 const simultaneous=await Promise.allSettled([apply(firstReview),apply(competingReview)]);pk(simultaneous.filter(x=>x.status==='fulfilled').length===1);
 const firstPost=simultaneous.find(x=>x.status==='fulfilled').value;
 pk(firstPost.postflightVerified&&firstPost.postingAuthorized===false);pk(firstPost.capacityReviewed===true&&firstPost.quotaReserved===false&&firstPost.liveQuotaVerified===false);pk(firstPost.expenseDeltaPaisa===7566980);pk(firstPost.bankDeltaPaisa===7566980);pk(firstPost.liabilityDeltaPaisa===0);
 await pn2(()=>apply(firstReview));await pn2(()=>prep('2083-04',1));
 const mayDoc=await readMonthlyPayrollDocuments({auth,db,idToken:maker,request:{...scope,month:fundMonth}});
 const mayBank={...evidence,depositDate:'2083-05-30',bankReference:'Synthetic batch 002',confirmedPaisa:mayDoc.totals.netPaisa};
 const mayEv=(token,action,expectedRevision,data)=>commitPayrollBankEvidence({auth,db,idToken:token,request:{...scope,month:fundMonth,action,expectedRevision,...(data?{evidence:data}:{})}});
 await mayEv(maker,'create',0,mayBank);await mayEv(maker,'submit',1);await mayEv(head,'approve',2);
 const mayReview=await prep(fundMonth,1);const mayPost=await apply(mayReview);pk(mayPost.expenseDeltaPaisa===7666980);pk(mayPost.liabilityDeltaPaisa===30000);
 const late={...proof,depositDate:'2083-06-01',receiptReference:'DEMO-FUND-3',confirmedPaisa:30000};
 await fe(maker,'savingsGrowth','create',0,late);await fe(maker,'savingsGrowth','submit',1);await fe(head,'savingsGrowth','approve',2);
 const lateReview=await prep(fundMonth,2);const later=await apply(lateReview);pk(later.expenseDeltaPaisa===0);pk(later.bankDeltaPaisa===30000);pk(later.liabilityDeltaPaisa===-30000);pk(later.postflightVerified);
 const saved=await get(statePath);pk(saved.revision===3);pk(saved.totals.expensePaisa===15233960);pk(saved.totals.outstandingPaisa===0);pk(saved.totals.trialBalance.balanced===true);
 pk((await db.collection(receipts).get()).size===3);assert.deepEqual(await get(p.year),chart);postChecks++;
 pk(!JSON.stringify(saved).includes('00001234'));pk((await get(other.year)).marker==='untouched');
 console.log('PASS '+postChecks+' authenticated payroll overlay, atomic replay denial and later fund settlement assertions');
 // Read a populated EPF report from the actual approved register and indexed
 // member directory, not a mocked browser response.
 let epfChecks=0;const epok=x=>{assert.ok(x);epfChecks++},epno=async f=>{await assert.rejects(f);epfChecks++};
 const epfRead=token=>readIdentifiedFundSheetEmulator({auth,db,idToken:token,request:{...scope,month:fundMonth,fundId:'epf'}});
 const epfId=(token,action,expectedRevision,proposal=null)=>commitFundIdentifierEmulator({auth,db,idToken:token,request:{...scope,staffId:'teacher1',kind:'epf',action,expectedRevision,proposal}});
 const beforeEpf=await epfRead(maker);epok(beforeEpf.report.missingIdentifierCount===1);epok(beforeEpf.report.totalPaisa===200000);
 await epfId(maker,'draft',0,{number:'1234567',evidenceReference:'Synthetic PF evidence'});
 await epfId(maker,'submit',1);await epno(()=>epfId(maker,'approve',2));
 await epfId(head,'approve',2);
 const actualEpf=await epfRead(maker);epok(actualEpf.report.identifierCount===1);epok(actualEpf.report.rows[0][3]==='1234567');epok(actualEpf.report.rows[0][1]==='Teacher');epok(actualEpf.readiness.templateStructureVerified===true);
 const epfExport=epfFatwariReviewWorkbook({report:actualEpf.report,month:fundMonth,schoolName:actualEpf.schoolName,officeCode:'1234567',depositDate:proof.depositDate,confirmedPaisa:proof.confirmedPaisa});
 epok(epfExport.review.grid[15][3]===1234567);epok(epfExport.review.grid[15][5]===2000);epok(epfExport.review.grid[15][6]===1000);epok(epfExport.review.grid[15][7]===1000);
 epok(epfExport.review.uploadReady===false);epok(Buffer.from(await epfExport.blob.arrayBuffer()).subarray(0,8).toString('hex')==='d0cf11e0a1b11ae1');
 await epno(()=>epfRead(audit));await epno(()=>epfRead(outsider));assert.deepEqual(await get(p.year),chart);epfChecks++;
 console.log('PASS '+epfChecks+' authenticated EPF register and approved member to BIFF8 review assertions');
 // A new month uses separately approved synthetic SSF contributions; the
 // configured amount is evidence-backed, not a guessed statutory rate.
 let ssfChecks=0;const ssok=x=>{assert.ok(x);ssfChecks++},ssno=async f=>{await assert.rejects(f);ssfChecks++};
 const ssfMonth='2083-06',ssfRule=(componentId,amountPaisa)=>({componentId,method:'fixed',amountPaisa,reference:'Synthetic approved contribution adjustment',prorate:false,month:ssfMonth});
 const ssfSource={...input,month:ssfMonth,reference:'ssf-teacher-month',adjustments:[ssfRule('ssfEmployee',100000),ssfRule('ssfEmployer',200000)],funding:[{id:'grant',type:'federal',reference:'Synthetic grant',amountPaisa:5966980}]};
 const ecdSsfSource={...secondInput,month:ssfMonth,reference:'ssf-ecd-month'};
 const ssfRead=token=>readIdentifiedFundSheetEmulator({auth,db,idToken:token,request:{...scope,month:ssfMonth,fundId:'ssf'}});
 for(const [recordId,source] of [['ssf-teacher-month',ssfSource],['ssf-ecd-month',ecdSsfSource]]){
  const run=(token,action,expectedRevision)=>commitAuxiliaryEmulator({auth,db,idToken:token,request:{...scope,module:'payroll',recordId,action,expectedRevision,...(action==='create'?{source}:{})}});
  await run(maker,'create',0);await run(maker,'submit',1);await run(head,'approve',2);
  if(recordId==='ssf-teacher-month')await ssno(()=>ssfRead(maker));
 }
 const beforeSsf=await ssfRead(maker);ssok(beforeSsf.report.missingIdentifierCount===1);ssok(beforeSsf.report.totalPaisa===300000);
 const ssfId=(token,action,expectedRevision,proposal=null)=>commitFundIdentifierEmulator({auth,db,idToken:token,request:{...scope,staffId:'teacher1',kind:'ssf',action,expectedRevision,proposal}});
 await ssfId(maker,'draft',0,{number:'000123456789',evidenceReference:'Synthetic SSF evidence'});
 await ssfId(maker,'submit',1);await ssno(()=>ssfId(maker,'approve',2));await ssfId(head,'approve',2);
 const actualSsf=await ssfRead(maker);ssok(actualSsf.report.identifierCount===1);ssok(actualSsf.report.rows[0][0]==='000123456789');ssok(actualSsf.readiness.collectionManualVerified===true);ssok(actualSsf.readiness.collectionImportTemplateVerified===false);
 const ssfDoc=await readMonthlyPayrollDocuments({auth,db,idToken:maker,request:{...scope,month:ssfMonth}}),staffRow=ssfDoc.rows.find(r=>r.staffId==='teacher1');
 const basis=staffRow.basicPaisa+(staffRow.lines.find(l=>l.componentId==='grade')?.amountPaisa??0);
 ssok(actualSsf.report.rows[0][2]===basis/100);ssok(actualSsf.report.employeePaisa===100000);ssok(actualSsf.report.employerPaisa===200000);
 const reviewArgs={report:actualSsf.report,month:ssfMonth,portalRows:[{ssfId:'000123456789',basicGradePaisa:basis,contributionPaisa:300000}],penaltyPaisa:0,arrearsPaisa:0,portalGrandTotalPaisa:300000,reference:'Synthetic SOSYS evidence'};
 const ssfReview=ssfCollectionReview(reviewArgs);ssok(ssfReview.reconciled);ssok(ssfReview.rows[0][0]==='000123456789');ssok(ssfReview.uploadReady===false);
 const mismatch=ssfCollectionReview({...reviewArgs,portalRows:[{...reviewArgs.portalRows[0],contributionPaisa:299999}],portalGrandTotalPaisa:299999});ssok(!mismatch.reconciled);ssok(mismatch.rows[0][8]===-0.01);
 const ssfXlsx=excelWorkbook(ssfReview.headers,ssfReview.rows,{sheetName:ssfReview.sheetName});ssok(Buffer.from(await ssfXlsx.arrayBuffer()).subarray(0,2).toString()==='PK');
 await ssno(()=>ssfRead(audit));await ssno(()=>ssfRead(outsider));assert.deepEqual(await get(p.year),chart);ssfChecks++;
 console.log('PASS '+ssfChecks+' authenticated SSF register and approved member to Collection reconciliation assertions');
 // Use the already approved May payroll, insurance deduction and remittance.
 // Additional premium split is reviewed explicitly, not inferred from a rate.
 let insChecks=0;const insok=x=>{assert.ok(x);insChecks++},insno=async f=>{await assert.rejects(f);insChecks++};
 const insRead=token=>readIdentifiedFundSheetEmulator({auth,db,idToken:token,request:{...scope,month:fundMonth,fundId:'teacherInsurance'}});
 const insId=(token,action,expectedRevision,proposal=null)=>commitFundIdentifierEmulator({auth,db,idToken:token,request:{...scope,staffId:'teacher1',kind:'teacherInsurance',action,expectedRevision,proposal}});
 const beforeIns=await insRead(maker);insok(beforeIns.report.missingIdentifierCount===1);insok(beforeIns.report.employeePaisa===20000);insok(beforeIns.report.employerPaisa===0);
 await insId(maker,'draft',0,{number:'000001',evidenceReference:'Synthetic insurance membership evidence'});await insId(maker,'submit',1);await insno(()=>insId(maker,'approve',2));await insId(head,'approve',2);
 const actualIns=await insRead(maker);insok(actualIns.report.identifierCount===1);insok(actualIns.report.rows[0][3]==='000001');insok(actualIns.report.rows[0][1]==='Teacher');
 const insOffice={name:actualIns.schoolName,address:actualIns.schoolAddress||'Synthetic Address',code:'0012',phone:'0000000000',formDate:'2083-06-01',depositDate:'2083-05-30',bankName:'Synthetic Bank',depositPaisa:20000,voucherReference:'DEMO-FUND-2'};
 const insDetails=[{insuranceId:'000001',serviceRoll:'000101',regularPaisa:15000,additionalPaisa:5000,code:'0012',remarks:'',membershipStatus:'existing'}];
 const insArgs={report:actualIns.report,month:fundMonth,office:insOffice,details:insDetails};
 const insReview=teacherInsuranceFatwariReview(insArgs);insok(insReview.regularPaisa===15000);insok(insReview.additionalPaisa===5000);insok(insReview.employerPaisa===0);insok(insReview.totalPaisa===20000);insok(insReview.rows[0][3]==='000101');insok(insReview.rows[0][4]==='000001');insok(insReview.uploadReady===false);
 assert.throws(()=>teacherInsuranceFatwariReview({...insArgs,office:{...insOffice,depositPaisa:19999}}));insChecks++;
 assert.throws(()=>teacherInsuranceFatwariReview({...insArgs,details:[{...insDetails[0],additionalPaisa:4999}]}));insChecks++;
 const insXlsx=excelWorkbook(insReview.headers,insReview.rows,{sheetName:insReview.sheetName});insok(Buffer.from(await insXlsx.arrayBuffer()).subarray(0,2).toString()==='PK');
 await insno(()=>insRead(audit));await insno(()=>insRead(outsider));assert.deepEqual(await get(p.year),chart);insChecks++;
 console.log('PASS '+insChecks+' authenticated teacher insurance register and approved member to Annex 2 review assertions');
 // Use the same already-approved May payroll and later June KBB remittance.
 // No real portal entry number is created and no payment is authorized.
 let kbbChecks=0;const kbok=x=>{assert.ok(x);kbbChecks++},kbno=async f=>{await assert.rejects(f);kbbChecks++};
 const kbbRead=token=>readIdentifiedFundSheetEmulator({auth,db,idToken:token,request:{...scope,month:fundMonth,fundId:'savingsGrowth'}});
 const kbbId=(token,action,expectedRevision,proposal=null)=>commitFundIdentifierEmulator({auth,db,idToken:token,request:{...scope,staffId:'teacher1',kind:'savingsGrowth',action,expectedRevision,proposal}});
 const beforeKbb=await kbbRead(maker);kbok(beforeKbb.report.missingIdentifierCount===1);kbok(beforeKbb.report.employeePaisa===30000);kbok(beforeKbb.report.employerPaisa===0);
 await kbbId(maker,'draft',0,{number:'001KBB0001',evidenceReference:'Synthetic KBB membership evidence'});await kbbId(maker,'submit',1);await kbno(()=>kbbId(maker,'approve',2));await kbbId(head,'approve',2);
 const actualKbb=await kbbRead(maker);kbok(actualKbb.report.identifierCount===1);kbok(actualKbb.report.rows[0][3]==='001KBB0001');kbok(actualKbb.report.totalPaisa===30000);
 const kbbConsent=[{memberId:'001KBB0001',consentedPaisa:30000,reference:'Synthetic employee consent',membershipStatus:'existing',transferReference:''}];
 const kbbArgs={report:actualKbb.report,month:fundMonth,officeCode:'0012',consents:kbbConsent};
 const kbbEntryReview=savingsGrowthFatwariReview(kbbArgs);kbok(kbbEntryReview.stage==='entry-review');kbok(kbbEntryReview.totalPaisa===30000);kbok(kbbEntryReview.rows[0][0]==='001KBB0001');kbok(kbbEntryReview.uploadReady===false);
 const kbbDeposit={entryNumber:'000123',depositDate:late.depositDate,voucherReference:late.receiptReference,confirmedPaisa:late.confirmedPaisa,transferMethod:'SUTRA'};
 const kbbDepositReview=savingsGrowthFatwariReview({...kbbArgs,deposit:kbbDeposit});kbok(kbbDepositReview.stage==='deposit-review');kbok(kbbDepositReview.totalPaisa===30000);kbok(kbbDepositReview.metadata.some(m=>m.includes('000123')));kbok(kbbDepositReview.metadata.some(m=>m.includes(late.receiptReference)));kbok(kbbDepositReview.deadlineVerified===false);kbok(kbbDepositReview.paymentAuthorized===false);
 assert.throws(()=>savingsGrowthFatwariReview({...kbbArgs,consents:[{...kbbConsent[0],consentedPaisa:29999}]}));kbbChecks++;
 assert.throws(()=>savingsGrowthFatwariReview({...kbbArgs,deposit:{...kbbDeposit,confirmedPaisa:29999}}));kbbChecks++;
 const kbbXlsx=excelWorkbook(kbbDepositReview.headers,kbbDepositReview.rows,{sheetName:kbbDepositReview.sheetName});kbok(Buffer.from(await kbbXlsx.arrayBuffer()).subarray(0,2).toString()==='PK');
 await kbno(()=>kbbRead(audit));await kbno(()=>kbbRead(outsider));assert.deepEqual(await get(p.year),chart);kbbChecks++;
 console.log('PASS '+kbbChecks+' authenticated KBB register and approved member to entry/deposit review assertions');
 // Separate month and fund: voluntary CIT pension is not government pension.
 let citChecks=0;const ctok=x=>{assert.ok(x);citChecks++},ctno=async f=>{await assert.rejects(f);citChecks++};
 const citMonth='2083-07',citRule=(componentId,amountPaisa)=>({componentId,method:'fixed',amountPaisa,reference:'Synthetic approved voluntary contribution',prorate:false,month:citMonth});
 const citSource={...input,month:citMonth,reference:'cit-teacher-month',adjustments:[citRule('citPensionEmployee',50000),citRule('citPensionEmployer',25000)],funding:[{id:'grant',type:'federal',reference:'Synthetic grant',amountPaisa:5791980}]};
 const citEcd={...secondInput,month:citMonth,reference:'cit-ecd-month'};
 const citRead=token=>readIdentifiedFundSheetEmulator({auth,db,idToken:token,request:{...scope,month:citMonth,fundId:'citPension'}});
 for(const [recordId,source] of [['cit-teacher-month',citSource],['cit-ecd-month',citEcd]]){
  const run=(token,action,expectedRevision)=>commitAuxiliaryEmulator({auth,db,idToken:token,request:{...scope,module:'payroll',recordId,action,expectedRevision,...(action==='create'?{source}:{})}});
  await run(maker,'create',0);await run(maker,'submit',1);await run(head,'approve',2);
  if(recordId==='cit-teacher-month')await ctno(()=>citRead(maker));
 }
 const beforeCit=await citRead(maker);ctok(beforeCit.report.missingIdentifierCount===1);ctok(beforeCit.report.employeePaisa===50000);ctok(beforeCit.report.employerPaisa===25000);
 const citId=(token,action,expectedRevision,proposal=null)=>commitFundIdentifierEmulator({auth,db,idToken:token,request:{...scope,staffId:'teacher1',kind:'citPension',action,expectedRevision,proposal}});
 await citId(maker,'draft',0,{number:'000901',evidenceReference:'Synthetic voluntary pension membership'});await citId(maker,'submit',1);await ctno(()=>citId(maker,'approve',2));await citId(head,'approve',2);
 const actualCit=await citRead(maker);ctok(actualCit.report.identifierCount===1);ctok(actualCit.report.rows[0][3]==='000901');ctok(actualCit.report.totalPaisa===75000);
 const govtPension=await readIdentifiedFundSheetEmulator({auth,db,idToken:maker,request:{...scope,month:citMonth,fundId:'pension'}});ctok(govtPension.report.participantCount===0);
 const citDetails=[{memberId:'000901',frequency:'quarterly',fromMonth:citMonth,toMonth:'2083-09',consentedPaisa:50000,consentReference:'Synthetic consent',employerAuthorization:'Synthetic institution approval'}];
 const citArgs={report:actualCit.report,month:citMonth,details:citDetails},citEntry=citizenPensionContributionReview(citArgs);
 ctok(citEntry.stage==='entry-review');ctok(citEntry.totalPaisa===75000);ctok(citEntry.rows[0][0]==='000901');ctok(citEntry.rows[0][7]===750);
 const citDeposit={depositDate:'2083-08-01',confirmedPaisa:75000,reference:'Synthetic pension receipt'};
 const citReview=citizenPensionContributionReview({...citArgs,deposit:citDeposit});ctok(citReview.stage==='deposit-review');ctok(citReview.uploadReady===false);ctok(citReview.statutoryRatesVerified===false);
 assert.throws(()=>citizenPensionContributionReview({...citArgs,details:[{...citDetails[0],employerAuthorization:''}]}));citChecks++;
 assert.throws(()=>citizenPensionContributionReview({...citArgs,deposit:{...citDeposit,confirmedPaisa:74999}}));citChecks++;
 const citXlsx=excelWorkbook(citReview.headers,citReview.rows,{sheetName:citReview.sheetName});ctok(Buffer.from(await citXlsx.arrayBuffer()).subarray(0,2).toString()==='PK');
 await ctno(()=>citRead(audit));await ctno(()=>citRead(outsider));assert.deepEqual(await get(p.year),chart);citChecks++;
 console.log('PASS '+citChecks+' authenticated CIT pension register, approved member, separate government pension and review assertions');
 // Exercise the sixth identifier kind explicitly; previous fixture had five.
 const backupPan=(token,action,expectedRevision,proposal=null)=>commitFundIdentifierEmulator({auth,db,idToken:token,request:{...scope,staffId:'teacher1',kind:'tax',action,expectedRevision,proposal}});
 await backupPan(maker,'draft',0,{number:'012345678',evidenceReference:'Synthetic PAN membership evidence'});
 await backupPan(maker,'submit',1);await backupPan(head,'approve',2);
 let memberBackupChecks=0;const mbk=x=>{assert.ok(x);memberBackupChecks++},mbn=fn=>{assert.throws(fn);memberBackupChecks++};
 const memberBackupDocs=new Map();
 for(const name of ['fund_identifiers','fund_identifier_audit','fund_identifier_refs']){
  const snap=await db.collection(policyPath+'/'+name).get();
  for(const d of snap.docs)memberBackupDocs.set(policyPath+'/'+name+'/'+d.id,d.data());
 }
 const memberBackupArgs={...scope,config:await get(policyPath),documents:memberBackupDocs};
 const memberBackupBefore=structuredClone(memberBackupArgs),memberBackupReview=validateFundIdentifierBackup(memberBackupArgs);
 mbk(memberBackupReview.approvedCount===6);mbk(memberBackupReview.recordCount===6);mbk(memberBackupReview.auditCount===18);mbk(memberBackupReview.documentCount===30);mbk([...memberBackupDocs.values()].some(r=>r.kind==='tax'&&r.number==='012345678'&&r.status==='approved'));mbk(memberBackupReview.uniqueApprovedIndexReconciled===true);mbk(memberBackupReview.actualRestoreVerified===false&&memberBackupReview.externalMembershipVerified===false);
 const memberRecordPath=[...memberBackupDocs.keys()].find(k=>k.includes('/fund_identifiers/')&&memberBackupDocs.get(k).kind==='citPension');
 const memberAuditPath=[...memberBackupDocs.keys()].find(k=>k.includes('/fund_identifier_audit/')&&memberBackupDocs.get(k).kind==='citPension'&&memberBackupDocs.get(k).action==='approve');
 const memberIndexPath=[...memberBackupDocs.keys()].find(k=>k.includes('/fund_identifier_refs/')&&memberBackupDocs.get(k).kind==='citPension');
 mbk(memberBackupDocs.get(memberRecordPath).number==='000901');
 const corruptMemberBackup=fn=>{const a=structuredClone(memberBackupArgs);fn(a);return a;};
 mbn(()=>validateFundIdentifierBackup(corruptMemberBackup(a=>a.documents.get(memberRecordPath).number='000902')));
 mbn(()=>validateFundIdentifierBackup(corruptMemberBackup(a=>a.documents.delete(memberAuditPath))));
 mbn(()=>validateFundIdentifierBackup(corruptMemberBackup(a=>a.documents.get(memberAuditPath).actorUid=a.documents.get(memberRecordPath).createdBy)));
 mbn(()=>validateFundIdentifierBackup(corruptMemberBackup(a=>a.documents.delete(memberIndexPath))));
 mbn(()=>validateFundIdentifierBackup(corruptMemberBackup(a=>a.documents.get(memberIndexPath).schoolId='000000052')));
 mbn(()=>validateFundIdentifierBackup(corruptMemberBackup(a=>a.documents.set(policyPath+'/unknown/doc',{...scope}))));
 assert.deepEqual(memberBackupArgs,memberBackupBefore);memberBackupChecks++;
 console.log('PASS '+memberBackupChecks+' authenticated synthetic member identifier backup and unique index assertions');
 // Enumerate actual direct payroll collections in this isolated emulator.
 // Do not silently filter unknown collections out of the combined snapshot.
 let combinedPayrollChecks=0;const cpok=x=>{assert.ok(x);combinedPayrollChecks++},cpno=fn=>{assert.throws(fn);combinedPayrollChecks++};
 const combinedPayrollDocs=new Map([[policyPath,await get(policyPath)]]);
 for(const collection of await db.doc(policyPath).listCollections()){
  cpok(PAYROLL_BACKUP_COLLECTIONS.includes(collection.id));
  for(const d of (await collection.get()).docs){
   cpok((await d.ref.listCollections()).length===0);
   combinedPayrollDocs.set(d.ref.path,d.data());
  }
 }
 const combinedPayrollArgs={...scope,documents:combinedPayrollDocs},combinedPayrollBefore=structuredClone(combinedPayrollDocs);
 const combinedPayrollReview=validateCombinedPayrollBackup(combinedPayrollArgs);
 cpok(combinedPayrollReview.auditCount===combinedPayrollDocs.get(policyPath).revision);
 cpok(combinedPayrollReview.documentCount===combinedPayrollDocs.size);
 cpok(combinedPayrollReview.reviews.members.approvedCount===6);
 cpok(combinedPayrollReview.reviews.profiles.approvedCount===2);
 cpok(combinedPayrollReview.reviews.bank.approvedCount===3);
 cpok(combinedPayrollReview.allSuppliedDocumentsReconciled===true&&combinedPayrollReview.actualRestoreVerified===false);
 const combinedKey=payrollBackupRandomBytes(32).toString('hex'),combinedEnvelope=sealCombinedPayrollBackup({...combinedPayrollArgs,privateKey:combinedKey});
 const combinedTarget=new Map([[other.year,{marker:'untouched'}]]),combinedRestoreArgs={...scope,envelope:combinedEnvelope,privateKey:combinedKey,targetDocuments:combinedTarget};
 const combinedReview=previewEncryptedCombinedPayrollRestore(combinedRestoreArgs);
 cpok(combinedReview.encryptedEnvelopeVerified===true&&combinedReview.documentCount===combinedPayrollReview.documentCount&&combinedReview.fullProductionBackupVerified===false);
 cpok(!combinedEnvelope.includes('012345678')&&!combinedEnvelope.includes('00001234')&&!combinedEnvelope.includes(combinedKey));
 const corruptCombined=fn=>{const documents=structuredClone(combinedPayrollDocs);fn(documents);return {...scope,documents};};
 cpno(()=>validateCombinedPayrollBackup(corruptCombined(d=>d.get(policyPath).revision++)));
 cpno(()=>validateCombinedPayrollBackup(corruptCombined(d=>d.delete(memberRecordPath))));
 cpno(()=>validateCombinedPayrollBackup(corruptCombined(d=>d.set(policyPath+'/unexpected/doc',{...scope}))));
 cpno(()=>previewEncryptedCombinedPayrollRestore({...combinedRestoreArgs,targetDocuments:combinedPayrollDocs}));
 cpno(()=>previewEncryptedCombinedPayrollRestore({...combinedRestoreArgs,schoolId:'000000052'}));
 cpno(()=>previewEncryptedPayrollCoreRestore(combinedRestoreArgs));
 cpno(()=>previewEncryptedCombinedPayrollRestore({...combinedRestoreArgs,privateKey:payrollBackupRandomBytes(32).toString('hex')}));
 const alteredCombined=JSON.parse(combinedEnvelope),combinedTag=Buffer.from(alteredCombined.tag,'base64');combinedTag[0]^=1;alteredCombined.tag=combinedTag.toString('base64');
 cpno(()=>previewEncryptedCombinedPayrollRestore({...combinedRestoreArgs,envelope:JSON.stringify(alteredCombined)}));
 assert.deepEqual(combinedPayrollDocs,combinedPayrollBefore);combinedPayrollChecks++;
 cpok(combinedTarget.size===1&&combinedTarget.get(other.year).marker==='untouched');
 console.log('PASS '+combinedPayrollChecks+' combined payroll subtree enumeration, revision reconciliation and encrypted restore preview assertions');
 // Same-school, same-year inventory through the existing authenticated adapter.
 // Core-only snapshot deliberately excludes the separately named posting and
 // private receipt collections; they are not certified by this review.
 const unifiedStockPath=p.year+'/auxiliary/inventory';
 await put(unifiedStockPath,{...scope,module:'inventory',mode:'auxiliary-sandbox-v1',asOf,items:[item],custodians:[custodian]});
 const unifiedStockSource={...scope,id:'year-stock1',kind:'purchase',quantity:10,date:'2083-04-02',itemId:'desk',reference:'year-stock1',description:'Synthetic stock',purchasePaisa:100000};
 for(const [action,expectedRevision,token] of [['create',0,maker],['submit',1,maker],['approve',2,head]]){
  await commitAuxiliaryEmulator({auth,db,idToken:token,request:{...scope,module:'inventory',recordId:unifiedStockSource.id,action,expectedRevision,...(action==='create'?{source:unifiedStockSource}:{})}});
 }
 let unifiedBackupChecks=0;const ubok=x=>{assert.ok(x);unifiedBackupChecks++},ubno=fn=>{assert.throws(fn);unifiedBackupChecks++};
 const unifiedDocs=new Map([...combinedPayrollDocs,[p.year,await get(p.year)],[unifiedStockPath,await get(unifiedStockPath)]]);
 for(const root of [p.records,p.references,p.audit,p.year+'/subledgers',unifiedStockPath+'/records',unifiedStockPath+'/registers',unifiedStockPath+'/audit']){
  for(const d of (await db.collection(root).get()).docs)unifiedDocs.set(d.ref.path,d.data());
 }
 const unifiedArgs={...scope,documents:unifiedDocs},unifiedBefore=structuredClone(unifiedDocs),unifiedReview=validateUnifiedYearCoreBackup(unifiedArgs);
 ubok(unifiedReview.documentCount===unifiedDocs.size);ubok(unifiedReview.reviews.ledger.recordCount>=201);ubok(unifiedReview.reviews.inventory.approvedCount===1);
 ubok(unifiedReview.reviews.payroll.reviews.members.approvedCount===6);ubok(unifiedReview.allSuppliedCoreDocumentsReconciled===true&&unifiedReview.privateReceiptsIncluded===false&&unifiedReview.postingOverlayIncluded===false);
 const unifiedKey=payrollBackupRandomBytes(32).toString('hex'),unifiedEnvelope=sealUnifiedYearCoreBackup({...unifiedArgs,privateKey:unifiedKey});
 const unifiedTarget=new Map([[other.year,{marker:'untouched'}]]),unifiedRestoreArgs={...scope,envelope:unifiedEnvelope,privateKey:unifiedKey,targetDocuments:unifiedTarget};
 const unifiedRestored=previewEncryptedUnifiedYearCoreRestore(unifiedRestoreArgs);
 ubok(unifiedRestored.encryptedEnvelopeVerified===true&&unifiedRestored.documentCount===unifiedDocs.size&&unifiedRestored.actualRestoreVerified===false);
 const corruptUnified=fn=>{const documents=structuredClone(unifiedDocs);fn(documents);return {...scope,documents};};
 ubno(()=>validateUnifiedYearCoreBackup(corruptUnified(d=>d.delete(unifiedStockPath))));
 ubno(()=>validateUnifiedYearCoreBackup(corruptUnified(d=>d.delete(policyPath))));
 ubno(()=>validateUnifiedYearCoreBackup(corruptUnified(d=>d.set(p.year+'/private_operator_receipts/excluded',{...scope}))));
 ubno(()=>validateUnifiedYearCoreBackup(corruptUnified(d=>d.set(p.year+'/payroll_posting_rehearsal/state',{...scope}))));
 ubno(()=>previewEncryptedUnifiedYearCoreRestore({...unifiedRestoreArgs,targetDocuments:new Map([[p.year+'/private_operator_receipts/existing',{}]])}));
 ubno(()=>previewEncryptedUnifiedYearCoreRestore({...unifiedRestoreArgs,schoolId:'000000052'}));
 ubno(()=>previewEncryptedCombinedPayrollRestore(unifiedRestoreArgs));
 assert.deepEqual(unifiedDocs,unifiedBefore);unifiedBackupChecks++;
 ubok(unifiedTarget.size===1&&unifiedTarget.get(other.year).marker==='untouched');
 console.log('PASS '+unifiedBackupChecks+' unified synthetic accounting year core, same-scope inventory/payroll and encrypted restore preview assertions');
 let postingBackupChecks=0;const prbok=x=>{assert.ok(x);postingBackupChecks++},prbno=fn=>{assert.throws(fn);postingBackupChecks++};
 const privatePostingDocs=new Map([[statePath,await get(statePath)]]);
 for(const root of [receipts,p.year+'/private_operator_receipts']){
  for(const d of (await db.collection(root).get()).docs)privatePostingDocs.set(d.ref.path,d.data());
 }
 const privatePostingArgs={...scope,coreDocuments:unifiedDocs,documents:privatePostingDocs,mapping:mapRows},privatePostingBefore=structuredClone(privatePostingArgs);
 const privatePostingReview=validatePrivatePostingBackup(privatePostingArgs);
 prbok(privatePostingReview.documentCount===5);prbok(privatePostingReview.ordinaryReceiptCount===1);prbok(privatePostingReview.payrollReceiptCount===3);
 prbok(privatePostingReview.overlayReplayed===true&&privatePostingReview.totals.expensePaisa===15233960&&privatePostingReview.totals.outstandingPaisa===0);
 prbok(privatePostingReview.approvalMacVerified===false&&privatePostingReview.actualRestoreVerified===false);
 const corruptPostingBackup=fn=>{const a=structuredClone(privatePostingArgs);fn(a);return a;};
 prbno(()=>validatePrivatePostingBackup(corruptPostingBackup(a=>a.documents.delete(receipts+'/r2'))));
 prbno(()=>validatePrivatePostingBackup(corruptPostingBackup(a=>a.documents.get(receipts+'/r3').addedVoucherIds=a.documents.get(receipts+'/r2').addedVoucherIds)));
 prbno(()=>validatePrivatePostingBackup(corruptPostingBackup(a=>a.documents.get(receipts+'/r1').approverUid=a.documents.get(receipts+'/r1').makerUid)));
 prbno(()=>validatePrivatePostingBackup(corruptPostingBackup(a=>a.documents.get(statePath).totals.expensePaisa++)));
 prbno(()=>validatePrivatePostingBackup(corruptPostingBackup(a=>a.mapping=a.mapping.slice(0,-1))));
 const ordinaryReceiptPath=[...privatePostingDocs.keys()].find(k=>k.startsWith(p.year+'/private_operator_receipts/'));
 // Recheck receipt MACs against independently retained ORIGINAL synthetic
 // requests. These keys/requests are fixture-only, never backup exports.
 // A MAC proves integrity under its key, not identity or legal signature.
 const {createHmac:receiptHmac,timingSafeEqual:receiptEqual}=await import('node:crypto');
 const canonicalProof=v=>Array.isArray(v)?v.map(canonicalProof):v!==null&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonicalProof(v[k])])):v;
 const equalMac=(a,b)=>typeof a==='string'&&typeof b==='string'&&/^[a-f0-9]{64}$/.test(a)&&/^[a-f0-9]{64}$/.test(b)&&receiptEqual(Buffer.from(a,'hex'),Buffer.from(b,'hex'));
 function checkOriginalProof(receipt,review,key,expected){
  assert.ok(receipt&&review?.request&&/^[a-f0-9]{64}$/.test(key));
  const req=review.request,secret=Buffer.from(key,'hex');
  let digest;
  try{digest=receiptHmac('sha256',secret).update(JSON.stringify(canonicalProof(req))).digest('hex');}
  finally{secret.fill(0);}
  assert.ok(equalMac(digest,review.approvalDigest)&&equalMac(digest,receipt.approvalDigest));
  assert.equal(receipt.schoolId,schoolId);assert.equal(receipt.fiscalYear,fiscalYear);
  assert.equal(receipt.reviewedCommit,req.reviewedCommit);
  assert.ok(req.syntheticOnly&&receipt.syntheticOnly&&!receipt.postingAuthorized);
  assert.ok(Date.parse(receipt.at)>=Date.parse(req.issuedAt)&&Date.parse(receipt.at)<Date.parse(req.expiresAt));
  for(const [k,v] of Object.entries(expected))assert.deepEqual(receipt[k],v);
 }
 const ordinaryProof=[reviewed,reviewed2][compete.findIndex(r=>r.status==='fulfilled')];
 const firstProof=[firstReview,competingReview][simultaneous.findIndex(r=>r.status==='fulfilled')];
 const proofs=[
  [ordinaryReceiptPath,ordinaryProof,opArgs.privateKey,{recordId:opId,previousRevision:2,recordRevision:3}],
  ...[firstProof,mayReview,lateReview].map((review,i)=>[receipts+'/r'+(i+1),review,postArgs.privateKey,{month:review.request.month,revision:review.request.expectedRevision+1,makerUid:review.request.makerUid,approverUid:'bounded-head'}])
 ];
 let macChecks=0;
 for(const [path,review,key,expected] of proofs){
  const receipt=privatePostingDocs.get(path);
  checkOriginalProof(receipt,review,key,expected);macChecks++;
  assert.throws(()=>checkOriginalProof({...receipt,approvalDigest:(receipt.approvalDigest[0]==='0'?'1':'0')+receipt.approvalDigest.slice(1)},review,key,expected));macChecks++;
  assert.throws(()=>checkOriginalProof(receipt,review,'ef'.repeat(32),expected));macChecks++;
  assert.throws(()=>checkOriginalProof(receipt,{...review,request:{...review.request,reviewedCommit:'f'.repeat(40)}},key,expected));macChecks++;
 }
 console.log('PASS '+macChecks+' independently retained synthetic request MAC and receipt checks; production approval identity remains unverified');
 prbno(()=>validatePrivatePostingBackup(corruptPostingBackup(a=>a.documents.get(ordinaryReceiptPath).yearRevision++)));
 prbno(()=>validatePrivatePostingBackup(corruptPostingBackup(a=>a.documents.get(ordinaryReceiptPath).schoolId='000000052')));
 prbno(()=>validatePrivatePostingBackup(corruptPostingBackup(a=>a.documents.set(p.year+'/unknown/doc',{...scope,syntheticOnly:true,postingAuthorized:false}))));
 assert.deepEqual(privatePostingArgs,privatePostingBefore);postingBackupChecks++;
 console.log('PASS '+postingBackupChecks+' private posting receipt, payroll overlay replay and corrupted backup assertions');
 // Enumerate the complete year subtree in this isolated synthetic fixture,
 // including private receipts. Assert there is no omitted collection.
 let yearPostingChecks=0;const ypok=x=>{assert.ok(x);yearPostingChecks++},ypno=fn=>{assert.throws(fn);yearPostingChecks++};
 const fullYearDocs=new Map([...unifiedDocs,...privatePostingDocs]);
 const discoveredYearDocs=new Map();
 async function collectYearTree(ref){
  const doc=await ref.get();if(doc.exists)discoveredYearDocs.set(ref.path,doc.data());
  for(const col of await ref.listCollections()){
   for(const child of await col.listDocuments())await collectYearTree(child);
  }
 }
 await collectYearTree(db.doc(p.year));
 assert.deepEqual(discoveredYearDocs,fullYearDocs);yearPostingChecks++;
 const yearPostingArgs={...scope,documents:fullYearDocs,mapping:mapRows},yearPostingBefore=structuredClone(yearPostingArgs);
 const yearPostingReview=validateYearPostingBackup(yearPostingArgs);
 ypok(yearPostingReview.documentCount===fullYearDocs.size);ypok(yearPostingReview.privateDocumentCount===5);ypok(yearPostingReview.payrollReceiptCount===3);ypok(yearPostingReview.ordinaryReceiptCount===1);
 ypok(yearPostingReview.allSuppliedYearDocumentsReconciled===true&&yearPostingReview.approvalMacVerified===false&&yearPostingReview.actualRestoreVerified===false);
 const yearPostingKey=payrollBackupRandomBytes(32).toString('hex'),yearPostingEnvelope=sealYearPostingBackup({...yearPostingArgs,privateKey:yearPostingKey});
 const yearPostingTarget=new Map([[other.year,{marker:'untouched'}]]),yearPostingRestoreArgs={...scope,envelope:yearPostingEnvelope,privateKey:yearPostingKey,targetDocuments:yearPostingTarget};
 const yearPostingRestored=previewEncryptedYearPostingRestore(yearPostingRestoreArgs);
 ypok(yearPostingRestored.encryptedEnvelopeVerified===true&&yearPostingRestored.documentCount===fullYearDocs.size&&yearPostingRestored.totals.expensePaisa===15233960);
 ypok(!yearPostingEnvelope.includes('012345678')&&!yearPostingEnvelope.includes('00001234')&&!yearPostingEnvelope.includes(yearPostingKey));
 ypno(()=>previewEncryptedYearPostingRestore({...yearPostingRestoreArgs,targetDocuments:fullYearDocs}));
 ypno(()=>previewEncryptedYearPostingRestore({...yearPostingRestoreArgs,schoolId:'000000052'}));
 ypno(()=>previewEncryptedUnifiedYearCoreRestore(yearPostingRestoreArgs));
 ypno(()=>previewEncryptedYearPostingRestore({...yearPostingRestoreArgs,privateKey:payrollBackupRandomBytes(32).toString('hex')}));
 const changedYearEnvelope=JSON.parse(yearPostingEnvelope),changedYearTag=Buffer.from(changedYearEnvelope.tag,'base64');changedYearTag[0]^=1;changedYearEnvelope.tag=changedYearTag.toString('base64');
 ypno(()=>previewEncryptedYearPostingRestore({...yearPostingRestoreArgs,envelope:JSON.stringify(changedYearEnvelope)}));
 ypno(()=>sealYearPostingBackup({...yearPostingArgs,privateKey:yearPostingKey,mapping:mapRows.slice(0,-1)}));
 assert.deepEqual(yearPostingArgs,yearPostingBefore);yearPostingChecks++;
 ypok(yearPostingTarget.size===1&&yearPostingTarget.get(other.year).marker==='untouched');
 console.log('PASS '+yearPostingChecks+' complete supplied synthetic year tree, private posting receipts and encrypted restore preview assertions');

 // Independent recovery drill in a separate demo project. This is test-only
 // and deliberately does not expose a production restore API.
 const {createDecipheriv}=await import('node:crypto');
 const restoreProject='demo-smss-v47-accounting-restore';
 assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8081');
 assert.equal(projectId,'demo-smss-v47-accounting');
 const restoreApp=initializeApp({projectId:restoreProject},'isolated-year-restore');
 const restoreDb=getFirestore(restoreApp);
 try{
  const restoredTree=new Map();
  async function scanRestore(ref){
   const snap=await ref.get();if(snap.exists)restoredTree.set(ref.path,snap.data());
   for(const col of await ref.listCollections())for(const child of await col.listDocuments())await scanRestore(child);
  }
  await scanRestore(restoreDb.doc(p.year));
  assert.equal(restoredTree.size,0);
  const verifiedPreview=previewEncryptedYearPostingRestore({...yearPostingRestoreArgs,targetDocuments:restoredTree});
  assert.equal(verifiedPreview.executionAllowed,false);
  const envelope=JSON.parse(yearPostingEnvelope);
  const restoreKey=Buffer.from(yearPostingKey,'hex');
  let clear,first,last;
  try{
   const decipher=createDecipheriv('aes-256-gcm',restoreKey,Buffer.from(envelope.iv,'base64'));
   decipher.setAAD(Buffer.from(JSON.stringify([envelope.format,schoolId,fiscalYear,'synthetic-only','AES-256-GCM'])));
   decipher.setAuthTag(Buffer.from(envelope.tag,'base64'));
   first=decipher.update(Buffer.from(envelope.ciphertext,'base64'));last=decipher.final();
   clear=Buffer.concat([first,last]);
   const decoded=JSON.parse(clear.toString('utf8'));
   assert.equal(decoded.schoolId,schoolId);assert.equal(decoded.fiscalYear,fiscalYear);
   assert.equal(decoded.syntheticOnly,true);
   const recovered=new Map(decoded.documents);
   assert.equal(recovered.size,decoded.documents.length);
   assert.deepEqual(recovered,fullYearDocs);
   assert.deepEqual(decoded.mapping,mapRows);
   const recoveredReview=validateYearPostingBackup({...scope,documents:recovered,mapping:decoded.mapping});
   assert.deepEqual(recoveredReview.totals,yearPostingReview.totals);
   // create() is deliberately used instead of set(): it cannot overwrite.
   // This is a disposable recovery drill, not a cross-batch atomic restore.
   await restoreDb.doc(other.year).create({marker:'isolated-untouched'});
   const entries=[...recovered];
   for(let i=0;i<entries.length;i+=200){
    const batch=restoreDb.batch();
    for(const [path,data] of entries.slice(i,i+200)){
     assert.ok(path===p.year||path.startsWith(p.year+'/'));
     batch.create(restoreDb.doc(path),data);
    }
    await batch.commit();
   }
   await scanRestore(restoreDb.doc(p.year));
   assert.deepEqual(restoredTree,fullYearDocs);
   const persistedReview=validateYearPostingBackup({...scope,documents:restoredTree,mapping:decoded.mapping});
   assert.deepEqual(persistedReview,yearPostingReview);
   assert.throws(()=>previewEncryptedYearPostingRestore({...yearPostingRestoreArgs,targetDocuments:restoredTree}));
   const duplicate=restoreDb.batch();duplicate.create(restoreDb.doc(p.year),{marker:'must-not-overwrite'});
   await assert.rejects(()=>duplicate.commit());
   assert.deepEqual((await restoreDb.doc(p.year).get()).data(),fullYearDocs.get(p.year));
   assert.deepEqual((await restoreDb.doc(other.year).get()).data(),{marker:'isolated-untouched'});
   assert.deepEqual((await db.doc(other.year).get()).data(),{marker:'untouched'});
   discoveredYearDocs.clear();await collectYearTree(db.doc(p.year));
   assert.deepEqual(discoveredYearDocs,fullYearDocs);
   console.log('PASS isolated synthetic encrypted backup recovery drill: '+restoredTree.size+' documents, receipt reconciliation, duplicate refusal, source and other-school preservation');
  }finally{restoreKey.fill(0);clear?.fill(0);first?.fill(0);last?.fill(0);}
 }finally{await restoreDb.terminate();await deleteApp(restoreApp);}























 {
 // Independent third synthetic school: intake rehearsal does not alter the
 // already verified original backup tree or other school's sentinel.
 const {rehearseApprovedIntakeEmulator}=await import('./finance-intake-approval-emulator.mjs');
 const {Timestamp}=requireV47('firebase-admin/firestore');
 const intakeSchool='000000053',intakeScope={schoolId:intakeSchool,fiscalYear},ip=financeStoragePaths(intakeSchool,fiscalYear);
 await put(ip.school,{id:intakeSchool,active:true});
 await put(ip.year,initializeBoundedYear({...intakeScope,asOf,accounts:accounts.map(a=>({...a,schoolId:intakeSchool})),budgets:budgets.map(b=>({...b,schoolId:intakeSchool}))}));
 for(const [uid,role] of [['bounded-maker','accountant'],['bounded-head','approver']])await put(ip.grants+'/'+uid,{schoolId:intakeSchool,uid,role,active:true});
 const pid='a'.repeat(32),dupId='b'.repeat(32),rejectId='c'.repeat(32);
 const proposalPath=id=>ip.school+'/accounting_intake/'+id,decisionPath=id=>ip.school+'/accounting_intake_decisions/'+id;
 const seedIntake=async(id,decision='approve')=>{
  const common={...intakeScope,packetId:id,makerUid:'bounded-maker',approverUid:'bounded-head'},at=Timestamp.now();
  await put(proposalPath(id),{...common,schema:'ordinary-intake-candidate-v1',createdAt:at,source:{kind:'income',amountPaisa:12345,date:'2083-04-01',reference:'INTAKE-SYNTHETIC-1',description:'Synthetic intake',cashAccountId:'bank',otherAccountId:'grant'}});
  await put(decisionPath(id),{...common,decision,createdAt:at});
 };
 await seedIntake(pid);await seedIntake(dupId);await seedIntake(rejectId,'reject');
 const cap=id=>({...capacityEvidence,usage:{...capacityEvidence.usage,observedAt:new Date().toISOString()},workloads:[{schoolId:intakeSchool,operationId:'intake-'+id,count:1,maxAttempts:5,unitCost:capVector(30,7,0,8388608),measurementReference:'Synthetic intake allowance'}]});
 const intakeRun=(id=pid,revision=0,token=head,overrides={})=>rehearseApprovedIntakeEmulator({auth,db,idToken:token,request:{...intakeScope,packetId:id,expectedYearRevision:revision},capacityEvidence:cap(id),...overrides});
 let ic=0;const ino=async f=>{await assert.rejects(f);ic++},iok=v=>{assert.ok(v);ic++};
 await ino(()=>intakeRun(pid,0,maker));await ino(()=>intakeRun(pid,0,outsider));await ino(()=>intakeRun(rejectId));await ino(()=>intakeRun(pid,0,head,{capacityEvidence:null}));
 await put(ip.grants+'/bounded-maker',{schoolId:intakeSchool,uid:'bounded-maker',role:'accountant',active:false});
 await ino(()=>intakeRun());await put(ip.grants+'/bounded-maker',{schoolId:intakeSchool,uid:'bounded-maker',role:'accountant',active:true});
 iok((await get(ip.year)).revision===0);
 const outcomes=await Promise.allSettled([intakeRun(),intakeRun()]);
 iok(outcomes.filter(x=>x.status==='fulfilled').length===1);
 const result=outcomes.find(x=>x.status==='fulfilled').value;
 iok(result.postflightVerified&&result.capacityReviewed&&!result.postingAuthorized&&!result.executionAllowed);
 const savedIntakeYear=await get(ip.year);
 iok(savedIntakeYear.revision===3&&savedIntakeYear.approvedCount===1&&savedIntakeYear.recordCount===1);
 iok(savedIntakeYear.totals.find(x=>x.accountId==='grant').creditPaisa===12345);
 iok((await db.collection(ip.audit).get()).size===3);
 iok((await db.collection(ip.records).get()).size===1);
 iok((await db.collection(ip.year+'/intake_rehearsal_receipts').get()).size===1);
 await ino(()=>intakeRun(pid,3));await ino(()=>intakeRun(dupId,3));await ino(()=>intakeRun(rejectId,3));
 assert.deepEqual(await get(ip.year),savedIntakeYear);ic++;
 iok((await get(other.year)).marker==='untouched');
 discoveredYearDocs.clear();await collectYearTree(db.doc(p.year));assert.deepEqual(discoveredYearDocs,fullYearDocs);ic++;
 console.log('PASS '+ic+' private intake atomic receipt, duplicate reference and replay rejection, and school isolation assertions');
 // Capture both the ordinary ledger and the school-level proposal/decision
 // collections, including approved-unposted and rejected proposals. The demo
 // fixture is quiescent; this does not establish production snapshot consistency.
 const {validateIntakeLedgerBackup}=await import('./finance-intake-backup-preview.mjs');
 const {sealIntakeLedgerBackup,previewEncryptedIntakeLedgerRestore}=await import('./finance-encrypted-backup-preview.mjs');
 const normalize=(path,data)=>{
  if(path.startsWith(ip.school+'/accounting_intake/')||path.startsWith(ip.school+'/accounting_intake_decisions/')){
   const t=data.createdAt;
   assert.ok(t instanceof Timestamp);
   return {...data,createdAt:{seconds:t.seconds,nanoseconds:t.nanoseconds}};
  }
  return data;
 };
 async function captureIntakeTree(database){
  const captured=new Map();
  async function visit(ref){
   const snap=await ref.get();if(snap.exists)captured.set(ref.path,normalize(ref.path,snap.data()));
   for(const col of await ref.listCollections())for(const child of await col.listDocuments())await visit(child);
  }
  await visit(database.doc(ip.year));
  for(const name of ['accounting_intake','accounting_intake_decisions'])for(const ref of await database.collection(ip.school+'/'+name).listDocuments())await visit(ref);
  return captured;
 }
 const captured=await captureIntakeTree(db),review=validateIntakeLedgerBackup({...intakeScope,documents:captured});
 assert.equal(review.proposalCount,3);assert.equal(review.decisionCount,3);assert.equal(review.receiptCount,1);
 assert.equal(review.approvedNotPostedCount,1);assert.equal(review.summary.incomePaisa,12345);
 const keyBytes=payrollBackupRandomBytes(32),key=keyBytes.toString('hex');
 const restoreApp=initializeApp({projectId:'demo-smss-v47-accounting-restore'},'isolated-intake-restore'),restoreDb=getFirestore(restoreApp);
 let clear,first,last;
 try{
  const encrypted=sealIntakeLedgerBackup({...intakeScope,documents:captured,privateKey:key});
  const target=await captureIntakeTree(restoreDb);
  assert.equal(target.size,0);
  const args={...intakeScope,envelope:encrypted,privateKey:key,targetDocuments:target};
  assert.equal(previewEncryptedIntakeLedgerRestore(args).encryptedEnvelopeVerified,true);
  const e=JSON.parse(encrypted),decipher=createDecipheriv('aes-256-gcm',keyBytes,Buffer.from(e.iv,'base64'));
  decipher.setAAD(Buffer.from(JSON.stringify([e.format,intakeSchool,fiscalYear,'synthetic-only','AES-256-GCM'])));
  decipher.setAuthTag(Buffer.from(e.tag,'base64'));
  first=decipher.update(Buffer.from(e.ciphertext,'base64'));last=decipher.final();clear=Buffer.concat([first,last]);
  const recovered=new Map(JSON.parse(clear.toString('utf8')).documents);
  assert.deepEqual(recovered,captured);
  const batch=restoreDb.batch();
  assert.ok(recovered.size<=200);
  for(const [path,data] of recovered){
   const inEvidence=path.startsWith(ip.school+'/accounting_intake/')||path.startsWith(ip.school+'/accounting_intake_decisions/');
   assert.ok(inEvidence||path===ip.year||path.startsWith(ip.year+'/'));
   batch.create(restoreDb.doc(path),inEvidence?{...data,createdAt:new Timestamp(data.createdAt.seconds,data.createdAt.nanoseconds)}:data);
  }
  await batch.commit();
  const restored=await captureIntakeTree(restoreDb);
  assert.deepEqual(restored,captured);
  assert.deepEqual(validateIntakeLedgerBackup({...intakeScope,documents:restored}),review);
  assert.throws(()=>previewEncryptedIntakeLedgerRestore({...args,targetDocuments:restored}));
  const duplicate=restoreDb.batch();duplicate.create(restoreDb.doc(proposalPath(pid)),{marker:'must-not-overwrite'});
  await assert.rejects(()=>duplicate.commit());
  assert.deepEqual(await captureIntakeTree(restoreDb),captured);
  assert.deepEqual(await captureIntakeTree(db),captured);
  assert.deepEqual((await restoreDb.doc(other.year).get()).data(),{marker:'isolated-untouched'});
  assert.deepEqual((await db.doc(other.year).get()).data(),{marker:'untouched'});
  console.log('PASS isolated private intake encrypted recovery drill: '+restored.size+' documents, exact timestamps, ledger and evidence reconciliation, duplicate refusal and school isolation');
 }finally{keyBytes.fill(0);clear?.fill(0);first?.fill(0);last?.fill(0);await restoreDb.terminate();await deleteApp(restoreApp);}

 }

 // Salary profile transaction contention: separate synthetic school, no live writes.
 {
  const sid='000000073',sc={schoolId:sid,fiscalYear},paths=financeStoragePaths(sid,fiscalYear),root=paths.year+'/auxiliary/payroll';
  await put(paths.school,{id:sid,active:true});
  await put(paths.year,{...sc,status:'open',mode:'sandbox'});
  for(const [uid,role] of [['bounded-maker','accountant'],['bounded-head','approver']])await put(paths.grants+'/'+uid,{schoolId:sid,uid,role,active:true});
  await put(root,{...sc,mode:'auxiliary-sandbox-v1',module:'payroll',payrollPolicy:'nepal-2083-v1',revision:0,profiles:[],staff:[{id:'staff1',schoolId:sid,name:'Synthetic staff',active:true}]});
  const profile=id=>({...sc,id,version:1,staffId:'staff1',appointment:'permanent',appointmentReference:'Synthetic appointment',payDecisionReference:'Synthetic decision',fromMonth:'2083-04',toMonth:'2084-03',payBasis:'fixed',fixedPaisa:3000000,earnedGrades:0,incentiveEligible:false,rules:[]});
  const runProfile=(token,id,action,expectedRevision,extra={})=>commitSalaryProfileEmulator({auth,db,idToken:token,request:{...sc,recordId:id,action,expectedRevision,...extra}});
  let count=0;const eq=(a,b)=>{assert.equal(a,b);count++},deny=async f=>{await assert.rejects(f);count++};
  const one=async calls=>{const results=await Promise.allSettled(calls);eq(results.filter(x=>x.status==='fulfilled').length,1);eq(results.filter(x=>x.status==='rejected').length,1);return results;};
  const snapshot=async()=>{const docs=new Map();for(const col of ['profile_reviews','profile_audit'])for(const d of (await db.collection(root+'/'+col).get()).docs)docs.set(d.ref.path,d.data());return {config:await get(root),documents:docs};};
  await one([runProfile(maker,'race-a','create',0,{profile:profile('race-a')}),runProfile(maker,'race-a','create',0,{profile:profile('race-a')})]);
  eq((await get(root)).revision,1);
  eq((await db.collection(root+'/profile_audit').get()).size,1);
  await one([runProfile(maker,'race-a','edit',1,{profile:{...profile('race-a'),fixedPaisa:3100000}}),runProfile(maker,'race-a','edit',1,{profile:{...profile('race-a'),fixedPaisa:3200000}})]);
  const edited=await get(root+'/profile_reviews/race-a');eq(edited.revision,2);
  assert.ok([3100000,3200000].includes(edited.profile.fixedPaisa));count++;
  // A corrupt/missing audit head must not allow even a valid next action.
  const previousPath=root+'/profile_audit/race-a-r2',previous=await get(previousPath);
  await db.doc(previousPath).delete();
  const missingHistory=await snapshot();
  await deny(()=>runProfile(maker,'race-a','submit',2));
  assert.deepEqual(await snapshot(),missingHistory);count++;
  for(const bad of [{...previous,after:{...previous.after,reason:'tampered'}},{...previous,at:'2099-01-01T00:00:00.000Z'},{...previous,recordId:'wrong-record'}]){
   await put(previousPath,bad);
   const before=await snapshot();
   await deny(()=>runProfile(maker,'race-a','submit',2));
   assert.deepEqual(await snapshot(),before);count++;
  }
  await put(previousPath,previous);
  await runProfile(maker,'race-a','submit',2);
  await runProfile(maker,'race-b','create',0,{profile:profile('race-b')});
  await runProfile(maker,'race-b','submit',1);
  await one([runProfile(head,'race-a','approve',3),runProfile(head,'race-b','approve',2)]);
  const saved=await snapshot();
  eq(saved.config.revision,6);eq(saved.config.profiles.length,1);
  const review=validateSalaryProfileBackup({...sc,...saved});
  eq(review.approvedCount,1);eq(review.recordCount,2);eq(review.auditCount,6);
  const winner=saved.config.profiles[0].id,loser=winner==='race-a'?'race-b':'race-a';
  const losingRevision=loser==='race-a'?3:2;
  await deny(()=>runProfile(head,loser,'approve',losingRevision));
  await deny(()=>runProfile(head,winner,'approve',winner==='race-a'?3:2));
  await deny(()=>runProfile(outsider,'race-c','create',0,{profile:profile('race-c')}));
  await put(paths.grants+'/bounded-maker',{schoolId:sid,uid:'bounded-maker',role:'accountant',active:false});
  await deny(()=>runProfile(maker,'race-c','create',0,{profile:profile('race-c')}));
  await put(paths.grants+'/bounded-maker',{schoolId:sid,uid:'bounded-maker',role:'accountant',active:true});
  await put(paths.year,{...sc,status:'closed',mode:'sandbox'});
  await deny(()=>runProfile(maker,'race-c','create',0,{profile:profile('race-c')}));
  assert.deepEqual(await snapshot(),saved);count++;
  eq((await get(other.year)).marker,'untouched');
  console.log('PASS '+count+' salary profile concurrent transaction assertions (synthetic emulator only)');
 }

 // New salary draft candidate: actual Firestore emulator contention only.
 {
  const sid='000000074',sc={schoolId:sid,fiscalYear},root='schools/'+sid;
  const ctrl=root+'/accounting_salary_draft_control/2083-84',staff=root+'/staff/staff1',draft=root+'/accounting_salary_drafts';
  await put(root,{id:sid,active:true});
  await put(root+'/accounting_members/bounded-maker',{schoolId:sid,uid:'bounded-maker',role:'accountant',active:true});
  await put(root+'/accounting_members/bounded-head',{schoolId:sid,uid:'bounded-head',role:'approver',active:true});
  await put(ctrl,{...sc,status:'open',schema:'salary-draft-intake-v1'});
  await put(staff,{schoolId:sid,staffId:'E01',nameEnglish:'Synthetic Teacher',appointmentType:'permanent',status:'active'});
  const request=(id,amount=3000000)=>({...sc,draftId:id,profile:{...sc,id,version:1,staffId:'staff1',appointment:'permanent',appointmentReference:'Synthetic appointment',payDecisionReference:'Synthetic decision',fromMonth:'2083-04',toMonth:'2084-03',payBasis:'fixed',fixedPaisa:amount,earnedGrades:0,incentiveEligible:false,rules:[]}});
  const run=async(token,r)=>{const u=await verifyFinanceEmulatorToken({auth,db,idToken:token});return transactPrivateSalaryDraftCandidate({db,request:r,actorUid:u.uid,now:()=>new Date().toISOString()});};
  const identical=await Promise.all([run(maker,request('same')),run(maker,request('same'))]);
  assert.equal(identical.filter(r=>r.alreadyStored).length,1);
  assert.equal((await db.collection(draft).get()).size,1);
  const conflict=await Promise.allSettled([run(maker,request('conflict',3000000)),run(maker,request('conflict',3100000))]);
  assert.equal(conflict.filter(r=>r.status==='fulfilled').length,1);
  assert.equal(conflict.filter(r=>r.status==='rejected').length,1);
  await assert.rejects(()=>run(head,request('denied')));
  await assert.rejects(()=>run(outsider,request('denied')));
  const savedDraft=await get(draft+'/same'),reviewRequest={...sc,draftId:'same',expectedDigest:salaryDraftDigest(savedDraft),decision:'approve',reason:''};
  const review=(token,req)=>reviewSalaryDraftEmulator({auth,db,idToken:token,request:req});
  const decisions=await Promise.all([review(head,reviewRequest),review(head,reviewRequest)]);
  assert.equal(decisions.filter(v=>v.alreadyRecorded).length,1);
  await assert.rejects(()=>review(maker,reviewRequest));
  await assert.rejects(()=>review(head,{...reviewRequest,decision:'return',reason:'Different'}));
  assert.deepEqual(await get(draft+'/same'),savedDraft);
  assert.equal((await db.collection(root+'/accounting_salary_draft_reviews').get()).size,1);
  console.log('PASS salary draft review emulator: independent reviewer, immutable content and concurrent retry');
  const yearPath=root+'/accounting_years/2083-84',payrollRoot=yearPath+'/auxiliary/payroll';
  await put(yearPath,{...sc,status:'open',mode:'sandbox'});
  await put(payrollRoot,{...sc,mode:'auxiliary-sandbox-v1',module:'payroll',payrollPolicy:'nepal-2083-v1',revision:0,staff:[{id:'staff1',schoolId:sid,name:'Synthetic Teacher',active:true,appointment:'permanent'}],profiles:[]});
  const monthly=()=>readSalaryProfilePage({auth,db,idToken:maker,request:{...sc,view:'monthly',month:'2083-08'}});
  assert.equal((await monthly()).rows.length,0);
  const activation={...sc,draftId:'same',expectedDigest:reviewRequest.expectedDigest,expectedConfigRevision:0};
  const activate=(token,req)=>activateReviewedSalaryEmulator({auth,db,idToken:token,request:req});
  await assert.rejects(()=>activate(maker,activation));
  const outcomes=await Promise.allSettled([activate(head,activation),activate(head,activation)]);
  assert.equal(outcomes.filter(v=>v.status==='fulfilled').length,1);
  assert.equal(outcomes.filter(v=>v.status==='rejected').length,1);
  const roster=await monthly();
  assert.equal(roster.rows.length,1);
  assert.deepEqual(roster.rows[0],{id:'same',version:1,staffId:'staff1',appointment:'permanent',name:'Synthetic Teacher'});
  const config=await get(payrollRoot);
  assert.equal(config.revision,3);
  assert.equal(config.profiles[0].fixedPaisa,3000000);
  const evidence=new Map();
  for(const col of ['profile_reviews','profile_audit'])for(const d of (await db.collection(payrollRoot+'/'+col).get()).docs)evidence.set(d.ref.path,d.data());
  assert.equal(validateSalaryProfileBackup({...sc,config,documents:evidence}).approvedCount,1);
  assert.equal((await db.collection(root+'/accounting_salary_draft_activation_receipts').get()).size,1);
  const second=await get(draft+'/conflict'),secondDigest=salaryDraftDigest(second);
  await review(head,{...sc,draftId:'conflict',expectedDigest:secondDigest,decision:'approve',reason:''});
  await assert.rejects(()=>activate(head,{...sc,draftId:'conflict',expectedDigest:secondDigest,expectedConfigRevision:3}));
  assert.deepEqual(await get(payrollRoot),config);
  assert.equal((await monthly()).rows.length,1);
  console.log('PASS salary draft to monthly roster emulator: approved-only, concurrent activation, audit reconciliation and overlapping month denial');
  // Rehearse the distinct proposed production-format tree, only in this demo project.
  const {productionPayrollPaths,selectProductionMonthlyRoster,verifyProductionMonthlyProfile}=await import('./finance-private-production-monthly-roster.mjs');
  const {rehearseProductionSalaryActivation}=await import('./finance-private-production-salary-activation-transaction.mjs');
  const prod=productionPayrollPaths(sid,fiscalYear),prodYear={...sc,status:'open',mode:'production-payroll-v1'};
  const prodConfig={...sc,mode:'production-payroll-config-v1',module:'payroll',payrollPolicy:'nepal-2083-v1',revision:0,policyEvidenceReference:'synthetic policy reference',backupEvidenceReference:'synthetic backup reference',staff:[{id:'staff1',schoolId:sid,active:true,name:'Synthetic Teacher',appointment:'permanent'}],profiles:[]};
  await put(prod.year,prodYear);await put(prod.config,prodConfig);
  const rehearsal=(token,req)=>rehearseProductionSalaryActivation({auth,db,idToken:token,request:req});
  await assert.rejects(()=>rehearsal(maker,activation));
  const races=await Promise.allSettled([rehearsal(head,activation),rehearsal(head,activation)]);
  assert.equal(races.filter(x=>x.status==='fulfilled').length,1);
  assert.equal(races.filter(x=>x.status==='rejected').length,1);
  const prodSaved=await get(prod.config),prodReceipt=await get(prod.receipts+'/same');
  assert.equal(prodSaved.revision,1);assert.equal(prodSaved.profiles.length,1);
  const selected=selectProductionMonthlyRoster({request:{...sc,month:'2083-08',expectedRevision:1,after:null,pageSize:25},actorUid:'bounded-maker',school:await get(root),grant:await get(prod.grants+'/bounded-maker'),year:prodYear,config:prodSaved});
  assert.equal(selected.selected.length,1);
  assert.equal(verifyProductionMonthlyProfile({profile:selected.selected[0],draft:savedDraft,decision:await get(prod.reviews+'/same'),receipt:prodReceipt,revision:1}),true);
  await assert.rejects(()=>rehearsal(head,{...sc,draftId:'conflict',expectedDigest:secondDigest,expectedConfigRevision:1}));
  assert.deepEqual(await get(prod.config),prodSaved);assert.equal((await db.collection(prod.receipts).get()).size,1);
  assert.deepEqual(await get(payrollRoot),config);
  console.log('PASS proposed production-format salary transaction rehearsal: atomic config and receipt, concurrent duplicate refusal, approved monthly evidence and sandbox preservation');
  {
   const {calculateSalaryBatchEmulator,recordSalaryBatchReviewEmulator}=await import('./finance-private-production-monthly-calculation.mjs');
   const batchRequest={...sc,expectedRevision:1,inputs:['2083-08','2083-09'].map(month=>({staffId:'staff1',month,reference:'Synthetic batch',profileId:'same',profileVersion:1,period:{unit:'month',fullUnits:1,paidUnits:1,reference:'Synthetic attendance'},adjustments:[]}))};
   const result=await calculateSalaryBatchEmulator({auth,db,idToken:maker,request:batchRequest});
   assert.equal(result.results.length,2);
   assert.equal(result.staffTotals[0].netPaisa,6000000);
   const req={makerUid:'bounded-maker',expectedDigest:result.batchDigest,batchRequest},record=(token,request)=>recordSalaryBatchReviewEmulator({auth,db,idToken:token,request});
   await assert.rejects(()=>record(maker,req));
   await assert.rejects(()=>record(outsider,req));
   await assert.rejects(()=>record(head,{...req,expectedDigest:'0'.repeat(64)}));
   const outcomes=await Promise.all([record(head,req),record(head,req)]);
   assert.equal(outcomes.filter(x=>x.alreadyRecorded).length,1);
   assert.equal(outcomes[0].approvalGranted,false);
   const col=prod.year+'/batch_review_rehearsals',saved=await get(col+'/'+result.batchDigest);
   assert.equal((await db.collection(col).get()).size,1);assert.equal(saved.reviewerUid,'bounded-head');assert.equal(saved.syntheticOnly,true);assert.equal(saved.selectedRowCount,2);
   await assert.rejects(()=>record(head,{...req,batchRequest:{...batchRequest,inputs:batchRequest.inputs.slice(0,1)}}));
   assert.deepEqual(await get(col+'/'+result.batchDigest),saved);assert.deepEqual(await get(prod.config),prodSaved);
   console.log('PASS synthetic salary batch review receipt: independent recomputation and atomic immutable replay, no production approval');
  }

  // Restore the activated evidence subset only, to a separate demo project.
  {
   const {sealActivatedSalaryEvidenceRehearsal,previewEncryptedActivatedSalaryEvidenceRecovery}=await import('./finance-encrypted-backup-preview.mjs');
   const {createDecipheriv}=await import('node:crypto');
   const paths=[prod.year,prod.config,prod.drafts+'/same',prod.reviews+'/same',prod.receipts+'/same'];
   const capture=async database=>{const map=new Map();for(const path of paths){const s=await database.doc(path).get();if(s.exists)map.set(path,s.data());}return map;};
   const captured=await capture(db),keyBytes=payrollBackupRandomBytes(32),privateKey=keyBytes.toString('hex');
   assert.equal(captured.size,5);
   const restoreApp=initializeApp({projectId:'demo-smss-v47-accounting-activated-restore'},'isolated-activated-salary-restore'),restoreDb=getFirestore(restoreApp);
   let part,tail,plain;
   try{
    await restoreDb.doc(other.year).create({marker:'activated-evidence-restore-only'});
    const envelope=sealActivatedSalaryEvidenceRehearsal({...sc,documents:captured,privateKey});
    const target=await capture(restoreDb);assert.equal(target.size,0);
    const restoreArgs={...sc,envelope,privateKey,targetDocuments:target};
    const preview=previewEncryptedActivatedSalaryEvidenceRecovery(restoreArgs);assert.equal(preview.documentCount,5);assert.equal(preview.activatedProfileCount,1);
    const e=JSON.parse(envelope),decipher=createDecipheriv('aes-256-gcm',keyBytes,Buffer.from(e.iv,'base64'));
    decipher.setAAD(Buffer.from(JSON.stringify([e.format,sid,fiscalYear,'synthetic-only','AES-256-GCM'])));
    decipher.setAuthTag(Buffer.from(e.tag,'base64'));
    part=decipher.update(Buffer.from(e.ciphertext,'base64'));tail=decipher.final();plain=Buffer.concat([part,tail]);
    const restoredInput=new Map(JSON.parse(plain.toString('utf8')).documents);
    assert.deepEqual(restoredInput,captured);
    const batch=restoreDb.batch();for(const [path,value] of restoredInput){assert.ok(paths.includes(path));batch.create(restoreDb.doc(path),value);}await batch.commit();
    const restored=await capture(restoreDb);assert.deepEqual(restored,captured);
    assert.throws(()=>previewEncryptedActivatedSalaryEvidenceRecovery({...restoreArgs,targetDocuments:restored}));
    const duplicate=restoreDb.batch();duplicate.create(restoreDb.doc(prod.config),{marker:'must-not-overwrite'});await assert.rejects(()=>duplicate.commit());
    assert.deepEqual(await capture(restoreDb),captured);assert.deepEqual(await capture(db),captured);
    assert.deepEqual((await restoreDb.doc(other.year).get()).data(),{marker:'activated-evidence-restore-only'});
    assert.equal((await get(other.year)).marker,'untouched');
    console.log('PASS isolated encrypted activated salary evidence subset recovery: five exact documents, duplicate refusal, source and other-school preservation');
   }finally{keyBytes.fill(0);part?.fill(0);tail?.fill(0);plain?.fill(0);await restoreDb.terminate();await deleteApp(restoreApp);}
  }

  await put(ctrl,{...sc,status:'closed',schema:'salary-draft-intake-v1'});
  await assert.rejects(()=>run(maker,request('closed')));
  assert.equal((await db.collection(draft).get()).size,2);
  assert.equal((await get(other.year)).marker,'untouched');
  console.log('PASS real emulator salary draft contention: identical retry, conflicting reuse, grant denial, closed control and other-school preservation');
  // Actual recovery drill, only to a distinct local demo project. No real data.
  const {sealSalaryIntakeBackup,previewEncryptedSalaryIntakeRestore}=await import('./finance-encrypted-backup-preview.mjs');
  const {createDecipheriv}=await import('node:crypto');
  const salaryCollections=['accounting_salary_drafts','accounting_salary_draft_reviews','accounting_salary_draft_activation_receipts'];
  async function captureSalary(database){
   const out=new Map();
   for(const path of [ctrl,payrollRoot]){const s=await database.doc(path).get();if(s.exists)out.set(path,s.data());}
   for(const col of [...salaryCollections.map(n=>root+'/'+n),...['profile_reviews','profile_audit'].map(n=>payrollRoot+'/'+n)])for(const s of (await database.collection(col).get()).docs)out.set(s.ref.path,s.data());
   return out;
  }
  const captured=await captureSalary(db),keyBytes=payrollBackupRandomBytes(32),key=keyBytes.toString('hex');
  const restoreApp=initializeApp({projectId:'demo-smss-v47-accounting-salary-restore'},'isolated-salary-intake-restore'),restoreDb=getFirestore(restoreApp);
  let first,last,clear;
  try{
   await restoreDb.doc(other.year).create({marker:'salary-restore-isolated'});
   const envelope=sealSalaryIntakeBackup({...sc,documents:captured,privateKey:key});
   const target=await captureSalary(restoreDb);
   assert.equal(target.size,0);
   const restoreArgs={...sc,envelope,privateKey:key,targetDocuments:target};
   const preview=previewEncryptedSalaryIntakeRestore(restoreArgs);
   assert.equal(preview.documentCount,captured.size);assert.equal(preview.activationCount,1);assert.equal(preview.reviewCount,2);
   const enc=JSON.parse(envelope),decipher=createDecipheriv('aes-256-gcm',keyBytes,Buffer.from(enc.iv,'base64'));
   decipher.setAAD(Buffer.from(JSON.stringify([enc.format,sid,fiscalYear,'synthetic-only','AES-256-GCM'])));
   decipher.setAuthTag(Buffer.from(enc.tag,'base64'));
   first=decipher.update(Buffer.from(enc.ciphertext,'base64'));last=decipher.final();clear=Buffer.concat([first,last]);
   const recovered=new Map(JSON.parse(clear.toString('utf8')).documents);
   assert.deepEqual(recovered,captured);assert.ok(recovered.size<=200);
   const batch=restoreDb.batch();
   for(const [path,value] of recovered){assert.ok(captured.has(path));batch.create(restoreDb.doc(path),value);}
   await batch.commit();
   const restored=await captureSalary(restoreDb);assert.deepEqual(restored,captured);
   assert.throws(()=>previewEncryptedSalaryIntakeRestore({...restoreArgs,targetDocuments:restored}));
   const overwrite=restoreDb.batch();overwrite.create(restoreDb.doc(ctrl),{marker:'must-not-overwrite'});await assert.rejects(()=>overwrite.commit());
   assert.deepEqual(await captureSalary(restoreDb),captured);assert.deepEqual(await captureSalary(db),captured);
   assert.deepEqual((await restoreDb.doc(other.year).get()).data(),{marker:'salary-restore-isolated'});
   assert.equal((await get(other.year)).marker,'untouched');
   console.log('PASS isolated encrypted salary intake recovery drill: '+restored.size+' documents, exact approval and audit evidence, duplicate refusal and school isolation');
  }finally{keyBytes.fill(0);clear?.fill(0);first?.fill(0);last?.fill(0);await restoreDb.terminate();await deleteApp(restoreApp);}

 }
}finally{for(const a of apps)await deleteClient(a);await db.terminate();await deleteApp(app);}
