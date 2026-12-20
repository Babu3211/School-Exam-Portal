import {MAX_CLASS_STUDENTS,classLimitMessage} from './class-size-limit.mjs';
// Trusted bootstrap candidate, NOT a browser write service. Reuses the
// canonical roster document and existing exact-name candidate builder.
import {SCHOOL_CLASSES,validSchoolClass} from './class-catalog.mjs';
import {validateSchoolId} from './school-paths.mjs';
import {STUDENT_OPTIONAL_FIELDS,validateStudent} from './student-validation.mjs';
import {studentDisplayName} from './student-display-name.mjs';
import {isActiveEnrolledStudent} from './student-enrollment-status.mjs';
import {buildDisplayRosterCandidate} from './display-roster-candidate.mjs';
import {sameMarkJson} from './mark-json-equality.mjs';
const validId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(id);
const allowed=new Set(['name','class','schoolId','active',...Object.keys(STUDENT_OPTIONAL_FIELDS)]);
export function prepareNamedRosterBootstrap({schoolId,students}){
 validateSchoolId(schoolId);
 if(!Array.isArray(students)||students.length>2000)throw Error('Complete bounded student inventory required');
 const buckets=new Map(SCHOOL_CLASSES.map(cls=>[cls,[]])),seen=new Set();
 for(const {id,fields:p} of students){
  if(!validId(id)||seen.has(id)||!p||p.schoolId!==schoolId||!validSchoolClass(p.class)||!isActiveEnrolledStudent(p))throw Error('Invalid, inactive, duplicate or foreign enrollment');
  if(Object.keys(p).some(k=>!allowed.has(k))||typeof p.name!=='string'||p.name!==studentDisplayName(p)||p.name!==validateStudent(p).name||Object.entries(STUDENT_OPTIONAL_FIELDS).some(([k,max])=>Object.hasOwn(p,k)&&(typeof p[k]!=='string'||p[k].length>max)))throw Error('Student schema requires operator reconciliation');
  seen.add(id);buckets.get(p.class).push({...p,id});
 }
 for(const [classId,list] of buckets)if(list.length>MAX_CLASS_STUDENTS)throw RangeError(classLimitMessage()+' (Class '+classId+': '+list.length+')');
 return SCHOOL_CLASSES.map(classId=>buildDisplayRosterCandidate({schoolId,classId,students:buckets.get(classId)}));
}
// Explicit emulator-only execution. Production operators have NO callable
// activation path here. An approved runtime, deployed matching rules and
// reviewed live writer/migration/eligibility inventory are separate gates.
export async function bootstrapNamedRostersInEmulator({firestore,schoolId,projectId,emulatorHost}){
 validateSchoolId(schoolId);
 if(projectId!=='demo-smss-v47-browser'||emulatorHost!=='127.0.0.1:8081'||process.env.GCLOUD_PROJECT!==projectId||process.env.FIRESTORE_EMULATOR_HOST!==emulatorHost)throw Error('Exact isolated emulator required');
 const registry=firestore.doc('schools/'+schoolId);
 return firestore.runTransaction(async tx=>{
  const school=await tx.get(registry),s=school.data();
  if(!school.exists||s?.id!==schoolId||s.active!==true||s.rosterManifestMode!=='bootstrap')throw Error('Trusted bootstrap lock required');
  // All reads precede writes. A transaction snapshot and query establish
  // complete membership; the 2001st row is a hard refusal, never truncated.
  const [studentDocs,existing]=await Promise.all([
   tx.get(registry.collection('students').limit(2001)),
   tx.get(registry.collection('class_roster_manifests').limit(1))
  ]);
  if(!existing.empty)throw Error('Existing roster manifest retained; bootstrap refused');
  const manifests=prepareNamedRosterBootstrap({schoolId,students:studentDocs.docs.map(d=>({id:d.id,fields:d.data()}))});
  for(const manifest of manifests)tx.create(registry.collection('class_roster_manifests').doc(manifest.classId),manifest);
  tx.update(registry,{rosterManifestMode:'ready'});
  return {schoolId,classes:manifests.length,students:studentDocs.size,emulatorOnly:true};
 });
}

