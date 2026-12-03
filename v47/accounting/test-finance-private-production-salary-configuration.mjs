import assert from 'node:assert/strict';
import {planPrivateSalaryDraft} from './finance-private-salary-draft-candidate.mjs';
import {planSalaryDraftReview,salaryDraftDigest} from './finance-private-salary-draft-review.mjs';
import {planPrivateProductionSalaryConfiguration} from './finance-private-production-salary-configuration.mjs';
import {planReviewedSalaryActivation} from './finance-private-salary-activation-emulator.mjs';
const schoolId='000000073',fiscalYear='2083/84',scope={schoolId,fiscalYear},now=new Date(Date.now()-86400000).toISOString();
const school={id:schoolId,active:true},control={...scope,status:'open',schema:'salary-draft-intake-v1'},staff={schoolId,staffId:'E01',nameEnglish:'Synthetic Teacher',appointmentType:'permanent',status:'active'};
const grant=(uid,role)=>({schoolId,uid,role,active:true}),makerGrant=grant('maker1','accountant'),approverGrant=grant('checker1','approver');
const profile={...scope,id:'draft1',version:1,staffId:'staff1',appointment:'permanent',appointmentReference:'Synthetic appointment',payDecisionReference:'Synthetic decision',fromMonth:'2083-04',toMonth:'2084-03',payBasis:'fixed',fixedPaisa:3000000,earnedGrades:0,incentiveEligible:false,rules:[]};
const draft=planPrivateSalaryDraft({request:{...scope,draftId:profile.id,profile},actorUid:'maker1',school,grant:makerGrant,control,staff,now}).record;
const expectedDigest=salaryDraftDigest(draft);
const decision=planSalaryDraftReview({request:{...scope,draftId:profile.id,expectedDigest,decision:'approve',reason:''},actorUid:'checker1',school,approverGrant,makerGrant,control,staff,draft,now}).record;
const year={...scope,status:'open',mode:'production-payroll-v1'},config={...scope,mode:'production-payroll-config-v1',module:'payroll',payrollPolicy:'nepal-2083-v1',policyEvidenceReference:'synthetic policy',backupEvidenceReference:'synthetic backup',staff:[{id:'staff1',schoolId,active:true,name:'Synthetic Teacher',appointment:'permanent'}],profiles:[],revision:0};
const args={request:{...scope,draftId:profile.id,expectedDigest,expectedConfigRevision:0},actorUid:'checker1',school,approverGrant,makerGrant,control,staff,draft,decision,year,config,now};
const p=planPrivateProductionSalaryConfiguration(args);
assert.equal(p.configPatch.revision,1);assert.equal(p.configPatch.profiles[0].approval.draftDigest,expectedDigest);assert.equal(p.executionAllowed,false);assert.equal(p.policyEvidenceVerified,false);assert.equal(p.backupEvidenceVerified,false);assert.equal(p.paymentAuthorized,false);assert.equal(config.profiles.length,0);
for(const x of [{...args,year:{...year,mode:'sandbox'}},{...args,config:{...config,mode:'auxiliary-sandbox-v1'}},{...args,config:{...config,policyEvidenceReference:''}},{...args,config:{...config,revision:1}},{...args,existingReceipt:p.receipt},{...args,actorUid:'maker1'},{...args,decision:{...decision,decision:'return'}},{...args,config:{...config,profiles:p.configPatch.profiles}},{...args,control:{...control,status:'closed'}},{...args,config:{...config,staff:[{...config.staff[0],appointment:'relief'}]}}])assert.throws(()=>planPrivateProductionSalaryConfiguration(x));
assert.throws(()=>planReviewedSalaryActivation(args));
console.log('PASS separate production salary configuration planning candidate: sandbox denial, exact approval and revision, no overlapping profile or execution authority');

