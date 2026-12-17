import {sameFirestoreRecord} from './firestore-record-equality.mjs';
import {loadDraftRoster} from './draft-roster-source.mjs';
import {electiveSlotForSubject} from './elective-roster-review.mjs';
import {readElectiveSubjectRoster} from './elective-roster-display.mjs';
// School Admin can review one teacher's complete-class DRAFT only.
// This deliberately has NO write API, approval or official publication side effect.
import {validateSchoolId} from './school-paths.mjs';
import {completeClassDraftId} from './complete-class-draft-document.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
import {verifyTeacherSubjectAssignment} from './verified-teacher-subject-assignment.mjs';
import {loadCompleteClassRoster} from './complete-class-roster.mjs';
import {isActiveEnrolledStudent} from './student-enrollment-status.mjs';
import {validateConfiguredMarkComponents} from './configured-mark-preflight.mjs';
import {verifyStoredTeacherClassDraft,sameTeacherDraftEntries} from './teacher-class-draft.mjs';
import {studentDisplayName} from './student-display-name.mjs';
import {verifyStoredCompleteClassDraft} from './restore-complete-class-draft.mjs';
import {sameMarkJson} from './mark-json-equality.mjs';
import {verifyReviewedClassSnapshot} from './spark-reviewed-class-save.mjs';

