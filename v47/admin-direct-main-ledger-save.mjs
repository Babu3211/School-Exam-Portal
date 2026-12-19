// Direct School Admin Save to the school-internal Main Marks Ledger.
// One complete-class transaction; no private Draft or Review documents are written.
import {completeClassDraftId,prepareCompleteClassDraft} from './complete-class-draft-document.mjs';
import {verifyStoredCompleteClassDraft} from './restore-complete-class-draft.mjs';
import {loadDraftRoster,recheckDraftRosterTransaction} from './draft-roster-source.mjs';
import {isActiveEnrolledStudent} from './student-enrollment-status.mjs';
import {validateConfiguredMarkComponents} from './configured-mark-preflight.mjs';
import {electiveSlotForSubject} from './elective-roster-review.mjs';
import {sameFirestoreRecord as same} from './firestore-record-equality.mjs';
import {verifyReviewedClassSnapshot} from './spark-reviewed-class-save.mjs';
import {validateSchoolId} from './school-paths.mjs';

export const ADMIN_MAIN_LEDGER_DRAFT_FORMAT='smss-v47-admin-main-ledger-v1';
const uidOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const validTimestamp=v=>v instanceof Date?Number.isFinite(v.getTime()):typeof v?.toMillis==='function';
const read=async(tx,ref)=>{const s=await tx.get(ref);return s.exists()?s.data():null};
function assertSession(auth,actor,schoolId,uid,check){
 check();
 if(auth?.currentUser?.uid!==uid||actor?.uid!==uid||actor?.role!=='school_admin'||actor.active!==true||actor.schoolId!==schoolId)
  throw Error('School Admin session changed');
}
function toLedgerDraft(planned,uid){
 const p=planned.data;
 const entries=Object.fromEntries(p.entries.map(({studentId,isAbsent,values,totalObtained})=>[studentId,{isAbsent,values,totalObtained}]));
 return {format:ADMIN_MAIN_LEDGER_DRAFT_FORMAT,state:'saved',schoolId:p.schoolId,classId:p.classId,subjectId:p.subjectId,
  examId:p.examId,settingsId:p.settingsId,rosterCount:p.rosterCount,revision:p.revision,updatedBy:uid,entries};
}
function toVerifiedDraft(stored){
 if(stored?.format!==ADMIN_MAIN_LEDGER_DRAFT_FORMAT||stored.state!=='saved'||!stored.entries||typeof stored.entries!=='object'||Array.isArray(stored.entries))
  throw Error('Direct Admin Main Ledger record format mismatch');
 const entries=Object.entries(stored.entries).map(([studentId,row])=>({studentId,isAbsent:row?.isAbsent,values:row?.values,totalObtained:row?.totalObtained})).sort((a,b)=>a.studentId.localeCompare(b.studentId));
 return {...stored,format:'smss-v47-complete-class-draft-v1',state:'draft',entries};
}
function assertNebAssignments(records,studentIds,schoolId,classId,subjectId){
 if(!Array.isArray(records)||records.length!==studentIds.length)throw Error('NEB subject assignment roster changed; reload');
 for(let i=0;i<studentIds.length;i++){
  const a=records[i],studentId=studentIds[i];
  if(!a||a.schoolId!==schoolId||a.class!==classId||a.studentId!==studentId||a.subjectId!==subjectId||
     Object.hasOwn(a,'active')&&typeof a.active!=='boolean'||a.active===false)
   throw Error('Every class student must have an active verified NEB subject assignment for this direct Save route');
 }
}
export async function saveAdminMarksToMainLedger({db,api,auth,actor,schoolId,classId,subjectId,examId,drafts,loadedContext,check=()=>{}}){
 validateSchoolId(schoolId);
 const uid=auth?.currentUser?.uid;
 if(!uidOk(uid)||actor?.uid!==uid||actor?.role!=='school_admin'||actor.active!==true||actor.schoolId!==schoolId)
  throw Error('Authenticated School Admin required');
 if(!db||!api||['doc','getDocFromServer','runTransaction','serverTimestamp'].some(k=>typeof api[k]!=='function'))
  throw Error('Verified Firestore transaction adapter required');
 if(!/^(?:ECD|LKG|UKG|[1-9]|1[012])$/.test(classId)||!['weekly','monthly','1st','2nd','3rd','final'].includes(examId))throw Error('Direct Main Ledger Save supports ECD–12 and configured terms only');
 const nebAssignmentOnly=loadedContext?.nebAssignmentOnly===true;
 if((loadedContext?.electiveStudentIds&&!nebAssignmentOnly)||!Number.isSafeInteger(loadedContext?.rosterVersion)||loadedContext.rosterVersion<1)
  throw Error('Verified non-elective class roster required; reload class');
 if(nebAssignmentOnly&&(!['11','12'].includes(classId)||!Array.isArray(loadedContext.nebAssignmentStudentIds)||
    !Array.isArray(loadedContext.fullClassStudentIds)||loadedContext.nebAssignmentStudentIds.length<1||
    loadedContext.nebAssignmentStudentIds.length>70||new Set(loadedContext.nebAssignmentStudentIds).size!==loadedContext.nebAssignmentStudentIds.length||
    !same([...loadedContext.nebAssignmentStudentIds].sort(),[...loadedContext.fullClassStudentIds].sort())))
  throw Error('NEB direct Save requires a verified full-class assignment roster');
 const scope={schoolId,classId,subjectId,examId},id=completeClassDraftId(scope);
 const path=(...parts)=>api.doc(db,'schools',schoolId,...parts);
 const refs={school:path(),member:path('members',uid),manifest:path('class_roster_manifests',classId),
  subject:path('subjects',subjectId),settings:path('mark_settings',id),saved:path('spark_reviewed_class_saves',id)};
 const identity={uid,actor};
 const assert=()=>assertSession(auth,actor,schoolId,identity.uid,check);
 assert();
 const [school,member,manifest,subject,settings,priorSnap]=await Promise.all([
  refs.school,refs.member,refs.manifest,refs.subject,refs.settings,refs.saved
 ].map(ref=>api.getDocFromServer(ref)));
 assert();
 const data=s=>s.exists()?s.data():null;
 const [sc,mem,ro,sub,config,prior]=[school,member,manifest,subject,settings,priorSnap].map(data);
 if(sc?.id!==schoolId||sc.active!==true||sc.rosterManifestMode!=='ready'||sc.sparkReviewedClassSavesEnabled!==true||sc.sparkAdminDirectMainLedgerSaveEnabled!==true||
    sc.academicWriteFrozen===true)throw Error('School Main Ledger Save is not enabled or is frozen');
 if(mem?.uid!==uid||mem.schoolId!==schoolId||mem.role!=='school_admin'||mem.active!==true)throw Error('Active School Admin membership required');
 if(ro?.schoolId!==schoolId||ro.classId!==classId||ro.version!==loadedContext.rosterVersion||
    !Array.isArray(ro.ids)||ro.ids.length<1||ro.ids.length>70||new Set(ro.ids).size!==ro.ids.length)
  throw Error('Verified class roster changed; reload');
 if(sub?.schoolId!==schoolId||sub.class!==classId||sub.active!==true||typeof sub.name!=='string'||
    ['9','10'].includes(classId)&&electiveSlotForSubject(sub.name))throw Error('Active non-elective Subject Settings subject required');
 if(config?.id!==id||config.schoolId!==schoolId||config.classId!==classId||config.subjectId!==subjectId||
    config.examId!==examId||config.active!==true)throw Error('Current Examination Settings required');
 validateConfiguredMarkComponents(config,{schoolId,classId,subjectId,examId});
 const roster=await loadDraftRoster({db,api,actor,schoolId,classId});
 assert();
 if(roster.version!==ro.version||roster.studentIds.length!==ro.ids.length||
    [...roster.studentIds].sort().some((v,i)=>v!==[...ro.ids].sort()[i])||
    roster.students.some(s=>!isActiveEnrolledStudent(s)))throw Error('Active class roster mismatch; reload');
 if(nebAssignmentOnly){
  if(!same([...loadedContext.nebAssignmentStudentIds].sort(),[...roster.studentIds].sort())||
     !same([...loadedContext.fullClassStudentIds].sort(),[...roster.studentIds].sort()))
   throw Error('NEB subject assignment must cover the complete active class for this direct Save route');
  const assignmentSnaps=await Promise.all(roster.studentIds.map(studentId=>api.getDocFromServer(path('subject_assignments',studentId+':'+subjectId))));
  assert();
  assertNebAssignments(assignmentSnaps.map(s=>s.exists()?s.data():null),roster.studentIds,schoolId,classId,subjectId);
 }
 const priorRevision=prior?.saveRevision??0;
 if(!Number.isSafeInteger(priorRevision)||priorRevision<0||priorRevision>=1000000000)throw Error('Existing Main Ledger revision invalid');
 const priorVerified=prior?verifyReviewedClassSnapshot({...scope,manifest:ro,settings:config,saved:prior}):null;
 const existingDraftRevision=priorVerified?.revision??0;
 if(!Number.isSafeInteger(existingDraftRevision)||existingDraftRevision<0)throw Error('Existing Main Ledger data is invalid');
 const planned=prepareCompleteClassDraft({actor,schoolId,classId,subjectId,examId,settings:{...config,settingsId:id},
  expectedStudentIds:roster.studentIds,drafts,expectedRevision:existingDraftRevision});
 const ledgerDraft={...toLedgerDraft(planned,uid),updatedAt:api.serverTimestamp()};
 const ledgerData={format:'smss-v47-spark-reviewed-class-save-v1',schoolId,classId,subjectId,examId,
  rosterVersion:ro.version,saveRevision:priorRevision+1,savedBy:uid,savedAt:api.serverTimestamp(),
  draft:ledgerDraft,components:config.components};
 if(new TextEncoder().encode(JSON.stringify(ledgerData)).length>790000)throw Error('Complete class exceeds safe Main Ledger document size');
 await api.runTransaction(db,async tx=>{
  assert();
  const [s,m,r,subj,c,old]=await Promise.all([refs.school,refs.member,refs.manifest,refs.subject,refs.settings,refs.saved].map(x=>read(tx,x)));
  assert();
  if(s?.id!==schoolId||s.active!==true||s.rosterManifestMode!=='ready'||s.sparkReviewedClassSavesEnabled!==true||s.sparkAdminDirectMainLedgerSaveEnabled!==true||s.academicWriteFrozen===true)
   throw Error('School Save permission changed');
  if(m?.uid!==uid||m.schoolId!==schoolId||m.role!=='school_admin'||m.active!==true)throw Error('School Admin membership changed');
  if(r?.schoolId!==schoolId||r.classId!==classId||r.version!==ro.version||!same(r.ids,ro.ids))throw Error('Class roster changed during Save');
  if(subj?.schoolId!==schoolId||subj.class!==classId||subj.active!==true||subj.name!==sub.name||
    ['9','10'].includes(classId)&&electiveSlotForSubject(subj.name))throw Error('Subject changed during Save');
  if(c?.id!==id||c.schoolId!==schoolId||c.classId!==classId||c.subjectId!==subjectId||c.examId!==examId||c.active!==true||!same(c.components,config.components))throw Error('Examination Settings changed during Save');
  if((old?.saveRevision??0)!==priorRevision||!same(old,prior))throw Error('Main Ledger changed in another session; reload');
  await recheckDraftRosterTransaction({tx,api,db,school:{exists:()=>true,data:()=>s},schoolId,classId,roster});
  if(nebAssignmentOnly){
   const assignments=await Promise.all(roster.studentIds.map(studentId=>read(tx,path('subject_assignments',studentId+':'+subjectId))));
   assertNebAssignments(assignments,roster.studentIds,schoolId,classId,subjectId);
  }
  assert();
  tx.set(refs.saved,ledgerData);
 },{maxAttempts:1});
 assert();
 const [savedSnap,freshRoster]=await Promise.all([api.getDocFromServer(refs.saved),loadDraftRoster({db,api,actor,schoolId,classId})]);
 assert();
 if(!savedSnap.exists())throw Error('Main Ledger Save read-back missing');
 const saved=savedSnap.data();
 const {updatedAt:savedUpdatedAt,...savedDraftFields}=saved?.draft??{};
 const {updatedAt:pendingUpdatedAt,...expectedDraftFields}=ledgerDraft;
 if(saved?.format!==ledgerData.format||saved.saveRevision!==ledgerData.saveRevision||saved.savedBy!==uid||
    saved.rosterVersion!==ro.version||!validTimestamp(saved.savedAt)||
    !validTimestamp(savedUpdatedAt)||!same(savedDraftFields,expectedDraftFields)||
    !same(saved.components,config.components))
  throw Error('Main Ledger Save read-back mismatch; reload before retrying');
 if(freshRoster.version!==ro.version||!same([...freshRoster.studentIds].sort(),[...roster.studentIds].sort())||
    freshRoster.students.some(s=>!isActiveEnrolledStudent(s)))throw Error('Class roster changed after Save; reload and inspect saved revision');
 const verified=verifyStoredCompleteClassDraft({...scope,settings:{...config,settingsId:id},
  expectedStudentIds:roster.studentIds,stored:toVerifiedDraft(saved.draft)});
 if(verified.rosterCount!==roster.studentIds.length||verified.revision!==ledgerDraft.revision)
  throw Error('Main Ledger verification incomplete');
 return Object.freeze({mainLedgerSaved:true,saveRevision:saved.saveRevision,revision:verified.revision,
  rosterCount:verified.rosterCount,publicationAllowed:false,official:false});
}
