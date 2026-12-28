import {MAX_CLASS_STUDENTS} from './class-size-limit.mjs';
// Assigned teacher's school-internal Save, never official publication.
// Ready-mode manifests are bounded by the 100-student class limit (MAX_CLASS_STUDENTS).
// Only the exact current teacher record can enter the ledger. Admin-reviewed
// records and other teachers' records must not be overwritten by this route.
import {completeClassDraftId} from './complete-class-draft-document.mjs';
import {verifyStoredTeacherMainLedgerDraft,TEACHER_MAIN_LEDGER_DRAFT_FORMAT} from './teacher-class-draft.mjs';
import {sameFirestoreRecord as same} from './firestore-record-equality.mjs';
import {mayHaveSubjectList} from './elective-roster-review.mjs';
import {isLedgerClass,LEDGER_TERMS} from './class-scope.mjs';
import {isElectiveSubject,verifyElectiveManifest} from './elective-roster-manifest.mjs';
export function teacherInternalScope({actor,school,classId,examId,subjectName,loadedContext}){
 return actor?.role==='teacher'&&actor.active===true&&school?.id===actor.schoolId&&school.active===true&&school.rosterManifestMode==='ready'&&school.sparkReviewedClassSavesEnabled===true&&school.sparkAssignedTeacherInternalSaveEnabled===true&&(school.academicWriteFrozen===undefined||school.academicWriteFrozen===false)&&isLedgerClass(classId)&&LEDGER_TERMS.includes(examId)&&typeof subjectName==='string'&&subjectName.trim().length>0&&Number.isSafeInteger(loadedContext?.rosterVersion)&&loadedContext.rosterVersion>0
  // Classes 9/10 optional subjects (V46 parity) save their elective roster; no other subset is allowed.
  &&(mayHaveSubjectList(classId,subjectName)?loadedContext.electiveStudentIds===undefined||Array.isArray(loadedContext.electiveStudentIds)&&loadedContext.electiveStudentIds.length>0:isElectiveSubject(classId,subjectName)?Array.isArray(loadedContext.electiveStudentIds)&&loadedContext.electiveStudentIds.length>0:!loadedContext.electiveStudentIds);
}
export function planTeacherInternalLedger({actor,school,manifest,elective=null,settings,subject,assignment,stored,prior,expectedSaveRevision,expectedDraftRevision,...scope}){
 const {schoolId,classId,subjectId,examId}=scope;
 const id=completeClassDraftId(scope);
 const uid=actor?.uid;
 const electiveIds=isElectiveSubject(classId,subject?.name)||mayHaveSubjectList(classId,subject?.name)&&elective?verifyElectiveManifest({schoolId,classId,subjectId,manifest,elective}):null;
 if(typeof uid!=='string'||!teacherInternalScope({actor,school,classId,examId,subjectName:subject?.name,loadedContext:{rosterVersion:manifest?.version,...(electiveIds?{electiveStudentIds:electiveIds}:{})}})||actor.schoolId!==schoolId||subject?.schoolId!==schoolId||subject.class!==classId||subject.active!==true||assignment?.uid!==uid||assignment.schoolId!==schoolId||assignment.classId!==classId||assignment.subjectId!==subjectId||assignment.active!==true)throw Error('Current assigned teacher and enabled school Save required');
 if(manifest?.schoolId!==schoolId||manifest.classId!==classId||!Array.isArray(manifest.ids)||!manifest.ids.length||manifest.ids.length>MAX_CLASS_STUDENTS||new Set(manifest.ids).size!==manifest.ids.length)throw Error('Verified full class roster required');
 if(settings?.id!==id||settings.active!==true)throw Error('Current subject settings required');
 if(!Number.isSafeInteger(expectedSaveRevision)||expectedSaveRevision<0||expectedSaveRevision>=1000000000||(prior?.saveRevision??0)!==expectedSaveRevision)throw Error('Ledger revision changed; reload before saving');
 if(!Number.isSafeInteger(expectedDraftRevision)||expectedDraftRevision<1||stored?.revision!==expectedDraftRevision)throw Error('Teacher record changed; reload');
 const verified=verifyStoredTeacherMainLedgerDraft({actor,...scope,settings:{...settings,settingsId:id},expectedStudentIds:electiveIds??manifest.ids,stored});
 if(prior){
  if(prior.format!=='smss-v47-spark-reviewed-class-save-v1'||prior.schoolId!==schoolId||prior.classId!==classId||prior.subjectId!==subjectId||prior.examId!==examId)throw Error('Existing Main Ledger belongs to another class, subject or term; reload');
  if(prior.draft.revision===stored.revision&&same(prior.draft,stored)&&prior.rosterVersion===manifest.version&&same(prior.components,settings.components))return {unchanged:true,saveRevision:prior.saveRevision,rosterCount:verified.rosterCount};
  if(!Number.isSafeInteger(prior.draft.revision)||prior.draft.revision>=stored.revision)throw Error('Ledger source is stale or different; reload');
 }
 const data={format:'smss-v47-spark-reviewed-class-save-v1',schoolId,classId,subjectId,examId,rosterVersion:manifest.version,saveRevision:expectedSaveRevision+1,savedBy:uid,draft:stored,components:settings.components};
 if(new TextEncoder().encode(JSON.stringify(data)).length>790000)throw Error('Saved class exceeds safe document size');
 return {unchanged:false,data,saveRevision:data.saveRevision,rosterCount:verified.rosterCount};
}