export async function loadSchoolAdminTeacherDraftReview({
 db,api,auth,actor,schoolId,teacherUid,classId,subjectId,examId,assertSession=()=>{}
}){
 validateSchoolId(schoolId);
 if(!/^[A-Za-z0-9_-]{1,128}$/.test(teacherUid??''))throw Error('Exact Teacher UID required');
 const draftId=completeClassDraftId({classId,subjectId,examId});
 if(!db||!api||typeof api.doc!=='function'||typeof api.getDoc!=='function')
  throw TypeError('Verified Firestore reader required');
 if(typeof assertSession!=='function')throw TypeError('Session check required');
 const uid=auth?.currentUser?.uid;
 if(!uid||actor?.uid!==uid||actor?.role!=='school_admin'||actor?.active!==true||actor.schoolId!==schoolId)
  throw Error('Active School Admin session required');
 const diagnostic=stage=>console.info('[V47 Admin review stage]',stage);
 const check=()=>{
  assertSession();
  if(auth?.currentUser?.uid!==uid||actor.uid!==uid||actor.role!=='school_admin'||
     actor.active!==true||actor.schoolId!==schoolId)
   throw Error('School Admin session changed during Draft Review');
 };
 const readDocument=async path=>{
  check();
  const parts=path.split('/');
  const kind=path==='schools/'+schoolId?'school registry':
   parts[2]==='members'?'school membership':
   parts[2]==='teacher_assignments'?'teacher assignment':
   parts[2]==='subjects'?'class subject':
   parts[2]==='mark_settings'?'Assessment Settings':
   parts[2]==='class_roster_manifests'?'class roster manifest':
   parts[2]==='students'?'student roster':'school-scoped record';
  let snap;
  try{snap=await api.getDoc(api.doc(db,...parts));}
  catch(error){console.error('[V47 Admin review read failure]',kind,String(error?.code??'unknown'));throw error;}
  check();
  return snap?.exists?.()?snap.data():null;
 };
 const verifyAdmin=async()=>{
  check();
  const session=await verifySchoolSession({schoolId,uid,readDocument});
  check();
  if(session.role!=='school_admin')throw Error('School Admin membership revoked');
 };
 const teacher={uid:teacherUid,role:'teacher',active:true,schoolId};
 const verifyTeacher=async()=>{
  try{await verifyAdmin();diagnostic('Admin membership reverified before Teacher membership');}
  catch(error){console.error('[V47 Admin review verification failure] Admin membership',String(error?.code??'unknown'));throw error;}
  let member;
  try{member=await verifySchoolSession({schoolId,uid:teacherUid,readDocument});}
  catch(error){console.error('[V47 Admin review verification failure] selected Teacher membership',String(error?.code??'unknown'));throw error;}
  check();
  if(member.role!=='teacher')throw Error('Selected Teacher is not an active member');
 };
 const verifyDuty=async()=>verifyTeacherSubjectAssignment({
  db,api,actor:teacher,schoolId,classId,subjectId,revalidate:verifyTeacher
 });
 await verifyTeacher();diagnostic('admin and teacher membership verified');
 const duty=await verifyDuty();diagnostic('teacher assignment verified');
 const settingsPath='schools/'+schoolId+'/mark_settings/'+draftId;
 const settingsDoc=await readDocument(settingsPath);diagnostic('settings loaded');
 if(settingsDoc?.id!==draftId)throw Error('Examination Settings missing or changed');
 const settings={...settingsDoc,settingsId:draftId};
 const components=validateConfiguredMarkComponents(settings,{schoolId,classId,subjectId,examId});
 const upper=['11','12'].includes(classId);
 if(upper&&(typeof api.getDocFromServer!=='function'||typeof api.getDocsFromServer!=='function'))throw Error('NEB server-only roster evidence required');
 const isElective=upper||['9','10'].includes(classId)&&!!electiveSlotForSubject(duty.subjectName);
 // The shared reviewed-save ledger is IEMIS 1–10 only. NEB 11/12, other
 // terms and elective subjects stay on the private Teacher Draft path.
 const registryForSharedLedger=['1','2','3','4','5','6','7','8','9','10'].includes(classId)
  ?await readDocument('schools/'+schoolId):null;
 const sharedLedgerLookup=!!registryForSharedLedger&&registryForSharedLedger.rosterManifestMode==='ready'
  &&registryForSharedLedger.sparkReviewedClassSavesEnabled===true
  &&['1st','2nd','final'].includes(examId)&&!isElective;
 const readRoster=async()=>{
  const full=await loadCompleteClassRoster({db,api:upper?{...api,getDocs:api.getDocsFromServer}:api,actor,schoolId,classId});check();
  if(!isElective)return full;
  const elective=await readElectiveSubjectRoster({db,api,actor,schoolId,classId,subjectId,expectedStudentIds:full.studentIds,assertCurrent:check});
  if(!elective?.complete||!elective.count||full.students.some(s=>!isActiveEnrolledStudent(s)))throw Object.assign(Error('Elective selection review incomplete'),{code:'smss/elective-roster-required'});
  return {...full,students:elective.students,studentIds:elective.studentIds,count:elective.count,fullStudents:full.students};
 };
 diagnostic('before roster');
 const roster=await readRoster();diagnostic('roster loaded');
 check();
 if(roster.students.some(student=>!isActiveEnrolledStudent(student)))
  throw Error('Class roster contains inactive records; review enrollment first');
 const draftPath='schools/'+schoolId+'/teacher_mark_drafts/'+teacherUid+'/class_drafts/'+draftId;
 const ledgerPath='schools/'+schoolId+'/spark_reviewed_class_saves/'+draftId;
 const [stored,ledgerStored]=await Promise.all([readDocument(draftPath),sharedLedgerLookup?readDocument(ledgerPath):Promise.resolve(null)]);diagnostic('saved records loaded');
 const sharedLedger=!!ledgerStored;
 const selectedStored=sharedLedger?ledgerStored.draft:stored;
 // readDocument returns document data without a synthetic ID field.
 const sharedSaved=sharedLedger?ledgerStored:null;
 // Shared Main Ledger saves are pinned to the compact class-roster manifest.
 // A full student scan intentionally has no manifest version, so read and
 // verify the authoritative manifest before validating a shared save.
 const sharedManifest=sharedLedger?await loadDraftRoster({db,api,actor,schoolId,classId}):null;diagnostic('roster manifest loaded');
 if(sharedLedger&&(sharedManifest?.mode!=='ready'||!sameMarkJson(sharedManifest.studentIds,roster.studentIds)))
  throw Error('Main Ledger roster manifest missing or changed; reload class');
 await verifyDuty();diagnostic('teacher duty reverified');
 if(!selectedStored){
  // A missing record is time-sensitive: recheck both the legacy Draft and shared Main Ledger.
  const [freshRoster,latestSettings,latestDraft,latestLedger]=await Promise.all([
   readRoster(),readDocument(settingsPath),readDocument(draftPath),sharedLedgerLookup?readDocument(ledgerPath):Promise.resolve(null)
  ]);
  check();
  if(latestDraft||latestLedger||
   (isElective&&!sameFirestoreRecord(roster.fullStudents,freshRoster.fullStudents))||roster.count!==freshRoster.count||
   roster.studentIds.some((id,i)=>id!==freshRoster.studentIds[i])||
   roster.students.some((student,i)=>!sameFirestoreRecord(student,freshRoster.students[i]))||
   freshRoster.students.some(student=>!isActiveEnrolledStudent(student)))
   throw Error('Teacher Draft or enrollment changed during lookup; reload (Main Ledger also rechecked)');
  if(!latestSettings||JSON.stringify(latestSettings)!==JSON.stringify(settingsDoc))
   throw Error('Examination Settings changed during Teacher Main Ledger lookup');
  await verifyDuty();
  check();
  return Object.freeze({found:false,schoolId,teacherUid,classId,subjectId,examId,
   subjectName:duty.subjectName,electiveReview:isElective,rosterCount:roster.count,entries:Object.freeze([]),
   reviewOnly:true,sharedLedger,officialMarksWritten:false,publicationAllowed:false});
 }
 diagnostic('before saved snapshot verification');
 const verified=sharedLedger?verifyReviewedClassSnapshot({
  schoolId,classId,subjectId,examId,
  manifest:{schoolId,classId,version:sharedManifest.version,ids:sharedManifest.studentIds},
  settings:{...settings,id:draftId},saved:sharedSaved
 }):verifyStoredTeacherClassDraft({
  actor:teacher,schoolId,classId,subjectId,examId,settings,
  expectedStudentIds:roster.studentIds,stored:selectedStored
 });
 // Re-read all authoritative inputs after validation; never approve a stale ledger or draft.
 const [freshRoster,latestSettings,latestDraft,latestLedger,freshSharedManifest]=await Promise.all([
  readRoster(),readDocument(settingsPath),readDocument(draftPath),sharedLedger?readDocument(ledgerPath):Promise.resolve(null),
  sharedLedger?loadDraftRoster({db,api,actor,schoolId,classId}):Promise.resolve(null)
 ]);
 check();diagnostic('fresh authoritative records loaded');
 if((isElective&&!sameFirestoreRecord(roster.fullStudents,freshRoster.fullStudents))||roster.count!==freshRoster.count||
  roster.studentIds.some((id,i)=>id!==freshRoster.studentIds[i])||
  roster.students.some((student,i)=>!sameFirestoreRecord(student,freshRoster.students[i]))||
  freshRoster.students.some(student=>!isActiveEnrolledStudent(student)))
  throw Error('Enrollment changed during Teacher Main Ledger Review');
 if(!latestSettings||JSON.stringify(latestSettings)!==JSON.stringify(settingsDoc))
  throw Error('Examination Settings changed during Teacher Main Ledger Review');
 if(sharedLedger){
  if(freshSharedManifest?.mode!=='ready'||freshSharedManifest.version!==sharedManifest.version||
     !sameMarkJson(freshSharedManifest.studentIds,sharedManifest.studentIds))
   throw Error('Main Ledger roster manifest changed during Review');
  if(!latestLedger||latestLedger.saveRevision!==ledgerStored.saveRevision||!sameFirestoreRecord(latestLedger,ledgerStored))
   throw Error('Main Ledger revision or marks changed during Review');
 }else if(!latestDraft||latestDraft.revision!==selectedStored.revision||
  !sameTeacherDraftEntries(latestDraft.entries,selectedStored.entries))
  {
   console.error('[V47 Admin review snapshot mismatch]',JSON.stringify({
    latestRevision:latestDraft?.revision??null,selectedRevision:selectedStored.revision,
    latestEntriesArray:Array.isArray(latestDraft?.entries),selectedEntriesArray:Array.isArray(selectedStored.entries),
    latestEntryCount:Array.isArray(latestDraft?.entries)?latestDraft.entries.length:Object.keys(latestDraft?.entries??{}).length,
    selectedEntryCount:Array.isArray(selectedStored.entries)?selectedStored.entries.length:Object.keys(selectedStored.entries??{}).length,
    sameEntries:!!latestDraft&&sameTeacherDraftEntries(latestDraft.entries,selectedStored.entries)
   }));
   throw Error('Teacher Draft revision or marks changed during Review');
  }
 await verifyDuty();diagnostic('final teacher duty verified');
 check();
 let electiveCopyContext=null;
 if(isElective){
  const registry=await readDocument('schools/'+schoolId);
  if(registry?.rosterManifestMode==='ready'){
   const manifest=await loadDraftRoster({db,api,actor,schoolId,classId});check();
   if(manifest.mode!=='ready'||!sameMarkJson(manifest.studentIds,[...roster.fullStudents.map(s=>s.id)].sort()))throw Error('Class manifest changed during Teacher Main Ledger Review');
   electiveCopyContext={rosterVersion:manifest.version,components:structuredClone(settings.components),electiveStudentIds:[...roster.studentIds]};
   await verifyDuty();check();
  }
 }
 const byStudent=new Map(roster.students.map(student=>[student.id,student]));
 const entries=verified.entries.map(entry=>Object.freeze({
  ...entry,values:entry.values?Object.freeze({...entry.values}):null,
  studentName:studentDisplayName(byStudent.get(entry.studentId)??{id:entry.studentId})
 }));
 return Object.freeze({found:true,schoolId,teacherUid,classId,subjectId,examId,
  subjectName:duty.subjectName,electiveReview:isElective,electiveCopyContext,rosterCount:roster.count,revision:verified.revision,saveRevision:verified.saveRevision,
  components:Object.freeze(components),entries:Object.freeze(entries),
  reviewOnly:true,sharedLedger,officialMarksWritten:false,publicationAllowed:false});
}