// Trusted, exact legacy-to-ready plan. No write authority in this function.
// The confirmation binds the registry version and every proposed roster row.
export async function inspectLegacyRosterPlan({tx,registry,schoolId}){
 validateSchoolId(schoolId);
 if(registry.path!=='schools/'+schoolId)throw Error('Wrong registry path');
 const school=await tx.get(registry),s=school.data();
 if(!school.exists||s?.id!==schoolId||s.active!==true||(s.rosterManifestMode??'legacy')!=='legacy'||!school.updateTime)throw Error('Active legacy school required');
 const [studentDocs,existing]=await Promise.all([
  tx.get(registry.collection('students').limit(2001)),
  tx.get(registry.collection('class_roster_manifests').limit(1))
 ]);
 if(!existing.empty)throw Error('Existing roster manifest retained; bootstrap refused');
 const manifests=prepareNamedRosterBootstrap({schoolId,students:studentDocs.docs.map(d=>({id:d.id,fields:d.data()}))});
 const {createHash}=await import('node:crypto');
 const confirmation=createHash('sha256').update(JSON.stringify([schoolId,school.updateTime.seconds,school.updateTime.nanoseconds,manifests])).digest('hex');
 return {manifests,confirmation,students:studentDocs.size};
}
export async function previewLegacyRosterPlan({firestore,schoolId}){
 const registry=firestore.doc('schools/'+validateSchoolId(schoolId));
 return firestore.runTransaction(async tx=>{
  const p=await inspectLegacyRosterPlan({tx,registry,schoolId});
  return {schoolId,students:p.students,classes:p.manifests.length,byClass:p.manifests.map(m=>({classId:m.classId,students:m.ids.length})),confirmation:p.confirmation,writeAuthorized:false,manifestActivated:false};
 },{readOnly:true});
}
// One transaction, synthetic emulator only. Re-derive the full reviewed
// plan at commit time, never update any student, mark, role or school profile.
// No live write entrypoint; explicit owner approval and live operator review
// are separate requirements.
export async function activateReviewedLegacyRosterInEmulator({firestore,schoolId,projectId,emulatorHost,confirmation,approval}){
 validateSchoolId(schoolId);
 if(projectId!=='demo-smss-v47-browser'||emulatorHost!=='127.0.0.1:8081'||process.env.GCLOUD_PROJECT!==projectId||process.env.FIRESTORE_EMULATOR_HOST!==emulatorHost||firestore.projectId!==projectId)throw Error('Exact isolated emulator required');
 if(approval!=='ACTIVATE SYNTHETIC ROSTERS'||! /^[a-f0-9]{64}$/.test(confirmation??''))throw Error('Exact synthetic approval required');
 const result=await commitReviewedLegacyRoster({firestore,schoolId,confirmation});
 return {...result,emulatorOnly:true};
}
// Trusted Admin SDK helper: caller must establish explicit operator authority.
// The same transaction is exercised by the emulator and operator CLI.
// Never export the underlying manifest contents to callers or logs.
export async function commitReviewedLegacyRoster({firestore,schoolId,confirmation,expectedStudents}){
 validateSchoolId(schoolId);
 if(!/^[a-f0-9]{64}$/.test(confirmation??''))throw Error('Exact reviewed plan required');
 const registry=firestore.doc('schools/'+schoolId);
 const p=await firestore.runTransaction(async tx=>{
  const plan=await inspectLegacyRosterPlan({tx,registry,schoolId});
  if(plan.confirmation!==confirmation||(expectedStudents!==undefined&&plan.students!==expectedStudents))throw Error('Reviewed roster changed');
  for(const m of plan.manifests)tx.create(registry.collection('class_roster_manifests').doc(m.classId),m);
  tx.update(registry,{rosterManifestMode:'ready'});
  return plan;
 });
 // A separate read-only snapshot confirms committed values. If a legitimate
 // subsequent edit races the check, do not retry or roll back automatically.
 await firestore.runTransaction(async tx=>{
  const school=await tx.get(registry),s=school.data();
  const actual=await tx.get(registry.collection('class_roster_manifests').limit(16));
  if(!school.exists||s?.id!==schoolId||s.active!==true||s.rosterManifestMode!=='ready'||actual.size!==p.manifests.length)throw Error('Commit verification requires operator inspection');
  const rows=new Map(actual.docs.map(d=>[d.id,d.data()]));
  if(p.manifests.some(m=>!sameMarkJson(rows.get(m.classId),m)))throw Error('Commit verification requires operator inspection');
 },{readOnly:true});
 return {schoolId,classes:p.manifests.length,students:p.students,manifestActivated:true,verified:true};
}
