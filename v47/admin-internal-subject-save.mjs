import {isElectiveSubject,refreshElectiveRosterManifests} from './elective-roster-manifest.mjs';
// One authorized Admin Save action, using existing verified transactions.
// Private draft, review and internal ledger commit remain separate transactions;
// an interruption must never be described as a successful final Save.
import {completeClassDraftId,CLASS_DRAFT_FORMAT} from './complete-class-draft-document.mjs';
import {verifyStoredCompleteClassDraft} from './restore-complete-class-draft.mjs';
import {inspectConfiguredClassMarks} from './configured-mark-preflight.mjs';
import {savePrivateClassReview,loadCurrentPrivateClassReview,sameDraftSnapshot} from './private-class-draft-review.mjs';
import {saveReviewedClass,readReviewedClass} from './spark-reviewed-class-save.mjs';
import {reviewedSaveReportAvailable} from './spark-reviewed-save-source.mjs';

export function canFinalizeAdminSubject({school,actor,classId,examId,loadedContext}){
 return actor?.role==='school_admin'&&!!loadedContext&&Number.isSafeInteger(loadedContext.rosterVersion)&&loadedContext.rosterVersion>0&&(!loadedContext.electiveStudentIds||['9','10','11','12'].includes(String(classId)))&&reviewedSaveReportAvailable({school,actor,classId,term:examId})&&school.academicWriteFrozen!==true;
}

export async function verifyAdminInternalSaveEnabled({db,api,actor,context,loadedContext,check}){
 check();
 const school=await api.getDocFromServer(api.doc(db,'schools',context.schoolId));check();
 if(!school.exists()||!canFinalizeAdminSubject({school:school.data(),actor,...context,loadedContext}))throw Error('School-internal Save eligibility changed; reload');
}

export async function finalizeVerifiedAdminSubject({db,api,auth,actor,context,settings,studentIds,drafts,revision,check,onlyNew=false}){
 check();
 // Keep the independent, existing Admin review and reviewed-save
 // transactions. Never widen permissions or write an official pointer.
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
 // Retry after an interrupted post-Draft workflow must not increment the
 // internal ledger revision twice for the same already-saved class Draft.
 // A Teacher's own Save counts its revisions separately: the same number there is not this Draft.
 if(prior?.draft?.revision===revision&&prior.draft.format===CLASS_DRAFT_FORMAT){
  if(prior.schoolId!==context.schoolId||prior.classId!==context.classId||prior.subjectId!==context.subjectId||prior.examId!==context.examId||!sameDraftSnapshot(prior.draft,snapshot))throw Error('Existing internal Ledger revision does not match the verified Draft; reload and inspect');
  const existing=await readReviewedClass(args);check();
  if(existing.revision!==revision||existing.saveRevision!==prior.saveRevision||existing.rosterCount!==studentIds.length||existing.publicationAllowed!==false)throw Error('Existing internal Ledger revision could not be verified; reload');
  return existing;
 }
 // Bringing earlier marks in never replaces what someone has saved meanwhile.
 if(onlyNew&&prior)throw Error('Marks are already in the Main Ledger; reload');
 // Classes 9/10 optional subject: keep the elective roster (from student choices) current first.
 if(['9','10'].includes(context.classId)&&studentIds.length){
  const sub=await api.getDocFromServer(api.doc(db,'schools',context.schoolId,'subjects',context.subjectId));check();
  if(sub.exists()&&isElectiveSubject(context.classId,sub.data().name))await refreshElectiveRosterManifests({db,api,auth,actor,schoolId:context.schoolId,classId:context.classId,check});
 }
 const reviewed=await savePrivateClassReview({...args,expectedRevision:revision,confirmed:true,expectedDraftSnapshot:snapshot});check();
 if(reviewed.reviewReverified!==true)throw Error('Review status uncertain; reload');
 const confirmed=await loadCurrentPrivateClassReview({...args,expectedRevision:revision});check();
 if(confirmed.privateReviewVerified!==true||confirmed.publicationAllowed!==false)throw Error('Review verification failed');
 const saved=await saveReviewedClass({...args,expectedDraftRevision:revision,expectedSaveRevision:prior?.saveRevision??0,expectedDraftSnapshot:snapshot});check();
 const ledger=await readReviewedClass(args);check();
 if(ledger.revision!==revision||ledger.saveRevision!==saved.saveRevision||ledger.rosterCount!==studentIds.length||ledger.publicationAllowed!==false)throw Error('Ledger Save verification incomplete; reload');
 return ledger;
}
