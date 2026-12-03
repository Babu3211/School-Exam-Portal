import assert from 'node:assert/strict';
import {planPrivateSalaryDraft} from './finance-private-salary-draft-candidate.mjs';
import {planSalaryDraftReview,salaryDraftDigest} from './finance-private-salary-draft-review.mjs';
import {planReviewedSalaryActivation} from './finance-private-salary-activation-emulator.mjs';
const schoolId='000000073',fiscalYear='2083/84',scope={schoolId,fiscalYear},now='2026-12-03T12:00:00.000Z';
const school={id:schoolId,active:true},control={...scope,status:'open',schema:'salary-draft-intake-v1'},staff={schoolId,staffId:'E01',nameEnglish:'Synthetic Teacher',appointmentType:'permanent',status:'active'};
const grant=(uid,role)=>({schoolId,uid,role,active:true}),makerGrant=grant('maker1','accountant'),approverGrant=grant('checker1','approver');
const profile={...scope,id:'draft1',version:1,staffId:'staff1',appointment:'permanent',appointmentReference:'Synthetic appointment',payDecisionReference:'Synthetic decision',fromMonth:'2083-04',toMonth:'2084-03',payBasis:'fixed',fixedPaisa:3000000,earnedGrades:0,incentiveEligible:false,rules:[]};
const draft=planPrivateSalaryDraft({request:{...scope,draftId:profile.id,profile},actorUid:'maker1',school,grant:makerGrant,control,staff,now}).record;
const expectedDigest=salaryDraftDigest(draft);
const decision=planSalaryDraftReview({request:{...scope,draftId:profile.id,expectedDigest,decision:'approve',reason:''},actorUid:'checker1',school,approverGrant,makerGrant,control,staff,draft,now}).record;
const year={...scope,status:'open',mode:'sandbox'},config={...scope,mode:'auxiliary-sandbox-v1',module:'payroll',payrollPolicy:'nepal-2083-v1',staff:[{id:'staff1',schoolId,active:true,name:'Synthetic Teacher'}],profiles:[],revision:0};
const args={request:{...scope,draftId:profile.id,expectedDigest,expectedConfigRevision:0},actorUid:'checker1',school,approverGrant,makerGrant,control,staff,draft,decision,year,config,now};
const plan=planReviewedSalaryActivation(args);assert.equal(plan.record.status,'approved');assert.equal(plan.configPatch.revision,3);assert.equal(plan.configPatch.profiles.length,1);assert.equal(plan.configPatch.profiles[0].staffId,'staff1');assert.equal(plan.audits.length,3);assert.equal(plan.receipt.postingAuthorized,false);
for(const x of [{...args,decision:{...decision,decision:'return'}},{...args,config:{...config,revision:1}},{...args,config:{...config,profiles:[{...profile,id:'other',active:true}]}},{...args,config:{...config,staff:[]}},{...args,existingProfile:plan.record},{...args,year:{...year,status:'closed'}},{...args,actorUid:'maker1'},{...args,request:{...args.request,expectedDigest:'0'.repeat(64)}}])assert.throws(()=>planReviewedSalaryActivation(x));
assert.equal(config.profiles.length,0);
console.log('PASS reviewed salary activation bridge, existing monthly profile eligibility, overlap and stale revision denial; emulator only');

import {validateSalaryIntakeBackup} from './finance-salary-intake-backup-preview.mjs';
const schoolRoot='schools/'+schoolId,root=schoolRoot+'/accounting_years/2083-84/auxiliary/payroll';
const profileDocuments=new Map([[root+'/profile_reviews/draft1',plan.record],...plan.audits.map(a=>[root+'/profile_audit/'+a.id,a.data])]);
const paths=['accounting_salary_drafts','accounting_salary_draft_reviews','accounting_salary_draft_activation_receipts'].map(c=>schoolRoot+'/'+c+'/draft1');
const intakeDocuments=new Map(paths.map((k,i)=>[k,[draft,decision,plan.receipt][i]]));
const backup={...scope,config:{...config,...plan.configPatch},profileDocuments,intakeDocuments};
const result=validateSalaryIntakeBackup(backup);assert.equal(result.activationCount,1);assert.equal(result.actualRestoreVerified,false);
for(const key of paths){const missing=new Map(intakeDocuments);missing.delete(key);assert.throws(()=>validateSalaryIntakeBackup({...backup,intakeDocuments:missing}));}
for(const [key,patch] of [[paths[0],{profile:{...profile,fixedPaisa:1}}],[paths[1],{reviewerUid:'maker1'}],[paths[2],{configRevision:4}],[paths[2],{paymentAuthorized:true}]]){
 const corrupt=new Map(intakeDocuments);corrupt.set(key,{...corrupt.get(key),...patch});assert.throws(()=>validateSalaryIntakeBackup({...backup,intakeDocuments:corrupt}));
}
const draftOnly=validateSalaryIntakeBackup({...scope,config,profileDocuments:new Map(),intakeDocuments:new Map([[paths[0],draft]])});assert.equal(draftOnly.draftCount,1);assert.equal(draftOnly.activationCount,0);
console.log('PASS salary intake backup reconciliation: draft, independent review, activation receipt, monthly profile and audit linkage; no restore authority');

import {randomBytes} from 'node:crypto';
import {sealSalaryIntakeBackup,previewEncryptedSalaryIntakeRestore} from './finance-encrypted-backup-preview.mjs';
const controlPath=schoolRoot+'/accounting_salary_draft_control/2083-84';
const documents=new Map([[root,backup.config],[controlPath,control],...profileDocuments,...intakeDocuments]);
const privateKey=randomBytes(32).toString('hex'),envelope=sealSalaryIntakeBackup({...scope,documents,privateKey});
const restoreArgs={...scope,privateKey,envelope,targetDocuments:new Map()};
const restored=previewEncryptedSalaryIntakeRestore(restoreArgs);assert.equal(restored.encryptedEnvelopeVerified,true);assert.equal(restored.controlIncluded,true);assert.equal(restored.documentCount,documents.size);assert.equal(restored.actualRestoreVerified,false);
assert.ok(!envelope.includes('Synthetic Teacher'));
for(const path of [root,controlPath,paths[0]])assert.throws(()=>previewEncryptedSalaryIntakeRestore({...restoreArgs,targetDocuments:new Map([[path,{}]])}));
assert.throws(()=>previewEncryptedSalaryIntakeRestore({...restoreArgs,privateKey:randomBytes(32).toString('hex')}));
assert.throws(()=>previewEncryptedSalaryIntakeRestore({...restoreArgs,schoolId:'000000075'}));
const changed=JSON.parse(envelope);changed.tag=Buffer.alloc(16).toString('base64');assert.throws(()=>previewEncryptedSalaryIntakeRestore({...restoreArgs,envelope:JSON.stringify(changed)}));
const missing=new Map(documents);missing.delete(controlPath);assert.throws(()=>sealSalaryIntakeBackup({...scope,documents:missing,privateKey}));
console.log('PASS encrypted salary intake backup: control, audit and approval evidence, scope/key mismatch, tamper and overwrite refusal; no restore writes');
