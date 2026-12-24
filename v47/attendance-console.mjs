import {setRevisionAction} from './save-control-presentation.mjs';
import {savedAttendanceStatus} from './saved-attendance-status.mjs';
import './iemis-importer-transfer.js';
import {attendanceModule} from './iemis-direct-attendance.mjs';
import {readLegacyAttendance,exportLegacyAttendance,selectLegacyAttendance} from './legacy-attendance-history.mjs';
import {neError,confirmSaveReview} from './nepali-feedback.mjs';
import {connectSchoolFirebase,startVerifiedSchoolActivity,bindVerifiedModuleActivity,enforceSchoolIdle} from './school-firebase-client.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
import {createSchoolStore} from './firestore-adapter.mjs';
import {saveReviewedSchoolAttendance} from './attendance-service.mjs';
import {saveAssignedTeacherAttendance} from './teacher-attendance-service.mjs';
import {saveTeacherClassAttendance} from './teacher-class-attendance.mjs';
import {verifyTeacherAttendanceDuty} from './verified-teacher-attendance-duty.mjs';
import {saveLoadedClassAttendance} from './attendance-class-save.mjs';
import {saveAuthoritativeClassAttendance} from './verified-class-attendance-save.mjs';
import {requestAtomicAttendance} from './atomic-attendance-client.mjs';
import {loadClassRoster} from './attendance-roster.mjs';
import {loadAttendanceByClassDate} from './attendance-query.mjs';
import {nepalGregorianDate} from './nepal-date.mjs';
import {isActiveEnrolledStudent} from './student-enrollment-status.mjs';
import {validateSchoolId,schoolRouteHint} from './school-paths.mjs';
import {readTeacherDashboardDuties} from './teacher-dashboard-duties.mjs';
import {SCHOOL_CLASSES} from './class-catalog.mjs';
import {mountSubjectAttendancePanel} from './subject-attendance-panel.mjs';
import {mountDailyAttendanceExcelImport} from './attendance-excel-import-ui.mjs';
import {loadClassRoster as loadImportClassRoster} from './attendance-roster.mjs';
import {loadAttendanceByClassDate as loadImportAttendance} from './attendance-query.mjs';
export function mountAttendance({root=document,connection=null,requestedSchool=schoolRouteHint(location.search),expectedRole=null,isCurrent=()=>true}={}){
let disposed=false,unsubscribe=null,connecting=false;
const active=()=>!disposed&&isCurrent();
const $=id=>root.getElementById(id),status=message=>{if(active())$('message').textContent=message};
let auth,authSdk,db,api,actor,schoolId,store,signingIn=false,cursor=null,records=[],epoch=0,busy=false,rosterEpoch=0,rosterCursor=null,rosterStudents=[],rosterBusy=false,rosterSelections=new Map(),savingAttendance=false,attendanceReviewRequired=false,attendanceReviewInProgress=false;
let teacherDuty=null,dailyAllowed=false,dailyExcelImport=null;
const dailyArea=document.createElement('div');dailyArea.id='dailyAttendanceArea';dailyArea.hidden=true;
const work=$('work');
for(const node of [...work.children])if(node.id!=='heading'&&node.id!=='legacyAttendance')dailyArea.append(node);
$('heading').after(dailyArea);
const subjectPanel=mountSubjectAttendancePanel({host:work,getSession:()=>active()&&actor?{actor,auth,api,db}:null,isCurrent:active});
 // Native dashboard only: one attendance workspace at a time. No extra queries
 // or save calls on mode changes; pending inputs remain in their original form.
 let attendanceMode='daily',attendanceNav=null,subjectWorkspace=null,historyWorkspace=null;
 const attendanceModes=new Map();
 function refreshAttendanceMode(){
  if(!connection)return;
  const available={daily:dailyAllowed,subject:!!actor,history:['school_admin','viewer'].includes(actor?.role)};
  if(!available[attendanceMode])attendanceMode=available.daily?'daily':'subject';
  attendanceNav.hidden=!actor;
  dailyArea.hidden=!available.daily||attendanceMode!=='daily';
  subjectWorkspace.hidden=!available.subject||attendanceMode!=='subject';
  historyWorkspace.hidden=!available.history||attendanceMode!=='history';
  for(const [mode,button] of attendanceModes){
   button.hidden=!available[mode];button.setAttribute('aria-pressed',String(mode===attendanceMode));
  }
 }
 if(connection){
  attendanceNav=document.createElement('nav');attendanceNav.id='attendanceModeNav';attendanceNav.hidden=true;attendanceNav.setAttribute('aria-label','Attendance workspaces');
  attendanceNav.style.cssText='display:flex;gap:6px;flex-wrap:wrap;margin:8px 0';
  subjectWorkspace=document.createElement('div');subjectWorkspace.id='subjectAttendanceWorkspace';subjectWorkspace.hidden=true;
  historyWorkspace=document.createElement('div');historyWorkspace.id='attendanceHistoryWorkspace';historyWorkspace.hidden=true;
  $('heading').after(attendanceNav);work.append(subjectWorkspace,historyWorkspace);
  subjectWorkspace.append($('subjectAttendancePanel'));historyWorkspace.append($('legacyAttendance'));
  for(const [mode,label] of [['daily','Daily'],['subject','Subject'],['history','History']]){
   const button=document.createElement('button');button.type='button';button.id='attendanceMode'+mode[0].toUpperCase()+mode.slice(1);button.textContent=label;button.style.cssText='min-height:40px;flex:1 1 140px';
   button.onclick=()=>{
    if(!active()||!actor||button.hidden||mode===attendanceMode)return;
    if(savingAttendance||subjectPanel.isBusy()||attendanceReviewRequired){status('हाजिरी सुरक्षित गर्ने वा Review प्रक्रिया पूरा गर्नुहोस्।');return}
    attendanceMode=mode;refreshAttendanceMode();
   };
   attendanceModes.set(mode,button);attendanceNav.append(button);
  }
  // No repeated mode instructions; pending local selections remain protected.
 }
let savedRosterScope=null;
const rosterStatus=studentId=>savedAttendanceStatus({records,scope:savedRosterScope,schoolId,classId:$('schoolClass').value,date:$('date').value,studentId});
function refreshAttendanceAction(){const state=rosterStatus($('studentId').value.trim());setRevisionAction($('save'),['Present','Absent'].includes(state)?1:0,'daily attendance');}
$('studentId').addEventListener('input',refreshAttendanceAction);
function refreshSavedRosterStatus(){refreshAttendanceAction();if(connection)for(const cell of $('rosterRows').querySelectorAll('[data-saved-attendance]'))cell.textContent=rosterStatus(cell.dataset.savedAttendance);}
// Only local, unsaved roster selections are tracked. No persisted state or extra reads.
let pendingRosterScope=null;
const rememberRosterScope=()=>{if(rosterSelections.size)pendingRosterScope={schoolClass:$('schoolClass').value,date:$('date').value};};
const canDiscardRoster=()=>!savingAttendance&&(!rosterSelections.size||window.confirm('Save नगरेको हाजिरी हटाएर छनोट परिवर्तन गर्ने?'));
const guardRosterScope=event=>{
 if(!rosterSelections.size||!pendingRosterScope)return;
 const field=event.currentTarget.id,previous=pendingRosterScope[field];
 if(event.currentTarget.value===previous)return;
 if(canDiscardRoster())return;
 event.currentTarget.value=previous;event.preventDefault();event.stopImmediatePropagation();
};
if(connection)for(const id of ['schoolClass','date'])$(id).addEventListener('change',guardRosterScope,true);
function setAttendanceClasses(classes){const selected=$('schoolClass').value;$('schoolClass').replaceChildren();for(const cls of classes){const option=document.createElement('option');option.value=cls;option.textContent=cls;$('schoolClass').append(option)}if(classes.includes(selected))$('schoolClass').value=selected;}
async function checkAttendanceDuty(member,sid,classId,assertCurrent){
 const serverApi={...api,getDoc:api.getDocFromServer};
 return verifyTeacherAttendanceDuty({db,api:serverApi,actor:member,schoolId:sid,classId,revalidate:async()=>{assertCurrent();const session=await verifySchoolSession({schoolId:sid,uid:member.uid,readDocument:async path=>{const doc=await api.getDocFromServer(api.doc(db,...path.split('/')));return doc.exists()?doc.data():null}});assertCurrent();if(session.role!=='teacher')throw Error('Teacher role changed')}});
}
function clear(){dailyAllowed=false;dailyArea.hidden=true;savedRosterScope=null;refreshAttendanceAction();directCalendar.clear();document.getElementById('smss-iemis-calendar-panel')?.remove();setAttendanceClasses(SCHOOL_CLASSES);resetLegacy();$('legacyAttendance').hidden=true;teacherDuty=null;$('teacherBulkArea').hidden=true;attendanceReviewRequired=false;attendanceReviewInProgress=false;rosterEpoch++;rosterCursor=null;rosterStudents=[];rosterSelections.clear();rosterBusy=false;$('bulkArea').hidden=true;$('teacherBulkSave').hidden=false;$('rosterRows').replaceChildren();$('rosterCount').textContent='';$('rosterNext').disabled=true;epoch++;busy=false;actor=null;schoolId=null;store=null;dailyExcelImport?.refresh();subjectPanel.reset();attendanceMode='daily';refreshAttendanceMode();cursor=null;records=[];$('rows').replaceChildren();$('work').hidden=true;$('writeArea').hidden=true;$('next').disabled=true;$('count').textContent=''}
let legacyEpoch=0;
function resetLegacy(){legacyEpoch++;$('legacyRows').replaceChildren();$('legacyStatus').textContent='';}
$('legacyDate').onchange=resetLegacy;
const filterPanel=document.createElement('div');
function historyFilter(id,label,options){
 const wrap=document.createElement('label');wrap.textContent=label+' ';
 const control=document.createElement(options?'select':'input');control.id=id;
 if(options){for(const [value,name] of options){const option=document.createElement('option');option.value=value;option.textContent=name;control.append(option)}}
 else{control.type='text';control.placeholder='Exact original name';}
 control.addEventListener(options?'change':'input',resetLegacy);wrap.append(control);filterPanel.append(wrap);
 return control;
}
const historyClass=historyFilter('legacyClassFilter','Class',null);
const historyType=historyFilter('legacyTypeFilter','Attendance type',[['','All'],['daily','Daily'],['subject','Subject']]);
const historySubject=historyFilter('legacySubjectFilter','Subject',null);
const historyStatus=historyFilter('legacyStatusFilter','Status',[['','All'],['present','Present'],['absent','Absent'],['leave','Leave']]);
$('legacyDate').closest('label').after(filterPanel);
const historyFilters=()=>({className:historyClass.value.trim(),attendanceType:historyType.value,subject:historySubject.value.trim(),status:historyStatus.value});
async function openLegacy(exportFile=false){
 resetLegacy();const request=legacyEpoch,member=actor,date=$('legacyDate').value,filters=historyFilters();
 const check=()=>{if(request!==legacyEpoch||!member||actor!==member||auth?.currentUser?.uid!==member.uid||$('legacyDate').value!==date)throw Error('History selection changed')};
 $('legacyStatus').textContent='पुरानो हाजिरी जाँच हुँदैछ…';
 try{
  check();const args={db,api,actor:member,schoolId:member.schoolId,date,filters,assertCurrent:check};
  if(exportFile){
   const f=await exportLegacyAttendance(args);check();
   const url=URL.createObjectURL(f.blob),a=document.createElement('a');a.href=url;a.download=f.filename;
   try{document.body.append(a);a.click()}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}
   $('legacyStatus').textContent=f.count+' अभिलेखको Excel तयार भयो।';
  }else{
   const model=await readLegacyAttendance(args);check();
   const matching=selectLegacyAttendance(model,filters);
   for(const {batch:b,student:s} of matching){
    const tr=document.createElement('tr');for(const value of [b.id,b.className,b.section,b.attendanceType,b.subject,s.studentName,s.studentId,s.status,s.remark]){
     const td=document.createElement('td');td.textContent=String(value??'');tr.append(td)
    }$('legacyRows').append(tr);
   }
   $('legacyStatus').textContent=matching.length+' विद्यार्थी हाजिरी भेटिए। Present, Absent र Leave मूल अभिलेखअनुसार देखाइएको छ।';
  }
 }catch(e){if(request===legacyEpoch)$('legacyStatus').textContent='पुरानो हाजिरी खोल्न सकिएन: '+neError(e)}
}
$('legacyLoad').onclick=()=>void openLegacy();$('legacyExport').onclick=()=>void openLegacy(true);
$('date').value=nepalGregorianDate();
$('connect').onclick=async()=>{if(!active()||connecting||auth)return;connecting=true;try{const connected=connection??await connectSchoolFirebase();if(!active())return;({auth,authSdk,db,api}=connected);unsubscribe=authSdk.onAuthStateChanged(auth,user=>{if(!active())return;if(actor&&(!user||user.uid!==actor.uid)){clear();$('save').disabled=true;$('bulkSave').disabled=true;$('logout').disabled=true;status('विद्यालयको Login परिवर्तन भयो। फेरि प्रमाणित गर्नुहोस्।')}});$('connect').disabled=true;$('login').disabled=false;if(requestedSchool){try{$('schoolId').value=validateSchoolId(requestedSchool);if(auth.currentUser)queueMicrotask(()=>{if(active())$('login').click()})}catch(e){status('विद्यालय छनोट अमान्य: '+neError(e))}}status(auth.currentUser?'Loading…':'Login गर्नुहोस्।')}catch(e){status(neError(e))}finally{connecting=false}};
$('login').onclick=async()=>{if(!active()||!auth||savingAttendance||signingIn)return;signingIn=true;$('login').disabled=true;clear();const attempt=epoch;let freshSignIn=false,signedUid=null;try{schoolId=validateSchoolId($('schoolId').value.trim());if(connection&&schoolId!==requestedSchool)throw Error('Dashboard school changed');freshSignIn=!auth.currentUser;if(connection&&freshSignIn)throw Error('Dashboard login required');const credential=freshSignIn?await authSdk.signInWithEmailAndPassword(auth,$('email').value,$('password').value):{user:auth.currentUser};$('password').value='';signedUid=credential.user.uid;if(!freshSignIn&&!await enforceSchoolIdle(auth,authSdk))throw Error('School session expired');if(!active()||attempt!==epoch)return;const uid=signedUid,selectedSchool=schoolId;const session=await verifySchoolSession({schoolId:selectedSchool,uid,readDocument:async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null;}});if(!active()||attempt!==epoch||auth.currentUser?.uid!==uid||schoolId!==selectedSchool||(expectedRole&&session.role!==expectedRole))throw new Error('Authentication changed during verification');const school=await api.getDocFromServer(api.doc(db,'schools',selectedSchool));if(!active()||attempt!==epoch||schoolId!==selectedSchool||!school.exists()||school.data().active!==true||auth.currentUser?.uid!==uid)throw new Error('School inactive or unavailable');dailyAllowed=session.role!=='teacher';if(session.role==='teacher'){const assertSession=()=>{if(!active()||attempt!==epoch||auth.currentUser?.uid!==uid||schoolId!==selectedSchool)throw Error('School session changed')};const duties=await readTeacherDashboardDuties({db,api,schoolId:selectedSchool,uid,assertSession});const classes=SCHOOL_CLASSES.filter(cls=>duties.some(d=>d.classId===cls&&d.subjectId==='attendance'));assertSession();if(!duties.length)throw Error('तपाईंलाई कुनै कक्षाको हाजिरी जिम्मेवारी तोकिएको छैन।');dailyAllowed=classes.length>0;setAttendanceClasses(classes);}actor={role:session.role,active:true,schoolId:selectedSchool,uid};if(freshSignIn)startVerifiedSchoolActivity();{const activityMember=actor;bindVerifiedModuleActivity(activityMember,()=>active()&&actor===activityMember&&auth?.currentUser?.uid===activityMember.uid);}$('bulkArea').hidden=!['school_admin','teacher'].includes(actor.role);$('bulkSave').disabled=actor.role!=='school_admin';$('verifiedSave').disabled=actor.role!=='school_admin';$('atomicSave').disabled=!['school_admin','teacher'].includes(actor.role);$('teacherBulkSave').hidden=actor.role==='teacher';$('save').disabled=!['school_admin','teacher'].includes(actor.role);const selectedActor=actor;store=createSchoolStore({db,api,member:actor,schoolId,assertSession:()=>{if(actor!==selectedActor||schoolId!==selectedSchool||auth?.currentUser?.uid!==uid)throw new Error('School session changed')}});$('heading').textContent='Attendance — '+String(school.data().name??schoolId);$('writeArea').hidden=!['school_admin','teacher'].includes(actor.role);$('work').hidden=false;dailyArea.hidden=!dailyAllowed;dailyExcelImport?.refresh();subjectPanel.refresh();$('legacyAttendance').hidden=!['school_admin','viewer'].includes(actor.role);$('legacyDate').value=$('date').value;$('logout').disabled=false;attendanceMode=dailyAllowed?'daily':'subject';refreshAttendanceMode();if(dailyAllowed)await load(true);else status('तोकिएको विषयको हाजिरी खोल्नुहोस्।')}catch(e){if(active()){clear();try{if(!connection&&freshSignIn&&signedUid&&auth?.currentUser?.uid===signedUid)await authSdk.signOut(auth)}catch{}status(neError(e))}}finally{signingIn=false;if(active())$('login').disabled=!auth}};
$('logout').onclick=async()=>{if(!active()||connection)return;if(savingAttendance){status('हाजिरी सुरक्षित गर्ने प्रक्रिया पूरा भएपछि लगआउट गर्नुहोस्।');return}clear();try{await authSdk.signOut(auth);$('logout').disabled=true;status('सफलतापूर्वक लगआउट भयो।')}catch(e){status(neError(e))}};
function render(){const body=$('rows');body.replaceChildren();for(const record of records){const tr=document.createElement('tr');for(const value of [record.studentId,record.date,record.class,record.present===true?'Present':'Absent']){const td=document.createElement('td');td.textContent=String(value??'');tr.append(td)}if(['school_admin','teacher'].includes(actor?.role)&&['Present','Absent'].includes(rosterStatus(record.studentId))){const edit=document.createElement('button');edit.type='button';edit.className='record-edit';edit.textContent='Edit';edit.onclick=()=>{if(!active()||savingAttendance||!['school_admin','teacher'].includes(actor?.role)||!['Present','Absent'].includes(rosterStatus(record.studentId)))return;$('studentId').value=record.studentId;$('present').value=String(record.present);refreshAttendanceAction();$('present').focus();};tr.lastElementChild.append(' ',edit);}body.append(tr)}$('count').textContent=records.length+' matching attendance records loaded'}
async function load(reset=false,review=false){if(!dailyAllowed||savingAttendance||!store||(busy&&!reset))return;if(reset){savedRosterScope=null;refreshSavedRosterStatus();}const current=epoch;busy=true;$('next').disabled=true;try{const selected=actor,sid=schoolId,cls=$('schoolClass').value,date=$('date').value;const check=()=>{if(current!==epoch||actor!==selected||schoolId!==sid||auth?.currentUser?.uid!==selected?.uid||$('schoolClass').value!==cls||$('date').value!==date)throw Error('Attendance selection changed')};if(selected?.role==='teacher')await checkAttendanceDuty(selected,sid,cls,check);check();const result=await loadAttendanceByClassDate({db,api:{...api,getDocs:api.getDocsFromServer},actor:selected,schoolId:sid,schoolClass:cls,date,pageSize:50,cursor:reset?null:cursor});check();if(current!==epoch||!actor||auth?.currentUser?.uid!==actor.uid)return;records=reset?result.records:[...records,...result.records];cursor=result.cursor;savedRosterScope={schoolId:sid,classId:cls,date,complete:!result.hasMore};render();refreshSavedRosterStatus();$('next').disabled=!result.hasMore;if(review){attendanceReviewInProgress=true;if(result.hasMore){status('Attendance को पहिलो 50 रेकर्ड मात्र देखिएको छ। बाँकी पृष्ठ जाँच नगरी पुनः Save खुल्दैन। Next बाट सबै पृष्ठ जाँच्नुहोस्।');}else{attendanceReviewRequired=false;attendanceReviewInProgress=false;status('Attendance समीक्षा पूरा भयो। पुनः Save गर्नुअघि रेकर्ड मिलाउनुहोस्।')}}else if(attendanceReviewRequired&&attendanceReviewInProgress&&!result.hasMore&&records.length>0){attendanceReviewRequired=false;attendanceReviewInProgress=false;status('Attendance का सबै पृष्ठ लोड भए। पुनः Save गर्नुअघि रेकर्ड मिलाउनुहोस्।')}else status('कक्षा र मितिअनुसार हाजिरी लोड भयो।');if(!attendanceReviewRequired&&!savingAttendance){$('schoolClass').disabled=false;$('date').disabled=false}}catch(e){if(current===epoch){records=[];cursor=null;savedRosterScope=null;render();refreshSavedRosterStatus();$('next').disabled=true;status('हाजिरी लोड भएन: '+neError(e))}}finally{if(current===epoch)busy=false}}
function reset(){attendanceReviewInProgress=false;epoch++;busy=false;cursor=null;records=[];$('rows').replaceChildren();$('count').textContent='';load(true)}
$('load').onclick=()=>{epoch++;busy=false;cursor=null;records=[];$('rows').replaceChildren();$('count').textContent='';load(true,true)};$('date').onchange=()=>{if(!savingAttendance){rosterSelections.clear();renderRoster();reset()}};$('schoolClass').onchange=()=>{if(!savingAttendance)reset()};$('next').onclick=()=>load(false);
$('save').onclick=async()=>{if(!active()||!dailyAllowed||savingAttendance)return;const button=$('save'),reviewed=rosterStatus($('studentId').value.trim());let committed=false;savingAttendance=true;const nextWasDisabled=$('next').disabled;epoch++;busy=false;$('next').disabled=true;button.disabled=true;$('schoolClass').disabled=true;$('date').disabled=true;$('studentId').disabled=true;$('present').disabled=true;$('logout').disabled=true;$('login').disabled=true;try{if(attendanceReviewRequired)throw new Error('अघिल्लो Bulk Save को स्थिति अनिश्चित छ। Attendance का सबै पृष्ठ Reload गरेर जाँच्नुहोस्।');if(!['school_admin','teacher'].includes(actor?.role))throw new Error('School Admin or assigned Teacher required');const input={date:$('date').value,studentId:$('studentId').value.trim(),class:$('schoolClass').value,present:$('present').value==='true'};if(!confirmSaveReview('Class: '+input.class+' | Date: '+input.date+' | Student: '+input.studentId+' | Status: '+(input.present?'Present':'Absent')+(actor.role==='teacher'?'\nतपाईंलाई तोकिएको कक्षाको Present/Absent मात्र सच्याउन मिल्छ।':''),button.textContent.trim()==='Update'?'Update':'Save')){status('सुरक्षित गर्ने प्रक्रिया रद्द भयो।');return}if(!auth?.currentUser?.uid||auth.currentUser.uid!==actor.uid)throw new Error('प्रमाणीकरण परिवर्तन भयो। फेरि लगइन गर्नुहोस्।');const selectedSchool=schoolId,uid=actor.uid,selectedActor=actor;const session=await verifySchoolSession({schoolId:selectedSchool,uid,readDocument:async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null;}});if(!active()||actor!==selectedActor||session.role!==actor?.role||schoolId!==selectedSchool||auth?.currentUser?.uid!==uid)throw new Error('Attendance permission changed');if(reviewed==='Review required')throw Error('Attendance identity requires review');
const expectedPresent=reviewed==='Present'?true:reviewed==='Absent'?false:null;
const assertSession=()=>{if(!active()||auth?.currentUser?.uid!==uid||schoolId!==selectedSchool||actor!==selectedActor||actor?.active!==true)throw Error('Attendance Login changed during save')};
const result=actor.role==='teacher'?await saveAssignedTeacherAttendance({db,api,actor,schoolId,input,expectedPresent,assertSession}):await saveReviewedSchoolAttendance({db,api,actor,schoolId,input,expectedPresent,assertSession});committed=true;status((result.corrected?'हाजिरी सुधार भयो: ':'हाजिरी सुरक्षित भयो: ')+result.id);window.alert(result.corrected?'Updated successfully.':'Saved successfully.');}catch(e){status('हाजिरी सुरक्षित भएन: '+neError(e))}finally{savingAttendance=false;if(committed&&active())reset();else if(active()){$('next').disabled=nextWasDisabled;refreshSavedRosterStatus();}button.disabled=!['school_admin','teacher'].includes(actor?.role);$('schoolClass').disabled=attendanceReviewRequired;$('date').disabled=attendanceReviewRequired;$('studentId').disabled=false;$('present').disabled=false;$('logout').disabled=false;$('login').disabled=false}};

