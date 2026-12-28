import {readUpperSubjectRoster,upperRosterRef} from './upper-subject-roster.mjs';
import {MAX_CLASS_STUDENTS} from './class-size-limit.mjs';
import {electiveSlotForSubject} from './elective-roster-review.mjs';
import {readElectiveDraftCatalogue,recheckElectiveDraftRoster} from './elective-draft-transaction.mjs';
// Firebase-only private immutable class review. No official publication,
// trusted-server substitute, or permission to publish grades.
import {completeClassDraftId} from './complete-class-draft-document.mjs';
import {verifyStoredCompleteClassDraft} from './restore-complete-class-draft.mjs';
import {validateSchoolId} from './school-paths.mjs';
import {validateConfiguredMarkComponents} from './configured-mark-preflight.mjs';
import {loadDraftRoster,sameDraftRoster,recheckDraftRosterTransaction} from './draft-roster-source.mjs';
import {isActiveEnrolledStudent} from './student-enrollment-status.mjs';
import {sameMarkJson} from './mark-json-equality.mjs';
import {verifyStoredTeacherClassDraft,sameTeacherDraftEntries} from './teacher-class-draft.mjs';

// Rules require the immutable review to equal the exact source Draft, not
// merely normalized marks. Compare Firestore timestamps at nanosecond
// precision; toMillis() can collapse distinct timestamps.
export function sameDraftSnapshot(a,b){
 if(!a||!b||typeof a!=='object'||typeof b!=='object')return false;
 const {updatedAt:at,...av}=a,{updatedAt:bt,...bv}=b;
 const valid=t=>t&&Number.isSafeInteger(t.seconds)&&Number.isInteger(t.nanoseconds)&&t.nanoseconds>=0&&t.nanoseconds<1000000000;
 return !!valid(at)&&!!valid(bt)&&at.seconds===bt.seconds&&at.nanoseconds===bt.nanoseconds&&sameMarkJson(av,bv);
}


// Resolve the subject from authoritative records. For electives, pin the
// complete ready-class manifest, catalogue and selections; the transaction
// re-reads every dependency before recording or verifying a private review.
async function privateReviewRoster({db,api,actor,schoolId,classId,subjectId,check}){
 check();
 // Class list, subject and the subject's own student list are asked for side by side (one trip).
 const lists=['9','10','11','12'].includes(classId);
 const [full,snap,readList]=await Promise.all([
  loadDraftRoster({db,api:{...api,getDocs:api.getDocsFromServer},actor,schoolId,classId}),
  lists?api.getDocFromServer(api.doc(db,'schools',schoolId,'subjects',subjectId)):null,
  // Refused in a legacy school, where it is not needed: the refusal counts only if the list is looked at below.
  ['9','10'].includes(classId)?api.getDocFromServer(upperRosterRef(api,db,schoolId,classId,subjectId)).then(s=>()=>s,e=>()=>{throw e}):null]);
 check();if(full.count>MAX_CLASS_STUDENTS)throw new RangeError('A class may have at most 100 students for private Draft review.');if(full.students.some(s=>!isActiveEnrolledStudent(s)))throw Error('Active full class roster required');
 if(!lists)return full;
 const sub=snap.data();
 if(!snap.exists()||sub?.schoolId!==schoolId||sub.class!==classId||sub.active!==true)throw Error('Active subject required');
 if(!['11','12'].includes(classId)&&!electiveSlotForSubject(sub.name)&&!(full.mode==='ready'&&await readUpperSubjectRoster({db,api,schoolId,classId,subjectId,get:async()=>readList()})))return full;
 check();
 const catalogue=await readElectiveDraftCatalogue({db,api,schoolId,classId,check});
 const evidence=await recheckElectiveDraftRoster({db,api,get:r=>api.getDocFromServer(r),schoolId,classId,subjectId,roster:full,catalogue,check});
 return {...full,electiveEvidence:evidence,fullRoster:full,studentIds:evidence.studentIds};
}
function sameReviewRoster(a,b){
 return sameDraftRoster(a.fullRoster??a,b.fullRoster??b)&&sameMarkJson(a.electiveEvidence??null,b.electiveEvidence??null);
}
async function recheckPrivateReviewRoster({tx,api,db,school,schoolId,classId,subjectId,subject,roster,check}){
 const full=roster.fullRoster??roster,slot=['9','10'].includes(classId)&&!!electiveSlotForSubject(subject.name);
 const [list]=await Promise.all([
  ['9','10'].includes(classId)&&!slot&&full.mode==='ready'?readUpperSubjectRoster({db,api,schoolId,classId,subjectId,get:r=>tx.get(r)}):null,
  recheckDraftRosterTransaction({tx,api,db,school,schoolId,classId,roster:full})]);
 const elective=['11','12'].includes(classId)||slot||!!list;
 if(elective!==!!roster.electiveEvidence)throw Error('Subject enrollment scope changed; reload');
 if(elective){
  const current=await recheckElectiveDraftRoster({db,api,get:r=>tx.get(r),schoolId,classId,subjectId,roster:roster.fullRoster,catalogue:roster.electiveEvidence.catalogue,check});
  if(!sameMarkJson(current,roster.electiveEvidence))throw Error('Elective enrollment changed during review');
 }
 check();
}