import {productionPayrollPaths,selectProductionMonthlyRoster,verifyProductionMonthlyProfile,readPrivateProductionMonthlyRoster} from './finance-private-production-monthly-roster.mjs';
const actualConfig={...config,...p.configPatch},grantRead=makerGrant,readRequest={...scope,month:'2083-08',expectedRevision:1,after:null,pageSize:25};
const selectArgs={request:readRequest,actorUid:'maker1',school,grant:grantRead,year,config:actualConfig};
const selection=selectProductionMonthlyRoster(selectArgs);assert.equal(selection.selected.length,1);assert.equal(selection.nextAfter,null);
const proof={profile:selection.selected[0],draft,decision,receipt:p.receipt,revision:1};
assert.equal(verifyProductionMonthlyProfile(proof),true);
for(const x of [{...proof,receipt:undefined},{...proof,receipt:{...p.receipt,syntheticOnly:true}},{...proof,decision:{...decision,decision:'return'}},{...proof,draft:{...draft,profile:{...profile,fixedPaisa:1}}}])assert.throws(()=>verifyProductionMonthlyProfile(x));
for(const x of [{...selectArgs,grant:approverGrant},{...selectArgs,year:{...year,mode:'sandbox'}},{...selectArgs,request:{...readRequest,expectedRevision:0}},{...selectArgs,request:{...readRequest,pageSize:26}},{...selectArgs,config:{...actualConfig,profiles:[...actualConfig.profiles,{...actualConfig.profiles[0],id:'other',approval:{...actualConfig.profiles[0].approval,recordId:'other'}}]}}])assert.throws(()=>selectProductionMonthlyRoster(x));
const paths=productionPayrollPaths(schoolId,fiscalYear),project='smss-exam-portal-v47';
const data=new Map([[paths.school,school],[paths.grants+'/maker1',makerGrant],[paths.year,year],[paths.config,actualConfig],[paths.drafts+'/draft1',draft],[paths.reviews+'/draft1',decision],[paths.receipts+'/draft1',p.receipt]]);
let reads=0;
const db={projectId:project,doc:k=>k,async runTransaction(fn,opts){assert.deepEqual(opts,{readOnly:true});reads=0;return fn({async getAll(...keys){reads+=keys.length;return keys.map(k=>({data:()=>data.get(k)}));}});}};
const auth={app:{options:{projectId:project}},async verifyIdToken(t,revoke){assert.equal(revoke,true);return {uid:'maker1',sub:'maker1',aud:project,iss:'https://securetoken.google.com/'+project,firebase:{sign_in_provider:'password'}};}};
const readArgs={auth,db,idToken:'a.b.c',request:readRequest,env:{V47_FIREBASE_PROJECT_ID:project}};
const monthly=await readPrivateProductionMonthlyRoster(readArgs);assert.equal(reads,7);assert.deepEqual(monthly.rows,[{id:'draft1',version:1,staffId:'staff1',appointment:'permanent',name:'Synthetic Teacher'}]);assert.equal(monthly.executionAllowed,false);
data.delete(paths.receipts+'/draft1');await assert.rejects(()=>readPrivateProductionMonthlyRoster(readArgs));
console.log('PASS private production monthly roster candidate: separate payroll year, bounded pages, exact draft-review-receipt reconciliation and no write authority');

import {previewPrivateProductionSalaryActivation} from './finance-private-production-salary-activation-transaction.mjs';
data.set(paths.config,config);
data.set(paths.grants+'/checker1',approverGrant);
data.set(paths.school+'/accounting_salary_draft_control/2083-84',control);
data.set(paths.school+'/staff/staff1',staff);
const checkerAuth={...auth,async verifyIdToken(t,revoke){const u=await auth.verifyIdToken(t,revoke);return {...u,uid:'checker1',sub:'checker1'};}};
const preflightArgs={...readArgs,auth:checkerAuth,request:args.request};
const preview=await previewPrivateProductionSalaryActivation(preflightArgs);
assert.equal(reads,10);assert.equal(preview.nextRevision,1);assert.equal(preview.candidateValidated,true);
for(const key of ['executionAllowed','postingAuthorized','paymentAuthorized','policyEvidenceVerified','backupEvidenceVerified'])assert.equal(preview[key],false);
assert.equal(preview.readOnly,true);assert.equal(data.get(paths.config).revision,0);
const futureDraft={...draft,createdAt:new Date(Date.now()+86400000).toISOString()};
data.set(paths.drafts+'/draft1',futureDraft);
const futureDigest=salaryDraftDigest(futureDraft);
data.set(paths.reviews+'/draft1',{...decision,draftDigest:futureDigest,reviewedAt:futureDraft.createdAt});
await assert.rejects(()=>previewPrivateProductionSalaryActivation({...preflightArgs,request:{...args.request,expectedDigest:futureDigest}}));
data.set(paths.drafts+'/draft1',draft);data.set(paths.reviews+'/draft1',decision);assert.ok(!JSON.stringify(preview).includes(schoolId));
await assert.rejects(()=>previewPrivateProductionSalaryActivation({...preflightArgs,auth}));
await assert.rejects(()=>previewPrivateProductionSalaryActivation({...preflightArgs,request:{...args.request,expectedConfigRevision:1}}));
await assert.rejects(()=>previewPrivateProductionSalaryActivation({...preflightArgs,env:{...readArgs.env,CI:'true'}}));
data.set(paths.receipts+'/draft1',p.receipt);
await assert.rejects(()=>previewPrivateProductionSalaryActivation(preflightArgs));
console.log('PASS private production activation preflight: ten exact reads, unchanged configuration, identity/revision/duplicate refusal, no execution authority');