function canSelectRoster(){return actor?.role==='school_admin'||(actor?.role==='teacher'&&teacherDuty?.uid===actor.uid&&teacherDuty.schoolId===schoolId&&teacherDuty.classId===$('schoolClass').value)}
function renderRoster(){const body=$('rosterRows');body.replaceChildren();for(const student of rosterStudents){const tr=document.createElement('tr');for(const value of [student.nameEnglish||student.nameEn||student.name||student.studentName||student.id,student.rollNo??student.roll??'']){const td=document.createElement('td');td.textContent=String(value);tr.append(td)}if(connection){const saved=document.createElement('td');saved.dataset.savedAttendance=student.id;saved.textContent=rosterStatus(student.id);tr.append(saved);}const cell=document.createElement('td');if(canSelectRoster()){const select=document.createElement('select');for(const [value,label] of [['','Not marked'],['true','Present'],['false','Absent']]){const option=document.createElement('option');option.value=value;option.textContent=label;select.append(option)}select.value=rosterSelections.get(student.id)??'';select.disabled=savingAttendance;select.onchange=()=>{if(!active()||savingAttendance)return;if(select.value==='')rosterSelections.delete(student.id);else rosterSelections.set(student.id,select.value);rememberRosterScope()};cell.append(select)}else{cell.textContent='Read only'}tr.append(cell);body.append(tr)}$('rosterCount').textContent=rosterStudents.length+' students loaded'}
async function showRoster(reset=false){if(!dailyAllowed||savingAttendance||!store||(rosterBusy&&!reset))return;const current=rosterEpoch;rosterBusy=true;$('rosterNext').disabled=true;try{const selected=actor,sid=schoolId,classId=$('schoolClass').value;
 const check=()=>{if(!active()||current!==rosterEpoch||actor!==selected||schoolId!==sid||auth?.currentUser?.uid!==selected?.uid||$('schoolClass').value!==classId)throw Error('School session changed')};
 if(selected?.role==='teacher'){
  teacherDuty=null;$('teacherBulkArea').hidden=true;
  const duty=await checkAttendanceDuty(selected,sid,classId,check);
  check();teacherDuty=duty;
 }
 check();const result=await loadClassRoster({db,api,actor:selected,schoolId:sid,schoolClass:classId,pageSize:50,cursor:reset?null:rosterCursor});check();const eligible=result.students.filter(isActiveEnrolledStudent);rosterStudents=reset?eligible:[...rosterStudents,...eligible];rosterCursor=result.cursor;$('teacherBulkArea').hidden=actor?.role!=='teacher'||!canSelectRoster();renderRoster();$('rosterNext').disabled=!result.hasMore;status('कक्षाका सक्रिय विद्यार्थीको सूची लोड भयो।')}catch(e){if(current===rosterEpoch&&active()){teacherDuty=null;$('teacherBulkArea').hidden=true;rosterStudents=[];rosterCursor=null;rosterSelections.clear();renderRoster();$('rosterNext').disabled=true;status('विद्यार्थी सूची लोड भएन: '+neError(e))}}finally{if(current===rosterEpoch)rosterBusy=false}}
