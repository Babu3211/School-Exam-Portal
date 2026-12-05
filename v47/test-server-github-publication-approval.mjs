import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {buildGithubPublicationApprovalRequest,verifyGithubPublicationApproval,rehearseGithubApprovedPublication} from './server-github-publication-approval.mjs';
const packet={confirmation:{format:'smss-v47-class-review-digest-v1',schoolId:'999990001',classId:'9',subjectId:'local',examId:'1st',settingsRevision:'s'+'1'.repeat(64),rosterRevision:'r'+'2'.repeat(64),digestAlgorithm:'sha256',digest:'3'.repeat(64)},expectedPreviousId:null,rosterCount:1500};
const reviewedCommit='a'.repeat(40),issuedAt='2026-11-30T00:00:00.000Z';
const proposal=buildGithubPublicationApprovalRequest({packet,projectId:'smss-exam-portal-v47',reviewedCommit,issuedAt});
assert.equal(proposal.ownerApproved,false);assert.equal(proposal.publicationAuthorized,false);assert.equal(proposal.liveQuotaVerified,false);
const args={request:proposal.request,ownerApproval:{phrase:'AUTHORIZE EXACT V47 REVIEWED MARKS PUBLICATION',approvalDigest:proposal.approvalDigest},expectedCommit:reviewedCommit,now:'2026-11-30T01:00:00.000Z',remainingReadBudget:35000,remainingWriteBudget:14000};
assert.deepEqual(verifyGithubPublicationApproval(args).packet,packet);
for(const [patch,pattern] of [[{ownerApproval:null},/approval/],[{ownerApproval:{...args.ownerApproval,phrase:'APPROVE SYNTHETIC PUBLICATION ONLY'}},/approval/],[{ownerApproval:{...args.ownerApproval,approvalDigest:'0'.repeat(64)}},/fingerprint/],[{expectedCommit:'b'.repeat(40)},/commit/],[{now:'2026-12-01T00:00:00.000Z'},/expired/],[{now:'2026-11-29T23:00:00.000Z'},/not yet/],[{remainingReadBudget:1},/budget/],[{remainingWriteBudget:1},/budget/],[{remainingReadBudget:50000},/budget/],[{request:{...args.request,projectId:'smss-v47-marks-local-ci'}},/fingerprint/],[{request:{...args.request,packet:{...packet,rosterCount:1499}}},/fingerprint/],[{request:{...args.request,packet:{...packet,expectedPreviousId:'previous_pub'}}},/fingerprint/],[{request:{...args.request,extra:true}},/approval/]]){
 assert.throws(()=>verifyGithubPublicationApproval({...args,...patch}),pattern);
}
for(const p of [{...packet,rosterCount:1501},{...packet,confirmation:{...packet.confirmation,schoolId:'foreign'}},{...packet,confirmation:{...packet.confirmation,subjectId:'../other'}},{...packet,confirmation:{...packet.confirmation,examId:'weekly'}}]){
 assert.throws(()=>buildGithubPublicationApprovalRequest({packet:p,projectId:'smss-exam-portal-v47',reviewedCommit,issuedAt}));
}
await assert.rejects(rehearseGithubApprovedPublication({...args,firestore:{projectId:'smss-exam-portal-v47'}}),/emulator required/);
console.log('PASS exact GitHub owner approval contract: scope, commit, digest, expiry, declared budget, no live executor');

// Invalid consent, scope and declared budget must stop before any database read.
{
 const {preflightGithubApprovedPublication}=await import('./server-github-publication-preflight.mjs');
 let reads=0;const firestore={projectId:'smss-exam-portal-v47',doc(){reads++;throw Error('unexpected read')},runTransaction(){reads++;throw Error('unexpected transaction')}};
 for(const patch of [{ownerApproval:null},{expectedCommit:'b'.repeat(40)},{remainingReadBudget:1},{now:'2026-12-01T00:00:00.000Z'}])await assert.rejects(preflightGithubApprovedPublication({...args,firestore,...patch}));
 await assert.rejects(preflightGithubApprovedPublication({...args,firestore:{...firestore,projectId:'exam-portal-smss-95016'}}),/Exact approved Firestore project/);
 assert.equal(reads,0);
 console.log('PASS exact approval preflight refuses invalid consent, expiry, budget, commit and wrong project before any read');
}

// Operational gate is separate from the owner approval contract. These are
// synthetic context checks only; no live workflow or credential is installed.
{
 const {verifyExactOperatorContext,executeExactGithubPublication}=await import('./server-exact-github-publication-executor.mjs');
 const context={GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:'Babu3211/School-Exam-Portal',GITHUB_REF:'refs/heads/smss-v47-multischool-work',GITHUB_WORKFLOW_REF:'Babu3211/School-Exam-Portal/.github/workflows/v47-exact-publication.yml@refs/heads/smss-v47-multischool-work',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_RUN_ID:'123',GITHUB_SHA:'b'.repeat(40)};
 const bytes=readFileSync(new URL('./firestore.rules',import.meta.url));
 const checkedOutRulesBlob=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
 const receipt={projectId:'smss-exam-portal-v47',approvalDigest:proposal.approvalDigest,runId:'123',invocationCommit:context.GITHUB_SHA,reviewedParent:reviewedCommit,currentBranchHead:context.GITHUB_SHA,reviewedRulesBlob:checkedOutRulesBlob,deployedRulesBlob:checkedOutRulesBlob,ownerDecisionVerified:true,operatorIdentityVerified:true,backupRestoreVerified:true,liveQuotaVerified:true,sparkPlanVerified:true,verifiedAt:args.now};
 const gate={request:proposal.request,context,receipt,approvalDigest:proposal.approvalDigest,now:args.now};
 assert.equal(verifyExactOperatorContext(gate),true);
 for(const patch of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_EVENT_NAME:'push'},{GITHUB_WORKFLOW_REF:'other'},{GITHUB_REPOSITORY:'other'},{GITHUB_SHA:reviewedCommit},{FIRESTORE_EMULATOR_HOST:'localhost:8081'}])assert.throws(()=>verifyExactOperatorContext({...gate,context:{...context,...patch}}),/manual V47 operator context/);
 for(const patch of [{ownerDecisionVerified:false},{liveQuotaVerified:false},{backupRestoreVerified:false},{operatorIdentityVerified:false},{sparkPlanVerified:false},{reviewedParent:'c'.repeat(40)},{currentBranchHead:'c'.repeat(40)},{runId:'124'},{deployedRulesBlob:'0'.repeat(40)},{reviewedRulesBlob:'0'.repeat(40)},{reviewedRulesBlob:undefined},{deployedRulesBlob:'089874e0e441a5555de2d1142e7a180841faf6d7'},{verifiedAt:issuedAt}])assert.throws(()=>verifyExactOperatorContext({...gate,receipt:{...receipt,...patch}}),/operational authorization/);
 let reads=0,authorized=0;
 const firestore={projectId:'exam-portal-smss-95016',runTransaction(){reads++;throw Error('unexpected read')}};
 await assert.rejects(executeExactGithubPublication({firestore,request:proposal.request,ownerApproval:args.ownerApproval,authorize:async()=>{authorized++;return receipt},remainingReadBudget:35000,remainingWriteBudget:14000}));
 assert.equal(reads,0);assert.equal(authorized,0);
 console.log('PASS unwired manual operator candidate: rejects reruns, push, wrong project, stale or mismatched authorization; no live activation');
}
