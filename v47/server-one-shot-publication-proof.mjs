// One-shot operator publication proof: exact isolated emulator only.
// No hosted HTTP process, browser credential, automatic publication or live
// execution path. Reuse the existing trusted stage and CAS commit services.
import {createHash} from 'node:crypto';
import {completeClassDraftId} from './complete-class-draft-document.mjs';
import {createAdminClassPublicationReaders} from './server-publication-authoritative-loader.mjs';
import {fingerprintConfiguredClassReview} from './server-class-review-fingerprint.mjs';
import {verifyClassReviewConfirmation} from './server-class-review-confirmation.mjs';
import {officialClassPointerId} from './server-publication-authoritative-preflight.mjs';
import {stageTrustedClassMarks} from './server-publication-staging-executor.mjs';
import {commitTrustedOfficialClassPublication} from './server-official-publication-commit.mjs';

function requireEmulator({firestore,projectId}){
 if(projectId!=='smss-v47-marks-local-ci'||!['127.0.0.1:8081','localhost:8081','[::1]:8081'].includes(process.env.FIRESTORE_EMULATOR_HOST)||firestore?.projectId!==projectId)throw Error('Exact publication emulator required');
}
function readers({firestore,projectId,schoolId,classId,subjectId,examId,actorUid}){
 requireEmulator({firestore,projectId});
 return createAdminClassPublicationReaders({firestore,schoolId,classId,subjectId,examId,actorUid,requirePrivateReview:true});
}
const fields=['format','schoolId','classId','subjectId','examId','settingsRevision','rosterRevision','digestAlgorithm','digest'];
async function inspect(args){
 const r=readers(args);
 const scope={schoolId:r.schoolId,classId:r.classId,subjectId:r.subjectId,examId:r.examId};
 return r.db.runTransaction(async transaction=>{
  const input=await r.loadTransactionalAuthoritative({...scope,uid:r.actorUid,transaction});
  const review=fingerprintConfiguredClassReview(input);
  const pointer=await transaction.get(r.db.doc('schools/'+r.schoolId+'/official_marks_pointers/'+officialClassPointerId(scope)));
  const previous=pointer.exists?pointer.data():null;
  if(previous&&(Object.entries(scope).some(([k,v])=>previous[k]!==v)||!/^[A-Za-z0-9_-]{8,128}$/.test(previous.publicationId??'')||!/^[a-f0-9]{64}$/.test(previous.digest??'')||!Number.isSafeInteger(previous.rosterCount)||previous.rosterCount<1||previous.rosterCount>1500))throw Error('Pointer invalid');
  return {r,review,expectedPreviousId:previous?.publicationId??null,previousDigest:previous?.digest??null};
 });
}
export async function previewOneShotPublication(args){
 const {review,expectedPreviousId}=await inspect(args);
 return Object.freeze({confirmation:Object.freeze(Object.fromEntries(fields.map(k=>[k,review[k]]))),expectedPreviousId,rosterCount:review.rosterCount,emulatorOnly:true,committed:false});
}
export async function executeOneShotPublication({...args}){
 const {confirmation,expectedPreviousId,approval,expectedRosterCount}=args;
 // Consent is deliberately separate from preview; never auto-confirm.
 if(approval!=='PUBLISH REVIEWED SYNTHETIC CLASS'||!(expectedPreviousId===null||typeof expectedPreviousId==='string'&&/^[A-Za-z0-9_-]{8,128}$/.test(expectedPreviousId)))throw Error('Explicit emulator operator approval required');
 const {r,review,expectedPreviousId:current,previousDigest}=await inspect(args);
 if(current!==expectedPreviousId||!confirmation||fields.some(k=>confirmation[k]!==review[k])||(expectedRosterCount!==undefined&&expectedRosterCount!==review.rosterCount))throw Error('Stale review or concurrent publication');
 if(previousDigest===review.digest)throw Error('Matching current publication; no new request permitted');
 const publicationId='pub_once_'+createHash('sha256').update(JSON.stringify([r.schoolId,r.classId,r.subjectId,r.examId,r.actorUid,review.digest,expectedPreviousId])).digest('hex');
 const loadAuthoritative=async input=>{
  const result=await r.loadAuthoritative(input);
  verifyClassReviewConfirmation({confirmation,authoritativeInput:result});
  return result;
 };
 const options={...r,loadAuthoritative,confirmation,expectedPreviousId,publicationId};
 await stageTrustedClassMarks(options);
 const committed=await commitTrustedOfficialClassPublication(options);
 return Object.freeze({...committed,emulatorOnly:true});
}

