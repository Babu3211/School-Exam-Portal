import {MAX_CLASS_STUDENTS,classLimitMessage} from './class-size-limit.mjs';
// Shared transaction for a pre-audited compact roster. Production callers
// require a privileged ready registry state; the isolated emulator wrapper
// explicitly selects its own test collection. No bootstrap or publication.
import {validateStudent,STUDENT_OPTIONAL_FIELDS} from './student-validation.mjs';
// Personal profile only; enrollment, external identifiers, class, electives and historical metadata stay pinned.
export const EDITABLE_STUDENT_PROFILE_FIELDS=Object.freeze(['studentNameNepali','gender','fatherName','motherName','section','permanentAddress','temporaryAddress','dob','dobAD','motherTongue','disabilityType','guardianName','phone']);
import {materializeDisplayRoster} from './display-roster-candidate.mjs';
import {studentDisplayName} from './student-display-name.mjs';
import {isActiveEnrolledStudent} from './student-enrollment-status.mjs';
import {validateSchoolId} from './school-paths.mjs';
const safeId=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
export async function createStudentWithRosterManifest({db,api,auth,actor,schoolId,input,experimental=false}){
 validateSchoolId(schoolId);
 const uid=auth?.currentUser?.uid;
 const current=()=>{if(!safeId(uid)||auth?.currentUser?.uid!==uid||actor?.uid!==uid||actor.schoolId!==schoolId||actor.active!==true||actor.role!=='school_admin')throw Error('School Admin permission changed');};
 current();
 const student={...validateStudent(input),schoolId,active:true};
 const cls=student.class;
 const school=api.doc(db,'schools',schoolId);
 const member=api.doc(db,'schools',schoolId,'members',uid);
 const roster=api.doc(db,'schools',schoolId,experimental?'proof_rosters':'class_roster_manifests',cls);
 const studentRef=api.doc(api.collection(db,'schools',schoolId,'students'));
 const id=studentRef.id;
 if(!safeId(id))throw Error('Invalid generated student ID');
 current();
 const rosterVersion=await api.runTransaction(db,async tx=>{
  current();
  const [schoolSnap,memberSnap,rosterSnap,studentSnap]=await Promise.all([school,member,roster,studentRef].map(ref=>tx.get(ref)));
  const s=schoolSnap.data(),m=memberSnap.data(),r=rosterSnap.data();
  if(!schoolSnap.exists()||s?.id!==schoolId||s.active!==true||(!experimental&&s.rosterManifestMode!=='ready')||!memberSnap.exists()||m?.schoolId!==schoolId||m.uid!==uid||m.role!=='school_admin'||m.active!==true)throw Error('School Admin permission changed');
  if(rosterSnap.exists()&&Array.isArray(r?.ids)&&r.ids.length>=MAX_CLASS_STUDENTS)throw RangeError(classLimitMessage());
  if(!rosterSnap.exists()||r?.schoolId!==schoolId||r.classId!==cls||!Number.isSafeInteger(r.version)||r.version<1||r.version>=Number.MAX_SAFE_INTEGER||!Array.isArray(r.ids)||r.ids.length>=MAX_CLASS_STUDENTS||r.ids.some(x=>!safeId(x))||new Set(r.ids).size!==r.ids.length||r.ids.includes(id)||studentSnap.exists())throw Error('Verified roster manifest missing, invalid or full');
  current();
  const next={schoolId,classId:cls,version:r.version+1,ids:[...r.ids,id].sort(),lastAdded:id};
  if(!experimental&&Object.hasOwn(r,'names')){
   next.names={...r.names,[id]:student.name};
   materializeDisplayRoster({schoolId,classId:cls,manifest:next,expectedIds:next.ids,expectedVersion:next.version});
  }
  tx.set(studentRef,student);
  tx.set(roster,next);return next.version;
 });
 return {id,...student,manifestUpdated:true,rosterVersion};
}

