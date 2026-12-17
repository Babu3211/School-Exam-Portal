import {completeClassDraftId} from './complete-class-draft-document.mjs';
import {prepareTeacherMainLedgerDraft,TEACHER_MAIN_LEDGER_DRAFT_FORMAT} from './teacher-class-draft.mjs';
import {teacherInternalScope,planTeacherInternalLedger} from './teacher-internal-ledger-plan.mjs';
import {loadDraftRoster,recheckDraftRosterTransaction} from './draft-roster-source.mjs';
import {validateConfiguredMarkComponents} from './configured-mark-preflight.mjs';
import {isActiveEnrolledStudent} from './student-enrollment-status.mjs';
import {sameFirestoreRecord as same} from './firestore-record-equality.mjs';
import {verifyReviewedClassSnapshot} from './spark-reviewed-class-save.mjs';
import {validateSchoolId} from './school-paths.mjs';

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
 if(prior&&prior.savedBy!==uid)throw Error('Existing Main Ledger savedBy does not match current Teacher');\n if(prior&&prior.draft?.format!==TEACHER_MAIN_LEDGER_DRAFT_FORMAT)throw Error('Existing Main Ledger draft format mismatch: '+String(prior.draft?.format));
 const roster=await loadDraftRoster({db,api,actor,schoolId,classId});
 assertSession(auth,actor,schoolId,uid,check);
 if(roster.students.some(s=>!isActiveEnrolledStudent(s)))throw Error('Inactive student in class roster');
 if(roster.version!==manifest.version||roster.studentIds.length!==manifest.ids.length||roster.studentIds.some((studentId,index)=>studentId!==[...manifest.ids].sort()[index]))throw Error('Roster evidence changed; reload');
 const expectedRevision=prior?.draft?.revision??0;
 const planned=prepareTeacherMainLedgerDraft({actor,...scope,settings:{...settings,settingsId:id},expectedStudentIds:roster.studentIds,drafts,expectedRevision});
 const result=await api.runTransaction(db,async tx=>{
  const values=await Promise.all(Object.values(refs).map(r=>tx.get(r)));
  assertSession(auth,actor,schoolId,uid,check);
  const data=values.map(s=>s.exists()?s.data():null);
  const [s,m,ro,st,sub,duty,old]=data;
  if(m?.uid!==uid||m.schoolId!==schoolId||m.role!=='teacher'||m.active!==true)throw Error('Teacher membership revoked');
  if(!teacherInternalScope({actor,school:s,...scope,subjectName:sub?.name,loadedContext:{rosterVersion:ro?.version}}))throw Error('School Save permission changed');
  if(ro?.version!==loadedContext.rosterVersion||!same(st?.components,loadedContext.components)||st?.active!==true)throw Error('Roster or Subject Settings changed');
  if(sub?.schoolId!==schoolId||sub.class!==classId||sub.active!==true||duty?.uid!==uid||duty.schoolId!==schoolId||duty.classId!==classId||duty.subjectId!==subjectId||duty.active!==true)throw Error('Teacher assignment or subject changed');
  if((old?.saveRevision??0)!==expectedSaveRevision)throw Error('Main Ledger revision changed; reload');
  if(old&&old.savedBy!==uid)throw Error('Main Ledger transaction savedBy mismatch');\n  if(old&&old.draft?.format!==TEACHER_MAIN_LEDGER_DRAFT_FORMAT)throw Error('Main Ledger transaction draft format mismatch: '+String(old.draft?.format));
  const plan=planTeacherInternalLedger({actor,school:s,manifest:ro,settings:st,subject:sub,assignment:duty,stored:{...planned.data,updatedAt:api.serverTimestamp()},prior:old,expectedSaveRevision,expectedDraftRevision:expectedRevision+1,...scope});
  await recheckDraftRosterTransaction({tx,api,db,school:{exists:()=>true,data:()=>s},schoolId,classId,roster});
  if(!plan.unchanged)tx.set(refs.saved,{...plan.data,savedAt:api.serverTimestamp()});
  return {saveRevision:plan.saveRevision,rosterCount:plan.rosterCount,manifest:ro,settings:st};
 },{maxAttempts:1});
 assertSession(auth,actor,schoolId,uid,check);
 const saved=await read(refs.saved);
 if(saved?.saveRevision!==result.saveRevision||saved?.savedBy!==uid||!same(saved.draft.entries,planned.data.entries))throw Error('Main Ledger Save read-back failed; reload before retrying');
 const verified=verifyReviewedClassSnapshot({...scope,manifest:result.manifest,settings:result.settings,saved});
 if(verified.adminReviewed!==false||verified.publicationAllowed!==false||verified.rosterCount!==result.rosterCount)throw Error('Main Ledger verification failed');
 return Object.freeze({mainLedgerSaved:true,saveRevision:verified.saveRevision,rosterCount:verified.rosterCount,publicationAllowed:false,official:false});
}
