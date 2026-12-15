import {validateSchoolId} from './school-paths.mjs';
import {validateExamTerm,prepareCustomExamTerm,BUILTIN_EXAM_TERMS} from './term-catalog.mjs';
import {canAccessSchool} from './permissions.mjs';
// Exam terms are immutable identifiers. Custom terms use a normalized ID and
// a separate display label; existing terms are never overwritten.
export async function createSchoolExamTerm({db,api,actor,schoolId,term,label=null}){
 validateSchoolId(schoolId);
 if((actor?.role!=='school_admin'||!canAccessSchool(actor,schoolId,'write')))throw new Error('School Admin permission required');
 const identity={uid:actor.uid,role:actor.role,active:actor.active,schoolId:actor.schoolId};
 let id=term,displayLabel=null;
 if(typeof label==='string'&&label.trim()){
  const prepared=prepareCustomExamTerm(label);
  if(term&&term!==prepared.id)throw Error('Custom exam term ID mismatch');
  id=prepared.id;displayLabel=prepared.label;
 }
 id=validateExamTerm(id);
 if(!BUILTIN_EXAM_TERMS.includes(id)&&!displayLabel)throw Error('Custom exam term name required');
 if(typeof api?.doc!=='function'||typeof api?.runTransaction!=='function')throw new TypeError('Missing Firestore transaction methods');
 const ref=api.doc(db,'schools',schoolId,'exams',id);
 await api.runTransaction(db,async tx=>{
  const previous=await tx.get(ref);
  if(previous.exists())throw new Error('Exam term already exists');
  if((actor?.role!=='school_admin'||!canAccessSchool(actor,schoolId,'write'))||actor.uid!==identity.uid||actor.role!==identity.role||actor.active!==identity.active||actor.schoolId!==identity.schoolId)
   throw new Error('School Admin identity changed during exam transaction');
  const data={schoolId,term:id};
  if(displayLabel)data.label=displayLabel;
  tx.set(ref,data);
 });
 return Object.freeze({id,schoolId,term:id,label:displayLabel??id});
}
export async function deleteSchoolExamTerm(){
 throw new Error('Exam deletion unavailable until backup, mark-dependency verification and audited server authorization are implemented');
}
