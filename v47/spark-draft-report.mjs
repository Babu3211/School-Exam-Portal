import {boundedReadBatch} from './bounded-read-batch.mjs';
import {sameFirestoreRecord as same} from './firestore-record-equality.mjs';
import {assertFullClassReportEnrollment,configuredReportEnrollment} from './elective-roster-display.mjs';
import {readConfiguredSubjectScope,readRegisteredReportSubjects} from './configured-subject-scope.mjs';
import {prepareConfiguredGradeReview} from './configured-grade-review.mjs';
import {readNebAssignmentInventory} from './neb-enrollment-reader.mjs';
import {prepareNebPrivateGradeLedger} from './neb-private-grade-ledger.mjs';
// Firebase Spark browser reader for PRIVATE School Admin draft previews only.
// No official result, server dependency, publication, or raw mark writes.
import {verifySchoolSession} from './verified-school-session.mjs';
import {loadCompleteClassRoster} from './complete-class-roster.mjs';
import {completeClassDraftId} from './complete-class-draft-document.mjs';
import {verifyStoredCompleteClassDraft} from './restore-complete-class-draft.mjs';
import {isActiveEnrolledStudent} from './student-enrollment-status.mjs';
import {convertVerifiedSubjectPreview} from './iemis-verified-subject-preview.mjs';
import {validateSchoolId} from './school-paths.mjs';
import {validSchoolClass} from './class-catalog.mjs';
import {validateExamTerm} from './term-catalog.mjs';
import {prepareConfiguredMarksReview} from './configured-marks-review.mjs';
import {isCustomExamTermId,requireActiveSchoolExamTerm} from './exam-term-identity.mjs';
export async function loadSparkDraftReport({db,api,auth,actor,schoolId,classNo,term,assertCurrent,onProgress=()=>{},configuredMarks=false,configuredGrade=false,requireReviewed=false,nebPrivateGrade=false}){
 validateSchoolId(schoolId);
 const uid=auth?.currentUser?.uid;
 if(!uid||actor?.uid!==uid||actor?.schoolId!==schoolId||actor?.active!==true||actor?.role!=='school_admin'||typeof assertCurrent!=='function')
  throw Error('School Admin required for private Draft preview');
 if(nebPrivateGrade===true){if(!['11','12'].includes(classNo)||!['1st','2nd','3rd','final'].includes(term)||configuredMarks||configuredGrade||requireReviewed)throw Error('NEB private Term review scope required')}else if(configuredMarks===true){if(!validSchoolClass(classNo))throw Error('Invalid class');if(!isCustomExamTermId(term))validateExamTerm(term)}else if(configuredGrade===true){if(!/^(?:[1-9]|10)$/.test(classNo)||(!isCustomExamTermId(term)&&!['1st','2nd','3rd','final'].includes(term)))throw Error('IEMIS Grade preview requires Classes 1–10 and a verified IEMIS or custom term')}else if(!/^(?:[1-9]|10)$/.test(classNo)||!['1st','2nd','3rd','final'].includes(term))throw Error('IEMIS Classes 1–10 and exam terms only');
 const check=()=>{assertCurrent();if(auth.currentUser?.uid!==uid||actor.role!=='school_admin'||actor.active!==true||actor.schoolId!==schoolId)throw Error('School session changed')};
 const readDocument=async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));check();return snap.exists()?snap.data():null};
 const verify=async()=>{check();const session=await verifySchoolSession({schoolId,uid,readDocument});check();if(session.role!=='school_admin')throw Error('School Admin revoked');return session};
 const subjectsQuery=()=>readRegisteredReportSubjects({db,api,schoolId,classId:classNo,assertCurrent:check});
 // Server-only query reads to avoid stale browser cache being treated as verified.
 const serverApi={...api,getDocs:api.getDocsFromServer,getDoc:api.getDocFromServer};
 const session=await verify();
 const observed=nebPrivateGrade===true?await readNebAssignmentInventory({db,api,auth,actor,schoolId,classId:classNo,assertCurrent:check}):null;
 const [roster,registeredSubjects]=await boundedReadBatch([async()=>{const roster=await loadCompleteClassRoster({db,api:serverApi,actor,schoolId,classId:classNo});check();if(roster.students.some(s=>!isActiveEnrolledStudent(s)))throw Error('Inactive student in Draft roster');return roster;},subjectsQuery],2,read=>read(),check);
 const scope=await readConfiguredSubjectScope({db,api,schoolId,classId:classNo,examId:term,assertCurrent:check,subjects:registeredSubjects,session,readDocument});const subjects=scope.subjects;
 const configured=configuredMarks===true||configuredGrade===true||nebPrivateGrade===true;
 if(!configured)assertFullClassReportEnrollment({schoolId,classId:classNo,students:roster.students,subjects:registeredSubjects,configuredSubjects:subjects});
 const enrollment=configuredReportEnrollment({schoolId,classId:classNo,students:roster.students,subjects,registeredSubjects});
 // Marks-only reviews intentionally use the configured subset. A full GPA
 // or Grade Sheet must never silently omit an active subject with no Settings.
 if(!configured&&scope.unconfiguredCount>0)throw Object.assign(Error('Incomplete active subject settings for grade report'),{code:'smss/report-settings-missing',missingSubjectCount:scope.unconfiguredCount,missingSubjectNames:scope.unconfiguredSubjects.map(s=>s.name)});
 if(subjects.length>30)throw Error('Configured report exceeds 30 subjects');
 if(!subjects.length&&nebPrivateGrade!==true)throw Object.assign(Error('No active examination settings for selected class and term'),{code:'smss/report-settings-missing',missingSubjectCount:scope.unconfiguredCount,missingSubjectNames:scope.unconfiguredSubjects.map(s=>s.name)});
 onProgress('Checking '+subjects.length+' subject Drafts for '+roster.count+' students');
 const path=(...parts)=>api.doc(db,'schools',schoolId,...parts);
 const snapshot=await api.runTransaction(db,async tx=>{
  const [school,member,profile]=await Promise.all([tx.get(path()),tx.get(path('members',uid)),tx.get(path('school_settings','profile'))]);check();
  const sc=school.exists()?school.data():null,mem=member.exists()?member.data():null,pr=profile.exists()?profile.data():null;
  if(sc?.id!==schoolId||sc.active!==true||mem?.uid!==uid||mem.schoolId!==schoolId||mem.active!==true||mem.role!=='school_admin'||pr&&pr.schoolId!==schoolId)throw Error('School Admin access or profile changed');
  const resolvedTerm=await requireActiveSchoolExamTerm({tx,api,db,schoolId,termId:term});
  const bySubject=new Map();
  for(const subject of subjects){
   let expectedIds=enrollment.get(subject.id);
   const id=completeClassDraftId({classId:classNo,subjectId:subject.id,examId:term});
   const [current,settings,stored]=await Promise.all([tx.get(path('subjects',subject.id)),tx.get(path('mark_settings',id)),tx.get(path('class_mark_drafts',id))]);check();
   if(!current.exists()||!same({...current.data(),id:subject.id},subject))throw Error('Subject changed during report');
   if(!settings.exists()||!stored.exists()&&nebPrivateGrade!==true)throw Object.assign(Error('Missing settings or saved Draft for '+subject.name),{code:!settings.exists()?'smss/report-settings-missing':'smss/report-draft-missing',missingSubjectName:subject.name});
   const config=settings.data();
   if(config.id!==id||config.active!==true)throw Error('Inactive or mismatched settings');
   const initial=scope.settings.find(s=>s.subjectId===subject.id);
   const currentConfig={id:config.id,schoolId:config.schoolId,classId:config.classId,subjectId:config.subjectId,examId:config.examId,active:config.active,components:config.components};
   if(!same(initial,currentConfig))throw Error('Settings changed during report; reload');
   // Only an absent saved Draft may be omitted; malformed or stale existing data still fails closed.
   if(!stored.exists()&&nebPrivateGrade===true)continue;
   if(nebPrivateGrade===true){
    const assigned=observed.inventory.subjectRows.find(r=>r.subjectId===subject.id)?.studentIds??[];
    const data=stored.data();
    const savedIds=Array.isArray(data?.entries)?data.entries.map(r=>r.studentId).sort():[];
    // Existing full-class drafts remain reviewable without being rewritten.
    // A new sparse draft must exactly match explicit observed assignments.
    if(assigned.length&&same(savedIds,[...assigned].sort()))expectedIds=assigned;
    else if(!same(savedIds,[...expectedIds].sort()))throw Error('NEB saved Draft does not match current assigned or historical full class roster');
   }
   const verified=verifyStoredCompleteClassDraft({schoolId,classId:classNo,subjectId:subject.id,examId:term,settings:{...config,settingsId:id},expectedStudentIds:expectedIds,stored:stored.data()});
   if(requireReviewed===true){
    const review=await tx.get(path('class_mark_draft_reviews',id,'revisions','r'+verified.revision));check();
    const d=review.data();
    if(!review.exists()||!d||Object.keys(d).sort().join(',')!=='components,draft,draftId,format,reviewedAt,reviewedBy,schoolId'||d.format!=='smss-v47-private-class-review-v1'||d.schoolId!==schoolId||d.draftId!==id||typeof d.reviewedBy!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(d.reviewedBy)||!same(d.components,config.components)||!same(d.draft,stored.data()))throw Error('Missing or outdated private review for '+subject.name);
    // Exact copy alone is not validation: the full roster and bounds were
    // independently verified above in this same report transaction.
   }
   bySubject.set(subject.id,{components:config.components,entries:verified.entries,revision:verified.revision});
  }
  return {school:{nameEnglish:pr?.nameEnglish||sc.name,nameNepali:pr?.nameNepali||'',addressEnglish:pr?.addressEnglish||'',addressNepali:pr?.addressNepali||''},bySubject,resolvedTerm};
 });
 const [after,afterRegistered]=await boundedReadBatch([()=>loadCompleteClassRoster({db,api:serverApi,actor,schoolId,classId:classNo}),subjectsQuery],2,read=>read(),check);
 if(!same(registeredSubjects,afterRegistered))throw Error('Registered subject catalogue changed during report; reload');
 const afterSession=await verify();
 const afterScope=await readConfiguredSubjectScope({db,api,schoolId,classId:classNo,examId:term,assertCurrent:check,subjects:afterRegistered,session:afterSession,readDocument});const afterSubjects=afterScope.subjects;
 if(!same(after.students,roster.students)||!same(afterSubjects,subjects)||scope.unconfiguredCount!==afterScope.unconfiguredCount||!same(scope.settings,afterScope.settings))throw Error('Roster or subjects changed during Draft review; reload');
 await verify();
 const input={schoolId,school:snapshot.school,classNo,term,resolvedTerm:snapshot.resolvedTerm??scope.resolvedTerm,students:roster.students,subjects,registeredSubjects,bySubject:snapshot.bySubject};
 const observedAfter=nebPrivateGrade===true?await readNebAssignmentInventory({db,api,auth,actor,schoolId,classId:classNo,assertCurrent:check}):null;
 if(observed&&!same(observed,observedAfter))throw Error('Student assignments changed during review');
 const result=nebPrivateGrade===true?prepareNebPrivateGradeLedger({...input,subjects:subjects.filter(s=>snapshot.bySubject.has(s.id)),inventory:observed.inventory}):configuredMarks===true?prepareConfiguredMarksReview(input):configuredGrade===true?prepareConfiguredGradeReview(input):convertVerifiedSubjectPreview(input);check();
 return Object.freeze({...result,unconfiguredSubjectCount:scope.unconfiguredCount,unconfiguredSubjectNames:scope.unconfiguredSubjects.map(s=>s.name),settingsSubjectScope:true,draftPreview:true,privateReviewedPreview:requireReviewed===true,publicationAllowed:false});
}