import {validateActivatedSalaryEvidenceBackup} from './finance-private-production-salary-evidence-backup.mjs';
const activatedDocs=new Map([[paths.year,year],[paths.config,actualConfig],[paths.drafts+'/draft1',draft],[paths.reviews+'/draft1',decision],[paths.receipts+'/draft1',p.receipt]]);
const backupArgs={...scope,documents:activatedDocs};
const checked=validateActivatedSalaryEvidenceBackup(backupArgs);
assert.equal(checked.activatedProfileCount,1);assert.equal(checked.documentCount,5);assert.equal(checked.completeCaptureVerified,false);assert.equal(checked.actualRestoreVerified,false);
for(const k of activatedDocs.keys()){const missing=new Map(activatedDocs);missing.delete(k);assert.throws(()=>validateActivatedSalaryEvidenceBackup({...backupArgs,documents:missing}));}
const stripped=new Map([[paths.year,year],[paths.config,actualConfig]]);
assert.throws(()=>validateActivatedSalaryEvidenceBackup({...backupArgs,documents:stripped}));
const altered=new Map(activatedDocs);altered.set(paths.receipts+'/draft1',{...p.receipt,configRevision:2});assert.throws(()=>validateActivatedSalaryEvidenceBackup({...backupArgs,documents:altered}));
const extra=new Map(activatedDocs);extra.set(paths.drafts+'/unrelated',draft);assert.throws(()=>validateActivatedSalaryEvidenceBackup({...backupArgs,documents:extra}));
const closed=new Map(activatedDocs);closed.set(paths.year,{...year,status:'closed'});assert.equal(validateActivatedSalaryEvidenceBackup({...backupArgs,documents:closed}).activatedEvidenceReconciled,true);
console.log('PASS activated salary evidence backup subset: all linked drafts, reviews and receipts required, no actual capture or restore claim');

import {randomBytes as evidenceRandomBytes} from 'node:crypto';
import {sealActivatedSalaryEvidenceRehearsal,previewEncryptedActivatedSalaryEvidenceRecovery} from './finance-encrypted-backup-preview.mjs';
import {makeActivatedSalaryEvidenceRehearsal,previewActivatedSalaryEvidenceRecovery} from './finance-private-production-salary-evidence-backup.mjs';
const privateKey=evidenceRandomBytes(32).toString('hex');
const envelope=sealActivatedSalaryEvidenceRehearsal({...backupArgs,privateKey});
const recovery={...scope,envelope,privateKey,targetDocuments:new Map()};
const restored=previewEncryptedActivatedSalaryEvidenceRecovery(recovery);
assert.equal(restored.documentCount,5);assert.equal(restored.encryptedEnvelopeVerified,true);assert.equal(restored.syntheticOnly,true);assert.equal(restored.actualRestoreVerified,false);assert.equal(restored.actualTargetVerified,false);
assert.ok(!envelope.includes('Synthetic Teacher'));
for(const bad of [{...recovery,privateKey:evidenceRandomBytes(32).toString('hex')},{...recovery,schoolId:'000000075'},{...recovery,targetDocuments:new Map([[paths.config,actualConfig]])},{...recovery,targetDocuments:undefined}])assert.throws(()=>previewEncryptedActivatedSalaryEvidenceRecovery(bad));
const tampered=JSON.parse(envelope);tampered.tag=Buffer.alloc(16).toString('base64');assert.throws(()=>previewEncryptedActivatedSalaryEvidenceRecovery({...recovery,envelope:JSON.stringify(tampered)}));
const plain=JSON.parse(makeActivatedSalaryEvidenceRehearsal(backupArgs));plain.documents.push(plain.documents[0]);assert.throws(()=>previewActivatedSalaryEvidenceRecovery({...scope,backupText:JSON.stringify(plain),targetDocuments:new Map()}));
assert.throws(()=>sealActivatedSalaryEvidenceRehearsal({...backupArgs,documents:stripped,privateKey}));
console.log('PASS encrypted activated salary evidence rehearsal: scope/key/tamper/duplicate and nonempty target refusal, no actual restore');

