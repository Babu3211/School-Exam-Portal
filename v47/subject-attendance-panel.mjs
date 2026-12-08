// Candidate subject attendance workspace. Separate from daily and V46 history.
import {SCHOOL_CLASSES} from './class-catalog.mjs';
import {nepalGregorianDate} from './nepal-date.mjs';
import {loadClassRoster} from './attendance-roster.mjs';
import {isActiveEnrolledStudent} from './student-enrollment-status.mjs';
import {readTeacherDashboardDuties} from './teacher-dashboard-duties.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
import {saveSubjectAttendance,validateSubjectAttendance} from './subject-attendance-service.mjs';
import {neError} from './nepali-feedback.mjs';
const ids=/^[A-Za-z0-9_-]{1,128}$/;
export function mountSubjectAttendancePanel({host,getSession,isCurrent}){
 const section=document.createElement('section');
 section.id='subjectAttendancePanel';
 section.innerHTML='<h3>Subject Attendance</h3><p>विषयगत हाजिरी दैनिक हाजिरीभन्दा अलग सुरक्षित हुन्छ। कक्षा ९–१२ मा विद्यार्थीको स्पष्ट विषय दर्ता आवश्यक छ।</p><label>Class <select id="saClass"></select></label><label>Date (AD) <input id="saDate" type="date"></label><button type="button" id="saLoadSubjects">Load Subjects</button><label>Subject <select id="saSubject"></select></label><button type="button" id="saLoadStudents">Show Students</button><label>Student <select id="saStudent"></select></label><button type="button" id="saMore">More Students</button><button type="button" id="saLoadRecord">Load Record</button><p id="saSaved" role="status"></p><label>Status <select id="saStatus"><option value="">Select status</option><option value="present">Present</option><option value="absent">Absent</option><option value="leave">Leave</option></select></label><label>Remark <input id="saRemark" maxlength="300"></label><button type="button" id="saSave" style="background:#2563eb;color:white">Save</button><p id="saMessage" role="status" aria-live="polite"></p>';
 host.append(section);const $=id=>section.querySelector('#'+id);
 const cls=$('saClass'),date=$('saDate'),sub=$('saSubject'),stu=$('saStudent'),status=$('saStatus'),remark=$('saRemark'),save=$('saSave');
 const controls=[cls,date,sub,stu,status,remark,...section.querySelectorAll('button')];
 let disposed=false,seq=0,busy=false,dirty=false,loaded=null,cursor=null,hasMore=false,scope=null;
 const msg=t=>{if(!disposed&&isCurrent())$('saMessage').textContent=t};
 const option=(el,value,label)=>{const o=document.createElement('option');o.value=value;o.textContent=label;el.append(o)};
 const clearSelect=el=>{el.replaceChildren();option(el,'','Select')};
 const clearRecord=()=>{loaded=null;dirty=false;status.value='';remark.value='';$('saSaved').textContent=''};
 const resetStudents=()=>{clearSelect(stu);cursor=null;hasMore=false;clearRecord()};
 const clearScope=()=>{scope=null;clearSelect(sub);resetStudents()};
 for(const c of SCHOOL_CLASSES)option(cls,c,c);cls.value='1';date.value=nepalGregorianDate();clearScope();
 function render(){
  const session=getSession(),editable=['school_admin','teacher'].includes(session?.actor?.role);
  section.hidden=!session?.actor||disposed;
  for(const c of controls)c.disabled=busy;
  $('saLoadStudents').disabled=busy||!scope||!sub.value;
  $('saMore').disabled=busy||!hasMore;
  $('saLoadRecord').disabled=busy||!stu.value;
  status.disabled=remark.disabled=busy||!loaded||!editable;
  save.hidden=!editable;save.disabled=busy||!loaded||!dirty||!status.value||!editable;
 }
 function snapshot(){
  const session=getSession();if(!session?.actor||!session.auth?.currentUser?.uid||session.actor.uid!==session.auth.currentUser.uid)throw Error('Verified login required');
  const {actor,auth,api,db}=session,schoolId=actor.schoolId,uid=actor.uid,role=actor.role;
  const request=seq;
  const check=()=>{const current=getSession();if(disposed||!isCurrent()||request!==seq||current?.actor!==actor||auth.currentUser?.uid!==uid||actor.schoolId!==schoolId||actor.role!==role||actor.active!==true)throw Error('Attendance session changed')};
  const verify=async()=>{check();const member=await verifySchoolSession({schoolId,uid,readDocument:async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));check();return snap.exists()?snap.data():null}});check();if(member.role!==role)throw Error('Attendance role changed')};
  return {actor,auth,api,db,schoolId,uid,role,check,verify};
 }
 async function run(task){if(busy||disposed||!isCurrent())return;busy=true;render();try{const c=snapshot();await c.verify();await task(c)}catch(e){msg('हाजिरी खोल्न वा सुरक्षित गर्न सकिएन: '+neError(e))}finally{busy=false;render()}}
 const selection=()=>({classId:cls.value,subjectId:sub.value,date:date.value,studentId:stu.value});
 function scopeMatches(){return scope&&scope.classId===cls.value&&scope.date===date.value}
 function discard(){return !dirty||window.confirm('Save नगरेको विषयगत हाजिरी हटाउने?')}
 let lastClass=cls.value,lastDate=date.value,lastSubject='',lastStudent='';
 cls.onchange=date.onchange=()=>{if(!discard()){cls.value=lastClass;date.value=lastDate;return}lastClass=cls.value;lastDate=date.value;seq++;clearScope();render()};
 sub.onchange=()=>{if(!discard()){sub.value=lastSubject;return}lastSubject=sub.value;seq++;resetStudents();lastStudent='';render()};
 stu.onchange=()=>{if(!discard()){stu.value=lastStudent;return}lastStudent=stu.value;seq++;clearRecord();render()};
 status.onchange=remark.oninput=()=>{dirty=!!loaded&&(status.value!==loaded.status||remark.value!==loaded.remark);render()};
 $('saLoadSubjects').onclick=()=>{if(!discard())return;seq++;clearScope();void run(async c=>{
  const classId=cls.value,day=date.value;
  validateSubjectAttendance({classId,subjectId:'probe',studentId:'probe',date:day,status:'present',remark:'',expectedRevision:0});
  const {api,db,schoolId,actor,uid,check}=c;
  const duties=actor.role==='teacher'?await readTeacherDashboardDuties({db,api,schoolId,uid,assertSession:check}):null;check();
  const snap=await api.getDocsFromServer(api.query(api.collection(db,'schools',schoolId,'subjects'),api.where('class','==',classId),api.limit(301)));check();
  if(!Array.isArray(snap.docs)||snap.docs.length>300)throw Error('Subject list limit exceeded');
  const found=[];
  for(const doc of snap.docs){const d=doc.data();if(!ids.test(doc.id)||d.schoolId!==schoolId||d.class!==classId)throw Error('Subject scope mismatch');if(doc.id!=='attendance'&&d.active===true&&typeof d.name==='string'&&(!duties||duties.some(x=>x.classId===classId&&x.subjectId===doc.id)))found.push([doc.id,d.name])}
  await c.verify();scope={classId,date:day};for(const [id,name] of found)option(sub,id,name);lastSubject='';msg(found.length+' विषय भेटिए। विषय छान्नुहोस्।');
 })};
 async function rosterPage(c,reset){
  if(!scopeMatches()||!sub.value)throw Error('Select subject first');
  if(reset)resetStudents();
  const page=await loadClassRoster({db:c.db,api:{...c.api,getDocs:c.api.getDocsFromServer},actor:c.actor,schoolId:c.schoolId,schoolClass:cls.value,pageSize:50,cursor});c.check();
  await c.verify();
  for(const st of page.students.filter(isActiveEnrolledStudent))option(stu,st.id,String(st.nameEnglish||st.name||st.studentName||st.id)+' ('+st.id+')');
  cursor=page.cursor;hasMore=page.hasMore;msg('विद्यार्थी छान्नुहोस्। कक्षा ९–१२ का लागि विषय दर्ता Load Record गर्दा जाँच हुन्छ।');
 }
 $('saLoadStudents').onclick=()=>{if(discard()){seq++;void run(c=>rosterPage(c,true))}};
 $('saMore').onclick=()=>void run(c=>rosterPage(c,false));
 $('saLoadRecord').onclick=()=>{if(!discard())return;seq++;clearRecord();void run(async c=>{
  const input=selection(),{api,db,schoolId,check}=c;
  validateSubjectAttendance({...input,status:'present',remark:'',expectedRevision:0});
  const ref=(...p)=>api.doc(db,'schools',schoolId,...p);
  if(['9','10','11','12'].includes(input.classId)){
   const enrollment=await api.getDocFromServer(ref('subject_assignments',input.studentId+':'+input.subjectId));check();
   const e=enrollment.data();if(!enrollment.exists()||e.schoolId!==schoolId||e.class!==input.classId||e.subjectId!==input.subjectId||e.studentId!==input.studentId||!isActiveEnrolledStudent(e))throw Error('Explicit subject enrollment required');
  }
  const record=await api.getDocFromServer(ref('subject_attendance',input.classId,'subjects',input.subjectId,'days',input.date,'students',input.studentId));check();
  const old=record.exists()?record.data():null;
  if(old){if(old.schoolId!==schoolId||Object.keys(input).some(k=>old[k]!==input[k])||!Number.isSafeInteger(old.revision)||old.revision<1)throw Error('Stored attendance scope invalid');validateSubjectAttendance({...old,expectedRevision:old.revision})}
  await c.verify();loaded={...input,status:old?.status??'',remark:old?.remark??'',revision:old?.revision??0};status.value=loaded.status;remark.value=loaded.remark;
  $('saSaved').textContent=old?'Saved: '+old.status:'Not marked';msg('अभिलेख लोड भयो।');
 })};
 save.onclick=()=>{if(!loaded||!dirty||!window.confirm('छानिएको विद्यार्थीको विषयगत हाजिरी सुरक्षित गर्ने?'))return;void run(async c=>{
  const input={...selection(),status:status.value,remark:remark.value,expectedRevision:loaded.revision};
  if(Object.keys(selection()).some(k=>loaded[k]!==input[k]))throw Error('Attendance selection changed');
  try{const next=await saveSubjectAttendance({...c,input,assertCurrent:c.check});c.check();loaded={...selection(),status:next.status,remark:next.remark,revision:next.revision};dirty=false;$('saSaved').textContent='Saved: '+next.status;msg('विषयगत हाजिरी सुरक्षित भयो।')}
  catch(e){clearRecord();throw e}
 })};
 function reset(){seq++;clearScope();render()}
 function dispose(){disposed=true;seq++;section.remove()}
 render();
 return {reset,refresh:render,dispose,mayLeave:()=>!busy&&discard()};
}
