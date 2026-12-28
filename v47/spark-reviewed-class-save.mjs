import {MAX_CLASS_STUDENTS} from './class-size-limit.mjs';
// Firebase-only school-internal saved marks candidate. No Admin SDK/server.
import {completeClassDraftId} from './complete-class-draft-document.mjs';
import {mayHaveSubjectList} from './elective-roster-review.mjs';
import {isLedgerClass,LEDGER_TERMS} from './class-scope.mjs';
import {verifyStoredCompleteClassDraft,followClassRoster} from './restore-complete-class-draft.mjs';
import {sameFirestoreRecord as same} from './firestore-record-equality.mjs';
import {verifyStoredTeacherMainLedgerDraft,TEACHER_MAIN_LEDGER_DRAFT_FORMAT} from './teacher-class-draft.mjs';
import {verifyElectiveManifest,isElectiveSubject,electiveManifestId} from './elective-roster-manifest.mjs';
const uidOk=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
// Keep aligned with the Firestore Rules.
function scope({schoolId,classId,subjectId,examId}){
 if(typeof schoolId!=='string'||!/^[0-9]{5,20}$/.test(schoolId))throw Error('Invalid school');
 if(!isLedgerClass(classId)||!LEDGER_TERMS.includes(examId))throw Error('Reviewed class Save supports Classes 1–12 and four terms only');
 return {schoolId,classId,subjectId,examId,id:completeClassDraftId({classId,subjectId,examId})};
}
// elective: undefined = class roster; otherwise the Classes 9/10 elective roster manifest (null = missing).
function eligibleRoster(manifest,s,elective){
 if(manifest?.schoolId!==s.schoolId||manifest.classId!==s.classId||!Number.isSafeInteger(manifest.version)||manifest.version<1||!Array.isArray(manifest.ids)||!manifest.ids.length||manifest.ids.length>MAX_CLASS_STUDENTS||manifest.ids.some(x=>!uidOk(x))||new Set(manifest.ids).size!==manifest.ids.length)throw Error('Verified roster required');
 if(elective!==undefined)return verifyElectiveManifest({schoolId:s.schoolId,classId:s.classId,subjectId:s.subjectId,manifest,elective});
 return [...manifest.ids].sort();
}
function validateData({s,manifest,settings,stored,elective,ids=eligibleRoster(manifest,s,elective)}){
 if(settings?.id!==s.id||settings.active!==true)throw Error('Current settings required');
 const verified=verifyStoredCompleteClassDraft({...s,settings:{...settings,settingsId:s.id},expectedStudentIds:ids,stored});
 if(!same(verified.entries.map(x=>x.studentId),ids))throw Error('Canonical complete roster order required');
 return verified;
}
function refs(db,api,s,uid){
 const path=(...p)=>api.doc(db,'schools',s.schoolId,...p);
 return {school:path(),member:path('members',uid),manifest:path('class_roster_manifests',s.classId),settings:path('mark_settings',s.id),source:path('class_mark_drafts',s.id),saved:path('spark_reviewed_class_saves',s.id),review:rev=>path('class_mark_draft_reviews',s.id,'revisions','r'+rev),subject:path('subjects',s.subjectId),elective:()=>path('elective_roster_manifests',electiveManifestId(s.classId,s.subjectId))};
}
function identity(s,actor,auth,write){
 const uid=auth?.currentUser?.uid,role=actor?.role;
 if(!uidOk(uid)||actor?.uid!==uid||actor?.active!==true||actor?.schoolId!==s.schoolId||!(write?role==='school_admin':['school_admin','teacher','viewer'].includes(role)))throw Error('Verified active school membership required');
 return {uid,role,check:()=>{if(auth.currentUser?.uid!==uid||actor.uid!==uid||actor.role!==role||actor.active!==true||actor.schoolId!==s.schoolId)throw Error('School session changed')}};
}
function member(s,i,school,mem){
 if(school?.id!==s.schoolId||school.active!==true||mem?.uid!==i.uid||mem.schoolId!==s.schoolId||mem.role!==i.role||mem.active!==true)throw Error('Current membership required');
}
function requireEnabled(school,write=false){
 if(school.rosterManifestMode!=='ready'||school.sparkReviewedClassSavesEnabled!==true)throw Error('Reviewed class Saves not enabled');
 if(write&&school.academicWriteFrozen!==undefined&&school.academicWriteFrozen!==false)throw Error('Academic writes frozen');
}
const get=async(tx,ref)=>{const r=await tx.get(ref);return r.exists()?r.data():null};
// Reads the subject and, for a Classes 9/10 optional subject, its elective roster.
// Returns undefined for ordinary subjects (class roster applies).
// The two are asked for together with the other records of the same transaction (`subjectRecords`), one trip less each.
const subjectRecords=(tx,r,s)=>Promise.all([get(tx,r.subject),['9','10','11','12'].includes(s.classId)?get(tx,r.elective()):null]);
function electiveFor([subject,list],s){
 if(subject?.schoolId!==s.schoolId||subject.class!==s.classId||subject.active!==true||typeof subject.name!=='string')throw Error('Active class subject required');
 if(mayHaveSubjectList(s.classId,subject.name))return list??undefined;
 return isElectiveSubject(s.classId,subject.name)?list:undefined;
}
export async function saveReviewedClass({db,api,auth,actor,expectedDraftRevision,expectedSaveRevision=0,expectedDraftSnapshot=null,assertCurrent=()=>{},...input}){
 const s=scope(input),i=identity(s,actor,auth,true),r=refs(db,api,s,i.uid);
 if(!Number.isSafeInteger(expectedDraftRevision)||expectedDraftRevision<1||!Number.isSafeInteger(expectedSaveRevision)||expectedSaveRevision<0||expectedSaveRevision>=1000000000)throw Error('Exact revision required');
 assertCurrent();
 const result=await api.runTransaction(db,async tx=>{
  assertCurrent();
  const [subject,school,mem,manifest,settings,stored,prior,review]=await Promise.all([subjectRecords(tx,r,s),...[r.school,r.member,r.manifest,r.settings,r.source,r.saved,r.review(expectedDraftRevision)].map(x=>get(tx,x))]);
  assertCurrent();i.check();member(s,i,school,mem);requireEnabled(school,true);
  if(expectedDraftSnapshot!==null&&!same(expectedDraftSnapshot,stored))throw Error('Reviewed Draft changed; reload');
  const elective=electiveFor(subject,s);
  const verified=validateData({s,manifest,settings,stored,elective});
  if(verified.revision!==expectedDraftRevision||(prior?.saveRevision??0)!==expectedSaveRevision)throw Error('Saved marks or Draft changed; reload');
  if(review?.format!=='smss-v47-private-class-review-v1'||review.schoolId!==s.schoolId||review.draftId!==s.id||review.reviewedBy!==i.uid||!same(review.draft,stored)||!same(review.components,settings.components))throw Error('Exact current Admin review required');
  const data={format:'smss-v47-spark-reviewed-class-save-v1',schoolId:s.schoolId,classId:s.classId,subjectId:s.subjectId,examId:s.examId,rosterVersion:manifest.version,saveRevision:expectedSaveRevision+1,savedBy:i.uid,savedAt:api.serverTimestamp(),draft:stored,components:settings.components};
  if(new TextEncoder().encode(JSON.stringify(data)).length>800000)throw Error('Saved class exceeds safe document size');
  assertCurrent();i.check();tx.set(r.saved,data);
  return {saved:verified.rosterCount,saveRevision:data.saveRevision,official:false,publicationAllowed:false};
 },{maxAttempts:2});
 assertCurrent();i.check();return Object.freeze(result);
}
export async function readReviewedClass({db,api,auth,actor,...input}){
 const s=scope(input),i=identity(s,actor,auth,false),r=refs(db,api,s,i.uid);
 const result=await api.runTransaction(db,async tx=>{
  const [subject,school,mem,manifest,settings,saved]=await Promise.all([subjectRecords(tx,r,s),...[r.school,r.member,r.manifest,r.settings,r.saved].map(x=>get(tx,x))]);
  i.check();member(s,i,school,mem);requireEnabled(school);
  const elective=electiveFor(subject,s);
  return verifyReviewedClassSnapshot({...s,manifest,settings,saved,elective});
 });
 i.check();return Object.freeze(result);
}

