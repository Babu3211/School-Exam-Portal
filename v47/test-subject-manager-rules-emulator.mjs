// Firestore Emulator: School Admin subject / assessment-setting edit and cascade delete.
// Run: npx firebase-tools emulators:exec --config v47/firebase.v47.json --project v47-subject-manager --only firestore "node v47/test-subject-manager-rules-emulator.mjs"
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
const S='300160009',O='300160008';
const env=await initializeTestEnvironment({projectId:'v47-subject-manager',firestore:{rules:readFileSync(new URL('./firestore.rules',import.meta.url),'utf8'),host:'127.0.0.1',port:Number((process.env.FIRESTORE_EMULATOR_HOST??'127.0.0.1:8081').split(':').pop())}});
const p=x=>'schools/'+S+'/'+x;
const comps=[{key:'count',name:'No. of Learning Achievement',fullMarks:10},{key:'obtained',name:'Obtained Learning Achievement',fullMarks:40}];
try{
 await env.withSecurityRulesDisabled(async ctx=>{
  const db=ctx.firestore();
  await db.doc('schools/'+S).set({id:S,name:'Subject School',iemisCode:S,active:true});
  await db.doc('schools/'+O).set({id:O,name:'Other School',iemisCode:O,active:true});
  for(const [uid,role] of [['admin','school_admin'],['viewer','viewer'],['teacher','teacher']])await db.doc(p('members/'+uid)).set({uid,schoolId:S,role,active:true});
  await db.doc('schools/'+O+'/members/admin').set({uid:'admin',schoolId:O,role:'teacher',active:true});
  for(const id of ['soc','sci'])await db.doc(p('subjects/'+id)).set({schoolId:S,class:'5',name:id==='soc'?'Social':'Science',active:true,creditHour:4});
  await db.doc('schools/'+O+'/subjects/x').set({schoolId:O,class:'5',name:'Other',active:true,creditHour:4});
  for(const [sub,term] of [['soc','1st'],['soc','2nd'],['sci','1st']]){const id='5_'+sub+'_'+term;await db.doc(p('mark_settings/'+id)).set({id,schoolId:S,classId:'5',subjectId:sub,examId:term,active:true,components:comps})}
  await db.doc(p('spark_reviewed_class_saves/5_soc_1st')).set({schoolId:S,classId:'5',subjectId:'soc',examId:'1st',format:'x'});
  await db.doc(p('class_mark_drafts/5_soc_1st')).set({schoolId:S,classId:'5',subjectId:'soc',examId:'1st',format:'x'});
  await db.doc(p('teacher_mark_drafts/teacher/class_drafts/5_soc_1st')).set({schoolId:S,classId:'5',subjectId:'soc',examId:'1st'});
  await db.doc(p('marks/m1')).set({schoolId:S,class:'5',subjectId:'soc',term:'1st',studentId:'a'});
  await db.doc(p('marks/m2')).set({schoolId:S,class:'5',subjectId:'soc',term:'2nd',studentId:'a'});
  await db.doc(p('marks/m3')).set({schoolId:S,class:'5',subjectId:'sci',term:'1st',studentId:'a'});
  await db.doc(p('marks/legacy')).set({schoolId:S,class:'5',subject:'Social',term:'1st',studentId:'a'});
  await db.doc(p('teacher_assignments/'+S+':teacher:5:soc')).set({schoolId:S,uid:'teacher',classId:'5',subjectId:'soc',active:true});
  await db.doc(p('teacher_assignments/'+S+':teacher:5:attendance')).set({schoolId:S,uid:'teacher',classId:'5',subjectId:'attendance',active:true});
 });
 const admin=env.authenticatedContext('admin').firestore(),viewer=env.authenticatedContext('viewer').firestore(),teacher=env.authenticatedContext('teacher').firestore();
 // Edits
 await assertSucceeds(admin.doc(p('subjects/sci')).update({name:'Science and Technology',creditHour:5}));
 await assertFails(admin.doc(p('subjects/sci')).update({class:'6'}));
 await assertFails(admin.doc(p('subjects/sci')).update({active:false}));
 await assertFails(viewer.doc(p('subjects/sci')).update({name:'Viewer edit'}));
 await assertFails(teacher.doc(p('subjects/sci')).update({name:'Teacher edit'}));
 const more=[{key:'count',name:'No. of Learning Achievement',fullMarks:12},{key:'obtained',name:'Obtained Learning Achievement',fullMarks:48}];
 await assertSucceeds(admin.doc(p('mark_settings/5_sci_1st')).update({components:more}));
 await assertFails(admin.doc(p('mark_settings/5_sci_1st')).update({examId:'2nd'}));
 await assertFails(admin.doc(p('mark_settings/5_soc_1st')).update({components:more})); // class marks saved
 await assertFails(viewer.doc(p('mark_settings/5_sci_1st')).update({components:comps}));
 // Dependents cannot be removed while their subject and setting remain
 await assertFails(admin.doc(p('marks/m1')).delete());
 await assertFails(admin.doc(p('spark_reviewed_class_saves/5_soc_1st')).delete());
 await assertFails(admin.doc(p('teacher_assignments/'+S+':teacher:5:soc')).delete());
 await assertFails(admin.doc(p('marks/legacy')).delete());
 // Setting delete cascades in one batch
 await assertFails(viewer.doc(p('mark_settings/5_soc_1st')).delete());
 const b=admin.batch();
 for(const x of ['mark_settings/5_soc_1st','spark_reviewed_class_saves/5_soc_1st','class_mark_drafts/5_soc_1st','teacher_mark_drafts/teacher/class_drafts/5_soc_1st','marks/m1'])b.delete(admin.doc(p(x)));
 await assertSucceeds(b.commit());
 await assertFails(admin.doc(p('marks/m2')).delete()); // 2nd term setting still exists
 // A mark whose setting never existed (e.g. migrated V46 marks) is not deletable through a setting.
 await env.withSecurityRulesDisabled(async ctx=>{await ctx.firestore().doc(p('marks/m9')).set({schoolId:S,studentId:'st1',subjectId:'sci',class:'5',term:'3rd'})});
 await assertFails(admin.doc(p('marks/m9')).delete());
 // Subject delete, then cleanup of what remains
 await assertFails(teacher.doc(p('subjects/soc')).delete());
 const c=admin.batch();
 c.delete(admin.doc(p('subjects/soc')));c.delete(admin.doc(p('teacher_assignments/'+S+':teacher:5:soc')));
 await assertSucceeds(c.commit());
 await assertSucceeds(admin.doc(p('mark_settings/5_soc_2nd')).delete());
 await assertSucceeds(admin.doc(p('marks/m2')).delete());
 await assertFails(admin.doc(p('marks/m3')).delete()); // other subject untouched
 await assertFails(admin.doc(p('teacher_assignments/'+S+':teacher:5:attendance')).delete());
 await assertFails(viewer.doc(p('marks/m3')).delete());
 // Foreign school and write freeze
 await assertFails(admin.doc('schools/'+O+'/subjects/x').delete());
 await env.withSecurityRulesDisabled(async ctx=>{await ctx.firestore().doc('schools/'+S).update({academicWriteFrozen:true})});
 await assertFails(admin.doc(p('subjects/sci')).delete());
 await assertFails(admin.doc(p('mark_settings/5_sci_1st')).update({components:comps}));
 console.log('PASS subject manager rules: admin edit, save-locked settings, cascade delete, orphan cleanup, role/tenant/freeze guards');
}finally{await env.cleanup()}
