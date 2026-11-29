import {validateStudent} from './student-validation.mjs';
import {validateSchoolId} from './school-paths.mjs';
import {createStudentWithRosterManifest} from './student-roster-transaction.mjs';
import {canAccessSchool} from './permissions.mjs';
export async function createSchoolStudent({db,api,actor,schoolId,input,auth}){
 validateSchoolId(schoolId);
 if(typeof actor?.uid!=='string'||!actor.uid.trim()||!canAccessSchool(actor,schoolId,'write'))throw new Error('School Admin permission required');
 const student=validateStudent(input);
 if(typeof api?.collection!=='function'||typeof api?.addDoc!=='function')throw new TypeError('Missing Firebase SDK');
 const identity={uid:actor.uid,role:actor.role,schoolId:actor.schoolId,active:actor.active};
 const collection=api.collection(db,'schools',schoolId,'students');
 if(Object.keys(identity).some(key=>actor?.[key]!==identity[key])||!canAccessSchool(actor,schoolId,'write'))throw new Error('School membership changed before student creation');
 // The live portal always provides Auth; older callers still use the
 // legacy path, which Rules deny when the school is locked or ready.
 if(auth!==undefined){
  if(auth.currentUser?.uid!==actor.uid||typeof api.getDocFromServer!=='function'||typeof api.doc!=='function')throw Error('Verified school session required');
  const registry=await api.getDocFromServer(api.doc(db,'schools',schoolId));
  if(!registry.exists()||registry.data()?.id!==schoolId||registry.data()?.active!==true||auth.currentUser?.uid!==actor.uid||Object.keys(identity).some(key=>actor?.[key]!==identity[key]))throw Error('School membership changed before student creation');
  const mode=registry.data().rosterManifestMode??'legacy';
  if(mode==='ready')return createStudentWithRosterManifest({db,api,auth,actor,schoolId,input:student});
  if(mode!=='legacy')throw Error('Roster setup is locked; student entry unavailable');
 }
 const ref=await api.addDoc(collection,{...student,schoolId,active:true});
 if(!ref?.id)throw new Error('Student document not created');
 return {id:ref.id,...student,schoolId,active:true};
}
