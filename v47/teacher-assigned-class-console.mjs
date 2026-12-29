import {MAX_CLASS_STUDENTS} from './class-size-limit.mjs';
import {setRevisionAction} from './save-control-presentation.mjs';
import {marksInputSnapshot,guardMarksFilterChange} from './marks-workspace-leave-guard.mjs';
import {orderV46SubjectRows} from './v46-subject-order.mjs';
import {readElectiveSubjectRoster,electiveReviewNotice,selectSubjectDraftRoster,subjectDraftLoadedContext} from './elective-roster-display.mjs';
import {readTeacherSubjectRoster,subjectFault} from './teacher-subject-opening.mjs';
import {ASK_EXAM_FIRST} from './exam-choice.mjs';
import {studentDisplayName} from './student-display-name.mjs';
import {readSmssMarksExcel} from './import-class-marks-excel.mjs';
import {buildClassMarksExcelSample} from './class-marks-excel-sample.mjs';
import {loadAssignedLegacyMarks} from './assigned-legacy-marks.mjs';
import {neError,confirmSaveReview} from './nepali-feedback.mjs';
import {connectSchoolFirebase,startVerifiedSchoolActivity,enforceSchoolIdle,bindVerifiedModuleActivity} from './school-firebase-client.mjs';
import {discoverVerifiedSubjectExamSettings} from './discover-subject-exam-settings.mjs';
import {completeClassDraftId} from './complete-class-draft-document.mjs';
import {inspectConfiguredClassMarks} from './configured-mark-preflight.mjs';
import {teacherDisplayColumns,refreshTeacherRowFullMarks,achievementLabel} from './teacher-mark-display.mjs';
import {saveTeacherMarksToMainLedger} from './teacher-direct-main-ledger-save.mjs';
import {readElectiveManifest} from './elective-roster-manifest.mjs';
import {saveVerifiedTeacherClassDraft} from './save-verified-teacher-class-draft.mjs';
import {verifyReviewedClassSnapshot} from './spark-reviewed-class-save.mjs';
import {verifyStoredTeacherClassDraft} from './teacher-class-draft.mjs';
import {isActiveEnrolledStudent} from './student-enrollment-status.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
import {verifyTeacherSubjectAssignment} from './verified-teacher-subject-assignment.mjs';
import {verifyTeacherAttendanceDuty} from './verified-teacher-attendance-duty.mjs';
import {loadCompleteClassRoster} from './complete-class-roster.mjs';
import {loadDisplayClassRoster} from './draft-roster-source.mjs';
import {validateSchoolId,schoolRouteHint} from './school-paths.mjs';
import {SCHOOL_CLASSES} from './class-catalog.mjs';
export function mountTeacherAssignedClass({root=document,connection=null,requestedSchool=schoolRouteHint(location.search),expectedRole=null,isCurrent=()=>true,initialClass=null}={}){
let disposed=false,unsubscribe=null,connecting=false;
const active=()=>!disposed&&isCurrent();
const $=id=>root.getElementById(id);
let auth,authSdk,api,db,actor=null,schoolId=null,epoch=0,selectionEpoch=0,busy=false;
let draftContext=null,draftInspected=false,draftEpoch=0;
let savedFormSnapshot=null,draftRecoveryRequired=false;
const hasLocalMarkEdits=()=>!!draftContext&&(draftRecoveryRequired||savedFormSnapshot!==null&&marksInputSnapshot($('teacherDraftRows'))!==savedFormSnapshot);
const canDiscardLocalMarks=()=>!busy&&(!hasLocalMarkEdits()||window.confirm('असुरक्षित अङ्क हटाएर छनोट परिवर्तन वा Reload गर्ने?'));
const teacherFilterKeys={classId:'classId',subjectId:'subjectId',draftTerm:'examId'};
for(const id of Object.keys(teacherFilterKeys))$(id).addEventListener('change',event=>{if(draftContext)guardMarksFilterChange({event,previous:draftContext[teacherFilterKeys[id]],canDiscard:canDiscardLocalMarks})},true);
let attendanceClasses=new Set();
function setDutyClasses(classes,selected){$('classId').replaceChildren();for(const cls of classes){const option=document.createElement('option');option.value=cls;option.textContent=cls;$('classId').append(option)}if(classes.includes(selected))$('classId').value=selected;}

const message=text=>{if(active())$('message').textContent=text};
// Right above Show Students: why a subject does not open.
const notice=text=>{const e=$('subjectNotice');if(e){e.textContent=text;e.hidden=!text}else if(text)message(($('message').textContent+' '+text).trim())};
function clear(){clearTeacherDraft();epoch++;selectionEpoch++;actor=null;schoolId=null;attendanceClasses=new Set();setDutyClasses(SCHOOL_CLASSES,SCHOOL_CLASSES[0]);$('subjectId').replaceChildren();$('work').hidden=true;$('students').replaceChildren();$('count').textContent='';$('logout').disabled=true;$('load').disabled=true;$('loadAttendance').disabled=true}
function lock(value){busy=value;lockTeacherDraft(value);for(const id of ['login','logout','load','loadAttendance','loadAssignments','classId','subjectId','schoolId','email','password'])$(id).disabled=value;if(!value){$('login').disabled=!auth;$('logout').disabled=!actor;$('load').disabled=!actor||!$('subjectId').value;$('loadAttendance').disabled=!actor||!attendanceClasses.has($('classId').value);$('loadAssignments').disabled=!actor;$('schoolId').disabled=!!actor;$('email').disabled=!!actor;$('password').disabled=!!actor}}
async function verifiedSession(uid,id){
 if(!active()||(connection&&id!==requestedSchool)||(expectedRole&&expectedRole!=='teacher'))throw Error('Teacher workspace changed');
 const session=await verifySchoolSession({schoolId:id,uid,readDocument:async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null}});
 if(session.role!=='teacher')throw new Error('Active Teacher membership required');
 if(!active()||auth?.currentUser?.uid!==uid)throw new Error('Authentication changed');
 return session;
}
$('connect').onclick=async()=>{if(!active()||connecting||auth)return;connecting=true;try{const connected=connection??await connectSchoolFirebase();if(!active())return;({auth,authSdk,db,api}=connected);unsubscribe=authSdk.onAuthStateChanged(auth,user=>{if(!active())return;if(actor&&user?.uid!==actor.uid){clear();message('प्रयोगकर्ता सत्र परिवर्तन भयो। पुनः लगइन गर्नुहोस्।')}if(!busy)lock(false)});$('connect').disabled=true;$('login').disabled=false;if(requestedSchool){$('schoolId').value=validateSchoolId(requestedSchool);if(auth.currentUser)queueMicrotask(()=>{if(active())$('login').click()})}message(auth.currentUser?'Loading…':'Login गर्नुहोस्।')}catch(e){message('जडान असफल: '+neError(e))}finally{connecting=false}};
$('login').onclick=async()=>{
 if(!active()||busy||!auth)return;
 clear();const request=epoch;lock(true);
 try{
  const id=validateSchoolId($('schoolId').value.trim());
  if(connection&&id!==requestedSchool)throw Error('Dashboard school changed');
  const freshSignIn=!auth.currentUser;if(connection&&freshSignIn)throw Error('Dashboard login required');const credential=freshSignIn?await authSdk.signInWithEmailAndPassword(auth,$('email').value,$('password').value):{user:auth.currentUser};
  $('password').value='';
  if(!freshSignIn&&!await enforceSchoolIdle(auth,authSdk))throw Error('Teacher session expired');
  if(!active()||request!==epoch)throw new Error('Login changed');
  const session=await verifiedSession(credential.user.uid,id);
  if(!active()||request!==epoch)throw new Error('Login changed');
  if(id!==$('schoolId').value.trim())throw new Error('School selection changed');
  actor={uid:session.uid,role:'teacher',active:true,schoolId:id};if(freshSignIn)startVerifiedSchoolActivity();{const activityMember=actor;bindVerifiedModuleActivity(activityMember,()=>active()&&actor===activityMember&&auth?.currentUser?.uid===activityMember.uid);}schoolId=id;$('work').hidden=false;message('शिक्षकको लगइन सफल भयो। आफ्नो कक्षा र विषय छान्नुहोस्।');
 }catch(e){if(active()&&request===epoch){clear();const failedEpoch=epoch;try{if(!connection)await authSdk.signOut(auth)}catch{}if(epoch===failedEpoch){lock(false);message('लगइन असफल: '+neError(e))}}}
 finally{if(request===epoch)lock(false)}
 if(request===epoch&&actor)await loadAssignedSubjects(true);
};
$('logout').onclick=async()=>{if(!active()||busy||connection)return;lock(true);clear();try{await authSdk.signOut(auth);message('सफलतापूर्वक लगआउट भयो।')}catch(e){message('लगआउट असफल: '+neError(e))}finally{lock(false)}};
$('classId').addEventListener('change',()=>{clearTeacherDraft();$('students').replaceChildren();$('count').textContent='';$('subjectId').replaceChildren();selectionEpoch++;if(!busy){lock(false);void loadAssignedSubjects(false)}});
$('subjectId').addEventListener('change',()=>{clearTeacherDraft();$('students').replaceChildren();$('count').textContent='';selectionEpoch++;if(!busy)lock(false)});
$('loadAssignments').onclick=()=>loadAssignedSubjects(false);
async function loadAssignedSubjects(chooseInitialClass){
 if(busy||!actor||!canDiscardLocalMarks())return;
 const request=epoch,selection=selectionEpoch,uid=actor.uid,id=schoolId,examId=$('draftTerm').value;
 let classId=$('classId').value;
 notice('');clearTeacherDraft();attendanceClasses=new Set();$('subjectId').replaceChildren();$('students').replaceChildren();$('count').textContent='';lock(true);message('तोकिएको कक्षा र Term का विषय जाँच हुँदैछ…');
 const revalidate=async()=>{if(!active()||request!==epoch||selection!==selectionEpoch||auth?.currentUser?.uid!==uid||actor?.uid!==uid||actor?.role!=='teacher'||actor?.active!==true||actor?.schoolId!==id||schoolId!==id||classId!==$('classId').value||examId!==$('draftTerm').value)throw new Error('School session or selection changed')};
 // List rendering is read-only: bracket the batch with live membership checks.
 // All assignment and settings lookups remain server-only and Rules-authorized.
 // Nested service callbacks check the current selection without repeated school/member reads.
 const verifyLive=async()=>{await revalidate();await verifiedSession(uid,id);await revalidate()};
 try{
  if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login expired');
  await verifyLive();
  const seen=new Set(),duties=[];
  let cursor=null,pages=0;
  do{
   const constraints=[api.where('uid','==',uid),api.orderBy('__name__'),api.limit(100)];
   if(cursor)constraints.push(api.startAfter(cursor));
   const snap=await api.getDocsFromServer(api.query(api.collection(db,'schools',id,'teacher_assignments'),...constraints));
   await revalidate();
   if(!Array.isArray(snap?.docs)||snap.docs.length>100)throw new Error('Invalid teacher assignment page');
   if(++pages>20)throw new Error('Teacher assignment pagination limit exceeded');
   for(const document of snap.docs){
    const data=document.data();
    if(!document.id||document.id!==id+':'+uid+':'+data.classId+':'+data.subjectId||data.uid!==uid||data.schoolId!==id)throw new Error('Cross-school or forged teacher assignment');
    if(data.active!==true)continue;
    if(!SCHOOL_CLASSES.includes(data.classId)||typeof data.subjectId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(data.subjectId)||seen.has(document.id))throw Error('Invalid active teacher assignment');
    seen.add(document.id);duties.push(data);
   }
   if(duties.length>300)throw new Error('Too many assigned duties');
   const next=snap.docs.length===100?snap.docs.at(-1):null;
   if(next&&next.id===cursor?.id)throw new Error('Teacher assignment pagination stalled');
   cursor=next;
  }while(cursor);
  await verifyLive();
  const assignedClasses=SCHOOL_CLASSES.filter(cls=>duties.some(d=>d.classId===cls));
  attendanceClasses=new Set(duties.filter(d=>d.subjectId==='attendance').map(d=>d.classId));
  if(chooseInitialClass||!assignedClasses.includes(classId)){
   const first=chooseInitialClass&&assignedClasses.includes(initialClass)?initialClass:SCHOOL_CLASSES.find(cls=>duties.some(d=>d.classId===cls&&d.subjectId!=='attendance'))??assignedClasses[0];
   classId=first??'';
  }
  setDutyClasses(assignedClasses,classId);
  if(!assignedClasses.length){message('School Admin ले कुनै सक्रिय कक्षा वा विषय तोक्नुभएको छैन।');return;}
  if(!examId){message('पहिले Exam Type छान्नुहोस्।');return;}
  await verifyLive();
  const subjects=duties.filter(d=>d.classId===classId&&d.subjectId!=='attendance').map(d=>d.subjectId);
  const verified=[],withoutSettings=[];let closed=0;
  const serverApi={...api,getDoc:api.getDocFromServer,getDocs:api.getDocsFromServer};
  // Asked for side by side, so a class with many subjects takes as many trips to the server as a class with one.
  const checked=await Promise.all(subjects.map(async subjectId=>{
   // A subject the school has closed since then, or one without settings, must not hide the others.
   let subject;
   try{subject=await verifyTeacherSubjectAssignment({db,api:serverApi,actor,schoolId:id,classId,subjectId,revalidate})}
   catch(e){if(e?.code==='smss/assigned-subject-closed')return {closed:true};throw e}
   let settings;
   try{settings=await discoverVerifiedSubjectExamSettings({db,api:serverApi,schoolId:id,classId,subjectId,examId,revalidate})}
   catch(e){await revalidate();if(subjectFault(e))return {withoutSettings:{id:subjectId,name:subject.subjectName}};throw e}
   if(settings.settingsId!==completeClassDraftId({classId,subjectId,examId}))throw Error('Invalid configured subject identity');
   return {id:subjectId,name:subject.subjectName};
  }));
  for(const item of checked){if(item.closed)closed++;else if(item.withoutSettings!==undefined)withoutSettings.push(item.withoutSettings);else verified.push(item)}
  await verifyLive();
  if(classId!==$('classId').value)throw new Error('Class changed');
  $('subjectId').replaceChildren();
  const placeholder=document.createElement('option');placeholder.value='';placeholder.textContent='Select a verified subject';$('subjectId').append(placeholder);
  for(const subject of orderV46SubjectRows(verified.sort((a,b)=>a.name.localeCompare(b.name,'en',{sensitivity:'base'})||a.id.localeCompare(b.id)),classId)){
   const option=document.createElement('option');option.value=subject.id;option.textContent=subject.name;$('subjectId').append(option);
  }
  if(verified.length===1)$('subjectId').value=verified[0].id;
  // Named in the list too, so that the teacher sees why the subject does not open.
  for(const {id,name} of withoutSettings){const option=document.createElement('option');option.value=id;option.dataset.closed='1';option.textContent=name+' (Full marks not set)';$('subjectId').append(option)}
  $('load').disabled=true;
  if(!subjects.length){message('');notice('यो कक्षामा तपाईंलाई दैनिक हाजिरी मात्र तोकिएको छ। विद्यार्थी Attendance मा देखिन्छन्।');return}
  message(verified.length+' विषय उपलब्ध।');
  notice((withoutSettings.length?'पूर्णाङ्क राखिएको छैन: '+withoutSettings.map(s=>s.name).join(', ')+'। School Admin ले Subjects & Assessment Settings मा यो परीक्षाको पूर्णाङ्क राखेपछि विद्यार्थी देखिन्छन्। ':'')+
   (closed?closed+' तोकिएको विषय विद्यालयको सूचीबाट हटाइएको छ। School Admin ले Users & Roles मा सही विषय तोक्नुपर्छ।':''));
 }catch(e){if(request===epoch&&selection===selectionEpoch){$('subjectId').replaceChildren();message('तोकिएको विषय लोड भएन: '+neError(e))}}
 finally{if(request===epoch)lock(false)}
}
$('load').onclick=async()=>{
 if(busy||!actor)return;
 const request=epoch,selection=selectionEpoch,uid=actor.uid,id=schoolId,classId=$('classId').value,subjectId=$('subjectId').value.trim();
 $('students').replaceChildren();$('count').textContent='';lock(true);
 const revalidate=async()=>{if(request!==epoch||selection!==selectionEpoch||auth?.currentUser?.uid!==uid||actor?.uid!==uid||schoolId!==id)throw new Error('School session or selection changed');await verifiedSession(uid,id)};
 try{
  await verifyTeacherSubjectAssignment({db,api,actor,schoolId:id,classId,subjectId,revalidate});
  const roster=await loadCompleteClassRoster({db,api:{...api,getDocs:api.getDocsFromServer},actor,schoolId:id,classId});
  const elective=await readElectiveSubjectRoster({db,api,actor,schoolId:id,classId,subjectId,expectedStudentIds:roster.studentIds,assertCurrent:revalidate});
  const displayRoster=elective??roster;
  await revalidate();
  await verifyTeacherSubjectAssignment({db,api,actor,schoolId:id,classId,subjectId,revalidate});
  if(request!==epoch||selection!==selectionEpoch||classId!==$('classId').value||subjectId!==$('subjectId').value.trim())throw new Error('Selection changed');
  const fragment=document.createDocumentFragment();
  for(const student of [...displayRoster.students].sort((a,b)=>studentDisplayName(a).localeCompare(studentDisplayName(b),'en',{sensitivity:'base',numeric:true})||a.id.localeCompare(b.id))){
   const tr=document.createElement('tr');
   for(const value of [studentDisplayName(student),student.class,student.id]){const td=document.createElement('td');td.textContent=String(value);tr.append(td)}
   fragment.append(tr);
  }
  $('students').append(fragment);$('count').textContent=elective?electiveReviewNotice(elective):roster.count+' assigned-class students (read-only)';message(elective?electiveReviewNotice(elective):'विद्यार्थी सूची लोड भयो। Show Students बाट अङ्क भर्नुहोस्।');
 }catch(e){if(request===epoch&&selection===selectionEpoch){$('students').replaceChildren();$('count').textContent='';message('अनुमति छैन वा विद्यार्थी सूची उपलब्ध भएन: '+neError(e))}}
 finally{if(request===epoch)lock(false)}
};

