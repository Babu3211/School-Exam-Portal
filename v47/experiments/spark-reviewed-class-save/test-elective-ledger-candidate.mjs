// Emulator only: Classes 9/10 optional (elective) subject Mark Entry, V46 parity.
// Rules = canonical v47/firestore.rules (teacher candidate + elective roster edits).
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import * as api from 'firebase/firestore';
import {streams910CandidateRules as electiveRosterCandidateRules} from '../../diagnostics/streams-9-10-candidate-rules.mjs';
import {saveTeacherMarksToMainLedger} from '../../teacher-direct-main-ledger-save.mjs';
import {readReviewedClass,saveReviewedClass} from '../../spark-reviewed-class-save.mjs';
import {prepareCompleteClassDraft} from '../../complete-class-draft-document.mjs';
import {saveEarlierPart,saveEarlierChoices} from '../../earlier-part-save.mjs';
import {refreshElectiveRosterManifests} from '../../elective-roster-manifest.mjs';
if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error('Local emulator required');
const rules=electiveRosterCandidateRules();
assert.equal((await import('../../diagnostics/streams-9-10-candidate-rules.mjs')).streams910CandidateRules(),readFileSync(new URL('../../firestore.rules',import.meta.url),'utf8'),'canonical Rules must equal the candidate chain head');
const projectId='demo-v47-elective-ledger',schoolId='300160003',classId='9',examId='1st';
const MATH='optmath',ACC='optacc',NEP='nepali';
const env=await initializeTestEnvironment({projectId,firestore:{rules}});
const components=[{key:'th',name:'Theory',fullMarks:40}];
const p=(db,...parts)=>api.doc(db,'schools',schoolId,...parts);
const ctx=uid=>env.authenticatedContext(uid).firestore();
const teacherDb=ctx('teacherA'),adminDb=ctx('admin'),viewerDb=ctx('viewer'),otherDb=ctx('teacherB');
const teacher={uid:'teacherA',schoolId,role:'teacher',active:true},admin={uid:'admin',schoolId,role:'school_admin',active:true};
const tAuth={currentUser:{uid:'teacherA'}},aAuth={currentUser:{uid:'admin'}};
const sid=(subjectId)=>classId+'_'+subjectId+'_'+examId;
const teacherSave=({subjectId=MATH,ids,rev,mark=30,rosterVersion=1})=>saveTeacherMarksToMainLedger({db:teacherDb,api,auth:tAuth,actor:teacher,schoolId,classId,subjectId,examId,
 loadedContext:{rosterVersion,components,electiveStudentIds:ids},drafts:ids.map(studentId=>({studentId,values:{th:mark}})),expectedSaveRevision:rev});
