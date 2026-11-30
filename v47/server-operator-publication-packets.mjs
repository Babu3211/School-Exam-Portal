// Read-only operator packet; no staging, commit, or publication API import.
import {createAdminClassPublicationReaders} from './server-publication-authoritative-loader.mjs';
import {fingerprintConfiguredClassReview} from './server-class-review-fingerprint.mjs';
import {officialClassPointerId} from './server-publication-authoritative-preflight.mjs';
import {completeClassDraftId} from './complete-class-draft-document.mjs';
import {planTrustedPublicationQueue} from './server-trusted-publication-queue-plan.mjs';
const fields=['format','schoolId','classId','subjectId','examId','settingsRevision','rosterRevision','digestAlgorithm','digest'];
// Inspect a small bounded set of existing drafts only, not the old settings
// migration proposals. Never use a supplied reviewer identity as authority.
export async function prepareOperatorPublicationPackets({firestore,schoolId,maxDrafts=5}){
 if(typeof schoolId!=='string'||!/^\d{5,20}$/.test(schoolId)||!Number.isInteger(maxDrafts)||maxDrafts<1||maxDrafts>5)throw Error('Bounded school scope required');
 const school=firestore.doc('schools/'+schoolId);
 const inventory=await firestore.runTransaction(async tx=>{
  const s=await tx.get(school);
  if(!s.exists||s.data().id!==schoolId||s.data().active!==true||s.data().rosterManifestMode!=='ready')throw Error('Active ready school required');
  const q=school.collection('class_mark_drafts').orderBy('__name__').limit(maxDrafts+1).select('schoolId','classId','subjectId','examId','revision');
  const snap=await tx.get(q);
  return {more:snap.docs.length>maxDrafts,docs:snap.docs.slice(0,maxDrafts).map(d=>({id:d.id,...d.data()}))};
 },{readOnly:true});
 const packets=[],blocked=[];
 for(const d of inventory.docs){
  const scope={schoolId,classId:d.classId,subjectId:d.subjectId,examId:d.examId};
  if(d.schoolId!==schoolId||!['1st','2nd','3rd','final'].includes(d.examId)||!Number.isSafeInteger(d.revision)||d.revision<1){blocked.push('invalid_or_outside_term_scope');continue}
  try{
   if(completeClassDraftId(scope)!==d.id)throw Error('Draft identity mismatch');
   const packet=await firestore.runTransaction(async tx=>{
    const review=await tx.get(school.collection('class_mark_draft_reviews').doc(d.id).collection('revisions').doc('r'+d.revision));
    const uid=review.exists?review.data()?.reviewedBy:null;
    if(typeof uid!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(uid))throw Error('Private review missing');
    const reader=createAdminClassPublicationReaders({firestore,...scope,actorUid:uid,requirePrivateReview:true});
    const input=await reader.loadTransactionalAuthoritative({...scope,uid,transaction:tx});
    const confirmation=fingerprintConfiguredClassReview(input);
    const pointer=await tx.get(school.collection('official_marks_pointers').doc(officialClassPointerId(scope)));
    const previous=pointer.exists?pointer.data():null;
    if(previous&&(Object.entries(scope).some(([k,v])=>previous[k]!==v)||!/^[A-Za-z0-9_-]{8,128}$/.test(previous.publicationId??'')))throw Error('Pointer invalid');
    // No pupil identities, marks, or reviewer UID leave this transaction.
    return {confirmation:Object.fromEntries(fields.map(k=>[k,confirmation[k]])),expectedPreviousId:previous?.publicationId??null,rosterCount:confirmation.rosterCount};
   },{readOnly:true});
   packets.push(packet);
  }catch(e){if(e?.code!==undefined)throw e;blocked.push('authoritative_review_not_ready')}
 }
 const queue=planTrustedPublicationQueue({jobs:packets.map(p=>({...p.confirmation,rosterCount:p.rosterCount}))});
 return {schoolId,inspected:inventory.docs.length,more:inventory.more,ready:packets.length,blocked,packets,queue,readOnly:true,publicationAuthorized:false,writeAuthorized:false};
}
