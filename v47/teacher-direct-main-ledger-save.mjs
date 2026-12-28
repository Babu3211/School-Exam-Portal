import {completeClassDraftId} from './complete-class-draft-document.mjs';
import {prepareTeacherMainLedgerDraft,TEACHER_MAIN_LEDGER_DRAFT_FORMAT} from './teacher-class-draft.mjs';
import {teacherInternalScope,planTeacherInternalLedger} from './teacher-internal-ledger-plan.mjs';
import {loadDraftRoster} from './draft-roster-source.mjs';
import {validateConfiguredMarkComponents} from './configured-mark-preflight.mjs';
import {isActiveEnrolledStudent} from './student-enrollment-status.mjs';
import {sameFirestoreRecord as same} from './firestore-record-equality.mjs';
import {verifyReviewedClassSnapshot} from './spark-reviewed-class-save.mjs';
import {validateSchoolId} from './school-paths.mjs';
import {mayHaveSubjectList} from './elective-roster-review.mjs';
import {isElectiveSubject,electiveManifestRef,verifyElectiveManifest} from './elective-roster-manifest.mjs';

function assertSession(auth,actor,schoolId,uid,check){
 check();
 if(auth?.currentUser?.uid!==uid||actor?.uid!==uid||actor?.role!=='teacher'||actor.active!==true||actor.schoolId!==schoolId)
  throw Error('Teacher session changed');
}
export async function saveTeacherMarksToMainLedger({db,api,auth,actor,schoolId,classId,subjectId,examId,drafts,loadedContext,expectedSaveRevision,check=()=>{}}){
 validateSchoolId(schoolId);
 const uid=auth?.currentUser?.uid;
 assertSession(auth,actor,schoolId,uid,check);
 if(!db||!api||['doc','getDocFromServer','runTransaction','serverTimestamp'].some(k=>typeof api[k]!=='function'))throw TypeError('Verified Firestore transaction adapter required');
 const scope={schoolId,classId,subjectId,examId},id=completeClassDraftId(scope);
 const path=(...parts)=>api.doc(db,'schools',schoolId,...parts);
 const refs={school:path(),member:path('members',uid),manifest:path('class_roster_manifests',classId),settings:path('mark_settings',id),subject:path('subjects',subjectId),assignment:path('teacher_assignments',schoolId+':'+uid+':'+classId+':'+subjectId),saved:path('spark_reviewed_class_saves',id)};
 const read=async ref=>{const snap=await api.getDocFromServer(ref);return snap.exists()?snap.data():null};
 const [school,member,manifest,settings,subject,assignment,prior]=await Promise.all(Object.values(refs).map(read));
 assertSession(auth,actor,schoolId,uid,check);
 if(member?.uid!==uid||member.schoolId!==schoolId||member.role!=='teacher'||member.active!==true)throw Error('Active Teacher membership required');
 if(manifest?.schoolId!==schoolId||manifest.classId!==classId||manifest.version!==loadedContext?.rosterVersion)throw Error('Class roster changed; reload');
 if(settings?.id!==id||!same(settings.components,loadedContext?.components))throw Error('Subject Settings changed; reload');
 validateConfiguredMarkComponents(settings,{schoolId,classId,subjectId,examId});
 if(!subject||subject.schoolId!==schoolId||subject.class!==classId||subject.active!==true)throw Error('Subject Settings subject is no longer active');
 if(!assignment||assignment.uid!==uid||assignment.schoolId!==schoolId||assignment.classId!==classId||assignment.subjectId!==subjectId||assignment.active!==true)throw Error('Teacher subject assignment is not active');
 if(!teacherInternalScope({actor,school,...scope,subjectName:subject.name,loadedContext}))throw Error('Direct teacher Save is not enabled for this school, class or term');
 if(!Number.isSafeInteger(expectedSaveRevision)||expectedSaveRevision!==(prior?.saveRevision??0))throw Error('Main Ledger changed; reload before saving');
 const roster=await loadDraftRoster({db,api,actor,schoolId,classId});
 assertSession(auth,actor,schoolId,uid,check);
 if(roster.students.some(s=>!isActiveEnrolledStudent(s)))throw Error('Inactive student in class roster');
 if(roster.version!==manifest.version||roster.studentIds.length!==manifest.ids.length||roster.studentIds.some((studentId,index)=>studentId!==[...manifest.ids].sort()[index]))throw Error('Roster evidence changed; reload');
 // Classes 9/10 optional subject: the saved roster is the elective roster (V46 parity),
 // which must equal the students whose current choice names this subject.
 // Other subjects of Classes 9–12: a saved subject list limits the subject; without one the whole class takes it.
 const upper=mayHaveSubjectList(classId,subject.name),electiveRef=upper||isElectiveSubject(classId,subject.name)?electiveManifestRef(api,db,schoolId,classId,subjectId):null;
 let electiveDoc=electiveRef?await read(electiveRef)??(upper?undefined:null):undefined;
 const elective=electiveDoc!==undefined;
 if(!elective&&loadedContext?.electiveStudentIds)throw Error('Class roster changed; reload');
 let expectedIds=roster.studentIds;
 if(elective){
  const ids=verifyElectiveManifest({schoolId,classId,subjectId,manifest,elective:electiveDoc});
  assertSession(auth,actor,schoolId,uid,check);
  const chosen=loadedContext?.electiveStudentIds;
  if(!Array.isArray(chosen)||chosen.length!==ids.length||[...chosen].sort().some((x,i)=>x!==ids[i]))throw Object.assign(Error('ऐच्छिक विषय रोजेका विद्यार्थी र सुरक्षित ऐच्छिक सूची मिलेन। Admin ले "ऐच्छिक सूची अद्यावधिक" गर्नुपर्छ, त्यसपछि reload गर्नुहोस्।'),{code:'smss/elective-roster-stale'});
  expectedIds=ids;
 }
 // Any assigned Teacher or the Admin may correct the shared ledger until the Term is locked.
 const expectedRevision=prior?.draft?.revision??0;
 const planned=prepareTeacherMainLedgerDraft({actor,...scope,settings:{...settings,settingsId:id},expectedStudentIds:expectedIds,drafts,expectedRevision});
 // Firestore Rules re-verify membership, assignment, subject, Settings and the
 // elective roster at commit, so the transaction reads only the documents it
 // must pin (the ledger CAS); a changed school control, roster version or
 // elective roster makes the commit fail in Rules. This keeps the commit
 // within the Rules 1000-expression budget.
 if(elective)electiveDoc=await read(electiveRef);
 assertSession(auth,actor,schoolId,uid,check);
 const result=await api.runTransaction(db,async tx=>{
  const savedSnap=await tx.get(refs.saved);
  assertSession(auth,actor,schoolId,uid,check);
  const s=school,ro=manifest,old=savedSnap.exists()?savedSnap.data():null;
  const m=member,st=settings,sub=subject,duty=assignment;
  if(!teacherInternalScope({actor,school:s,...scope,subjectName:sub?.name,loadedContext:{rosterVersion:ro?.version,...(elective?{electiveStudentIds:expectedIds}:{})}}))throw Error('School Save permission changed');
  if(ro?.version!==loadedContext.rosterVersion||!same(st?.components,loadedContext.components)||st?.active!==true)throw Error('Roster or Subject Settings changed');
  if((old?.saveRevision??0)!==expectedSaveRevision)throw Error('Main Ledger revision changed; reload');
  const plan=planTeacherInternalLedger({actor,school:s,manifest:ro,elective:electiveDoc??null,settings:st,subject:sub,assignment:duty,stored:{...planned.data,updatedAt:api.serverTimestamp()},prior:old,expectedSaveRevision,expectedDraftRevision:expectedRevision+1,...scope});
  if(m?.uid!==uid)throw Error('Teacher membership revoked');
  if(!plan.unchanged)tx.set(refs.saved,{...plan.data,savedAt:api.serverTimestamp()});
  return {saveRevision:plan.saveRevision,rosterCount:plan.rosterCount,manifest:ro,settings:st,elective:elective?(electiveDoc??null):undefined};
 },{maxAttempts:1});
 assertSession(auth,actor,schoolId,uid,check);
 const saved=await read(refs.saved);
 if(saved?.saveRevision!==result.saveRevision||saved?.savedBy!==uid||!same(saved.draft.entries,planned.data.entries))throw Error('Main Ledger Save read-back failed; reload before retrying');
 const verified=verifyReviewedClassSnapshot({...scope,manifest:result.manifest,settings:result.settings,saved,elective:result.elective});
 if(verified.adminReviewed!==false||verified.publicationAllowed!==false||verified.rosterCount!==result.rosterCount)throw Error('Main Ledger verification failed');
 return Object.freeze({mainLedgerSaved:true,saveRevision:verified.saveRevision,rosterCount:verified.rosterCount,publicationAllowed:false,official:false});
}