function resetRoster(){if(!active()||savingAttendance)return;rosterEpoch++;rosterBusy=false;teacherDuty=null;$('teacherBulkArea').hidden=true;rosterCursor=null;rosterStudents=[];rosterSelections.clear();$('rosterRows').replaceChildren();$('rosterCount').textContent='';showRoster(true)}
$('rosterLoad').onclick=()=>{if(!savingAttendance&&(!connection||canDiscardRoster()))resetRoster()};$('rosterNext').onclick=()=>showRoster(false);
$('schoolClass').addEventListener('change',()=>{if(!active()||savingAttendance)return;teacherDuty=null;$('teacherBulkArea').hidden=true;rosterEpoch++;rosterBusy=false;rosterCursor=null;rosterStudents=[];rosterSelections.clear();$('rosterRows').replaceChildren();$('rosterNext').disabled=true;$('rosterCount').textContent='';$('studentId').value=''});

function markAll(value){if(savingAttendance||!canSelectRoster())return;for(const student of rosterStudents)rosterSelections.set(student.id,value);rememberRosterScope();renderRoster()}
$('allPresent').onclick=()=>markAll('true');$('allAbsent').onclick=()=>markAll('false');
$('bulkSave').onclick=async()=>{if(!active()||savingAttendance||rosterBusy)return;const morePages=!$('rosterNext').disabled;let succeeded=false;savingAttendance=true;savedRosterScope=null;refreshSavedRosterStatus();epoch++;busy=false;$('next').disabled=true;rosterEpoch++;rosterBusy=false;const button=$('bulkSave');button.disabled=true;$('logout').disabled=true;$('login').disabled=true;$('save').disabled=true;$('schoolClass').disabled=true;$('date').disabled=true;$('rosterLoad').disabled=true;$('rosterNext').disabled=true;$('allPresent').disabled=true;$('allAbsent').disabled=true;try{if(actor?.role!=='school_admin')throw new Error('School Admin required');if(!auth?.currentUser?.uid||auth.currentUser.uid!==actor.uid)throw new Error('प्रमाणीकरण परिवर्तन भयो। फेरि लगइन गर्नुहोस्।');const selected=rosterStudents.filter(s=>rosterSelections.has(s.id));if(!selected.length)throw new Error('Select students before saving');if(attendanceReviewRequired){status('अघिल्लो Save को स्थिति अनिश्चित छ। पहिले Attendance सूची Reload गरी पुष्टि गर्नुहोस्।');return;}const date=$('date').value,schoolClass=$('schoolClass').value;if(!confirmSaveReview('Class: '+schoolClass+' | Date: '+date+' | Students: '+selected.length+'\nSaves run in groups of 5; a later failure may leave earlier groups saved.')){status('सुरक्षित गर्ने प्रक्रिया रद्द भयो।');return}const uid=actor.uid,selectedSchool=schoolId;const session=await verifySchoolSession({schoolId:selectedSchool,uid,readDocument:async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null;}});if(!active()||session.role!=='school_admin'||schoolId!==selectedSchool||auth?.currentUser?.uid!==uid)throw new Error('School Admin permission changed');const entries=selected.map(student=>({date,class:schoolClass,studentId:student.id,present:rosterSelections.get(student.id)==='true'}));savingAttendance=true;savedRosterScope=null;refreshSavedRosterStatus();$('logout').disabled=true;$('login').disabled=true;$('save').disabled=true;renderRoster();const result=await saveLoadedClassAttendance({db,api,actor,schoolId,entries,onProgress:({saved,total,savedIds})=>{for(const id of savedIds)rosterSelections.delete(id);status('Saved '+saved+' of '+total+' attendance records')},assertSession:()=>{if(auth?.currentUser?.uid!==uid||schoolId!==selectedSchool||actor?.uid!==uid||actor?.role!=='school_admin')throw new Error('School login changed before attendance batch')}});attendanceReviewRequired=false;succeeded=true;renderRoster();status('Saved '+result.saved+' of '+result.total+' attendance records');window.alert('Saved successfully.');}catch(e){if(e?.name==='PartialAttendanceSaveError'){attendanceReviewRequired=true;attendanceReviewInProgress=false;}renderRoster();status(e?.name==='PartialAttendanceSaveError' ? 'Attendance Save असफल: '+e.saved+' / '+e.total+' विद्यार्थीको Save पुष्टि भयो। '+e.remainingStudentIds.length+' विद्यार्थीको Save पुष्टि हुन बाँकी छ। बाँकी चयन सुरक्षित छ। नेटवर्क त्रुटि हुँदा Save भइसकेको पनि हुन सक्छ; पुनः प्रयास गर्नुअघि Attendance सूची Reload गरी जाँच्नुहोस्। कारण: '+(e.cause?.message??e.message) : 'Attendance save incomplete: '+neError(e)+' Review remaining selections and retry.')}finally{savingAttendance=false;renderRoster();$('logout').disabled=!actor;$('login').disabled=!auth;$('save').disabled=!['school_admin','teacher'].includes(actor?.role);button.disabled=actor?.role!=='school_admin';$('schoolClass').disabled=attendanceReviewRequired;$('date').disabled=attendanceReviewRequired;$('rosterLoad').disabled=false;$('rosterNext').disabled=!actor||!morePages;$('allPresent').disabled=false;$('allAbsent').disabled=false;if(succeeded&&active()){const message=$('message').textContent;reset();status(message)}}};


