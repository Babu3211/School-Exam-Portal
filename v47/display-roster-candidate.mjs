// Private, minimal Mark Entry display roster candidate. No persistence or
// activation authority. The same display names are used by existing XLSX.
import {studentDisplayName} from './student-display-name.mjs';
import {isActiveEnrolledStudent} from './student-enrollment-status.mjs';
import {validSchoolClass} from './class-catalog.mjs';
import {validateSchoolId} from './school-paths.mjs';
const validId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(id);
const validName=name=>typeof name==='string'&&name.trim()===name&&name.length>0&&name.length<=500;
const bytes=value=>new TextEncoder().encode(JSON.stringify(value)).length;
export const DISPLAY_NAME_FIELDS=Object.freeze(['nameEnglish','name','nameEn','nameNepali']);
export function buildDisplayRosterCandidate({schoolId,classId,students,version=1}){
 validateSchoolId(schoolId);
 if(!validSchoolClass(classId)||!Number.isSafeInteger(version)||version<1||!Array.isArray(students)||students.length>1500)throw Error('Invalid display roster scope or size');
 const names=new Map();
 for(const s of students){
  if(!validId(s?.id)||s.schoolId!==schoolId||s.class!==classId||!isActiveEnrolledStudent(s)||names.has(s.id))throw Error('Invalid or foreign display roster student');
  const name=studentDisplayName(s);
  if(!validName(name)||!DISPLAY_NAME_FIELDS.some(key=>typeof s[key]==='string'&&s[key].trim()))throw Error('Display roster requires verified names');
  names.set(s.id,name);
 }
 const ids=[...names.keys()].sort();
 const candidate={schoolId,classId,version,ids,names:Object.fromEntries(ids.map(id=>[id,names.get(id)]))};
 if(bytes(candidate)>700000)throw Error('Display roster exceeds conservative size bound');
 return candidate;
}
export function materializeDisplayRoster({schoolId,classId,manifest,expectedIds,expectedVersion}){
 validateSchoolId(schoolId);
 if(!validSchoolClass(classId)||!Number.isSafeInteger(expectedVersion)||expectedVersion<1||manifest?.schoolId!==schoolId||manifest.classId!==classId||manifest.version!==expectedVersion||!Array.isArray(expectedIds)||!Array.isArray(manifest.ids)||!manifest.names||typeof manifest.names!=='object'||Array.isArray(manifest.names)||manifest.ids.length<1||manifest.ids.length>1500||bytes(manifest)>700000)throw Error('Invalid display roster manifest');
 const ids=[...manifest.ids];
 if(ids.some(id=>!validId(id))||new Set(ids).size!==ids.length||ids.some((id,i)=>i>0&&id<=ids[i-1])||expectedIds.length!==ids.length||[...expectedIds].sort().some((id,i)=>id!==ids[i])||Object.keys(manifest.names).length!==ids.length||ids.some(id=>!Object.hasOwn(manifest.names,id)||!validName(manifest.names[id])))throw Error('Display roster identity or names changed');
 return {studentIds:ids,students:ids.map(id=>({id,schoolId,class:classId,active:true,name:manifest.names[id]})),count:ids.length,version:manifest.version};
}
