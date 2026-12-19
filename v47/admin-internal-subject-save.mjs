// Eligibility for the isolated direct Admin Main Marks Ledger Save.
// Legacy review helpers remain only for reading older records; the current
// Mark Entry Save handler does not call a private Draft or Review transaction.
import {completeClassDraftId} from './complete-class-draft-document.mjs';
import {verifyStoredCompleteClassDraft} from './restore-complete-class-draft.mjs';
import {inspectConfiguredClassMarks} from './configured-mark-preflight.mjs';
import {savePrivateClassReview,loadCurrentPrivateClassReview} from './private-class-draft-review.mjs';
import {saveReviewedClass,readReviewedClass} from './spark-reviewed-class-save.mjs';
import {reviewedSaveReportAvailable} from './spark-reviewed-save-source.mjs';

export function adminMainLedgerSaveUnavailableReason({school,actor,classId,examId,loadedContext,rosterCount}){
 if(actor?.role!=='school_admin'||actor?.active!==true||actor?.schoolId!==school?.id)return 'Main Ledger Save: active School Admin membership required.';
 if(school?.active!==true||school.rosterManifestMode!=='ready')return 'Main Ledger Save: school must be active with a verified class roster.';
 if(school.sparkReviewedClassSavesEnabled!==true)return 'Main Ledger Save: school Main Ledger access is not enabled.';
 if(school.sparkAdminDirectMainLedgerSaveEnabled!==true)return 'Main Ledger Save: direct complete-class Save is not enabled for this school yet.';
 if(school.academicWriteFrozen===true)return 'Main Ledger Save: academic writes are frozen.';
 if(!/^(?:ECD|LKG|UKG|[1-9]|1[012])$/.test(classId)||!['weekly','monthly','1st','2nd','3rd','final'].includes(examId))return 'Main Ledger Save: selected class or term is unsupported.';
 if(!Number.isSafeInteger(rosterCount)||rosterCount<1||rosterCount>70)return 'Main Ledger Save: class roster must contain 1–70 students.';
 if(loadedContext?.electiveStudentIds&&loadedContext?.nebAssignmentOnly!==true)return 'Main Ledger Save: elective-subject roster needs its separate verified route.';
 if(loadedContext?.nebAssignmentOnly===true){
  const assigned=loadedContext.nebAssignmentStudentIds,full=loadedContext.fullClassStudentIds;
  const validIds=values=>Array.isArray(values)&&values.length>0&&values.length<=70&&values.every(v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v))&&new Set(values).size===values.length;
  const sameIds=(a,b)=>validIds(a)&&validIds(b)&&[...a].sort().every((id,i)=>id===[...b].sort()[i])&&a.length===b.length;
  if(!['11','12'].includes(classId)||!sameIds(assigned,full)||assigned.length!==rosterCount)
   return 'Main Ledger Save: NEB direct Save requires every active class student to be assigned to this subject; subject-subset Save is not enabled.';
 }
 if(!Number.isSafeInteger(loadedContext?.rosterVersion)||loadedContext.rosterVersion<1)return 'Main Ledger Save: verified roster version missing; reload the class.';
 return '';
}
export function canFinalizeAdminSubject({school,actor,classId,examId,loadedContext,rosterCount}){
 return adminMainLedgerSaveUnavailableReason({school,actor,classId,examId,loadedContext,rosterCount})==='';
}

export async function verifyAdminInternalSaveEnabled({db,api,actor,context,loadedContext,rosterCount,check}){
 check();
 const school=await api.getDocFromServer(api.doc(db,'schools',context.schoolId));check();
 if(!school.exists()||!canFinalizeAdminSubject({school:school.data(),actor,...context,loadedContext,rosterCount}))throw Error('School-internal Save eligibility changed; reload');
}

export async function finalizeVerifiedAdminSubject({db,api,auth,actor,context,settings,studentIds,drafts,revision,check}){
 check();
 // Legacy compatibility helper only. The current Mark Entry Save path uses
 // saveAdminMarksToMainLedger and does not call this review/finalize sequence.
 const id=completeClassDraftId(context),args={db,api,auth,actor,...context,assertCurrent:check};
 const snap=await api.getDocFromServer(api.doc(db,'schools',context.schoolId,'class_mark_drafts',id));check();
 if(!snap.exists())throw Error('Saved draft unavailable; reload');
 const snapshot=snap.data(),verified=verifyStoredCompleteClassDraft({...context,settings:settings,expectedStudentIds:studentIds,stored:snapshot});
 const normalized=inspectConfiguredClassMarks({...context,settings:settings,expectedStudentIds:studentIds,drafts:drafts});
 const byId=new Map(verified.entries.map(row=>[row.studentId,row]));
 if(verified.revision!==revision||snapshot.updatedBy!==actor.uid||!normalized.complete||normalized.ready.length!==verified.rosterCount||normalized.ready.some(row=>{
  const actual=byId.get(row.studentId);
  return !actual||actual.isAbsent!==row.isAbsent||(!row.isAbsent&&normalized.components.some(component=>actual.values[component.key]!==row.values[component.key]));
 }))throw Error('Saved marks changed; reload');
 const priorSnap=await api.getDocFromServer(api.doc(db,'schools',context.schoolId,'spark_reviewed_class_saves',id));check();
 const prior=priorSnap.exists()?priorSnap.data():null;
 const reviewed=await savePrivateClassReview({...args,expectedRevision:revision,confirmed:true,expectedDraftSnapshot:snapshot});check();
 if(reviewed.reviewReverified!==true)throw Error('Review status uncertain; reload');
 const confirmed=await loadCurrentPrivateClassReview({...args,expectedRevision:revision});check();
 if(confirmed.privateReviewVerified!==true||confirmed.publicationAllowed!==false)throw Error('Review verification failed');
 const saved=await saveReviewedClass({...args,expectedDraftRevision:revision,expectedSaveRevision:prior?.saveRevision??0,expectedDraftSnapshot:snapshot});check();
 const ledger=await readReviewedClass(args);check();
 if(ledger.revision!==revision||ledger.saveRevision!==saved.saveRevision||ledger.rosterCount!==studentIds.length||ledger.publicationAllowed!==false)throw Error('Ledger Save verification incomplete; reload');
 return ledger;
}
