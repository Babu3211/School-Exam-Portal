import assert from 'node:assert/strict';
import {assertNoResidualDeleteReference} from '../src/v47/delete-residual-reference-guard.mjs';
import {buildStudentCascadeMutations} from '../src/v47/student-cascade-mutations.mjs';
import {buildSubjectCascadeMutations} from '../src/v47/subject-member-cascade-mutations.mjs';
const schoolId='33445566',classId='3',root='schools/'+schoolId+'/',studentId='student_1',subjectId='math_3';
const rec=(path,fields)=>({path:root+path,data:{schoolId,...fields}});
const student=rec('students/'+studentId,{class:classId,active:true});
const subject=rec('subjects/'+subjectId,{class:classId,active:true,name:'Mathematics'});
const similar=rec('students/student_10',{class:classId,active:true});
const base=[student,subject,similar];
const studentArgs={schoolId,classId,studentId,confirmation:'DELETE '+schoolId+'/'+studentId};
const subjectArgs={schoolId,classId,subjectId,confirmation:'DELETE SUBJECT '+schoolId+'/'+subjectId};
assert.deepEqual(buildStudentCascadeMutations({...studentArgs,records:base}).mutations,[{path:student.path,operation:'delete'}]);
assert.deepEqual(buildSubjectCascadeMutations({...subjectArgs,records:base}).mutations,[{path:subject.path,operation:'delete'}]);
for(const [build,args,id] of [[buildStudentCascadeMutations,studentArgs,studentId],[buildSubjectCascadeMutations,subjectArgs,subjectId]]){
 for(const extra of [
  rec('public_results/legacy',{payload:{rows:[{legacyIdentifier:id}]}}),
  rec('legacy_export/opaque',{lookup:{[id]:true}}),
  rec('legacy_export/'+id,{unrelated:'metadata'}),
  rec('legacy_export/composite',{ref:'scope:'+id+':term'}),
 ]){
  assert.throws(()=>build({...args,records:[...base,extra]}));
 }
}
const shared=rec('legacy_export/shared',{lookup:{[studentId]:true,student_10:true}});
const args={schoolId,targetId:studentId,records:[student,shared]};
assert.throws(()=>assertNoResidualDeleteReference({...args,mutations:[{path:student.path,operation:'delete'},{path:shared.path,operation:'replace',data:shared.data}]}),/Unresolved stable ID/);
assert.doesNotThrow(()=>assertNoResidualDeleteReference({...args,mutations:[{path:student.path,operation:'delete'},{path:shared.path,operation:'replace',data:{schoolId,lookup:{student_10:true}}}]}));
assert.throws(()=>assertNoResidualDeleteReference({...args,mutations:[{path:root+'unknown',operation:'delete'}]}),/Invalid deletion reference/);
console.log('PASS stable-ID residual references block student and subject cascade; similar IDs and unrelated data are preserved');
