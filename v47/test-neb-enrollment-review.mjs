import assert from 'node:assert/strict';
import {inspectNebEnrollment,compareNebRegistration} from './neb-enrollment-review.mjs';
for(const schoolId of ['11111001','22222002'])for(const classId of ['11','12']){
 const students=['s1','s2','s3'].map(id=>({id,schoolId,class:classId,active:true}));
 const subjects=['english','math','social','robotics'].map(id=>({id,name:id,schoolId,class:classId,active:true}));
 const row=(studentId,subjectId)=>({id:studentId+':'+subjectId,studentId,subjectId,schoolId,class:classId});
 const assignments=[row('s1','english'),row('s1','math'),row('s2','english'),row('s2','social'),row('s3','robotics')];
 const scope={schoolId,classId,students,subjects,assignments};
 const result=inspectNebEnrollment(scope);
 assert.deepEqual(result.studentRows.map(r=>r.subjectIds),[['english','math'],['english','social'],['robotics']]);
 assert.deepEqual(result.subjectRows.map(r=>r.studentIds),[['s1','s2'],['s1'],['s2'],['s3']]);
 assert.equal(result.studentsWithoutAssignments,0);assert.equal(result.registrationComplete,false);assert.equal(result.gradeAuthorized,false);
 const registration={schoolId,classId,studentRows:result.studentRows.map(r=>({...r,subjectIds:[...r.subjectIds]}))};
 const match=compareNebRegistration(result,registration);assert.equal(match.matches,true);assert.equal(match.registrationAuthenticated,false);assert.equal(match.gradeAuthorized,false);
 const missing=inspectNebEnrollment({...scope,assignments:assignments.slice(0,4)});
 assert.equal(missing.studentsWithoutAssignments,1);assert.equal(missing.subjectsWithoutAssignments,1);
 assert.deepEqual(compareNebRegistration(missing,registration).mismatchedStudentIds,['s3']);
 assert.equal(inspectNebEnrollment({...scope,assignments:[]}).studentsWithoutAssignments,3);
 assert.throws(()=>inspectNebEnrollment({...scope,assignments:[...assignments,assignments[0]]}),/Duplicate/);
 assert.throws(()=>inspectNebEnrollment({...scope,assignments:[{...assignments[0],schoolId:'99999999'}]}),/Foreign/);
 assert.throws(()=>inspectNebEnrollment({...scope,assignments:[{...assignments[0],class:'10'}]}),/Foreign/);
 assert.throws(()=>inspectNebEnrollment({...scope,assignments:[row('s4','english')]}),/outside/);
 assert.throws(()=>inspectNebEnrollment({...scope,assignments:[row('s1','other')]}),/outside/);
 assert.throws(()=>inspectNebEnrollment({...scope,assignments:[{...assignments[0],id:'wrong'}]}),/identity/);
 assert.throws(()=>inspectNebEnrollment({...scope,students:[{...students[0],active:false},...students.slice(1)]}),/active student/);
 assert.throws(()=>compareNebRegistration(result,{...registration,classId:'10'}),/scope/);
 assert.throws(()=>compareNebRegistration(result,{...registration,studentRows:registration.studentRows.slice(1)}),/scope/);
}
console.log('PASS NEB 11/12 explicit assignment inventory for two schools: differing electives, custom subjects, exact registration comparison, missing and foreign records, no grade authorization');
