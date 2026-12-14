// Emulator-only approval rehearsal; pure request functions are separate from execution.
import {executeReviewedOperatorPacket} from './server-one-shot-publication-proof.mjs';
import {inspectExactCommittedPublication} from './server-publication-postflight.mjs';
import {verifyGithubPublicationApproval} from './server-github-publication-approval-request.mjs';
export {buildGithubPublicationApprovalRequest,verifyGithubPublicationApproval} from './server-github-publication-approval-request.mjs';
const local='smss-v47-marks-local-ci';
// No production credential, network client construction, push-triggered live
// executor or automatic owner approval. Future activation is a separate change.
export async function rehearseGithubApprovedPublication({firestore,request,ownerApproval,expectedCommit,now,remainingReadBudget,remainingWriteBudget}){
 if(firestore?.projectId!==local||request?.projectId!==local||!['127.0.0.1:8081','localhost:8081','[::1]:8081'].includes(process.env.FIRESTORE_EMULATOR_HOST))throw Error('Exact publication emulator required');
 const checked=verifyGithubPublicationApproval({request,ownerApproval,expectedCommit,now,remainingReadBudget,remainingWriteBudget});
 const {packet}=checked,c=packet.confirmation;
 const result=await executeReviewedOperatorPacket({firestore,projectId:local,schoolId:c.schoolId,packet,approval:'PUBLISH REVIEWED SYNTHETIC CLASS'});
 // Independent exact inspection; no retry or publication authority.
 await inspectExactCommittedPublication({firestore,projectId:local,packet,publicationId:result.publicationId});
 return {committed:true,postflightVerified:true,emulatorOnly:true,publicationId:result.publicationId,approvalDigest:checked.approvalDigest,rosterCount:packet.rosterCount,liveQuotaVerified:false};
}