/** Save an explicitly completed class only after a second authoritative Firestore roster check.
 * Large classes still save in batches of 5, NOT as one atomic transaction.
 */
$('verifiedSave').onclick=async()=>{
 if(!active()||savingAttendance)return;
 const wasLoadingRoster=rosterBusy,moreRosterPages=!$('rosterNext').disabled;
 savingAttendance=true;savedRosterScope=null;refreshSavedRosterStatus();epoch++;busy=false;$('next').disabled=true;rosterEpoch++;rosterBusy=false;
 const button=$('verifiedSave');
 for(const id of ['verifiedSave','bulkSave','save','logout','login','schoolClass','date','rosterLoad','rosterNext','allPresent','allAbsent'])$(id).disabled=true;
 renderRoster();
 let succeeded=false;
 try{
  if(actor?.role!=='school_admin')throw new Error('School Admin required');
  if(attendanceReviewRequired)throw new Error('अघिल्लो Save को स्थिति अनिश्चित छ। पहिले Attendance का सबै पृष्ठ Reload गरी पुष्टि गर्नुहोस्।');
  if(!auth?.currentUser?.uid||auth.currentUser.uid!==actor.uid)throw new Error('प्रमाणीकरण परिवर्तन भयो। फेरि लगइन गर्नुहोस्।');
  if(wasLoadingRoster||moreRosterPages||rosterStudents.length===0)throw new Error('पूरा कक्षाको Attendance Save गर्न सबै विद्यार्थीका पृष्ठ Load गर्नुहोस्।');
  if(!rosterStudents.every(student=>rosterSelections.has(student.id))||rosterSelections.size!==rosterStudents.length)
   throw new Error('पूरा कक्षाको Attendance Save गर्न प्रत्येक विद्यार्थी Present वा Absent छान्नुहोस्।');
  const date=$('date').value,classId=$('schoolClass').value,selectedSchool=schoolId,selectedActor=actor,uid=actor.uid;
  const count=rosterStudents.length;
  if(!confirmSaveReview('पूरा कक्षाका '+count+' विद्यार्थीको '+date+' को Attendance सच्याएर Save गर्ने? ५ जनाभन्दा बढी भए Save आंशिक हुन सक्छ।')){status('सुरक्षित गर्ने प्रक्रिया रद्द भयो।');return}
  const session=await verifySchoolSession({schoolId:selectedSchool,uid,readDocument:async path=>{
   const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null;
  }});
  if(!active()||session.role!=='school_admin'||schoolId!==selectedSchool||actor!==selectedActor||auth?.currentUser?.uid!==uid)
   throw new Error('School Admin permission changed');
  const entries=rosterStudents.map(student=>({date,class:classId,studentId:student.id,present:rosterSelections.get(student.id)==='true'}));
  const result=await saveAuthoritativeClassAttendance({db,api,actor,schoolId:selectedSchool,classId,date,entries,
   assertSession:()=>{
    if(auth?.currentUser?.uid!==uid||schoolId!==selectedSchool||actor!==selectedActor||actor?.role!=='school_admin'||actor?.active!==true)
     throw new Error('School session changed during complete-class attendance save');
   },
   onProgress:({saved,total,savedIds})=>{
    for(const id of savedIds)rosterSelections.delete(id);
    status('पूरा कक्षा Save: '+saved+' / '+total+' विद्यार्थी');
   }
  });
  if(result.rosterReverified!==true)throw new Error('Complete-class roster was not reverified');
  attendanceReviewRequired=false;succeeded=true;
  status('पूरा कक्षाको Attendance सुरक्षित र विद्यार्थी सूची पुनः प्रमाणित: '+result.saved+' / '+result.total);window.alert('Saved successfully.');
 }catch(e){
  if(e?.name==='PartialAttendanceSaveError'||e?.name==='AttendancePostSaveReviewError'){attendanceReviewRequired=true;attendanceReviewInProgress=false;}
  status(e?.name==='AttendancePostSaveReviewError'
   ? 'सबै '+e.saved+' / '+e.total+' हाजिरी Save Batch पुष्टि भए पनि कक्षाको विद्यार्थी सूची अन्तिम पटक प्रमाणित हुन सकेन। कक्षा/मिति अनुसार Attendance सूची पुनः Reload गरी जाँच नगरी पूरा भएको नमान्नुहोस्। कारण: '+(e.cause?.message??e.message)
   : e?.name==='PartialAttendanceSaveError'
   ? 'Attendance Save असफल: '+e.saved+' / '+e.total+' को Save पुष्टि भयो; '+e.remainingStudentIds.length+' विद्यार्थी बाँकी छन्। नेटवर्क त्रुटि हुँदा Save भइसकेको पनि हुन सक्छ। पुनः प्रयास गर्नुअघि Attendance सूची Reload गरी जाँच्नुहोस्। कारण: '+(e.cause?.message??e.message)
   : 'पूर्ण कक्षा Save हुन सकेन: '+neError(e));
 }finally{
  savingAttendance=false;renderRoster();
  $('logout').disabled=!actor;$('login').disabled=!auth;
  $('save').disabled=!['school_admin','teacher'].includes(actor?.role);
  $('bulkSave').disabled=actor?.role!=='school_admin';button.disabled=actor?.role!=='school_admin';
  $('schoolClass').disabled=attendanceReviewRequired;$('date').disabled=attendanceReviewRequired;
  $('rosterLoad').disabled=false;$('rosterNext').disabled=false;
  // Only a verified, completed roster has no additional pages.
  $('rosterNext').disabled=moreRosterPages?false:true;
  $('allPresent').disabled=false;$('allAbsent').disabled=false;
  if(succeeded)reset();
 }
};

