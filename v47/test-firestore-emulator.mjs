import {buildStudentElectiveRevision} from '../src/v47/student-elective-revision-mutations.mjs';
import {saveReviewedSchoolAttendance} from './attendance-service.mjs';
import {buildElectiveNameRevision} from '../src/v47/elective-name-revision-mutations.mjs';
import {executeReviewedSyntheticDelete} from '../src/v47/synthetic-delete-executor.mjs';
import {loadCompleteClassRoster} from './complete-class-roster.mjs';
import {buildStaffCascadeMutations,buildExamCascadeMutations} from '../src/v47/staff-exam-cascade-mutations.mjs';
import {buildSubjectSettingsRevisionMutations} from '../src/v47/subject-settings-revision-mutations.mjs';
import {buildAssessmentSettingsRevisionMutations} from '../src/v47/assessment-settings-revision-mutations.mjs';
import {buildSubjectCascadeMutations,buildMemberCascadeMutations} from '../src/v47/subject-member-cascade-mutations.mjs';
import {buildStudentCascadeMutations} from '../src/v47/student-cascade-mutations.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createSchoolStudent} from './student-service.mjs';
import {renameStudentWithRosterManifest} from './student-roster-transaction.mjs';
import {loadMathAssessmentDraft,saveMathAssessmentDraft} from './primary-assessment-math-draft.mjs';
import {readLocalAssessmentSource,saveLocalAssessmentSource,LOCAL_SOURCE_REVISION} from './primary-assessment-local-source.mjs';
import {loadAssignedPrimarySubjects,loadPrimaryTeacherWorksheet,loadAdminAssessmentWorksheet,loadPrimaryEntrySubjects,loadPrimaryEntryWorksheet} from './primary-assessment-teacher-worksheet.mjs';
import {loadSparkCommittedReport} from './spark-committed-report.mjs';
import {loadSparkDraftReport} from './spark-draft-report.mjs';
import {saveTeacherClassAttendance} from './teacher-class-attendance.mjs';
import {saveSubjectAttendance} from './subject-attendance-service.mjs';
import {readAttendanceNotes,saveAttendanceNotes} from './attendance-notes.mjs';
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import {readFileSync} from 'node:fs';
import {doc,getDoc,setDoc,updateDoc,deleteDoc,deleteField,collection,getDocs,serverTimestamp,writeBatch,runTransaction,getDocFromServer,getDocsFromServer,query,where,orderBy,limit,startAfter} from 'firebase/firestore';
const rules=readFileSync(new URL('./firestore.rules',import.meta.url),'utf8');
const env=await initializeTestEnvironment({projectId:'smss-v47-emulator-tests',firestore:{rules,host:'127.0.0.1',port:8187}});
const db=(uid)=>env.authenticatedContext(uid).firestore();
const anon=env.unauthenticatedContext().firestore();
const student=(database,sid)=>doc(database,'schools',sid,'students','student_1');
const mark=(database,sid)=>doc(database,'schools',sid,'marks','final:student_1:math');
const attendance=(database,sid)=>doc(database,'schools',sid,'attendance','2026-11-18_student_1');
try{
 await env.withSecurityRulesDisabled(async context=>{
  const admin=context.firestore();
  await setDoc(doc(admin,'v47_super_admins','root_super'),{active:true});
  for(const sid of ['12345678','87654321']){
   await setDoc(doc(admin,'schools',sid),{id:sid,name:'School '+sid,iemisCode:sid,active:true});
   for(const [uid,role,active] of [['admin_'+sid,'school_admin',true],['teacher_'+sid,'teacher',true],['viewer_'+sid,'viewer',true],['inactive_'+sid,'viewer',false]]){
    await setDoc(doc(admin,'schools',sid,'members',uid),{uid,schoolId:sid,role,active});
   }
   await setDoc(doc(admin,'schools',sid,'students','student_1'),{name:'Student',class:'10',schoolId:sid});
   await setDoc(doc(admin,'schools',sid,'subjects','math'),{schoolId:sid,name:'Mathematics',class:'10',active:true});
   await setDoc(doc(admin,'schools',sid,'subject_assignments','student_1:math'),{schoolId:sid,studentId:'student_1',subjectId:'math',class:'10'});
   await setDoc(doc(admin,'schools',sid,'marks','final:student_1:math'),{schoolId:sid,studentId:'student_1',subjectId:'math',class:'10',term:'final',theory:10,practical:0});
   await setDoc(doc(admin,'schools',sid,'attendance','2026-11-18_student_1'),{schoolId:sid,studentId:'student_1',class:'10',date:'2026-11-18',present:true});
   // CDC per-student evidence is read-only until its full V46 schema is reviewed.
   await setDoc(doc(admin,'schools',sid,'cdc_observations','obs_1'),{schoolId:sid,studentId:'student_1',subject:'math',period:'final',level:'Achieved'});
  }
  await setDoc(doc(admin,'schools','11223344'),{id:'11223344',name:'Inactive School',iemisCode:'11223344',active:false});
  await setDoc(doc(admin,'schools','11223344','members','viewer_12345678'),{uid:'viewer_12345678',schoolId:'11223344',role:'viewer',active:true});
  await setDoc(doc(admin,'schools','12345678','members','forged_user'),{uid:'someone_else',schoolId:'12345678',role:'viewer',active:true});
 });
 const viewer=db('viewer_12345678'),teacher=db('teacher_12345678'),admin=db('admin_12345678'),superDb=db('root_super');
 // Isolated subject attendance: never alters existing daily records.
 const saSid='12345678',saDate='2026-11-18';
 const saRef=(f,sid=saSid)=>doc(f,'schools',sid,'subject_attendance','10','subjects','math','days',saDate,'students','student_1');
 const saInput={classId:'10',subjectId:'math',date:saDate,studentId:'student_1',status:'leave',remark:'Approved leave',expectedRevision:0};
 const saActor=(uid,role)=>({uid,role,schoolId:saSid,active:true});
 const saArgs={db:admin,api:{doc,runTransaction},actor:saActor('admin_'+saSid,'school_admin'),schoolId:saSid,input:saInput,assertCurrent:()=>{}};
 const dailyBefore=(await getDoc(attendance(admin,saSid))).data();
 await assertSucceeds(saveSubjectAttendance(saArgs));
 assert.equal((await getDoc(saRef(viewer))).data().status,'leave');
 await assert.rejects(saveSubjectAttendance(saArgs),/revision changed/);
 const saTeacherArgs={...saArgs,db:teacher,actor:saActor('teacher_'+saSid,'teacher'),input:{...saInput,status:'present',remark:'',expectedRevision:1}};
 await assertFails(saveSubjectAttendance(saTeacherArgs));
 await env.withSecurityRulesDisabled(async ctx=>{
  await setDoc(doc(ctx.firestore(),'schools',saSid,'teacher_assignments',saSid+':teacher_'+saSid+':10:math'),{schoolId:saSid,uid:'teacher_'+saSid,classId:'10',subjectId:'math',active:true});
 });
 await assertSucceeds(saveSubjectAttendance(saTeacherArgs));
 const saSaved=(await getDoc(saRef(admin))).data();
 assert.equal(saSaved.status,'present');assert.equal(saSaved.revision,2);
 await assertFails(updateDoc(saRef(viewer),{status:'absent',revision:3,updatedBy:'viewer_'+saSid}));
 await assertFails(updateDoc(saRef(teacher),{classId:'9',revision:3}));
 await assertFails(updateDoc(saRef(admin),{status:'unknown',revision:3}));
 await assertFails(getDoc(saRef(db('admin_87654321'))));
 await assertFails(deleteDoc(saRef(admin)));
 await assert.rejects(saveSubjectAttendance({...saArgs,input:{...saInput,subjectId:123}}),/Invalid academic subject/);
 await assert.rejects(saveSubjectAttendance({...saArgs,input:{...saInput,date:'2026-02-30'}}),/Invalid ISO date/);
 await assertFails(updateDoc(saRef(admin),{status:'leave',remark:'x'.repeat(301),revision:3,updatedBy:'admin_'+saSid}));
 await assertFails(updateDoc(saRef(admin),{status:'leave',revision:4,updatedBy:'admin_'+saSid}));
 await assertFails(updateDoc(saRef(admin),{status:'leave',revision:3,updatedBy:'teacher_'+saSid}));
 const noEnrollment=doc(admin,'schools',saSid,'subject_attendance','10','subjects','math','days','2026-11-19','students','student_1');
 await env.withSecurityRulesDisabled(async ctx=>{
  await deleteDoc(doc(ctx.firestore(),'schools',saSid,'subject_assignments','student_1:math'));
 });
 try{
  await assertFails(setDoc(noEnrollment,{schoolId:saSid,classId:'10',subjectId:'math',date:'2026-11-19',studentId:'student_1',status:'leave',remark:'',revision:1,updatedBy:'admin_'+saSid}));
 }finally{
  await env.withSecurityRulesDisabled(async ctx=>await setDoc(doc(ctx.firestore(),'schools',saSid,'subject_assignments','student_1:math'),{schoolId:saSid,studentId:'student_1',subjectId:'math',class:'10'}));
 }
 assert.deepEqual((await getDoc(attendance(admin,saSid))).data(),dailyBefore);
 // Restore the original fixture's unassigned teacher state for later regression checks.
 await env.withSecurityRulesDisabled(async ctx=>{
  await deleteDoc(doc(ctx.firestore(),'schools',saSid,'teacher_assignments',saSid+':teacher_'+saSid+':10:math'));
  await deleteDoc(saRef(ctx.firestore()));
 });
 console.log('PASS subject attendance isolated from daily, Leave, assigned teacher, stale revision, Viewer and tenant denial');
 // Activity telemetry is a narrow self-only exception, not academic permission.
 const activity=(db,sid,uid)=>doc(db,'schools',sid,'dashboard_activity',uid);
 const activityPayload=(sid,uid)=>({schoolId:sid,uid,lastSeen:serverTimestamp()});
 const self=activity(viewer,'12345678','viewer_12345678');
 await assertSucceeds(setDoc(self,activityPayload('12345678','viewer_12345678')));
 await assertFails(setDoc(self,activityPayload('12345678','viewer_12345678'))); // rate limit
 await assertFails(setDoc(activity(viewer,'12345678','teacher_12345678'),activityPayload('12345678','teacher_12345678')));
 await assertFails(setDoc(activity(viewer,'87654321','viewer_12345678'),activityPayload('87654321','viewer_12345678')));
 await assertFails(setDoc(activity(anon,'12345678','viewer_12345678'),activityPayload('12345678','viewer_12345678')));
 await assertFails(setDoc(activity(teacher,'12345678','teacher_12345678'),{...activityPayload('12345678','teacher_12345678'),role:'school_admin'}));
 await assertFails(setDoc(activity(teacher,'12345678','teacher_12345678'),{schoolId:'12345678',uid:'teacher_12345678',lastSeen:new Date()}));
 await assertFails(getDocs(collection(viewer,'schools','12345678','dashboard_activity')));
 await assertFails(getDocs(collection(db('admin_87654321'),'schools','12345678','dashboard_activity')));
 await assertSucceeds(getDocs(collection(admin,'schools','12345678','dashboard_activity')));
 await assertFails(deleteDoc(self));
 await env.withSecurityRulesDisabled(async context=>{
  await setDoc(activity(context.firestore(),'12345678','viewer_12345678'),{schoolId:'12345678',uid:'viewer_12345678',lastSeen:new Date(Date.now()-16*60*1000)});
 });
 await assertSucceeds(setDoc(self,activityPayload('12345678','viewer_12345678')));
 // Actual Spark Web SDK private draft report with synthetic primary school data.
 const reportSid='12345678',reportUid='admin_12345678',reportId='1_reportmath_final';
 await env.withSecurityRulesDisabled(async ctx=>{
  const f=ctx.firestore(),root=['schools',reportSid];
  await setDoc(doc(f,...root,'students','report_s1'),{schoolId:reportSid,class:'1',name:'Report Student',active:true});
  await setDoc(doc(f,...root,'subjects','reportmath'),{schoolId:reportSid,class:'1',name:'Mathematics',creditHour:4,active:true});
  await setDoc(doc(f,...root,'mark_settings',reportId),{id:reportId,schoolId:reportSid,classId:'1',subjectId:'reportmath',examId:'final',active:true,components:[{key:'count',name:'No. of Learning Achievement',fullMarks:5},{key:'got',name:'Obtained Learning Achievement',fullMarks:20}]});
  await setDoc(doc(f,...root,'class_mark_drafts',reportId),{format:'smss-v47-complete-class-draft-v1',state:'draft',schoolId:reportSid,classId:'1',subjectId:'reportmath',examId:'final',settingsId:reportId,rosterCount:1,revision:1,updatedBy:reportUid,updatedAt:serverTimestamp(),entries:[{studentId:'report_s1',isAbsent:false,values:{count:5,got:18},totalObtained:23}]});
 });
 const reportArgs={db:admin,api:{doc,getDocFromServer,getDocsFromServer,collection,query,where,orderBy,limit,startAfter,runTransaction},
  auth:{currentUser:{uid:reportUid}},actor:{uid:reportUid,role:'school_admin',schoolId:reportSid,active:true},schoolId:reportSid,classNo:'1',term:'final',assertCurrent:()=>{}};
 const preview=await loadSparkDraftReport(reportArgs);
 if(preview.summary.rows[0].gpa!==4||preview.publicationAllowed!==false||!preview.draftPreview)throw Error('Private Spark report GPA or preview guard incorrect');
 await assertFails(getDoc(doc(viewer,'schools',reportSid,'class_mark_drafts',reportId)));
 await assertFails(getDoc(doc(db('admin_87654321'),'schools',reportSid,'class_mark_drafts',reportId)));
 console.log('PASS actual Web SDK Spark private draft report and cross-school/Viewer deny');
 const reportScope={schoolId:reportSid,classId:'1',subjectId:'reportmath',examId:'final'};
 const sha=v=>createHash('sha256').update(v).digest('hex');
 const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
 const reportKey=sha(JSON.stringify(['1','reportmath','final']));
 const reportComponents=[{key:'count',name:'No. of Learning Achievement',fullMarks:5},{key:'got',name:'Obtained Learning Achievement',fullMarks:20}];
 const reportEntries=[{studentId:'report_s1',isAbsent:false,values:{count:5,got:18},totalObtained:23}];
 const reportView={...reportScope,publicationId:'pub_report01',digest:'a'.repeat(64),rosterCount:1,format:'smss-v47-official-read-view-v1',entries:reportEntries,
  contentDigest:sha(JSON.stringify(canonical([{index:0,count:1,firstStudentId:'report_s1',lastStudentId:'report_s1',entries:reportEntries}]))),
  settingsDigest:sha(JSON.stringify(canonical({...reportScope,components:reportComponents})))};
 const reportViewPath=f=>doc(f,'schools',reportSid,'official_read_views',reportKey);
 const pointerPath=f=>doc(f,'schools',reportSid,'official_marks_pointers',reportKey);
 await env.withSecurityRulesDisabled(async ctx=>{
  const f=ctx.firestore();await setDoc(reportViewPath(f),reportView);await setDoc(pointerPath(f),{...reportScope,publicationId:reportView.publicationId,digest:reportView.digest,contentDigest:reportView.contentDigest,settingsDigest:reportView.settingsDigest,rosterCount:1});
 });
 const viewArgs={...reportArgs,db:viewer,auth:{currentUser:{uid:'viewer_12345678'}},actor:{...reportArgs.actor,uid:'viewer_12345678',role:'viewer'}};
 for(const opts of [reportArgs,viewArgs,{...reportArgs,db:teacher,auth:{currentUser:{uid:'teacher_12345678'}},actor:{...reportArgs.actor,uid:'teacher_12345678',role:'teacher'}}]){
  const result=await loadSparkCommittedReport(opts);
  if(!result.committedViewPreview||result.summary.rows[0].gpa!==4||result.publicationAllowed!==false)throw Error('Spark committed view GPA or preview guard mismatch');
 }
 // A valid-looking modified row with the old digest must fail the report.
 await env.withSecurityRulesDisabled(async ctx=>{await updateDoc(reportViewPath(ctx.firestore()),{entries:[{...reportEntries[0],values:{count:5,got:17},totalObtained:22}]})});
 let blocked=false;try{await loadSparkCommittedReport(viewArgs)}catch(e){if(!/content digest mismatch/.test(e.message))throw e;blocked=true}
 if(!blocked)throw Error('Modified read view must not render');
 await env.withSecurityRulesDisabled(async ctx=>{await setDoc(reportViewPath(ctx.firestore()),reportView);await updateDoc(pointerPath(ctx.firestore()),{publicationId:'pub_report02'})});
 await assertFails(getDocFromServer(reportViewPath(viewer)));
 console.log('PASS actual Spark committed report for Admin, Teacher and Viewer, content tamper and stale pointer blocked');
 // 1 Anonymous reads denied
 await assertFails(getDoc(student(anon,'12345678')));
 // 2 Anonymous writes denied
 await assertFails(setDoc(student(anon,'12345678'),{name:'bad'}));
 // 3 Active viewer reads own school
 await assertSucceeds(getDoc(student(viewer,'12345678')));
 // 4 Cross-school read denied
 await assertFails(getDoc(student(viewer,'87654321')));
 // 5 Cross-school write denied
 await assertFails(setDoc(student(admin,'87654321'),{name:'bad'}));
 // 6 Viewer writes denied
 await assertFails(updateDoc(student(viewer,'12345678'),{name:'bad'}));
 // 7 Teacher marks write denied until assignment rules implemented
 await assertFails(updateDoc(mark(teacher,'12345678'),{theory:30}));
 // 8 Teacher attendance write denied
 await assertFails(updateDoc(attendance(teacher,'12345678'),{present:false}));
 // 9 School admin can update own marks
 await assertFails(updateDoc(mark(admin,'12345678'),{theory:30}));
 // 10 School admin cannot delete
 await assertFails(deleteDoc(mark(admin,'12345678')));
 // 11 Inactive membership denied
 await assertFails(getDoc(student(db('inactive_12345678'),'12345678')));
 // 12 Inactive school denied
 await assertFails(getDoc(doc(viewer,'schools','11223344','students','student_1')));
 // 13 Forged uid membership denied
 await assertFails(getDoc(student(db('forged_user'),'12345678')));
 // 14 Super Admin can create only inactive school
 await assertSucceeds(setDoc(doc(superDb,'schools','22334455'),{id:'22334455',name:'New School',iemisCode:'22334455',active:false}));
 await assertFails(setDoc(doc(superDb,'schools','33445566'),{id:'33445566',name:'Bad School',iemisCode:'33445566',active:true}));
 // 15 Self-provision Super Admin denied
 await assertFails(setDoc(doc(viewer,'v47_super_admins','viewer_12345678'),{active:true}));
 // 16 Arbitrary nested paths denied
 await assertFails(getDoc(doc(viewer,'schools','12345678','students','student_1','private','x')));
 // 17 Cross-school query denied
 await assertFails(getDocs(collection(viewer,'schools','87654321','students')));
 // 18 Own-school query allowed
 await assertSucceeds(getDocs(collection(viewer,'schools','12345678','students')));
 // CDC observations stay private to their school. Saved ones never change; only the School Admin
 // of that school may delete one (asked by the owner 2026-12-24).
 const ownCdc=doc(viewer,'schools','12345678','cdc_observations','obs_1');
 await assertSucceeds(getDoc(ownCdc));
 // Teachers read CDC only for their assigned class/subject: an unfiltered Teacher list is denied.
 await assertFails(getDocs(collection(teacher,'schools','12345678','cdc_observations')));
 await assertSucceeds(getDocs(query(collection(viewer,'schools','12345678','cdc_observations'),where('schoolId','==','12345678'))));
 await assertFails(getDoc(doc(viewer,'schools','87654321','cdc_observations','obs_1')));
 await assertFails(getDoc(doc(anon,'schools','12345678','cdc_observations','obs_1')));
 await assertFails(setDoc(doc(admin,'schools','12345678','cdc_observations','new_observation'),{schoolId:'12345678',studentId:'student_1'}));
 await assertFails(updateDoc(doc(admin,'schools','12345678','cdc_observations','obs_1'),{level:'Changed'}));
 for(const other of [viewer,teacher,anon])await assertFails(deleteDoc(doc(other,'schools','12345678','cdc_observations','obs_1')));
 await assertFails(deleteDoc(doc(admin,'schools','87654321','cdc_observations','obs_1')));
 await assertSucceeds(deleteDoc(doc(admin,'schools','12345678','cdc_observations','obs_1')));
 await assertFails(setDoc(doc(viewer,'schools','12345678','cdc_observations','new_observation'),{schoolId:'12345678'}));
 // Real SDK source-bound assessment Draft: existing reportmath and report_s1
 // fixtures are Class 1. Only synthetic teacher data is written.
 {
  const sid='12345678',uid='teacher_12345678',root=['schools',sid],subjectId='reportmath',studentId='report_s1';
  await env.withSecurityRulesDisabled(async ctx=>{
   await setDoc(doc(ctx.firestore(),...root,'teacher_assignments',sid+':'+uid+':1:'+subjectId),{schoolId:sid,uid,classId:'1',subjectId,active:true});
  });
  const api={doc,getDocFromServer,getDocsFromServer,getDoc,getDocs,collection,query,where,orderBy,limit,startAfter,runTransaction,serverTimestamp};
  const actor={uid,schoolId:sid,role:'teacher',active:true},auth={currentUser:{uid}},assertCurrent=()=>{};
  const catalogue=JSON.parse(readFileSync(new URL('./primary-assessment-reference-2083.json',import.meta.url),'utf8'));
  const model=await loadPrimaryTeacherWorksheet({db:teacher,api,actor,schoolId:sid,grade:'1',subjectId,catalogue,assertCurrent});
  const args={db:teacher,api,actor,auth,model,studentId,themeIndex:0,assertCurrent};
  assert.equal(await loadMathAssessmentDraft(args),null);
  const ratings='3'+'_'.repeat(model.themes[0].count-1);
  const first=await saveMathAssessmentDraft({...args,ratings,date:'2083-08-10',expectedRevision:0});
  assert.equal(first.revision,1);
  assert.equal((await loadMathAssessmentDraft(args)).ratings,ratings);
  await assert.rejects(saveMathAssessmentDraft({...args,ratings,date:'2083-08-11',expectedRevision:0}),/revision changed/);
  await assert.rejects(saveMathAssessmentDraft({...args,ratings:'5'.repeat(ratings.length),date:'2083-08-11',expectedRevision:1}),/Invalid/);
  const second=await saveMathAssessmentDraft({...args,ratings:'4'.repeat(ratings.length),date:'2083-08-11',expectedRevision:1});
  assert.equal(second.revision,2);
  const theme=model.themes[0];
  const themeId=createHash('sha256').update(JSON.stringify(['ad2e3b96a22601fed9d956397a98c564b3ffb768','1',theme.theme,theme.sourceRows])).digest('hex');
  const parts=[...root,'teacher_assessment_drafts',uid,'classes','1','subjects',subjectId,'students',studentId,'themes',themeId];
  await assertFails(getDoc(doc(viewer,...parts)));
  // Same-school Admin review is now explicitly read-only, not teacher impersonation.
  await assertSucceeds(getDoc(doc(admin,...parts)));
  const reviewActor={uid:'admin_'+sid,schoolId:sid,role:'school_admin',active:true};
  const reviewModel=await loadAdminAssessmentWorksheet({db:admin,api,actor:reviewActor,schoolId:sid,grade:'1',subjectId,studentId,teacherUid:uid,catalogue,assertCurrent});
  const reviewArgs={db:admin,api,actor:reviewActor,auth:{currentUser:{uid:reviewActor.uid}},model:reviewModel,studentId,themeIndex:0,reviewTeacherUid:uid,assertCurrent};
  assert.equal((await loadMathAssessmentDraft(reviewArgs)).ratings,'4'.repeat(ratings.length));
  await assert.rejects(saveMathAssessmentDraft({...reviewArgs,ratings,date:'2083-08-11',expectedRevision:2}),/Verified assigned/);
  await assertFails(updateDoc(doc(admin,...parts),{ratings,revision:3,updatedAt:serverTimestamp()}));
  await assertFails(deleteDoc(doc(admin,...parts)));
  await assertFails(getDocs(collection(admin,...parts.slice(0,-1))));
  await assertFails(getDoc(doc(db('admin_87654321'),...parts)));
  await assertFails(getDoc(doc(anon,...parts)));
  const original=(await getDoc(doc(teacher,...parts))).data();
  // Admin can fill own source-bound draft without impersonating an assigned teacher.
  const ownArgs={db:admin,api,actor:reviewActor,auth:{currentUser:{uid:reviewActor.uid}},schoolId:sid,grade:'1',subjectId,catalogue,assertCurrent};
  const ownSubjects=await loadPrimaryEntrySubjects({...ownArgs,includeUnavailable:true});
  assert.ok(ownSubjects.some(s=>s.id===subjectId&&s.sourceReady));
  const ownModel=await loadPrimaryEntryWorksheet(ownArgs);
  const own={...ownArgs,model:ownModel,studentId,themeIndex:0};
  const ownParts=[...root,'admin_assessment_drafts',reviewActor.uid,'classes','1','subjects',subjectId,'students',studentId,'themes',themeId];
  assert.equal(await loadMathAssessmentDraft(own),null);
  const adminSaved=await saveMathAssessmentDraft({...own,ratings,date:'2083-08-11',expectedRevision:0});
  assert.equal(adminSaved.revision,1);assert.equal((await loadMathAssessmentDraft(own)).ratings,ratings);
  assert.deepEqual((await getDoc(doc(teacher,...parts))).data(),original);
  await assert.rejects(saveMathAssessmentDraft({...own,ratings,date:'2083-08-11',expectedRevision:0}),/revision changed/);
  await assertFails(getDoc(doc(teacher,...ownParts)));await assertFails(getDoc(doc(viewer,...ownParts)));
  await assertFails(getDoc(doc(db('admin_87654321'),...ownParts)));await assertFails(getDoc(doc(anon,...ownParts)));
  await assertFails(deleteDoc(doc(admin,...ownParts)));await assertFails(getDocs(collection(admin,...ownParts.slice(0,-1))));
  await assertFails(updateDoc(doc(admin,...ownParts),{ratings:'9',revision:2,updatedAt:serverTimestamp()}));
  await assertFails(setDoc(doc(admin,...ownParts.slice(0,-1),'b'.repeat(64)),{...(await getDoc(doc(admin,...ownParts))).data(),themeId:'b'.repeat(64),teacherUid:uid,updatedAt:serverTimestamp()}));
  await env.withSecurityRulesDisabled(async ctx=>deleteDoc(doc(ctx.firestore(),...ownParts)));
  console.log('PASS Admin own assessment draft save/reload, teacher unchanged, cross-tenant and role isolation');
  await assertFails(setDoc(doc(admin,...parts.slice(0,-1),'a'.repeat(64)),{...original,themeId:'a'.repeat(64),revision:1,updatedAt:serverTimestamp()}));
  assert.equal((await getDoc(doc(teacher,...parts))).data().revision,2);
  await assertFails(getDoc(doc(db('teacher_87654321'),...parts)));
  await assertFails(updateDoc(doc(teacher,...parts),{ratings:'9',revision:3,updatedAt:serverTimestamp()}));
  await assertFails(deleteDoc(doc(teacher,...parts)));
  await env.withSecurityRulesDisabled(async ctx=>{
   await updateDoc(doc(ctx.firestore(),...root,'teacher_assignments',sid+':'+uid+':1:'+subjectId),{active:false});
  });
  await assertFails(getDoc(doc(teacher,...parts)));
  await assertFails(getDoc(doc(admin,...parts)));
  await assert.rejects(loadAdminAssessmentWorksheet({db:admin,api,actor:reviewActor,schoolId:sid,grade:'1',subjectId,studentId,teacherUid:uid,catalogue,assertCurrent}),/Active assigned/);
  await assertFails(updateDoc(doc(teacher,...parts),{ratings,revision:3,updatedAt:serverTimestamp()}));
  console.log('PASS assessment Draft save/reload, assigned teacher, read-only Admin review, revoked assignment and other-school isolation');
 }
 // Local source and local draft: exercise all five grade boundaries with real rules.
 {
  const sid='12345678',uid='teacher_'+sid,root=['schools',sid],api={doc,getDocFromServer,getDocsFromServer,getDoc,getDocs,collection,query,where,orderBy,limit,startAfter,runTransaction,serverTimestamp};
  const assertCurrent=()=>{},catalogue=JSON.parse(readFileSync(new URL('./primary-assessment-reference-2083.json',import.meta.url),'utf8'));
  const actor={uid,schoolId:sid,role:'teacher',active:true},reviewActor={uid:'admin_'+sid,schoolId:sid,role:'school_admin',active:true};
  const sourceText='# स्थानीय थिम\nपहिलो उपलब्धि\nदोस्रो उपलब्धि\n# अर्को थिम\nतेस्रो उपलब्धि',sourceLabel='Synthetic local curriculum 2083';
  for(const grade of ['1','2','3','4','5']){
   const subjectId='localtest_'+grade,studentId='localstudent_'+grade,assignment=sid+':'+uid+':'+grade+':'+subjectId;
   const sourcePath=[...root,'primary_local_curricula',grade+'_'+subjectId];
   const base={api,schoolId:sid,grade,subjectId,assertCurrent,catalogue};
   const teacherArgs={...base,actor,db:teacher,auth:{currentUser:{uid}}};
   const adminArgs={...base,actor:reviewActor,db:admin,auth:{currentUser:{uid:reviewActor.uid}}};
   const cleanup=[];
   try{
    await env.withSecurityRulesDisabled(async ctx=>{
     const f=ctx.firestore();for(const [p,d] of [[['subjects',subjectId],{schoolId:sid,class:grade,name:'हाम्रो धुनिबेँशी',active:true}],[['students',studentId],{schoolId:sid,class:grade,name:'Synthetic local student',active:true}],[['teacher_assignments',assignment],{schoolId:sid,uid,classId:grade,subjectId,active:true}]]){await setDoc(doc(f,...root,...p),d);cleanup.push([...root,...p])}
    });
    assert.equal(await readLocalAssessmentSource(teacherArgs),null);
    assert.ok(!(await loadAssignedPrimarySubjects(teacherArgs)).some(s=>s.id===subjectId));
    await assert.rejects(saveLocalAssessmentSource({...teacherArgs,sourceText,sourceLabel}),/School Admin/);
    const source=await saveLocalAssessmentSource({...adminArgs,sourceText,sourceLabel});cleanup.push(sourcePath);
    assert.deepEqual(source.map(t=>t.fullMarks),[8,4]);
    await assert.rejects(saveLocalAssessmentSource({...adminArgs,sourceText,sourceLabel}),/already registered/);
    assert.equal((await readLocalAssessmentSource(teacherArgs)).rows[0].count,2);
    assert.ok((await loadAssignedPrimarySubjects(teacherArgs)).some(s=>s.id===subjectId));
    await assertFails(getDoc(doc(viewer,...sourcePath)));await assertFails(getDoc(doc(db('admin_87654321'),...sourcePath)));
    await assertFails(updateDoc(doc(admin,...sourcePath),{sourceText:'# Changed\nChanged'}));await assertFails(deleteDoc(doc(admin,...sourcePath)));
    const model=await loadPrimaryTeacherWorksheet(teacherArgs);
    const args={...teacherArgs,model,studentId,themeIndex:0};
    const hash=createHash('sha256').update(JSON.stringify([LOCAL_SOURCE_REVISION,grade,model.themes[0].theme,model.themes[0].sourceRows])).digest('hex');
    const draftPath=[...root,'teacher_assessment_drafts',uid,'classes',grade,'subjects',subjectId,'students',studentId,'themes',hash];
    assert.equal(await loadMathAssessmentDraft(args),null);
    const saved=await saveMathAssessmentDraft({...args,ratings:'34',date:'2083-08-10',rowDates:'2083-08-102083-08-11',expectedRevision:0});cleanup.push(draftPath);
    assert.equal(saved.ratings,'34');assert.equal((await loadMathAssessmentDraft(args)).rowDates,'2083-08-102083-08-11');
    const raw=(await getDoc(doc(teacher,...draftPath))).data();assert.equal(raw.format,'smss-v47-primary-local-draft-v1');assert.equal(raw.sourceRevision,LOCAL_SOURCE_REVISION);
    const reviewModel=await loadAdminAssessmentWorksheet({...adminArgs,studentId,teacherUid:uid});
    assert.equal((await loadMathAssessmentDraft({...adminArgs,model:reviewModel,studentId,themeIndex:0,reviewTeacherUid:uid})).ratings,'34');
    await assertFails(getDoc(doc(viewer,...draftPath)));await assertFails(getDoc(doc(db('teacher_87654321'),...draftPath)));await assertFails(updateDoc(doc(admin,...draftPath),{ratings:'44',revision:2,updatedAt:serverTimestamp()}));
    await env.withSecurityRulesDisabled(async ctx=>updateDoc(doc(ctx.firestore(),...root,'teacher_assignments',assignment),{active:false}));
    await assertFails(getDoc(doc(teacher,...sourcePath)));await assertFails(getDoc(doc(teacher,...draftPath)));await assertFails(getDoc(doc(admin,...draftPath)));
    console.log('PASS school-local curriculum class '+grade+': source save, assignment, ratings, dates, immutable source and tenant isolation');
   }finally{await env.withSecurityRulesDisabled(async ctx=>{for(const p of cleanup.reverse())await deleteDoc(doc(ctx.firestore(),...p))})}
  }
 }
 // 19 Unauthorized school listing denied
 await assertFails(getDocs(collection(viewer,'schools')));
 // 20 Super Admin school listing allowed
 await assertSucceeds(getDocs(collection(superDb,'schools')));
 // 21 Teacher can read own marks
 await assertSucceeds(getDoc(mark(teacher,'12345678')));
 // 22 Viewer cannot write marks
 await assertFails(updateDoc(mark(viewer,'12345678'),{theory:99}));
 // 23 Viewer cannot write attendance
 await assertFails(updateDoc(attendance(viewer,'12345678'),{present:false}));
 // 24 Teacher cannot edit student details
 await assertFails(updateDoc(student(teacher,'12345678'),{name:'Changed'}));
 // 25 School admin can update own attendance
 await assertSucceeds(updateDoc(attendance(admin,'12345678'),{present:false}));
 // 26 School admin cannot remove student
 await assertFails(deleteDoc(student(admin,'12345678')));
 // 27 School admin cannot change membership roles
 await assertFails(updateDoc(doc(admin,'schools','12345678','members','viewer_12345678'),{role:'school_admin'}));
 // 28 Viewer cannot list memberships
 await assertFails(getDocs(collection(viewer,'schools','12345678','members')));
 // 29 School admin can list own memberships
 await assertSucceeds(getDocs(collection(admin,'schools','12345678','members')));
 // 30 School admin cannot list other school's memberships
 await assertFails(getDocs(collection(admin,'schools','87654321','members')));
 // 31 Viewer cannot create arbitrary collection documents
 await assertFails(setDoc(doc(viewer,'schools','12345678','private','x'),{secret:true}));
 // 32 Viewer cannot write own membership
 await assertFails(updateDoc(doc(viewer,'schools','12345678','members','viewer_12345678'),{role:'school_admin'}));
 // 33 Teacher cannot read another school's marks
 await assertFails(getDoc(mark(teacher,'87654321')));
 // 34 Teacher cannot read another school's attendance
 await assertFails(getDoc(attendance(teacher,'87654321')));
 // 35 School admin cannot create active school
 await assertFails(setDoc(doc(admin,'schools','44556677'),{id:'44556677',name:'Admin New',iemisCode:'44556677',active:false}));
 // 36 Super Admin cannot delete school
 await assertFails(deleteDoc(doc(superDb,'schools','12345678')));
 // 37 Super Admin can activate a school
 await assertSucceeds(updateDoc(doc(superDb,'schools','22334455'),{active:true}));
 // 38 Super Admin cannot alter school ID on update
 await assertFails(updateDoc(doc(superDb,'schools','12345678'),{id:'87654321'}));
 // 39 Anonymous school listing denied
 await assertFails(getDocs(collection(anon,'schools')));
 // 40 Viewer cannot read Super Admin registry
 await assertFails(getDoc(doc(viewer,'v47_super_admins','root_super')));
 // 41 School admin can read school registry entry
 await assertSucceeds(getDoc(doc(admin,'schools','12345678')));
 // 42 School admin cannot read other school registry entry
 await assertFails(getDoc(doc(admin,'schools','87654321')));
 // 43 Viewer cannot delete marks
 await assertFails(deleteDoc(mark(viewer,'12345678')));
 // 44 Teacher cannot delete attendance
 await assertFails(deleteDoc(attendance(teacher,'12345678')));
 // 45 School admin can create own student
 await assertSucceeds(setDoc(doc(admin,'schools','12345678','students','student_2'),{name:'New Student',class:'10',schoolId:'12345678'}));
 // Preserve historical student metadata without expanding role permissions.
 const historicalFields={iemisCode:'12345678',school:'Synthetic School',sourceClass:'Class 10',sourceSerialNo:'0008',age:'14',isTransferred:'No',optionalSubject1:'Optional Mathematics',optionalSubject2:'Computer Science'};
 const legacyStudent=doc(admin,'schools','12345678','students','student_2');
 await assertSucceeds(updateDoc(legacyStudent,historicalFields));
 const checkedStudent=await assertSucceeds(getDoc(legacyStudent));
 for(const [field,value] of Object.entries(historicalFields))assert.equal(checkedStudent.data()[field],value);
 await assertFails(updateDoc(legacyStudent,{iemisCode:'87654321'}));
 await assertFails(updateDoc(legacyStudent,{age:14}));
 await assertFails(updateDoc(legacyStudent,{sourceSerialNo:'x'.repeat(31)}));
 await assertFails(updateDoc(legacyStudent,{studentPortalCode:'synthetic-private-code'}));
 await assertFails(updateDoc(legacyStudent,{class:'9'}));
 await assertFails(updateDoc(doc(viewer,'schools','12345678','students','student_2'),{optionalSubject1:'Unauthorized'}));
 await assertFails(updateDoc(doc(teacher,'schools','12345678','students','student_2'),{optionalSubject1:'Unauthorized'}));
 await assertFails(updateDoc(doc(admin,'schools','87654321','students','student_1'),historicalFields));
 console.log('PASS legacy student metadata: tenant isolation, field limits, unchanged enrollment and private code exclusion');

 // 46 School admin cannot create student in other school
 await assertFails(setDoc(doc(admin,'schools','87654321','students','student_2'),{name:'Bad',class:'10',schoolId:'87654321'}));
 // 47 Viewer can read own attendance
 await assertSucceeds(getDoc(attendance(viewer,'12345678')));
 // 48 Viewer cannot read another school's attendance
 await assertFails(getDoc(attendance(viewer,'87654321')));
 // 49 Teacher cannot create marks without assignment authorization
 await assertFails(setDoc(doc(teacher,'schools','12345678','marks','mark_2'),{value:45}));
 // 50 School admin cannot delete staff
 await assertFails(deleteDoc(doc(admin,'schools','12345678','staff','staff_1')));
 // 51 School admin can create inactive teacher
 await assertSucceeds(setDoc(doc(admin,'schools','12345678','members','new_teacher_A'),{uid:'new_teacher_A',schoolId:'12345678',role:'teacher',active:false}));
 // 52 School admin can activate that teacher
 await assertSucceeds(updateDoc(doc(admin,'schools','12345678','members','new_teacher_A'),{active:true}));
 // 53 School admin can create inactive viewer
 await assertSucceeds(setDoc(doc(admin,'schools','12345678','members','new_viewer_A'),{uid:'new_viewer_A',schoolId:'12345678',role:'viewer',active:false}));
 // 54 School admin cannot create another school admin
 await assertFails(setDoc(doc(admin,'schools','12345678','members','evil_admin'),{uid:'evil_admin',schoolId:'12345678',role:'school_admin',active:false}));
 // 55 School admin cannot create an active teacher directly
 await assertFails(setDoc(doc(admin,'schools','12345678','members','active_teacher'),{uid:'active_teacher',schoolId:'12345678',role:'teacher',active:true}));
 // 56 School admin cannot change teacher to school admin
 await assertFails(updateDoc(doc(admin,'schools','12345678','members','new_teacher_A'),{role:'school_admin'}));
 // 57 School admin cannot edit another school's memberships
 await assertFails(updateDoc(doc(admin,'schools','87654321','members','viewer_87654321'),{active:false}));
 // 58 School admin cannot edit own membership
 await assertFails(updateDoc(doc(admin,'schools','12345678','members','admin_12345678'),{active:false}));
 // 59 Viewer cannot create a membership
 await assertFails(setDoc(doc(viewer,'schools','12345678','members','viewer_created'),{uid:'viewer_created',schoolId:'12345678',role:'viewer',active:false}));
 // 60 School admin cannot delete a teacher membership
 await assertFails(deleteDoc(doc(admin,'schools','12345678','members','new_teacher_A')));
 // 61 School admin cannot assign a different uid inside membership
 await assertFails(setDoc(doc(admin,'schools','12345678','members','uid_mismatch'),{uid:'other_uid',schoolId:'12345678',role:'viewer',active:false}));
 // 62 School admin cannot forge membership schoolId
 await assertFails(setDoc(doc(admin,'schools','12345678','members','wrong_school'),{uid:'wrong_school',schoolId:'87654321',role:'viewer',active:false}));
 // 63 School admin cannot assign super_admin role
 await assertFails(setDoc(doc(admin,'schools','12345678','members','new_super'),{uid:'new_super',schoolId:'12345678',role:'super_admin',active:false}));
 // 64 School admin cannot change teacher uid
 await assertFails(updateDoc(doc(admin,'schools','12345678','members','new_teacher_A'),{uid:'changed_uid'}));
 // 65 School admin cannot change teacher schoolId
 await assertFails(updateDoc(doc(admin,'schools','12345678','members','new_teacher_A'),{schoolId:'87654321'}));
 // 66 School admin cannot add unexpected fields
 await assertFails(updateDoc(doc(admin,'schools','12345678','members','new_teacher_A'),{permissions:['all']}));
 // 67 Teacher cannot activate own membership
 await assertFails(updateDoc(doc(teacher,'schools','12345678','members','teacher_12345678'),{active:false}));
 // 68 Viewer cannot deactivate own membership
 await assertFails(updateDoc(doc(viewer,'schools','12345678','members','viewer_12345678'),{active:false}));
 // 69 School admin can deactivate own school's teacher
 await assertSucceeds(updateDoc(doc(admin,'schools','12345678','members','new_teacher_A'),{active:false}));
 // School Admin may change Teacher <-> View Only, one field at a time, never the own or another Admin's role.
 {
  const at=(who,sid,uid)=>doc(who,'schools',sid,'members',uid),target=at(admin,'12345678','new_teacher_A');
  await assertSucceeds(updateDoc(target,{role:'viewer'}));
  assert.deepEqual((await getDoc(target)).data(),{uid:'new_teacher_A',schoolId:'12345678',role:'viewer',active:false});
  await assertFails(updateDoc(target,{role:'teacher',active:true}));
  await assertFails(updateDoc(target,{role:'super_admin'}));
  await assertFails(updateDoc(target,{role:'school_admin'}));
  await assertSucceeds(updateDoc(target,{role:'teacher'}));
  await assertFails(updateDoc(at(admin,'12345678','admin_12345678'),{role:'teacher'}));
  await assertFails(updateDoc(at(admin,'87654321','viewer_87654321'),{role:'teacher'}));
  await assertFails(updateDoc(at(viewer,'12345678','viewer_12345678'),{role:'teacher'}));
  await assertFails(updateDoc(at(teacher,'12345678','viewer_12345678'),{role:'teacher'}));
 }
 // 70 Deactivated teacher membership loses access
 await assertFails(getDoc(student(db('new_teacher_A'),'12345678')));
 // 71 School admin cannot create a student claiming another school
 await assertFails(setDoc(doc(admin,'schools','12345678','students','forged_tenant'),{schoolId:'87654321',name:'Forged'}));
 // 72 School admin cannot reassign student to another school
 await assertFails(updateDoc(student(admin,'12345678'),{schoolId:'87654321'}));
 // 73 School admin cannot create a mark claiming another school
 await assertFails(setDoc(doc(admin,'schools','12345678','marks','forged_tenant'),{schoolId:'87654321',value:10}));
 // 74 School admin cannot reassign mark to another school
 await assertFails(updateDoc(mark(admin,'12345678'),{schoolId:'87654321'}));
 // 75 School admin cannot create attendance claiming another school
 await assertFails(setDoc(doc(admin,'schools','12345678','attendance','forged_tenant'),{schoolId:'87654321',status:'present'}));
 // 76 School admin cannot reassign attendance to another school
 await assertFails(updateDoc(attendance(admin,'12345678'),{schoolId:'87654321'}));
 // 77 School admin cannot create staff claiming another school
 await assertFails(setDoc(doc(admin,'schools','12345678','staff','forged_tenant'),{schoolId:'87654321',name:'Forged'}));
 // 78 School admin can create staff scoped to own school
 await assertSucceeds(setDoc(doc(admin,'schools','12345678','staff','scoped_staff'),{schoolId:'12345678',name:'Staff'}));
 // 79 School admin cannot reassign staff to another school
 await assertFails(updateDoc(doc(admin,'schools','12345678','staff','scoped_staff'),{schoolId:'87654321'}));
 // 80 Viewer cannot modify staff
 await assertFails(updateDoc(doc(viewer,'schools','12345678','staff','scoped_staff'),{name:'Altered'}));
 // 81 Explicit tenant identity cannot be removed from staff
 await assertFails(updateDoc(doc(admin,'schools','12345678','staff','scoped_staff'),{schoolId:null}));
 // 82 Explicit tenant identity cannot be removed using deleteField
 await assertFails(updateDoc(doc(admin,'schools','12345678','staff','scoped_staff'),{schoolId:deleteField()}));
 // 83 School admin can update staff while preserving schoolId
 await assertSucceeds(updateDoc(doc(admin,'schools','12345678','staff','scoped_staff'),{name:'Updated Staff'}));
 // Staff identity protection also applies to direct Web SDK writes.
 const staffProfile=doc(admin,'schools','12345678','staff','protected_staff');
 await assertSucceeds(setDoc(staffProfile,{schoolId:'12345678',staffId:'0001',name:'Staff Profile',email:'teacher@example.invalid'}));
 await assertFails(updateDoc(staffProfile,{staffId:'0002'}));
 await assertFails(updateDoc(staffProfile,{authUid:'forged_uid'}));
 await assertFails(updateDoc(staffProfile,{role:'school_admin'}));
 await assertFails(setDoc(doc(admin,'schools','12345678','staff','forged_link'),{schoolId:'12345678',name:'Forged',authUid:'fake_uid'}));
 const newTeacherUid='staff_link_test_teacher',newTeacherRef=doc(admin,'schools','12345678','members',newTeacherUid);
 await assertSucceeds(runTransaction(admin,async tx=>{
  await tx.get(staffProfile);await tx.get(newTeacherRef);
  tx.set(newTeacherRef,{uid:newTeacherUid,schoolId:'12345678',role:'teacher',active:false});
  tx.update(staffProfile,{authUid:newTeacherUid,email:'teacher@example.invalid'});
 }));
 await assertFails(updateDoc(staffProfile,{email:'different@example.invalid'}));
 await assertFails(updateDoc(staffProfile,{emailId:'different@example.invalid'}));
 await assertFails(updateDoc(staffProfile,{authUid:deleteField()}));
 await assertFails(updateDoc(staffProfile,{authUid:'other_uid'}));
 await assertSucceeds(updateDoc(staffProfile,{phone:'00001234',nameEnglish:'Staff Updated'}));
 console.log('PASS direct Staff writes: protected Employee ID, atomic teacher link, immutable linked email, no role edits');
 // 84 Staff with a different tenant cannot be created by superadmin either
 await assertFails(setDoc(doc(superDb,'schools','12345678','staff','forged_by_super'),{schoolId:'87654321',name:'Bad'}));
 // 85 School Admin creates own school's exam term with tenant identity
 await assertSucceeds(setDoc(doc(admin,'schools','12345678','exams','1st'),{schoolId:'12345678',term:'1st'}));
 // 86 School Admin can list own school's exam terms
 await assertSucceeds(getDocs(collection(admin,'schools','12345678','exams')));
 // 87 Viewer may read terms but cannot create them
 await assertSucceeds(getDoc(doc(viewer,'schools','12345678','exams','1st')));
 await assertFails(setDoc(doc(viewer,'schools','12345678','exams','2nd'),{schoolId:'12345678',term:'2nd'}));
 // 89 Teacher cannot create exam terms
 await assertFails(setDoc(doc(teacher,'schools','12345678','exams','2nd'),{schoolId:'12345678',term:'2nd'}));
 // 90 Cross-school exam create is denied
 await assertFails(setDoc(doc(admin,'schools','87654321','exams','2nd'),{schoolId:'87654321',term:'2nd'}));
 // 91 Forged tenant identity denied
 await assertFails(setDoc(doc(admin,'schools','12345678','exams','2nd'),{schoolId:'87654321',term:'2nd'}));
 // 92 Exam deletion is denied even to School Admin
 await assertFails(deleteDoc(doc(admin,'schools','12345678','exams','1st')));
 // 93 Existing exam term cannot have its tenant identity reassigned
 await assertFails(updateDoc(doc(admin,'schools','12345678','exams','1st'),{schoolId:'87654321'}));
 // 94 Other-school exam reads are denied
 await assertFails(getDocs(collection(admin,'schools','87654321','exams')));
 // 95 Unknown exam term IDs are rejected by Firestore, not just the UI
 await assertFails(setDoc(doc(admin,'schools','12345678','exams','midterm'),{schoolId:'12345678',term:'midterm'}));
 // 96 The term field must match the document ID
 await assertFails(setDoc(doc(admin,'schools','12345678','exams','2nd'),{schoolId:'12345678',term:'final'}));
 // 97 Unrecognized exam fields are rejected
 await assertFails(setDoc(doc(admin,'schools','12345678','exams','2nd'),{schoolId:'12345678',term:'2nd',examName:'Extra'}));
 // 98 Existing term cannot be edited, even by its School Admin
 await assertFails(updateDoc(doc(admin,'schools','12345678','exams','1st'),{term:'2nd'}));
 // 100-105 Assigned teacher may correct scoped marks, but not alter record identity.
 await assertSucceeds(setDoc(doc(admin,'schools','12345678','teacher_assignments','12345678:teacher_12345678:10:math'),{schoolId:'12345678',uid:'teacher_12345678',classId:'10',subjectId:'math',active:false}));
 await assertFails(updateDoc(mark(teacher,'12345678'),{theory:31}));
 await assertSucceeds(updateDoc(doc(admin,'schools','12345678','teacher_assignments','12345678:teacher_12345678:10:math'),{active:true}));
 await assertFails(updateDoc(mark(teacher,'12345678'),{theory:31}));
 await assertFails(updateDoc(mark(teacher,'12345678'),{studentId:'other_student'}));
 await assertFails(updateDoc(mark(teacher,'87654321'),{theory:32}));
 // 106-111 Assigned attendance teacher may correct presence, not identity or another tenant.
 await assertSucceeds(setDoc(doc(admin,'schools','12345678','teacher_assignments','12345678:teacher_12345678:10:attendance'),{schoolId:'12345678',uid:'teacher_12345678',classId:'10',subjectId:'attendance',active:false}));
 await assertFails(updateDoc(attendance(teacher,'12345678'),{present:true}));
 await assertSucceeds(updateDoc(doc(admin,'schools','12345678','teacher_assignments','12345678:teacher_12345678:10:attendance'),{active:true}));
 // Assigned Teacher can correct only the Present/Absent field of the right class.
 await assertSucceeds(updateDoc(attendance(teacher,'12345678'),{present:true}));
 // Actual Web SDK multi-student transaction under unchanged assignment rules.
 const batchRows=Array.from({length:5},(_,i)=>({studentId:'teacher_bulk_'+i,class:'10',date:'2026-11-24',present:i%2===0}));
 await env.withSecurityRulesDisabled(async ctx=>{for(const e of batchRows)await setDoc(doc(ctx.firestore(),'schools','12345678','students',e.studentId),{name:'Synthetic '+e.studentId,schoolId:'12345678',class:'10',active:true})});
 const teacherBatch={db:teacher,api:{doc,runTransaction},actor:{uid:'teacher_12345678',schoolId:'12345678',role:'teacher',active:true},schoolId:'12345678',entries:batchRows,assertSession:()=>{}};
 const batchResult=await saveTeacherClassAttendance(teacherBatch);
 if(batchResult.saved!==5||batchResult.changed!==5)throw Error('Teacher bulk attendance must commit all five assigned rows');
 const noChange=await saveTeacherClassAttendance(teacherBatch);
 if(noChange.changed!==0)throw Error('Repeated attendance must not rewrite unchanged rows');

 await assertSucceeds(updateDoc(attendance(teacher,'12345678'),{present:false}));
 await assertFails(updateDoc(attendance(teacher,'12345678'),{date:'2026-11-19'}));
 // Leave and remarks beside the daily record: Admin and the Teacher given the class; a Viewer only reads.
 {
  const S='12345678',note=(f,id='student_1',sid=S,date='2026-11-18')=>doc(f,'schools',sid,'attendance_notes',date+'_'+id),row={schoolId:S,studentId:'student_1',class:'10',date:'2026-11-18',leave:true,remark:'Synthetic note'};
  const args=(f,uid,role)=>({db:f,api:{doc,collection,query,where,limit,getDocsFromServer:getDocs,writeBatch},actor:{uid,role,schoolId:S,active:true},schoolId:S,classId:'10',date:'2026-11-18',assertSession:()=>{}});
  await assertSucceeds(saveAttendanceNotes({...args(teacher,'teacher_'+S,'teacher'),entries:[{studentId:'student_1',leave:true,remark:'Synthetic note'}]}));
  await assertSucceeds(saveAttendanceNotes({...args(admin,'admin_'+S,'school_admin'),entries:[{studentId:'student_1',leave:false,remark:'Corrected'}]}));
  for(const f of [admin,teacher,viewer])assert.deepEqual([...await readAttendanceNotes(args(f,'reader','viewer'))],[['student_1',{leave:false,remark:'Corrected'}]]);
  await assertFails(updateDoc(note(viewer),{leave:true}));await assertFails(getDoc(note(db('admin_87654321'))));
  for(const bad of [{leave:'yes'},{remark:'x'.repeat(161)},{class:'9'},{date:'2026-11-19'},{schoolId:'87654321'},{present:true}])await assertFails(setDoc(note(admin),{...row,...bad}));
  await assertFails(setDoc(note(admin,'unknown_student'),{...row,studentId:'unknown_student'}));await assertFails(deleteDoc(note(admin)));
  const duty=doc(admin,'schools',S,'teacher_assignments',S+':teacher_'+S+':10:attendance');await assertSucceeds(updateDoc(duty,{active:false}));
  await assertFails(setDoc(note(teacher),row));await assertFails(getDocs(query(collection(teacher,'schools',S,'attendance_notes'),where('class','==','10'),where('date','==','2026-11-18'))));await assertSucceeds(updateDoc(duty,{active:true}));
  assert.equal((await getDoc(attendance(admin,S))).data().present,false);
  console.log('PASS attendance notes: Admin and assigned Teacher write, Viewer reads, other schools and wrong records refused');
 }
 await assertFails(updateDoc(attendance(teacher,'12345678'),{class:'9'}));
 await assertFails(updateDoc(attendance(teacher,'12345678'),{studentId:'other_student'}));
 await assertFails(updateDoc(attendance(teacher,'12345678'),{schoolId:'87654321'}));
 await assertFails(updateDoc(attendance(teacher,'12345678'),{official:true}));
 await assertFails(updateDoc(attendance(teacher,'87654321'),{present:true}));
 const attendanceAssignment=doc(admin,'schools','12345678','teacher_assignments','12345678:teacher_12345678:10:attendance');
 await assertSucceeds(updateDoc(attendanceAssignment,{active:false}));
 await assertFails(updateDoc(attendance(teacher,'12345678'),{present:true}));
 await assertSucceeds(updateDoc(attendanceAssignment,{active:true}));
 // 99 A second canonical term can be created independently
 await assertSucceeds(setDoc(doc(admin,'schools','12345678','exams','2nd'),{schoolId:'12345678',term:'2nd'}));

 // Complete-class draft is an isolated, revision-checked document.
 // No rule permits these entries to become official marks or results.
 await env.withSecurityRulesDisabled(async context=>{
  const db=context.firestore();
  await setDoc(doc(db,'schools','12345678','subjects','computer'),{
    schoolId:'12345678',name:'Computer',class:'9',active:true
  });
  await setDoc(doc(db,'schools','12345678','mark_settings','9_computer_final'),{
    id:'9_computer_final',schoolId:'12345678',classId:'9',subjectId:'computer',
    examId:'final',active:true,components:[
      {key:'participation',name:'Participation',fullMarks:7},
      {key:'practical',name:'Practical',fullMarks:63},
      {key:'term',name:'Term',fullMarks:30}
    ]
  });
 });
 const draft=(database,sid='12345678')=>doc(database,'schools',sid,'class_mark_drafts','9_computer_final');
 const entries=[{studentId:'s1',isAbsent:false,values:{participation:7,practical:63,term:30},totalObtained:100}];
 const validDraft={format:'smss-v47-complete-class-draft-v1',state:'draft',
   schoolId:'12345678',classId:'9',subjectId:'computer',examId:'final',
   settingsId:'9_computer_final',rosterCount:1,revision:1,
   updatedBy:'admin_12345678',updatedAt:serverTimestamp(),entries};
 await assertFails(setDoc(draft(anon),validDraft));
 await assertFails(setDoc(draft(viewer),{...validDraft,updatedBy:'viewer_12345678'}));
 await assertFails(setDoc(draft(teacher),{...validDraft,updatedBy:'teacher_12345678'}));
 await assertFails(setDoc(draft(db('admin_87654321')),{...validDraft,updatedBy:'admin_87654321'}));
 await assertFails(setDoc(draft(admin,'87654321'),{...validDraft,schoolId:'87654321'}));
 await assertFails(setDoc(draft(admin),{...validDraft,schoolId:'87654321'}));
 await assertFails(setDoc(draft(admin),{...validDraft,settingsId:'wrong'}));
 await assertFails(setDoc(draft(admin),{...validDraft,revision:2}));
 await assertFails(setDoc(draft(admin),{...validDraft,entries:[],rosterCount:1}));
 await assertFails(setDoc(draft(admin),{...validDraft,updatedAt:'forged'}));
 await assertFails(setDoc(draft(admin),{...validDraft,official:true}));
 await assertSucceeds(setDoc(draft(admin),validDraft));
 await assertSucceeds(getDoc(draft(admin)));
 await assertSucceeds(getDoc(draft(superDb)));
 await assertFails(getDoc(draft(viewer)));
 await assertFails(getDoc(draft(teacher)));
 await assertFails(getDoc(draft(anon)));
 await assertFails(getDoc(draft(db('admin_87654321'))));
 await assertFails(getDocs(collection(viewer,'schools','12345678','class_mark_drafts')));
 await assertFails(getDocs(collection(teacher,'schools','12345678','class_mark_drafts')));
 await assertSucceeds(getDocs(collection(admin,'schools','12345678','class_mark_drafts')));
 await assertFails(getDocs(collection(db('admin_87654321'),'schools','12345678','class_mark_drafts')));
 await assertFails(updateDoc(draft(viewer),{revision:2,updatedAt:serverTimestamp()}));
 await assertFails(updateDoc(draft(teacher),{revision:2,updatedAt:serverTimestamp()}));
 await assertFails(updateDoc(draft(admin),{revision:3,updatedAt:serverTimestamp()}));
 await assertFails(updateDoc(draft(admin),{state:'published',revision:2,updatedAt:serverTimestamp()}));
 await assertFails(updateDoc(draft(admin),{schoolId:'87654321',revision:2,updatedAt:serverTimestamp()}));
 await assertSucceeds(updateDoc(draft(admin),{revision:2,updatedBy:'admin_12345678',updatedAt:serverTimestamp(),entries}));
 await assertFails(deleteDoc(draft(admin)));
 await assertFails(setDoc(mark(admin,'12345678'),{schoolId:'12345678',studentId:'s1',value:42}));
 await assertFails(setDoc(doc(admin,'schools','12345678','component_marks','9:s1:computer'),{schoolId:'12345678',studentId:'s1',value:42}));

 // A Teacher owns ONLY their own verified subject/class DRAFT. This does
 // not grant any official marks write, publication or cross-teacher access.
 await env.withSecurityRulesDisabled(async context=>{
  await setDoc(doc(context.firestore(),'schools','12345678','teacher_assignments',
   '12345678:teacher_12345678:9:computer'),{
   schoolId:'12345678',uid:'teacher_12345678',classId:'9',subjectId:'computer',active:true
  });
 });
 const teacherDraft=(database,uid='teacher_12345678',sid='12345678')=>
  doc(database,'schools',sid,'teacher_mark_drafts',uid,'class_drafts','9_computer_final');
 // First-load reads must return a missing snapshot only for the assigned teacher.
 assert.equal((await getDoc(teacherDraft(teacher))).exists(),false);
 await assertFails(getDoc(teacherDraft(teacher,'anotherTeacher')));
 await assertFails(getDoc(teacherDraft(viewer)));
 await assertFails(getDoc(teacherDraft(anon)));
 await assertFails(getDoc(teacherDraft(teacher,'teacher_12345678','87654321')));
 await assertFails(getDoc(doc(teacher,'schools','12345678','teacher_mark_drafts','teacher_12345678','class_drafts','9_unknown_final')));
 await env.withSecurityRulesDisabled(async context=>{
  await updateDoc(doc(context.firestore(),'schools','12345678','teacher_assignments','12345678:teacher_12345678:9:computer'),{active:false});
 });
 await assertFails(getDoc(teacherDraft(teacher)));
 await env.withSecurityRulesDisabled(async context=>{
  await updateDoc(doc(context.firestore(),'schools','12345678','teacher_assignments','12345678:teacher_12345678:9:computer'),{active:true});
 });
 const teacherEntries=[{studentId:'s1',isAbsent:false,
  values:{participation:7,practical:63,term:30},totalObtained:100}];
 const teacherPayload={format:'smss-v47-teacher-class-draft-v1',
  state:'draft',schoolId:'12345678',classId:'9',subjectId:'computer',examId:'final',
  settingsId:'9_computer_final',rosterCount:1,revision:1,
  updatedBy:'teacher_12345678',updatedAt:serverTimestamp(),entries:teacherEntries};
 await assertFails(setDoc(teacherDraft(anon),teacherPayload));
 await assertFails(setDoc(teacherDraft(viewer),teacherPayload));
 await assertFails(setDoc(teacherDraft(admin),teacherPayload));
 await assertFails(setDoc(teacherDraft(db('admin_87654321')),teacherPayload));
 await assertFails(setDoc(teacherDraft(teacher,'anotherTeacher'),teacherPayload));
 await assertFails(setDoc(teacherDraft(teacher),{...teacherPayload,updatedBy:'admin_12345678'}));
 await assertFails(setDoc(teacherDraft(teacher),{...teacherPayload,schoolId:'87654321'}));
 await assertFails(setDoc(teacherDraft(teacher),{...teacherPayload,revision:2}));
 await assertFails(setDoc(teacherDraft(teacher),{...teacherPayload,entries:[]}));
 await assertFails(setDoc(teacherDraft(teacher),{...teacherPayload,state:'published'}));
 await assertFails(setDoc(teacherDraft(teacher),{...teacherPayload,updatedAt:'fake'}));
 await assertSucceeds(setDoc(teacherDraft(teacher),teacherPayload));
 await assertSucceeds(getDoc(teacherDraft(teacher)));
 await assertSucceeds(getDoc(teacherDraft(admin)));
 await assertSucceeds(getDoc(teacherDraft(superDb)));
 await assertFails(getDoc(teacherDraft(viewer)));
 await assertFails(getDoc(teacherDraft(anon)));
 await assertFails(getDoc(teacherDraft(db('admin_87654321'))));
 await assertFails(getDoc(teacherDraft(teacher,'anotherTeacher')));
 await assertFails(getDocs(collection(teacher,'schools','12345678','teacher_mark_drafts',
   'teacher_12345678','class_drafts')));
 await assertFails(updateDoc(teacherDraft(viewer),{revision:2,updatedAt:serverTimestamp()}));
 await assertFails(updateDoc(teacherDraft(admin),{revision:2,updatedAt:serverTimestamp()}));
 await assertFails(updateDoc(teacherDraft(teacher),{revision:3,updatedAt:serverTimestamp()}));
 await assertFails(updateDoc(teacherDraft(teacher),{state:'published',revision:2,updatedAt:serverTimestamp()}));
 await assertFails(updateDoc(teacherDraft(teacher),{classId:'10',revision:2,updatedAt:serverTimestamp()}));
 await assertFails(updateDoc(teacherDraft(teacher),{schoolId:'87654321',revision:2,updatedAt:serverTimestamp()}));
 await assertSucceeds(updateDoc(teacherDraft(teacher),{revision:2,updatedAt:serverTimestamp(),entries:teacherEntries}));
 const teacherAssign=doc(admin,'schools','12345678','teacher_assignments',
  '12345678:teacher_12345678:9:computer');
 await assertSucceeds(updateDoc(teacherAssign,{active:false}));
 await assertFails(getDoc(teacherDraft(teacher)));
 await assertSucceeds(getDoc(teacherDraft(admin)));
 await assertFails(updateDoc(teacherDraft(teacher),{revision:3,updatedAt:serverTimestamp()}));
 await assertSucceeds(updateDoc(teacherAssign,{active:true}));
 await assertSucceeds(getDoc(teacherDraft(teacher)));
 await assertSucceeds(updateDoc(teacherDraft(teacher),{revision:3,updatedAt:serverTimestamp()}));
 await assertFails(deleteDoc(teacherDraft(teacher)));
 await assertFails(setDoc(mark(teacher,'12345678'),{schoolId:'12345678',studentId:'s1',value:44}));

 // Server-side staged marks must NEVER leak through client Firestore rules.
 // Verified staging manifest is also hidden from all client roles.
 // Seed a realistic staged batch as a trusted emulator Admin SDK would.
 const stageDoc=(database,sid='12345678')=>doc(database,'schools',sid,'marks_staging','pub_00000001','batches','b0000');
 const stageManifest=(database,sid='12345678')=>doc(database,'schools',sid,'marks_staging','pub_00000001');
 const stageCollection=(database,sid='12345678')=>collection(database,'schools',sid,'marks_staging','pub_00000001','batches');
 await env.withSecurityRulesDisabled(async context=>{
  await setDoc(stageManifest(context.firestore()),{
   format:'smss-v47-verified-staging-manifest-v1',state:'staged_verified_not_published',
   schoolId:'12345678',publicationId:'pub_00000001',classId:'9',subjectId:'computer',
   examId:'final',digest:'a'.repeat(64),rosterCount:1,batchCount:1,
   verifiedBy:'admin_12345678',settingsRevision:'s1',rosterRevision:'r1',
   writeAuthorized:false,publicationAllowed:false
  });
  await setDoc(stageDoc(context.firestore()),{
   format:'smss-v47-staged-page-v1',schoolId:'12345678',
   publicationId:'pub_00000001',classId:'9',subjectId:'computer',
   examId:'final',digest:'a'.repeat(64),index:0,count:1,
   firstStudentId:'student_1',lastStudentId:'student_1',
   entries:[{studentId:'student_1',isAbsent:false,values:{written:35},totalObtained:35}]
  });
 });
 for(const userDb of [anon,viewer,teacher,admin,superDb,db('admin_87654321')]){
  await assertFails(getDoc(stageManifest(userDb)));
  await assertFails(setDoc(stageManifest(userDb),{state:'committed'}));
  await assertFails(updateDoc(stageManifest(userDb),{state:'committed'}));
  await assertFails(deleteDoc(stageManifest(userDb)));
  await assertFails(getDoc(stageDoc(userDb)));
  await assertFails(getDocs(stageCollection(userDb)));
  await assertFails(setDoc(stageDoc(userDb),{schoolId:'12345678',official:true}));
  await assertFails(updateDoc(stageDoc(userDb),{official:true}));
  await assertFails(deleteDoc(stageDoc(userDb)));
 }
 await assertFails(getDoc(stageDoc(admin,'87654321')));
 // Publishing three linked records uses an Admin SDK transaction only;
 // no browser (even Super Admin) may infer, read or overwrite a pointer.
 const protectedOfficial=(database,collectionName,sid='12345678')=>
  doc(database,'schools',sid,collectionName,'pub_00000001');
 const viewId='a'.repeat(64),viewPath=(database,sid='12345678')=>doc(database,'schools',sid,'official_read_views',viewId);
 const viewRecord={schoolId:'12345678',publicationId:'pub_00000001',digest:'b'.repeat(64),contentDigest:'c'.repeat(64),settingsDigest:'d'.repeat(64),entries:[]};
 await env.withSecurityRulesDisabled(async ctx=>{const f=ctx.firestore();await setDoc(viewPath(f),viewRecord);await setDoc(doc(f,'schools','12345678','official_marks_pointers',viewId),viewRecord)});
 await assertSucceeds(getDoc(viewPath(viewer)));await assertSucceeds(getDoc(viewPath(teacher)));await assertSucceeds(getDoc(viewPath(admin)));
 await assertFails(getDoc(viewPath(db('admin_87654321'))));await assertFails(getDocs(collection(viewer,'schools','12345678','official_read_views')));
 for(const database of [viewer,teacher,admin,superDb])await assertFails(setDoc(viewPath(database),viewRecord));
 await env.withSecurityRulesDisabled(async ctx=>{await updateDoc(doc(ctx.firestore(),'schools','12345678','official_marks_pointers',viewId),{publicationId:'pub_replaced'})});
 await assertFails(getDoc(viewPath(viewer)));
 const officialCollections=['official_marks_pointers','official_marks_publications','official_marks_audit'];
 await env.withSecurityRulesDisabled(async context=>{
  const root=context.firestore();
  for(const name of officialCollections)
   await setDoc(protectedOfficial(root,name),{schoolId:'12345678',publicationId:'pub_00000001',digest:'a'.repeat(64)});
 });
 for(const userDb of [anon,viewer,teacher,admin,superDb,db('admin_87654321')]){
  for(const name of officialCollections){
   const ref=protectedOfficial(userDb,name);
   await assertFails(getDoc(ref));
   await assertFails(getDocs(collection(userDb,'schools','12345678',name)));
   await assertFails(setDoc(protectedOfficial(userDb,name,'87654321'),{schoolId:'87654321',publicationId:'pub_00000001'}));
   await assertFails(updateDoc(ref,{digest:'b'.repeat(64)}));
   await assertFails(deleteDoc(ref));
  }
 }
 // Real V47 production-source rules, opt-in state, synthetic school only.
 {
  const sid='55667788',uid='admin_manifest',adb=db(uid),tdb=db('teacher_manifest');
  const registry=database=>doc(database,'schools',sid);
  const manifest=database=>doc(database,'schools',sid,'class_roster_manifests','9');
  const candidate=(database,id)=>doc(database,'schools',sid,'students',id);
  const pupil={schoolId:sid,class:'9',name:'Synthetic student',active:true};
  const actor={uid,schoolId:sid,role:'school_admin',active:true};
  const args={db:adb,api:{doc,collection,getDocFromServer,runTransaction,addDoc:async()=>{throw Error('legacy write must not run')}},auth:{currentUser:{uid}},actor,schoolId:sid,input:{name:'New synthetic student',class:'9',rollNo:''}};
  await env.withSecurityRulesDisabled(async ctx=>{
   const f=ctx.firestore();
   await setDoc(registry(f),{id:sid,name:'Manifest Test School',iemisCode:sid,active:true,rosterManifestMode:'bootstrap'});
   await setDoc(doc(f,'schools',sid,'members',uid),{uid,schoolId:sid,role:'school_admin',active:true});
   await setDoc(doc(f,'schools',sid,'members','teacher_manifest'),{uid:'teacher_manifest',schoolId:sid,role:'teacher',active:true});
   await setDoc(candidate(f,'existing'),pupil);
  });
  await assertFails(setDoc(candidate(adb,'standalone'),pupil));
  await assertFails(updateDoc(candidate(adb,'existing'),{name:'Locked edit'}));
  await assertFails(updateDoc(registry(adb),{rosterManifestMode:'ready'}));
  await assertFails(updateDoc(registry(superDb),{rosterManifestMode:'ready'}));
  await assert.rejects(createSchoolStudent(args),/locked/);
  await env.withSecurityRulesDisabled(async ctx=>{
   const f=ctx.firestore();
   await setDoc(manifest(f),{schoolId:sid,classId:'9',version:1,ids:['existing']});
   await updateDoc(registry(f),{rosterManifestMode:'ready'});
  });
  await assertSucceeds(getDoc(manifest(adb)));await assertSucceeds(getDoc(manifest(tdb)));
  await assertFails(getDoc(manifest(viewer)));await assertFails(getDoc(manifest(db('admin_87654321'))));
  await assertFails(setDoc(candidate(adb,'standalone'),pupil));
  await assertFails(updateDoc(manifest(adb),{ids:['existing','ghost'],version:2,lastAdded:'ghost'}));
  const added=await createSchoolStudent(args);
  const snapshot=(await getDoc(manifest(adb))).data();
  assert.equal(added.manifestUpdated,true);assert.equal(snapshot.version,2);
  assert.deepEqual(snapshot.ids,[added.id,'existing'].sort());
  assert.equal((await getDoc(candidate(adb,added.id))).data().name,'New synthetic student');
  await assertSucceeds(updateDoc(candidate(adb,added.id),{name:'Edited synthetic student'}));
  await assertFails(updateDoc(candidate(adb,added.id),{class:'8'}));
  await assertFails(deleteDoc(candidate(adb,added.id)));
  await assert.rejects(createSchoolStudent({...args,input:{name:'Missing manifest',class:'8'}}),/Verified roster manifest missing, invalid or full/);
  assert.equal((await getDoc(manifest(adb))).data().version,2);
  console.log('PASS actual V47 Student Save opt-in compact manifest: bootstrap locked, legacy bypass denied, ready atomic append, optional roll, ordinary edit and cross-school isolation.');
  // Synthetic trusted bootstrap upgrades the SAME roster document with names.
  await env.withSecurityRulesDisabled(async ctx=>{
   await updateDoc(manifest(ctx.firestore()),{names:{existing:pupil.name,[added.id]:'Edited synthetic student'}});
  });
  const named=await createSchoolStudent({...args,input:{name:'Named synthetic student',class:'9'}});
  const namesBefore=(await getDoc(manifest(adb))).data();
  assert.equal(namesBefore.names[named.id],'Named synthetic student');
  assert.equal(namesBefore.version,3);
  await assertFails(updateDoc(candidate(adb,named.id),{name:'Unpaired name'}));
  await assertFails(updateDoc(manifest(adb),{names:{...namesBefore.names,[named.id]:'Forged name'},version:4,lastRenamed:named.id}));
  await assertFails(updateDoc(manifest(adb),{names:deleteField()}));
  await assertSucceeds(updateDoc(candidate(adb,named.id),{rollNo:'7'}));
  const renamed=await renameStudentWithRosterManifest({...args,studentId:named.id,name:'Corrected synthetic name'});
  assert.equal(renamed.version,4);
  assert.equal((await getDoc(candidate(adb,named.id))).data().name,'Corrected synthetic name');
  const afterRename=(await getDoc(manifest(adb))).data();
  assert.deepEqual(afterRename.ids,namesBefore.ids);
  assert.equal(afterRename.names[named.id],'Corrected synthetic name');
  assert.equal(afterRename.names[added.id],namesBefore.names[added.id]);
  assert.equal((await renameStudentWithRosterManifest({...args,studentId:named.id,name:'Corrected synthetic name'})).unchanged,true);
  await assert.rejects(renameStudentWithRosterManifest({...args,actor:{...actor,role:'teacher'},studentId:named.id,name:'Unauthorized'}),/permission/);
  const finalStudent=await createSchoolStudent({...args,input:{name:'After rename synthetic',class:'9'}});
  const finalRoster=(await getDoc(manifest(adb))).data();
  assert.equal(finalRoster.version,5);assert.equal(finalRoster.names[finalStudent.id],'After rename synthetic');
  assert.equal(finalRoster.names[named.id],'Corrected synthetic name');
  console.log('PASS actual compact display name maintenance: atomic append and rename, standalone and foreign mutations denied, profile edit retained.');
  const edit=await renameStudentWithRosterManifest({...args,studentId:named.id,name:'Corrected synthetic name',rollNo:'12',expected:{classId:'9',name:'Corrected synthetic name',rollNo:'7'}});
  assert.equal(edit.manifestUpdated,false);
  assert.equal((await getDoc(manifest(adb))).data().version,5);
  assert.equal((await getDoc(candidate(adb,named.id))).data().rollNo,'12');
  await assert.rejects(renameStudentWithRosterManifest({...args,studentId:named.id,name:'Stale editor',rollNo:'9',expected:{classId:'9',name:'Corrected synthetic name',rollNo:'7'}}),/details changed/);
  const both=await renameStudentWithRosterManifest({...args,studentId:named.id,name:'Edited name and roll',rollNo:'',expected:{classId:'9',name:'Corrected synthetic name',rollNo:'12'}});
  assert.equal(both.version,6);assert.equal(both.manifestUpdated,true);
  const edited=(await getDoc(candidate(adb,named.id))).data();
  assert.equal(edited.rollNo,'');assert.equal(edited.class,'9');assert.equal(edited.schoolId,sid);
  assert.equal((await getDoc(manifest(adb))).data().names[named.id],'Edited name and roll');
  // An empty manifest is created by the trusted bootstrap, then the
  // ordinary existing Student Save adds the first pupil atomically.
  const empty=database=>doc(database,'schools',sid,'class_roster_manifests','12');
  await env.withSecurityRulesDisabled(async ctx=>setDoc(empty(ctx.firestore()),{schoolId:sid,classId:'12',version:1,ids:[],names:{}}));
  await assertSucceeds(getDoc(empty(adb)));
  await assertFails(updateDoc(empty(adb),{ids:['ghost'],names:{ghost:'Ghost'},lastAdded:'ghost',version:2}));
  const first=await createSchoolStudent({...args,input:{class:'12',name:'First synthetic pupil',rollNo:''}});
  const firstRoster=(await getDoc(empty(adb))).data();
  assert.deepEqual(firstRoster.ids,[first.id]);assert.deepEqual(firstRoster.names,{[first.id]:'First synthetic pupil'});
  assert.equal(firstRoster.version,2);
  assert.equal((await getDoc(candidate(adb,first.id))).data().class,'12');
  assert.equal((await getDoc(manifest(adb))).data().version,6);
  await assertFails(getDoc(empty(db('admin_87654321'))));
  console.log('PASS first Student Save into empty named roster, exact map and version, standalone ghost and other school denied.');
  await env.withSecurityRulesDisabled(async ctx=>updateDoc(registry(ctx.firestore()),{rosterManifestMode:'legacy'}));
  const legacy=await renameStudentWithRosterManifest({...args,studentId:named.id,name:'Legacy edit',rollNo:'3',expected:{classId:'9',name:'Edited name and roll',rollNo:''}});
  assert.equal(legacy.manifestUpdated,false);assert.equal((await getDoc(candidate(adb,named.id))).data().rollNo,'3');
  console.log('PASS actual Student edit: optional roll, atomic name and roll, stale editor refusal, legacy route and class identity retained.');


 }

 // Synthetic permanent-delete rehearsal ONLY. The fixture is exclusively
 // created here; security-disabled access is never part of the browser app.
 {
  const sid='33445566',otherSid='66554433',uid='delete_fixture_admin',studentId='ram',classId='6';
  const root='schools/'+sid+'/',otherRoot='schools/'+otherSid+'/';
  const ref=(f,path)=>doc(f,path);
  const record=(path,data)=>({path:root+path,data:{schoolId:sid,...data}});
  const a={studentId:'ram',isAbsent:false,values:{theory:10},totalObtained:10};
  const b={studentId:'sita',isAbsent:false,values:{theory:20},totalObtained:20};
  const settings={id:'6_math_1st',classId,subjectId:'math',examId:'1st',active:true,components:[{key:'theory',name:'Theory',fullMarks:50}]};
  const baseDraft={classId,subjectId:'math',examId:'1st',settingsId:settings.id,state:'draft',entries:[a,b],rosterCount:2,revision:1,updatedAt:serverTimestamp()};
  const stagingId='pub_delete_fixture',stagingScope={publicationId:stagingId,classId,subjectId:'math',examId:'1st',digest:'a'.repeat(64)};
  const fixtures=[
   record('students/ram',{class:classId,name:'Ram',active:true}),
   record('students/sita',{class:classId,name:'Sita',active:true}),
   record('marks/1st:ram:math',{studentId,class:classId,subjectId:'math',term:'1st',theory:10,practical:0}),
   record('marks/1st:sita:math',{studentId:'sita',class:classId,subjectId:'math',term:'1st',theory:20,practical:0}),
   record('attendance/2026-12-10_ram',{studentId,class:classId,date:'2026-12-10',present:true}),
   record('attendance/2026-12-10_sita',{studentId:'sita',class:classId,date:'2026-12-10',present:true}),
   record('cdc_observations/ram_fixture',{studentId,level:'Achieved'}),
   record('teacher_assessment_drafts/teacher_fixture/classes/5/subjects/oldmath/students/ram/themes/'+'a'.repeat(64),{studentId,teacherUid:'teacher_fixture',classId:'5',subjectId:'oldmath',themeId:'a'.repeat(64),format:'smss-v47-primary-math-draft-v1'}),
   record('teacher_assessment_drafts/teacher_fixture/classes/5/subjects/oldmath/students/sita/themes/'+'a'.repeat(64),{studentId:'sita',teacherUid:'teacher_fixture',classId:'5',subjectId:'oldmath',themeId:'a'.repeat(64),format:'smss-v47-primary-math-draft-v1'}),
   record('admin_assessment_drafts/'+uid+'/classes/5/subjects/oldmath/students/ram/themes/'+'b'.repeat(64),{studentId,teacherUid:uid,classId:'5',subjectId:'oldmath',themeId:'b'.repeat(64),format:'smss-v47-primary-math-draft-v1'}),
   record('admin_assessment_drafts/'+uid+'/classes/5/subjects/oldmath/students/sita/themes/'+'b'.repeat(64),{studentId:'sita',teacherUid:uid,classId:'5',subjectId:'oldmath',themeId:'b'.repeat(64),format:'smss-v47-primary-math-draft-v1'}),
   record('certificates/ram_fixture',{studentId}),
   record('subject_assignments/ram:math',{studentId,class:classId,subjectId:'math'}),
   record('subject_attendance/5/subjects/oldmath/days/2026-11-18/students/ram',{studentId,classId:'5',subjectId:'oldmath',date:'2026-11-18',status:'present',revision:1}),
   record('marks_staging/'+stagingId,{...stagingScope,format:'smss-v47-verified-staging-manifest-v1',state:'staged_verified_not_published',rosterCount:2,batchCount:1,settingsRevision:'synthetic-settings',rosterRevision:'synthetic-roster',verifiedBy:uid,writeAuthorized:false,publicationAllowed:false}),
   record('marks_staging/'+stagingId+'/batches/b0000',{...stagingScope,format:'smss-v47-staged-page-v1',index:0,count:2,firstStudentId:'ram',lastStudentId:'sita',entries:[a,b]}),
   record('mark_settings/'+settings.id,settings),
   record('class_roster_manifests/6',{classId,version:1,ids:['ram','sita'],names:{ram:'Ram',sita:'Sita'},lastAdded:'ram'}),
   record('class_mark_drafts/'+settings.id,{...baseDraft,format:'smss-v47-complete-class-draft-v1',updatedBy:uid}),
   record('class_mark_draft_reviews/'+settings.id+'/revisions/r1',{format:'smss-v47-private-class-review-v1',draftId:settings.id,draft:{...baseDraft,schoolId:sid,format:'smss-v47-complete-class-draft-v1',updatedBy:uid},components:settings.components,reviewedBy:uid,reviewedAt:serverTimestamp()}),
   record('teacher_mark_drafts/teacher_fixture/class_drafts/'+settings.id,{...baseDraft,format:'smss-v47-teacher-class-draft-v1',updatedBy:'teacher_fixture'})
  ];
  const foreignPath=otherRoot+'students/ram',foreignData={schoolId:otherSid,class:classId,name:'Ram',active:true};
  const schoolData={id:sid,iemisCode:sid,name:'Synthetic delete fixture',active:true,rosterManifestMode:'ready'};
  const memberData={uid,schoolId:sid,role:'school_admin',active:true};
  await env.withSecurityRulesDisabled(async ctx=>{
   const f=ctx.firestore();
   await setDoc(ref(f,'schools/'+sid),schoolData);
   await setDoc(ref(f,root+'members/'+uid),memberData);
   await setDoc(ref(f,foreignPath),foreignData);
   for(const r of fixtures)await setDoc(ref(f,r.path),r.data);
  });
  // Use the actual class roster loader, with a fresh server read just like
  // Student Details; also check the active-only attendance view.
  const loadFreshRoster=activeOnly=>loadCompleteClassRoster({
   db:db(uid),api:{collection,query,where,orderBy,limit,startAfter,getDocs:getDocsFromServer},
   actor:memberData,schoolId:sid,classId,pageSize:1,activeOnly,allowEmpty:true
  });
  for(const activeOnly of [false,true]){
   const before=await loadFreshRoster(activeOnly);
   assert.deepEqual(before.studentIds,['ram','sita']);
  }
  // The unreviewed client path remains denied for every role.
  await assertFails(deleteDoc(ref(db(uid),root+'students/ram')));
  await env.withSecurityRulesDisabled(async ctx=>{
   const f=ctx.firestore();
   const read=async()=>Promise.all(fixtures.map(async r=>({path:r.path,data:(await getDoc(ref(f,r.path))).data()})));
   const reviewed=await read(),confirmation='DELETE '+sid+'/'+studentId;
   const args={schoolId:sid,studentId,classId,records:reviewed,confirmation};
   assert.throws(()=>buildStudentCascadeMutations({...args,confirmation:'Cancel'}),/confirmation/);
   assert.deepEqual(await read(),reviewed);
   const immutable={path:root+'class_mark_draft_reviews/6_math_1st/revisions/r99',data:{schoolId:sid,draft:{entries:[a,b]}}};
   assert.throws(()=>buildStudentCascadeMutations({...args,records:[...reviewed,immutable]}),/Unreviewed/);
   assert.throws(()=>buildStudentCascadeMutations({...args,records:[...reviewed,{path:foreignPath,data:foreignData}]}),/Foreign/);
   assert.throws(()=>buildStudentCascadeMutations({...args,records:[...reviewed,record('official_marks_publications/'+stagingId,{...stagingScope,state:'committed'})]}),/committed publication/);
   assert.throws(()=>buildStudentCascadeMutations({...args,records:reviewed.filter(r=>!r.path.endsWith('/batches/b0000'))}),/Unreviewed staging/);
   const prepared=buildStudentCascadeMutations(args);
   assert.equal(prepared.writeAuthorized,false);assert.equal(prepared.inventoryComplete,false);
   assert.equal(prepared.mutations.filter(m=>m.operation==='delete').length,10);
   assert.equal(prepared.mutations.filter(m=>m.operation==='replace').length,5);
   assert.deepEqual(await read(),reviewed);
   const execute=expected=>executeReviewedSyntheticDelete({db:f,api:{doc,getDoc,runTransaction},schoolId:sid,actorUid:uid,kind:'student',targetId:studentId,classId,expected,confirmation});
   await assert.rejects(executeReviewedSyntheticDelete({db:{app:{options:{projectId:'exam-portal-smss-95016'}}},schoolId:sid}),/Synthetic emulator fixture project only/);
   await assert.rejects(executeReviewedSyntheticDelete({db:f,api:{doc,getDoc,runTransaction},schoolId:sid,actorUid:uid,kind:'student',targetId:studentId,classId,expected:reviewed,confirmation:'Cancel'}),/confirmation/);
   const day=ref(f,root+'attendance/2026-12-10_ram');
   await updateDoc(day,{present:false});
   await assert.rejects(execute(reviewed),/Stale deletion inventory/);
   assert.equal((await getDoc(ref(f,root+'students/ram'))).exists(),true);
   assert.equal((await getDoc(day)).data().present,false);
   await updateDoc(day,{present:true});
   const execution=await execute(reviewed);
   assert.deepEqual(execution,{fixtureOnly:true,committed:true,verified:true,deleted:10,replaced:5,inventoryComplete:false,productionAuthorized:false});
   for(const m of prepared.mutations){
    const snap=await getDoc(ref(f,m.path));
    if(m.operation==='delete')assert.equal(snap.exists(),false,m.path);
    else assert.deepEqual(snap.data(),m.data);
   }
   for(const r of reviewed.filter(r=>!prepared.mutations.some(m=>m.path===r.path)))assert.deepEqual((await getDoc(ref(f,r.path))).data(),r.data);
   assert.deepEqual((await getDoc(ref(f,foreignPath))).data(),foreignData);
   const manifest=(await getDoc(ref(f,root+'class_roster_manifests/6'))).data();
   assert.deepEqual(manifest.ids,['sita']);assert.deepEqual(manifest.names,{sita:'Sita'});assert.equal(manifest.version,2);
   for(const path of ['class_mark_drafts/'+settings.id,'teacher_mark_drafts/teacher_fixture/class_drafts/'+settings.id]){
    const stored=(await getDoc(ref(f,root+path))).data();
    assert.deepEqual(stored.entries,[b]);assert.equal(stored.revision,2);assert.equal(stored.rosterCount,1);
   }
   const historical=(await getDoc(ref(f,root+'class_mark_draft_reviews/'+settings.id+'/revisions/r1'))).data();
   assert.equal(historical.format,'smss-v47-redacted-private-class-review-v1');
   assert.deepEqual(historical.draft.entries,[b]);assert.equal(historical.draft.rosterCount,1);assert.equal(historical.draft.revision,1);
   assert.ok(!JSON.stringify(historical).includes('"ram"'));
   assert.equal((await getDoc(ref(f,root+'marks_staging/'+stagingId))).exists(),false);
   const staged=(await getDoc(ref(f,root+'marks_staging/'+stagingId+'/batches/b0000'))).data();
   assert.equal(staged.format,'smss-v47-redacted-staged-page-v1');assert.deepEqual(staged.entries,[b]);assert.equal(staged.count,1);
   console.log('PASS synthetic permanent student cascade: ten records physically deleted including private Admin and Teacher assessments, five shared records rebuilt, Cancel and stale refused, Sita and other school unchanged. Not production authorization.');
  });
  // Authenticated UI-equivalent refresh after the privileged synthetic
  // transaction must not need an inactive flag or a name filter.
  for(const activeOnly of [false,true]){
   const after=await loadFreshRoster(activeOnly);
   assert.deepEqual(after.studentIds,['sita']);
   assert.deepEqual(after.students.map(s=>s.name),['Sita']);
   assert.equal(after.count,1);
   assert.equal(after.excludedInactive,0);
  }
  assert.equal((await getDocFromServer(ref(db(uid),root+'students/ram'))).exists(),false);
  console.log('PASS deleted Ram absent from fresh Student Details and active attendance roster; Sita remains');
 }

 // Test-only physical deletion of a subject and a different teacher role.
 {
  const sid='55443322',foreign='22334455',classId='6',uid='teacher_delete',adminUid='admin_delete',subjectId='math',root='schools/'+sid+'/';
  const record=(path,data)=>({path:root+path,data:{schoolId:sid,...data}});
  const fixtures=[
   record('subjects/math',{class:classId,name:'Math',active:true}),
   record('subjects/science',{class:classId,name:'Science',active:true}),
   record('mark_settings/6_math_1st',{id:'6_math_1st',classId,subjectId,examId:'1st'}),
   record('marks/math_ram',{class:classId,studentId:'ram',subjectId}),
   record('marks/science_ram',{class:classId,studentId:'ram',subjectId:'science'}),
   record('subject_assignments/ram:math',{class:classId,studentId:'ram',subjectId}),
   record('subject_attendance/6/subjects/math/days/2026-12-10/students/ram',{classId,studentId:'ram',subjectId,date:'2026-12-10'}),
   record('teacher_assignments/'+[sid,'teacher_math',classId,subjectId].join(':'),{uid:'teacher_math',classId,subjectId}),
   record('class_mark_drafts/6_math_1st',{classId,subjectId,examId:'1st',settingsId:'6_math_1st',entries:[{studentId:'ram'},{studentId:'sita'}]}),
   record('teacher_mark_drafts/teacher_math/class_drafts/6_math_1st',{classId,subjectId,examId:'1st',settingsId:'6_math_1st',updatedBy:'teacher_math',entries:[{studentId:'ram'}]}),
   record('members/'+uid,{uid,role:'teacher',active:true}),
   record('members/teacher_math',{uid:'teacher_math',role:'teacher',active:true}),
   record('teacher_assignments/'+[sid,uid,classId,'science'].join(':'),{uid,classId,subjectId:'science'}),
   record('teacher_mark_drafts/'+uid+'/class_drafts/6_science_1st',{classId,subjectId:'science',examId:'1st',settingsId:'6_science_1st',updatedBy:uid,entries:[{studentId:'ram'}]}),
   record('teacher_assessment_drafts/'+uid+'/classes/6/subjects/science/students/ram/themes/'+'b'.repeat(64),{teacherUid:uid,classId,subjectId:'science',studentId:'ram',themeId:'b'.repeat(64),format:'smss-v47-primary-math-draft-v1'}),
   record('dashboard_activity/'+uid,{uid})
  ];
  const foreignPath='schools/'+foreign+'/members/'+uid,foreignData={schoolId:foreign,uid,role:'teacher',active:true};
  await env.withSecurityRulesDisabled(async ctx=>{
   const f=ctx.firestore(),at=path=>doc(f,path);
   for(const r of fixtures)await setDoc(at(r.path),r.data);
   await setDoc(at(foreignPath),foreignData);
   await setDoc(at('schools/'+sid),{id:sid,active:true});
   await setDoc(at(root+'members/'+adminUid),{uid:adminUid,schoolId:sid,role:'school_admin',active:true});
   const subjectInventory=fixtures;
   const subjectArgs={schoolId:sid,classId,subjectId,records:subjectInventory,confirmation:'DELETE SUBJECT '+sid+'/'+subjectId};
   assert.throws(()=>buildSubjectCascadeMutations({...subjectArgs,confirmation:'Cancel'}),/confirmation/);
   assert.throws(()=>buildSubjectCascadeMutations({...subjectArgs,records:[...subjectInventory,record('class_mark_draft_reviews/6_math_1st/revisions/r1',{draft:{classId,subjectId,examId:'1st'}})]}),/Unreviewed/);
   const subjectBatch=buildSubjectCascadeMutations(subjectArgs);
   assert.equal(subjectBatch.mutations.length,8);assert.equal(subjectBatch.writeAuthorized,false);
   const apply=(kind,targetId,expected,confirmation)=>executeReviewedSyntheticDelete({db:f,api:{doc,getDoc,runTransaction},schoolId:sid,actorUid:adminUid,kind,targetId,classId,expected,confirmation});
   const subjectExecution=await apply('subject',subjectId,subjectInventory,subjectArgs.confirmation);
   assert.equal(subjectExecution.verified,true);assert.equal(subjectExecution.deleted,8);
   for(const m of subjectBatch.mutations)assert.equal((await getDoc(at(m.path))).exists(),false);
   const remaining=fixtures.filter(r=>!subjectBatch.mutations.some(m=>m.path===r.path));
   for(const r of remaining)assert.deepEqual((await getDoc(at(r.path))).data(),r.data);
   const memberArgs={schoolId:sid,uid,actorUid:adminUid,records:remaining,confirmation:'DELETE ROLE '+sid+'/'+uid};
   assert.throws(()=>buildMemberCascadeMutations({...memberArgs,actorUid:uid}),/own membership/);
   assert.throws(()=>buildMemberCascadeMutations({...memberArgs,records:[...remaining,record('staff/linked',{authUid:uid})]}),/Unreviewed/);
   assert.throws(()=>buildMemberCascadeMutations({...memberArgs,records:[...remaining,{path:foreignPath,data:foreignData}]}),/Foreign/);
   const memberBatch=buildMemberCascadeMutations(memberArgs);
   assert.equal(memberBatch.mutations.length,3);assert.equal(memberBatch.globalAuthDeletionAuthorized,false);assert.equal(memberBatch.requiresStudentWorkHandover,true);
   const memberExecution=await apply('role',uid,remaining,memberArgs.confirmation);
   assert.equal(memberExecution.verified,true);assert.equal(memberExecution.deleted,3);
   for(const m of memberBatch.mutations)assert.equal((await getDoc(at(m.path))).exists(),false);
   for(const r of remaining.filter(r=>!memberBatch.mutations.some(m=>m.path===r.path)))assert.deepEqual((await getDoc(at(r.path))).data(),r.data);
   assert.deepEqual((await getDoc(at(foreignPath))).data(),foreignData);
   console.log('PASS synthetic permanent subject and role deletion: science marks, teacher student-work drafts and foreign membership unchanged; no global Auth deletion.');
  });
 }

 // Isolated settings correction: stored marks must remain identical.
 {
  const sid='77889911',classId='6',subjectId='math',examId='1st',settingsId='6_math_1st',root='schools/'+sid+'/';
  const record=(path,data)=>({path:root+path,data:{schoolId:sid,...data}});
  const components=[{key:'theory',name:'Theory',fullMarks:50}];
  const settings={id:settingsId,schoolId:sid,classId,subjectId,examId,active:true,components};
  const entries=[{studentId:'ram',isAbsent:false,values:{theory:35},totalObtained:35},{studentId:'sita',isAbsent:true,values:null,totalObtained:0}];
  const common={schoolId:sid,classId,subjectId,examId,settingsId,state:'draft',entries,rosterCount:2,revision:1,updatedAt:serverTimestamp()};
  const fixtures=[
   record('subjects/math',{class:classId,active:true}),
   record('mark_settings/'+settingsId,settings),
   record('class_mark_drafts/'+settingsId,{...common,format:'smss-v47-complete-class-draft-v1',updatedBy:'admin'}),
   record('teacher_mark_drafts/teacher/class_drafts/'+settingsId,{...common,format:'smss-v47-teacher-class-draft-v1',updatedBy:'teacher'}),
   record('attendance/2026-12-10_ram',{date:'2026-12-10',studentId:'ram',class:classId,present:true}),
   record('subject_assignments/ram:math',{studentId:'ram',subjectId,class:classId,active:true}),
   record('teacher_assignments/'+sid+':teacher:6:math',{uid:'teacher',classId,subjectId,active:true})
  ];
  await env.withSecurityRulesDisabled(async ctx=>{
   const f=ctx.firestore(),at=path=>doc(f,path);
   for(const fixture of fixtures)await setDoc(at(fixture.path),fixture.data);
   const read=()=>Promise.all(fixtures.map(async fixture=>({path:fixture.path,data:(await getDoc(at(fixture.path))).data()})));
   const reviewed=await read(),args={schoolId:sid,classId,subjectId,examId,expected:settings,components:[{...components[0],fullMarks:60}],records:reviewed,confirmation:'UPDATE SETTINGS '+sid+'/'+settingsId};
   assert.throws(()=>buildAssessmentSettingsRevisionMutations({...args,confirmation:'Cancel'}),/confirmation/);
   assert.throws(()=>buildAssessmentSettingsRevisionMutations({...args,components:[{...components[0],fullMarks:30}]}),/incomplete|exceeds/);
   assert.throws(()=>buildAssessmentSettingsRevisionMutations({...args,components:[{...components[0],name:'Different component'}]}),/component identity/);
   assert.throws(()=>buildAssessmentSettingsRevisionMutations({...args,records:[...reviewed,record('official_read_views/fixture',{classId,subjectId,examId,entries})]}),/Published/);
   assert.throws(()=>buildAssessmentSettingsRevisionMutations({...args,expected:{...settings,components:[{...components[0],fullMarks:40}]}}),/Settings changed/);
   const prepared=buildAssessmentSettingsRevisionMutations(args);
   assert.equal(prepared.mutations.length,3);assert.equal(prepared.writeAuthorized,false);
   assert.deepEqual(await read(),reviewed);
   await runTransaction(f,async tx=>{
    const current=await Promise.all(fixtures.map(r=>tx.get(at(r.path))));
    const records=current.map((snap,i)=>({path:fixtures[i].path,data:snap.data()}));
    assert.deepEqual(records,reviewed);
    const batch=buildAssessmentSettingsRevisionMutations({...args,records});
    for(const m of batch.mutations)tx.set(at(m.path),m.data);
   });
   const after=await read();
   assert.equal(after[1].data.components[0].fullMarks,60);
   for(const row of after.slice(2,4)){assert.deepEqual(row.data.entries,entries);assert.equal(row.data.revision,2);}
   assert.deepEqual(after.slice(4),reviewed.slice(4));
   assert.deepEqual(after[0],reviewed[0]);
   console.log('PASS synthetic Settings Update: full marks corrected; existing obtained marks unchanged, new draft revisions, lower invalid limit and publication blocked');
  });
 }

 // Catalogue defaults and term settings are independent. Test correction
 // with a real stored private draft and unchanged term component maxima.
 {
  const sid='88776655',classId='6',subjectId='math',root='schools/'+sid+'/';
  const subject={schoolId:sid,class:classId,name:'Math',active:true,creditHour:4,theoryFullMarks:50,practicalFullMarks:0};
  const settings={schoolId:sid,id:'6_math_1st',classId,subjectId,examId:'1st',active:true,components:[{key:'theory',name:'Theory',fullMarks:50}]};
  const draft={schoolId:sid,classId,subjectId,examId:'1st',settingsId:settings.id,state:'draft',format:'smss-v47-complete-class-draft-v1',revision:1,rosterCount:1,entries:[{studentId:'ram',isAbsent:false,values:{theory:35},totalObtained:35}],updatedBy:'admin'};
  const fixtures=[{path:root+'subjects/math',data:subject},{path:root+'mark_settings/'+settings.id,data:settings},{path:root+'class_mark_drafts/'+settings.id,data:draft}];
  await env.withSecurityRulesDisabled(async ctx=>{
   const f=ctx.firestore(),at=p=>doc(f,p);
   for(const r of fixtures)await setDoc(at(r.path),r.data);
   const args={schoolId:sid,classId,subjectId,expected:subject,values:{creditHour:5,theoryFullMarks:60,practicalFullMarks:10},records:fixtures,confirmation:'UPDATE SUBJECT '+sid+'/'+subjectId};
   assert.throws(()=>buildSubjectSettingsRevisionMutations({...args,confirmation:'Cancel'}),/confirmation/);
   assert.throws(()=>buildSubjectSettingsRevisionMutations({...args,values:{...args.values,creditHour:0}}),/credit hours/);
   assert.throws(()=>buildSubjectSettingsRevisionMutations({...args,expected:{...subject,creditHour:3}}),/changed/);
   assert.throws(()=>buildSubjectSettingsRevisionMutations({...args,records:[...fixtures,{path:root+'marks/ram_math',data:{schoolId:sid,class:classId,subjectId,studentId:'ram'}}]}),/Legacy marks/);
   assert.throws(()=>buildSubjectSettingsRevisionMutations({...args,records:[...fixtures,{path:root+'official_read_views/test',data:{schoolId:sid,classId,subjectId,examId:'1st'}}]}),/Historical/);
   const batch=buildSubjectSettingsRevisionMutations(args);
   assert.equal(batch.mutations.length,1);assert.equal(batch.writeAuthorized,false);
   await runTransaction(f,async tx=>{
    const snaps=await Promise.all(fixtures.map(r=>tx.get(at(r.path))));
    const records=snaps.map((snap,i)=>({path:fixtures[i].path,data:snap.data()}));
    assert.deepEqual(records,fixtures);
    const next=buildSubjectSettingsRevisionMutations({...args,records});
    for(const m of next.mutations)tx.set(at(m.path),m.data);
   });
   assert.deepEqual((await getDoc(at(fixtures[0].path))).data(),{...subject,...args.values});
   assert.deepEqual((await getDoc(at(fixtures[1].path))).data(),settings);
   assert.deepEqual((await getDoc(at(fixtures[2].path))).data(),draft);
   console.log('PASS synthetic subject defaults Update: Credit Hour and FM corrected; term settings and saved marks unchanged; legacy and official history blocked');
  });
 }

 // Synthetic staff and canonical exam term permanent-delete candidates.
 {
  const sid='99112233',root='schools/'+sid+'/',classId='6',subjectId='math';
  const record=(p,data)=>({path:root+p,data:{schoolId:sid,...data}});
  const fixtures=[
   record('staff/staff1',{nameEnglish:'Synthetic staff'}),
   record('staff/staff2',{nameEnglish:'Other staff'}),
   record('exams/1st',{term:'1st'}),
   record('exams/2nd',{term:'2nd'}),
   record('mark_settings/6_math_1st',{id:'6_math_1st',classId,subjectId,examId:'1st'}),
   record('mark_settings/6_math_2nd',{id:'6_math_2nd',classId,subjectId,examId:'2nd'}),
   record('marks/ram_math_1st',{studentId:'ram',subjectId,class:classId,term:'1st'}),
   record('marks/ram_math_2nd',{studentId:'ram',subjectId,class:classId,term:'2nd'}),
   record('attendance/2026-12-10_ram',{studentId:'ram',class:classId,date:'2026-12-10',present:true})
  ];
  await env.withSecurityRulesDisabled(async ctx=>{
   const f=ctx.firestore(),at=p=>doc(f,p);
   for(const r of fixtures)await setDoc(at(r.path),r.data);
   const adminUid='admin_staff_exam';
   await setDoc(at('schools/'+sid),{id:sid,active:true});
   await setDoc(at(root+'members/'+adminUid),{uid:adminUid,schoolId:sid,role:'school_admin',active:true});
   const staffArgs={schoolId:sid,staffId:'staff1',records:fixtures,confirmation:'DELETE STAFF '+sid+'/staff1'};
   assert.throws(()=>buildStaffCascadeMutations({...staffArgs,confirmation:'Cancel'}),/confirmation/);
   assert.throws(()=>buildStaffCascadeMutations({...staffArgs,records:fixtures.map(r=>r.path===root+'staff/staff1'?{...r,data:{...r.data,authUid:'teacher1'}}:r)}),/Linked account/);
   assert.throws(()=>buildStaffCascadeMutations({...staffArgs,records:[...fixtures,record('accounting_members/staff1',{uid:'staff1'})]}),/Finance/);
   assert.throws(()=>buildStaffCascadeMutations({...staffArgs,records:[...fixtures,record('teacher_assignments/linked',{staffId:'staff1'})]}),/Unreviewed/);
   const examArgs={schoolId:sid,term:'1st',records:fixtures,confirmation:'DELETE EXAM '+sid+'/1st'};
   assert.throws(()=>buildExamCascadeMutations({...examArgs,confirmation:'Cancel'}),/confirmation/);
   assert.throws(()=>buildExamCascadeMutations({...examArgs,records:[...fixtures,record('official_read_views/fixture',{examId:'1st'})]}),/Unreviewed/);
   assert.throws(()=>buildExamCascadeMutations({...examArgs,records:[...fixtures,record('exams/historical',{termKey:'first',academicYear:2082})]}),/Unreviewed/);
   const staffBatch=buildStaffCascadeMutations(staffArgs),examBatch=buildExamCascadeMutations(examArgs);
   assert.equal(staffBatch.mutations.length,1);assert.equal(examBatch.mutations.length,3);
   assert.equal(staffBatch.writeAuthorized,false);assert.equal(examBatch.writeAuthorized,false);
   const mutations=[...staffBatch.mutations,...examBatch.mutations];
   const apply=(kind,targetId,expected,confirmation)=>executeReviewedSyntheticDelete({db:f,api:{doc,getDoc,runTransaction},schoolId:sid,actorUid:adminUid,kind,targetId,classId,expected,confirmation});
   const staffExecution=await apply('staff','staff1',fixtures,staffArgs.confirmation);
   assert.equal(staffExecution.verified,true);assert.equal(staffExecution.deleted,1);
   const examExecution=await apply('exam','1st',fixtures.filter(r=>!staffBatch.mutations.some(m=>m.path===r.path)),examArgs.confirmation);
   assert.equal(examExecution.verified,true);assert.equal(examExecution.deleted,3);
   for(const r of fixtures){const snap=await getDoc(at(r.path));if(mutations.some(m=>m.path===r.path))assert.equal(snap.exists(),false);else assert.deepEqual(snap.data(),r.data);}
   console.log('PASS synthetic staff and exam permanent delete: other staff, second term marks and attendance preserved; linked account, finance and published history blocked');
  });
 }
 // Class 9 optional subject links are name-based; remove only the selected
 // field, leaving the other elective, student identity and other class intact.
 {
  const sid='99223344',root='schools/'+sid+'/',classId='9',subjectId='optmath';
  const record=(p,data)=>({path:root+p,data:{schoolId:sid,...data}});
  const fixtures=[
   record('subjects/optmath',{class:classId,name:'Optional I Math',active:true}),
   record('subjects/optcomputer',{class:classId,name:'Optional I Computer',active:true}),
   record('subjects/optaccount',{class:classId,name:'Optional II Account',active:true}),
   record('students/ram',{class:classId,name:'Ram',optionalSubject1:' OPTIONAL I  MATH ',optionalSubject2:'Optional II Account'}),
   record('students/sita',{class:classId,name:'Sita',optionalSubject1:'Optional I Computer',optionalSubject2:'Optional II Account'}),
   record('students/otherclass',{class:'10',name:'Other class',optionalSubject1:'Optional I Math'})
  ];
  const args={schoolId:sid,classId,subjectId,records:fixtures,confirmation:'DELETE SUBJECT '+sid+'/'+subjectId};
  assert.throws(()=>buildSubjectCascadeMutations({...args,records:[...fixtures,record('subjects/duplicate',{class:classId,name:'Optional I Math',active:true})]}),/Ambiguous elective/);
  assert.throws(()=>buildSubjectCascadeMutations({...args,records:fixtures.map(r=>r.path===root+'students/ram'?{...r,data:{...r.data,optionalSubject1:subjectId}}:r)}),/Ambiguous elective/);
  const batch=buildSubjectCascadeMutations(args);
  assert.equal(batch.mutations.length,2);assert.equal(batch.writeAuthorized,false);
  await env.withSecurityRulesDisabled(async ctx=>{
   const db=ctx.firestore(),at=p=>doc(db,p);
   for(const r of fixtures)await setDoc(at(r.path),r.data);
   await runTransaction(db,async tx=>{
    const snapshots=await Promise.all(fixtures.map(r=>tx.get(at(r.path))));
    const current=snapshots.map((s,i)=>({path:fixtures[i].path,data:s.data()}));
    assert.deepEqual(current,fixtures);
    for(const m of buildSubjectCascadeMutations({...args,records:current}).mutations){
     if(m.operation==='delete')tx.delete(at(m.path));else tx.set(at(m.path),m.data);
    }
   });
   assert.equal((await getDoc(at(root+'subjects/optmath'))).exists(),false);
   const ram=(await getDoc(at(root+'students/ram'))).data();assert.equal(Object.hasOwn(ram,'optionalSubject1'),false);
   assert.equal(ram.optionalSubject2,'Optional II Account');assert.equal(ram.name,'Ram');
   for(const r of fixtures.filter(r=>!batch.mutations.some(m=>m.path===r.path)))assert.deepEqual((await getDoc(at(r.path))).data(),r.data);
  });
  console.log('PASS optional subject permanent-delete rehearsal: selected name link removed, alternate subject and other class preserved, ambiguous names blocked');
 }
 // Atomic elective name correction rehearsal with exact preservation checks.
 {
  const sid='99223344',root='schools/'+sid+'/';
  const record=(p,data)=>({path:root+p,data:{schoolId:sid,...data}});
  const fixtures=[record('subjects/renameopt',{class:'9',name:'Optional I Math',active:true,creditHour:4}),record('students/renameram',{class:'9',name:'Ram',optionalSubject1:'Optional I Math',optionalSubject2:'Optional II Account'}),record('students/renamesita',{class:'9',name:'Sita',optionalSubject1:'Optional I Computer'}),record('marks/renamefixture',{studentId:'renameram',subjectId:'renameopt',class:'9',term:'1st',theory:32,practical:8})];
  await env.withSecurityRulesDisabled(async ctx=>{
   const f=ctx.firestore(),at=p=>doc(f,p);
   for(const r of fixtures)await setDoc(at(r.path),r.data);
   const args={schoolId:sid,classId:'9',subjectId:'renameopt',expectedName:'Optional I Math',name:'Optional I Mathematics',confirmation:'UPDATE SUBJECT NAME '+sid+'/renameopt'};
   const batch=buildElectiveNameRevision({...args,records:fixtures});assert.equal(batch.mutations.length,2);
   await runTransaction(f,async tx=>{
    const snapshots=await Promise.all(fixtures.map(r=>tx.get(at(r.path))));
    const records=snapshots.map((s,i)=>({path:fixtures[i].path,data:s.data()}));
    assert.deepEqual(records,fixtures);
    for(const m of buildElectiveNameRevision({...args,records}).mutations)tx.set(at(m.path),m.data);
   });
   for(const r of fixtures){const changed=batch.mutations.find(m=>m.path===r.path);assert.deepEqual((await getDoc(at(r.path))).data(),changed?.data??r.data);}
   console.log('PASS atomic elective rename rehearsal: linked student selection updated, other choices and marks unchanged');
  });
 }
 // Student elective correction rehearsal: only the reviewed student changes.
 {
  const sid='99223344',root='schools/'+sid+'/',studentId='elective_edit_ram',classId='9';
  const record=(p,data)=>({path:root+p,data:{schoolId:sid,...data}});
  const fixtures=[record('students/'+studentId,{class:classId,name:'Ram',active:true,optionalSubject1:'Optional I Maths',optionalSubject2:'Optional II Account'}),record('students/elective_edit_sita',{class:classId,name:'Sita',active:true,optionalSubject1:'Optional I Maths'}),record('subjects/elective_edit_math',{class:classId,name:'Optional I Maths',active:true}),record('subjects/elective_edit_computer',{class:classId,name:'Optional I Computer',active:true}),record('subjects/elective_edit_account',{class:classId,name:'Optional II Account',active:true}),record('marks/elective_edit_english',{class:classId,studentId,subjectId:'english',theory:33}),record('attendance/2026-12-11_'+studentId,{class:classId,studentId,date:'2026-12-11',present:true})];
  const expected={optionalSubject1:'Optional I Maths',optionalSubject2:'Optional II Account'},selected={...expected,optionalSubject1:'Optional I Computer'},args={schoolId:sid,classId,studentId,expected,selected,confirmation:'UPDATE ELECTIVES '+sid+'/'+studentId};
  await env.withSecurityRulesDisabled(async ctx=>{
   const f=ctx.firestore(),at=p=>doc(f,p);
   for(const r of fixtures)await setDoc(at(r.path),r.data);
   const apply=()=>runTransaction(f,async tx=>{
    const snapshots=await Promise.all(fixtures.map(r=>tx.get(at(r.path))));
    const records=snapshots.map((s,i)=>({path:fixtures[i].path,data:s.data()}));
    const batch=buildStudentElectiveRevision({...args,records});assert.equal(batch.mutations.length,1);
    for(const m of batch.mutations)tx.set(at(m.path),m.data);
   });
   await apply();
   for(const r of fixtures)assert.deepEqual((await getDoc(at(r.path))).data(),r.path===fixtures[0].path?{...r.data,optionalSubject1:selected.optionalSubject1}:r.data);
   await assert.rejects(apply(),/Student selection changed/);
   console.log('PASS synthetic student elective Update, unchanged other pupil, marks, attendance and stale selection rejection');
  });
 }
 // Actual browser SDK Admin transaction with stale attendance protection.
 {
  const sid='12345678',uid='admin_'+sid,entry={date:'2026-12-10',studentId:'student_1',class:'10',present:true};
  const target=doc(admin,'schools',sid,'attendance',entry.date+'_'+entry.studentId);
  const args={db:admin,api:{doc,runTransaction},actor:{uid,schoolId:sid,role:'school_admin',active:true},schoolId:sid,input:entry,assertSession:()=>{}};
  assert.equal((await saveReviewedSchoolAttendance({...args,expectedPresent:null})).corrected,false);
  await assert.rejects(saveReviewedSchoolAttendance({...args,input:{...entry,present:false},expectedPresent:null}),/Attendance changed/);
  assert.equal((await getDoc(target)).data().present,true);
  assert.equal((await saveReviewedSchoolAttendance({...args,input:{...entry,present:false},expectedPresent:true})).corrected,true);
  await assert.rejects(saveReviewedSchoolAttendance({...args,expectedPresent:true}),/Attendance changed/);
  assert.equal((await getDoc(target)).data().present,false);
  assert.equal((await saveReviewedSchoolAttendance({...args,expectedPresent:false})).corrected,true);
  assert.equal((await getDoc(target)).data().present,true);
  console.log('PASS reviewed daily attendance create, correct, stale edit rejection and unchanged document identity');
 }
 // All unpublished staging of a selected subject or term is deleted
 // atomically in a synthetic fixture; other subject/term remains identical.
 {
  const sid='99112233',root='schools/'+sid+'/',actorUid='stage_admin';
  const record=(p,data)=>({path:root+p,data:{schoolId:sid,...data}});
  const group=(publicationId,subjectId,examId)=>{
   const scope={publicationId,classId:'6',subjectId,examId,digest:'a'.repeat(64)};
   return [record('marks_staging/'+publicationId,{...scope,format:'smss-v47-verified-staging-manifest-v1',state:'staged_verified_not_published',rosterCount:1,batchCount:1,writeAuthorized:false,publicationAllowed:false}),record('marks_staging/'+publicationId+'/batches/b0000',{...scope,format:'smss-v47-staged-page-v1',index:0,count:1,firstStudentId:'ram',lastStudentId:'ram',entries:[{studentId:'ram',isAbsent:false,values:{theory:30},totalObtained:30}]})];
  };
  const fixtures=[record('subjects/stagemath',{class:'6',name:'Math',active:true}),record('subjects/stagescience',{class:'6',name:'Science',active:true}),record('exams/1st',{term:'1st'}),record('exams/2nd',{term:'2nd'}),...group('pub_stage_math','stagemath','1st'),...group('pub_stage_science','stagescience','1st'),...group('pub_stage_other','stagescience','2nd')];
  await env.withSecurityRulesDisabled(async ctx=>{
   const db=ctx.firestore(),at=p=>doc(db,p);
   await setDoc(at('schools/'+sid),{id:sid,active:true});await setDoc(at(root+'members/'+actorUid),{schoolId:sid,uid:actorUid,role:'school_admin',active:true});
   for(const r of fixtures)await setDoc(at(r.path),r.data);
   const apply=(kind,targetId,expected,confirmation)=>executeReviewedSyntheticDelete({db,api:{doc,getDoc,runTransaction},schoolId:sid,actorUid,kind,targetId,classId:'6',expected,confirmation});
   const subject=await apply('subject','stagemath',fixtures,'DELETE SUBJECT '+sid+'/stagemath');assert.equal(subject.deleted,3);assert.equal(subject.verified,true);
   const remaining=fixtures.filter(r=>!r.path.includes('stagemath')&&!r.path.includes('pub_stage_math'));
   const exam=await apply('exam','1st',remaining,'DELETE EXAM '+sid+'/1st');assert.equal(exam.deleted,3);assert.equal(exam.verified,true);
   for(const r of fixtures.filter(r=>r.path.includes('pub_stage_other')||r.path.endsWith('/2nd')||r.path.endsWith('/stagescience')))assert.deepEqual((await getDoc(at(r.path))).data(),r.data);
   console.log('PASS synthetic subject and term staging deletion through common executor; unrelated second term and subject preserved');
  });
 }
 console.log('V47 Firestore emulator: staging plus official publication pointer/header/audit are server-only for all browser roles');
}finally{await env.cleanup();}

