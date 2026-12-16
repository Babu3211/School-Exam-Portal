import {electiveSlotForSubject} from './elective-roster-review.mjs';
import {verifyStoredTeacherClassDraft} from './teacher-class-draft.mjs';
import {sameMarkJson} from './mark-json-equality.mjs';
import {tryReadyClassDraftSave} from './save-ready-class-draft.mjs';
// Isolated V47 Firestore class-DRAFT save: one compare-and-swap document,
// not an official mark, publication or grade. No per-student mark writes.
// Requires current authenticated School Admin and complete authoritative roster.
import {verifySchoolSession} from './verified-school-session.mjs';
import {loadDraftRoster,sameDraftRoster,recheckDraftRosterTransaction} from './draft-roster-source.mjs';
import {isActiveEnrolledStudent} from './student-enrollment-status.mjs';
import {validateConfiguredMarkComponents} from './configured-mark-preflight.mjs';
import {completeClassDraftId,prepareCompleteClassDraft} from './complete-class-draft-document.mjs';
import {validateSchoolId} from './school-paths.mjs';
/** The transaction was acknowledged, but the current roster/session/saved
 * revision cannot be confirmed. Never treat this as rollback or retry blindly. */
export class ClassDraftPostSaveReviewError extends Error {
 constructor({revision,rosterCount,cause}){
  super('Class Draft revision '+revision+' may be saved, but post-commit verification failed; reload the class and saved revision before retrying.');
  this.name='ClassDraftPostSaveReviewError';
  this.revision=revision;
  this.rosterCount=rosterCount;
  this.committed=true;
  this.reviewRequired=true;
  this.cause=cause;
 }
}
// The legacy full-class path cannot validate subject-specific elective enrollment.
// Require the ready-mode pinned roster, including inside the transaction.
function assertLegacyNonElective(classId,subjectName){
 if(['11','12'].includes(classId)||['9','10'].includes(classId)&&electiveSlotForSubject(subjectName))
  throw Object.assign(Error('Elective Draft requires verified subject-specific roster'),{code:'smss/elective-roster-required'});
}
export async function saveVerifiedCompleteClassDraft({
 db,api,auth,actor,schoolId,classId,subjectId,examId,drafts,expectedRevision=0,reviewedTeacher=null,loadedContext=null,assertCurrent=()=>{}
}){
 validateSchoolId(schoolId);
 if(!db||!api||['doc','getDoc','runTransaction','serverTimestamp'].some(name=>typeof api[name]!=='function'))
  throw Error('Firestore draft transaction methods required');
 const uid=auth?.currentUser?.uid;
 if(typeof uid!=='string'||uid!==actor?.uid||actor?.role!=='school_admin'||actor?.active!==true||
    actor?.schoolId!==schoolId)throw Error('Authenticated School Admin required');
 if(typeof assertCurrent!=='function')throw Error('Session check required');
 if(reviewedTeacher!==null&&(!/^[A-Za-z0-9_-]{1,128}$/.test(reviewedTeacher.teacherUid??'')||reviewedTeacher.teacherUid===uid||!Number.isSafeInteger(reviewedTeacher.revision)||reviewedTeacher.revision<1||!Array.isArray(reviewedTeacher.components)||expectedRevision!==0))throw Error('Reviewed Teacher Draft and create-only target required');
 const source=reviewedTeacher===null?null:structuredClone(reviewedTeacher);
 const identity=Object.freeze({uid,schoolId,actor});
 const check=()=>{
  assertCurrent();
  if(auth?.currentUser?.uid!==identity.uid||actor!==identity.actor||
     actor.uid!==identity.uid||actor.role!=='school_admin'||actor.active!==true||
     actor.schoolId!==identity.schoolId)throw Error('School Admin session changed; nothing saved');
 };
 if(!source||loadedContext?.electiveStudentIds){
  const ready=await tryReadyClassDraftSave({db,api,actor,schoolId,classId,subjectId,examId,drafts,expectedRevision,loadedContext,reviewedTeacher:source,check,postCommitError:(planned,cause)=>new ClassDraftPostSaveReviewError({revision:planned.data.revision,rosterCount:planned.rosterCount,cause})});
  if(ready)return ready;
  if(source)throw Error('Verified elective copy requires ready roster');
 }
 const ref=(collection,id)=>api.doc(db,'schools',schoolId,collection,id);
 const id=completeClassDraftId({classId,subjectId,examId});
 const schoolRef=api.doc(db,'schools',schoolId);
 const memberRef=ref('members',uid),subjectRef=ref('subjects',subjectId),
       settingsRef=ref('mark_settings',id),draftRef=ref('class_mark_drafts',id);
 const readDocument=async path=>{
  const snap=await api.getDoc(api.doc(db,...path.split('/')));
  return snap.exists()?snap.data():null;
 };
 const verify=async()=>{
  check();
  const session=await verifySchoolSession({schoolId,uid,readDocument});
  check();
  if(session.role!=='school_admin')throw Error('School Admin membership revoked');
 };
 await verify();
 const [subjectSnap,settingsSnap]=await Promise.all([api.getDoc(subjectRef),api.getDoc(settingsRef)]);
 check();
 if(!subjectSnap?.exists()||subjectSnap.data()?.schoolId!==schoolId||
    subjectSnap.data()?.class!==classId||subjectSnap.data()?.active!==true)
  throw Error('Active class subject missing');
 assertLegacyNonElective(classId,subjectSnap.data()?.name);
 if(!settingsSnap?.exists())throw Error('Verified Examination Settings missing');
 const settings={...settingsSnap.data(),settingsId:id};
 validateConfiguredMarkComponents(settings,{schoolId,classId,subjectId,examId});
 const originalComponents=structuredClone(settings.components);
 let roster;
 try{roster=await loadDraftRoster({db,api,actor,schoolId,classId})}
 catch(error){check();throw error}
 check();
 if(roster.students.some(student=>!isActiveEnrolledStudent(student)))
  throw Error('Inactive student in complete class roster');
 await verify();
 const planned=prepareCompleteClassDraft({
  actor,schoolId,classId,subjectId,examId,settings,
  expectedStudentIds:roster.studentIds,drafts,expectedRevision
 });
 check();
 await api.runTransaction(db,async tx=>{
  // Read every required document before any write. A changed revision fails
  // atomically; a current roster/settings recheck is still needed for publication.
  const snapshots=await Promise.all([
   tx.get(schoolRef),tx.get(memberRef),tx.get(subjectRef),
   tx.get(settingsRef),tx.get(draftRef)
  ]);
  check();
  const [school,member,subject,setting,prior]=snapshots;
  if(source){
   const teacherUid=source.teacherUid;
   const [teacherMember,duty,teacherDraft]=await Promise.all([
    tx.get(ref('members',teacherUid)),
    tx.get(ref('teacher_assignments',schoolId+':'+teacherUid+':'+classId+':'+subjectId)),
    tx.get(api.doc(db,'schools',schoolId,'teacher_mark_drafts',teacherUid,'class_drafts',id))
   ]);
   check();
   const t=teacherMember.data(),a=duty.data();
   if(!teacherMember.exists()||t?.uid!==teacherUid||t?.schoolId!==schoolId||t?.role!=='teacher'||t?.active!==true||
     !duty.exists()||a?.uid!==teacherUid||a?.schoolId!==schoolId||a?.classId!==classId||a?.subjectId!==subjectId||a?.active!==true)
    throw Error('Reviewed Teacher assignment changed');
   if(!teacherDraft.exists()||teacherDraft.data()?.revision!==source.revision||!sameMarkJson(source.components,validateConfiguredMarkComponents(settings,{schoolId,classId,subjectId,examId})))throw Error('Reviewed Teacher Draft or Settings changed');
   const verified=verifyStoredTeacherClassDraft({actor:{uid:teacherUid,schoolId,role:'teacher',active:true},schoolId,classId,subjectId,examId,settings,expectedStudentIds:roster.studentIds,stored:teacherDraft.data()});
   const sorted=[...verified.entries].sort((a,b)=>a.studentId<b.studentId?-1:a.studentId>b.studentId?1:0);
   if(!sameMarkJson(sorted,planned.data.entries))throw Error('Reviewed Teacher marks differ from requested copy');
   if(prior.exists())throw Error('Existing Admin Draft retained; copy refused');
  }
  if(!school.exists()||school.data()?.active!==true||school.data()?.id!==schoolId||
     !member.exists()||member.data()?.uid!==uid||member.data()?.schoolId!==schoolId||
     member.data()?.role!=='school_admin'||member.data()?.active!==true)
   throw Error('School Admin permission changed before draft commit');
  if(!subject.exists()||subject.data()?.schoolId!==schoolId||
     subject.data()?.class!==classId||subject.data()?.active!==true)
   throw Error('Subject changed before draft commit');
  assertLegacyNonElective(classId,subject.data()?.name);
  if(!setting.exists()||setting.data()?.id!==id||
     !sameMarkJson(setting.data().components,originalComponents))
   throw Error('Examination Settings changed before draft commit');
  validateConfiguredMarkComponents(setting.data(),{schoolId,classId,subjectId,examId});
  const currentRevision=prior.exists()?prior.data()?.revision:0;
  if(!Number.isSafeInteger(currentRevision)||currentRevision<0||currentRevision!==expectedRevision)
   throw Error('Class draft changed in another session. Reload before saving.');
  if(prior.exists()){
   const priorData=prior.data();
   if(priorData?.state!=='draft'||priorData?.schoolId!==schoolId||
      priorData?.classId!==classId||priorData?.subjectId!==subjectId||
      priorData?.examId!==examId||priorData?.settingsId!==id)
    throw Error('Stored class draft scope or state invalid');
  }
  await recheckDraftRosterTransaction({tx,api,db,school,schoolId,classId,roster});
  check();
  tx.set(draftRef,{...planned.data,updatedAt:api.serverTimestamp()});
 });
 // The write transaction has returned successfully. Network, auth or roster
 // errors here cannot undo that commit. Re-read the exact written revision
 // and the class membership; only then report a verified successful Draft.
 try{
  check();
  const [savedSnap,freshRoster]=await Promise.all([
   api.getDoc(draftRef),
   loadDraftRoster({db,api,actor,schoolId,classId})
  ]);
  check();
  if(!savedSnap?.exists())throw Error('Committed Draft document missing');
  const persisted=savedSnap.data();
  if(persisted?.format!==planned.data.format||
     persisted?.state!=='draft'||persisted?.schoolId!==schoolId||
     persisted?.classId!==classId||persisted?.subjectId!==subjectId||
     persisted?.examId!==examId||persisted?.settingsId!==id||
     persisted?.settingsVersionId!==planned.data.settingsVersionId||
     persisted?.settingsVersion!==planned.data.settingsVersion||
     !sameMarkJson(persisted?.settingsSnapshot,planned.data.settingsSnapshot)||
     persisted?.updatedBy!==uid||persisted?.rosterCount!==planned.rosterCount||
     persisted?.revision!==planned.data.revision||
     !sameMarkJson(persisted.entries,planned.data.entries))
   throw Error('Persisted class Draft revision or entries changed after commit');
  if(!sameDraftRoster(roster,freshRoster)||
     freshRoster.students.some(student=>!isActiveEnrolledStudent(student)))
   throw Error('Class roster changed during Draft Save');
  await verify();
  check();
 }catch(cause){
  throw new ClassDraftPostSaveReviewError({revision:planned.data.revision,
   rosterCount:planned.rosterCount,cause});
 }
 return Object.freeze({
  schoolId,classId,subjectId,examId,rosterCount:planned.rosterCount,
  savedDraft:true,rosterReverified:true,revision:planned.data.revision,updatedBy:uid,
  officialMarksWritten:false,publicationAllowed:false
 });
}
