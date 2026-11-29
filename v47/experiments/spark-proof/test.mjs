import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {serverTimestamp} from 'firebase/firestore';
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
 await assertFails(admin.doc(proofPath).update({cursor:2}));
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
 // The old proof cannot be recreated against a changed roster.
 await assertFails(admin.doc(proofPath).update({cursor:12}));
 await assertFails(admin.doc(candidatePath).get());
 console.log('PASS isolated candidate: complete current proof required, immutable marker, stale roster and unauthorized roles denied.');
 console.log('PASS atomic roster append: standalone writes, duplicate/ghost IDs, foreign role, invalid scope and rollback denied.');
 console.log('PASS isolated Spark proof cursor: bounded row validation, skipped rows denied, role/tenant checks, over-maximum and roster revision denials, no official publication.');
}finally{await env.cleanup()}