// Explicit opt-in API path. Never substitute legacy partial batches on failure.
$('atomicSave').onclick=async()=>{
 if(!active()||savingAttendance||signingIn)return;
 const wasLoading=rosterBusy,morePages=!$('rosterNext').disabled;
 const selectedActor=actor,sid=schoolId,uid=actor?.uid,classId=$('schoolClass').value,date=$('date').value;
 let sentCommit=false,succeeded=false;
 savingAttendance=true;savedRosterScope=null;refreshSavedRosterStatus();epoch++;busy=false;rosterEpoch++;rosterBusy=false;
 const buttons=['atomicSave','verifiedSave','bulkSave','save','logout','login','schoolClass','date','rosterLoad','rosterNext','allPresent','allAbsent','next'];
 for(const id of buttons)$(id).disabled=true;
 renderRoster();
 const check=()=>{if(!uid||actor!==selectedActor||schoolId!==sid||auth?.currentUser?.uid!==uid||
   !['school_admin','teacher'].includes(actor?.role)||$('schoolClass').value!==classId||$('date').value!==date)throw Error('School session changed')};
 try{
  check();
  if(attendanceReviewRequired)throw Error('Reload and review existing attendance before saving');
  if(wasLoading||morePages||!rosterStudents.length||rosterStudents.length>500||
     rosterSelections.size!==rosterStudents.length||!rosterStudents.every(s=>rosterSelections.has(s.id)))
   throw Error('Load and mark every active student; atomic server limit is 500 per class');
  const entries=rosterStudents.map(s=>({studentId:s.id,class:classId,date,present:rosterSelections.get(s.id)==='true'}));
  const opts={schoolId:sid,classId,date,entries,getIdToken:()=>auth.currentUser.getIdToken(),
   fetchImpl:(...args)=>fetch(...args),assertCurrent:check};
  const review=await requestAtomicAttendance({...opts,reviewDigest:null});
  check();if(!confirmSaveReview('Save all '+review.count+' students in ONE transaction? '+review.changed+' records will change.')){status('सम्पूर्ण कक्षाको एकमुष्ट बचत रद्द भयो।');return}
  check();sentCommit=true;
  const result=await requestAtomicAttendance({...opts,reviewDigest:review.reviewDigest});
  check();
  rosterSelections.clear();attendanceReviewRequired=false;succeeded=true;
  status('कक्षाको हाजिरी एकमुष्ट सुरक्षित भयो: '+result.count+' students; '+result.changed+' changed.');window.alert('Saved successfully.');
 }catch(e){
  if(sentCommit){attendanceReviewRequired=true;attendanceReviewInProgress=false;}
  status(sentCommit?'एकमुष्ट बचतको पुष्टि भएन। पुनः प्रयास गर्नुअघि हाजिरीका सबै पृष्ठ लोड गर्नुहोस्। '+neError(e):'एकमुष्ट बचतको समीक्षा रोकियो: '+neError(e));
 }finally{
  savingAttendance=false;renderRoster();
  $('atomicSave').disabled=!['school_admin','teacher'].includes(actor?.role);
  $('verifiedSave').disabled=actor?.role!=='school_admin';$('bulkSave').disabled=actor?.role!=='school_admin';
  $('save').disabled=!['school_admin','teacher'].includes(actor?.role);
  $('logout').disabled=!actor;$('login').disabled=!auth;
  $('schoolClass').disabled=attendanceReviewRequired;$('date').disabled=attendanceReviewRequired;
  $('rosterLoad').disabled=!actor;$('rosterNext').disabled=!actor||!morePages;
  $('allPresent').disabled=!actor;$('allAbsent').disabled=!actor;
  if(succeeded){const message=$('message').textContent;reset();status(message)}
 }
};