const refresh=()=>refreshElectiveRosterManifests({db:adminDb,api,auth:aAuth,actor:admin,schoolId,classId});
let stage='seed';
try{
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async c=>{
  const db=c.firestore(),set=(parts,data)=>api.setDoc(p(db,...parts),data);
  await set([],{id:schoolId,active:true,rosterManifestMode:'ready',sparkReviewedClassSavesEnabled:true,sparkAssignedTeacherInternalSaveEnabled:true,academicWriteFrozen:false});
  for(const [uid,role] of [['teacherA','teacher'],['teacherB','teacher'],['admin','school_admin'],['viewer','viewer']])await set(['members',uid],{uid,schoolId,role,active:true});
  await set(['teacher_assignments',schoolId+':teacherA:'+classId+':'+MATH],{schoolId,uid:'teacherA',classId,subjectId:MATH,active:true});
  for(const [id,name] of [[NEP,'Nepali'],[MATH,'Opt. I Mathematics'],[ACC,'Opt. I Accountancy']])await set(['subjects',id],{schoolId,class:classId,name,active:true,creditHour:4,theoryFullMarks:75,practicalFullMarks:25});
  const choice={s1:'Opt. I Mathematics',s2:'Opt. I Mathematics',s3:'Opt. I Accountancy',s4:'Opt. I Accountancy'};
  for(const [id,opt] of Object.entries(choice))await set(['students',id],{schoolId,class:classId,name:'Student '+id,active:true,optionalSubject1:opt});
  await set(['class_roster_manifests',classId],{schoolId,classId,version:1,ids:['s1','s2','s3','s4']});
  for(const sub of [NEP,MATH,ACC])await set(['mark_settings',sid(sub)],{schoolId,classId,subjectId:sub,examId,id:sid(sub),active:true,components});
 });

 stage='Teacher cannot save an optional subject before the elective roster exists';
 await assert.rejects(teacherSave({ids:['s1','s2'],rev:0}),/ऐच्छिक/);

 stage='Only School Admin writes a valid elective roster';
 const manifestDoc=(db,sub,data)=>api.setDoc(p(db,'elective_roster_manifests',classId+'_'+sub),{schoolId,classId,subjectId:sub,classVersion:1,version:1,ids:['s1','s2'],updatedBy:'admin',updatedAt:api.serverTimestamp(),...data});
 await assertFails(manifestDoc(teacherDb,MATH,{updatedBy:'teacherA'}));
 await assertFails(manifestDoc(adminDb,MATH,{ids:['s1','intruder']}));          // not in the class roster
 await assertFails(manifestDoc(teacherDb,NEP,{updatedBy:'teacherA'}));            // compulsory subject: School Admin only as well
 await assertFails(manifestDoc(adminDb,MATH,{classVersion:2}));                  // stale class version
 await assertFails(manifestDoc(adminDb,MATH,{ids:[]}));
 await assertFails(manifestDoc(adminDb,MATH,{ids:['s1','s1']}));                 // duplicate

 stage='Admin refresh builds rosters from student choices';
 const first=await refresh();
 assert.deepEqual(first.subjects.map(s=>[s.subjectId,s.count,s.written]).sort(),[[ACC,2,true],[MATH,2,true]]);
 const again=await refresh();
 assert.ok(again.subjects.every(s=>!s.written),'unchanged refresh writes nothing');
 assert.deepEqual((await api.getDocFromServer(p(teacherDb,'elective_roster_manifests',classId+'_'+MATH))).data().ids,['s1','s2']);
 console.log('PASS elective roster: Admin-only, subset of class roster, built from student choices');

 stage='Assigned Teacher saves only the students who chose the subject';
 const t1=await teacherSave({ids:['s1','s2'],rev:0});
 assert.equal(t1.rosterCount,2);assert.equal(t1.saveRevision,1);assert.equal(t1.publicationAllowed,false);
 await assert.rejects(teacherSave({ids:['s1','s2','s3','s4'],rev:1}));           // whole class is not the elective roster
 const ledger=p(teacherDb,'spark_reviewed_class_saves',sid(MATH));
 const stored=(await api.getDocFromServer(ledger)).data();
 const forged={...stored,saveRevision:2,savedAt:api.serverTimestamp(),draft:{...stored.draft,revision:2,rosterCount:3,updatedAt:api.serverTimestamp(),entries:{...stored.draft.entries,s3:stored.draft.entries.s1}}};
 await assertFails(api.updateDoc(ledger,forged));                                // student who did not choose it
 const swapped={...stored,saveRevision:2,savedAt:api.serverTimestamp(),draft:{...stored.draft,revision:2,updatedAt:api.serverTimestamp(),entries:{s1:stored.draft.entries.s1,s3:stored.draft.entries.s2}}};
 await assertFails(api.updateDoc(ledger,swapped));
 await assertFails(api.getDoc(p(otherDb,'spark_reviewed_class_saves',sid(MATH))));  // unassigned Teacher
 for(const [db,actor,auth] of [[adminDb,admin,aAuth],[viewerDb,{uid:'viewer',schoolId,role:'viewer',active:true},{currentUser:{uid:'viewer'}}],[teacherDb,teacher,tAuth]]){
  const read=await readReviewedClass({db,api,auth,actor,schoolId,classId,subjectId:MATH,examId});
  assert.equal(read.rosterCount,2);assert.deepEqual(read.entries.map(e=>e.studentId),['s1','s2']);
 }
 console.log('PASS Teacher elective Save: exact elective roster, forged/extra students denied, shared read by Admin/Viewer/Teacher');

 stage='Admin corrects the same elective subject through Draft, review and Ledger Save';
 const draft=prepareCompleteClassDraft({actor:admin,schoolId,classId,subjectId:MATH,examId,settings:{schoolId,classId,subjectId:MATH,examId,id:sid(MATH),settingsId:sid(MATH),active:true,components},expectedStudentIds:['s1','s2'],drafts:[{studentId:'s1',values:{th:35}},{studentId:'s2',values:{th:36}}],expectedRevision:0}).data;
 await api.setDoc(p(adminDb,'class_mark_drafts',sid(MATH)),{...draft,updatedAt:api.serverTimestamp()});
 const src=(await api.getDocFromServer(p(adminDb,'class_mark_drafts',sid(MATH)))).data();
 await api.setDoc(p(adminDb,'class_mark_draft_reviews',sid(MATH),'revisions','r1'),{format:'smss-v47-private-class-review-v1',schoolId,draftId:sid(MATH),draft:src,components,reviewedBy:'admin',reviewedAt:api.serverTimestamp()});
 const a1=await saveReviewedClass({db:adminDb,api,auth:aAuth,actor:admin,schoolId,classId,subjectId:MATH,examId,expectedDraftRevision:1,expectedSaveRevision:1});
 assert.equal(a1.saveRevision,2);
 const afterAdmin=await readReviewedClass({db:adminDb,api,auth:aAuth,actor:admin,schoolId,classId,subjectId:MATH,examId});
 assert.equal(afterAdmin.entries[0].values.th,35);assert.equal(afterAdmin.adminReviewed,true);
 stage='Teacher corrects after Admin';
 const t2=await teacherSave({ids:['s1','s2'],rev:2,mark:33});
 assert.equal(t2.saveRevision,3);
 console.log('PASS Admin elective Ledger Save and Teacher correction after Admin');

 stage='A changed student choice: the ledger follows the present students of the subject';
 await env.withSecurityRulesDisabled(c=>api.updateDoc(p(c.firestore(),'students','s2'),{optionalSubject1:'Opt. I Accountancy'}));
 const changed=await refresh();
 assert.deepEqual(changed.subjects.map(s=>[s.subjectId,s.count,s.written]).sort(),[[ACC,3,true],[MATH,1,true]]);
 assert.deepEqual((await readReviewedClass({db:adminDb,api,auth:aAuth,actor:admin,schoolId,classId,subjectId:MATH,examId})).entries.map(e=>e.studentId),['s1']);
 await assert.rejects(teacherSave({ids:['s1','s2'],rev:3}));                       // old list no longer valid
 const t3=await teacherSave({ids:['s1'],rev:3,mark:31});
 assert.equal(t3.rosterCount,1);
 assert.deepEqual((await readReviewedClass({db:adminDb,api,auth:aAuth,actor:admin,schoolId,classId,subjectId:MATH,examId})).entries.map(e=>e.studentId),['s1']);
 console.log('PASS student choice change: refreshed elective roster, ledger follows it, old list refused, re-save accepted');

 stage='Compulsory subject still needs the full class';
 await env.withSecurityRulesDisabled(c=>api.setDoc(p(c.firestore(),'teacher_assignments',schoolId+':teacherA:'+classId+':'+NEP),{schoolId,uid:'teacherA',classId,subjectId:NEP,active:true}));
 await assert.rejects(saveTeacherMarksToMainLedger({db:teacherDb,api,auth:tAuth,actor:teacher,schoolId,classId,subjectId:NEP,examId,loadedContext:{rosterVersion:1,components,electiveStudentIds:['s1']},drafts:[{studentId:'s1',values:{th:20}}],expectedSaveRevision:0}));
 const full=await saveTeacherMarksToMainLedger({db:teacherDb,api,auth:tAuth,actor:teacher,schoolId,classId,subjectId:NEP,examId,loadedContext:{rosterVersion:1,components},drafts:['s1','s2','s3','s4'].map(studentId=>({studentId,values:{th:20}})),expectedSaveRevision:0});
 assert.equal(full.rosterCount,4);

 stage='General and Technical students in one class: a compulsory subject with its own list';
 const listed=(ids,rev,db=teacherDb,actor=teacher,auth=tAuth)=>saveTeacherMarksToMainLedger({db,api,auth,actor,schoolId,classId,subjectId:NEP,examId,loadedContext:{rosterVersion:1,components,...(ids.length<4?{electiveStudentIds:ids}:{})},drafts:ids.map(studentId=>({studentId,values:{th:25}})),expectedSaveRevision:rev});
 await assertSucceeds(manifestDoc(adminDb,NEP,{ids:['s1','s2','s3']}));
 await assert.rejects(listed(['s1','s2','s3','s4'],1));await assert.rejects(listed(['s1','s2'],1));
 assert.equal((await listed(['s1','s2','s3'],1)).rosterCount,3);
 const nepRef=p(teacherDb,'spark_reviewed_class_saves',sid(NEP)),nep=(await api.getDocFromServer(nepRef)).data();
 await assertFails(api.setDoc(nepRef,{...nep,saveRevision:3,savedAt:api.serverTimestamp(),draft:{...nep.draft,revision:3,rosterCount:4,updatedAt:api.serverTimestamp(),entries:{...nep.draft.entries,s4:nep.draft.entries.s1}}})); // the Rules hold it too
 assert.deepEqual((await readReviewedClass({db:adminDb,api,auth:aAuth,actor:admin,schoolId,classId,subjectId:NEP,examId})).entries.map(e=>e.studentId),['s1','s2','s3']);
 await env.withSecurityRulesDisabled(c=>api.updateDoc(p(c.firestore(),'class_roster_manifests',classId),{version:2}));
 await assert.rejects(readReviewedClass({db:adminDb,api,auth:aAuth,actor:admin,schoolId,classId,subjectId:NEP,examId}),/सूची/); // an older list closes nothing silently: it must be carried on
 await refresh();
 assert.deepEqual((({ids,classVersion,version})=>({ids,classVersion,version}))((await api.getDocFromServer(p(adminDb,'elective_roster_manifests',classId+'_'+NEP))).data()),{ids:['s1','s2','s3'],classVersion:2,version:2});
 assert.equal((await readReviewedClass({db:adminDb,api,auth:aAuth,actor:admin,schoolId,classId,subjectId:NEP,examId})).entries.length,3);
 await assertFails(api.deleteDoc(p(teacherDb,'elective_roster_manifests',classId+'_'+NEP)));
 await assertSucceeds(api.deleteDoc(p(adminDb,'elective_roster_manifests',classId+'_'+NEP)));
 await env.withSecurityRulesDisabled(c=>api.updateDoc(p(c.firestore(),'class_roster_manifests',classId),{version:1}));
 for(const sub of [MATH,ACC])await env.withSecurityRulesDisabled(async c=>{const r=p(c.firestore(),'elective_roster_manifests',classId+'_'+sub);if((await api.getDoc(r)).exists())await api.updateDoc(r,{classVersion:1})});
 console.log('PASS a compulsory subject taken by a part of the class: Admin writes the list, saves hold exactly those students, a new class version carries it on');

 stage='Marks of the earlier portal: a part of the class, brought in once by the School Admin';
 const accArgs={schoolId,classId,subjectId:ACC,examId},accSettings={...accArgs,id:sid(ACC),settingsId:sid(ACC),active:true,components},check=()=>{};
 await env.withSecurityRulesDisabled(async c=>{for(const id of ['s2','s3'])await api.updateDoc(p(c.firestore(),'students',id),{optionalSubject1:''})});
 await assert.rejects(saveEarlierChoices({db:adminDb,api,auth:aAuth,actor:admin,schoolId,classId,choices:[{studentId:'s1',slot:'optionalSubject1',name:'Opt. I Accountancy',seen:''}],check}),/changed/); // a choice already made is never replaced
 await saveEarlierChoices({db:adminDb,api,auth:aAuth,actor:admin,schoolId,classId,choices:[{studentId:'s3',slot:'optionalSubject1',name:'Opt. I Accountancy',seen:''}],check});
 assert.deepEqual((await api.getDocFromServer(p(adminDb,'elective_roster_manifests',classId+'_'+ACC))).data().ids,['s3','s4'],'lists are kept although s2 has not chosen yet');
 const partDrafts=[{studentId:'s4',isAbsent:false,values:{th:22}}];
 await saveEarlierPart({db:adminDb,api,actor:admin,context:accArgs,settings:accSettings,drafts:partDrafts,check});
 const accRef=p(adminDb,'spark_reviewed_class_saves',sid(ACC)),part=(await api.getDocFromServer(accRef)).data();
 const partRead=await readReviewedClass({db:adminDb,api,auth:aAuth,actor:admin,...accArgs});
 assert.deepEqual([partRead.entries.map(e=>e.values.th),partRead.missingStudentIds],[[22],['s3']]);
 await assert.rejects(saveEarlierPart({db:adminDb,api,actor:admin,context:accArgs,settings:accSettings,drafts:partDrafts,check}),/already in the Main Ledger/);
 const next={...part.draft,revision:2,updatedAt:api.serverTimestamp()};
 await api.setDoc(p(adminDb,'class_mark_drafts',sid(ACC)),next);const nextSrc=(await api.getDocFromServer(p(adminDb,'class_mark_drafts',sid(ACC)))).data();
 await api.setDoc(p(adminDb,'class_mark_draft_reviews',sid(ACC),'revisions','r2'),{format:'smss-v47-private-class-review-v1',schoolId,draftId:sid(ACC),draft:nextSrc,components,reviewedBy:'admin',reviewedAt:api.serverTimestamp()});
 await assertFails(api.setDoc(accRef,{...part,saveRevision:2,savedAt:api.serverTimestamp(),draft:nextSrc}));   // a later Save holds everyone
 await env.withSecurityRulesDisabled(c=>api.deleteDoc(p(c.firestore(),'spark_reviewed_class_saves',sid(ACC))));
 await assertFails(api.setDoc(p(teacherDb,'spark_reviewed_class_saves',sid(ACC)),{...part,savedBy:'teacherA',savedAt:api.serverTimestamp()})); // not a Teacher
 await assertSucceeds(api.setDoc(accRef,{...part,savedAt:api.serverTimestamp(),draft:nextSrc}));
 console.log('PASS earlier marks for a part of the class: Admin only, first Save only, choices completed from marks and never replaced');

 stage='Term Lock blocks elective roster refresh and saves';
 await env.withSecurityRulesDisabled(c=>api.updateDoc(p(c.firestore()),{academicWriteFrozen:true}));
 await assert.rejects(teacherSave({ids:['s1'],rev:4}));
 await assert.rejects(refresh());
 console.log('PASS compulsory subjects keep the full class; Term Lock blocks elective saves and refresh');
 console.log('PASS Classes 9/10 elective Mark Entry candidate (emulator only)');
}catch(error){console.error('FAILED STAGE:',stage,error);process.exitCode=1}finally{await env.cleanup()}