// Used by the multi-subject report inside its single read transaction.
// Correcting a student's name also raises the class roster version. Marks are stored by student ID,
// so an earlier version stays valid while the exact same students are in the class (checked below).
export function verifyReviewedClassSnapshot({manifest,settings,saved,elective,...input}){
 const s=scope(input);
 if(saved?.format!=='smss-v47-spark-reviewed-class-save-v1'||Object.keys(saved).sort().join(',')!=='classId,components,draft,examId,format,rosterVersion,saveRevision,savedAt,savedBy,schoolId,subjectId'||['schoolId','classId','subjectId','examId'].some(k=>saved[k]!==s[k])||!Number.isSafeInteger(saved.rosterVersion)||saved.rosterVersion<1||!(saved.rosterVersion<=manifest?.version)||!Number.isSafeInteger(saved.saveRevision)||saved.saveRevision<1||!uidOk(saved.savedBy)||!same(saved.components,settings?.components))throw Error('Saved class is missing or stale');
 const teacherSaved=saved.draft?.format===TEACHER_MAIN_LEDGER_DRAFT_FORMAT;
 if(teacherSaved&&saved.draft.updatedBy!==saved.savedBy)throw Error('Teacher saved record identity mismatch');
 const verified=followClassRoster({stored:saved.draft,expectedStudentIds:eligibleRoster(manifest,s,elective),verify:ids=>
  teacherSaved?verifyStoredTeacherMainLedgerDraft({...s,actor:{uid:saved.savedBy,schoolId:s.schoolId,role:'teacher',active:true},settings:{...settings,settingsId:s.id},expectedStudentIds:ids,stored:saved.draft}):validateData({s,manifest,settings,stored:saved.draft,ids})});
 return {...verified,saveRevision:saved.saveRevision,adminReviewed:!teacherSaved,schoolInternal:true,official:false,publicationAllowed:false};
}