export async function savePrivateClassReview({db,api,auth,actor,schoolId,classId,subjectId,examId,expectedRevision,confirmed=false,expectedDraftSnapshot=null,expectedTeacherReview=null,assertCurrent}){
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
  return privateReviewRoster({db,api,actor,schoolId,classId,subjectId,check});
 };
 const initialRoster=await roster(),ids=initialRoster.studentIds;
 const result=await api.runTransaction(db,async tx=>{
  const [school,member,subject,settings,source,review]=await Promise.all([tx.get(ref()),tx.get(ref('members',uid)),tx.get(ref('subjects',subjectId)),tx.get(ref('mark_settings',id)),tx.get(ref('class_mark_drafts',id)),tx.get(reviewRef)]);
  check();
  const sc=school.data(),mem=member.data(),sub=subject.data(),config=settings.data(),draft=source.data();
  if(!school.exists()||sc?.id!==schoolId||sc.active!==true||!member.exists()||mem?.uid!==uid||mem.schoolId!==schoolId||mem.active!==true||mem.role!=='school_admin')throw Error('Active School Admin required');
  if(!subject.exists()||sub?.schoolId!==schoolId||sub.class!==classId||sub.active!==true||!settings.exists()||config?.id!==id)throw Error('Active subject and settings required');
  const components=validateConfiguredMarkComponents(config,scope);
  if(!source.exists()||draft?.revision!==expectedRevision)throw Error('Draft revision changed; reload');
  if(expectedDraftSnapshot!==null&&!sameDraftSnapshot(expectedDraftSnapshot,draft))throw Error('Reviewed Admin Draft snapshot changed; reload');
  const current=verifyStoredCompleteClassDraft({...scope,settings:{...config,settingsId:id},expectedStudentIds:ids,stored:draft});
  // The same-page Teacher review pins the source at confirmation. Re-read
  // the teacher, assignment and source within the SAME transaction as the
  // private review creation; even an otherwise valid newer revision must stop.
  if(expectedTeacherReview!==null){
   const t=expectedTeacherReview,teacherUid=t.teacherUid;
   if(expectedDraftSnapshot===null||t.found!==true||t.reviewOnly!==true||t.publicationAllowed!==false||
      Object.entries(scope).some(([k,v])=>t[k]!==v)||typeof teacherUid!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(teacherUid)||
      !Number.isSafeInteger(t.revision)||t.revision<1||t.rosterCount!==ids.length||!Array.isArray(t.entries)||!sameMarkJson(t.components,components))
     throw Error('Teacher review snapshot or Settings changed; reload');
   const [teacher,duty,teacherDraft]=await Promise.all([tx.get(ref('members',teacherUid)),tx.get(ref('teacher_assignments',[schoolId,teacherUid,classId,subjectId].join(':'))),tx.get(ref('teacher_mark_drafts',teacherUid,'class_drafts',id))]);check();
   const m=teacher.data(),a=duty.data(),stored=teacherDraft.data();
   if(!teacher.exists()||m?.uid!==teacherUid||m.schoolId!==schoolId||m.role!=='teacher'||m.active!==true||
      !duty.exists()||a?.uid!==teacherUid||a.schoolId!==schoolId||a.classId!==classId||a.subjectId!==subjectId||a.active!==true||
      !teacherDraft.exists()||stored?.revision!==t.revision)throw Error('Teacher Draft or assignment changed; reload');
   const verified=verifyStoredTeacherClassDraft({...scope,actor:{uid:teacherUid,schoolId,role:'teacher',active:true},settings:{...config,settingsId:id},expectedStudentIds:ids,stored});
   const reviewed=t.entries.map(({studentName,...entry})=>entry);
   if(!sameTeacherDraftEntries(verified.entries,reviewed))throw Error('Teacher Draft marks changed; reload');
   const byId=new Map(current.entries.map(entry=>[entry.studentId,entry]));
   if(verified.entries.some(entry=>!sameMarkJson(entry,byId.get(entry.studentId))))throw Error('Admin Draft no longer matches reviewed Teacher Draft');
  }
  await recheckPrivateReviewRoster({tx,api,db,school,schoolId,classId,subjectId,subject:sub,roster:initialRoster,check});
  if(review.exists()){
   const old=review.data();
   if(old?.format!=='smss-v47-private-class-review-v1'||old.schoolId!==schoolId||old.draftId!==id||old.draft?.revision!==expectedRevision||!sameDraftSnapshot(old.draft,draft)||!sameMarkJson(old.components,config.components))throw Error('Conflicting immutable review; no overwrite');
   return {alreadySaved:true};
  }
  tx.set(reviewRef,{format:'smss-v47-private-class-review-v1',schoolId,draftId:id,draft,components:config.components,reviewedBy:uid,reviewedAt:api.serverTimestamp()});
  return {alreadySaved:false};
 });
 // A committed review is historical and cannot be undone by a failed
 // post-commit read. Do not claim current-roster validity on a failed check.
 try{
  const [snap,latestRoster]=await Promise.all([api.getDocFromServer(reviewRef),roster()]);
  const latestIds=latestRoster.studentIds;
  check();
  const data=snap.data();
  if(!snap.exists()||data?.format!=='smss-v47-private-class-review-v1'||data.schoolId!==schoolId||data.draftId!==id||data.draft?.revision!==expectedRevision||!sameReviewRoster(initialRoster,latestRoster))throw Error('Review or roster changed');
  verifyStoredCompleteClassDraft({...scope,settings:{...scope,active:true,settingsId:id,components:data.components},expectedStudentIds:latestIds,stored:data.draft});
 }catch(error){return Object.freeze({...scope,revisionId,revision:expectedRevision,reviewSaved:true,reviewReverified:false,alreadySaved:result.alreadySaved,publicationAllowed:false,warning:'Review may be stored; reload and verify before further use.'})}
 return Object.freeze({...scope,revisionId,revision:expectedRevision,reviewSaved:true,reviewReverified:true,alreadySaved:result.alreadySaved,publicationAllowed:false});
}

