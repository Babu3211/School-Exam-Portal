import assert from 'node:assert/strict';
import {readDepartedTeacherStudentWork} from '../src/v47/departed-teacher-work-reader.mjs';
const schoolId='33445566',root='schools/'+schoolId,uid='admin',teacherUid='former_teacher',classId='5',subjectId='math',examId='1st',studentId='ram',themeId='a'.repeat(64);
const markScope={schoolId,teacherUid,classId,subjectId,examId,kind:'marks'};
const assessmentScope={schoolId,teacherUid,classId,subjectId,studentId,themeId,kind:'assessment'};
const markPath=root+'/teacher_mark_drafts/'+teacherUid+'/class_drafts/5_math_1st';
const assessmentPath=root+'/teacher_assessment_drafts/'+teacherUid+'/classes/5/subjects/math/students/ram/themes/'+themeId;
const mark={format:'smss-v47-teacher-class-draft-v1',state:'draft',schoolId,classId,subjectId,examId,settingsId:'5_math_1st',rosterCount:1,revision:2,updatedBy:teacherUid,updatedAt:new Date(),entries:[{studentId,isAbsent:false,values:{theory:40},totalObtained:40}]};
const assessment={format:'smss-v47-primary-math-draft-v1',schoolId,classId,subjectId,studentId,themeId,teacherUid,sourceRevision:'ad2e3b96a22601fed9d956397a98c564b3ffb768',themeName:'Numbers',ratings:'1234',date:'2083-01-01',revision:2,updatedAt:new Date()};
const member={schoolId,uid,role:'school_admin',active:true};
const records=new Map([[root,{id:schoolId,active:true}],[root+'/members/'+uid,member],[markPath,mark],[assessmentPath,assessment]]);
const reads=[];
const firestore={doc:path=>({path}),runTransaction:async(fn,opts)=>{
 assert.deepEqual(opts,{readOnly:true});return fn({get:async ref=>{reads.push(ref.path);return {exists:records.has(ref.path),ref,data:()=>records.get(ref.path)}}});
}};
const auth={verifyIdToken:async(token,revoked)=>{assert.equal(token,'synthetic');assert.equal(revoked,true);return {uid}}};
const args={auth,firestore,idToken:'synthetic'};
for(const [scope,expected] of [[markScope,mark],[assessmentScope,assessment]]){
 const result=await readDepartedTeacherStudentWork({...args,scope});
 assert.deepEqual(result.record,expected);assert.equal(result.writeAuthorized,false);assert.equal(result.publicationAllowed,false);assert.equal(result.historicalOnly,true);
}
records.set(root+'/members/'+teacherUid,{schoolId,uid:teacherUid,role:'teacher',active:true});
await assert.rejects(readDepartedTeacherStudentWork({...args,scope:markScope}),/removed school membership/);
records.delete(root+'/members/'+teacherUid);
for(const role of ['teacher','viewer']){
 records.set(root+'/members/'+uid,{...member,role});await assert.rejects(readDepartedTeacherStudentWork({...args,scope:markScope}),/School Admin/);
}
records.set(root+'/members/'+uid,member);
await assert.rejects(readDepartedTeacherStudentWork({...args,scope:{...markScope,schoolId:'66554433'}}),/School Admin/);
records.set(markPath,{...mark,updatedBy:'other_teacher'});await assert.rejects(readDepartedTeacherStudentWork({...args,scope:markScope}),/Unverified/);
records.set(markPath,mark);
records.set(assessmentPath,{...assessment,studentId:'sita'});await assert.rejects(readDepartedTeacherStudentWork({...args,scope:assessmentScope}),/Unverified/);
records.set(assessmentPath,assessment);
await assert.rejects(readDepartedTeacherStudentWork({...args,scope:{...markScope,teacherUid:'../other'}}));
await assert.rejects(readDepartedTeacherStudentWork({...args,scope:markScope,assertCurrent:()=>{throw Error('cancelled')}}),/cancelled/);
assert.equal(records.has(root+'/members/'+teacherUid),false);
assert.deepEqual(records.get(markPath),mark);assert.deepEqual(records.get(assessmentPath),assessment);
console.log('PASS departed teacher historical marks and CDC reader preserves exact evidence, requires school Admin, rejects active teacher and cross-school access; no writes or publication');
