// Emulator only: Classes 11/12 in the Main Mark Ledger — subject lists, all four terms, late students.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import * as api from 'firebase/firestore';
import {saveTeacherMarksToMainLedger} from '../../teacher-direct-main-ledger-save.mjs';
import {saveVerifiedCompleteClassDraft} from '../../save-verified-class-draft.mjs';
import {finalizeVerifiedAdminSubject} from '../../admin-internal-subject-save.mjs';
import {loadSparkReviewedSaveReport,clearReportRosterCache} from '../../spark-reviewed-save-report.mjs';
import {planUpperRosters} from '../../upper-subject-roster.mjs';
if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error('Local emulator required');
const env=await initializeTestEnvironment({projectId:'demo-v47-classes-11-12',firestore:{rules:readFileSync(new URL('../../firestore.rules',import.meta.url),'utf8')}});
const schoolId='300160004',base=(db,...parts)=>api.doc(db,'schools',schoolId,...parts),db=uid=>env.authenticatedContext(uid).firestore();
const adminDb=db('admin'),teacherDb=db('teacher'),viewerDb=db('viewer'),otherDb=db('other');
const actor=(uid,role)=>({uid,schoolId,role,active:true}),auth=uid=>({currentUser:{uid}});
const components=[{key:'theory',name:'Theory',fullMarks:75},{key:'internal',name:'Internal / Practical',fullMarks:25}];
const SUBJECTS={nep:['Nepali',3],phy:['Physics',5],acc:['Accountancy',5]},ids=['s1','s2','s3','s4'];
let stage='seed';
try{
 for(const classId of ['11','12']){
  await env.clearFirestore();clearReportRosterCache();
  await env.withSecurityRulesDisabled(async c=>{
   const set=(parts,data)=>api.setDoc(base(c.firestore(),...parts),data);
   await set([],{id:schoolId,name:'Test School',active:true,rosterManifestMode:'ready',sparkReviewedClassSavesEnabled:true,sparkAssignedTeacherInternalSaveEnabled:true,academicWriteFrozen:false});
   for(const [uid,role] of [['admin','school_admin'],['teacher','teacher'],['viewer','viewer'],['other','teacher']])await set(['members',uid],{uid,schoolId,role,active:true});
   await set(['school_settings','profile'],{schoolId,nameEnglish:'Test School'});
   for(const [i,id] of ids.entries())await set(['students',id],{schoolId,class:classId,name:'Student '+id,rollNo:String(i+1),active:true});
   await set(['class_roster_manifests',classId],{schoolId,classId,version:1,ids});
   for(const [id,[name,creditHour]] of Object.entries(SUBJECTS)){
    await set(['subjects',id],{schoolId,class:classId,name,active:true,creditHour});
    await set(['teacher_assignments',schoolId+':teacher:'+classId+':'+id],{schoolId,uid:'teacher',classId,subjectId:id,active:true});
    for(const t of ['1st','3rd','final'])await set(['mark_settings',classId+'_'+id+'_'+t],{schoolId,classId,subjectId:id,examId:t,id:classId+'_'+id+'_'+t,active:true,components});
   }
  });
  const list=(d,uid,subjectId,data={})=>api.setDoc(base(d,'elective_roster_manifests',classId+'_'+subjectId),{schoolId,classId,subjectId,classVersion:1,version:1,ids:['s1','s2'],updatedBy:uid,updatedAt:api.serverTimestamp(),...data});
  stage='subject lists';
  await assertFails(list(teacherDb,'teacher','phy'));await assertFails(list(adminDb,'admin','phy',{ids:['s1','stranger']}));
  await assertSucceeds(list(adminDb,'admin','phy'));await assertSucceeds(list(adminDb,'admin','acc',{ids:['s3','s4']}));
  await assertFails(api.deleteDoc(base(teacherDb,'elective_roster_manifests',classId+'_phy')));
  await assertSucceeds(api.deleteDoc(base(adminDb,'elective_roster_manifests',classId+'_phy')));await assertSucceeds(list(adminDb,'admin','phy'));

  stage='teacher saves';
  const save=(subjectId,takers,values,rev=0,examId='3rd',rosterVersion=1)=>saveTeacherMarksToMainLedger({db:teacherDb,api,auth:auth('teacher'),actor:actor('teacher','teacher'),schoolId,classId,subjectId,examId,
   loadedContext:{rosterVersion,components,...(subjectId==='nep'?{}:{electiveStudentIds:takers})},drafts:takers.map((studentId,i)=>values[i]===null?{studentId,isAbsent:true}:{studentId,values:{theory:values[i][0],internal:values[i][1]}}),expectedSaveRevision:rev});
  await save('nep',ids,[[60,20],[30,10],[70,25],[26,20]]);
  await assert.rejects(save('phy',['s1','s2','s3'],[[60,20],[60,20],[60,20]]));
  await save('phy',['s1','s2'],[[54,23],[60,9]]);
  await save('acc',['s3','s4'],[[45,15],null]);
  await assert.rejects(saveTeacherMarksToMainLedger({db:otherDb,api,auth:auth('other'),actor:actor('other','teacher'),schoolId,classId,subjectId:'nep',examId:'3rd',loadedContext:{rosterVersion:1,components},drafts:[],expectedSaveRevision:1}));

  stage='ledger and grade sheet';
  const load=(d,uid,role,extra)=>loadSparkReviewedSaveReport({db:d,api,auth:auth(uid),actor:actor(uid,role),schoolId,classNo:classId,term:'3rd',assertCurrent:()=>{},...extra});
  for(const [d,uid,role] of [[adminDb,'admin','school_admin'],[viewerDb,'viewer','viewer']]){
   const marks=(await load(d,uid,role,{configuredMarks:true})).ledgerTableFor('number'),row=n=>Object.fromEntries(marks.headers.map((h,i)=>[h,marks.rows[n][i]]));
   assert.deepEqual([row(0)['Physics — TH'],row(0)['Physics — IN'],row(0)['Physics — Total'],row(0)['Accountancy — TH']],[54,23,77,'N/A']);
   assert.equal(row(3)['Accountancy — TH'],'Abs');
   const grade=await load(d,uid,role,{configuredGrade:true}),by=Object.fromEntries(grade.summary.rows.map(r=>[r.studentId,r]));
   // s1: Nepali 80%/80% = 3.6; Physics 72% = 3.2 and 92% = 4.0 -> (3*3.6 + 5*(.75*3.2+.25*4))/8
   assert.ok(Math.abs(by.s1.gpa-(3*3.6+5*(.75*3.2+.25*4))/8)<1e-9);
   assert.equal(by.s1.subjects.length,2);
   assert.equal(by.s2.gpa,null);assert.equal(by.s2.subjects.find(s=>s.subjectId==='phy').summary.totalGrade.grade,'NG');// internal 36% is below 40%
   assert.equal(by.s2.subjects.find(s=>s.subjectId==='phy').summary.inGrade.grade,'D');
   assert.equal(by.s4.gpa,null);assert.equal(by.s4.subjects.find(s=>s.subjectId==='nep').summary.theoryGrade.grade,'NG');// 26 of 75 is below 35%
   const sheet=grade.printFor('s1');assert.ok(sheet.ready&&sheet.html.includes('Physics (TH)')&&sheet.html.includes('Physics (IN)')&&!sheet.html.includes('Accountancy'));
   assert.ok(grade.printFor('s1',{published:true}).published);
  }
  stage='a student joins later';
  await env.withSecurityRulesDisabled(async c=>{await api.setDoc(base(c.firestore(),'students','s5'),{schoolId,class:classId,name:'Late Student',rollNo:'5',active:true});await api.updateDoc(base(c.firestore(),'class_roster_manifests',classId),{version:2,ids:[...ids,'s5']})});
  for(const [d,uid,role] of [[adminDb,'admin','school_admin'],[viewerDb,'viewer','viewer']]){
   const late=await load(d,uid,role,{configuredGrade:true}),r=late.summary.rows.find(x=>x.studentId==='s5');
   assert.equal(late.rosterCount,5);assert.deepEqual(r.subjects.map(s=>s.subjectId),['nep']);assert.equal(r.gpa,null);assert.equal(r.subjects[0].summary.missing,true);
   assert.ok(late.summary.rows.find(x=>x.studentId==='s1').gpa>3);
  }
  await assert.rejects(save('nep',ids,[[60,20],[30,10],[70,25],[26,20]],1,'3rd',2));
  await save('nep',[...ids,'s5'],[[60,20],[30,10],[70,25],[26,20],[50,20]],1,'3rd',2);

  stage='admin saves';
  const admin={db:adminDb,api,auth:auth('admin'),actor:actor('admin','school_admin')},settings=async s=>{const d=(await api.getDoc(base(adminDb,'mark_settings',classId+'_'+s+'_final'))).data();return {...d,settingsId:d.id}};
  for(const [subjectId,takers] of [['nep',[...ids,'s5']],['phy',['s1','s2']]]){
   const context={schoolId,classId,subjectId,examId:'final'},drafts=takers.map(studentId=>({studentId,isAbsent:false,values:{theory:50,internal:20}})),cfg=await settings(subjectId);
   const loadedContext={rosterVersion:2,components,...(subjectId==='phy'?{electiveStudentIds:takers}:{})};
   const draft=await saveVerifiedCompleteClassDraft({...admin,...context,drafts,expectedRevision:0,loadedContext});
   const saved=await finalizeVerifiedAdminSubject({...admin,context,settings:cfg,studentIds:takers,drafts,revision:draft.revision,check:()=>{}});
   assert.equal(saved.rosterCount,takers.length);
  }
  await assert.rejects(saveVerifiedCompleteClassDraft({...admin,schoolId,classId,subjectId:'acc',examId:'final',drafts:[],expectedRevision:0,loadedContext:{rosterVersion:2,components}}));
  console.log('PASS Class '+classId+': subject lists, Teacher and Admin saves, 3rd Term, NEB grades, late student');
 }
 // Everyone takes it -> no list; unchanged -> nothing to write.
 const plan=planUpperRosters({classId:'11',manifest:{ids},subjects:[{id:'a',name:'A'},{id:'b',name:'B'},{id:'c',name:'C'}],chosen:new Map([['a',ids],['b',['s1']],['c',['s2','s1']]]),existing:new Map([['a',{ids:['s1'],version:4}],['c',{ids:['s1','s2'],version:2}]])});
 assert.deepEqual(plan,[{subjectId:'a',remove:true},{subjectId:'b',ids:['s1'],version:1}]);
}catch(error){console.error('FAILED STAGE:',stage,error);process.exitCode=1}finally{await env.cleanup()}