// Read-only comparison of an existing Admin Draft against the verified teacher
// revision. This is never authorization to replace a previously saved Draft.
export function compareAdminDraftToTeacherReview(review,stored){
 if(review?.found!==true||review.reviewOnly!==true||review.publicationAllowed!==false||!Array.isArray(review.entries)||review.entries.length!==review.rosterCount)throw Error('Verified Teacher Draft required');
 if(stored===null)return Object.freeze({exists:false,valid:true,copyAllowed:review.electiveReview!==true||!!review.electiveCopyContext});
 const {schoolId,classId,subjectId,examId}=review;
 const scope={schoolId,classId,subjectId,examId};
 const id=completeClassDraftId(scope);
 try{
  const restored=verifyStoredCompleteClassDraft({...scope,settings:{...scope,settingsId:id,active:true,components:review.components},expectedStudentIds:review.entries.map(e=>e.studentId),stored});
  const byId=new Map(restored.entries.map(e=>[e.studentId,e]));
  const differences=review.entries.filter(row=>{
   const prior=byId.get(row.studentId);
   return !prior||row.isAbsent!==prior.isAbsent||!sameMarkJson(row.values,prior.values)||row.totalObtained!==prior.totalObtained;
  }).length;
  return Object.freeze({exists:true,valid:true,revision:restored.revision,differences,copyAllowed:false});
 }catch{return Object.freeze({exists:true,valid:false,copyAllowed:false})}
}