$('loadAttendance').onclick=async()=>{
 if(busy||!actor)return;
 const request=epoch,selection=selectionEpoch,uid=actor.uid,id=schoolId,classId=$('classId').value;
 $('students').replaceChildren();$('count').textContent='';lock(true);
 const revalidate=async()=>{if(request!==epoch||selection!==selectionEpoch||auth?.currentUser?.uid!==uid||actor?.uid!==uid||schoolId!==id)throw new Error('School session or selection changed');await verifiedSession(uid,id)};
 try{
  await verifyTeacherAttendanceDuty({db,api,actor,schoolId:id,classId,revalidate});
  const roster=await loadCompleteClassRoster({db,api,actor,schoolId:id,classId});
  await revalidate();
  await verifyTeacherAttendanceDuty({db,api,actor,schoolId:id,classId,revalidate});
  if(request!==epoch||selection!==selectionEpoch||classId!==$('classId').value)throw new Error('Class changed');
  const fragment=document.createDocumentFragment();
  for(const student of [...roster.students].sort((a,b)=>studentDisplayName(a).localeCompare(studentDisplayName(b),'en',{sensitivity:'base',numeric:true})||a.id.localeCompare(b.id))){
   const tr=document.createElement('tr');
   for(const value of [studentDisplayName(student),student.class,student.id]){const td=document.createElement('td');td.textContent=String(value);tr.append(td)}
   fragment.append(tr);
  }
  $('students').append(fragment);$('count').textContent=roster.count+' attendance-duty students (read-only)';
  message('Attendance जिम्मेवारी प्रमाणित भयो। विद्यार्थी सूची मात्र देखाइएको छ; Save गर्न मिल्दैन।');
 }catch(e){if(request===epoch&&selection===selectionEpoch){$('students').replaceChildren();$('count').textContent='';message('हाजिरी जिम्मेवारीको अनुमति छैन वा विद्यार्थी सूची उपलब्ध भएन: '+neError(e))}}
 finally{if(request===epoch)lock(false)}
};

