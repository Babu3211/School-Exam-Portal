// Exact owner-request revalidation, never an executor. No credential loading,
// publication API, staging, write operation, or implicit approval.
import {verifyGithubPublicationApproval} from './server-github-publication-approval-request.mjs';
import {completeClassDraftId} from './complete-class-draft-document.mjs';
import {createAdminClassPublicationReaders} from './server-publication-authoritative-loader.mjs';
import {fingerprintConfiguredClassReview} from './server-class-review-fingerprint.mjs';
import {officialClassPointerId} from './server-publication-authoritative-preflight.mjs';

export async function preflightGithubApprovedPublication({firestore,request,ownerApproval,expectedCommit,now,remainingReadBudget,remainingWriteBudget}){
 const approved=verifyGithubPublicationApproval({request,ownerApproval,expectedCommit,now,remainingReadBudget,remainingWriteBudget});
 if(!firestore||firestore.projectId!==approved.projectId||typeof firestore.runTransaction!=='function')throw Error('Exact approved Firestore project required');
 const {packet}=approved,c=packet.confirmation;
 const scope={schoolId:c.schoolId,classId:c.classId,subjectId:c.subjectId,examId:c.examId};
 const id=completeClassDraftId(scope),root=firestore.doc('schools/'+scope.schoolId);
 await firestore.runTransaction(async tx=>{
  const school=await tx.get(root);
  if(!school.exists||school.data()?.id!==scope.schoolId||school.data()?.active!==true||school.data()?.rosterManifestMode!=='ready')throw Error('Active ready school required');
  const snap=await tx.get(root.collection('class_mark_drafts').doc(id));
  const draft=snap.exists?snap.data():null;
  if(!draft||Object.entries(scope).some(([k,v])=>draft[k]!==v)||!Number.isSafeInteger(draft.revision)||draft.revision<1)throw Error('Exact current Draft required');
  const review=await tx.get(root.collection('class_mark_draft_reviews').doc(id).collection('revisions').doc('r'+draft.revision));
  const uid=review.exists?review.data()?.reviewedBy:null;
  if(typeof uid!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(uid))throw Error('Exact current private review required');
  const reader=createAdminClassPublicationReaders({firestore,...scope,actorUid:uid,requirePrivateReview:true});
  const input=await reader.loadTransactionalAuthoritative({...scope,uid,transaction:tx});
  const current=fingerprintConfiguredClassReview(input);
  if(Object.entries(c).some(([k,v])=>current[k]!==v)||current.rosterCount!==packet.rosterCount)throw Error('Stale approved review or roster');
  const pointer=await tx.get(root.collection('official_marks_pointers').doc(officialClassPointerId(scope)));
  const prior=pointer.exists?pointer.data():null;
  if(prior&&(Object.entries(scope).some(([k,v])=>prior[k]!==v)||!/^[A-Za-z0-9_-]{8,128}$/.test(prior.publicationId??'')||!/^[a-f0-9]{64}$/.test(prior.digest??'')||!Number.isSafeInteger(prior.rosterCount)||prior.rosterCount<1||prior.rosterCount>1500))throw Error('Invalid current pointer');
  if((prior?.publicationId??null)!==packet.expectedPreviousId)throw Error('Concurrent publication; inspect before retry');
  if(prior?.digest===c.digest)throw Error('Matching current publication; no new request permitted');
 },{readOnly:true});
 // This is point-in-time evidence, not a write permit. Separate owner identity,
 // actual quotas, deployed rules, backup, and final transactional CAS still matter.
 return Object.freeze({...scope,approvalDigest:approved.approvalDigest,rosterCount:packet.rosterCount,reviewCurrent:true,readOnly:true,writeAuthorized:false,publicationAuthorized:false,liveQuotaVerified:false,rulesFingerprintVerified:false,ownerIdentityVerified:false,backupVerified:false});
}