$('teacherAllPresent').onclick=()=>markAll('true');
$('teacherAllAbsent').onclick=()=>markAll('false');
$('teacherBulkSave').onclick=async()=>{
 if(!active()||savingAttendance||rosterBusy||actor?.role!=='teacher'||!canSelectRoster())return;
 if(attendanceReviewRequired){status('पुनः प्रयास गर्नुअघि हाजिरीका सबै अभिलेख लोड गर्नुहोस्।');return}
 const selected=actor,sid=schoolId,classId=$('schoolClass').value,date=$('date').value,uid=selected.uid;
 const entries=rosterStudents.filter(s=>rosterSelections.has(s.id)).map(s=>({studentId:s.id,class:classId,date,present:rosterSelections.get(s.id)==='true'}));
 if(!entries.length)return status('पहिले Present वा Absent छान्नुहोस्।');
 if(!confirmSaveReview('Save '+entries.length+' selected students for '+date+'? Saves use groups of 5; earlier groups may remain saved on failure.'))return;
 const morePages=!$('rosterNext').disabled;
 savingAttendance=true;savedRosterScope=null;refreshSavedRosterStatus();epoch++;busy=false;rosterEpoch++;rosterBusy=false;
 const locks=['teacherBulkSave','teacherAllPresent','teacherAllAbsent','save','logout','login','schoolClass','date','rosterLoad','rosterNext','next','load'];
 for(const id of locks)$(id).disabled=true;
 const check=()=>{if(actor!==selected||schoolId!==sid||auth?.currentUser?.uid!==uid||$('schoolClass').value!==classId||$('date').value!==date)throw Error('School session changed')};
 renderRoster();
 let success=false;
 try{
  check();
  const result=await saveTeacherClassAttendance({db,api,actor:selected,schoolId:sid,entries,assertSession:check,onProgress:({saved,total,savedIds})=>{
   if(actor!==selected)return;for(const id of savedIds)rosterSelections.delete(id);status('Verified '+saved+' / '+total+' attendance records');
  }});
  check();success=true;attendanceReviewRequired=false;
  status('Saved/verified '+result.saved+' students; '+result.changed+' changed, '+result.unchanged+' unchanged.');window.alert('Saved successfully.');
 }catch(e){
  if(e.name==='PartialAttendanceSaveError'){attendanceReviewRequired=true;attendanceReviewInProgress=false;status('Confirmed '+e.saved+' / '+e.total+'. Reload every attendance page before retrying; earlier commits are not rolled back. '+e.cause?.message)}
  else{attendanceReviewRequired=true;status('सुरक्षित भएको अवस्था जाँच आवश्यक छ: '+neError(e))}
 }finally{
  savingAttendance=false;renderRoster();
  for(const id of locks)$(id).disabled=false;
  $('logout').disabled=!actor;$('login').disabled=!auth;$('save').disabled=!['teacher','school_admin'].includes(actor?.role);
  $('teacherBulkArea').hidden=actor?.role!=='teacher'||!canSelectRoster();
  $('schoolClass').disabled=attendanceReviewRequired;$('date').disabled=attendanceReviewRequired;
  $('rosterNext').disabled=!actor||!morePages;$('next').disabled=true;
  if(success){const msg=$('message').textContent;reset();status(msg)}
 }
};

