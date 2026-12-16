import {readFile} from 'node:fs/promises';
import {initializeTestEnvironment, assertFails as firebaseAssertFails, assertSucceeds as firebaseAssertSucceeds} from '@firebase/rules-unit-testing';
import {doc, getDoc, setDoc, updateDoc, deleteDoc, collection, query, where, orderBy, limit, getDocs, serverTimestamp, writeBatch} from 'firebase/firestore';

// Include the originating test line on failure; Firestore permission-denied logs alone are ambiguous.
let assertionNumber=0;
async function checkedAssertion(assertion,operation,expected){
 const number=++assertionNumber;
 const callsite=new Error().stack?.split('\n')[2]?.trim()||'unknown callsite';
 try{return await assertion(operation)}
 catch(error){
  console.error('V47 EMULATOR ASSERTION FAILED #'+number+' expected='+expected+' at '+callsite);
  console.error('Cause: '+(error?.message||String(error)));
  throw error;
 }
}
const assertFails=operation=>checkedAssertion(firebaseAssertFails,operation,'DENIED');
const assertSucceeds=operation=>checkedAssertion(firebaseAssertSucceeds,operation,'ALLOWED');

const env=await initializeTestEnvironment({
  projectId:'smss-v47-isolation-test',
  firestore:{rules:await readFile('v47/firestore.rules','utf8'),host:'127.0.0.1',port:8080}
});
const db=uid=>env.authenticatedContext(uid).firestore();
const schoolDoc=(uid,sid,collection,id)=>doc(db(uid),'schools',sid,collection,id);
try {
  await env.withSecurityRulesDisabled(async ctx=>{
    const root=ctx.firestore();
    for(const sid of ['300160001','300160002']){
      await setDoc(doc(root,'schools',sid),{id:sid,name:'School '+sid,active:true});
      await setDoc(doc(root,'schools',sid,'students','student-1'),{name:'Student One',class:'9',schoolId:sid});
    }
    for(const [sid,uid,role] of [
      ['300160001','admin-a','school_admin'],['300160001','admin-a2','school_admin'],['300160002','admin-b','school_admin'],
      ['300160001','viewer-a','viewer'],['300160001','teacher-a','teacher']
    ]) await setDoc(doc(root,'schools',sid,'members',uid),{uid,schoolId:sid,role,active:true});
    await setDoc(doc(root,'schools','300160001','subjects','math'),{schoolId:'300160001',class:'9',name:'Mathematics',active:true});
    await setDoc(doc(root,'schools','300160001','subject_assignments','student-2:math'),{schoolId:'300160001',studentId:'student-2',subjectId:'math',class:'9'});
    await setDoc(doc(root,'v47_super_admins','super-a'),{active:true});
    await setDoc(doc(root,'v47_super_admins','disabled-super'),{active:false});
    await setDoc(doc(root,'schools','300160099'),{id:'300160099',name:'Disabled School',active:false});
    await setDoc(doc(root,'schools','300160099','members','disabled-school-admin'),{uid:'disabled-school-admin',schoolId:'300160099',role:'school_admin',active:true});
    await setDoc(doc(root,'schools','300160099','students','student-1'),{name:'Inactive School Student',class:'9',schoolId:'300160099'});
    await setDoc(doc(root,'schools','300160001','members','inactive-viewer'),{uid:'inactive-viewer',schoolId:'300160001',role:'viewer',active:false});
  });
  // Super Admin may inspect schools but must not write school attendance.
  const adminAttendance={schoolId:'300160001',studentId:'student-1',class:'9',date:'2026-11-20',present:true};
  await assertFails(setDoc(schoolDoc('super-a','300160001','attendance','2026-11-20_student-1'),adminAttendance));
  await assertSucceeds(setDoc(schoolDoc('admin-a','300160001','attendance','2026-11-20_student-1'),adminAttendance));
  await assertFails(updateDoc(schoolDoc('teacher-a','300160001','attendance','2026-11-20_student-1'),{present:false}));
  await assertFails(updateDoc(schoolDoc('super-a','300160001','attendance','2026-11-20_student-1'),{present:false}));
  await assertSucceeds(updateDoc(schoolDoc('admin-a','300160001','attendance','2026-11-20_student-1'),{present:false}));
  // A previously saved row must not remain editable after a student is
  // withdrawn or transferred, although historical reads are still allowed.
  const adminAttendanceRef=schoolDoc('admin-a','300160001','attendance','2026-11-20_student-1');
  await env.withSecurityRulesDisabled(async ctx=>
    updateDoc(doc(ctx.firestore(),'schools','300160001','students','student-1'),{active:false})
  );
  await assertFails(updateDoc(adminAttendanceRef,{present:true}));
  await assertFails(setDoc(schoolDoc('admin-a','300160001','attendance','2026-11-23_student-1'),{...adminAttendance,date:'2026-11-23'}));
  await assertSucceeds(getDoc(adminAttendanceRef));
  await env.withSecurityRulesDisabled(async ctx=>
    updateDoc(doc(ctx.firestore(),'schools','300160001','students','student-1'),{active:true,class:'8'})
  );
  await assertFails(updateDoc(adminAttendanceRef,{present:true}));
  await env.withSecurityRulesDisabled(async ctx=>
    updateDoc(doc(ctx.firestore(),'schools','300160001','students','student-1'),{class:'9'})
  );
  await assertSucceeds(updateDoc(adminAttendanceRef,{present:true}),
    'Restored active enrollment may edit attendance');
  const valid={name:'Student Two',class:'9',schoolId:'300160001'};
  await assertSucceeds(getDoc(schoolDoc('admin-a','300160001','students','student-1')));
  await assertFails(getDoc(schoolDoc('admin-a','300160002','students','student-1')));
  await assertFails(getDoc(schoolDoc('viewer-a','300160002','students','student-1')));
  await assertFails(getDoc(schoolDoc('teacher-a','300160002','students','student-1')));
  await assertFails(getDoc(schoolDoc('admin-b','300160001','students','student-1')));
  await assertSucceeds(getDoc(schoolDoc('teacher-a','300160001','students','student-1')));
  await assertSucceeds(getDoc(schoolDoc('viewer-a','300160001','students','student-1')));
  // V46/IEMIS import schema: only authorized school admins may create extended records.
  const imported={schoolId:'300160001',name:'Imported Student',class:'ECD',
    studentIemisId:'0000123',admissionNo:'ADM-123',fatherName:'Parent',
    permanentAddress:'Kathmandu',sourceYear:'2083'};
  await assertSucceeds(setDoc(schoolDoc('admin-a','300160001','students','import-schema-1'),imported));
  await assertFails(setDoc(schoolDoc('viewer-a','300160001','students','import-schema-viewer'),imported));
  await assertFails(setDoc(schoolDoc('teacher-a','300160001','students','import-schema-teacher'),imported));
  await assertFails(setDoc(schoolDoc('admin-b','300160001','students','import-schema-cross'),imported));
  await assertFails(setDoc(schoolDoc('admin-a','300160001','students','import-schema-invalid'),{...imported,unknownField:'no'}));
  await assertFails(setDoc(schoolDoc('admin-a','300160001','students','import-schema-invalid-type'),{...imported,admissionNo:42}));
  await assertFails(setDoc(schoolDoc('admin-a','300160001','students','import-schema-invalid-scope'),{...imported,schoolId:'300160002'}));
  await assertFails(deleteDoc(schoolDoc('admin-a','300160001','students','import-schema-1')));
  await assertFails(setDoc(schoolDoc('viewer-a','300160001','students','student-2'),valid));
  await assertFails(setDoc(schoolDoc('teacher-a','300160001','students','student-2'),valid));
  await assertSucceeds(setDoc(schoolDoc('admin-a','300160001','students','student-2'),valid));
  await assertSucceeds(setDoc(schoolDoc('admin-a','300160001','students','s'.repeat(128)),valid));
  await assertFails(setDoc(schoolDoc('admin-a','300160001','students','s'.repeat(129)),valid));
  await assertFails(setDoc(schoolDoc('admin-a','300160001','students','student-3'),{...valid,schoolId:'300160002'}));
  await assertFails(setDoc(schoolDoc('admin-a','300160001','students','student-missing-scope'),{name:'Student Missing',class:'9'}));
  await assertFails(setDoc(schoolDoc('admin-a','300160001','students','student-4'),{name:'X',class:'9',schoolId:'300160001'}));
  await assertFails(updateDoc(schoolDoc('admin-a','300160001','students','student-2'),{schoolId:'300160002'}));
  await assertFails(deleteDoc(schoolDoc('admin-a','300160001','students','student-2')));
  await assertFails(setDoc(schoolDoc('viewer-a','300160001','marks','mark-1'),{schoolId:'300160001',score:20}));
  await assertFails(setDoc(schoolDoc('teacher-a','300160001','marks','mark-1'),{schoolId:'300160001',score:20}));
  // Subject assignment creation must reject malformed IDs, types and unrecognized fields.
  // Use a genuinely NEW document. An existing assignment denies updates
  // regardless of payload, which would make all negative cases false positives.
  const validSubjectAssignment={schoolId:'300160001',studentId:'student-1',subjectId:'math',class:'9'};
  for(const [id,patch] of [
    ['student-1:math:extra',{}],
    ['student-1:math',{active:'yes'}],
    ['student-1:math',{class:'99'}],
    ['student-1:math',{studentId:'student/2'}],
    ['student-1:math',{subjectId:'math/extra'}],
    ['student-1:math',{untrusted:true}],
    ['student-1:math',{schoolId:'300160002'}],
    ['student-1:math',{active:null}]
  ]){
    await assertFails(setDoc(schoolDoc('admin-a','300160001','subject_assignments',id),{...validSubjectAssignment,...patch}));
  }
  await assertSucceeds(setDoc(schoolDoc('admin-a','300160001','subject_assignments','student-1:math'),validSubjectAssignment));
  const adminRawMark={schoolId:'300160001',studentId:'student-2',subjectId:'math',class:'9',term:'1st',theory:20,practical:10};
  await assertFails(setDoc(schoolDoc('admin-a','300160001','marks','1st:student-2:math'),adminRawMark));

  // Regression: raw mark rules must reject inactive, mismatched or foreign assignments.
  await env.withSecurityRulesDisabled(async ctx=>{
    await updateDoc(doc(ctx.firestore(),'schools','300160001','subject_assignments','student-2:math'),{active:false});
  });
  await assertFails(setDoc(schoolDoc('admin-a','300160001','marks','monthly:student-2:math'),{...adminRawMark,term:'monthly'}));
  await env.withSecurityRulesDisabled(async ctx=>{
    await updateDoc(doc(ctx.firestore(),'schools','300160001','subject_assignments','student-2:math'),{active:true,studentId:'student-1'});
  });
  await assertFails(setDoc(schoolDoc('admin-a','300160001','marks','monthly:student-2:math'),{...adminRawMark,term:'monthly'}));
  await env.withSecurityRulesDisabled(async ctx=>{
    await updateDoc(doc(ctx.firestore(),'schools','300160001','subject_assignments','student-2:math'),{studentId:'student-2',subjectId:'science'});
  });
  await assertFails(setDoc(schoolDoc('admin-a','300160001','marks','monthly:student-2:math'),{...adminRawMark,term:'monthly'}));
  await env.withSecurityRulesDisabled(async ctx=>{
    await updateDoc(doc(ctx.firestore(),'schools','300160001','subject_assignments','student-2:math'),{subjectId:'math',schoolId:'300160002'});
  });
  await assertFails(setDoc(schoolDoc('admin-a','300160001','marks','monthly:student-2:math'),{...adminRawMark,term:'monthly'}));
  await env.withSecurityRulesDisabled(async ctx=>{
    await updateDoc(doc(ctx.firestore(),'schools','300160001','subject_assignments','student-2:math'),{schoolId:'300160001'});
  });
  await assertFails(setDoc(schoolDoc('admin-a','300160001','marks','monthly:student-2:math'),{...adminRawMark,term:'monthly'}));

  // Computer component rules must also reject inactive subject/assignment.
  await env.withSecurityRulesDisabled(async ctx=>{
    const root=ctx.firestore();
    await setDoc(doc(root,'schools','300160001','subjects','computer'),{schoolId:'300160001',class:'9',name:'Computer',active:true});
    await setDoc(doc(root,'schools','300160001','subject_assignments','student-2:computer'),{schoolId:'300160001',studentId:'student-2',subjectId:'computer',class:'9',active:true});
  });
  const computerMark={schoolId:'300160001',studentId:'student-2',subjectId:'computer',class:'9',term:'weekly',scores:{component_a:4,component_b:36,component_c:10}};
  const computerRef=schoolDoc('admin-a','300160001','component_marks','weekly:student-2:computer');
  await env.withSecurityRulesDisabled(async ctx=>updateDoc(doc(ctx.firestore(),'schools','300160001','subjects','computer'),{active:false}));
  await assertFails(setDoc(computerRef,computerMark));
  await env.withSecurityRulesDisabled(async ctx=>{
    const root=ctx.firestore();
    await updateDoc(doc(root,'schools','300160001','subjects','computer'),{active:true});
    await updateDoc(doc(root,'schools','300160001','subject_assignments','student-2:computer'),{active:false});
  });
  await assertFails(setDoc(computerRef,computerMark));
  await env.withSecurityRulesDisabled(async ctx=>updateDoc(doc(ctx.firestore(),'schools','300160001','subject_assignments','student-2:computer'),{active:true}));
  await assertFails(setDoc(computerRef,computerMark));
  // Boundary and authorization checks for the Computer 4/36/10 scheme.
  await assertFails(setDoc(schoolDoc('viewer-a','300160001','component_marks','3rd:student-2:computer'),{...computerMark,term:'3rd'}));
  await assertFails(setDoc(schoolDoc('admin-a','300160002','component_marks','3rd:student-2:computer'),{...computerMark,term:'3rd',schoolId:'300160002'}));
  for(const [field,value] of [['component_a',5],['component_b',37],['component_c',11],['component_a',-1],['component_b',-1],['component_c',-1]]){
    const scores={...computerMark.scores,[field]:value};
    await assertFails(setDoc(schoolDoc('admin-a','300160001','component_marks','3rd:student-2:computer'),{...computerMark,term:'3rd',scores}));
  }
  // Seed an existing component mark with rules bypassed: update/delete denials
  // must be tested against a real document, not a missing-document error.
  await env.withSecurityRulesDisabled(async ctx=>{
    await setDoc(doc(ctx.firestore(),'schools','300160001','component_marks','weekly:student-2:computer'),computerMark);
  });
  await assertSucceeds(getDoc(computerRef));
  await assertSucceeds(getDoc(schoolDoc('viewer-a','300160001','component_marks','weekly:student-2:computer')));
  await assertFails(getDoc(schoolDoc('admin-b','300160001','component_marks','weekly:student-2:computer')));
  await assertFails(getDoc(schoolDoc('outsider','300160001','component_marks','weekly:student-2:computer')));
  await assertFails(updateDoc(computerRef,{scores:{component_a:0,component_b:0,component_c:0}}));
  await assertFails(deleteDoc(computerRef));
  // Computer must not bypass 4/36/10 validation through the two-field raw marks collection.
  const computerRaw={schoolId:'300160001',studentId:'student-2',subjectId:'computer',class:'9',term:'2nd',theory:20,practical:10};
  await assertFails(setDoc(schoolDoc('admin-a','300160001','marks','2nd:student-2:computer'),computerRaw));
  await assertFails(setDoc(schoolDoc('teacher-a','300160001','marks','2nd:student-2:computer'),computerRaw));
  // The three-component schema must never be accepted for a non-Computer subject.
  const mathComponent={...computerMark,subjectId:'math',term:'monthly'};
  await assertFails(setDoc(schoolDoc('admin-a','300160001','component_marks','monthly:student-2:math'),mathComponent));
  await assertFails(setDoc(schoolDoc('admin-a','300160001','marks','missing-scope'),{score:20}));
  await assertFails(setDoc(schoolDoc('admin-a','300160001','marks','wrong-scope'),{schoolId:'300160002',score:20}));
  // An existing legacy raw mark must remain immutable for every client role.
  await env.withSecurityRulesDisabled(async ctx=>{
    await setDoc(doc(ctx.firestore(),'schools','300160001','marks','1st:student-2:math'),adminRawMark);
  });
  await assertSucceeds(getDoc(schoolDoc('viewer-a','300160001','marks','1st:student-2:math')));
  await assertFails(getDoc(schoolDoc('admin-b','300160001','marks','1st:student-2:math')));
  await assertFails(getDoc(schoolDoc('outsider','300160001','marks','1st:student-2:math')));
  await assertFails(updateDoc(schoolDoc('admin-a','300160001','marks','1st:student-2:math'),{schoolId:'300160002'}));
  await assertFails(updateDoc(schoolDoc('admin-a','300160001','marks','1st:student-2:math'),{studentId:'student-2'}));
  await assertFails(updateDoc(schoolDoc('admin-a','300160001','marks','1st:student-2:math'),{studentId:'student-1'}));
  await assertFails(updateDoc(schoolDoc('admin-a','300160001','marks','1st:student-2:math'),{theory:101}));
  await assertFails(updateDoc(schoolDoc('admin-a','300160001','marks','1st:student-2:math'),{theory:25}));
  await assertFails(setDoc(schoolDoc('admin-a','300160001','marks','final:student-2:math'),{...adminRawMark,term:'final',theory:-1}));
  await assertFails(setDoc(schoolDoc('admin-a','300160001','marks','2nd:student-2:math'),{...adminRawMark,term:'2nd',extra:'forbidden'}));
  await assertFails(setDoc(schoolDoc('admin-a','300160001','marks','wrong-id'),adminRawMark));
  await assertFails(setDoc(schoolDoc('viewer-a','300160001','attendance','day-1'),{schoolId:'300160001'}));
  await assertSucceeds(setDoc(schoolDoc('admin-a','300160001','attendance','2083-08-01_student-2'),{schoolId:'300160001',studentId:'student-2',class:'9',date:'2083-08-01',present:true}));
  await assertFails(setDoc(schoolDoc('admin-a','300160001','attendance','day-2'),{date:'2083-08-01'}));
  // Admin attendance creation must verify the student's school and class,
  // not merely a correctly formatted attendance document ID.
  await assertFails(setDoc(schoolDoc('admin-a','300160001','attendance','2083-08-02_missing-student'),{schoolId:'300160001',studentId:'missing-student',class:'9',date:'2083-08-02',present:true}));
  await assertFails(setDoc(schoolDoc('admin-a','300160001','attendance','2083-08-02_student-2'),{schoolId:'300160001',studentId:'student-2',class:'8',date:'2083-08-02',present:true}));
  await assertFails(setDoc(schoolDoc('admin-a','300160001','attendance','2083-08-02_student-2'),{schoolId:'300160002',studentId:'student-2',class:'9',date:'2083-08-02',present:true}));
  await assertFails(setDoc(schoolDoc('admin-b','300160001','attendance','2083-08-02_student-2'),{schoolId:'300160001',studentId:'student-2',class:'9',date:'2083-08-02',present:true}));
  await assertFails(setDoc(schoolDoc('super-a','300160001','attendance','2083-08-02_student-2'),{schoolId:'300160001',studentId:'student-2',class:'9',date:'2083-08-02',present:true}));
  await assertFails(updateDoc(schoolDoc('admin-a','300160001','attendance','2083-08-01_student-2'),{schoolId:'300160002'}));
  // Existing attendance may only change the present flag, not its identity.
  await assertSucceeds(updateDoc(schoolDoc('admin-a','300160001','attendance','2083-08-01_student-2'),{present:false}));
  await assertFails(updateDoc(schoolDoc('viewer-a','300160001','attendance','2083-08-01_student-2'),{present:true}));
  await assertFails(updateDoc(schoolDoc('admin-a','300160001','attendance','2083-08-01_student-2'),{class:'8'}));
  await assertFails(updateDoc(schoolDoc('admin-a','300160001','attendance','2083-08-01_student-2'),{studentId:'student-1'}));
  await assertFails(updateDoc(schoolDoc('admin-a','300160001','attendance','2083-08-01_student-2'),{date:'2083-08-02'}));
  await assertFails(updateDoc(schoolDoc('admin-a','300160001','attendance','2083-08-01_student-2'),{present:'absent'}));
  await assertFails(deleteDoc(schoolDoc('admin-a','300160001','attendance','2083-08-01_student-2')));
  await assertFails(setDoc(schoolDoc('viewer-a','300160001','staff','staff-1'),{schoolId:'300160001'}));
  await assertSucceeds(setDoc(schoolDoc('admin-a','300160001','staff','staff-1'),{schoolId:'300160001'}));
  await assertFails(setDoc(schoolDoc('admin-a','300160001','staff','missing-scope'),{name:'Missing scope'}));
  await assertFails(setDoc(schoolDoc('admin-a','300160001','staff','wrong-scope'),{schoolId:'300160002'}));
  await assertFails(updateDoc(schoolDoc('admin-a','300160001','staff','staff-1'),{schoolId:'300160002'}));
  await assertFails(deleteDoc(schoolDoc('admin-a','300160001','staff','staff-1')));
  await assertFails(setDoc(schoolDoc('admin-a','300160002','students','student-3'),{...valid,schoolId:'300160002'}));
  await assertFails(setDoc(schoolDoc('admin-a','300160001','members','new-admin'),{uid:'new-admin',schoolId:'300160001',role:'school_admin',active:true}));
  await assertFails(setDoc(schoolDoc('admin-a','300160001','members','admin-a'),{uid:'admin-a',schoolId:'300160001',role:'school_admin',active:true}));
  await assertSucceeds(setDoc(schoolDoc('admin-a','300160001','members','new-viewer'),{uid:'new-viewer',schoolId:'300160001',role:'viewer',active:false}));
  await assertFails(updateDoc(schoolDoc('admin-a','300160001','members','new-viewer'),{role:'school_admin'}));
  await assertSucceeds(updateDoc(schoolDoc('admin-a','300160001','members','new-viewer'),{active:true}));
  await assertSucceeds(getDoc(schoolDoc('new-viewer','300160001','students','student-1')));
  await assertFails(setDoc(schoolDoc('new-viewer','300160001','students','new-viewer-write'),valid));
  await assertFails(updateDoc(schoolDoc('admin-a','300160001','members','new-viewer'),{schoolId:'300160002'}));
  await assertFails(updateDoc(schoolDoc('admin-a','300160001','members','new-viewer'),{uid:'admin-a'}));
  await assertFails(deleteDoc(schoolDoc('admin-a','300160001','members','new-viewer')));
  await assertFails(setDoc(schoolDoc('admin-a','300160002','members','forged-b'),{uid:'forged-b',schoolId:'300160002',role:'viewer',active:false}));
  await assertFails(setDoc(schoolDoc('viewer-a','300160001','members','forged'),{uid:'forged',schoolId:'300160001',role:'viewer',active:false}));
  await assertFails(setDoc(schoolDoc('admin-a','300160001','exams','1st'),{schoolId:'300160001',term:'final'}));
  await assertFails(setDoc(schoolDoc('super-a','300160001','exams','monthly'),{schoolId:'300160001',term:'monthly'}));
  await assertSucceeds(setDoc(schoolDoc('admin-a','300160001','exams','1st'),{schoolId:'300160001',term:'1st'}));

  // All six V47 exam terms must be writable by this school only.
  for(const term of ['weekly','monthly','2nd','3rd','final']){
    await assertSucceeds(setDoc(schoolDoc('admin-a','300160001','exams',term),{schoolId:'300160001',term}));
    await assertFails(setDoc(schoolDoc('viewer-a','300160001','exams',term),{schoolId:'300160001',term}));
    await assertFails(setDoc(schoolDoc('admin-a','300160002','exams',term),{schoolId:'300160002',term}));
  }
  await assertFails(setDoc(schoolDoc('admin-a','300160001','exams','midterm'),{schoolId:'300160001',term:'midterm'}));
  // Custom terms require a school-admin-created immutable document with server timestamps and actor identity.
  const customTermId='custom_123456789abc';
  const customLabel='unit test';
  const customTerm={schoolId:'300160001',term:customTermId,label:'Unit Test',normalizedLabel:customLabel,labelKey:customLabel,order:5,kind:'custom',active:true,schemaVersion:1,createdAt:serverTimestamp(),createdBy:'admin-a',updatedAt:serverTimestamp(),updatedBy:'admin-a'};
  const customIndex={schoolId:'300160001',labelKey:customLabel,normalizedLabel:customLabel,termId:customTermId,createdAt:serverTimestamp(),createdBy:'admin-a'};
  const customTermRef=schoolDoc('admin-a','300160001','exams',customTermId);
  const customIndexRef=schoolDoc('admin-a','300160001','exam_term_labels',customLabel);
  const customBatch=writeBatch(db('admin-a'));customBatch.set(customTermRef,customTerm);customBatch.set(customIndexRef,customIndex);
  await assertSucceeds(customBatch.commit());
  await assertSucceeds(getDoc(customTermRef));
  await assertSucceeds(getDoc(customIndexRef));
  const duplicateBatch=writeBatch(db('admin-a'));
  duplicateBatch.set(schoolDoc('admin-a','300160001','exams','custom_abcdefghijkl'),{...customTerm,term:'custom_abcdefghijkl',createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
  duplicateBatch.set(customIndexRef,{...customIndex,termId:'custom_abcdefghijkl',createdAt:serverTimestamp()});
  await assertFails(duplicateBatch.commit());
  const viewerBatch=writeBatch(db('viewer-a'));
  viewerBatch.set(schoolDoc('viewer-a','300160001','exams','custom_abcdefghijkl'),{...customTerm,term:'custom_abcdefghijkl'});
  viewerBatch.set(schoolDoc('viewer-a','300160001','exam_term_labels','another label'),{...customIndex,labelKey:'another label',normalizedLabel:'another label',termId:'custom_abcdefghijkl'});
  await assertFails(viewerBatch.commit());
  const teacherBatch=writeBatch(db('teacher-a'));
  teacherBatch.set(schoolDoc('teacher-a','300160001','exams','custom_abcdefghijkm'),{...customTerm,term:'custom_abcdefghijkm'});
  teacherBatch.set(schoolDoc('teacher-a','300160001','exam_term_labels','teacher label'),{...customIndex,labelKey:'teacher label',normalizedLabel:'teacher label',termId:'custom_abcdefghijkm'});
  await assertFails(teacherBatch.commit());
  const foreignBatch=writeBatch(db('admin-b'));
  foreignBatch.set(schoolDoc('admin-b','300160001','exams','custom_abcdefghijkl'),{...customTerm,term:'custom_abcdefghijkl',createdBy:'admin-b',updatedBy:'admin-b'});
  foreignBatch.set(schoolDoc('admin-b','300160001','exam_term_labels','foreign label'),{...customIndex,labelKey:'foreign label',normalizedLabel:'foreign label',termId:'custom_abcdefghijkl',createdBy:'admin-b'});
  await assertFails(foreignBatch.commit());
  await assertFails(setDoc(schoolDoc('admin-a','300160001','exams','custom_SHORT'),{...customTerm,term:'custom_SHORT'}));
  // Rename moves the normalized label index and updates the stable term in one atomic batch.
  const newLabelRef=schoolDoc('admin-a','300160001','exam_term_labels','midterm assessment');
  const renameBatch=writeBatch(db('admin-a2'));
  renameBatch.set(newLabelRef,{schoolId:'300160001',labelKey:'midterm assessment',normalizedLabel:'midterm assessment',termId:customTermId,createdAt:serverTimestamp(),createdBy:'admin-a'});
  renameBatch.delete(customIndexRef);
  renameBatch.update(customTermRef,{label:'Midterm Assessment',normalizedLabel:'midterm assessment',labelKey:'midterm assessment',order:2,updatedAt:serverTimestamp(),updatedBy:'admin-a2'});
  await assertSucceeds(renameBatch.commit());
  const renamedTerm=(await getDoc(customTermRef)).data();
  if(renamedTerm.label!=='Midterm Assessment'||renamedTerm.term!==customTermId||renamedTerm.order!==2)throw Error('Atomic custom term rename did not preserve stable ID');
  const renamedIndex=(await getDoc(newLabelRef)).data();
  if(renamedIndex.createdBy!=='admin-a'||renamedTerm.createdBy!=='admin-a'||renamedTerm.updatedBy!=='admin-a2')throw Error('Rename must preserve original creator and record the editing Admin');
  await assertFails(updateDoc(customTermRef,{label:'Changed'}));
  await assertSucceeds(updateDoc(customTermRef,{order:1,updatedAt:serverTimestamp(),updatedBy:'admin-a'}));
  await assertFails(updateDoc(customTermRef,{active:false,updatedAt:serverTimestamp(),updatedBy:'admin-a'}));
  await assertFails(updateDoc(customTermRef,{order:3,updatedAt:serverTimestamp(),updatedBy:'teacher-a'}));
  await assertFails(updateDoc(customTermRef,{order:3,updatedAt:serverTimestamp(),updatedBy:'viewer-a'}));
  await assertFails(deleteDoc(customTermRef));
  await assertFails(updateDoc(newLabelRef,{termId:'custom_abcdefghijkl'}));
  await assertFails(deleteDoc(newLabelRef));

  await assertFails(deleteDoc(schoolDoc('admin-a','300160001','exams','1st')));
  await assertSucceeds(getDoc(schoolDoc('super-a','300160002','students','student-1')));
  await assertFails(getDoc(schoolDoc('outsider','300160001','members','admin-a')));
  await assertFails(setDoc(doc(db('outsider'),'v47_super_admins','outsider'),{active:true}));
  await assertFails(getDoc(doc(db('super-a'),'v47_super_admins','super-a')));
  await assertFails(getDoc(schoolDoc('outsider','300160001','students','student-1')));
  await assertFails(getDoc(schoolDoc('inactive-viewer','300160001','students','student-1')));
  await assertFails(getDoc(schoolDoc('disabled-school-admin','300160099','students','student-1')));
  await assertFails(getDoc(schoolDoc('disabled-super','300160001','students','student-1')));
  await assertFails(setDoc(schoolDoc('inactive-viewer','300160001','students','inactive-write'),valid));
  await assertFails(setDoc(schoolDoc('disabled-school-admin','300160099','students','disabled-write'),{...valid,schoolId:'300160099'}));
  await assertFails(setDoc(schoolDoc('disabled-super','300160001','students','disabled-super-write'),valid));
  await assertFails(setDoc(doc(db('admin-a'),'schools','school-new'),{id:'school-new',name:'New School',active:false}));
  await assertFails(setDoc(doc(db('super-a'),'schools','300160004'),{id:'300160004',iemisCode:'300160004',name:'New School',active:true}));
  await assertFails(setDoc(doc(db('super-a'),'schools','300160005'),{id:'300160005',iemisCode:'300160006',name:'New School',active:false}));
  await assertFails(setDoc(doc(db('super-a'),'schools','school-new'),{id:'school-new',iemisCode:'school-new',name:'New School',active:false}));
  await assertFails(setDoc(doc(db('super-a'),'schools','300160007'),{id:'300160007',name:'New School',active:false}));
  await assertFails(setDoc(doc(db('super-a'),'schools','300160008'),{id:'300160008',iemisCode:'300160008',name:'New School',active:false,unknown:'x'}));
  await assertSucceeds(setDoc(doc(db('super-a'),'schools','300160003'),{id:'300160003',iemisCode:'300160003',name:'New School',active:false}));
  await assertFails(deleteDoc(doc(db('super-a'),'schools','300160003')));
  await assertFails(updateDoc(doc(db('admin-a'),'schools','300160001'),{active:false}));
  await assertFails(setDoc(schoolDoc('admin-a','300160001','students','student-unknown-class'),{...valid,class:'99'}));
  await assertFails(setDoc(schoolDoc('admin-a','300160001','students','student-bad-roll'),{...valid,rollNo:100}));
  await assertFails(setDoc(schoolDoc('admin-a','300160001','students','student-extra-field'),{...valid,secret:'x'}));
  const teacherAssignment={schoolId:'300160001',uid:'teacher-a',classId:'9',subjectId:'math',active:false};
  await assertFails(setDoc(schoolDoc('teacher-a','300160001','teacher_assignments','300160001:teacher-a:9:math'),teacherAssignment));
  await assertFails(setDoc(schoolDoc('viewer-a','300160001','teacher_assignments','300160001:teacher-a:9:math'),teacherAssignment));
  await assertFails(setDoc(schoolDoc('admin-b','300160001','teacher_assignments','300160001:teacher-a:9:math'),teacherAssignment));
  await assertFails(setDoc(schoolDoc('admin-a','300160001','teacher_assignments','300160001:teacher-a:9:math'),{...teacherAssignment,schoolId:'300160002'}));
  await assertFails(setDoc(schoolDoc('admin-a','300160001','teacher_assignments','300160001:teacher-a:9:math'),{...teacherAssignment,active:true}));
  await assertFails(setDoc(schoolDoc('admin-a','300160001','teacher_assignments','forged-id'),teacherAssignment));
  // A forged member record at the correct document path must not authorize
  // assignment creation. Restore the real member after each denied attempt.
  for(const patch of [{uid:'other-teacher'},{schoolId:'300160002'},{role:'viewer'},{active:false}]){
    await env.withSecurityRulesDisabled(async ctx=>updateDoc(doc(ctx.firestore(),'schools','300160001','members','teacher-a'),patch));
    await assertFails(setDoc(schoolDoc('admin-a','300160001','teacher_assignments','300160001:teacher-a:9:math'),teacherAssignment));
    await env.withSecurityRulesDisabled(async ctx=>updateDoc(doc(ctx.firestore(),'schools','300160001','members','teacher-a'),{uid:'teacher-a',schoolId:'300160001',role:'teacher',active:true}));
  }
  // Assignment cannot be created for a missing, wrong-class or inactive subject.
  await assertFails(setDoc(schoolDoc('admin-a','300160001','teacher_assignments','300160001:teacher-a:9:missing'),{...teacherAssignment,subjectId:'missing'}));
  await assertFails(setDoc(schoolDoc('admin-a','300160001','teacher_assignments','300160001:teacher-a:10:math'),{...teacherAssignment,classId:'10'}));
  await env.withSecurityRulesDisabled(async ctx=>updateDoc(doc(ctx.firestore(),'schools','300160001','subjects','math'),{active:false}));
  await assertFails(setDoc(schoolDoc('admin-a','300160001','teacher_assignments','300160001:teacher-a:9:math'),teacherAssignment));
  await env.withSecurityRulesDisabled(async ctx=>updateDoc(doc(ctx.firestore(),'schools','300160001','subjects','math'),{active:true}));
  await assertSucceeds(setDoc(schoolDoc('admin-a','300160001','teacher_assignments','300160001:teacher-a:9:math'),teacherAssignment));
  await assertSucceeds(getDoc(schoolDoc('teacher-a','300160001','teacher_assignments','300160001:teacher-a:9:math')));
  // Attendance is a class duty, not a catalog subject. Provision it without
  // inventing a subject called "attendance"; only the assigned teacher can create.
  const attendanceDuty={...teacherAssignment,subjectId:'attendance'};
  const dutyPath='300160001:teacher-a:9:attendance';
  await assertSucceeds(setDoc(schoolDoc('admin-a','300160001','teacher_assignments',dutyPath),attendanceDuty));
  await assertFails(setDoc(schoolDoc('teacher-a','300160001','attendance','2026-11-21_student-1'),{...adminAttendance,date:'2026-11-21'}));
  await assertSucceeds(updateDoc(schoolDoc('admin-a','300160001','teacher_assignments',dutyPath),{active:true}));
  await assertSucceeds(setDoc(schoolDoc('teacher-a','300160001','attendance','2026-11-21_student-1'),{...adminAttendance,date:'2026-11-21'}));
  await assertFails(setDoc(schoolDoc('viewer-a','300160001','attendance','2026-11-22_student-1'),{...adminAttendance,date:'2026-11-22'}));
  await assertFails(setDoc(schoolDoc('teacher-a','300160002','attendance','2026-11-22_student-1'),{...adminAttendance,date:'2026-11-22',schoolId:'300160002'}));
  await assertSucceeds(updateDoc(schoolDoc('admin-a','300160001','teacher_assignments',dutyPath),{active:false}));
  await assertFails(setDoc(schoolDoc('teacher-a','300160001','attendance','2026-11-22_student-1'),{...adminAttendance,date:'2026-11-22'}));

  // Teacher's assignment selector uses a uid-scoped paginated collection query.
  const ownAssignments=query(collection(db('teacher-a'),'schools','300160001','teacher_assignments'),where('uid','==','teacher-a'),orderBy('__name__'),limit(100));
  await assertSucceeds(getDocs(ownAssignments));
  // A teacher must not enumerate all assignments or impersonate another teacher.
  await assertFails(getDocs(query(collection(db('teacher-a'),'schools','300160001','teacher_assignments'),orderBy('__name__'),limit(100))));
  await assertFails(getDocs(query(collection(db('teacher-a'),'schools','300160001','teacher_assignments'),where('uid','==','other-teacher'),orderBy('__name__'),limit(100))));
  await assertFails(getDocs(query(collection(db('viewer-a'),'schools','300160001','teacher_assignments'),where('uid','==','teacher-a'),orderBy('__name__'),limit(100))));
  await assertFails(getDocs(query(collection(db('teacher-a'),'schools','300160002','teacher_assignments'),where('uid','==','teacher-a'),orderBy('__name__'),limit(100))));

  await assertFails(getDoc(schoolDoc('viewer-a','300160001','teacher_assignments','300160001:teacher-a:9:math')));
  await assertFails(getDoc(schoolDoc('admin-b','300160001','teacher_assignments','300160001:teacher-a:9:math')));
  await assertFails(updateDoc(schoolDoc('teacher-a','300160001','teacher_assignments','300160001:teacher-a:9:math'),{active:true}));
  await assertFails(updateDoc(schoolDoc('admin-a','300160001','teacher_assignments','300160001:teacher-a:9:math'),{uid:'admin-a'}));
  // Activation must also reject a forged member UID or school scope.
  for(const patch of [{uid:'other-teacher'},{schoolId:'300160002'},{role:'viewer'},{active:false}]){
    await env.withSecurityRulesDisabled(async ctx=>updateDoc(doc(ctx.firestore(),'schools','300160001','members','teacher-a'),patch));
    await assertFails(updateDoc(schoolDoc('admin-a','300160001','teacher_assignments','300160001:teacher-a:9:math'),{active:true}));
    await env.withSecurityRulesDisabled(async ctx=>updateDoc(doc(ctx.firestore(),'schools','300160001','members','teacher-a'),{uid:'teacher-a',schoolId:'300160001',role:'teacher',active:true}));
  }
  await env.withSecurityRulesDisabled(async ctx=>updateDoc(doc(ctx.firestore(),'schools','300160001','subjects','math'),{active:false}));
  await assertFails(updateDoc(schoolDoc('admin-a','300160001','teacher_assignments','300160001:teacher-a:9:math'),{active:true}));
  await env.withSecurityRulesDisabled(async ctx=>updateDoc(doc(ctx.firestore(),'schools','300160001','subjects','math'),{active:true}));
  await assertSucceeds(updateDoc(schoolDoc('admin-a','300160001','teacher_assignments','300160001:teacher-a:9:math'),{active:true}));
  await env.withSecurityRulesDisabled(async ctx=>{
    await setDoc(doc(ctx.firestore(),'schools','300160001','subject_assignments','student-1:math'),{schoolId:'300160001',studentId:'student-1',subjectId:'math',class:'9'});
    await setDoc(doc(ctx.firestore(),'schools','300160001','subjects','math'),{schoolId:'300160001',class:'9',name:'Mathematics',active:true});
  });
  const assignedMark={schoolId:'300160001',studentId:'student-1',subjectId:'math',class:'9',term:'1st',theory:20,practical:10};
  await assertFails(setDoc(schoolDoc('teacher-a','300160001','marks','1st:student-1:math'),assignedMark));
  // A forged teacher assignment payload at the correct document path must not grant marks access.
  for(const patch of [{schoolId:'300160002'},{uid:'outsider'},{classId:'8'},{subjectId:'science'},{active:false}]){
    await env.withSecurityRulesDisabled(async ctx=>updateDoc(doc(ctx.firestore(),'schools','300160001','teacher_assignments','300160001:teacher-a:9:math'),patch));
    await assertFails(setDoc(schoolDoc('teacher-a','300160001','marks','3rd:student-1:math'),{...assignedMark,term:'3rd'}));
    await env.withSecurityRulesDisabled(async ctx=>updateDoc(doc(ctx.firestore(),'schools','300160001','teacher_assignments','300160001:teacher-a:9:math'),{...teacherAssignment,active:true}));
  }
  await assertFails(setDoc(schoolDoc('teacher-a','300160001','marks','3rd:student-1:math'),{...assignedMark,term:'3rd'}));
  await assertFails(setDoc(schoolDoc('teacher-a','300160001','marks','2nd:student-1:math'),{...assignedMark,term:'2nd',subjectId:'science'}));
  await assertFails(setDoc(schoolDoc('teacher-a','300160001','marks','2nd:student-1:math'),{...assignedMark,term:'2nd',schoolId:'300160002'}));
  await assertFails(setDoc(schoolDoc('teacher-a','300160001','marks','2nd:student-1:math'),{...assignedMark,term:'2nd',class:'8'}));
  await assertFails(setDoc(schoolDoc('teacher-a','300160001','marks','forged-id'),{...assignedMark,term:'2nd'}));
  await assertFails(updateDoc(schoolDoc('teacher-a','300160001','marks','1st:student-1:math'),{theory:99})); // Raw marks writes remain blocked for teachers
  await assertFails(deleteDoc(schoolDoc('teacher-a','300160001','marks','1st:student-1:math')));
  await assertFails(updateDoc(schoolDoc('admin-a','300160001','subjects','math'),{active:false}));
  await env.withSecurityRulesDisabled(async ctx=>updateDoc(doc(ctx.firestore(),'schools','300160001','subjects','math'),{active:false}));
  await assertFails(setDoc(schoolDoc('teacher-a','300160001','marks','2nd:student-1:math'),{...assignedMark,term:'2nd'}));
  await assertFails(updateDoc(schoolDoc('admin-a','300160001','subjects','math'),{active:true}));
  await env.withSecurityRulesDisabled(async ctx=>updateDoc(doc(ctx.firestore(),'schools','300160001','subjects','math'),{active:true}));
  await assertFails(setDoc(schoolDoc('teacher-a','300160001','marks','2nd:student-1:math'),{...assignedMark,term:'2nd',theory:101}));


  await assertFails(deleteDoc(schoolDoc('admin-a','300160001','teacher_assignments','300160001:teacher-a:9:math')));
  await assertSucceeds(updateDoc(schoolDoc('admin-a','300160001','members','teacher-a'),{active:false}));
  await assertFails(updateDoc(schoolDoc('teacher-a','300160001','attendance','2026-11-18_student-1'),{present:false}));
  await assertSucceeds(updateDoc(schoolDoc('admin-a','300160001','teacher_assignments','300160001:teacher-a:9:math'),{active:false}));
  await assertFails(updateDoc(schoolDoc('admin-a','300160001','teacher_assignments','300160001:teacher-a:9:math'),{active:true}));
  await assertSucceeds(updateDoc(schoolDoc('admin-a','300160001','members','teacher-a'),{active:true}));
  await assertSucceeds(updateDoc(schoolDoc('admin-a','300160001','teacher_assignments','300160001:teacher-a:9:math'),{active:true}));

  const attendanceAssignment={schoolId:'300160001',uid:'teacher-a',classId:'9',subjectId:'attendance',active:false};
  await assertFails(setDoc(schoolDoc('super-a','300160001','teacher_assignments','300160001:teacher-a:9:attendance'),attendanceAssignment));
  await assertSucceeds(setDoc(schoolDoc('admin-a','300160001','teacher_assignments','300160001:teacher-a:9:attendance'),attendanceAssignment));  await assertFails(updateDoc(schoolDoc('super-a','300160001','teacher_assignments','300160001:teacher-a:9:attendance'),{active:true}));

  await assertFails(setDoc(schoolDoc('teacher-a','300160001','attendance','2026-11-18_student-1'),{schoolId:'300160001',studentId:'student-1',class:'9',date:'2026-11-18',present:true}));
  await assertSucceeds(updateDoc(schoolDoc('admin-a','300160001','teacher_assignments','300160001:teacher-a:9:attendance'),{active:true}));
  await assertFails(setDoc(schoolDoc('teacher-a','300160001','attendance','2026-11-18_student-1'),{schoolId:'300160001',studentId:'student-1',class:'9',date:'2026-11-18',present:true,extra:'forbidden'}));
  const teacherAttendance={schoolId:'300160001',studentId:'student-1',class:'9',date:'2026-11-18',present:true};
  await assertSucceeds(setDoc(schoolDoc('teacher-a','300160001','attendance','2026-11-18_student-1'),teacherAttendance));
  await assertSucceeds(updateDoc(schoolDoc('teacher-a','300160001','attendance','2026-11-18_student-1'),{present:false}));
  await assertSucceeds(updateDoc(schoolDoc('teacher-a','300160001','attendance','2026-11-18_student-1'),{present:true}));
  // An active assignment does not authorize correcting withdrawn students.
  await env.withSecurityRulesDisabled(async ctx=>
    updateDoc(doc(ctx.firestore(),'schools','300160001','students','student-1'),{active:false})
  );
  await assertFails(updateDoc(schoolDoc('teacher-a','300160001','attendance','2026-11-18_student-1'),{present:false}));
  await assertFails(setDoc(schoolDoc('teacher-a','300160001','attendance','2026-11-24_student-1'),{...teacherAttendance,date:'2026-11-24'}));
  await env.withSecurityRulesDisabled(async ctx=>
    updateDoc(doc(ctx.firestore(),'schools','300160001','students','student-1'),{active:true})
  );
  await assertSucceeds(updateDoc(schoolDoc('teacher-a','300160001','attendance','2026-11-18_student-1'),{present:false}));
  await assertFails(updateDoc(schoolDoc('teacher-a','300160001','attendance','2026-11-18_student-1'),{studentId:'different'}));
  await assertFails(updateDoc(schoolDoc('teacher-a','300160001','attendance','2026-11-18_student-1'),{class:'8'}));
  await assertFails(updateDoc(schoolDoc('teacher-a','300160001','attendance','2026-11-18_student-1'),{date:'2026-11-19'}));
  await assertFails(updateDoc(schoolDoc('teacher-a','300160001','attendance','2026-11-18_student-1'),{schoolId:'300160002'}));
  await assertFails(updateDoc(schoolDoc('teacher-a','300160001','attendance','2026-11-18_student-1'),{unexpected:'denied'}));
  await assertFails(deleteDoc(schoolDoc('teacher-a','300160001','attendance','2026-11-18_student-1')));
  await assertFails(setDoc(schoolDoc('teacher-a','300160001','attendance','2026-11-19_student-1'),{...teacherAttendance,date:'2026-11-19',class:'8'}));
  await assertFails(setDoc(schoolDoc('teacher-a','300160001','attendance','2026-11-19_student-1'),{...teacherAttendance,date:'2026-11-19',schoolId:'300160002'}));
  await assertFails(setDoc(schoolDoc('teacher-a','300160001','attendance','wrong-id'),{...teacherAttendance,date:'2026-11-19'}));
  await assertFails(setDoc(schoolDoc('viewer-a','300160001','attendance','2026-11-19_student-1'),{...teacherAttendance,date:'2026-11-19'}));
  await assertFails(setDoc(schoolDoc('teacher-a','300160001','attendance','2026-11-19_student-1'),{...teacherAttendance,date:'2026-11-19',present:'yes'}));
  // Forged assignment data at a legitimate path must never authorize attendance.
  for(const patch of [{schoolId:'300160002'},{uid:'outsider'},{classId:'8'},{subjectId:'math'}]){
    await env.withSecurityRulesDisabled(async ctx=>updateDoc(doc(ctx.firestore(),'schools','300160001','teacher_assignments','300160001:teacher-a:9:attendance'),patch));
    await assertFails(setDoc(schoolDoc('teacher-a','300160001','attendance','2026-11-19_student-1'),{...teacherAttendance,date:'2026-11-19'}));
    await env.withSecurityRulesDisabled(async ctx=>updateDoc(doc(ctx.firestore(),'schools','300160001','teacher_assignments','300160001:teacher-a:9:attendance'),{schoolId:'300160001',uid:'teacher-a',classId:'9',subjectId:'attendance',active:true}));
  }
  await assertSucceeds(updateDoc(schoolDoc('admin-a','300160001','teacher_assignments','300160001:teacher-a:9:attendance'),{active:false}));
  await assertFails(updateDoc(schoolDoc('teacher-a','300160001','attendance','2026-11-18_student-1'),{present:false}));
  await assertFails(setDoc(schoolDoc('teacher-a','300160001','attendance','2026-11-19_student-1'),{...teacherAttendance,date:'2026-11-19'}));
  await assertSucceeds(updateDoc(schoolDoc('admin-a','300160001','teacher_assignments','300160001:teacher-a:9:attendance'),{active:true}));
  await assertSucceeds(updateDoc(schoolDoc('admin-a','300160001','members','teacher-a'),{active:false}));
  await assertFails(setDoc(schoolDoc('teacher-a','300160001','attendance','2026-11-20_student-1'),{...teacherAttendance,date:'2026-11-20'}));
  await assertSucceeds(updateDoc(schoolDoc('admin-a','300160001','members','teacher-a'),{active:true}));

  // Immutable subject examination settings: real Firestore Rules emulator checks.
  const settingsPath=(uid,id='9_math_final',sid='300160001')=>schoolDoc(uid,sid,'mark_settings',id);
  const settings={
    id:'9_math_final',schoolId:'300160001',classId:'9',subjectId:'math',
    examId:'final',active:true,components:[{key:'theory',name:'Theory',fullMarks:75},{key:'practical',name:'Practical',fullMarks:25}]
  };
  await assertFails(setDoc(settingsPath('viewer-a'),settings));
  await assertFails(setDoc(settingsPath('teacher-a'),settings));
  await assertFails(setDoc(settingsPath('admin-b'),settings));
  await assertFails(setDoc(settingsPath('admin-a','9_math_final','300160002'),{...settings,schoolId:'300160002'}));
  await assertFails(setDoc(settingsPath('admin-a'),{...settings,schoolId:'300160002'}));
  await assertFails(setDoc(settingsPath('admin-a'),{...settings,examId:'1st'}));
  await assertFails(setDoc(settingsPath('admin-a'),{...settings,components:[{key:'theory',name:'Theory',fullMarks:0}]}));
  await assertFails(setDoc(settingsPath('admin-a'),{...settings,components:[{key:'theory',name:'Theory',fullMarks:50},{key:'theory',name:'Practical',fullMarks:50}]}));
  await assertFails(setDoc(settingsPath('admin-a'),{...settings,components:[]}));
  await assertFails(setDoc(settingsPath('admin-a'),{...settings,components:Array.from({length:7},(_,i)=>({key:'k'+i,name:'Part '+i,fullMarks:10}))}));
  await assertFails(setDoc(settingsPath('admin-a'),{...settings,components:[{key:'theory',name:'Theory',fullMarks:75,extra:'bad'}]}));
  await assertSucceeds(setDoc(settingsPath('admin-a'),settings));
  await assertSucceeds(getDoc(settingsPath('viewer-a')));
  await assertFails(updateDoc(settingsPath('admin-a'),{active:false}));
  await assertFails(deleteDoc(settingsPath('admin-a')));
  await assertFails(setDoc(settingsPath('admin-a'),settings));
  await assertFails(setDoc(settingsPath('admin-a','9_math_1st'),{...settings,id:'9_math_1st',examId:'1st',subjectId:'missing'}));
  await assertSucceeds(setDoc(settingsPath('admin-a','9_math_1st'),{...settings,id:'9_math_1st',examId:'1st'}));
  await assertFails(setDoc(settingsPath('admin-a','9_math_2nd'),{...settings,id:'9_math_2nd',examId:'2nd',classId:'10'}));
  await assertFails(setDoc(settingsPath('admin-a','9_math_3rd'),{...settings,id:'9_math_3rd',examId:'3rd',components:[{key:'x',name:'X',fullMarks:100001}]}));

  // Suspended schools must lose member read/write access immediately.
  await assertSucceeds(updateDoc(doc(db('super-a'),'schools','300160001'),{active:false}));
  await assertFails(getDoc(schoolDoc('admin-a','300160001','students','student-1')));
  await assertFails(getDoc(schoolDoc('viewer-a','300160001','students','student-1')));
  await assertFails(getDoc(schoolDoc('teacher-a','300160001','students','student-1')));
  await assertFails(setDoc(schoolDoc('admin-a','300160001','attendance','2026-11-22_student-1'),{...adminAttendance,date:'2026-11-22'}));
  await assertFails(setDoc(settingsPath('admin-a','9_math_monthly'),{...settings,id:'9_math_monthly',examId:'monthly'}));
  await assertFails(setDoc(schoolDoc('teacher-a','300160001','attendance','2026-11-22_student-1'),{...teacherAttendance,date:'2026-11-22'}));
  // Suspension must also block edits to attendance that existed before
  // suspension, not just creation of new attendance documents.
  await assertFails(updateDoc(schoolDoc('admin-a','300160001','attendance','2026-11-20_student-1'),{present:true}));
  await assertFails(updateDoc(schoolDoc('teacher-a','300160001','attendance','2026-11-18_student-1'),{present:false}));
  // Suspension is scoped to one school; another school's admin remains active.
  await assertSucceeds(getDoc(schoolDoc('admin-b','300160002','students','student-1')));
  await assertFails(getDoc(schoolDoc('admin-a','300160002','students','student-1')));
  await assertFails(updateDoc(doc(db('disabled-super'),'schools','300160001'),{active:true}));
  await assertFails(updateDoc(doc(db('admin-a'),'schools','300160001'),{active:true}));
  await assertFails(setDoc(schoolDoc('admin-a','300160001','students','suspended-new'),{name:'Suspended Student',class:'9',schoolId:'300160001'}));
  // Super Admin retains oversight and may restore the school.
  await assertSucceeds(getDoc(doc(db('super-a'),'schools','300160001')));
  await assertSucceeds(updateDoc(doc(db('super-a'),'schools','300160001'),{active:true}));
  await assertSucceeds(getDoc(schoolDoc('admin-a','300160001','students','student-1')));
  await assertSucceeds(getDoc(schoolDoc('viewer-a','300160001','students','student-1')));

  console.log('V47 emulator isolation and role checks passed');
} finally {await env.cleanup();}
