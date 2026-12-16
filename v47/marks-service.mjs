import {validateSchoolId} from './school-paths.mjs';
import {canAccessSchool} from './permissions.mjs';
import {validSchoolClass} from './class-catalog.mjs';
import {validateExamTermId} from './exam-term-identity.mjs';
const ID=/^[A-Za-z0-9_-]{1,128}$/;
export function validateMarkEntry(input){
 if(!input||typeof input!=='object'||Array.isArray(input))throw new TypeError('Mark entry required');
 const {studentId,subjectId}=input,schoolClass=input.class;
 if(typeof studentId!=='string'||!ID.test(studentId))throw new Error('Invalid student ID');
 if(typeof subjectId!=='string'||!ID.test(subjectId))throw new Error('Invalid subject ID');
 if(!validSchoolClass(schoolClass))throw new Error('Invalid class');
 const term=validateExamTermId(input.term);
 const validScore=value=>(typeof value==='number'&&Number.isFinite(value))||(typeof value==='string'&&value.trim()!==''&&/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(value.trim()));
 if(!validScore(input.theory)||!validScore(input.practical))throw new Error('Marks must be finite non-negative numbers; maximum is defined in Examination Settings');
 const theory=Number(input.theory),practical=Number(input.practical);
 if(theory<0||practical<0)throw new Error('Marks must be finite non-negative numbers; maximum is defined in Examination Settings');
 return {studentId,subjectId,class:schoolClass,term,theory,practical};
}
export function markEntryId(entry){const e=validateMarkEntry(entry);return e.term+':'+e.studentId+':'+e.subjectId;}
// Backward-compatible entry point. Never upsert or bypass roster/assignment validation.
export async function saveSchoolMark(args){
 const {createSchoolMarkOnly}=await import('./mark-create-service.mjs');
 return createSchoolMarkOnly(args);
}
