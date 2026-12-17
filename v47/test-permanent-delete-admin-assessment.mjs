import assert from 'node:assert/strict';
import {buildStudentCascadeMutations} from '../src/v47/student-cascade-mutations.mjs';
import {buildSubjectCascadeMutations} from '../src/v47/subject-member-cascade-mutations.mjs';
import {buildStaffCascadeMutations} from '../src/v47/staff-exam-cascade-mutations.mjs';
import {isOwnedWorksheet} from '../src/v47/worksheet-cascade-identity.mjs';
import {readDeleteInventory} from '../src/v47/delete-inventory-reader.mjs';

const schoolId='33445566', root='schools/'+schoolId, classId='3', studentId='student_1', subjectId='math', themeId='a'.repeat(64);
const row=(path,data)=>({path:root+'/'+path,data:{schoolId,...data}});
const student=row('students/'+studentId,{class:classId,active:true});
const otherStudent=row('students/student_2',{class:classId,active:true});
const subject=row('subjects/'+subjectId,{class:classId,name:'Mathematics',active:true});
const otherSubject=row('subjects/nepali',{class:classId,name:'Nepali',active:true});
const studentMark=row('marks/mark_student_1',{classId,subjectId,studentId,examId:'1st',obtainedMarks:18});
const studentAttendance=row('attendance/2083-01-01_student_1',{class:classId,studentId,date:'2083-01-01',present:true});
const subjectAttendance=row('subject_attendance/'+classId+'/subjects/'+subjectId+'/days/2083-01-01/students/'+studentId,{classId,subjectId,studentId,date:'2083-01-01',status:'present'});
const subjectMark=row('marks/mark_subject_math',{classId,subjectId,studentId:'student_2',examId:'1st',obtainedMarks:18});
const componentMark=row('component_marks/component_math',{classId,subjectId,studentId:'student_2',examId:'1st',componentKey:'written',obtainedMarks:18});
function worksheet(namespace,uid,student,subject){
 return row(namespace+'/'+uid+'/classes/'+classId+'/subjects/'+subject+'/students/'+student+'/themes/'+themeId,{teacherUid:uid,classId,subjectId:subject,studentId:student,themeId,format:'smss-v47-primary-math-draft-v1',ratings:'1234',date:'2083-01-01',revision:1});
}
const admin=worksheet('admin_assessment_drafts','admin_1',studentId,subjectId);
const teacher=worksheet('teacher_assessment_drafts','teacher_1',studentId,subjectId);
const other=worksheet('admin_assessment_drafts','admin_1','student_2','nepali');
const records=[student,otherStudent,subject,otherSubject,studentMark,studentAttendance,subjectAttendance,subjectMark,componentMark,admin,teacher,other];
const studentArgs={schoolId,classId,studentId,confirmation:'DELETE '+schoolId+'/'+studentId};
const subjectArgs={schoolId,classId,subjectId,confirmation:'DELETE SUBJECT '+schoolId+'/'+subjectId};
const expected=(result,paths)=>{
 assert.deepEqual(result.mutations.map(m=>m.path).sort(),paths.sort());
 assert.ok(result.mutations.every(m=>m.operation==='delete'));
 assert.equal(result.writeAuthorized,false);
};

// A legacy staff profile without a Firebase UID can still be removed. Current
// duties are deleted, while records authored under the legacy staff ID remain.
const legacyStaff=row('staff/legacy_staff',{nameEnglish:'Legacy Teacher',staffId:'legacy_staff'});
const legacyDuty=row('teacher_assignments/legacy_duty',{staffId:'legacy_staff',classId,subjectId:'math',active:true});
const legacyMark=row('marks/legacy_authored_mark',{classId,subjectId:'math',studentId:'student_2',examId:'1st',obtainedMarks:12,createdBy:'legacy_staff'});
const legacyAttendance=row('attendance/legacy_authored_attendance',{class:classId,studentId:'student_2',date:'2083-01-02',present:true,recordedBy:'legacy_staff'});
const legacyResult=buildStaffCascadeMutations({schoolId,staffId:'legacy_staff',records:[legacyStaff,legacyDuty,legacyMark,legacyAttendance],confirmation:'DELETE STAFF '+schoolId+'/legacy_staff'});
assert.deepEqual(legacyResult.mutations.map(m=>m.path).sort(),[legacyStaff.path,legacyDuty.path].sort());
assert.ok(!legacyResult.mutations.some(m=>m.path===legacyMark.path||m.path===legacyAttendance.path),'Legacy authored academic records must be preserved');

assert.equal(isOwnedWorksheet(admin.path,admin.data),true);
assert.equal(isOwnedWorksheet(teacher.path,teacher.data),true);
expected(buildStudentCascadeMutations({...studentArgs,records}),[student.path,studentMark.path,studentAttendance.path,subjectAttendance.path,admin.path,teacher.path]);
expected(buildSubjectCascadeMutations({...subjectArgs,records}),[subject.path,studentMark.path,subjectMark.path,componentMark.path,subjectAttendance.path,admin.path,teacher.path]);
const malformed={...admin,data:{...admin.data,teacherUid:'wrong_owner'}};
assert.equal(isOwnedWorksheet(malformed.path,malformed.data),false);
for(const [fn,args] of [[buildStudentCascadeMutations,studentArgs],[buildSubjectCascadeMutations,subjectArgs]]){
 assert.throws(()=>fn({...args,records:records.map(r=>r===admin?malformed:r)}));
 assert.throws(()=>fn({...args,records,confirmation:'CANCEL'}));
}
// Exercise actual trusted traversal, including absent intermediate parent documents.
const data=new Map(records.map(r=>[r.path,r.data]));
data.set(root,{id:schoolId,active:true,schoolId});
data.set(root+'/members/admin_1',{schoolId,uid:'admin_1',role:'school_admin',active:true});
const version={seconds:1,nanoseconds:0};
function children(path,offset){
 const prefix=path+'/';
 return [...new Set([...data.keys()].filter(p=>p.startsWith(prefix)).map(p=>p.slice(prefix.length).split('/')).filter(p=>p.length>offset).map(p=>p[offset]))];
}
function doc(path){
 return {id:path.split('/').at(-1),path,async get(){return {ref:{path},exists:data.has(path),data:()=>data.get(path),updateTime:version}},async listCollections(){return children(path,0).map(n=>collection(path+'/'+n));}};
}
function collection(path){return {id:path.split('/').at(-1),path,async listDocuments(){return children(path,0).map(n=>doc(path+'/'+n));}};}
const inventory=await readDeleteInventory({auth:{verifyIdToken:async()=>({uid:'admin_1'})},firestore:{doc},schoolId,idToken:'synthetic',maxDocuments:100});
assert.ok(inventory.records.some(r=>r.path===admin.path),'Admin draft must be traversed');
assert.ok(inventory.records.some(r=>r.path===teacher.path));
assert.ok(inventory.records.some(r=>r.path===other.path));
assert.deepEqual(inventory.blockers,[]);
assert.ok(inventory.collectionPaths.includes(root+'/students'),'Empty allowed root collections are included for transaction-time phantom checks');
assert.ok(inventory.collectionPaths.includes(root+'/'+admin.path.slice((root+'/').length).split('/').slice(0,2).join('/')+'/classes'),'Expected nested assessment collection path is inventoried');
assert.equal(inventory.writeAuthorized,false);
assert.equal(inventory.inventoryComplete,false);
console.log('PASS permanent-delete candidate includes private Admin and Teacher assessment drafts; other records preserved; malformed ownership blocked');
