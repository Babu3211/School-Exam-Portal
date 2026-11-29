// Firebase-only private immutable class review. No official publication,
// trusted-server substitute, or permission to publish grades.
import {completeClassDraftId} from './complete-class-draft-document.mjs';
import {verifyStoredCompleteClassDraft} from './restore-complete-class-draft.mjs';
import {validateSchoolId} from './school-paths.mjs';
import {validateConfiguredMarkComponents} from './configured-mark-preflight.mjs';
import {loadCompleteClassRoster} from './complete-class-roster.mjs';
import {isActiveEnrolledStudent} from './student-enrollment-status.mjs';
import {sameMarkJson} from './mark-json-equality.mjs';

export async function savePrivateClassReview({db,api,auth,actor,schoolId,classId,subjectId,examId,expectedRevision,confirmed=false,assertCurrent}){
 validateSchoolId(schoolId);
 const uid=auth?.currentUser?.uid;
 if(!uid||actor?.uid!==uid||actor.schoolId!==schoolId||actor.role!=='school_admin'||actor.active!==true||typeof assertCurrent!=='function'||confirmed!==true||!Number.isSafeInteger(expectedRevision)||expectedRevision<1||expectedRevision>1000000001)throw Error('Explicit School Admin review of current Draft required');
 for(const method of ['doc','getDocsFromServer','getDocFromServer','runTransaction','serverTimestamp'])if(typeof api?.[method]!=='function')throw Error('Server-only Firebase review methods required');
 const check=()=>{assertCurrent();if(auth.currentUser?.uid!==uid||actor.uid!==uid||actor.schoolId!==schoolId||actor.role!=='school_admin'||actor.active!==true)throw Error('School session changed')};
 const id=completeClassDraftId({classId,subjectId,examId}),revisionId='r'+expectedRevision;
 const scope={schoolId,classId,subjectId,examId};
 const ref=(...p)=>api.doc(db,'schools',schoolId,...p);
 const reviewRef=ref('class_mark_draft_reviews',id,'revisions',revisionId);
 const roster=async()=>{
  check();const result=await loadCompleteClassRoster({db,api:{...api,getDocs:api.getDocsFromServer},actor,schoolId,classId});
  check();if(result.students.some(s=>!isActiveEnrolledStudent(s)))throw Error('Active full class roster required');return result.studentIds;
 };
 const ids=await roster();
 const result=await api.runTransaction(db,async tx=>{
  const [school,member,subject,settings,source,review]=await Promise.all([tx.get(ref()),tx.get(ref('members',uid)),tx.get(ref('subjects',subjectId)),tx.get(ref('mark_settings',id)),tx.get(ref('class_mark_drafts',id)),tx.get(reviewRef)]);
  check();
  const sc=school.data(),mem=member.data(),sub=subject.data(),config=settings.data(),draft=source.data();
  if(!school.exists()||sc?.id!==schoolId||sc.active!==true||!member.exists()||mem?.uid!==uid||mem.schoolId!==schoolId||mem.active!==true||mem.role!=='school_admin')throw Error('Active School Admin required');
  if(!subject.exists()||sub?.schoolId!==schoolId||sub.class!==classId||sub.active!==true||!settings.exists()||config?.id!==id)throw Error('Active subject and settings required');
  validateConfiguredMarkComponents(config,scope);
  if(!source.exists()||draft?.revision!==expectedRevision)throw Error('Draft revision changed; reload');
  verifyStoredCompleteClassDraft({...scope,settings:{...config,settingsId:id},expectedStudentIds:ids,stored:draft});
  if(review.exists()){
   const old=review.data();
   if(old?.format!=='smss-v47-private-class-review-v1'||old.schoolId!==schoolId||old.draftId!==id||old.draft?.revision!==expectedRevision||old.draft.updatedBy!==draft.updatedBy||!sameMarkJson(old.draft.entries,draft.entries)||!sameMarkJson(old.components,config.components))throw Error('Conflicting immutable review; no overwrite');
   return {alreadySaved:true};
  }
  tx.set(reviewRef,{format:'smss-v47-private-class-review-v1',schoolId,draftId:id,draft,components:config.components,reviewedBy:uid,reviewedAt:api.serverTimestamp()});
  return {alreadySaved:false};
 });
 // A committed review is historical and cannot be undone by a failed
 // post-commit read. Do not claim current-roster validity on a failed check.
 try{
  const [snap,latestIds]=await Promise.all([api.getDocFromServer(reviewRef),roster()]);
  check();
  const data=snap.data();
  if(!snap.exists()||data?.format!=='smss-v47-private-class-review-v1'||data.schoolId!==schoolId||data.draftId!==id||data.draft?.revision!==expectedRevision||!sameMarkJson(latestIds,ids))throw Error('Review or roster changed');
  verifyStoredCompleteClassDraft({...scope,settings:{...scope,active:true,settingsId:id,components:data.components},expectedStudentIds:latestIds,stored:data.draft});
 }catch(error){return Object.freeze({...scope,revisionId,revision:expectedRevision,reviewSaved:true,reviewReverified:false,alreadySaved:result.alreadySaved,publicationAllowed:false,warning:'Review may be stored; reload and verify before further use.'})}
 return Object.freeze({...scope,revisionId,revision:expectedRevision,reviewSaved:true,reviewReverified:true,alreadySaved:result.alreadySaved,publicationAllowed:false});
}
