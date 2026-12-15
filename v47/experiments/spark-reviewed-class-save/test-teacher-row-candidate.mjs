import assert from 'node:assert/strict';
import {teacherRowRulesCandidate} from '../../diagnostics/teacher-row-rules-candidate.mjs';
import {initializeTestEnvironment,assertFails} from '@firebase/rules-unit-testing';
import * as api from 'firebase/firestore';
if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error('Local emulator required');
const schoolId='300160003',classId='1',subjectId='nepali',examId='1st',id='1_nepali_1st',uid='teacherA';
const env=await initializeTestEnvironment({projectId:'demo-v47-teacher-internal',firestore:{rules:teacherRowRulesCandidate()}});
const p=(db,...parts)=>api.doc(db,'schools',schoolId,...parts);
const teacher=env.authenticatedContext(uid).firestore(),viewer=env.authenticatedContext('viewer').firestore(),admin=env.authenticatedContext('admin').firestore(),other=env.authenticatedContext('other').firestore();
const components=[{key:'th',name:'Theory',fullMarks:40}];
const row=(studentId='a',revision=1,patch={})=>({schoolId,classId,subjectId,examId,studentId,teacherUid:uid,revision,rosterVersion:1,components,isAbsent:false,values:{th:30},totalObtained:30,savedAt:api.serverTimestamp(),...patch});
const ref=(db,studentId='a',revision=1,teacherUid=uid)=>p(db,'teacher_internal_rows',teacherUid,'subjects',id,'revisions','r'+revision,'students',studentId);
try{
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async c=>{
  const db=c.firestore(),set=(parts,data)=>api.setDoc(p(db,...parts),data);
  await set([],{id:schoolId,active:true,rosterManifestMode:'ready',sparkReviewedClassSavesEnabled:true,sparkAssignedTeacherInternalSaveEnabled:true});
  for(const [u,role] of [[uid,'teacher'],['other','teacher'],['admin','school_admin'],['viewer','viewer']])await set(['members',u],{uid:u,schoolId,role,active:true});
  await set(['teacher_assignments',schoolId+':'+uid+':'+classId+':'+subjectId],{schoolId,uid,classId,subjectId,active:true});
  await set(['subjects',subjectId],{schoolId,class:classId,name:'Nepali',active:true});
  await set(['class_roster_manifests',classId],{schoolId,classId,version:1,ids:['a','b']});
  await set(['students','a'],{schoolId,class:classId,active:true});
  await set(['students','b'],{schoolId,class:classId,active:true});
  await set(['mark_settings',id],{schoolId,classId,subjectId,examId,id,active:true,components});
 });
 const batch=api.writeBatch(teacher);
 batch.set(ref(teacher),row());batch.set(ref(teacher,'b'),row('b',1,{isAbsent:true,values:null,totalObtained:0}));await batch.commit();
 assert.equal((await api.getDoc(ref(admin))).data().totalObtained,30);
 await assertFails(api.getDoc(ref(viewer)));
 await assertFails(api.getDoc(ref(other)));
 await assertFails(api.setDoc(ref(teacher),row('a',1,{values:{th:31},totalObtained:31})));
 await assertFails(api.deleteDoc(ref(teacher)));
 for(const [label,student,patch] of [
  ['foreign student','c',{}],['mismatched ID','a',{studentId:'b'}],['over maximum','a',{values:{th:41},totalObtained:41}],['incorrect total','a',{totalObtained:999}],['unexpected component','a',{values:{th:30,extra:1}}],['absent with marks','a',{isAbsent:true}],['stale roster','a',{rosterVersion:2}],['foreign scope','a',{schoolId:'300160004'}],['negative score','a',{values:{th:-1},totalObtained:-1}]
 ]){await assertFails(api.setDoc(ref(teacher,student,2),row(student,2,patch)));console.log('PASS denied '+label)}
 await assertFails(api.setDoc(ref(viewer,'a',2),row('a',2)));
 await assertFails(api.setDoc(ref(other,'a',2),row('a',2)));
 await assertFails(api.setDoc(p(teacher,'spark_reviewed_class_saves',id),{schoolId}));
 await assertFails(api.setDoc(p(teacher,'marks','forbidden'),{schoolId}));
 await env.withSecurityRulesDisabled(c=>api.updateDoc(p(c.firestore(),'teacher_assignments',schoolId+':'+uid+':'+classId+':'+subjectId),{active:false}));
 await assertFails(api.setDoc(ref(teacher,'a',2),row('a',2)));
 await assertFails(api.getDoc(ref(teacher)));
 await env.withSecurityRulesDisabled(c=>api.updateDoc(p(c.firestore(),'teacher_assignments',schoolId+':'+uid+':'+classId+':'+subjectId),{active:true}));
 const primary=[{key:'la',name:'No. of Learning Achievement',fullMarks:10},{key:'om',name:'Obtained Learning Achievement',fullMarks:40}];
 await env.withSecurityRulesDisabled(c=>api.updateDoc(p(c.firestore(),'mark_settings',id),{components:primary}));
 await api.setDoc(ref(teacher,'a',3),row('a',3,{components:primary,values:{la:5,om:20},totalObtained:25}));
 for(const values of [{la:5,om:21},{la:0,om:0},{la:5.5,om:20},{la:5,om:19.5}])await assertFails(api.setDoc(ref(teacher,'a',4),row('a',4,{components:primary,values,totalObtained:values.la+values.om})));
 await env.withSecurityRulesDisabled(c=>api.updateDoc(p(c.firestore()),{academicWriteFrozen:true}));
 await assertFails(api.setDoc(ref(teacher,'b',3),row('b',3,{components:primary,values:{la:5,om:20},totalObtained:25})));
 console.log('PASS immutable individual mark records; current roster, maxima, derived primary score, role, duty, freeze; existing ledger untouched');
}finally{await env.cleanup()}
