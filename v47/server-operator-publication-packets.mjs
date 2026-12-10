// Read-only operator packet; no staging, commit, or publication API import.
import {createAdminClassPublicationReaders} from './server-publication-authoritative-loader.mjs';
import {fingerprintConfiguredClassReview} from './server-class-review-fingerprint.mjs';
import {officialClassPointerId} from './server-publication-authoritative-preflight.mjs';
import {completeClassDraftId} from './complete-class-draft-document.mjs';
import {planTrustedPublicationQueue} from './server-trusted-publication-queue-plan.mjs';
const fields=['format','schoolId','classId','subjectId','examId','settingsRevision','rosterRevision','digestAlgorithm','digest'];
// Inspect a small bounded set of existing drafts only, not the old settings
// migration proposals. Never use a supplied reviewer identity as authority.
export async function prepareOperatorPublicationPackets({firestore,schoolId,maxDrafts=5,afterDraftId=null}){
 if(typeof schoolId!=='string'||!/^\d{5,20}$/.test(schoolId)||!Number.isInteger(maxDrafts)||maxDrafts<1||maxDrafts>5)throw Error('Bounded school scope required');
 if(afterDraftId!==null&&(typeof afterDraftId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(afterDraftId)))throw Error('Invalid draft cursor');
 const school=firestore.doc('schools/'+schoolId);
 const inventory=await firestore.runTransaction(async tx=>{
  const s=await tx.get(school);
  if(!s.exists||s.data().id!==schoolId||s.data().active!==true||s.data().rosterManifestMode!=='ready')throw Error('Active ready school required');
  let q=school.collection('class_mark_drafts').orderBy('__name__');
  if(afterDraftId!==null)q=q.startAfter(afterDraftId);
  q=q.limit(maxDrafts+1).select('schoolId','classId','subjectId','examId','revision');
  const snap=await tx.get(q);
  const more=snap.docs.length>maxDrafts,selected=snap.docs.slice(0,maxDrafts);
  // Use snapshot document identity, never a data field as a continuation cursor.
  const nextDraftId=more?selected.at(-1).id:null;
  if(nextDraftId!==null&&!/^[A-Za-z0-9_-]{1,128}$/.test(nextDraftId))throw Error('Invalid stored draft cursor');
  return {more,nextDraftId,docs:selected.map(d=>({...d.data(),id:d.id}))};
 },{readOnly:true});
 const packets=[],blocked=[],pendingReviews=[];
 for(const d of inventory.docs){
  const scope={schoolId,classId:d.classId,subjectId:d.subjectId,examId:d.examId};
  if(d.schoolId!==schoolId||typeof d.classId!=='string'||!/^(?:[1-9]|10)$/.test(d.classId)||!['1st','2nd','3rd','final'].includes(d.examId)||!Number.isSafeInteger(d.revision)||d.revision<1){blocked.push('invalid_or_outside_term_scope');continue}
  try{
   if(completeClassDraftId(scope)!==d.id)throw Error('Draft identity mismatch');
   const packet=await firestore.runTransaction(async tx=>{
    const review=await tx.get(school.collection('class_mark_draft_reviews').doc(d.id).collection('revisions').doc('r'+d.revision));
    const uid=review.exists?review.data()?.reviewedBy:null;
    if(!review.exists)return {pendingPrivateReview:true};
    if(typeof uid!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(uid))throw Error('Private review invalid');
    const reader=createAdminClassPublicationReaders({firestore,...scope,actorUid:uid,requirePrivateReview:true});
    const input=await reader.loadTransactionalAuthoritative({...scope,uid,transaction:tx});
    const confirmation=fingerprintConfiguredClassReview(input);
    const pointer=await tx.get(school.collection('official_marks_pointers').doc(officialClassPointerId(scope)));
    const previous=pointer.exists?pointer.data():null;
    if(previous&&(Object.entries(scope).some(([k,v])=>previous[k]!==v)||!/^[A-Za-z0-9_-]{8,128}$/.test(previous.publicationId??'')||!/^[a-f0-9]{64}$/.test(previous.digest??'')||!Number.isSafeInteger(previous.rosterCount)||previous.rosterCount<1||previous.rosterCount>1500))throw Error('Pointer invalid');
    // A matching current pointer is not a new publication candidate. Do not
    // assert committed integrity here; that is the separate official reader.
    if(previous?.digest===confirmation.digest)return null;
    // No pupil identities, marks, or reviewer UID leave this transaction.
    return {confirmation:Object.fromEntries(fields.map(k=>[k,confirmation[k]])),expectedPreviousId:previous?.publicationId??null,rosterCount:confirmation.rosterCount};
   },{readOnly:true});
   if(packet?.pendingPrivateReview===true){blocked.push('authoritative_review_not_ready');pendingReviews.push({classId:scope.classId,subjectId:scope.subjectId,examId:scope.examId,revision:d.revision,nextAction:'school_admin_private_review'});}
   else if(packet===null)blocked.push('matching_current_pointer_no_new_request');else packets.push(packet);
  }catch(e){if(e?.code!==undefined)throw e;blocked.push('authoritative_review_not_ready')}
 }
 const queue=planTrustedPublicationQueue({jobs:packets.map(p=>({...p.confirmation,rosterCount:p.rosterCount}))});
 return {schoolId,inspected:inventory.docs.length,more:inventory.more,nextDraftId:inventory.nextDraftId,ready:packets.length,blocked,pendingReviews,packets,queue,readOnly:true,publicationAuthorized:false,writeAuthorized:false};
}
