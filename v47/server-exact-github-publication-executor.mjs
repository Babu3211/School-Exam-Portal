// Server-only candidate for a separately authorized, first-attempt GitHub
// operator invocation. No credentials, deployment, workflow dispatch or
// automatic publication. A trusted host must independently verify the exact
// owner decision and live operational evidence before supplying authorize.
// Never expose this function or authorize to a browser/HTTP request.
import {createHash} from 'node:crypto';
import {createExactPublicationBudget} from './server-exact-publication-budget.mjs';
import {readFileSync} from 'node:fs';
import {verifyGithubPublicationApproval} from './server-github-publication-approval-request.mjs';
import {preflightGithubApprovedPublication} from './server-github-publication-preflight.mjs';
import {completeClassDraftId} from './complete-class-draft-document.mjs';
import {createAdminClassPublicationReaders} from './server-publication-authoritative-loader.mjs';
import {verifyClassReviewConfirmation} from './server-class-review-confirmation.mjs';
import {stageTrustedClassMarks} from './server-publication-staging-executor.mjs';
import {commitTrustedOfficialClassPublication} from './server-official-publication-commit.mjs';
import {inspectExactCommittedPublication} from './server-publication-postflight.mjs';
const project='smss-exam-portal-v47';
const repository='Babu3211/School-Exam-Portal',branch='smss-v47-multischool-work';
const workflow=repository+'/.github/workflows/v47-exact-publication.yml@refs/heads/'+branch;
const hex=v=>typeof v==='string'&&/^[a-f0-9]{40}$/.test(v);
// Exact bytes from the checked-out invocation. The trusted host must also
// independently verify the reviewed parent's Rules blob and the deployed
// Rules blob; a local candidate is NOT proof of live activation.
const rulesBytes=readFileSync(new URL('./firestore.rules',import.meta.url));
const rulesBlob=createHash('sha1').update('blob '+rulesBytes.length+'\0').update(rulesBytes).digest('hex');
export function verifyExactOperatorContext({request,context,receipt,approvalDigest,now}){
 if(!context||context.GITHUB_ACTIONS!=='true'||context.GITHUB_REPOSITORY!==repository||
    context.GITHUB_REF!=='refs/heads/'+branch||context.GITHUB_WORKFLOW_REF!==workflow||
    context.GITHUB_EVENT_NAME!=='workflow_dispatch'||context.GITHUB_RUN_ATTEMPT!=='1'||
    !/^\d+$/.test(context.GITHUB_RUN_ID??'')||!hex(context.GITHUB_SHA)||
    context.GITHUB_SHA===request.reviewedCommit||
    context.FIRESTORE_EMULATOR_HOST||context.FIREBASE_AUTH_EMULATOR_HOST)
  throw Error('Exact first-attempt manual V47 operator context required');
 // Receipt is trusted host evidence, not a user-supplied approval phrase.
 // Binding it to the request, run, invocation, reviewed parent and deployed
 // rules prevents reusing evidence across different commits or classes.
 if(!receipt||receipt.projectId!==project||receipt.approvalDigest!==approvalDigest||
    receipt.runId!==context.GITHUB_RUN_ID||receipt.invocationCommit!==context.GITHUB_SHA||
    receipt.reviewedParent!==request.reviewedCommit||receipt.currentBranchHead!==context.GITHUB_SHA||
    receipt.reviewedRulesBlob!==rulesBlob||receipt.deployedRulesBlob!==rulesBlob||receipt.ownerDecisionVerified!==true||
    receipt.operatorIdentityVerified!==true||receipt.backupRestoreVerified!==true||
    receipt.liveQuotaVerified!==true||receipt.sparkPlanVerified!==true||
    typeof receipt.verifiedAt!=='string'||!Number.isFinite(Date.parse(receipt.verifiedAt))||
    Date.parse(receipt.verifiedAt)>Date.parse(now)||Date.parse(now)-Date.parse(receipt.verifiedAt)>300000)
  throw Error('Independent exact operational authorization required');
 return true;
}
// Reserve the entire remaining bounded stage + commit path BEFORE the
// first staging write. The declared Spark budget is not live telemetry.
// Each authoritative load must reserve the full class and elective query
// cap even when an approved subject's enrolled roster is small.
export function exactPublicationStageReservation(rosterCount){
 if(!Number.isSafeInteger(rosterCount)||rosterCount<1||rosterCount>1500)throw Error('Invalid approved publication roster');
 const pages=Math.ceil(rosterCount/100);
 const commit=Object.freeze({read:4*(1501+101)+120+4*pages,write:4});
 // Stage reads two authoritative snapshots, before/after membership,
 // page-level membership + existing page + persisted page, and manifest.
 const stage=Object.freeze({read:2*(1501+101)+32+4*pages,write:pages+1});
 return Object.freeze({stage,commit,total:Object.freeze({read:stage.read+commit.read,write:stage.write+commit.write})});
}
export async function executeExactGithubPublication({firestore,request,ownerApproval,authorize,remainingReadBudget,remainingWriteBudget}){
 const context=process.env,now=()=>new Date().toISOString();
 const checked=verifyGithubPublicationApproval({request,ownerApproval,expectedCommit:request?.reviewedCommit,now:now(),remainingReadBudget,remainingWriteBudget});
 if(checked.projectId!==project||firestore?.projectId!==project||
    typeof authorize!=='function'||typeof firestore.runTransaction!=='function'||
    context.GITHUB_ACTIONS!=='true'||context.GITHUB_EVENT_NAME!=='workflow_dispatch'||
    context.GITHUB_RUN_ATTEMPT!=='1'||context.GITHUB_WORKFLOW_REF!==workflow||
    context.FIRESTORE_EMULATOR_HOST||context.FIREBASE_AUTH_EMULATOR_HOST)
  throw Error('Live operator candidate not activated or wrong project');
 const requirePermit=async()=>{
  // The host must recheck actual quota, rules, owner identity and exact
  // reviewed-parent lineage. No caller-controlled boolean bypass is wired.
  const receipt=await authorize({request,approvalDigest:checked.approvalDigest,runId:context.GITHUB_RUN_ID,invocationCommit:context.GITHUB_SHA,remainingReadBudget,remainingWriteBudget});
  const time=now();
  verifyGithubPublicationApproval({request,ownerApproval,expectedCommit:receipt?.reviewedParent,now:time,remainingReadBudget,remainingWriteBudget});
  verifyExactOperatorContext({request,context,receipt,approvalDigest:checked.approvalDigest,now:time});
 };
 await requirePermit();
 const budget=createExactPublicationBudget({firestore,schoolId:checked.packet.confirmation.schoolId,remainingReadBudget,remainingWriteBudget});
 firestore=budget.firestore;
 await preflightGithubApprovedPublication({firestore,request,ownerApproval,expectedCommit:request.reviewedCommit,now:now(),remainingReadBudget,remainingWriteBudget});
 const {packet}=checked,c=packet.confirmation;
 const scope={schoolId:c.schoolId,classId:c.classId,subjectId:c.subjectId,examId:c.examId};
 const id=completeClassDraftId(scope),root=firestore.doc('schools/'+scope.schoolId);
 const actorUid=await firestore.runTransaction(async tx=>{
  const draft=await tx.get(root.collection('class_mark_drafts').doc(id)),d=draft.exists?draft.data():null;
  if(!d||Object.entries(scope).some(([k,v])=>d[k]!==v)||!Number.isSafeInteger(d.revision)||d.revision<1)throw Error('Exact current Draft required');
  const snap=await tx.get(root.collection('class_mark_draft_reviews').doc(id).collection('revisions').doc('r'+d.revision));
  const uid=snap.exists?snap.data()?.reviewedBy:null;
  if(typeof uid!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(uid))throw Error('Exact current private review required');
  return uid;
 },{readOnly:true});
 const readers=createAdminClassPublicationReaders({firestore,...scope,actorUid,requirePrivateReview:true});
 const publicationId='pub_once_'+createHash('sha256').update(JSON.stringify([scope.schoolId,scope.classId,scope.subjectId,scope.examId,actorUid,c.digest,packet.expectedPreviousId])).digest('hex');
 const confirm=input=>{verifyClassReviewConfirmation({confirmation:c,authoritativeInput:input});if(input.expectedStudentIds.length!==packet.rosterCount)throw Error('Approved roster changed');return input};
 const options={...readers,publicationId,confirmation:c,expectedPreviousId:packet.expectedPreviousId,
  loadAuthoritative:async input=>confirm(await readers.loadAuthoritative(input)),
  loadTransactionalAuthoritative:async input=>confirm(await readers.loadTransactionalAuthoritative(input))};
 // No resume or automatic retry of a previous staged attempt. A failed or
 // interrupted execution requires independent exact postflight inspection.
 const prior=await root.collection('marks_staging').doc(publicationId).get();
 const priorPage=await root.collection('marks_staging').doc(publicationId).collection('batches').limit(1).get();
 if(prior.exists||!priorPage.empty)throw Error('Previous attempt exists; inspect before retry');
 await requirePermit();
 const reservation=exactPublicationStageReservation(packet.rosterCount);
 budget.assertRemaining(reservation.total);
 await stageTrustedClassMarks(options);
 await requirePermit();
 // Independently recheck remaining capacity before the atomic pointer change.
 budget.assertRemaining(reservation.commit);
 const result=await commitTrustedOfficialClassPublication(options);
 const postflight=await inspectExactCommittedPublication({firestore,projectId:project,packet,publicationId:result.publicationId});
 return Object.freeze({publicationId:postflight.publicationId,rosterCount:postflight.rosterCount,digest:postflight.digest,committed:true,postflightVerified:true,retryAuthorized:false,operations:budget.usage()});
}
