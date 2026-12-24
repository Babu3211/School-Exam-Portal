import {isUpperClass} from './class-scope.mjs';
import {readUpperSubjectRoster,takesSubject} from './upper-subject-roster.mjs';
import {boundedReadBatch} from './bounded-read-batch.mjs';
import {readSchoolSubjectCatalog} from './subject-catalog-view.mjs';
import {orderV46SubjectRows} from './v46-subject-order.mjs';
import {setRevisionAction} from './save-control-presentation.mjs';
// Candidate subject attendance workspace. Separate from daily and V46 history.
import {SCHOOL_CLASSES} from './class-catalog.mjs';
import {nepalGregorianDate} from './nepal-date.mjs';
import {assessmentBsToAd2083,assessmentAdToBs2083} from './assessment-date-2083.mjs';
import {loadClassRoster} from './attendance-roster.mjs';
import {isActiveEnrolledStudent} from './student-enrollment-status.mjs';
import {readTeacherDashboardDuties} from './teacher-dashboard-duties.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
import {saveSubjectAttendance,validateSubjectAttendance} from './subject-attendance-service.mjs';
import {neError} from './nepali-feedback.mjs';
import {saveSubjectAttendancePage} from './subject-attendance-page.mjs';
import {exportSubjectAttendanceWorkbook,readSubjectAttendanceWorkbook} from './subject-attendance-excel.mjs';
// Only registered active subjects in the chosen class; teacher duties narrow access.
export function subjectAttendanceOptions(registered,classId,duties=null){
 return orderV46SubjectRows(registered.filter(s=>s.id!=='attendance'&&s.active===true&&(!duties||duties.some(d=>d.classId===classId&&d.subjectId===s.id))),classId).map(s=>[s.id,s.name]);
}
export function mountSubjectAttendancePanel({host,getSession,isCurrent}){
 const section=document.createElement('section');
 section.id='subjectAttendancePanel';
 section.innerHTML='<h3>Subject Attendance</h3><p>कक्षा ९–१२ मा विषय दर्ता आवश्यक छ।</p><label>Class <select id="saClass"></select></label><label>Date (AD) <input id="saDate" type="date"></label><label>Date (BS 2083) <input id="saBsDate" type="text" inputmode="numeric" placeholder="2083-08-23" maxlength="10"></label><button type="button" id="saBsApply">Apply BS</button><p id="saBsMessage" role="status"></p><button type="button" id="saLoadSubjects">Load Subjects</button><label>Subject <select id="saSubject"></select></label><button type="button" id="saLoadStudents">Show Students</button><label>Student <select id="saStudent"></select></label><button type="button" id="saMore">More Students</button><button type="button" id="saLoadRecord">Load Record</button><p id="saSaved" role="status"></p><label>Status <select id="saStatus"><option value="">Select status</option><option value="present">Present</option><option value="absent">Absent</option><option value="leave">Leave</option></select></label><label>Remark <input id="saRemark" maxlength="300"></label><button type="button" id="saSave" style="background:#2563eb;color:white">Save</button><p id="saMessage" role="status" aria-live="polite"></p><h4>Class Subject Attendance</h4><p>एक पृष्ठमा २५ विद्यार्थी। छानिएका अभिलेख मात्र सुरक्षित हुन्छन्। आंशिक Save सम्भव छ। पहिले सफल भएका अभिलेख स्वतः हट्दैनन्।</p><button type="button" id="saPageLoad">Load Class Page</button><button type="button" id="saExportExcel" disabled>Export Page Excel</button><label>Import Subject Attendance Excel (.xlsx) <input id="saExcelFile" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" disabled></label><button type="button" id="saPreviewExcel" disabled>Preview Excel</button><button type="button" id="saSaveExcel" disabled>Save Excel Rows</button><p id="saExcelMessage" role="status" aria-live="polite"></p><button type="button" id="saPageNext">Next Page</button><button type="button" id="saAllPresent">All Present</button><button type="button" id="saPageSave" style="background:#2563eb;color:white">Save</button><div style="overflow:auto"><table><thead><tr><th>Student</th><th>Saved</th><th>New status</th><th>Remark</th></tr></thead><tbody id="saPageRows"></tbody></table></div><p id="saPageMessage" role="status"></p>';
 host.append(section);const $=id=>section.querySelector('#'+id);
 const cls=$('saClass'),date=$('saDate'),sub=$('saSubject'),stu=$('saStudent'),status=$('saStatus'),remark=$('saRemark'),save=$('saSave');
 const bs=$('saBsDate');
 const controls=[cls,date,bs,sub,stu,status,remark,...section.querySelectorAll('button')];
 const syncBs=()=>{bs.value=assessmentAdToBs2083(date.value);$('saBsMessage').textContent=bs.value?'':'वि.सं. रूपान्तरण २०८३ का लागि मात्र उपलब्ध छ।'};
 let disposed=false,seq=0,busy=false,dirty=false,loaded=null,cursor=null,hasMore=false,scope=null;
 let pageRows=[],pageCursor=null,pageMore=false,pagePending=false,excelPendingEntries=[];
 const msg=t=>{if(!disposed&&isCurrent())$('saMessage').textContent=t};
 const option=(el,value,label)=>{const o=document.createElement('option');o.value=value;o.textContent=label;el.append(o)};
 const clearSelect=el=>{el.replaceChildren();option(el,'','Select')};
 const clearRecord=()=>{loaded=null;dirty=false;status.value='';remark.value='';$('saSaved').textContent=''};
 const resetStudents=()=>{clearSelect(stu);cursor=null;hasMore=false;clearRecord()};
 const resetPage=()=>{pageRows=[];pageCursor=null;pageMore=false;pagePending=false;excelPendingEntries=[];$('saExcelFile').value='';$('saExcelMessage').textContent='';$('saPageRows').replaceChildren();$('saPageMessage').textContent=''};
 const clearScope=()=>{scope=null;clearSelect(sub);resetStudents();resetPage()};
 for(const c of SCHOOL_CLASSES)option(cls,c,c);cls.value='1';date.value=nepalGregorianDate();syncBs();clearScope();
 function render(){
  const session=getSession(),editable=['school_admin','teacher'].includes(session?.actor?.role);
  section.hidden=!session?.actor||disposed;
  for(const c of controls)c.disabled=busy;
  $('saLoadStudents').disabled=busy||!scope||!sub.value;
  $('saMore').disabled=busy||!hasMore;
  $('saLoadRecord').disabled=busy||!stu.value;
  status.disabled=remark.disabled=busy||!loaded||!editable;
  setRevisionAction(save,loaded?.revision,'subject attendance');
  save.hidden=!editable;save.disabled=busy||!loaded||!dirty||!status.value||!editable;
  $('saPageLoad').disabled=busy||!scopeMatches()||!sub.value;
  $('saExcelFile').disabled=busy||!pageRows.length;
  $('saExportExcel').disabled=busy||!pageRows.length;
  $('saPreviewExcel').disabled=busy||!pageRows.length||!$('saExcelFile').files?.length;
  $('saSaveExcel').disabled=busy||!excelPendingEntries.length;
  $('saPageNext').disabled=busy||!pageMore||pagePending||dirty;
  $('saAllPresent').hidden=$('saPageSave').hidden=!editable;
  $('saAllPresent').disabled=busy||!pageRows.length||dirty||!editable;
  const selectedRows=pageRows.filter(row=>row.status);
  setRevisionAction($('saPageSave'),selectedRows.some(row=>row.revision>0)?1:0,'selected subject attendance records');
  $('saPageSave').disabled=busy||!pagePending||dirty||!editable;
  $('saLoadRecord').disabled=busy||!stu.value||pagePending;
  $('saLoadStudents').disabled=busy||!scope||!sub.value||pagePending;
  $('saMore').disabled=busy||!hasMore||pagePending;
  for(const tr of $('saPageRows').querySelectorAll('tr')){
   const pick=tr.querySelector('select'),note=tr.querySelector('input');
   pick.disabled=busy||!editable||dirty;note.disabled=pick.disabled||!pick.value;
  }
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
 function discard(){return !(dirty||pagePending)||window.confirm('Save नगरेको विषयगत हाजिरी हटाउने?')}
 let lastClass=cls.value,lastDate=date.value,lastSubject='',lastStudent='';
 cls.onchange=date.onchange=()=>{if(!discard()){cls.value=lastClass;date.value=lastDate;syncBs();return}lastClass=cls.value;lastDate=date.value;syncBs();seq++;clearScope();render()};
 $('saBsApply').onclick=()=>{if(busy||disposed)return;const ad=assessmentBsToAd2083(bs.value.trim());if(!ad){$('saBsMessage').textContent='मान्य वि.सं. २०८३ मिति राख्नुहोस्।';return}if(ad===date.value){syncBs();return}date.value=ad;date.dispatchEvent(new Event('change',{bubbles:true}))};
 sub.onchange=()=>{if(!discard()){sub.value=lastSubject;return}lastSubject=sub.value;seq++;resetStudents();resetPage();lastStudent='';render()};
 stu.onchange=()=>{if(pagePending){stu.value=lastStudent;return}if(!discard()){stu.value=lastStudent;return}lastStudent=stu.value;seq++;clearRecord();render()};
 status.onchange=remark.oninput=()=>{dirty=!!loaded&&(status.value!==loaded.status||remark.value!==loaded.remark);render()};
 $('saLoadSubjects').onclick=()=>{if(!discard())return;seq++;clearScope();void run(async c=>{
  const classId=cls.value,day=date.value;
  validateSubjectAttendance({classId,subjectId:'probe',studentId:'probe',date:day,status:'present',remark:'',expectedRevision:0});
  const {api,db,schoolId,actor,uid,check}=c;
  const duties=actor.role==='teacher'?await readTeacherDashboardDuties({db,api,schoolId,uid,assertSession:check}):null;check();
  const registered=await readSchoolSubjectCatalog({db,api,actor,schoolId,schoolClass:classId,assertCurrent:check});check();
  const found=subjectAttendanceOptions(registered,classId,duties);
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
 $('saLoadRecord').onclick=()=>{if(!discard())return;seq++;resetPage();clearRecord();void run(async c=>{
  const input=selection(),{api,db,schoolId,check}=c;
  validateSubjectAttendance({...input,status:'present',remark:'',expectedRevision:0});
  const ref=(...p)=>api.doc(db,'schools',schoolId,...p);
  if(isUpperClass(input.classId)){
   const ids=await readUpperSubjectRoster({db,api,schoolId,classId:input.classId,subjectId:input.subjectId});check();
   if(!takesSubject(ids,input.studentId))throw Error('यो विद्यार्थीले यो विषय पढ्दैन।');
  }else if(['9','10'].includes(input.classId)){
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
 function renderPage(){
  const body=$('saPageRows');body.replaceChildren();
  for(const row of pageRows){
   const tr=document.createElement('tr');tr.dataset.studentId=row.studentId;
   const cell=value=>{const td=document.createElement('td');td.textContent=value;tr.append(td);return td};
   cell(row.name);cell(row.saved||'Not marked');
   const pick=document.createElement('select');for(const [value,label] of [['','No change'],['present','Present'],['absent','Absent'],['leave','Leave']])option(pick,value,label);
   pick.value=row.status;const note=document.createElement('input');note.maxLength=300;note.value=row.remark;
   const sync=()=>{excelPendingEntries=[];$('saExcelMessage').textContent='Excel preview cleared because page values changed.';row.status=pick.value;row.remark=note.value;pagePending=pageRows.some(r=>!!r.status);render()};
   pick.onchange=note.oninput=sync;cell('').append(pick);cell('').append(note);body.append(tr);
  }
  pagePending=pageRows.some(r=>!!r.status);render();
 }
 async function loadPage(c,reset){
  if(!scopeMatches()||!sub.value)throw Error('Select subject first');
  const classId=cls.value,subjectId=sub.value,day=date.value;
  const result=await loadClassRoster({db:c.db,api:{...c.api,getDocs:c.api.getDocsFromServer},actor:c.actor,schoolId:c.schoolId,schoolClass:classId,pageSize:25,cursor:reset?null:pageCursor});
  c.check();const {api,db,schoolId}=c;
  const ref=(...p)=>api.doc(db,'schools',schoolId,...p);
  const upperIds=isUpperClass(classId)?await readUpperSubjectRoster({db,api,schoolId,classId,subjectId}):null;c.check();
  const loadedRows=await boundedReadBatch(result.students.filter(isActiveEnrolledStudent),4,async student=>{
   c.check();
   if(!takesSubject(upperIds,student.id))return null;
   if(['9','10'].includes(classId)){
    const enrollment=await api.getDocFromServer(ref('subject_assignments',student.id+':'+subjectId));c.check();
    if(!enrollment.exists())return null;
    const e=enrollment.data();if(e.schoolId!==schoolId||e.class!==classId||e.subjectId!==subjectId||e.studentId!==student.id)throw Error('Enrollment scope mismatch');
    if(!isActiveEnrolledStudent(e))return null;
   }
   const snap=await api.getDocFromServer(ref('subject_attendance',classId,'subjects',subjectId,'days',day,'students',student.id));c.check();
   const old=snap.exists()?snap.data():null;
   if(old){
    if(old.schoolId!==schoolId||old.classId!==classId||old.subjectId!==subjectId||old.date!==day||old.studentId!==student.id||!Number.isSafeInteger(old.revision)||old.revision<1)throw Error('Stored attendance scope invalid');
    validateSubjectAttendance({...old,expectedRevision:old.revision});
   }
   return {classId,subjectId,date:day,studentId:student.id,name:String(student.nameEnglish||student.name||student.studentName||student.id),saved:old?.status??'',status:'',remark:old?.remark??'',revision:old?.revision??0};
  },c.check);
  const rows=loadedRows.filter(row=>row!==null);
  await c.verify();pageRows=rows;pageCursor=result.cursor;pageMore=result.hasMore;renderPage();$('saPageMessage').textContent=rows.length+' विद्यार्थीको पृष्ठ लोड भयो।';
 }
 $('saExcelFile').onchange=()=>{excelPendingEntries=[];$('saExcelMessage').textContent='';render()};
 $('saExportExcel').onclick=()=>{if(busy||!pageRows.length||!scopeMatches()||!sub.value)return;void run(async c=>{
  const result=exportSubjectAttendanceWorkbook({schoolId:c.schoolId,classId:cls.value,subjectId:sub.value,date:date.value,rows:pageRows});
  c.check();const url=URL.createObjectURL(result.blob),link=document.createElement('a');link.href=url;link.download=result.filename;link.click();URL.revokeObjectURL(url);
  $('saExcelMessage').textContent=result.count+' विद्यार्थीको Excel तयार भयो.';
 })};
 $('saPreviewExcel').onclick=()=>{const file=$('saExcelFile').files?.[0];if(!file||!pageRows.length||!scopeMatches()||!sub.value)return;excelPendingEntries=[];void run(async c=>{
  const preview=await readSubjectAttendanceWorkbook({file,schoolId:c.schoolId,classId:cls.value,subjectId:sub.value,date:date.value,loadedRows:pageRows});
  c.check();excelPendingEntries=[...preview.entries];$('saExcelMessage').textContent=excelPendingEntries.length+' विद्यार्थीको Excel जाँच सफल। Save Excel Rows थिचेपछि मात्र सुरक्षित हुन्छ।';render();
 })};
 $('saSaveExcel').onclick=()=>{if(busy||!excelPendingEntries.length||!window.confirm('Excel बाट जाँचिएका '+excelPendingEntries.length+' विद्यार्थीको विषयगत हाजिरी सुरक्षित गर्ने? आंशिक Save सम्भव छ।'))return;void run(async c=>{
  const expected={classId:cls.value,subjectId:sub.value,date:date.value};
  try{
   const result=await saveSubjectAttendancePage({...c,entries:excelPendingEntries,expected,assertCurrent:c.check,verify:c.verify,onSaved:next=>{
    const row=pageRows.find(r=>r.studentId===next.studentId);if(row){row.saved=next.status;row.remark=next.remark;row.revision=next.revision;row.status=''}
   }});
   c.check();excelPendingEntries=[];$('saExcelMessage').textContent=result.saved+' विद्यार्थी Excel बाट सुरक्षित भए।';renderPage();
  }catch(e){resetPage();$('saExcelMessage').textContent='आंशिक Save हुन सक्छ। नयाँ पृष्ठ Load गरी पुनः जाँच्नुहोस्। '+neError(e);throw e}
 })};
 $('saPageLoad').onclick=()=>{if(!discard())return;seq++;clearRecord();resetPage();void run(c=>loadPage(c,true))};
 $('saPageNext').onclick=()=>{if(pagePending||dirty)return;seq++;clearRecord();excelPendingEntries=[];$('saExcelFile').value='';$('saExcelMessage').textContent='';pageRows=[];renderPage();void run(c=>loadPage(c,false))};
 $('saAllPresent').onclick=()=>{if(busy||dirty||!['school_admin','teacher'].includes(getSession()?.actor?.role))return;excelPendingEntries=[];$('saExcelMessage').textContent='Excel preview cleared because page values changed.';for(const row of pageRows)row.status='present';renderPage()};
 $('saPageSave').onclick=()=>{if(busy||dirty||!pagePending||!window.confirm('छानिएका विद्यार्थीको विषयगत हाजिरी सुरक्षित गर्ने? आंशिक Save सम्भव छ।'))return;excelPendingEntries=[];$('saExcelMessage').textContent='';
  void run(async c=>{
   const entries=pageRows.filter(r=>r.status).map(r=>({classId:r.classId,subjectId:r.subjectId,date:r.date,studentId:r.studentId,status:r.status,remark:r.remark,expectedRevision:r.revision}));
   const expected={classId:cls.value,subjectId:sub.value,date:date.value};
   try{
    const result=await saveSubjectAttendancePage({...c,entries,expected,assertCurrent:c.check,verify:c.verify,onSaved:next=>{
     const row=pageRows.find(r=>r.studentId===next.studentId);row.saved=next.status;row.revision=next.revision;row.status='';renderPage();
    }});
    c.check();$('saPageMessage').textContent=result.saved+' विद्यार्थी सुरक्षित भए।';
   }catch(e){resetPage();$('saPageMessage').textContent='Save को स्थिति पूर्ण निश्चित छैन। नयाँ पृष्ठ लोड गरी सुरक्षित अभिलेख जाँच्नुहोस्। '+neError(e);throw e}
  });
 };
 function reset(){seq++;clearScope();syncBs();render()}
 function dispose(){disposed=true;seq++;section.remove()}
 render();
 return {reset,refresh:render,dispose,isBusy:()=>busy,mayLeave:()=>!busy&&discard()};
}