// Independently verify a saved private review against the CURRENT complete
// class roster, settings, and draft revision. Never approve an official grade
// merely because a client-created review is immutable. Read-only transaction.
export async function loadCurrentPrivateClassReview({db,api,auth,actor,schoolId,classId,subjectId,examId,expectedRevision,assertCurrent}){
 validateSchoolId(schoolId);
 const uid=auth?.currentUser?.uid;
 if(!uid||actor?.uid!==uid||actor.schoolId!==schoolId||actor.role!=='school_admin'||actor.active!==true||typeof assertCurrent!=='function'||!Number.isSafeInteger(expectedRevision)||expectedRevision<1||expectedRevision>1000000001)throw Error('School Admin and current review revision required');
 const check=()=>{assertCurrent();if(auth.currentUser?.uid!==uid||actor.uid!==uid||actor.schoolId!==schoolId||actor.role!=='school_admin'||actor.active!==true)throw Error('School session changed')};
 const id=completeClassDraftId({classId,subjectId,examId}),revisionId='r'+expectedRevision,scope={schoolId,classId,subjectId,examId};
 const ref=(...p)=>api.doc(db,'schools',schoolId,...p);
 const readRoster=async()=>{
  return privateReviewRoster({db,api,actor,schoolId,classId,subjectId,check});
 };
 const initialRoster=await readRoster(),ids=initialRoster.studentIds;
 const verified=await api.runTransaction(db,async tx=>{
  const [school,member,subject,settings,source,review]=await Promise.all([tx.get(ref()),tx.get(ref('members',uid)),tx.get(ref('subjects',subjectId)),tx.get(ref('mark_settings',id)),tx.get(ref('class_mark_drafts',id)),tx.get(ref('class_mark_draft_reviews',id,'revisions',revisionId))]);
  check();
  const sc=school.data(),mem=member.data(),sub=subject.data(),config=settings.data(),draft=source.data(),stored=review.data();
  if(!school.exists()||sc?.id!==schoolId||sc.active!==true||!member.exists()||mem?.uid!==uid||mem.schoolId!==schoolId||mem.active!==true||mem.role!=='school_admin')throw Error('Active School Admin required');
  if(!subject.exists()||sub?.schoolId!==schoolId||sub.class!==classId||sub.active!==true||!settings.exists()||config?.id!==id)throw Error('Active subject and settings required');
  const components=validateConfiguredMarkComponents(config,scope);
  if(!source.exists()||draft?.revision!==expectedRevision)throw Error('Draft revision changed; reload');
  if(!review.exists()||!stored||Object.keys(stored).sort().join(',')!=='components,draft,draftId,format,reviewedAt,reviewedBy,schoolId'||stored.format!=='smss-v47-private-class-review-v1'||stored.schoolId!==schoolId||stored.draftId!==id||typeof stored.reviewedBy!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(stored.reviewedBy)||stored.draft?.revision!==expectedRevision||!sameMarkJson(stored.components,config.components))throw Error('Missing or changed private review');
  const current=verifyStoredCompleteClassDraft({...scope,settings:{...config,settingsId:id},expectedStudentIds:ids,stored:draft});
  const snapshot=verifyStoredCompleteClassDraft({...scope,settings:{...config,settingsId:id},expectedStudentIds:ids,stored:stored.draft});
  if(!sameDraftSnapshot(stored.draft,draft)||!sameMarkJson(snapshot.entries,current.entries))throw Error('Review no longer matches saved Draft');
  await recheckPrivateReviewRoster({tx,api,db,school,schoolId,classId,subjectId,subject:sub,roster:initialRoster,check});
  return {entries:snapshot.entries,components,rosterCount:ids.length,reviewedBy:stored.reviewedBy};
 });
 const after=await readRoster();if(!sameReviewRoster(initialRoster,after))throw Error('Roster changed during review; reload');
 check();return Object.freeze({...scope,...verified,revision:expectedRevision,revisionId,privateReviewVerified:true,publicationAllowed:false,previewOnly:true});
}