// Build a fresh, complete School Admin snapshot before Excel template or import preview.
async function prepareDailyAttendanceExcelSnapshot(){
 if(!active()||actor?.role!=='school_admin'||!dailyAllowed||savingAttendance||busy||rosterBusy||attendanceReviewRequired)
  throw Error('Verified School Admin Attendance workspace required; finish pending attendance review first');
 const selectedActor=actor,selectedSchool=schoolId,uid=actor.uid,classId=$('schoolClass').value,date=$('date').value,sessionEpoch=epoch;
 const assertSession=()=>{
  if(!active()||epoch!==sessionEpoch||actor!==selectedActor||schoolId!==selectedSchool||
    auth?.currentUser?.uid!==uid||$('schoolClass').value!==classId||$('date').value!==date||
    selectedActor?.role!=='school_admin'||selectedActor?.active!==true)
   throw Error('School Admin, class, date or attendance session changed');
 };
 assertSession();
 const verified=await verifySchoolSession({schoolId:selectedSchool,uid,readDocument:async path=>{
  const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null;
 }});
 assertSession();if(verified.role!=='school_admin')throw Error('School Admin permission required');
 const freshApi={...api,getDocs:api.getDocsFromServer};
 let roster=[],rosterCursor=null,rosterPages=0;
 do{
  assertSession();
  const page=await loadImportClassRoster({db,api:freshApi,actor:selectedActor,schoolId:selectedSchool,schoolClass:classId,pageSize:100,cursor:rosterCursor});
  assertSession();
  roster.push(...page.students.filter(isActiveEnrolledStudent));
  if(roster.length>1500)throw Error('Active roster exceeds the 1,500-row Excel import limit');
  rosterCursor=page.hasMore?page.cursor:null;
  if(++rosterPages>50)throw Error('Roster exceeds the bounded Excel import scan');
 }while(rosterCursor);
 if(!roster.length)throw Error('No active enrolled students in this class');
 let attendanceRecords=[],attendanceCursor=null,attendancePages=0;
 do{
  assertSession();
  const page=await loadImportAttendance({db,api:freshApi,actor:selectedActor,schoolId:selectedSchool,schoolClass:classId,date,pageSize:100,cursor:attendanceCursor});
  assertSession();attendanceRecords.push(...page.records);
  if(attendanceRecords.length>1500)throw Error('Attendance exceeds the 1,500-row Excel import limit');
  attendanceCursor=page.hasMore?page.cursor:null;
  if(++attendancePages>20)throw Error('Attendance exceeds the bounded Excel import scan');
 }while(attendanceCursor);
 const rosterIds=new Set();
 for(const student of roster){
  if(!student||typeof student.id!=='string'||student.schoolId!==selectedSchool||student.class!==classId||rosterIds.has(student.id))
   throw Error('Active roster identity is invalid or duplicated');
  rosterIds.add(student.id);
 }
 const attendanceIds=new Set();
 for(const record of attendanceRecords){
  if(!record||record.schoolId!==selectedSchool||record.class!==classId||record.date!==date||
    !rosterIds.has(record.studentId)||attendanceIds.has(record.studentId))
   throw Error('Attendance records do not exactly match the active class roster');
  attendanceIds.add(record.studentId);
 }
 if(attendanceRecords.length!==roster.length||attendanceIds.size!==rosterIds.size)
  throw Error('Every active student must already have one Present/Absent attendance record. Missing records cannot be created by Excel Import.');
 assertSession();
 return {schoolId:selectedSchool,classId,date,roster,records:attendanceRecords,assertSession};
}
dailyExcelImport=mountDailyAttendanceExcelImport({
 host:dailyArea,
 getSession:()=>active()&&actor?.role==='school_admin'&&actor.active===true&&dailyAllowed
  ?{db,api,actor,schoolId,classId:$('schoolClass').value,date:$('date').value}:null,
 prepareSnapshot:prepareDailyAttendanceExcelSnapshot,
 onComplete:()=>{reset();status('Excel Import पछि Attendance पुनः लोड भयो।');}
});