function clearTeacherDraft(){
 resetLegacyMarks();
 draftEpoch++;draftContext=null;setRevisionAction($('saveTeacherDraft'),null,'Main Mark Ledger (not published)');draftInspected=false;draftRecoveryRequired=false;savedFormSnapshot=null;
 $('teacherDraftRows').replaceChildren();$('teacherDraftHeader').replaceChildren();
 $('teacherDraftStatus').textContent='';$('teacherDraftStatus').removeAttribute('title');
 $('inspectTeacherDraft').disabled=true;$('saveTeacherDraft').disabled=true;
 $('teacherExcelFile').value='';$('teacherExcelFile').disabled=true;$('teacherExcelImport').disabled=true;$('teacherExcelSample').disabled=true;
}
function lockTeacherDraft(value){
 setRevisionAction($('saveTeacherDraft'),draftContext?.revision,'Main Mark Ledger (not published)');
 $('teacherDraftArea').hidden=!actor;
 $('draftTerm').disabled=value||!actor;
 $('loadLegacyMarks').disabled=value||!actor||!$('subjectId').value||!['1st','2nd','3rd','final'].includes($('draftTerm').value);
 $('loadTeacherDraft').disabled=value||!actor;
 $('inspectTeacherDraft').disabled=value||!draftContext||draftRecoveryRequired;
 $('saveTeacherDraft').disabled=value||!draftContext||draftContext.students.length>MAX_CLASS_STUDENTS||!draftInspected||draftRecoveryRequired;
 $('teacherExcelFile').disabled=value||!draftContext||draftRecoveryRequired;$('teacherExcelSample').disabled=value||!draftContext||draftRecoveryRequired;$('teacherExcelImport').disabled=value||!draftContext||draftRecoveryRequired||!$('teacherExcelFile').files?.length;
 for(const input of $('teacherDraftRows').querySelectorAll('input')){input.readOnly=draftRecoveryRequired;input.disabled=value||(draftRecoveryRequired&&input.matches('input[data-absent]'))||
  (input.matches('input[data-component]')&&input.closest('tr')?.querySelector('input[data-absent]')?.checked===true);}
}
let legacyRequest=0;
function resetLegacyMarks(){legacyRequest++;$('legacyMarkRows').replaceChildren();$('legacyMarkStatus').textContent=''}
$('loadLegacyMarks').onclick=async()=>{
 if(busy||!actor)return;
 resetLegacyMarks();const req=legacyRequest,member=actor,klass=$('classId').value,sub=$('subjectId').value,term=$('draftTerm').value;
 const check=()=>{if(req!==legacyRequest||actor!==member||auth?.currentUser?.uid!==member.uid||schoolId!==member.schoolId||$('classId').value!==klass||$('subjectId').value!==sub||$('draftTerm').value!==term)throw Error('Marks selection changed')};
 lock(true);$('legacyMarkStatus').textContent='पहिलेका अङ्क जाँच हुँदैछन्…';
 try{
  if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login expired');
  const result=await loadAssignedLegacyMarks({db,api,actor:member,schoolId:member.schoolId,classId:klass,subjectId:sub,term,assertCurrent:check});check();
  const fragment=document.createDocumentFragment();
  for(const row of result.rows){
   const tr=document.createElement('tr');
   for(const value of [row.studentName,row.studentId,row.examId,row.isAbsent?'Yes':'No',row.scores.map(s=>s.name+': '+(s.obtained??'—')+' / '+s.fullMarks).join(' · '),(row.totalObtained??'—')+' / '+(row.totalFullMarks??'—')]){
    const td=document.createElement('td');td.textContent=String(value);tr.append(td)
   }fragment.append(tr);
  }
  $('legacyMarkRows').append(fragment);$('legacyMarkStatus').textContent=result.rows.length+' मूल Marks अभिलेख उपलब्ध छन्। अङ्क परिवर्तन वा प्रकाशन भएको छैन।';
 }catch(e){if(req===legacyRequest)$('legacyMarkStatus').textContent='मूल अङ्क खोल्न सकिएन: '+neError(e)}
 finally{if(actor===member)lock(false)}
};
$('draftTerm').onchange=()=>{clearTeacherDraft();selectionEpoch++;$('subjectId').replaceChildren();$('students').replaceChildren();$('count').textContent='';if(!busy){lock(false);void loadAssignedSubjects(false)}};
$('teacherDraftRows').addEventListener('input',event=>{
 if(draftRecoveryRequired||!event.target?.matches?.('input[data-component],input[data-absent]'))return;
 if(event.target.matches('input[data-absent]')){
  const row=event.target.closest('tr');
  for(const input of row.querySelectorAll('input[data-component]')){
   input.value='';input.disabled=event.target.checked;
  }
 }
 if(draftContext)refreshTeacherRowFullMarks(event.target.closest('tr'),draftContext.settings.components,draftContext.classId);
 draftInspected=false;$('saveTeacherDraft').disabled=true;
 $('teacherDraftStatus').textContent='अङ्क परिवर्तन भयो। Check All Marks थिच्नुहोस्।';
});
function collectTeacherDraft(){
 if(!draftContext||!actor||actor.role!=='teacher'||auth?.currentUser?.uid!==actor.uid)
  throw Error('Teacher Login or Mark Entry context missing');
 const rows=[...$('teacherDraftRows').children],seen=new Map();
 if(rows.length!==draftContext.students.length)throw Error('Student rows changed; reload');
 for(const row of rows){
  if(!row.dataset.studentId||seen.has(row.dataset.studentId))throw Error('Duplicate student row');
  seen.set(row.dataset.studentId,row);
 }
 return draftContext.students.map(student=>{
  const row=seen.get(student.id);
  if(!row)throw Error('Missing student row '+student.id);
  const absent=row.querySelectorAll('input[data-absent]');
  if(absent.length!==1)throw Error('Missing student absence value');
  const values={};
  for(const component of draftContext.settings.components){
   const input=[...row.querySelectorAll('input[data-component]')].filter(el=>el.dataset.component===component.key);
   if(input.length!==1)throw Error('Invalid subject component fields');
   values[component.key]=input[0].value;
  }
  if(row.querySelectorAll('input[data-component]').length!==draftContext.settings.components.length)
   throw Error('Unexpected subject marks fields');
  return {studentId:student.id,isAbsent:absent[0].checked,
   values:absent[0].checked?{}:values};
 });
}
$('loadTeacherDraft').onclick=async()=>{
 if(busy||!actor||actor.role!=='teacher'||!canDiscardLocalMarks())return;
 clearTeacherDraft();
 // The button always answers: what is still to be chosen, or why the subject does not open.
 const chosen=$('subjectId').selectedOptions[0];
 if(!$('draftTerm').value){$('teacherDraftStatus').textContent=ASK_EXAM_FIRST;return}
 if(!chosen?.value||chosen.dataset.closed){$('teacherDraftStatus').textContent=chosen?.dataset.closed||![...$('subjectId').options].some(o=>o.value&&!o.dataset.closed)?$('subjectNotice')?.textContent||$('message').textContent:'पहिले विषय छान्नुहोस्।';return}
 const current=++draftEpoch,request=epoch,selection=selectionEpoch,
  uid=actor.uid,id=schoolId,classId=$('classId').value,
  subjectId=$('subjectId').value,examId=$('draftTerm').value;
 lock(true);let stage='विद्यालय र शिक्षकको जिम्मेवारी';$('teacherDraftStatus').textContent='विद्यालय, Assignment, Examination Settings र पूरा कक्षा जाँच हुँदैछ…';
 const revalidate=async()=>{
  if(current!==draftEpoch||request!==epoch||selection!==selectionEpoch||
   auth?.currentUser?.uid!==uid||actor?.uid!==uid||schoolId!==id||
   classId!==$('classId').value||subjectId!==$('subjectId').value||examId!==$('draftTerm').value)
   throw Error('Teacher Login or selected class changed');
 };
 const serverApi={...api,getDoc:api.getDocFromServer,getDocs:api.getDocsFromServer};
 const verifyLive=async()=>{
  await revalidate();
  const session=await verifySchoolSession({schoolId:id,uid,readDocument:async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null;}});
  if(session.role!=='teacher')throw Error('Active Teacher membership required');
  await revalidate();
 };
 try{
  if(!await enforceSchoolIdle(auth,authSdk))throw Error('Teacher session expired');
  await verifyLive();
  await verifyTeacherSubjectAssignment({db,api:serverApi,actor,schoolId:id,classId,subjectId,revalidate});
  stage='परीक्षा Settings';
  const settings=await discoverVerifiedSubjectExamSettings({
   db,api:serverApi,schoolId:id,classId,subjectId,examId,revalidate});
  stage='विद्यार्थी सूची: school registry';
  let roster=await loadDisplayClassRoster({db,api:serverApi,actor,schoolId:id,classId});
  stage='विद्यार्थी सूची: elective roster';
  const elective=await readTeacherSubjectRoster({roster,db,api:serverApi,actor,schoolId:id,classId,subjectId,assertCurrent:revalidate});
  roster=selectSubjectDraftRoster(roster,elective);
  await revalidate();
  if(roster.students.some(s=>!isActiveEnrolledStudent(s)))throw Error('Inactive student in class roster');
  // Match Save routing exactly: only enabled, supported IEMIS scopes read
  // the shared ledger. NEB and other guarded scopes restore their private Draft.
  stage='Main Mark Ledger: school flags';
  const schoolSnap=await api.getDocFromServer(api.doc(db,'schools',id));
  const directLedger=schoolSnap.exists()&&schoolSnap.data()?.sparkReviewedClassSavesEnabled===true&&
   schoolSnap.data()?.sparkAssignedTeacherInternalSaveEnabled===true&&roster.mode==='ready'&&
   /^(?:[1-9]|1[0-2])$/.test(classId)&&['1st','2nd','3rd','final'].includes(examId);
  stage='Main Mark Ledger: roster manifest';
  const manifestSnap=directLedger?await api.getDocFromServer(api.doc(db,'schools',id,'class_roster_manifests',classId)):null;
  stage='Main Mark Ledger: saved record';
  const ledgerSnap=directLedger?await api.getDocFromServer(api.doc(db,'schools',id,'spark_reviewed_class_saves',settings.settingsId)):null;
  const savedLedger=ledgerSnap?.exists?.()?verifyReviewedClassSnapshot({schoolId:id,classId,subjectId,examId,manifest:manifestSnap.data(),settings:{...settings,id:settings.settingsId},saved:ledgerSnap.data(),elective:directLedger&&roster.elective?await readElectiveManifest({db,api,schoolId:id,classId,subjectId}):undefined}):null;
  let restored=null;
  if(!directLedger){
   stage='सुरक्षित Draft';
   const draftRef=api.doc(db,'schools',id,'teacher_mark_drafts',uid,'class_drafts',settings.settingsId);
   const draftSnap=await api.getDocFromServer(draftRef);
   await revalidate();
   restored=draftSnap?.exists?.()?verifyStoredTeacherClassDraft({actor,schoolId:id,classId,subjectId,examId,settings,expectedStudentIds:roster.studentIds,stored:draftSnap.data()}):null;
  }
  await verifyTeacherSubjectAssignment({db,api:serverApi,actor,schoolId:id,classId,subjectId,revalidate});
  await verifyLive();
  if(current!==draftEpoch)return;
  const students=[...roster.students].sort((a,b)=>
   studentDisplayName(a).localeCompare(studentDisplayName(b),'en',{numeric:true})||a.id.localeCompare(b.id));
  draftContext={schoolId:id,classId,subjectId,examId,settings,students,revision:restored?.revision??0,saveRevision:savedLedger?.saveRevision??0,loadedContext:subjectDraftLoadedContext(roster,settings)};
  const previous=new Map((savedLedger?.entries??restored?.entries??[]).map(row=>[row.studentId,row]));
  const header=$('teacherDraftHeader');header.replaceChildren();
  const columns=teacherDisplayColumns(settings.components,classId);
  for(const column of [{label:'Student'},{label:'Absent'},...columns]){
   const th=document.createElement('th');th.scope='col';th.textContent=column.label;
   if(column.component)th.title=achievementLabel(column.component.name)??(column.component.name+' / '+column.component.fullMarks);
   if(column.derived)th.title='No. of Learning Achievement × 4';
   header.append(th);
  }
  const fragment=document.createDocumentFragment();
  for(const student of students){
   const tr=document.createElement('tr');tr.dataset.studentId=student.id;
   const label=document.createElement('td');label.textContent=studentDisplayName(student);tr.append(label);
   const prior=previous.get(student.id);
   const absenceCell=document.createElement('td'),absent=document.createElement('input');
   absent.type='checkbox';absent.dataset.absent='1';absent.checked=prior?.isAbsent===true;
   absent.setAttribute('aria-label','Absent '+student.id);absenceCell.append(absent);tr.append(absenceCell);
   for(const column of columns){
    const td=document.createElement('td');
    if(column.derived){const value=document.createElement('output');value.dataset.derivedFullMarks='1';value.setAttribute('aria-label','Full Marks');td.append(value);tr.append(td);continue;}
    const component=column.component,input=document.createElement('input');
    input.type='number';input.step='any';input.min='0';input.max=String(component.fullMarks);
    input.dataset.component=component.key;input.setAttribute('aria-label',component.name+' '+student.id);
    if(prior&&!prior.isAbsent&&Object.hasOwn(prior.values,component.key))input.value=String(prior.values[component.key]);
    input.disabled=prior?.isAbsent===true;td.append(input);tr.append(td);
   }
   refreshTeacherRowFullMarks(tr,settings.components,classId);
   fragment.append(tr);
  }
  $('teacherDraftRows').append(fragment);
  savedFormSnapshot=marksInputSnapshot($('teacherDraftRows'));
  const status=$('teacherDraftStatus');status.removeAttribute('title');
  status.textContent=roster.count+' विद्यार्थी · '+(savedLedger?'Main Mark Ledger Revision '+savedLedger.saveRevision+' सुरक्षित छ।':restored?'Draft Revision '+restored.revision+' सुरक्षित छ।':'नयाँ Mark Entry।');
  if(elective?.openChoices)status.textContent+=' '+elective.openChoices+' Optional Subject छनोट बाँकी छ; छानेका विद्यार्थी मात्र देखाइएको छ।';
  if(students.length>MAX_CLASS_STUDENTS)status.textContent+=' एउटा कक्षामा अधिकतम १०० विद्यार्थी मात्र Save गर्न मिल्छ; समीक्षा/Excel मात्र उपलब्ध छ।';
 }catch(e){if(current===draftEpoch&&request===epoch){clearTeacherDraft();$('teacherDraftStatus').textContent='Mark Entry खोल्न सकिएन ('+stage+'): '+neError(e)}}
 finally{if(request===epoch)lock(false)}
};
// Reuse the existing Admin XLSX sample/parser. The teacher must still have a
// fresh verified assignment, settings and complete roster. Import is local only.
async function withTeacherExcel(action){
 if(busy||!draftContext||draftRecoveryRequired||actor?.role!=='teacher'||auth?.currentUser?.uid!==actor.uid)return;
 const c=draftContext,member=actor,request=epoch,current=draftEpoch;
 const check=()=>{if(epoch!==request||draftEpoch!==current||draftContext!==c||actor!==member||auth.currentUser?.uid!==member.uid||schoolId!==c.schoolId||$('classId').value!==c.classId||$('subjectId').value!==c.subjectId||$('draftTerm').value!==c.examId)throw Error('Teacher session or selection changed')};
 const serverApi={...api,getDoc:api.getDocFromServer,getDocs:api.getDocsFromServer};
 const revalidate=async()=>{check();const session=await verifySchoolSession({schoolId:c.schoolId,uid:member.uid,readDocument:async path=>{const snap=await serverApi.getDoc(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null}});check();if(session.role!=='teacher')throw Error('Teacher membership changed')};
 lock(true);
 try{
  if(!await enforceSchoolIdle(auth,authSdk))throw Error('Teacher session expired');
  await verifyTeacherSubjectAssignment({db,api:serverApi,actor:member,schoolId:c.schoolId,classId:c.classId,subjectId:c.subjectId,revalidate});
  const settings=await discoverVerifiedSubjectExamSettings({db,api:serverApi,schoolId:c.schoolId,classId:c.classId,subjectId:c.subjectId,examId:c.examId,revalidate});
  const classRoster=await loadDisplayClassRoster({db,api:serverApi,actor:member,schoolId:c.schoolId,classId:c.classId});
  const roster=selectSubjectDraftRoster(classRoster,await readTeacherSubjectRoster({roster:classRoster,db,api:serverApi,actor:member,schoolId:c.schoolId,classId:c.classId,subjectId:c.subjectId,assertCurrent:check}));
  const names=new Map(c.students.map(s=>[s.id,studentDisplayName(s)]));
  if(settings.settingsId!==c.settings.settingsId||JSON.stringify(settings.components)!==JSON.stringify(c.settings.components)||roster.count!==c.students.length||roster.students.some(s=>!isActiveEnrolledStudent(s)||names.get(s.id)!==studentDisplayName(s)))throw Error('Roster or settings changed; reload');
  await verifyTeacherSubjectAssignment({db,api:serverApi,actor:member,schoolId:c.schoolId,classId:c.classId,subjectId:c.subjectId,revalidate});
  check();
  await action({c,settings,roster,check,revalidate:async()=>{await verifyTeacherSubjectAssignment({db,api:serverApi,actor:member,schoolId:c.schoolId,classId:c.classId,subjectId:c.subjectId,revalidate});check()}});
 }catch(e){if(epoch===request&&draftEpoch===current)$('teacherDraftStatus').textContent='Excel कार्य असफल: '+neError(e)}
 finally{if(epoch===request)lock(false)}
}
$('teacherExcelFile').onchange=()=>{if(!busy)lockTeacherDraft(false)};
$('teacherExcelSample').onclick=()=>withTeacherExcel(async({c,settings,check})=>{
 const blob=buildClassMarksExcelSample({...c,settings,students:c.students});check();
 const url=URL.createObjectURL(blob),link=document.createElement('a');
 link.href=url;link.download=['smss-v47-teacher-marks-sample',c.schoolId,c.classId,c.subjectId,c.examId].join('-')+'.xlsx';
 document.body.append(link);try{link.click()}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}
 $('teacherDraftStatus').textContent='Excel Sample डाउनलोड भयो। कुनै अङ्क सुरक्षित गरिएको छैन।';
});
$('teacherExcelImport').onclick=()=>{
 const file=$('teacherExcelFile').files?.[0];if(!file||busy||!draftContext||draftRecoveryRequired)return;
 $('teacherDraftStatus').textContent='Excel अभिलेख जाँच हुँदैछ…';
 return withTeacherExcel(async({c,settings,roster,check,revalidate})=>{
  const drafts=await readSmssMarksExcel(file,{...c,settings,students:roster.students});
  const result=inspectConfiguredClassMarks({...c,settings,expectedStudentIds:roster.studentIds,drafts});
  if(!result.complete)throw Error('Excel marks incomplete or invalid');
  await revalidate();check();
  // Collect every destination before changing any row. Failed import leaves
  // existing edits untouched, and success still requires Validate and Save.
  const byId=new Map(drafts.map(d=>[d.studentId,d]));
  const rows=[...$('teacherDraftRows').children];
  if(rows.length!==byId.size||new Set(rows.map(r=>r.dataset.studentId)).size!==byId.size)throw Error('Student rows changed');
  const targets=rows.map(row=>{
   const draft=byId.get(row.dataset.studentId),absent=row.querySelector('input[data-absent]'),inputs=[...row.querySelectorAll('input[data-component]')];
   if(!draft||!absent||inputs.length!==settings.components.length||new Set(inputs.map(i=>i.dataset.component)).size!==inputs.length||inputs.some(i=>!settings.components.some(s=>s.key===i.dataset.component)))throw Error('Invalid marks destination');
   return {draft,absent,inputs};
  });
  for(const {draft,absent,inputs} of targets){absent.checked=draft.isAbsent;for(const input of inputs){input.value=draft.isAbsent?'':String(draft.values[input.dataset.component]);input.disabled=draft.isAbsent}refreshTeacherRowFullMarks(absent.closest('tr'),settings.components,c.classId)}
  draftInspected=false;
  $('teacherDraftStatus').textContent='Excel बाट '+drafts.length+' विद्यार्थीका अङ्क भरिए। पुनः Validate गर्नुहोस्। Save गरिएको छैन।';
 });
};
$('inspectTeacherDraft').onclick=()=>{
 if(busy||!draftContext||draftRecoveryRequired||!actor||actor.uid!==auth?.currentUser?.uid)return;
 const c=draftContext;
 if(c.schoolId!==schoolId||c.classId!==$('classId').value||
  c.subjectId!==$('subjectId').value||c.examId!==$('draftTerm').value){
  clearTeacherDraft();return;
 }
 try{
  const result=inspectConfiguredClassMarks({schoolId:c.schoolId,classId:c.classId,
   subjectId:c.subjectId,examId:c.examId,settings:c.settings,
   expectedStudentIds:c.students.map(s=>s.id),drafts:collectTeacherDraft()});
  draftInspected=result.complete;
  $('teacherDraftStatus').textContent=result.complete?
   'सबै '+result.rosterCount+' विद्यार्थीका अंक मिलेको छ। Save गर्न तयार छ।':
   'अङ्क अपूर्ण छन्: '+result.missing.length+' छुटेका र '+result.invalid.length+' अमान्य अंक।';
 }catch(e){draftInspected=false;$('teacherDraftStatus').textContent='अङ्क जाँच असफल: '+neError(e)}
 lockTeacherDraft(false);
};
$('saveTeacherDraft').onclick=async()=>{
 if(busy||!draftContext||!draftInspected||draftRecoveryRequired||actor?.role!=='teacher')return;
 if(draftContext.students.length>MAX_CLASS_STUDENTS){$('teacherDraftStatus').textContent='एउटा कक्षामा अधिकतम १०० विद्यार्थी मात्र Save गर्न मिल्छ। समीक्षा/Excel मात्र उपलब्ध छ; कुनै अङ्क सुरक्षित गरिएको छैन।';return;}
 const c=draftContext,request=epoch,current=draftEpoch,selectedActor=actor;
 
 let drafts;
 try{drafts=collectTeacherDraft()}catch(e){$('teacherDraftStatus').textContent=neError(e);return}
 lock(true);
 $('teacherDraftStatus').textContent='सम्पूर्ण कक्षाको अङ्क पुनः प्रमाणित हुँदैछ…';
 try{
  if(!await enforceSchoolIdle(auth,authSdk))throw Error('Teacher session expired');
  const check=()=>{if(epoch!==request||draftEpoch!==current||actor!==selectedActor||auth?.currentUser?.uid!==selectedActor.uid)throw Error('Teacher Login changed')};
  check();
  const schoolSnap=await api.getDocFromServer(api.doc(db,'schools',c.schoolId));check();
  const sharedLedgerEnabled=schoolSnap.exists()&&schoolSnap.data()?.sparkReviewedClassSavesEnabled===true&&schoolSnap.data()?.sparkAssignedTeacherInternalSaveEnabled===true&&/^(?:[1-9]|1[0-2])$/.test(c.classId)&&['1st','2nd','3rd','final'].includes(c.examId)&&!!c.loadedContext?.rosterVersion;
  if(sharedLedgerEnabled){
   if(!confirmSaveReview('Class: '+c.classId+' | Term: '+c.examId+' | Subject: '+c.subjectId+'\nStudents: '+drafts.length+'\nSave directly to the shared Main Mark Ledger. Online Result publication is separate.',c.saveRevision>0?'Update':'Save'))return;
   const saved=await saveTeacherMarksToMainLedger({db,api,auth,actor:selectedActor,schoolId:c.schoolId,classId:c.classId,subjectId:c.subjectId,examId:c.examId,drafts,loadedContext:c.loadedContext,expectedSaveRevision:c.saveRevision,check});
   if(epoch!==request||draftEpoch!==current||actor!==selectedActor||auth?.currentUser?.uid!==selectedActor.uid)return;
   check();c.saveRevision=saved.saveRevision;setRevisionAction($('saveTeacherDraft'),c.saveRevision,'Main Mark Ledger');savedFormSnapshot=marksInputSnapshot($('teacherDraftRows'));draftInspected=false;
   $('teacherDraftStatus').textContent=saved.rosterCount+' विद्यार्थीको अङ्क साझा Main Mark Ledger मा सुरक्षित भयो। Online Result Publish गरिएको छैन।';
   message('Main Mark Ledger मा Save सफल भयो।');window.alert(saved.saveRevision>1?'Updated successfully.':'Saved successfully.');
  }else{
   if(!confirmSaveReview('Class: '+c.classId+' | Term: '+c.examId+' | Subject: '+c.subjectId+'\nStudents: '+drafts.length+'\nSave privately for Admin review only. No shared marks or publication will be changed.',c.revision>0?'Update':'Save'))return;
   const saved=await saveVerifiedTeacherClassDraft({db,api,auth,actor:selectedActor,schoolId:c.schoolId,classId:c.classId,subjectId:c.subjectId,examId:c.examId,drafts,expectedRevision:c.revision,loadedContext:c.loadedContext});
   if(epoch!==request||draftEpoch!==current||actor!==selectedActor||auth?.currentUser?.uid!==selectedActor.uid)return;
   if(saved.rosterReverified!==true)throw Error('Teacher Draft verification incomplete');
   check();c.revision=saved.revision;setRevisionAction($('saveTeacherDraft'),c.revision,'assigned subject for Admin review');savedFormSnapshot=marksInputSnapshot($('teacherDraftRows'));draftInspected=false;
   $('teacherDraftStatus').textContent=saved.rosterCount+' विद्यार्थीको अङ्क Admin review का लागि private Draft मा सुरक्षित भयो।';
   message('Private Draft saved for Admin review.');window.alert(saved.revision>1?'Updated successfully.':'Saved successfully.');
  }
 }catch(e){
  if(epoch===request&&draftEpoch===current){
   // Never discard teacher-entered marks on permission, network or quota errors.
   // A transaction may have committed even when the client cannot confirm it.
   draftRecoveryRequired=true;draftInspected=false;
   const committed=e.name==='MainLedgerPostSaveVerificationError';
   $('teacherDraftStatus').textContent=
    (committed?'Saved Revision '+e.revision+' Commit भएको हुन सक्छ, तर अन्तिम जाँच पूरा भएन। ':'Save को स्थिति पुष्टि भएन। ')+
    'भरेका अङ्क यहीँ सुरक्षित राखिएका छन्। पुनः Save नगर्नुहोस्; पहिले Admin/Main Mark Ledger मा सुरक्षित Revision जाँच्नुहोस्। कारण: '+neError(e.cause??e);
  }
 }finally{if(epoch===request)lock(false)}
};

if(requestedSchool)queueMicrotask(()=>{if(active())$('connect').click()});
const dispose=()=>{if(disposed)return;disposed=true;epoch++;selectionEpoch++;draftEpoch++;actor=null;schoolId=null;draftContext=null;attendanceClasses.clear();unsubscribe?.();};
dispose.discardLocalDraft=()=>{if(busy)return false;clearTeacherDraft();lock(false);return true};
dispose.hasPendingChanges=hasLocalMarkEdits;
dispose.hasPendingOperation=()=>!!draftContext&&busy;
return dispose;
}
if(location.pathname.endsWith('/teacher-assigned-class.html'))mountTeacherAssignedClass();
