// Trusted bootstrap candidate, NOT a browser write service. Reuses the
// canonical roster document and existing exact-name candidate builder.
import {SCHOOL_CLASSES,validSchoolClass} from './class-catalog.mjs';
import {validateSchoolId} from './school-paths.mjs';
import {STUDENT_OPTIONAL_FIELDS,validateStudent} from './student-validation.mjs';
import {studentDisplayName} from './student-display-name.mjs';
import {isActiveEnrolledStudent} from './student-enrollment-status.mjs';
import {buildDisplayRosterCandidate} from './display-roster-candidate.mjs';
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