// Reuse the existing read-only IEMIS attendance provider from PR #92.
const directKey='__SMSS_IEMIS_READ_SAVED_V1__';
// Calendar dates only; held in this verified workspace, never persist attendance or identities in browser storage.
const directCalendar=new Map();
const attendanceDirect=attendanceModule({version:'v47',T:globalThis.SmssIemisTransfer,
 getWorkspace:()=>({auth,authSdk,db,api,actor:active()?actor:null,schoolId,sessionSeq:epoch}),
 verifySchoolSession,enforceSchoolIdle,
 storage:{getItem:key=>directCalendar.get(key),setItem:(key,value)=>directCalendar.set(key,value)},
 authorizeTransfer:async()=>active()&&actor?.role==='school_admin'&&confirm('सुरक्षित हाजिरी IEMIS Importer मा समीक्षा गर्न पठाउने? IEMIS मा स्वतः Save हुँदैन।')});
let directBusy=false;
const directReader=async request=>{
 if(!active()||!actor||actor.role!=='school_admin'||savingAttendance||directBusy)throw Error('Verified School Admin Attendance workspace required');
 directBusy=true;try{return await attendanceDirect(request)}finally{directBusy=false}
};
if(!Object.hasOwn(globalThis,directKey))Object.defineProperty(globalThis,directKey,{value:directReader,configurable:true,writable:false,enumerable:false});

// Automatically resume a dashboard-selected school; authorization is rechecked on this page.
if(requestedSchool)queueMicrotask(()=>{if(active())$('connect').click()});
const dispose=()=>{if(disposed)return;subjectPanel.dispose();disposed=true;epoch++;rosterEpoch++;legacyEpoch++;directCalendar.clear();if(globalThis[directKey]===directReader){delete globalThis[directKey];document.getElementById('smss-iemis-calendar-panel')?.remove();}actor=null;schoolId=null;store=null;teacherDuty=null;records=[];rosterStudents=[];rosterSelections.clear();unsubscribe?.();};
dispose.mayLeave=()=>{
 if(!active())return true;
 if(savingAttendance){status('हाजिरी सुरक्षित गर्ने प्रक्रिया पूरा भएपछि अर्को Menu खोल्नुहोस्।');return false;}
 if(attendanceReviewRequired&&!window.confirm('अघिल्लो Attendance Save को स्थिति अनिश्चित छ। पुनः खोल्दा पहिले सुरक्षित अभिलेख जाँच गर्नुपर्नेछ। यो कार्यक्षेत्र छोड्ने?'))return false;
 return subjectPanel.mayLeave()&&canDiscardRoster();
};
return dispose;
}
if(location.pathname.endsWith('/attendance.html'))mountAttendance();
