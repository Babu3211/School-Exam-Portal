import assert from 'node:assert/strict';
import * as firestoreApi from 'firebase/firestore';
import {saveDailyAttendanceExcelImport} from '../v47/daily-attendance-excel-import.mjs';
import {initializeTestEnvironment,assertFails as firebaseAssertFails,assertSucceeds as firebaseAssertSucceeds} from '@firebase/rules-unit-testing';
async function assertFails(operation){const callsite=new Error().stack?.split('\n')[2]?.trim()??'unknown';try{return await firebaseAssertFails(operation)}catch(error){console.error('Unexpected Firestore ALLOW at '+callsite);throw error}}
async function assertSucceeds(operation){const callsite=new Error().stack?.split('\n')[2]?.trim()??'unknown';try{return await firebaseAssertSucceeds(operation)}catch(error){console.error('Unexpected Firestore permission failure at '+callsite);throw error}}

import {readFileSync} from 'node:fs';
const projectId='v47-isolation-test';
const env=await initializeTestEnvironment({projectId,firestore:{rules:readFileSync('v47/firestore.rules','utf8'),host:'127.0.0.1',port:8081}});
try{
 await env.withSecurityRulesDisabled(async ctx=>{
  const db=ctx.firestore();
  await db.doc('v47_super_admins/super1').set({active:true});
  await db.doc('schools/300160001').set({name:'A',active:true});
  await db.doc('schools/300160002').set({name:'B',active:true});
  await db.doc('schools/300160001/members/adminA').set({uid:'adminA',schoolId:'300160001',role:'school_admin',active:true});
  await db.doc('schools/300160001/members/viewerA').set({uid:'viewerA',schoolId:'300160001',role:'viewer',active:true});
  await db.doc('schools/300160001/members/teacherA').set({uid:'teacherA',schoolId:'300160001',role:'teacher',active:true});
  await db.doc('schools/300160001/members/disabledA').set({uid:'disabledA',schoolId:'300160001',role:'teacher',active:false});
  await db.doc('schools/300160001/members/forgedUid').set({uid:'otherUid',schoolId:'300160001',role:'school_admin',active:true});
  await db.doc('schools/300160001/members/forgedSchool').set({uid:'forgedSchool',schoolId:'300160002',role:'school_admin',active:true});
  await db.doc('schools/300160001/members/forgedRole').set({uid:'forgedRole',schoolId:'300160001',role:'super_admin',active:true});
  await db.doc('schools/300160001/students/s1').set({name:'A Student',class:'1',schoolId:'300160001'});
  await db.doc('schools/300160001/students/s4').set({name:'Second Student',class:'1',schoolId:'300160001'});
  for(let i=0;i<10;i++)await db.doc('schools/300160001/students/batch'+i).set({name:'Batch Student '+i,class:'1',schoolId:'300160001'});
  await db.doc('schools/300160001/subjects/math').set({name:'Mathematics',class:'1',active:true,schoolId:'300160001'});
  await db.doc('schools/300160001/subjects/science').set({name:'Science',class:'1',active:true,schoolId:'300160001'});
  await db.doc('schools/300160001/subjects/sero').set({name:'Our Surroundings',class:'1',active:true,schoolId:'300160001'});
  await db.doc('schools/300160001/subjects/inactive').set({name:'Inactive Subject',class:'1',active:false});
  await db.doc('schools/300160001/subjects/wrongclass').set({name:'Other Class Subject',class:'9',active:true});
  await db.doc('schools/300160002/subjects/other_school').set({name:'Other school subject'});
  await db.doc('schools/300160001/marks/m1').set({score:50});
  await db.doc('schools/300160002/marks/m2').set({score:90});
  await db.doc('schools/300160001/attendance/2026-11-16_s1').set({date:'2026-11-16',studentId:'s1',class:'1',schoolId:'300160001',present:true});
  await db.doc('schools/300160002/students/s2').set({name:'B Student'});
  await db.doc('schools/300160003').set({name:'Inactive',active:false});
  await db.doc('schools/300160003/members/viewerA').set({uid:'viewerA',schoolId:'300160003',role:'viewer',active:true});
  await db.doc('schools/300160003/students/s3').set({name:'Inactive Student'});
 });
 const admin=env.authenticatedContext('adminA').firestore();
 const viewer=env.authenticatedContext('viewerA').firestore();
 const teacher=env.authenticatedContext('teacherA').firestore();
 const disabled=env.authenticatedContext('disabledA').firestore();
 const superDb=env.authenticatedContext('super1').firestore();
 const outsider=env.authenticatedContext('outsider').firestore();
 const forgedUid=env.authenticatedContext('forgedUid').firestore();
 const forgedSchool=env.authenticatedContext('forgedSchool').firestore();
 const forgedRole=env.authenticatedContext('forgedRole').firestore();
 await assertFails(forgedUid.doc('schools/300160001/students/s1').get());
 await assertFails(forgedSchool.doc('schools/300160001/students/s1').get());
 await assertFails(forgedRole.doc('schools/300160001/students/s1').get());
 await assertFails(forgedUid.doc('schools/300160001/students/forgedStudent').set({name:'Forged Student',class:'1'}));
 await assertFails(forgedSchool.doc('schools/300160001/students/forgedStudent').set({name:'Forged Student',class:'1'}));
 await assertFails(forgedRole.doc('schools/300160001/students/forgedStudent').set({name:'Forged Student',class:'1'}));
 await assertSucceeds(admin.doc('schools/300160001/students/s1').get());
 await assertFails(admin.doc('schools/300160002/students/s2').get());
 await assertSucceeds(admin.doc('schools/300160001/students/new').set({name:'New Student',class:'1',schoolId:'300160001'}));
 await assertFails(admin.doc('schools/300160001/students/bad').set({name:'N'}));
 await assertFails(admin.doc('schools/300160001/students/forged').set({name:'New Student',class:'1',role:'super_admin'}));
 await assertFails(superDb.doc('schools/300160001/students/forgedSuper').set({name:'New Student',class:'1',role:'super_admin'}));
 await assertFails(admin.doc('schools/300160001/students/badClass').set({name:'New Student',class:'13'}));
 await assertFails(admin.doc('schools/300160001/students/invalid:student').set({name:'New Student',class:'1'}));
 await assertFails(superDb.doc('schools/300160001/students/invalid:student').set({name:'New Student',class:'1'}));
 await assertFails(admin.doc('schools/300160001/students/bad.student').set({name:'New Student',class:'1'}));
 await assertFails(admin.doc('schools/300160001/students/space%20student').set({name:'New Student',class:'1'}));
 await assertFails(admin.doc('schools/300160001/students/new').update({role:'school_admin'}));
 await assertSucceeds(admin.doc('schools/300160001/students/new').update({rollNo:'7'}));
 await assertSucceeds(admin.doc('schools/300160001/students/new').update({name:'Corrected Student'}));
 await assertFails(admin.doc('schools/300160001/students/new').update({class:'2'}));
 await assertSucceeds(admin.doc('schools/300160001/students/new').get());
 await assertFails(admin.doc('schools/300160001/students/new').delete());
 await assertFails(superDb.doc('schools/300160001/students/new').delete());
 await assertSucceeds(admin.doc('schools/300160001/students/new').get());
 await assertSucceeds(viewer.doc('schools/300160001/students/s1').get());
 await assertSucceeds(teacher.doc('schools/300160001/students/s1').get());
 await assertFails(teacher.doc('schools/300160002/students/s2').get());
 await assertFails(teacher.doc('schools/300160001/students/teacherWrite').set({name:'Teacher Student',class:'1'}));
 await assertFails(teacher.doc('schools/300160001/attendance/2026-11-16_s1').update({present:false}));
 await assertFails(disabled.doc('schools/300160001/students/s1').get());
 await assertFails(disabled.doc('schools/300160001/attendance/2026-11-16_s1').get());
 await assertSucceeds(viewer.doc('schools/300160001/marks/m1').get());
 await assertSucceeds(viewer.doc('schools/300160001/attendance/2026-11-16_s1').get());
 await assertFails(viewer.doc('schools/300160002/marks/m2').get());
 await assertFails(admin.doc('schools/300160002/marks/m2').get());
 await assertFails(viewer.doc('schools/300160001/students/new').set({name:'N'}));
 await assertFails(viewer.doc('schools/300160002/students/s2').get());
 await assertFails(viewer.doc('schools/300160003/students/s3').get());
 await assertFails(admin.doc('schools/300160001/members/elevated').set({uid:'elevated',schoolId:'300160001',role:'school_admin',active:true}));
 await assertFails(admin.doc('schools/300160001/members/teacherInjected').set({uid:'teacherInjected',schoolId:'300160001',role:'teacher',active:true,permissions:['admin']}));
 await assertFails(superDb.doc('schools/300160001/members/adminInjected').set({uid:'adminInjected',schoolId:'300160001',role:'school_admin',active:true,permissions:['super_admin']}));
 await assertSucceeds(admin.doc('schools/300160001/members/teacherB').set({uid:'teacherB',schoolId:'300160001',role:'teacher',active:false}));
 await assertFails(admin.doc('schools/300160001/members/teacherB').update({permissions:['super_admin']}));
 await assertFails(superDb.doc('schools/300160001/members/teacherB').update({permissions:['super_admin']}));
 await assertFails(admin.doc('schools/300160001/members/teacherB').update({uid:'someoneElse'}));
 await assertFails(admin.doc('schools/300160001/members/teacherB').update({schoolId:'300160002'}));
 await assertSucceeds(admin.doc('schools/300160001/members/teacherB').update({active:false}));
 await assertSucceeds(admin.doc('schools/300160001/members/teacherB').update({active:true}));
 await assertSucceeds(superDb.doc('schools/300160001/members/elevated').set({uid:'elevated',schoolId:'300160001',role:'school_admin',active:true}));
 await assertFails(outsider.doc('schools/300160001/students/s1').get());
 await assertFails(admin.doc('schools/forged_school').set({id:'forged_school',name:'Forged School',iemisCode:'',active:false}));
 await assertFails(superDb.doc('schools/invalid_school').set({id:'wrong_id',name:'Invalid School',iemisCode:'',active:false}));
 await assertFails(superDb.doc('schools/invalid_name').set({id:'invalid_name',name:'A',iemisCode:'',active:false}));
 await assertFails(superDb.doc('schools/invalid_iemis').set({id:'invalid_iemis',name:'Invalid IEMIS',iemisCode:'123abc',active:false}));
 await assertFails(superDb.doc('schools/active_on_create').set({id:'active_on_create',name:'Active School',iemisCode:'',active:true}));
 await assertFails(superDb.doc('schools/extra_field').set({id:'extra_field',name:'Extra Field School',iemisCode:'',active:false,role:'super_admin'}));
 await assertSucceeds(superDb.doc('schools/123456789').set({id:'123456789',name:'New School',iemisCode:'123456789',active:false}));
 await assertSucceeds(superDb.doc('schools/123456789').update({active:true}));
 await assertFails(superDb.doc('schools/123456789').update({name:'Changed School'}));
 await assertFails(superDb.doc('schools/123456789').update({iemisCode:'987654321'}));
 await assertFails(superDb.doc('schools/123456789').update({role:'super_admin'}));
 await assertFails(outsider.doc('v47_super_admins/super1').get());
 await assertFails(admin.doc('v47_super_admins/super1').get());
 await assertFails(superDb.doc('v47_super_admins/super1').update({active:false}));
 await env.withSecurityRulesDisabled(async ctx=>{await ctx.firestore().doc('schools/300160001/students/computerStudent').set({name:'Computer Student',class:'9',schoolId:'300160001'});});
 await assertSucceeds(admin.doc('schools/300160001/subjects/computer_9').set({name:'Computer',class:'9',active:true,schoolId:'300160001',creditHour:1,theoryFullMarks:36,practicalFullMarks:10}));
 await assertSucceeds(admin.doc('schools/300160001/subject_assignments/computerStudent:computer_9').set({studentId:'computerStudent',subjectId:'computer_9',class:'9',schoolId:'300160001'}));
 const component={schoolId:'300160001',studentId:'computerStudent',subjectId:'computer_9',class:'9',term:'final',scores:{component_a:4,component_b:36,component_c:10}};
 await assertFails(admin.doc('schools/300160001/component_marks/final:computerStudent:computer_9').set({...component,scores:{...component.scores,component_b:37}}));
 await assertFails(viewer.doc('schools/300160001/component_marks/final:computerStudent:computer_9').set(component));
 await assertFails(admin.doc('schools/300160001/component_marks/final:computerStudent:computer_9').set(component));
 await assertSucceeds(viewer.doc('schools/300160001/component_marks/final:computerStudent:computer_9').get());
 await assertFails(admin.doc('schools/300160001/component_marks/final:computerStudent:computer_9').update({term:'1st'}));
 await assertFails(admin.doc('schools/300160001/component_marks/final:computerStudent:computer_9').delete());
 await assertFails(admin.doc('schools/300160001/marks/final:computerStudent:computer_9').set({studentId:'computerStudent',subjectId:'computer_9',class:'9',term:'final',theory:30,practical:10}));
 await assertFails(viewer.doc('schools/300160001/marks/mark1').set({score:100}));
 const mark={schoolId:'300160001',studentId:'s1',subjectId:'math',class:'1',term:'1st',theory:35,practical:8};
 await assertSucceeds(admin.doc('schools/300160001/subjects/new_math').set({name:'New Mathematics',class:'1',active:true,schoolId:'300160001',creditHour:1,theoryFullMarks:80,practicalFullMarks:20}));
 await assertSucceeds(admin.doc('schools/300160001/subject_assignments/s1:new_math').set({studentId:'s1',subjectId:'new_math',class:'1',schoolId:'300160001'}));
 await assertFails(admin.doc('schools/300160001/subject_assignments/s1:new_math').update({class:'2'}));
 await assertFails(admin.doc('schools/300160001/subject_assignments/s1:new_math').delete());
 await assertFails(viewer.doc('schools/300160001/subject_assignments/s1:math').set({studentId:'s1',subjectId:'math',class:'1',schoolId:'300160001'}));
 await assertFails(admin.doc('schools/300160001/subject_assignments/s1:inactive').set({studentId:'s1',subjectId:'inactive',class:'1'}));
 await assertFails(admin.doc('schools/300160001/subject_assignments/s1:wrongclass').set({studentId:'s1',subjectId:'wrongclass',class:'1'}));
 await assertFails(admin.doc('schools/300160002/subject_assignments/s1:other_school').set({studentId:'s1',subjectId:'other_school',class:'1'}));
 await assertSucceeds(admin.doc('schools/300160001/subjects/new_math').update({name:'Corrected Mathematics'}));
 await assertSucceeds(admin.doc('schools/300160001/subjects/computer_9').update({name:'Computer Science'}));
 await assertSucceeds(admin.doc('schools/300160001/subjects/opt10').set({name:'Optional I Math',class:'10',active:true,schoolId:'300160001',creditHour:4,theoryFullMarks:75,practicalFullMarks:25}));
 await assertSucceeds(admin.doc('schools/300160001/subjects/opt10').update({name:'Optional I Mathematics'}));
 await assertFails(admin.doc('schools/300160001/subjects/new_math').update({name:'Changed',theoryFullMarks:10}));
 await assertSucceeds(admin.doc('schools/300160001/subjects/new_math').update({creditHour:2}));
 await assertFails(admin.doc('schools/300160001/subjects/new_math').update({name:'X'}));
 await assertFails(viewer.doc('schools/300160001/subjects/new_math').update({name:'Viewer Change'}));
 await assertFails(admin.doc('schools/300160002/subjects/other_school').update({name:'Foreign Change'}));
 await assertFails(admin.doc('schools/300160001/subjects/new_math').update({active:false}));
 await assertFails(viewer.doc('schools/300160001/subjects/new_math').delete());
 await assertFails(teacher.doc('schools/300160001/subjects/new_math').delete());
 await assertFails(admin.doc('schools/300160002/subjects/other_school').delete());
 await assertFails(admin.doc('schools/300160001/subjects/invalid').set({name:'X',class:'1',active:true}));
 await assertFails(viewer.doc('schools/300160001/subjects/viewer_subject').set({name:'Viewer Subject',class:'1',active:true}));
 await assertFails(admin.doc('schools/300160002/subjects/foreign_subject').set({name:'Foreign Subject',class:'1',active:true}));
 await assertFails(admin.doc('schools/300160001/subjects/new_math').set({name:'Changed Mathematics',class:'1',active:true}));
 await assertSucceeds(viewer.doc('schools/300160001/subjects/new_math').get());
 await assertFails(viewer.doc('schools/300160002/subjects/other_school').get());
 await assertFails(admin.doc('schools/300160001/marks/1st:s1:math').set(mark)); // no assignment yet
 await assertSucceeds(admin.doc('schools/300160001/subject_assignments/s1:math').set({studentId:'s1',subjectId:'math',class:'1',schoolId:'300160001'}));
 await assertSucceeds(viewer.doc('schools/300160001/subject_assignments/s1:math').get());
 await assertFails(viewer.doc('schools/300160001/subject_assignments/s1:math').delete());
 await assertFails(admin.doc('schools/300160001/subject_assignments/s4:math').set({studentId:'s4',subjectId:'math',class:'9'}));
 await assertFails(admin.doc('schools/300160001/marks/1st:s1:math').set(mark));
 await assertFails(admin.doc('schools/300160001/marks/1st:s1:math').update({theory:34}));
 await assertFails(admin.doc('schools/300160001/marks/1st:s1:math').delete());
 await assertFails(admin.doc('schools/300160001/marks/1st:s1:inactive').set({...mark,subjectId:'inactive'}));
 await assertFails(admin.doc('schools/300160001/marks/final:s1:missingactive').set({...mark,term:'final',subjectId:'missingactive'}));
 await assertFails(admin.doc('schools/300160001/marks/1st:s1:wrongclass').set({...mark,subjectId:'wrongclass'}));
 await assertFails(admin.doc('schools/300160001/marks/1st:s1:english').set(mark));
 await assertFails(admin.doc('schools/300160001/marks/1st:s1:missing_subject').set({...mark,subjectId:'missing_subject'}));
 await assertFails(admin.doc('schools/300160001/marks/1st:s1:other_school').set({...mark,subjectId:'other_school'}));
 await assertFails(admin.doc('schools/300160001/marks/1st:s1:math').set({...mark,theory:101}));
 await assertFails(admin.doc('schools/300160001/marks/1st:s1:math').set({...mark,class:'2'}));
 await assertFails(admin.doc('schools/300160001/marks/1st:missing:math').set({...mark,studentId:'missing'}));
 await assertFails(admin.doc('schools/300160001/marks/1st:s1:math').set({...mark,role:'super_admin'}));
 await assertFails(viewer.doc('schools/300160001/marks/1st:s1:math').set(mark));
 await assertFails(admin.doc('schools/300160002/marks/1st:s1:math').set(mark));
 await assertSucceeds(viewer.doc('schools/300160001/marks/1st:s1:math').get());

 await assertSucceeds(admin.doc('schools/300160001/attendance/2026-11-16_s1').set({date:'2026-11-16',studentId:'s1',class:'1',schoolId:'300160001',present:false}));
 await assertSucceeds(admin.doc('schools/300160001/attendance/2026-11-16_s1').update({present:true}));
 await assertFails(admin.doc('schools/300160001/attendance/2026-11-16_s1').update({studentId:'s4'}));
 await assertFails(admin.doc('schools/300160001/attendance/2026-11-16_s1').update({date:'2026-11-17'}));
 await assertFails(admin.doc('schools/300160001/attendance/2026-11-16_s1').update({class:'2'}));
 await assertFails(admin.doc('schools/300160001/attendance/2026-11-16_s1').delete());
 await assertFails(superDb.doc('schools/300160001/attendance/2026-11-16_s1').delete());
 await assertSucceeds(admin.doc('schools/300160001/attendance/2026-11-16_s1').get());
 await assertFails(admin.doc('schools/300160001/attendance/2026-11-16_missing').set({date:'2026-11-16',studentId:'missing',class:'1',schoolId:'300160001',present:true}));
 await assertFails(admin.doc('schools/300160001/attendance/2026-11-16_s1').set({date:'2026-11-16',studentId:'s1',class:'2',schoolId:'300160001',present:true}));
 await assertFails(admin.doc('schools/300160001/attendance/invalid').set({date:'2026-11-16',studentId:'s1',class:'1',schoolId:'300160001',present:true}));
 await assertFails(admin.doc('schools/300160001/attendance/2026-11-16_s2').set({date:'2026-11-16',studentId:'s2',class:'1',schoolId:'300160001',present:'yes'}));
 const goodBatch=admin.batch();
 goodBatch.set(admin.doc('schools/300160001/attendance/2026-11-17_s1'),{date:'2026-11-17',studentId:'s1',class:'1',schoolId:'300160001',present:true});
 goodBatch.set(admin.doc('schools/300160001/attendance/2026-11-17_s4'),{date:'2026-11-17',studentId:'s4',class:'1',schoolId:'300160001',present:false});
 await assertSucceeds(goodBatch.commit());
 // Each attendance write checks a student; split atomic commits to avoid
 // exceeding Firestore's per-batch rules document-access budget.
 for(let start=0;start<10;start+=5){
  const attendanceBatch=admin.batch();
  for(let i=start;i<start+5;i++)attendanceBatch.set(admin.doc('schools/300160001/attendance/2026-11-20_batch'+i),{date:'2026-11-20',studentId:'batch'+i,class:'1',schoolId:'300160001',present:i%2===0});
  await assertSucceeds(attendanceBatch.commit());
 }
 const badBatch=admin.batch();
 badBatch.set(admin.doc('schools/300160001/attendance/2026-11-18_s1'),{date:'2026-11-18',studentId:'s1',class:'1',schoolId:'300160001',present:true});
 badBatch.set(admin.doc('schools/300160001/attendance/2026-11-18_missing'),{date:'2026-11-18',studentId:'missing',class:'1',schoolId:'300160001',present:false});
 await assertFails(badBatch.commit());
 const afterFailedBatch=await admin.doc('schools/300160001/attendance/2026-11-18_s1').get();
 assert.equal(afterFailedBatch.exists,false,'Failed batch must not partially save valid attendance');
 const viewerBatch=viewer.batch();
 viewerBatch.set(viewer.doc('schools/300160001/attendance/2026-11-19_s1'),{date:'2026-11-19',studentId:'s1',class:'1',schoolId:'300160001',present:true});
 await assertFails(viewerBatch.commit());
 await assertFails(viewer.doc('schools/300160001/attendance/2026-11-16_s1').update({present:true}));
 await assertSucceeds(superDb.doc('schools/300160002/students/s2').get());
 await assertFails(superDb.doc('schools/300160002').delete());
 await assertFails(admin.doc('schools/300160001/members/elevated').delete());
 await assertFails(admin.doc('schools/300160001/members/adminA').delete());
 await assertFails(admin.doc('schools/300160001/members/adminA').update({role:'teacher'}));
 await assertSucceeds(superDb.doc('schools/300160001/members/adminA').update({active:true}));
 await assertFails(admin.doc('schools/300160001/members/teacherB').delete()); // Only Super Admin may delete membership
 await assertFails(viewer.doc('schools/300160001/members/adminA').get());
 await assertFails(admin.doc('students/legacy').get());
 await assertFails(admin.doc('schools/300160001/user_roles/target').set({role:'super_admin'}));
 await assertFails(superDb.doc('schools/300160001/user_roles/target').set({role:'super_admin'}));
 await assertFails(admin.collection('schools').get());
 await assertSucceeds(superDb.collection('schools').get());
 await assertFails(viewer.collection('schools/300160001/members').get());
 await assertFails(admin.doc('schools/300160002/members/another').set({uid:'another',schoolId:'300160002',role:'viewer',active:true}));
 await assertFails(admin.doc('schools/300160001').update({active:false}));
 await assertSucceeds(superDb.doc('schools/300160001').update({active:false}));
 await assertFails(admin.doc('schools/300160001/students/s1').get());
 await assertFails(viewer.doc('schools/300160001/students/s1').get());
 await assertSucceeds(superDb.doc('schools/300160001/students/s1').get());
 await assertSucceeds(superDb.doc('schools/300160001').update({active:true}));
 await assertSucceeds(admin.doc('schools/300160001/students/s1').get());
 // Regression: LKG/UKG must remain tenant-scoped and role-protected.
 for (const className of ['LKG','UKG']) {
  const suffix=className.toLowerCase();
  const studentId='early_'+suffix;
  const subjectId='subject_'+suffix;
  const studentPath='schools/300160001/students/'+studentId;
  const subjectPath='schools/300160001/subjects/'+subjectId;
  const assignmentPath='schools/300160001/subject_assignments/'+studentId+':'+subjectId;
  const markPath='schools/300160001/marks/1st:'+studentId+':'+subjectId;
  const attendancePath='schools/300160001/attendance/2026-11-20_'+studentId;
  await assertSucceeds(admin.doc(studentPath).set({name:'Early Learner '+className,class:className,schoolId:'300160001'}));
  await assertSucceeds(admin.doc(subjectPath).set({name:'Early Learning',class:className,active:true,schoolId:'300160001',creditHour:1,theoryFullMarks:80,practicalFullMarks:20}));
  await assertSucceeds(admin.doc(assignmentPath).set({studentId,subjectId,class:className,schoolId:'300160001'}));
  await assertFails(admin.doc(markPath).set({studentId,subjectId,class:className,term:'1st',theory:30,practical:10,schoolId:'300160001'}));
  await assertSucceeds(admin.doc(attendancePath).set({date:'2026-11-20',studentId,class:className,present:true,schoolId:'300160001'}));
  await assertFails(viewer.doc(attendancePath).set({date:'2026-11-20',studentId,class:className,present:true}));
  // Until teacher class/subject assignments are enforced by rules, teacher writes remain denied.
  await assertFails(teacher.doc('schools/300160001/marks/2nd:'+studentId+':'+subjectId).set({studentId,subjectId,class:className,term:'2nd',theory:30,practical:10}));
  await assertFails(teacher.doc('schools/300160001/attendance/2026-11-22_'+studentId).set({date:'2026-11-22',studentId,class:className,schoolId:'300160001',present:true}));
  await assertFails(teacher.doc('schools/300160002/marks/2nd:'+studentId+':'+subjectId).set({studentId,subjectId,class:className,term:'2nd',theory:30,practical:10}));
  await assertFails(teacher.doc(markPath).update({theory:35}));
  await assertFails(admin.doc('schools/300160001/attendance/2026-11-21_'+studentId).set({date:'2026-11-21',studentId,class:'9',schoolId:'300160001',present:true}));
  await assertFails(admin.doc('schools/300160001/marks/2nd:'+studentId+':'+subjectId).set({studentId,subjectId,class:'9',term:'2nd',theory:30,practical:10}));
  await assertFails(admin.doc('schools/300160002/attendance/2026-11-20_'+studentId).set({date:'2026-11-20',studentId,class:className,schoolId:'300160001',present:true}));
  await assertFails(admin.doc(studentPath).update({class:'9'}));
  await assertFails(admin.doc(studentPath).delete());
  await assertFails(admin.doc(markPath).update({theory:31})); // Marks writes remain closed until verified full-class publish
  await assertFails(admin.doc(markPath).delete());
  await assertFails(admin.doc(attendancePath).delete());
  await assertFails(viewer.doc(subjectPath).update({active:false}));
  await assertFails(outsider.doc(markPath).get());
  await assertFails(outsider.doc(attendancePath).get());
  await assertSucceeds(viewer.doc(studentPath).get());
  await assertSucceeds(viewer.doc(markPath).get());
  await assertFails(viewer.doc(studentPath).update({name:'Unauthorized'}));
  await assertFails(teacher.doc(attendancePath).update({present:false}));
  await assertFails(outsider.doc(studentPath).get());
  await assertFails(admin.doc('schools/300160002/students/'+studentId).get());
 }
 // Teacher assignment grants are school-scoped and admin-managed.
 const teacherClass='schools/300160001/teacher_assignments/300160001:teacherA:1:attendance';
 const teacherSubject='schools/300160001/teacher_assignments/300160001:teacherA:1:math';
 const attendanceGrant={schoolId:'300160001',uid:'teacherA',classId:'1',subjectId:'attendance',active:false};
 const mathGrant={schoolId:'300160001',uid:'teacherA',classId:'1',subjectId:'math',active:false};
 await assertFails(teacher.doc(teacherClass).set(attendanceGrant));
 await assertFails(teacher.doc(teacherSubject).set(mathGrant));
 await assertFails(viewer.doc(teacherClass).set(attendanceGrant));
 await assertSucceeds(admin.doc(teacherClass).set(attendanceGrant));
 await assertSucceeds(admin.doc(teacherSubject).set(mathGrant));
 await assertSucceeds(admin.doc(teacherClass).update({active:true}));
 await assertSucceeds(admin.doc(teacherSubject).update({active:true}));
 // Canonical CDC evidence: Admin/assigned teacher create; Viewer/unassigned teacher denied; immutable after create.
 // Tenant scope, student section, BS-2083 date and append-only checks are intentional.
 await assertSucceeds(admin.doc('schools/300160001/cdc_observations/admin-observation').set({
  schoolId:'300160001',studentId:'s1',className:'1',section:'',subjectId:'math',
  subject:'Mathematics',academicYear:'2083',unit:'Numbers',unitEn:'Numbers',
  topic:'Count objects',topicAlt:'Count objects',date:'2083-08-10',level:3,
  method:'',evidence:'',feedback:'Observed',stage:'regular',createdBy:'adminA',
  createdAt:firestoreApi.serverTimestamp()
 }));
 await assertSucceeds(teacher.doc('schools/300160001/cdc_observations/teacher-observation').set({
  schoolId:'300160001',studentId:'s1',className:'1',section:'',subjectId:'math',
  subject:'Mathematics',academicYear:'2083',unit:'Numbers',topic:'Write numbers',
  date:'2083-08-11',level:4,evidence:'',createdBy:'teacherA',
  createdAt:firestoreApi.serverTimestamp()
 }));
 await assertSucceeds(viewer.doc('schools/300160001/cdc_observations/teacher-observation').get());
 await assertSucceeds(teacher.doc('schools/300160001/cdc_observations/teacher-observation').get());
 await assertSucceeds(admin.doc('schools/300160001/cdc_observations/admin-science').set({
  schoolId:'300160001',studentId:'s1',className:'1',section:'',subjectId:'science',
  subject:'Science',academicYear:'2083',unit:'Numbers',topic:'Science evidence',
  date:'2083-08-11',level:2,evidence:'',createdBy:'adminA',
  createdAt:firestoreApi.serverTimestamp()
 }));
 await assertFails(teacher.doc('schools/300160001/cdc_observations/admin-science').get());
 await assertFails(admin.doc('schools/300160001/cdc_observations/invalid-bs-date').set({
  schoolId:'300160001',studentId:'s1',className:'1',section:'',subjectId:'math',
  subject:'Mathematics',academicYear:'2083',unit:'Numbers',topic:'Invalid BS date',
  date:'2083-08-30',level:2,evidence:'',createdBy:'adminA',
  createdAt:firestoreApi.serverTimestamp()
 }));
 await assertSucceeds(admin.doc('schools/300160001/cdc_observations/month-three-day-32').set({
  schoolId:'300160001',studentId:'s1',className:'1',section:'',subjectId:'math',
  subject:'Mathematics',academicYear:'2083',unit:'Numbers',topic:'Valid final day of month three',
  date:'2083-03-32',level:2,evidence:'',createdBy:'adminA',
  createdAt:firestoreApi.serverTimestamp()
 }));
 await assertFails(admin.doc('schools/300160001/cdc_observations/month-three-day-33').set({
  schoolId:'300160001',studentId:'s1',className:'1',section:'',subjectId:'math',
  subject:'Mathematics',academicYear:'2083',unit:'Numbers',topic:'Invalid day of month three',
  date:'2083-03-33',level:2,evidence:'',createdBy:'adminA',
  createdAt:firestoreApi.serverTimestamp()
 }));


 await assertSucceeds(admin.doc('schools/300160001/cdc_serofero_indicators/indicator-admin').set({
  schoolId:'300160001',studentId:'s1',className:'1',section:'',subjectId:'math',
  subject:'Mathematics',academicYear:'2083',unit:'Family',outcomeId:'cdc2076-g1-1',
  stage:'regular',date:'2083-08-10',indicators:[true,false,true,false],
  usedTools:['tool 1','','tool 3',''],createdBy:'adminA',createdAt:firestoreApi.serverTimestamp()
 }));
 await assertSucceeds(teacher.doc('schools/300160001/cdc_serofero_indicators/indicator-teacher').set({
  schoolId:'300160001',studentId:'s1',className:'1',section:'',subjectId:'math',
  subject:'Mathematics',academicYear:'2083',unit:'Family',outcomeId:'cdc2076-g1-1',
  stage:'support',date:'2083-08-11',indicators:[false,true,false,true],
  createdBy:'teacherA',createdAt:firestoreApi.serverTimestamp()
 }));
 await assertFails(teacher.doc('schools/300160001/cdc_serofero_indicators/indicator-teacher').update({stage:'regular'}));
 await assertFails(teacher.doc('schools/300160001/cdc_serofero_indicators/indicator-admin').delete());
 await assertFails(viewer.doc('schools/300160001/cdc_serofero_indicators/indicator-admin').delete());
 await assertSucceeds(admin.doc('schools/300160001/cdc_serofero_indicators/indicator-admin').delete());
 await assertFails(teacher.doc('schools/300160001/cdc_serofero_indicators/bad-indicator').set({
  schoolId:'300160001',studentId:'s1',className:'1',section:'',subjectId:'math',
  subject:'Mathematics',academicYear:'2083',unit:'Family',outcomeId:'cdc2076-g1-1',
  stage:'regular',date:'2083-08-10',indicators:[true,false,true],
  createdBy:'teacherA',createdAt:firestoreApi.serverTimestamp()
 }));
 await assertFails(teacher.doc('schools/300160001/cdc_observations/unassigned-subject').get());

 await assertFails(viewer.doc('schools/300160001/cdc_observations/viewer-write').set({
  schoolId:'300160001',studentId:'s1',className:'1',section:'',subjectId:'math',
  subject:'Mathematics',academicYear:'2083',unit:'Numbers',topic:'No write',
  date:'2083-08-11',level:4,evidence:'',createdBy:'viewerA',
  createdAt:firestoreApi.serverTimestamp()
 }));
 await assertFails(teacher.doc('schools/300160001/cdc_observations/unassigned-subject').set({
  schoolId:'300160001',studentId:'s1',className:'1',section:'',subjectId:'science',
  subject:'Science',academicYear:'2083',unit:'Numbers',topic:'No assignment',
  date:'2083-08-11',level:4,evidence:'',createdBy:'teacherA',
  createdAt:firestoreApi.serverTimestamp()
 }));
 await assertFails(teacher.doc('schools/300160001/cdc_observations/teacher-observation').update({level:1}));
 // Only the School Admin of the same school may delete a saved assessment, and not while the school is frozen (below).
 await assertFails(teacher.doc('schools/300160001/cdc_observations/teacher-observation').delete());
 await assertFails(viewer.doc('schools/300160001/cdc_observations/teacher-observation').delete());
 await assertFails(outsider.doc('schools/300160001/cdc_observations/teacher-observation').delete());
 await assertFails(admin.doc('schools/300160002/cdc_observations/foreign').delete());
 await assertSucceeds(admin.doc('schools/300160001/cdc_observations/admin-observation').delete());
 await assertFails(teacher.doc('schools/300160002/cdc_observations/foreign').get());
 await env.withSecurityRulesDisabled(async ctx=>{
  await ctx.firestore().doc('schools/300160001').update({academicWriteFrozen:true});
 });
 await assertFails(admin.doc('schools/300160001/cdc_observations/teacher-observation').delete());
 await assertFails(admin.doc('schools/300160001/cdc_observations/frozen-admin').set({
  schoolId:'300160001',studentId:'s1',className:'1',section:'',subjectId:'math',
  subject:'Mathematics',academicYear:'2083',unit:'Numbers',topic:'Frozen admin write',
  date:'2083-08-11',level:2,evidence:'',createdBy:'adminA',createdAt:firestoreApi.serverTimestamp()
 }));
 await assertFails(teacher.doc('schools/300160001/cdc_observations/frozen-teacher').set({
  schoolId:'300160001',studentId:'s1',className:'1',section:'',subjectId:'math',
  subject:'Mathematics',academicYear:'2083',unit:'Numbers',topic:'Frozen teacher write',
  date:'2083-08-11',level:2,evidence:'',createdBy:'teacherA',createdAt:firestoreApi.serverTimestamp()
 }));
 await env.withSecurityRulesDisabled(async ctx=>{
  await ctx.firestore().doc('schools/300160001').update({academicWriteFrozen:false});
 });

 const teacherSero='schools/300160001/teacher_assignments/300160001:teacherA:1:sero';
 await assertSucceeds(admin.doc(teacherSero).set({schoolId:'300160001',uid:'teacherA',classId:'1',subjectId:'sero',active:false}));
 await assertSucceeds(admin.doc(teacherSero).update({active:true}));
 await assertSucceeds(teacher.doc('schools/300160001/cdc_serofero_indicators/teacher-indicator').set({
  schoolId:'300160001',studentId:'s1',className:'1',section:'',subjectId:'sero',
  subject:'Our Surroundings',academicYear:'2083',unit:'Family',
  outcomeId:'cdc2076-g1-1',stage:'regular',date:'2083-08-10',
  indicators:[true,false,true,false],usedTools:['a','b','c','d'],
  createdBy:'teacherA',createdAt:firestoreApi.serverTimestamp()
 }));
 await assertFails(teacher.doc('schools/300160001/cdc_serofero_indicators/invalid-indicator').set({
  schoolId:'300160001',studentId:'s1',className:'1',section:'',subjectId:'sero',
  subject:'Our Surroundings',academicYear:'2083',unit:'Family',
  outcomeId:'cdc2076-g1-2',stage:'regular',date:'2083-08-10',
  indicators:[true,false,true],createdBy:'teacherA',createdAt:firestoreApi.serverTimestamp()
 }));
 await assertFails(teacher.doc('schools/300160001/cdc_serofero_indicators/teacher-indicator').update({indicators:[false,false,false,false]}));

 await assertFails(teacher.doc('schools/300160001/attendance/2026-11-23_s1').set({date:'2026-11-23',studentId:'s1',class:'9',schoolId:'300160001',present:true}));
 await assertSucceeds(teacher.doc('schools/300160001/attendance/2026-11-23_s1').set({date:'2026-11-23',studentId:'s1',class:'1',schoolId:'300160001',present:true}));
 await assertSucceeds(teacher.doc('schools/300160001/attendance/2026-11-23_s1').update({present:false}));
 await assertSucceeds(teacher.doc('schools/300160001/attendance/2026-11-23_s1').update({present:true}));
 await assertFails(teacher.doc('schools/300160001/attendance/2026-11-23_s1').update({studentId:'anotherStudent'}));
 await assertFails(teacher.doc('schools/300160001/attendance/2026-11-23_s1').update({class:'9'}));
 await assertFails(teacher.doc('schools/300160001/attendance/2026-11-23_s1').update({date:'2026-11-24'}));
 await assertFails(teacher.doc('schools/300160001/attendance/2026-11-23_s1').update({schoolId:'300160002'}));
 await assertFails(teacher.doc('schools/300160001/attendance/2026-11-23_s1').update({extra:'forbidden'}));
 await assertFails(teacher.doc('schools/300160001/attendance/2026-11-23_s1').delete());
 await assertFails(teacher.doc('schools/300160001/marks/2nd:s1:math').set({schoolId:'300160001',studentId:'s1',subjectId:'math',class:'1',term:'2nd',theory:30,practical:10}));
 await assertFails(teacher.doc('schools/300160001/marks/2nd:s1:math').update({theory:35}));
 await assertFails(teacher.doc('schools/300160001/marks/final:s1:inactive').set({studentId:'s1',subjectId:'inactive',class:'1',term:'final',theory:30,practical:10}));
 await assertFails(teacher.doc('schools/300160002/attendance/2026-11-23_s1').set({date:'2026-11-23',studentId:'s1',class:'1',schoolId:'300160001',present:true}));
 await assertFails(teacher.doc('schools/300160002/marks/2nd:s1:math').set({studentId:'s1',subjectId:'math',class:'1',term:'2nd',theory:30,practical:10}));
 await assertSucceeds(admin.doc(teacherClass).update({active:false}));
 await assertFails(teacher.doc('schools/300160001/attendance/2026-11-23_s1').update({present:false}));
 await assertFails(teacher.doc('schools/300160001/attendance/2026-11-24_s1').set({date:'2026-11-24',studentId:'s1',class:'1',schoolId:'300160001',present:true}));
 await assertSucceeds(admin.doc(teacherSubject).update({active:false}));
 await assertFails(teacher.doc('schools/300160001/marks/final:s1:math').set({studentId:'s1',subjectId:'math',class:'1',term:'final',theory:30,practical:10}));
 // Exercise the actual Attendance Excel 10-row transaction against the Firestore Emulator Rules.
 const excelSchool='300160004',excelUid='attendanceExcelAdmin',excelDate='2026-11-25';
 await env.withSecurityRulesDisabled(async ctx=>{
  const db=ctx.firestore();
  await db.doc('schools/'+excelSchool).set({id:excelSchool,name:'Synthetic Excel Import',active:true});
  await db.doc('schools/'+excelSchool+'/members/'+excelUid).set({uid:excelUid,schoolId:excelSchool,role:'school_admin',active:true});
  for(let i=0;i<10;i++){
   const studentId='excel_student_'+i;
   await db.doc('schools/'+excelSchool+'/students/'+studentId).set({id:studentId,schoolId:excelSchool,class:'1',active:true});
   await db.doc('schools/'+excelSchool+'/attendance/'+excelDate+'_'+studentId).set({schoolId:excelSchool,date:excelDate,class:'1',studentId,present:false});
  }
 });
 const excelDb=env.authenticatedContext(excelUid).firestore();
 const excelEntries=Array.from({length:10},(_,i)=>({date:excelDate,class:'1',studentId:'excel_student_'+i,expectedPresent:false,present:true}));
 const excelResult=await saveDailyAttendanceExcelImport({
  db:excelDb,api:firestoreApi,actor:{uid:excelUid,role:'school_admin',active:true,schoolId:excelSchool},
  schoolId:excelSchool,preview:{schoolId:excelSchool,classId:'1',date:excelDate,entries:excelEntries}
 });
 assert.equal(excelResult.saved,10);
 assert.equal(excelResult.changed,10);
 for(let i=0;i<10;i++){
  const saved=await excelDb.doc('schools/'+excelSchool+'/attendance/'+excelDate+'_excel_student_'+i).get();
  assert.equal(saved.data().present,true,'10-row Excel transaction must update every existing attendance row');
 }
 console.log('PASS actual Firestore Emulator: 10-row Attendance Excel import across two 5-row compare-and-swap transactions under canonical Rules; all rows updated without access-budget denial');
 // The active canonical Rules remain unchanged; the separately approved
 // maintenance candidate is checked by test-delete-write-freeze-rules.mjs.
 console.log('V47 cross-school emulator access tests passed');
}finally{await env.cleanup();}
