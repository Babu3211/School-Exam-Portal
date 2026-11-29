// Shared transaction for a pre-audited compact roster. Production callers
// require a privileged ready registry state; the isolated emulator wrapper
// explicitly selects its own test collection. No bootstrap or publication.
import {validateStudent} from './student-validation.mjs';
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
 await api.runTransaction(db,async tx=>{
  current();
  const [schoolSnap,memberSnap,rosterSnap,studentSnap]=await Promise.all([school,member,roster,studentRef].map(ref=>tx.get(ref)));
  const s=schoolSnap.data(),m=memberSnap.data(),r=rosterSnap.data();
  if(!schoolSnap.exists()||s?.id!==schoolId||s.active!==true||(!experimental&&s.rosterManifestMode!=='ready')||!memberSnap.exists()||m?.schoolId!==schoolId||m.uid!==uid||m.role!=='school_admin'||m.active!==true)throw Error('School Admin permission changed');
  if(!rosterSnap.exists()||r?.schoolId!==schoolId||r.classId!==cls||!Number.isSafeInteger(r.version)||r.version<1||r.version>=Number.MAX_SAFE_INTEGER||!Array.isArray(r.ids)||r.ids.length>=1500||r.ids.some(x=>!safeId(x))||new Set(r.ids).size!==r.ids.length||r.ids.includes(id)||studentSnap.exists())throw Error('Verified roster manifest missing, invalid or full');
  current();
  tx.set(studentRef,student);
  tx.set(roster,{schoolId,classId:cls,version:r.version+1,ids:[...r.ids,id].sort(),lastAdded:id});
 });
 return {id,...student,manifestUpdated:true};
}