import {calculatePrivateProductionMonthlySalary} from './finance-private-production-monthly-calculation.mjs';
data.set(paths.config,actualConfig);
data.set(paths.receipts+'/draft1',p.receipt);
const monthlyRequest={...scope,expectedRevision:1,input:{staffId:'staff1',month:'2083-08',reference:'Synthetic monthly preview',profileId:'draft1',profileVersion:1,period:{unit:'days',fullUnits:30,paidUnits:15,reference:'Synthetic attendance'},adjustments:[{componentId:'loan',method:'fixed',amountPaisa:100000,prorate:false,reference:'Synthetic advance',month:'2083-08'}]}};
const calcArgs={...readArgs,request:monthlyRequest};
const calc=await calculatePrivateProductionMonthlySalary(calcArgs);
assert.equal(reads,8);assert.equal(calc.row.basicPaisa,1500000);assert.equal(calc.row.netPaisa,1400000);assert.equal(calc.row.deductionPaisa,100000);
for(const key of ['statutoryRatesVerified','policyEvidenceVerified','backupEvidenceVerified','executionAllowed','postingAuthorized','paymentAuthorized'])assert.equal(calc[key],false);
for(const request of [{...monthlyRequest,expectedRevision:0},{...monthlyRequest,input:{...monthlyRequest.input,basicPaisa:1}},{...monthlyRequest,input:{...monthlyRequest.input,funding:[]}},{...monthlyRequest,input:{...monthlyRequest.input,adjustments:[{...monthlyRequest.input.adjustments[0],month:'2083-09'}]}},{...monthlyRequest,input:{...monthlyRequest.input,adjustments:[{...monthlyRequest.input.adjustments[0],componentId:'grade'}]}},{...monthlyRequest,input:{...monthlyRequest.input,period:{...monthlyRequest.input.period,paidUnits:31}}}])await assert.rejects(()=>calculatePrivateProductionMonthlySalary({...calcArgs,request}));
await assert.rejects(()=>calculatePrivateProductionMonthlySalary({...calcArgs,auth:checkerAuth}));
for(const changed of [{...staff,status:'inactive'},{...staff,appointmentType:'relief'},{...staff,schoolId:'000000075'}]){
 data.set(paths.school+'/staff/staff1',changed);await assert.rejects(()=>calculatePrivateProductionMonthlySalary(calcArgs));
}
data.set(paths.school+'/staff/staff1',staff);
data.delete(paths.receipts+'/draft1');await assert.rejects(()=>calculatePrivateProductionMonthlySalary(calcArgs));
data.set(paths.receipts+'/draft1',p.receipt);
assert.equal(data.get(paths.config).revision,1);
console.log('PASS private production monthly calculation: approved amounts, partial days and adjustment, eight reads, current staff verification and no posting');