// The candidate is loaded only in the isolated emulator, after the normal
// suite. The approved deployed source and its historical hashes stay intact.
{
 const candidateRules=readFileSync(new URL('./diagnostics/academic-delete-firestore.rules',import.meta.url),'utf8');
 const env=await initializeTestEnvironment({projectId:'smss-v47-emulator-tests',firestore:{rules:candidateRules,host:'127.0.0.1',port:8187}});
 const db=uid=>env.authenticatedContext(uid).firestore();
 try{
 // Academic freeze fixture: school-scoped, read-preserving, trusted-only.
 {
  const sid='77331155',other='77331166',adminUid='freeze_admin',teacherUid='freeze_teacher',viewerUid='freeze_viewer';
  const at=(f,id,...parts)=>doc(f,'schools',id,...parts);
  await env.withSecurityRulesDisabled(async ctx=>{
   const f=ctx.firestore();
   await setDoc(doc(f,'v47_super_admins','root_super'),{active:true});
   for(const id of [sid,other]){
    await setDoc(at(f,id),{id,iemisCode:id,name:'Freeze fixture',active:true});
    for(const [uid,role] of [[adminUid,'school_admin'],[teacherUid,'teacher'],[viewerUid,'viewer']])await setDoc(at(f,id,'members',uid),{uid,schoolId:id,role,active:true});
    await setDoc(at(f,id,'students','ram'),{schoolId:id,name:'Ram',class:'5',active:true});
    await setDoc(at(f,id,'teacher_assignments',[id,teacherUid,'5','attendance'].join(':')),{schoolId:id,uid:teacherUid,classId:'5',subjectId:'attendance',active:true});
    await setDoc(at(f,id,'staff','staff1'),{schoolId:id,nameEnglish:'Original'});
   }
  });
  const adm=db(adminUid),teach=db(teacherUid),view=db(viewerUid),rootAdmin=db('root_super');
  const student=(id,name)=>({schoolId:id,name,class:'5',active:true});
  const attendance=(id,date)=>({schoolId:id,studentId:'ram',class:'5',date,present:true});
  await assertSucceeds(setDoc(at(adm,sid,'students','sita'),student(sid,'Sita')));
  await assertSucceeds(setDoc(at(teach,sid,'attendance','2026-12-01_ram'),attendance(sid,'2026-12-01')));
  await assertFails(updateDoc(at(rootAdmin,sid),{academicWriteFrozen:true}));
  await env.withSecurityRulesDisabled(async ctx=>updateDoc(at(ctx.firestore(),sid),{academicWriteFrozen:true}));
  for(const actor of [adm,teach,view,rootAdmin])await assertSucceeds(getDoc(at(actor,sid,'students','ram')));
  await assertFails(setDoc(at(adm,sid,'students','new_student'),student(sid,'New Student')));
  await assertFails(updateDoc(at(rootAdmin,sid,'students','ram'),{name:'Renamed'}));
  await assertFails(updateDoc(at(adm,sid,'staff','staff1'),{nameEnglish:'Changed'}));
  await assertFails(setDoc(at(teach,sid,'attendance','2026-12-02_ram'),attendance(sid,'2026-12-02')));
  await assertFails(updateDoc(at(teach,sid,'attendance','2026-12-01_ram'),{present:false}));
  await assertFails(setDoc(at(adm,sid,'attendance','2026-12-03_ram'),attendance(sid,'2026-12-03')));
  await assertFails(setDoc(at(adm,sid,'classes','5'),{schoolId:sid,name:'Class 5'}));
  await assertFails(setDoc(at(adm,sid,'exams','1st'),{schoolId:sid,term:'1st'}));
  await assertFails(updateDoc(at(rootAdmin,sid,'members',teacherUid),{active:false}));
  await assertFails(deleteDoc(at(rootAdmin,sid,'members',teacherUid)));
  await assertFails(updateDoc(at(rootAdmin,sid),{active:false}));
  await assertFails(updateDoc(at(rootAdmin,sid),{academicWriteFrozen:false}));
  await assertSucceeds(setDoc(at(adm,other,'students','new_student'),student(other,'Other Student')));
  await assertSucceeds(setDoc(at(teach,other,'attendance','2026-12-02_ram'),attendance(other,'2026-12-02')));
  await env.withSecurityRulesDisabled(async ctx=>updateDoc(at(ctx.firestore(),sid),{academicWriteFrozen:false}));
  await assertSucceeds(setDoc(at(adm,sid,'students','new_student'),student(sid,'New Student')));
  await assertSucceeds(setDoc(at(teach,sid,'attendance','2026-12-02_ram'),attendance(sid,'2026-12-02')));
  console.log('PASS school freeze blocks academic client writes, preserves reads and other school, restores after trusted unlock');
 }

 }finally{
  await env.cleanup();
  const restored=await initializeTestEnvironment({projectId:'smss-v47-emulator-tests',firestore:{rules,host:'127.0.0.1',port:8187}});
  await restored.cleanup();
 }
}
