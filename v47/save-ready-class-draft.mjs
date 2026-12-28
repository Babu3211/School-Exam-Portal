import {hasSubjectLists} from './class-scope.mjs';
import {readUpperSubjectRoster} from './upper-subject-roster.mjs';
import {MAX_CLASS_STUDENTS} from './class-size-limit.mjs';
import {electiveSlotForSubject} from './elective-roster-review.mjs';
import {readElectiveDraftCatalogue,recheckElectiveDraftRoster} from './elective-draft-transaction.mjs';
// Ready-mode compact save. Existing draft preparation, stored format,
// assignment, subject and scope invariants are reused. Legacy route remains
// unchanged. No official mark write or publication.
import {compactDraftRoster,sameDraftRoster} from './draft-roster-source.mjs';
import {completeClassDraftId,prepareCompleteClassDraft} from './complete-class-draft-document.mjs';
import {prepareTeacherClassDraft,verifyStoredTeacherClassDraft} from './teacher-class-draft.mjs';
import {sameMarkJson} from './mark-json-equality.mjs';
import {validateConfiguredMarkComponents} from './configured-mark-preflight.mjs';

export async function tryReadyClassDraftSave({db,api,actor,schoolId,classId,subjectId,examId,drafts,expectedRevision,loadedContext=null,reviewedTeacher=null,check,postCommitError}){
 // Do not introduce a cache-based decision for production. Existing SDK mocks
 // without a server read retain the legacy path.
 if(typeof api.getDocFromServer!=='function'){
  if(loadedContext!==null)throw Error('Server roster read required');
  return null;
 }
 const pinned=loadedContext===null?null:structuredClone(loadedContext);
 if(loadedContext!==null&&(!pinned||typeof pinned!=='object'||!Number.isSafeInteger(pinned.rosterVersion)||pinned.rosterVersion<1||!Array.isArray(pinned.components)))throw Error('Invalid loaded roster or settings context');
 check();
 const ref=(...p)=>api.doc(db,'schools',schoolId,...p),id=completeClassDraftId({classId,subjectId,examId});
 const schoolRef=ref();
 // A pinned caller must NEVER fall back to legacy. The transaction checks
 // the authoritative registry, role and all other dependencies before write.
 // Unpinned callers still need the independent server mode decision.
 let registry=null;
 if(!pinned){
  registry=await api.getDocFromServer(schoolRef);
  check();
  if(!registry.exists()||registry.data()?.id!==schoolId||registry.data()?.active!==true)throw Error('School unavailable');
  const mode=registry.data().rosterManifestMode??'legacy';
  if(mode==='legacy')return null;
  if(mode!=='ready')throw Error('Roster setup is locked; reload class');
 }
 // Explicit opt-in from a verified elective display; no fallback to a full class.
 const elective=pinned?.electiveStudentIds!==undefined;
 if(elective&&(!Array.isArray(pinned.electiveStudentIds)||!pinned.electiveStudentIds.length||new Set(pinned.electiveStudentIds).size!==pinned.electiveStudentIds.length))throw Error('Invalid loaded elective roster');
 if(reviewedTeacher!==null&&(!elective||actor.role!=='school_admin'||expectedRevision!==0||!pinned))throw Error('Reviewed elective copy requires pinned create-only Admin Draft');
 // Whole class: the subject's own list is read together with the other records, to be sure none was saved meanwhile.
 const wholeClassList=!elective&&hasSubjectLists(classId);
 const catalogue=elective?await readElectiveDraftCatalogue({db,api,schoolId,classId,check}):null;
 const uid=actor.uid,role=actor.role,teacher=role==='teacher';
 const target=teacher?ref('teacher_mark_drafts',uid,'class_drafts',id):ref('class_mark_drafts',id);
 const rosterRef=ref('class_roster_manifests',classId);
 const refs=[schoolRef,ref('members',uid),ref('subjects',subjectId),ref('mark_settings',id),rosterRef,target];
 if(teacher)refs.push(ref('teacher_assignments',schoolId+':'+uid+':'+classId+':'+subjectId));
 const validate=snaps=>{
  check();
  const [school,member,subject,setting,manifest,prior,assignment]=snaps;
  const s=school.data(),m=member.data(),sub=subject.data(),c=setting.data(),d=assignment?.data();
  if(!school.exists()||s?.id!==schoolId||s.active!==true||s.rosterManifestMode!=='ready'||(s.academicWriteFrozen!==undefined&&s.academicWriteFrozen!==false)||!member.exists()||m?.uid!==uid||m.schoolId!==schoolId||m.role!==role||m.active!==true)throw Error('School membership or roster mode changed');
  if(!subject.exists()||sub?.schoolId!==schoolId||sub.class!==classId||sub.active!==true||teacher&&(typeof sub.name!=='string'||!sub.name.trim()))throw Error('Active class subject missing or changed');
  if(teacher&&(!assignment.exists()||d?.schoolId!==schoolId||d.uid!==uid||d.classId!==classId||d.subjectId!==subjectId||d.active!==true))throw Error('Teacher subject assignment revoked or mismatched');
  if(!setting.exists()||c?.id!==id)throw Error('Verified Examination Settings missing');
  const settings={...c,settingsId:id};
  validateConfiguredMarkComponents(settings,{schoolId,classId,subjectId,examId});
  if(['9','10'].includes(classId)&&electiveSlotForSubject(sub.name)&&!elective)throw Object.assign(Error('Elective Draft requires verified subject-specific roster'),{code:'smss/elective-roster-required'});
  const roster=compactDraftRoster(manifest,schoolId,classId);
  if(roster.count>MAX_CLASS_STUDENTS)throw new RangeError('A class may have at most 100 students. Nothing was saved.');
  return {roster,settings,prior};
 };
 // The independent preflight pins the roster version and exact settings.
 // The registry read above is reused, not fetched again before preflight.
 const before=pinned?null:validate([registry,...await Promise.all(refs.slice(1).map(r=>api.getDocFromServer(r)))]);
 const input=structuredClone(drafts);
 const prepare=current=>(teacher?prepareTeacherClassDraft:prepareCompleteClassDraft)({actor,schoolId,classId,subjectId,examId,settings:current.settings,expectedStudentIds:current.elective?.studentIds??current.roster.studentIds,drafts:input,expectedRevision});
 let planned=before?prepare(before):null,committedContext=null,unchanged=false;
 const checkPinned=current=>{
  if(pinned&&(pinned.rosterVersion!==current.roster.version||!sameMarkJson(pinned.components,current.settings.components)))throw Error('Loaded class roster or settings changed; reload class');
 };
 const checkPrior=prior=>{
  const current=prior.exists()?prior.data()?.revision:0;
  if(!Number.isSafeInteger(current)||current!==expectedRevision)throw Error('Class Draft changed in another session. Reload before saving.');
  if(prior.exists()){
   const p=prior.data();
   if(p?.format!==planned.data.format||p.state!=='draft'||p.schoolId!==schoolId||p.classId!==classId||p.subjectId!==subjectId||p.examId!==examId||p.settingsId!==id||teacher&&p.updatedBy!==uid)throw Error('Stored Draft identity mismatch');
  }
 };
 if(before)checkPrior(before.prior);
 await api.runTransaction(db,async tx=>{
  const [ownList,...records]=await Promise.all([wholeClassList?readUpperSubjectRoster({db,api,schoolId,classId,subjectId,get:r=>tx.get(r)}):null,...refs.map(r=>tx.get(r))]);
  const current=validate(records);
  if(before&&!sameDraftRoster(before.roster,current.roster))throw Error('Class roster changed before Draft commit');
  if(before&&!sameMarkJson(before.settings.components,current.settings.components))throw Error('Examination Settings changed before Draft commit');
  checkPinned(current);
  if(ownList)throw Error('Loaded elective roster changed; reload');
  if(elective){
   current.elective=await recheckElectiveDraftRoster({db,api,get:r=>tx.get(r),schoolId,classId,subjectId,roster:current.roster,catalogue,check});
   if(!sameMarkJson(current.elective.studentIds,pinned.electiveStudentIds))throw Error('Loaded elective roster changed; reload');
  }
  if(pinned)planned=prepare(current);
  if(reviewedTeacher!==null){
   const teacherUid=reviewedTeacher.teacherUid;
   const [member,duty,source]=await Promise.all([tx.get(ref('members',teacherUid)),tx.get(ref('teacher_assignments',schoolId+':'+teacherUid+':'+classId+':'+subjectId)),tx.get(ref('teacher_mark_drafts',teacherUid,'class_drafts',id))]);check();
   const m=member.data(),d=duty.data(),stored=source.data();
   if(!member.exists()||m?.uid!==teacherUid||m.schoolId!==schoolId||m.role!=='teacher'||m.active!==true||!duty.exists()||d?.uid!==teacherUid||d.schoolId!==schoolId||d.classId!==classId||d.subjectId!==subjectId||d.active!==true||!source.exists()||stored?.revision!==reviewedTeacher.revision||!sameMarkJson(reviewedTeacher.components,validateConfiguredMarkComponents(current.settings,{schoolId,classId,subjectId,examId})))throw Error('Reviewed Teacher Draft or assignment changed');
   const verified=verifyStoredTeacherClassDraft({actor:{uid:teacherUid,schoolId,role:'teacher',active:true},schoolId,classId,subjectId,examId,settings:current.settings,expectedStudentIds:current.elective.studentIds,stored});
   const ordered=[...verified.entries].sort((a,b)=>a.studentId<b.studentId?-1:a.studentId>b.studentId?1:0);
   if(current.prior.exists()||!sameMarkJson(ordered,planned.data.entries))throw Error('Existing Admin Draft retained or reviewed Teacher marks changed');
  }
  checkPrior(current.prior);check();
  // Only skip a write for the exact current, unchanged revision. Compare
  // every persisted field (except its timestamp) against the normalized plan.
  // Keep the authoritative post-transaction roster/settings/readback check.
  unchanged=false;
  if(current.prior.exists()&&reviewedTeacher===null){
   const {updatedAt,...previous}=current.prior.data();
   const sameRevision={...planned.data,revision:expectedRevision};
   if(sameMarkJson(previous,sameRevision)){
    planned={...planned,data:sameRevision};unchanged=true;
   }
  }
  if(!unchanged)tx.set(target,{...planned.data,updatedAt:api.serverTimestamp()});
  committedContext=current;
 },{maxAttempts:2});
 try{
  // Independent server verification retains the existing post-commit error
  // contract. No blind retry if the acknowledged write cannot be verified.
  const [fresh,...records]=await Promise.all([elective?readElectiveDraftCatalogue({db,api,schoolId,classId,check}):null,...refs.map(r=>api.getDocFromServer(r))]);
  const after=validate(records);
  if(!sameDraftRoster(committedContext.roster,after.roster)||!sameMarkJson(committedContext.settings.components,after.settings.components)||!after.prior.exists())throw Error('Committed Draft roster or settings changed');
  if(elective){
   const evidence=await recheckElectiveDraftRoster({db,api,get:r=>api.getDocFromServer(r),schoolId,classId,subjectId,roster:after.roster,catalogue:fresh,check});
   if(!sameMarkJson(evidence,committedContext.elective))throw Error('Committed elective enrollment or catalogue changed');
  }
  const {updatedAt,...persisted}=after.prior.data();
  if(!sameMarkJson(persisted,planned.data))throw Error('Committed Draft revision or contents changed');
  check();
 }catch(cause){throw postCommitError(planned,cause);}
 return Object.freeze({schoolId,classId,subjectId,examId,rosterCount:planned.rosterCount,savedDraft:true,unchanged,rosterReverified:true,revision:planned.data.revision,updatedBy:uid,officialMarksWritten:false,publicationAllowed:false});
}
