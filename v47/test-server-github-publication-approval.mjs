import assert from 'node:assert/strict';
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
