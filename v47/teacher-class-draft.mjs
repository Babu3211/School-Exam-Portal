// Complete but NOT official teacher mark draft. Each teacher uses a separate
// path; no admin draft, marks, ledger or result publication is touched.
// The persisted entries are keyed by verified student ID so Firestore Rules
// can prove exact roster membership without trusting a client-side array.
import {validateSchoolId} from './school-paths.mjs';
import {completeClassDraftId,CLASS_DRAFT_MAX_BYTES} from './complete-class-draft-document.mjs';
import {inspectConfiguredClassMarks} from './configured-mark-preflight.mjs';

export const TEACHER_DRAFT_FORMAT='smss-v47-teacher-class-draft-v1';
const validUid=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(id);
function rowsFromRosterMap(map,expectedStudentIds){
 if(!map||typeof map!=='object'||Array.isArray(map))throw Error('Teacher Draft student map required');
 const expected=[...expectedStudentIds].sort((a,b)=>a.localeCompare(b,'en'));
 const actual=Object.keys(map).sort((a,b)=>a.localeCompare(b,'en'));
 if(actual.length!==expected.length||actual.some((id,i)=>id!==expected[i]))throw Error('Teacher Draft student IDs do not exactly match verified roster');
 return expected.map(studentId=>{
  const row=map[studentId];
  if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).sort().join(',')!=='isAbsent,totalObtained,values')
   throw Error('Malformed Teacher Draft student row');
  if(row.isAbsent===true&&row.values!==null)throw Error('Invalid absent Teacher Draft');
  return {studentId,isAbsent:row.isAbsent,values:row.isAbsent?null:{...row.values},totalObtained:row.totalObtained};
 });
}
export function prepareTeacherClassDraft({actor,schoolId,classId,subjectId,examId,settings,expectedStudentIds,drafts,expectedRevision=0}){
 validateSchoolId(schoolId);
 if(actor?.role!=='teacher'||actor?.active!==true||actor?.schoolId!==schoolId||!validUid(actor.uid))
  throw Error('Active assigned Teacher required for draft');
 if(!Number.isSafeInteger(expectedRevision)||expectedRevision<0||expectedRevision>1000000000)
  throw Error('Invalid teacher draft revision');
 const docId=completeClassDraftId({classId,subjectId,examId});
 if(settings?.settingsId!==docId)throw Error('Verified Examination Settings required');
 const inspected=inspectConfiguredClassMarks({schoolId,classId,subjectId,examId,settings,expectedStudentIds,drafts});
 if(!inspected.complete)throw Error('Complete class marks required: '+inspected.missing.length+' missing, '+inspected.invalid.length+' invalid');
 const ordered=inspected.ready.map(row=>({studentId:row.studentId,isAbsent:row.isAbsent,
  values:row.isAbsent?null:{...row.values},totalObtained:row.totalObtained
 })).sort((a,b)=>a.studentId.localeCompare(b.studentId,'en'));
 const entries=Object.fromEntries(ordered.map(({studentId,isAbsent,values,totalObtained})=>
  [studentId,{isAbsent,values,totalObtained}]));
 const data={format:TEACHER_DRAFT_FORMAT,state:'draft',schoolId,classId,subjectId,examId,
  settingsId:docId,rosterCount:inspected.rosterCount,revision:expectedRevision+1,
  updatedBy:actor.uid,entries};
 if(new TextEncoder().encode(JSON.stringify(data)).length>CLASS_DRAFT_MAX_BYTES)
  throw new RangeError('Teacher class draft exceeds safe Firestore document size');
 return Object.freeze({docId,data:Object.freeze(data),rosterCount:inspected.rosterCount,
  publicationAllowed:false,writeAuthorized:false});
}

export function verifyStoredTeacherClassDraft({actor,schoolId,classId,subjectId,examId,settings,expectedStudentIds,stored}){
 if(!stored||typeof stored!=='object'||Array.isArray(stored))throw Error('Teacher Draft document required');
 const keys=['format','state','schoolId','classId','subjectId','examId','settingsId',
  'rosterCount','revision','updatedBy','updatedAt','entries'];
 if(Object.keys(stored).sort().join(',')!==keys.sort().join(','))
  throw Error('Unexpected Teacher Draft fields');
 if(stored.format!==TEACHER_DRAFT_FORMAT||stored.state!=='draft'||
  stored.schoolId!==schoolId||stored.classId!==classId||stored.subjectId!==subjectId||
  stored.examId!==examId||stored.settingsId!==completeClassDraftId({classId,subjectId,examId})||
  stored.updatedBy!==actor?.uid)
  throw Error('Teacher Draft identity or school mismatch');
 if(!Number.isSafeInteger(stored.revision)||stored.revision<1||
  !Number.isSafeInteger(stored.rosterCount)||stored.rosterCount!==expectedStudentIds.length)
  throw Error('Invalid Teacher Draft revision or roster count');
 const entries=rowsFromRosterMap(stored.entries,expectedStudentIds);
 const drafts=entries.map(row=>({studentId:row.studentId,isAbsent:row.isAbsent,values:row.isAbsent?{}:row.values}));
 const reconstructed=prepareTeacherClassDraft({actor,schoolId,classId,subjectId,examId,
  settings,expectedStudentIds,drafts,expectedRevision:stored.revision-1});
 const reconstructedEntries=rowsFromRosterMap(reconstructed.data.entries,expectedStudentIds);
 if(reconstructed.rosterCount!==stored.rosterCount||
  !sameTeacherDraftEntries(reconstructedEntries,entries))
  throw Error('Teacher Draft stored totals, marks or roster altered');
 return Object.freeze({revision:stored.revision,entries:Object.freeze(reconstructedEntries),
  rosterCount:stored.rosterCount,previewOnly:true,publicationAllowed:false});
}

// Firestore map key order is not an integrity primitive. Compare every
// student field and configured numeric component semantically instead.
export function sameTeacherDraftEntries(left,right){
 if(!Array.isArray(left)||!Array.isArray(right)||left.length!==right.length)return false;
 const keys=obj=>obj&&typeof obj==='object'&&!Array.isArray(obj)?Object.keys(obj).sort().join(','):null;
 for(let i=0;i<left.length;i++){
  const a=left[i],b=right[i];
  if(keys(a)!=='isAbsent,studentId,totalObtained,values'||keys(b)!=='isAbsent,studentId,totalObtained,values'||
   a.studentId!==b.studentId||a.isAbsent!==b.isAbsent||
   typeof a.totalObtained!=='number'||!Number.isFinite(a.totalObtained)||
   a.totalObtained!==b.totalObtained)return false;
  if(a.isAbsent){if(a.values!==null||b.values!==null)return false;continue}
  if(keys(a.values)===null||keys(a.values)!==keys(b.values))return false;
  for(const field of Object.keys(a.values))if(typeof a.values[field]!=='number'||
   !Number.isFinite(a.values[field])||a.values[field]!==b.values[field])return false;
 }
 return true;
}
