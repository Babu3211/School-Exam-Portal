// DIAGNOSTIC ONLY (emulator): which part of the Teacher elective update hits the 1000-expression budget.
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment} from '@firebase/rules-unit-testing';
import * as api from 'firebase/firestore';
import {saveTeacherMarksToMainLedger} from '../../teacher-direct-main-ledger-save.mjs';
import {saveReviewedClass} from '../../spark-reviewed-class-save.mjs';
import {prepareCompleteClassDraft} from '../../complete-class-draft-document.mjs';
const canonical=readFileSync(new URL('../../firestore.rules',import.meta.url),'utf8');
const rep=(s,a,b)=>{if(s.split(a).length!==2)throw Error('anchor '+a.slice(0,60));return s.replace(a,()=>b)};
const TRO="      && teacherRosterOk(d,rosterFor(d,r,sub));";
const KEYS1="      && d.keys().hasAll(['format','schoolId','classId','subjectId','examId','rosterVersion','saveRevision','savedBy','savedAt','draft','components'])\n      && d.keys().hasOnly(['format','schoolId','classId','subjectId','examId','rosterVersion','saveRevision','savedBy','savedAt','draft','components'])\n";
const KEYS2="      && d.draft.keys().hasAll(['format','state','schoolId','classId','subjectId','examId','settingsId','rosterCount','revision','updatedBy','updatedAt','entries'])\n      && d.draft.keys().hasOnly(['format','state','schoolId','classId','subjectId','examId','settingsId','rosterCount','revision','updatedBy','updatedAt','entries'])\n";
const variants={
 canonical,
 noRosterOk:rep(canonical,TRO,"      && true;"),
 classRoster:rep(canonical,TRO,"      && teacherRosterOk(d,r.ids);"),
 noKeyLists:rep(rep(canonical,KEYS1,""),KEYS2,""),
 noLookup:rep(canonical,"     return teacherDirectLookup()\n      && d.keys().hasAll","     return true\n      && d.keys().hasAll"),
 noComponents:rep(canonical,"id==d.classId+'_'+d.subjectId+'_'+d.examId && d.components==c.components\n      && r.schoolId","id==d.classId+'_'+d.subjectId+'_'+d.examId\n      && r.schoolId"),
};
const schoolId='300160003',classId='9',examId='1st',MATH='optmath',components=[{key:'th',name:'Theory',fullMarks:40}];
const sid=s=>classId+'_'+s+'_'+examId;
async function probe(name,rules){
 const env=await initializeTestEnvironment({projectId:'demo-diag-'+name.toLowerCase(),firestore:{rules}});
 const p=(db,...x)=>api.doc(db,'schools',schoolId,...x);
 const tdb=env.authenticatedContext('teacherA').firestore(),adb=env.authenticatedContext('admin').firestore();
 const teacher={uid:'teacherA',schoolId,role:'teacher',active:true},admin={uid:'admin',schoolId,role:'school_admin',active:true};
 const save=(ids,rev,mark)=>saveTeacherMarksToMainLedger({db:tdb,api,auth:{currentUser:{uid:'teacherA'}},actor:teacher,schoolId,classId,subjectId:MATH,examId,loadedContext:{rosterVersion:1,components,electiveStudentIds:ids},drafts:ids.map(studentId=>({studentId,values:{th:mark}})),expectedSaveRevision:rev});
 const run=async(l,f)=>{try{const r=await f();console.log(`[${name}] OK   ${l}`,r??'')}catch(e){console.log(`[${name}] FAIL ${l}: ${String(e.message).replace(/\s+/g,' ').slice(0,200)}`)}};
 try{
  await env.withSecurityRulesDisabled(async c=>{const db=c.firestore(),set=(x,d)=>api.setDoc(p(db,...x),d);
   await set([],{id:schoolId,active:true,rosterManifestMode:'ready',sparkReviewedClassSavesEnabled:true,sparkAssignedTeacherInternalSaveEnabled:true,academicWriteFrozen:false});
   for(const [uid,role] of [['teacherA','teacher'],['admin','school_admin']])await set(['members',uid],{uid,schoolId,role,active:true});
   await set(['teacher_assignments',schoolId+':teacherA:'+classId+':'+MATH],{schoolId,uid:'teacherA',classId,subjectId:MATH,active:true});
   await set(['subjects',MATH],{schoolId,class:classId,name:'Opt. I Mathematics',active:true,creditHour:4,theoryFullMarks:75,practicalFullMarks:25});
   await set(['class_roster_manifests',classId],{schoolId,classId,version:1,ids:['s1','s2','s3']});
   await set(['mark_settings',sid(MATH)],{schoolId,classId,subjectId:MATH,examId,id:sid(MATH),active:true,components});
   await set(['elective_roster_manifests',classId+'_'+MATH],{schoolId,classId,subjectId:MATH,classVersion:1,version:1,ids:['s1','s2'],updatedBy:'admin',updatedAt:new Date()});
  });
  await run('teacher create',()=>save(['s1','s2'],0,30).then(r=>r.saveRevision));
  await run('teacher update (after teacher)',()=>save(['s1','s2'],1,31).then(r=>r.saveRevision));
  await run('admin save',async()=>{
   const d=prepareCompleteClassDraft({actor:admin,schoolId,classId,subjectId:MATH,examId,settings:{schoolId,classId,subjectId:MATH,examId,id:sid(MATH),settingsId:sid(MATH),active:true,components},expectedStudentIds:['s1','s2'],drafts:[{studentId:'s1',values:{th:35}},{studentId:'s2',values:{th:36}}],expectedRevision:0}).data;
   await api.setDoc(p(adb,'class_mark_drafts',sid(MATH)),{...d,updatedAt:api.serverTimestamp()});
   const src=(await api.getDocFromServer(p(adb,'class_mark_drafts',sid(MATH)))).data();
   await api.setDoc(p(adb,'class_mark_draft_reviews',sid(MATH),'revisions','r1'),{format:'smss-v47-private-class-review-v1',schoolId,draftId:sid(MATH),draft:src,components,reviewedBy:'admin',reviewedAt:api.serverTimestamp()});
   return (await saveReviewedClass({db:adb,api,auth:{currentUser:{uid:'admin'}},actor:admin,schoolId,classId,subjectId:MATH,examId,expectedDraftRevision:1,expectedSaveRevision:2})).saveRevision;
  });
  await run('teacher update (after admin)',()=>save(['s1','s2'],3,33).then(r=>r.saveRevision));
 }finally{await env.cleanup()}
}
for(const [n,r] of Object.entries(variants)){console.log('==== '+n);await probe(n,r)}
console.log('DIAG DONE');