// Edit only the two requested fields. Keep the document ID, class, all
// other profile fields and any historical marks unchanged. No delete.
export async function renameStudentWithRosterManifest({db,api,auth,actor,schoolId,studentId,name,rollNo,expected=null,profile=null}){
 validateSchoolId(schoolId);
 const uid=auth?.currentUser?.uid;
 const check=()=>{if(!safeId(uid)||!safeId(studentId)||auth?.currentUser?.uid!==uid||actor?.uid!==uid||actor.schoolId!==schoolId||actor.active!==true||actor.role!=='school_admin')throw Error('School Admin permission changed');};
 check();
 const school=api.doc(db,'schools',schoolId),member=api.doc(db,'schools',schoolId,'members',uid),student=api.doc(db,'schools',schoolId,'students',studentId);
 return api.runTransaction(db,async tx=>{
  check();
  const [ss,ms,ps]=await Promise.all([school,member,student].map(ref=>tx.get(ref)));
  const s=ss.data(),m=ms.data(),p=ps.data();
  if(!ss.exists()||s?.id!==schoolId||s.active!==true||!ms.exists()||m?.uid!==uid||m.schoolId!==schoolId||m.role!=='school_admin'||m.active!==true||!ps.exists()||p?.schoolId!==schoolId||!isActiveEnrolledStudent(p))throw Error('Verified active student and School Admin required');
  const mode=s.rosterManifestMode??'legacy';
  if(!['legacy','ready'].includes(mode))throw Error('Roster setup is locked');
  const cls=p.class,clean=validateStudent({name,class:cls,rollNo});
  if(typeof p.name!=='string'||studentDisplayName(p)!==p.name||studentDisplayName({...p,name:clean.name})!==clean.name)throw Error('Legacy alternate name requires operator review');
  const oldRoll=p.rollNo??'';
  if(typeof oldRoll!=='string')throw Error('Legacy roll number requires operator review');
  if(expected!==null&&(expected.classId!==cls||expected.name!==p.name||rollNo!==undefined&&expected.rollNo!==oldRoll))throw Error('Student details changed; reload before editing');
  const patch={};
  if(clean.name!==p.name)patch.name=clean.name;
  if(rollNo!==undefined&&(clean.rollNo??'')!==oldRoll)patch.rollNo=clean.rollNo??'';
  if(profile!==null){
   if(!profile||typeof profile!=='object'||Array.isArray(profile)||!expected?.profile||Object.keys(profile).some(k=>!EDITABLE_STUDENT_PROFILE_FIELDS.includes(k)))throw Error('Reviewed student profile required');
   for(const [key,value] of Object.entries(profile)){
    const old=p[key]??'';
    if(typeof old!=='string'||old!==expected.profile[key]||typeof value!=='string'||value.trim().length>STUDENT_OPTIONAL_FIELDS[key])throw Error('Student profile changed or invalid; reload');
    if(value.trim()!==old)patch[key]=value.trim();
   }
  }
  let version=null,manifestUpdated=false;
  if(mode==='ready'){
   const ref=api.doc(db,'schools',schoolId,'class_roster_manifests',cls);
   const rs=await tx.get(ref),r=rs.data();
   if(!rs.exists()||r?.schoolId!==schoolId||r.classId!==cls||!Number.isSafeInteger(r.version)||r.version<1||r.version>=Number.MAX_SAFE_INTEGER||!Array.isArray(r.ids)||!r.ids.includes(studentId))throw Error('Verified display roster missing');
   version=r.version;
   if(Object.hasOwn(r,'names')){
    materializeDisplayRoster({schoolId,classId:cls,manifest:r,expectedIds:r.ids,expectedVersion:r.version});
    if(r.names[studentId]!==p.name)throw Error('Display name mismatch requires operator review');
    if(Object.hasOwn(patch,'name')){
     const next={...r,version:r.version+1,names:{...r.names,[studentId]:clean.name},lastRenamed:studentId};
     materializeDisplayRoster({schoolId,classId:cls,manifest:next,expectedIds:r.ids,expectedVersion:next.version});
     check();
     tx.set(ref,next);version=next.version;manifestUpdated=true;
    }
   }
  }
  check();
  if(!Object.keys(patch).length)return {studentId,version,unchanged:true};
  tx.update(student,patch);
  return {studentId,version,manifestUpdated};
 });
}
