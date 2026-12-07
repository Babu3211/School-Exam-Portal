// Upper secondary enrollment inventory based on explicit Student Subject
// Assignment documents. No inference from saved marks or class-wide default.
// An inventory is not proof of a complete NEB registration.
import {validateSchoolId} from './school-paths.mjs';
import {validateSubjectAssignment,subjectAssignmentId} from './assignment-validation.mjs';
import {isActiveEnrolledStudent} from './student-enrollment-status.mjs';
const idOK=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
export function inspectNebEnrollment({schoolId,classId,students,subjects,assignments}){
 validateSchoolId(schoolId);
 if(!['11','12'].includes(classId)||!Array.isArray(students)||!students.length||students.length>1500||!Array.isArray(subjects)||!subjects.length||subjects.length>100||!Array.isArray(assignments)||assignments.length>15000)throw Error('Invalid upper secondary enrollment inventory');
 const pupil=new Map(),catalog=new Map(),seen=new Set(),byStudent=new Map(),bySubject=new Map();
 for(const s of students){
  if(!s||s.schoolId!==schoolId||s.class!==classId||!idOK(s.id)||pupil.has(s.id)||!isActiveEnrolledStudent(s))throw Error('Invalid active student identity');
  pupil.set(s.id,s);byStudent.set(s.id,[]);
 }
 for(const s of subjects){
  if(!s||s.schoolId!==schoolId||s.class!==classId||!idOK(s.id)||catalog.has(s.id)||s.active!==true||typeof s.name!=='string'||!s.name.trim())throw Error('Invalid active subject identity');
  catalog.set(s.id,s);bySubject.set(s.id,[]);
 }
 for(const row of assignments){
  if(!row||row.schoolId!==schoolId||row.class!==classId)throw Error('Foreign assignment');
  const a=validateSubjectAssignment(row),key=subjectAssignmentId(a);
  if(row.id!==key||seen.has(key))throw Error('Duplicate or mismatched assignment identity');
  if(!pupil.has(a.studentId)||!catalog.has(a.subjectId))throw Error('Assignment outside active student or subject roster');
  seen.add(key);byStudent.get(a.studentId).push(a.subjectId);bySubject.get(a.subjectId).push(a.studentId);
 }
 const studentRows=[...byStudent].map(([studentId,subjectIds])=>({studentId,subjectIds:subjectIds.sort(),count:subjectIds.length}));
 const subjectRows=[...bySubject].map(([subjectId,studentIds])=>({subjectId,studentIds:studentIds.sort(),count:studentIds.length}));
 return {schoolId,classId,studentRows,subjectRows,assignmentCount:assignments.length,studentsWithoutAssignments:studentRows.filter(r=>!r.count).length,subjectsWithoutAssignments:subjectRows.filter(r=>!r.count).length,
  registrationComplete:false,gradeAuthorized:false,writeAuthorized:false,publicationAllowed:false};
}
// Call only with an independently verified complete registration snapshot.
// This function checks exact equality, NOT the authenticity of that snapshot.
// Until an authenticated registration authority is implemented, do not wire
// this function to any report authorization path.
export function compareNebRegistration(inventory,registration){
 if(!inventory||!registration||registration.schoolId!==inventory.schoolId||registration.classId!==inventory.classId||!Array.isArray(registration.studentRows)||registration.studentRows.length!==inventory.studentRows.length)throw Error('Exact registration scope required');
 const expected=new Map();
 for(const r of registration.studentRows){
  if(!r||!idOK(r.studentId)||expected.has(r.studentId)||!Array.isArray(r.subjectIds)||!r.subjectIds.length||!r.subjectIds.every(idOK)||new Set(r.subjectIds).size!==r.subjectIds.length)throw Error('Invalid registration student or subject list');
  expected.set(r.studentId,[...r.subjectIds].sort());
 }
 const mismatches=[];
 for(const r of inventory.studentRows){
  const e=expected.get(r.studentId);
  if(!e||r.subjectIds.length!==e.length||r.subjectIds.some((id,i)=>id!==e[i]))mismatches.push(r.studentId);
 }
 return {matches:mismatches.length===0,mismatchedStudentIds:mismatches,registrationAuthenticated:false,gradeAuthorized:false,writeAuthorized:false,publicationAllowed:false};
}
