// One-shot operator publication proof: exact isolated emulator only.
// No hosted HTTP process, browser credential, automatic publication or live
// execution path. Reuse the existing trusted stage and CAS commit services.
import {createHash} from 'node:crypto';
import {createAdminClassPublicationReaders} from './server-publication-authoritative-loader.mjs';
import {fingerprintConfiguredClassReview} from './server-class-review-fingerprint.mjs';
import {verifyClassReviewConfirmation} from './server-class-review-confirmation.mjs';
import {officialClassPointerId} from './server-publication-authoritative-preflight.mjs';
import {stageTrustedClassMarks} from './server-publication-staging-executor.mjs';
import {commitTrustedOfficialClassPublication} from './server-official-publication-commit.mjs';

function readers({firestore,projectId,schoolId,classId,subjectId,examId,actorUid}){
 if(projectId!=='smss-v47-marks-local-ci'||!['127.0.0.1:8081','localhost:8081','[::1]:8081'].includes(process.env.FIRESTORE_EMULATOR_HOST)||firestore?.projectId!==projectId)throw Error('Exact publication emulator required');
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
  return {r,review,expectedPreviousId:pointer.exists?pointer.data().publicationId:null};
 });
}
export async function previewOneShotPublication(args){
 const {review,expectedPreviousId}=await inspect(args);
 return Object.freeze({confirmation:Object.freeze(Object.fromEntries(fields.map(k=>[k,review[k]]))),expectedPreviousId,rosterCount:review.rosterCount,emulatorOnly:true,committed:false});
}
export async function executeOneShotPublication({...args}){
 const {confirmation,expectedPreviousId,approval}=args;
 // Consent is deliberately separate from preview; never auto-confirm.
 if(approval!=='PUBLISH REVIEWED SYNTHETIC CLASS'||!(expectedPreviousId===null||typeof expectedPreviousId==='string'&&/^[A-Za-z0-9_-]{8,128}$/.test(expectedPreviousId)))throw Error('Explicit emulator operator approval required');
 const {r,review,expectedPreviousId:current}=await inspect(args);
 if(current!==expectedPreviousId||!confirmation||fields.some(k=>confirmation[k]!==review[k]))throw Error('Stale review or concurrent publication');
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