// Accept the exact read-only operator packet without accepting a caller's
// reviewer UID. This bridge remains emulator-only, not a production executor.
export async function executeReviewedOperatorPacket(args){
 requireEmulator(args);
 const {firestore,projectId,schoolId,packet,approval}=args;
 if(approval!=='PUBLISH REVIEWED SYNTHETIC CLASS')throw Error('Explicit emulator operator approval required');
 if(Object.keys(args).sort().join(',')!=='approval,firestore,packet,projectId,schoolId'||!packet||
    Object.keys(packet).sort().join(',')!=='confirmation,expectedPreviousId,rosterCount'||
    !packet.confirmation||Object.keys(packet.confirmation).sort().join(',')!==[...fields].sort().join(',')||
    !Number.isSafeInteger(packet.rosterCount)||packet.rosterCount<1||packet.rosterCount>1500)
  throw Error('Exact operator packet required');
 const {confirmation,expectedPreviousId,rosterCount}=packet;
 const {classId,subjectId,examId}=confirmation;
 if(typeof schoolId!=='string'||!/^\d{5,20}$/.test(schoolId)||confirmation.schoolId!==schoolId||
    confirmation.format!=='smss-v47-class-review-digest-v1'||confirmation.digestAlgorithm!=='sha256'||
    !/^[a-f0-9]{64}$/.test(confirmation.digest??'')||
    !/^s[a-f0-9]{64}$/.test(confirmation.settingsRevision??'')||
    !/^r[a-f0-9]{64}$/.test(confirmation.rosterRevision??'')||
    !['1st','2nd','3rd','final'].includes(examId)||
    !(expectedPreviousId===null||typeof expectedPreviousId==='string'&&/^[A-Za-z0-9_-]{8,128}$/.test(expectedPreviousId)))
  throw Error('Exact operator packet scope required');
 const id=completeClassDraftId({classId,subjectId,examId});
 const root=firestore.doc('schools/'+schoolId);
 const actorUid=await firestore.runTransaction(async tx=>{
  const school=await tx.get(root);
  if(!school.exists||school.data()?.id!==schoolId||school.data()?.active!==true||school.data()?.rosterManifestMode!=='ready')throw Error('Active ready school required');
  const draft=await tx.get(root.collection('class_mark_drafts').doc(id));
  const data=draft.exists?draft.data():null;
  if(!data||data.schoolId!==schoolId||data.classId!==classId||data.subjectId!==subjectId||data.examId!==examId||
     !Number.isSafeInteger(data.revision)||data.revision<1)throw Error('Exact saved draft required');
  const review=await tx.get(root.collection('class_mark_draft_reviews').doc(id).collection('revisions').doc('r'+data.revision));
  const uid=review.exists?review.data()?.reviewedBy:null;
  if(typeof uid!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(uid))throw Error('Exact current private review required');
  return uid;
 },{readOnly:true});
 // Existing executor independently checks active school Admin membership,
 // current review, settings, roster, digest, expected pointer and all marks
 // again. A race or changed reviewer cannot bypass its transaction checks.
 return executeOneShotPublication({firestore,projectId,schoolId,classId,subjectId,examId,actorUid,
  confirmation,expectedPreviousId,expectedRosterCount:rosterCount,approval});
}
