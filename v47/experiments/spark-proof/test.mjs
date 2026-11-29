import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {serverTimestamp} from 'firebase/firestore';
import {createStudentWithRosterManifest} from './create-student-with-roster.mjs';
import {saveManifestClassDraft} from './save-manifest-class-draft.mjs';
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
const projectId='demo-v47-spark-proof';
if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error('Emulator required');
const env=await initializeTestEnvironment({projectId,firestore:{rules:readFileSync(new URL('./firestore.rules',import.meta.url),'utf8')}});
const sid='12345',base='schools/'+sid,uid='admin1',draftId='9_math_final',revisionId='r1',id=draftId+'_'+revisionId;
const draftPath=base+'/class_mark_drafts/'+draftId,reviewPath=base+'/class_mark_draft_reviews/'+draftId+'/revisions/'+revisionId;
const rosterPath=base+'/proof_rosters/9',proofPath=base+'/publication_proofs/'+id;
const ids=Array.from({length:11},(_,i)=>'s'+String(i).padStart(3,'0'));
const components=[{key:'a',name:'Assessment',fullMarks:137.5},{key:'b',name:'Project',fullMarks:62.5}];
const entries=ids.map(studentId=>({studentId,isAbsent:false,values:{a:100,b:50},totalObtained:150}));
entries[2]={studentId:ids[2],isAbsent:true,values:null,totalObtained:0};
const draft={format:'smss-v47-complete-class-draft-v1',state:'draft',schoolId:sid,classId:'9',subjectId:'math',examId:'final',settingsId:draftId,rosterCount:ids.length,revision:1,updatedBy:uid,updatedAt:new Date(0),entries};
const review={format:'smss-v47-private-class-review-v1',schoolId:sid,draftId,draft,components,reviewedBy:uid,reviewedAt:new Date(1)};
const proof={schoolId:sid,classId:'9',subjectId:'math',examId:'final',draftId,revisionId,rosterVersion:1,reviewedBy:uid,cursor:0};
const candidatePath=base+'/proof_candidates/'+id;
const candidate=()=>({schoolId:sid,proofId:id,rosterVersion:1,revisionId,createdBy:uid,createdAt:serverTimestamp()});
const seed=async(fn)=>env.withSecurityRulesDisabled(async c=>fn(c.firestore()));
const admin=env.authenticatedContext(uid).firestore(),teacher=env.authenticatedContext('teacher1').firestore(),viewer=env.authenticatedContext('viewer1').firestore(),foreign=env.authenticatedContext('foreign1').firestore();
try{
 await seed(async db=>{
  await db.doc(base).set({id:sid,active:true});
  for(const [u,role] of [[uid,'school_admin'],['teacher1','teacher'],['viewer1','viewer']])await db.doc(base+'/members/'+u).set({uid:u,schoolId:sid,active:true,role});
  await db.doc('schools/67890').set({id:'67890',active:true});
  await db.doc('schools/67890/members/foreign1').set({uid:'foreign1',schoolId:'67890',active:true,role:'school_admin'});
  await db.doc(rosterPath).set({schoolId:sid,classId:'9',version:1,ids});
  await db.doc(base+'/mark_settings/'+draftId).set({id:draftId,schoolId:sid,classId:'9',subjectId:'math',examId:'final',active:true,components});
  await db.doc(draftPath).set(draft);await db.doc(reviewPath).set(review);
 });
 for(const db of [teacher,viewer,foreign])await assertFails(db.doc(proofPath).set(proof));
 await assertFails(admin.doc(rosterPath).update({ids:[ids[0]]}));
 await assertFails(admin.doc(proofPath).set({...proof,cursor:11}));
 await assertSucceeds(admin.doc(proofPath).set(proof));
 await assertFails(admin.doc(candidatePath).set(candidate()));
 await assertFails(admin.doc(proofPath).update({cursor:11}));
 await assertFails(admin.doc(proofPath).update({cursor:3}));
 await assertSucceeds(admin.doc(proofPath).update({cursor:1}));
 // Privileged synthetic tampering simulates a bad next row in the source.
 const bad=structuredClone(draft);bad.entries[1].values.a=138;
 await seed(async db=>{await db.doc(draftPath).set(bad);await db.doc(reviewPath).set({...review,draft:bad})});
 await assertFails(admin.doc(proofPath).update({cursor:2}));
 assert.equal((await admin.doc(proofPath).get()).data().cursor,1);
 // A proof must not survive a changed immutable revision. These fixtures are
 // server-seeded, so reset the proof rather than imply a production repair.
 await seed(async db=>{await db.doc(proofPath).delete();await db.doc(draftPath).set(draft);await db.doc(reviewPath).set(review)});
 await assertSucceeds(admin.doc(proofPath).set(proof));
 for(let cursor=1;cursor<=10;cursor++){
  await assertSucceeds(admin.doc(proofPath).update({cursor}));
  assert.equal((await admin.doc(proofPath).get()).data().cursor,cursor);
 }
 await seed(db=>db.doc(rosterPath).update({version:2}));
 await assertFails(admin.doc(proofPath).update({cursor:11}));
 await seed(db=>db.doc(rosterPath).update({version:1}));
 await assertSucceeds(admin.doc(proofPath).update({cursor:11}));
 assert.equal((await admin.doc(proofPath).get()).data().cursor,11);
 await assertFails(admin.doc(proofPath).update({cursor:11}));
 for(const db of [teacher,viewer,foreign])await assertFails(db.doc(candidatePath).set(candidate()));
 await assertFails(admin.doc(candidatePath).set({...candidate(),rosterVersion:2}));
 await assertFails(admin.doc(candidatePath).set({...candidate(),revisionId:'r2'}));
 await assertFails(admin.doc(candidatePath).set({...candidate(),createdBy:'other'}));
 await assertFails(admin.doc(candidatePath).set({...candidate(),createdAt:new Date(0)}));
 await assertSucceeds(admin.doc(candidatePath).set(candidate()));
 assert.equal((await admin.doc(candidatePath).get()).data().proofId,id);
 await assertFails(admin.doc(candidatePath).set(candidate()));
 await assertFails(admin.doc(candidatePath).delete());
 for(const db of [teacher,viewer,foreign])await assertFails(db.doc(candidatePath).get());
 await assertFails(admin.doc(base+'/official_marks_pointers/'+id).set({proofId:id}));
 await assertFails(admin.doc(base+'/official_read_views/'+id).set({proofId:id}));
 await assertFails(viewer.doc(proofPath).get());
 // Verify the worst supported six-component row shape, one row per step.
 // Separate synthetic subject; preserve the already-verified original proof.
 const wideId='9_wide_final',wideKey=wideId+'_r1';
 const wideSettings=base+'/mark_settings/'+wideId;
 const wideSource=base+'/class_mark_drafts/'+wideId;
 const wideReview=base+'/class_mark_draft_reviews/'+wideId+'/revisions/r1';
 const wideProof=base+'/publication_proofs/'+wideKey;
 const wideCandidate=base+'/proof_candidates/'+wideKey;
 const six=Array.from({length:6},(_,i)=>({key:'c'+i,name:'Component '+i,fullMarks:100.5}));
 const values=Object.fromEntries(six.map(c=>[c.key,100.5]));
 const wideDraft={...draft,subjectId:'wide',settingsId:wideId,entries:ids.map(studentId=>({studentId,isAbsent:false,values:{...values},totalObtained:603}))};
 const wideReviewData={...review,draftId:wideId,draft:wideDraft,components:six};
 const wideProofData={...proof,subjectId:'wide',draftId:wideId};
 await seed(async db=>{
  await db.doc(wideSettings).set({id:wideId,schoolId:sid,classId:'9',subjectId:'wide',examId:'final',active:true,components:six});
  await db.doc(wideSource).set(wideDraft);await db.doc(wideReview).set(wideReviewData);
 });
 await assertSucceeds(admin.doc(wideProof).set(wideProofData));
 await assertFails(admin.doc(wideProof).update({cursor:3}));
 const wideBad=structuredClone(wideDraft);wideBad.entries[1].values.c5=101;
 await seed(async db=>{await db.doc(wideSource).set(wideBad);await db.doc(wideReview).set({...wideReviewData,draft:wideBad})});
 await assertFails(admin.doc(wideProof).update({cursor:2}));
 await assertSucceeds(admin.doc(wideProof).update({cursor:1}));
 await assertFails(admin.doc(wideProof).update({cursor:2}));
 assert.equal((await admin.doc(wideProof).get()).data().cursor,1);
 await seed(async db=>{await db.doc(wideProof).delete();await db.doc(wideSource).set(wideDraft);await db.doc(wideReview).set(wideReviewData)});
 await assertSucceeds(admin.doc(wideProof).set(wideProofData));
 // Confirm the largest component shape on the single-row path.
 await assertSucceeds(admin.doc(wideProof).update({cursor:1}));
 await seed(db=>db.doc(wideProof).delete());
 await assertSucceeds(admin.doc(wideProof).set(wideProofData));
 // None of the client roles can replace the immutable reviewed snapshot,
 // alter the settings, or revise the draft in this standalone ruleset.
 for(const db of [admin,teacher,viewer,foreign]){
  await assertFails(db.doc(wideReview).set({...wideReviewData,draft:wideBad}));
  await assertFails(db.doc(wideSettings).update({components:six.slice(0,1)}));
  await assertFails(db.doc(wideSource).update({revision:2}));
 }
 await assertFails(admin.doc(wideProof).update({cursor:2}));
 for(let cursor=1;cursor<=ids.length;cursor++)await assertSucceeds(admin.doc(wideProof).update({cursor}));
 assert.equal((await admin.doc(wideProof).get()).data().cursor,11);
 // Current source still must match the reviewed revision at completion.
 await seed(db=>db.doc(wideSource).update({revision:2}));
 await assertFails(admin.doc(wideCandidate).set({...candidate(),proofId:wideKey}));
 await seed(db=>db.doc(wideSource).set(wideDraft));
 await assertSucceeds(admin.doc(wideCandidate).set({...candidate(),proofId:wideKey}));
 console.log('PASS single-row proof with six components, denied skip and malformed second row, stale source and complete candidate.');
 // Independently test atomic append-only roster maintenance.
 const studentId='s999',studentPath=base+'/students/'+studentId;
 const student={schoolId:sid,class:'9',name:'New synthetic student',active:true};
 const nextRoster={schoolId:sid,classId:'9',version:2,ids:[...ids,studentId],lastAdded:studentId};
 const both=(db,r=nextRoster,s=student)=>{
  const batch=db.batch();batch.set(db.doc(studentPath),s);batch.set(db.doc(rosterPath),r);return batch.commit();
 };
 await assertFails(admin.doc(studentPath).set(student));
 await assertFails(admin.doc(rosterPath).set(nextRoster));
 await assertFails(both(teacher));
 await assertFails(both(viewer));
 await assertFails(both(foreign));
 await assertFails(both(admin,{...nextRoster,version:3}));
 await assertFails(both(admin,{...nextRoster,ids:[...ids.slice(1),studentId,studentId]}));
 await assertFails(both(admin,{...nextRoster,ids:[...ids.slice(1),'ghost',studentId]}));
 await assertFails(both(admin,nextRoster,{...student,schoolId:'67890'}));
 await assertFails(both(admin,nextRoster,{...student,active:false}));
 assert.equal((await admin.doc(studentPath).get()).exists,false);
 await assertSucceeds(both(admin));
 assert.deepEqual((await admin.doc(rosterPath).get()).data(),nextRoster);
 assert.deepEqual((await admin.doc(studentPath).get()).data(),student);
 await assertFails(admin.doc(studentPath).delete());
 await assertFails(admin.doc(studentPath).update({class:'8'}));
 await assertFails(admin.doc(rosterPath).update({ids,version:1}));
 // Exercise the actual existing student validator through a CAS adapter.
 // The compat test shim uses real emulator transactions; production is modular.
 const adapterApi={
  doc:(first,...parts)=>parts.length?first.doc(parts.join('/')):first.doc(),
  collection:(db,...parts)=>db.collection(parts.join('/')),
  serverTimestamp,
  runTransaction:(db,fn)=>db.runTransaction(tx=>fn({
   get:async ref=>{const snap=await tx.get(ref);return {exists:()=>snap.exists,data:()=>snap.data()};},
   set:(ref,data)=>tx.set(ref,data)
  }))
 };
 const actor={uid,schoolId:sid,role:'school_admin',active:true};
 const args={db:admin,api:adapterApi,auth:{currentUser:{uid}},actor,schoolId:sid,input:{name:'Second synthetic student',class:'9',studentNameNepali:'परीक्षण',rollNo:''}};
 await assertSucceeds(admin.doc(base).get());
 await assertSucceeds(admin.doc(base+'/members/'+uid).get());
 await assertSucceeds(teacher.doc(base).get());
 await assertFails(teacher.doc(base+'/members/'+uid).get());
 for(const db of [viewer,foreign]){
  await assertFails(db.doc(base).get());
  await assertFails(db.doc(base+'/members/'+uid).get());
 }
 await assertFails(admin.doc(base+'/members/teacher1').get());
 await assertFails(admin.collection(base+'/members').get());
 await assertFails(admin.doc('schools/67890').get());
 await assertFails(admin.doc(base).update({active:false}));
 await assertFails(admin.doc(base+'/members/'+uid).update({role:'super_admin'}));
 const added=await createStudentWithRosterManifest(args);
 assert.equal(added.manifestUpdated,true);assert.equal(added.productionApproved,false);
 assert.equal((await admin.doc(base+'/students/'+added.id).get()).data().studentNameNepali,'परीक्षण');
 assert.equal(Object.hasOwn((await admin.doc(base+'/students/'+added.id).get()).data(),'rollNo'),false);
 const updatedRoster=(await admin.doc(rosterPath).get()).data();
 assert.equal(updatedRoster.version,3);assert.deepEqual(updatedRoster.ids,[...nextRoster.ids,added.id].sort());
 await assert.rejects(createStudentWithRosterManifest({...args,actor:{...actor,role:'teacher'}}));
 await assert.rejects(createStudentWithRosterManifest({...args,input:{name:'Missing manifest',class:'8'}}));
 assert.deepEqual((await admin.doc(rosterPath).get()).data(),updatedRoster);
 console.log('PASS actual V47 student validator through atomic manifest transaction; optional details preserved; missing manifest fails closed.');
 // Existing full-class preflight must accept the new complete manifest,
 // reject the old roster version and missing rows without any partial write.
 const manifestTarget=base+'/manifest_draft_experiment/'+draftId;
 const all=updatedRoster.ids.map(studentId=>({studentId,values:{a:0,b:50}}));
 const saveArgs={db:admin,api:adapterApi,auth:{currentUser:{uid}},actor,schoolId:sid,classId:'9',subjectId:'math',examId:'final',drafts:all,expectedRosterVersion:3};
 await assert.rejects(saveManifestClassDraft({...saveArgs,expectedRosterVersion:2}),/Roster changed/);
 await assert.rejects(saveManifestClassDraft({...saveArgs,drafts:all.slice(1)}),/Complete class/);
 assert.equal((await admin.doc(manifestTarget).get()).exists,false);
 const saved=await saveManifestClassDraft(saveArgs);
 assert.equal(saved.rosterCount,updatedRoster.ids.length);assert.equal(saved.officialMarksWritten,false);
 const stored=(await admin.doc(manifestTarget).get()).data();
 assert.equal(stored.rosterVersion,3);assert.equal(stored.draft.revision,1);
 assert.deepEqual(stored.draft.entries.map(x=>x.studentId),updatedRoster.ids);
 await assertFails(admin.doc(manifestTarget).set({...stored,rosterVersion:2,draft:{...stored.draft,revision:2,updatedAt:serverTimestamp()}}));
 await assertFails(admin.doc(manifestTarget).set({...stored,draft:{...stored.draft,revision:2,entries:stored.draft.entries.slice(1),updatedAt:serverTimestamp()}}));
 for(const db of [teacher,viewer,foreign])await assertFails(db.doc(manifestTarget).get());
 await assertFails(admin.doc(manifestTarget).delete());
 await assert.rejects(saveManifestClassDraft(saveArgs),/revision changed/);
 const newer=await createStudentWithRosterManifest({...args,input:{name:'Third synthetic student',class:'9'}});
 await assert.rejects(saveManifestClassDraft({...saveArgs,expectedRevision:1}),/Roster changed/);
 assert.equal((await admin.doc(manifestTarget).get()).data().draft.revision,1);
 assert.equal((await saveManifestClassDraft({...saveArgs,expectedRosterVersion:4,expectedRevision:1,drafts:[...all,{studentId:newer.id,values:{a:0,b:50}}]})).revision,2);
 console.log('PASS compact manifest Draft CAS: stale roster, incomplete class, stale revision, cross-school access denied; full updated subject saves one document.');
 // Teacher save reuses the same compact transaction with exact assigned
 // subject and the existing Teacher Draft preflight. No admin draft write.
 const teacherPath=base+'/teacher_manifest_drafts/teacher1/class_drafts/'+draftId;
 const dutyPath=base+'/teacher_assignments/'+sid+':teacher1:9:math';
 const teacherActor={uid:'teacher1',schoolId:sid,role:'teacher',active:true};
 const teacherArgs={...saveArgs,db:teacher,auth:{currentUser:{uid:'teacher1'}},actor:teacherActor,expectedRosterVersion:4,drafts:[...all,{studentId:newer.id,values:{a:0,b:50}}]};
 await assert.rejects(saveManifestClassDraft(teacherArgs));
 await seed(db=>db.doc(dutyPath).set({schoolId:sid,uid:'teacher1',classId:'9',subjectId:'math',active:true}));
 await assert.rejects(saveManifestClassDraft({...teacherArgs,drafts:teacherArgs.drafts.slice(1)}),/Complete class/);
 await assert.rejects(saveManifestClassDraft({...teacherArgs,expectedRosterVersion:3}),/Roster changed/);
 const ts=await saveManifestClassDraft(teacherArgs);
 assert.equal(ts.rosterCount,teacherArgs.drafts.length);
 const teacherStored=(await teacher.doc(teacherPath).get()).data();
 assert.equal(teacherStored.draft.format,'smss-v47-teacher-class-draft-v1');
 assert.equal(teacherStored.rosterVersion,4);
 assert.equal(teacherStored.draft.revision,1);
 assert.equal((await admin.doc(manifestTarget).get()).data().draft.revision,2);
 for(const db of [admin,viewer,foreign])await assertFails(db.doc(teacherPath).get());
 await assertFails(teacher.doc(manifestTarget).get());
 await assertFails(teacher.doc(teacherPath).delete());
 await assertFails(teacher.doc(teacherPath).set({...teacherStored,draft:{...teacherStored.draft,revision:2,entries:teacherStored.draft.entries.slice(1),updatedAt:serverTimestamp()}}));
 await seed(db=>db.doc(dutyPath).update({active:false}));
 await assert.rejects(saveManifestClassDraft({...teacherArgs,expectedRevision:1}));
 await assertFails(teacher.doc(teacherPath).set({...teacherStored,draft:{...teacherStored.draft,revision:2,updatedAt:serverTimestamp()}}));
 assert.equal((await teacher.doc(teacherPath).get()).data().draft.revision,1);
 console.log('PASS compact Teacher Draft CAS: assignment, own namespace, full roster, stale roster and revoked assignment; no official writes.');
 // Reuse existing primary preflight semantics, not a new assessment schema.
 // Every grade 1–5 uses the configured achievement count and derived maximum.
 for(const cls of ['1','2','3','4','5']){
  const primarySubject='math',primaryId=cls+'_math_final';
  const pids=['p'+cls+'a','p'+cls+'b','p'+cls+'c'];
  const primaryComponents=[{key:'count',name:'No. of Learning Achievement',fullMarks:5},{key:'obtained',name:'Obtained Learning Achievement',fullMarks:20}];
  await seed(async db=>{
   await db.doc(base+'/proof_rosters/'+cls).set({schoolId:sid,classId:cls,version:1,ids:pids});
   await db.doc(base+'/mark_settings/'+primaryId).set({id:primaryId,schoolId:sid,classId:cls,subjectId:primarySubject,examId:'final',active:true,components:primaryComponents});
   await db.doc(base+'/teacher_assignments/'+sid+':teacher1:'+cls+':math').set({schoolId:sid,uid:'teacher1',classId:cls,subjectId:'math',active:true});
  });
  const primaryRows=[{studentId:pids[0],values:{count:3,obtained:12}},{studentId:pids[1],values:{count:5,obtained:0}},{studentId:pids[2],isAbsent:true,values:{}}];
  for(const role of ['school_admin','teacher']){
   const isTeacher=role==='teacher';
   const pArgs={...saveArgs,db:isTeacher?teacher:admin,actor:isTeacher?teacherActor:actor,auth:{currentUser:{uid:isTeacher?'teacher1':uid}},classId:cls,subjectId:primarySubject,expectedRosterVersion:1,drafts:primaryRows};
   const pPath=base+(isTeacher?'/teacher_manifest_drafts/teacher1/class_drafts/':'/manifest_draft_experiment/')+primaryId;
   for(const values of [{count:3,obtained:13},{count:0,obtained:0},{count:2.5,obtained:4},{count:3,obtained:1.5},{count:3,obtained:''}]){
    await assert.rejects(saveManifestClassDraft({...pArgs,drafts:[{studentId:pids[0],values},...primaryRows.slice(1)]}),/Complete class/);
   }
   await assert.rejects(saveManifestClassDraft({...pArgs,drafts:primaryRows.slice(1)}),/Complete class/);
   assert.equal((await pArgs.db.doc(pPath).get()).exists,false);
   const pResult=await saveManifestClassDraft(pArgs);
   assert.equal(pResult.rosterCount,3);assert.equal(pResult.publicationAllowed,false);
   const pd=(await pArgs.db.doc(pPath).get()).data().draft;
   assert.deepEqual(pd.entries.find(r=>r.studentId===pids[0]).values,{count:3,obtained:12});
   assert.equal(pd.entries.find(r=>r.studentId===pids[1]).values.obtained,0);
   assert.equal(pd.entries.find(r=>r.studentId===pids[2]).values,null);
   assert.equal(pd.revision,1);
  }
 }
 console.log('PASS compact primary marks Draft: Classes 1–5 Admin and assigned Teacher, configured count × 4, zero, absence, invalid and incomplete rows denied.');
 // The old proof cannot be recreated against a changed roster.
 await assertFails(admin.doc(proofPath).update({cursor:12}));
 await assertFails(admin.doc(candidatePath).get());
 console.log('PASS isolated candidate: complete current proof required, immutable marker, stale roster and unauthorized roles denied.');
 console.log('PASS atomic roster append: standalone writes, duplicate/ghost IDs, foreign role, invalid scope and rollback denied.');
 console.log('PASS isolated Spark proof cursor: bounded row validation, skipped rows denied, role/tenant checks, over-maximum and roster revision denials, no official publication.');
}finally{await env.cleanup()}
