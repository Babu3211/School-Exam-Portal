import {boundedReadBatch} from './bounded-read-batch.mjs';
import {sameFirestoreRecord as same} from './firestore-record-equality.mjs';
import {assertFullClassReportEnrollment,configuredReportEnrollment,undecidedElectiveStudents} from './elective-roster-display.mjs';
import {readConfiguredSubjectScope,readRegisteredReportSubjects} from './configured-subject-scope.mjs';
import {prepareConfiguredGradeReview} from './configured-grade-review.mjs';
// Isolated school-internal report candidate; never read private drafts or official publication paths.
import {verifySchoolSession} from './verified-school-session.mjs';
import {loadCompleteClassRoster} from './complete-class-roster.mjs';
import {completeClassDraftId} from './complete-class-draft-document.mjs';
import {verifyReviewedClassSnapshot} from './spark-reviewed-class-save.mjs';
import {electiveSlotForSubject,mayHaveSubjectList,reviewElectiveRosters} from './elective-roster-review.mjs';
import {isLedgerClass,hasSubjectLists,LEDGER_TERMS} from './class-scope.mjs';
import {readUpperSubjectRoster,upperRosterIds} from './upper-subject-roster.mjs';
import {isActiveEnrolledStudent} from './student-enrollment-status.mjs';
import {prepareConfiguredMarksReview} from './configured-marks-review.mjs';
import {convertVerifiedSubjectPreview} from './iemis-verified-subject-preview.mjs';
import {validateSchoolId} from './school-paths.mjs';
import {electiveManifestRef,verifyElectiveManifest} from './elective-roster-manifest.mjs';
// Spark read budget: the full class roster (~100 reads; IEMIS ledgers need DOB,
// Symbol No., IEMIS No. …) is kept in memory for this page session for a few
// minutes and reused while the class roster manifest version is unchanged
// (1 read to check). Nothing is stored on disk.
const ROSTER_TTL_MS=5*60*1000,rosterCache=new Map();
export function clearReportRosterCache(){rosterCache.clear()}
export async function loadSparkReviewedSaveReport({db,api,auth,actor,schoolId,classNo,term,assertCurrent,onProgress=()=>{},configuredMarks=false,configuredGrade=false,reuseRoster=true}){
 validateSchoolId(schoolId);
 const uid=auth?.currentUser?.uid;
 if(!uid||actor?.uid!==uid||actor?.schoolId!==schoolId||actor?.active!==true||!['school_admin','teacher','viewer'].includes(actor?.role)||typeof assertCurrent!=='function')
  throw Error('Verified active school membership required');
 if(!isLedgerClass(classNo)||!LEDGER_TERMS.includes(term))throw Error('Classes 1–12 and exam terms only');
 const role=actor.role;
 const check=()=>{assertCurrent();if(auth.currentUser?.uid!==uid||actor.role!==role||actor.active!==true||actor.schoolId!==schoolId)throw Error('School session changed')};
 const readDocument=async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));check();return snap.exists()?snap.data():null};
 const verify=async()=>{check();const session=await verifySchoolSession({schoolId,uid,readDocument});check();if(session.role!==role)throw Error('School membership changed')};
 const subjectsQuery=()=>readRegisteredReportSubjects({db,api,schoolId,classId:classNo,assertCurrent:check});
 // Server-only query reads to avoid stale browser cache being treated as verified.
 const serverApi={...api,getDocs:api.getDocsFromServer,getDoc:api.getDocFromServer};
 await verify();
 const fullRoster=async()=>{const roster=await loadCompleteClassRoster({db,api:serverApi,actor,schoolId,classId:classNo});check();if(roster.students.some(s=>!isActiveEnrolledStudent(s)))throw Error('Inactive student in reviewed roster');return roster;};
 const cacheKey=schoolId+'|'+classNo+'|'+uid;
 // Classes 9/10: a changed optional subject does not change the class list's version, so the students are read fresh.
 const cachedRoster=async()=>{
  if(['9','10'].includes(classNo))return fullRoster();
  const hit=reuseRoster===true?rosterCache.get(cacheKey):null;
  if(hit&&Date.now()-hit.at<ROSTER_TTL_MS){
   const m=await api.getDocFromServer(api.doc(db,'schools',schoolId,'class_roster_manifests',classNo));check();
   const d=m.exists()?m.data():null;
   if(d&&d.version===hit.version&&Array.isArray(d.ids)&&d.ids.length===hit.roster.studentIds.length&&[...d.ids].sort().join('\n')===[...hit.roster.studentIds].sort().join('\n'))return structuredClone(hit.roster);
  }
  const roster=await fullRoster();
  const m=await api.getDocFromServer(api.doc(db,'schools',schoolId,'class_roster_manifests',classNo));check();
  if(m.exists()&&Number.isSafeInteger(m.data().version))rosterCache.set(cacheKey,{version:m.data().version,roster:structuredClone(roster),at:Date.now()});
  return roster;
 };
 const [roster,registeredSubjects]=await boundedReadBatch([cachedRoster,subjectsQuery],2,read=>read(),check);
 const subjectScope=await readConfiguredSubjectScope({db,api,schoolId,classId:classNo,examId:term,assertCurrent:check,subjects:registeredSubjects});const subjects=subjectScope.subjects;
 const configured=configuredMarks===true||configuredGrade===true;
 if(!configured)assertFullClassReportEnrollment({schoolId,classId:classNo,students:roster.students,subjects:registeredSubjects,configuredSubjects:subjects});
 // Classes 9–12: who takes which subject; read again inside the transaction below.
 const upperRosters=hasSubjectLists(classNo)?new Map(await boundedReadBatch(subjects.filter(s=>mayHaveSubjectList(classNo,s.name)),8,async s=>[s.id,await readUpperSubjectRoster({db,api,schoolId,classId:classNo,subjectId:s.id})],check)):null;
 const enrollment=configuredReportEnrollment({schoolId,classId:classNo,students:roster.students,subjects,registeredSubjects,upperRosters,openChoices:true});
 const undecided=['9','10'].includes(classNo)?undecidedElectiveStudents(reviewElectiveRosters({schoolId,classId:classNo,students:roster.students,subjects:registeredSubjects.filter(s=>s.active===true)}),roster.students.map(s=>s.id)):null;
 // Marks-only reviews intentionally use the configured subset. A full GPA
 // or Grade Sheet must never silently omit an active subject with no Settings.
 if(!configured&&subjectScope.unconfiguredCount>0)throw Object.assign(Error('Incomplete active subject settings for grade report'),{code:'smss/report-settings-missing',missingSubjectCount:subjectScope.unconfiguredCount,missingSubjectNames:subjectScope.unconfiguredSubjects.map(s=>s.name)});
 if(subjects.length>30)throw Error('Configured report exceeds 30 subjects');
 if(!subjects.length)throw Object.assign(Error('No active examination settings for selected class and term'),{code:'smss/report-settings-missing',missingSubjectCount:subjectScope.unconfiguredCount,missingSubjectNames:subjectScope.unconfiguredSubjects.map(s=>s.name)});
 onProgress('Checking '+subjects.length+' saved subjects for '+roster.count+' students');
 const path=(...parts)=>api.doc(db,'schools',schoolId,...parts);
 const snapshot=await api.runTransaction(db,async tx=>{
  const [school,member,profile,manifestSnap]=await Promise.all([tx.get(path()),tx.get(path('members',uid)),tx.get(path('school_settings','profile')),tx.get(path('class_roster_manifests',classNo))]);check();
  const sc=school.exists()?school.data():null,mem=member.exists()?member.data():null,pr=profile.exists()?profile.data():null;
  if(sc?.id!==schoolId||sc.active!==true||mem?.uid!==uid||mem.schoolId!==schoolId||mem.active!==true||mem.role!==role||pr&&pr.schoolId!==schoolId)throw Error('School membership or profile changed');
  if(sc.rosterManifestMode!=='ready'||sc.sparkReviewedClassSavesEnabled!==true)throw Error('Reviewed class Saves not enabled');
  const manifest=manifestSnap.exists()?manifestSnap.data():null;
  if(!manifest||manifest.schoolId!==schoolId||manifest.classId!==classNo||!Array.isArray(manifest.ids)||!same([...manifest.ids].sort(),[...roster.studentIds].sort()))throw Error('Current roster manifest mismatch');
  const bySubject=new Map(),missing=[];
  // Asked for all at once; checked below one subject after another, exactly as before.
  const records=await Promise.all(subjects.map(s=>{const id=completeClassDraftId({classId:classNo,subjectId:s.id,examId:term});return Promise.all([tx.get(path('subjects',s.id)),tx.get(path('mark_settings',id)),tx.get(path('spark_reviewed_class_saves',id)),upperRosters?.has(s.id)?tx.get(electiveManifestRef(api,db,schoolId,classNo,s.id)):null])}));check();
  for(const [at,subject] of subjects.entries()){
   const expectedIds=enrollment.get(subject.id);
   const electiveSubject=['9','10'].includes(classNo)&&!!electiveSlotForSubject(subject.name);
   const listed=upperRosters?.has(subject.id)===true;
   if(!electiveSubject&&!listed&&expectedIds.length!==roster.count)throw Error('Subject roster must be the full class');
   const id=completeClassDraftId({classId:classNo,subjectId:subject.id,examId:term});
   const [current,settings,stored,choice]=records[at];
   if(!current.exists()||!same({...current.data(),id:subject.id},subject))throw Error('Subject changed during report');
   if(!settings.exists())throw Object.assign(Error('Missing settings for '+subject.name),{code:'smss/report-settings-missing',missingSubjectName:subject.name});
   const config=settings.data();
   if(config.id!==id||config.active!==true)throw Error('Inactive or mismatched settings');
   const initial=subjectScope.settings.find(s=>s.subjectId===subject.id);
   const currentConfig={id:config.id,schoolId:config.schoolId,classId:config.classId,subjectId:config.subjectId,examId:config.examId,active:config.active,components:config.components};
   if(!same(initial,currentConfig))throw Error('Settings changed during report; reload');
   if(!stored.exists()){missing.push(subject.name);if(configuredGrade===true)bySubject.set(subject.id,{components:config.components,entries:[],missing:true});continue;}
   // Classes 9/10 optional subject: the saved roster is the elective roster, which
   // must equal the students whose current choice names this subject (V46 parity).
   let elective;
   if(listed){
    const e=choice;
    if(!same(upperRosterIds(e.exists()?e.data():null,{schoolId,classId:classNo,subjectId:subject.id}),upperRosters.get(subject.id)))throw Error('Subject student list changed during report; reload');
    if(e.exists()&&expectedIds.length)elective=e.data();
    if(!expectedIds.length){bySubject.set(subject.id,{components:config.components,entries:[]});continue;}
   }
   if(electiveSubject){
    const e=await tx.get(electiveManifestRef(api,db,schoolId,classNo,subject.id));check();
    elective=e.exists()?e.data():null;
    // Students who have not chosen yet are on no list.
    const want=expectedIds.filter(id=>!undecided.get(electiveSlotForSubject(subject.name)).has(id)).sort();
    // Nobody takes the subject any more: its last list cannot be empty, and it closes nothing for the others.
    if(!want.length){bySubject.set(subject.id,{components:config.components,entries:[]});continue;}
    const ids=verifyElectiveManifest({schoolId,classId:classNo,subjectId:subject.id,manifest,elective});
    if(ids.length!==want.length||ids.some((x,i)=>x!==want[i]))throw Object.assign(Error('ऐच्छिक विषय '+subject.name+' को सुरक्षित विद्यार्थी सूची र विद्यार्थीको हालको छनोट मिलेन। Admin ले "ऐच्छिक सूची अद्यावधिक" गरेर सम्बन्धित अङ्क फेरि Save गर्नुपर्छ।'),{code:'smss/elective-roster-stale',subjectName:subject.name});
   }
   const verified=verifyReviewedClassSnapshot({schoolId,classId:classNo,subjectId:subject.id,examId:term,manifest,settings:config,saved:stored.data(),elective});
   bySubject.set(subject.id,{components:config.components,entries:verified.entries});
  }
  // As in V46, a ledger opens with '—' for subjects not yet saved (never when nothing is saved).
  if(missing.length&&(!(configuredGrade===true||configuredMarks===true)||missing.length===subjects.length))throw Object.assign(Error('Reviewed class Save missing'),{code:'smss/report-reviewed-save-missing',missingSubjectName:missing.length===subjects.length?undefined:missing[0],missingSubjectNames:missing,missingSubjectCount:missing.length,allReviewedSavesMissing:role==='school_admin'&&missing.length===subjects.length});
  return {missingSubjects:missing,school:{nameEnglish:pr?.nameEnglish||sc.name,nameNepali:pr?.nameNepali||'',addressEnglish:pr?.addressEnglish||'',addressNepali:pr?.addressNepali||''},bySubject};
 });
 // Spark read budget: the roster is NOT read a second time (100+ reads). The
 // transaction above already pinned the class roster manifest (ids + version)
 // and every subject, Settings and saved ledger; only the small subject and
 // Settings catalogue is re-checked for subjects added or removed meanwhile.
 const afterRegistered=await subjectsQuery();check();
 if(!same(registeredSubjects,afterRegistered))throw Error('Registered subject catalogue changed during report; reload');
 const afterScope=await readConfiguredSubjectScope({db,api,schoolId,classId:classNo,examId:term,assertCurrent:check,subjects:afterRegistered});const afterSubjects=afterScope.subjects;
 if(!same(afterSubjects,subjects)||subjectScope.unconfiguredCount!==afterScope.unconfiguredCount||!same(subjectScope.settings,afterScope.settings))throw Error('Subjects changed during reviewed Save report; reload');
 await verify();
 const input={schoolId,school:snapshot.school,classNo,term,students:roster.students,subjects,registeredSubjects,bySubject:snapshot.bySubject,upperRosters,openChoices:true};
 const result=configuredMarks===true?prepareConfiguredMarksReview({...input,allowMissingSubjects:true}):configuredGrade===true?prepareConfiguredGradeReview(input):convertVerifiedSubjectPreview(input);check();
 return Object.freeze({...result,unconfiguredSubjectCount:subjectScope.unconfiguredCount,unconfiguredSubjectNames:subjectScope.unconfiguredSubjects.map(s=>s.name),settingsSubjectScope:true,reviewedSavePreview:true,schoolInternal:true,official:false,publicationAllowed:false});
}