import {calculatePrivateProductionSalaryBatch} from './finance-private-production-monthly-calculation.mjs';
const batchInput=monthlyRequest.input,nextInput={...batchInput,month:'2083-09',adjustments:[],period:{unit:'month',fullUnits:1,paidUnits:1,reference:'Synthetic attendance'}};
const batchRequest={...scope,expectedRevision:1,inputs:[batchInput,nextInput]};
const batchArgs={...readArgs,request:batchRequest};
const batch=await calculatePrivateProductionSalaryBatch(batchArgs);
assert.equal(reads,8);assert.equal(batch.results.length,2);assert.deepEqual(batch.results[0],calc);
assert.equal(batch.monthlyTotals[0].netPaisa,1400000);assert.equal(batch.monthlyTotals[1].netPaisa,3000000);
assert.equal(batch.completePayrollVerified,false);assert.equal(batch.paymentAuthorized,false);
for(const inputs of [[],[batchInput,batchInput],Array(26).fill(batchInput),[batchInput,{...nextInput,profileId:'wrong'}],['2083-04','2083-05','2083-06','2083-07','2083-08'].map(month=>({...nextInput,month}))])await assert.rejects(()=>calculatePrivateProductionSalaryBatch({...batchArgs,request:{...batchRequest,inputs}}));
data.delete(paths.receipts+'/draft1');await assert.rejects(()=>calculatePrivateProductionSalaryBatch(batchArgs));data.set(paths.receipts+'/draft1',p.receipt);
assert.equal(data.get(paths.config).revision,1);
console.log('PASS private salary batch preview: shared eight reads for two months, per-month totals, bounded selection and duplicate/missing evidence refusal');

assert.equal(batch.staffTotals.length,1);assert.equal(batch.staffTotals[0].netPaisa,4400000);
const manyStaff=Array.from({length:25},(_,i)=>({id:'staff'+(i+1),schoolId,active:true,name:'Synthetic Teacher '+(i+1),appointment:'permanent'}));
let manyConfig={...config,staff:manyStaff,profiles:[],revision:0};
const manyInputs=[];
for(const s of manyStaff){
 const currentStaff={...staff,staffId:'E-'+s.id,nameEnglish:s.name};
 const profileId='draft-'+s.id,profileValue={...profile,id:profileId,staffId:s.id};
 const draftValue=planPrivateSalaryDraft({request:{...scope,draftId:profileId,profile:profileValue},actorUid:'maker1',school,grant:makerGrant,control,staff:currentStaff,now}).record;
 const hash=salaryDraftDigest(draftValue);
 const approval=planSalaryDraftReview({request:{...scope,draftId:profileId,expectedDigest:hash,decision:'approve',reason:''},actorUid:'checker1',school,approverGrant,makerGrant,control,staff:currentStaff,draft:draftValue,now}).record;
 const planned=planPrivateProductionSalaryConfiguration({...args,request:{...scope,draftId:profileId,expectedDigest:hash,expectedConfigRevision:manyConfig.revision},staff:currentStaff,draft:draftValue,decision:approval,config:manyConfig});
 manyConfig={...manyConfig,...planned.configPatch};
 data.set(paths.drafts+'/'+profileId,draftValue);data.set(paths.reviews+'/'+profileId,approval);data.set(paths.receipts+'/'+profileId,planned.receipt);data.set(paths.school+'/staff/'+s.id,currentStaff);
 for(const month of ['2083-08','2083-09','2083-10','2083-11'])manyInputs.push({...nextInput,staffId:s.id,profileId,month});
}
data.set(paths.config,manyConfig);
const manyArgs={...readArgs,request:{...scope,expectedRevision:25,inputs:manyInputs}};
const many=await calculatePrivateProductionSalaryBatch(manyArgs);
assert.equal(reads,104);assert.equal(many.results.length,100);assert.equal(many.selectedStaffCount,25);assert.equal(many.staffTotals.length,25);assert.equal(many.monthlyTotals.length,4);
for(const t of many.staffTotals){assert.equal(t.months.length,4);assert.equal(t.netPaisa,12000000);}
for(const t of many.monthlyTotals){assert.equal(t.count,25);assert.equal(t.netPaisa,75000000);}
await assert.rejects(()=>calculatePrivateProductionSalaryBatch({...manyArgs,request:{...manyArgs.request,inputs:[...manyInputs,manyInputs[0]]}}));
await assert.rejects(()=>calculatePrivateProductionSalaryBatch({...manyArgs,request:{...manyArgs.request,inputs:[...manyInputs.slice(0,25),{...manyInputs[0],staffId:'extra-staff'}]}}));
console.log('PASS 25 staff x four months salary batch: 100 rows, 104 shared reads, exact per-staff and per-month totals');
