// The Attendance page laid out as in V46: date, class and type, the student list, then the day's summary.
// Records keep V47's own shape and are saved only through the existing attendance services.
// Daily records hold Present or Absent only; Leave and Remarks exist for subject attendance.
import {connectSchoolFirebase,enforceSchoolIdle} from './school-firebase-client.mjs';
import {validateSchoolId} from './school-paths.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
import {readTeacherDashboardDuties} from './teacher-dashboard-duties.mjs';
import {readSchoolSubjectCatalog} from './subject-catalog-view.mjs';
import {subjectAttendanceOptions} from './subject-attendance-panel.mjs';
import {loadCompleteClassRoster} from './complete-class-roster.mjs';
import {loadAttendanceByClassDate} from './attendance-query.mjs';
import {saveAuthoritativeClassAttendance} from './verified-class-attendance-save.mjs';
import {saveTeacherClassAttendance} from './teacher-class-attendance.mjs';
import {verifyTeacherAttendanceDuty} from './verified-teacher-attendance-duty.mjs';
import {saveSubjectAttendancePage} from './subject-attendance-page.mjs';
import {validateSubjectAttendance} from './subject-attendance-service.mjs';
import {readLegacyAttendance} from './legacy-attendance-history.mjs';
import {isActiveEnrolledStudent} from './student-enrollment-status.mjs';
import {boundedReadBatch} from './bounded-read-batch.mjs';
import {schoolProfileView} from './school-settings-profile.mjs';
import {SCHOOL_CLASSES} from './class-catalog.mjs';
import {assessmentAdToBs2083,assessmentBsToAd2083} from './assessment-date-2083.mjs';
import {nepalGregorianDate} from './nepal-date.mjs';
import {openPrintable} from './print-preview.mjs';
import {neError} from './nepali-feedback.mjs';

const STATUS=[['present','Present'],['absent','Absent'],['leave','Leave']];
const DAILY_STATUS=STATUS.slice(0,2),UPPER=['9','10','11','12'],SUBJECT_SAVE=25;
const englishDigits=v=>String(v??'').replace(/[०-९]/g,d=>'०१२३४५६७८९'.indexOf(d));
/** 2083-9-9 or २०८३-०९-०९ → 2083-09-09 */
export const normalBsDate=v=>{const m=englishDigits(v).trim().match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);return m?[m[1],m[2].padStart(2,'0'),m[3].padStart(2,'0')].join('-'):''};
export const classLabel=c=>/^\d+$/.test(c)?'Class '+c:c;
/** The V47 class of a class name written by V46, such as "Class 8" or "कक्षा ८". */
export const classOfV46Name=v=>{const text=englishDigits(v).trim(),n=text.match(/\d+/);return n?String(Number(n[0])):SCHOOL_CLASSES.find(c=>c===text.toUpperCase())??''};
export const countStatuses=list=>{const c={total:list.length,present:0,absent:0,leave:0};for(const s of list)if(Object.hasOwn(c,s)&&s!=='total')c[s]++;return c};
/** A cell that a spreadsheet would run as a formula is kept as plain text. */
export const attendanceCsv=rows=>'\ufeff'+rows.map(r=>r.map(v=>{const t=String(v??'');return '"'+(/^[=+\-@\t\r]/.test(t)?"'":'')+t.replace(/"/g,'""')+'"'}).join(',')).join('\r\n');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const attendancePrintHtml=({school,address,title,headers,rows})=>`<!doctype html><html lang="ne"><head><meta charset="utf-8"><title>${esc(title)}</title><style>body{font-family:Arial,'Noto Sans Devanagari',sans-serif;padding:24px;color:#222}h2,h3,p{text-align:center;margin:5px}table{width:100%;border-collapse:collapse;margin-top:20px}th,td{border:1px solid #777;padding:8px;font-size:12px;text-align:left}th{background:#eee}tr{break-inside:avoid}.sign{display:flex;justify-content:space-between;margin-top:55px;font-size:12px}@page{size:A4;margin:12mm}@media print{body{padding:0}}</style></head><body><h2>${esc(school)}</h2><p>${esc(address)}</p><h3>${esc(title)}</h3><table><thead><tr>${headers.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(v=>`<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table><div class="sign"><span>तयार गर्ने: ........................</span><span>प्रधानाध्यापक: ........................</span></div></body></html>`;

// V46's own styles for the parts this page uses.
export const V46_ATTENDANCE_CSS=`#v46Attendance{--blue:#1769d2;--navy:#12345b;--line:#e4ebf4;--muted:#718096;color:#26364a;font-family:Arial,"Noto Sans Devanagari",sans-serif;font-size:14px;line-height:normal;min-width:0}
#v46Attendance *{box-sizing:border-box}#v46Attendance :is(button,input,select){font-family:inherit;margin:0;max-width:100%}
#v46Attendance .panel{background:#fff;border:1px solid var(--line);border-radius:13px;padding:17px;margin:0 0 14px;min-width:0;overflow:visible;box-shadow:0 4px 14px #12345b0a}
#v46Attendance h3{font-size:16px;color:var(--navy);margin:0 0 14px}
#v46Attendance .fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px}
#v46Attendance .field{display:flex;flex-direction:column;gap:7px;min-width:0}
#v46Attendance .field label{margin:0;font-size:13px;font-weight:bold;color:#53677e}
#v46Attendance .field :is(input,select){width:100%;min-width:0;min-height:44px;border:1px solid #dce5f0;border-radius:8px;padding:9px 11px;font-size:16px;background:#fff;color:#26364a}
#v46Attendance .date{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px}
#v46Attendance .hint{font-size:13px;color:var(--muted);line-height:1.6;margin:10px 0}#v46Attendance .hint.bad{color:#b42318}
#v46Attendance .att-bar{display:flex;gap:9px;flex-wrap:wrap;margin:13px 0}
#v46Attendance .btn{background:var(--blue);color:#fff;border:0;border-radius:8px;padding:10px 14px;min-height:44px;font-size:13px;font-weight:bold;cursor:pointer}
#v46Attendance .btn.alt{background:#edf3fb;color:#31516f}#v46Attendance .btn:disabled{opacity:.55;cursor:not-allowed}
#v46Attendance .stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:0 0 14px}#v46Attendance .stats[data-cards="3"]{grid-template-columns:repeat(3,minmax(0,1fr))}
#v46Attendance .card{border:1px solid var(--line);border-radius:12px;padding:12px;background:#fff;min-width:0}
#v46Attendance .statlabel{font-size:13px;color:var(--muted)}#v46Attendance .num{font-size:26px;color:var(--navy);font-weight:bold;margin-top:6px}
#v46Attendance .tablewrap{overflow:auto;border:1px solid var(--line);border-radius:10px;background:#fff;-webkit-overflow-scrolling:touch}
#v46Attendance table{display:table;width:100%;min-width:0!important;border-collapse:collapse;margin:0}
#v46Attendance table{table-layout:fixed!important}#v46Attendance :is(th,td){min-width:0!important;max-width:none!important;overflow-wrap:break-word;text-align:left;padding:9px 12px;border-bottom:1px solid var(--line);font-size:14px;vertical-align:middle;white-space:normal}
#v46Attendance th{background:#f7faff;color:#60738a;font-size:12px}
#v46Attendance td :is(select,input){min-height:42px;border:1px solid #dce5f0;border-radius:8px;padding:8px;font-size:16px;background:#fff;color:#26364a}
#v46Attendance .choice{display:flex;gap:8px}#v46Attendance .choice select{flex:none;width:112px}#v46Attendance .choice input{flex:1;width:100%;min-width:0}
#v46Attendance .main th:first-child{width:52px}#v46Attendance .main th:last-child{width:132px}#v46Attendance th.adm{width:140px}#v46Attendance .main[data-subject] th:last-child{width:46%}
#v46Attendance td select:is([data-value=absent],[data-value=leave]){background:#fff0ef;border-color:#e7b4b0;color:#9c3333}#v46Attendance td select[data-value=leave]{background:#fff5e5;border-color:#ecd1a0;color:#825415}
#v46Attendance .empty{text-align:center;color:var(--muted);padding:22px}
#attendanceMore{margin:0 0 14px;background:#fff;border:1px solid #e4ebf4;border-radius:13px;padding:4px 14px}#attendanceMore>summary{min-height:44px;display:flex;align-items:center;cursor:pointer;font-weight:bold;color:#31516f;font-size:14px}#attendanceMore>summary::before{content:"▸";margin-right:8px}#attendanceMore[open]>summary::before{content:"▾"}
@media(max-width:560px){#v46Attendance .panel{padding:13px}#v46Attendance .att-bar{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}#v46Attendance .att-bar .wide{grid-column:1/-1}#v46Attendance .att-bar .btn{width:100%!important}#v46Attendance .btn{padding:8px}#v46Attendance .stats{gap:7px}#v46Attendance .card{padding:9px 8px}#v46Attendance .statlabel{font-size:12px}#v46Attendance .num{font-size:21px;margin-top:3px}#v46Attendance :is(th,td){padding:8px 7px}#v46Attendance .adm{display:none}#v46Attendance .history :is(th,td):nth-child(-n+2){display:none}#v46Attendance .history :is(th,td){padding:8px 3px}#v46Attendance .history td{font-size:12.5px}#v46Attendance .history th{font-size:10.5px}#v46Attendance .history th:nth-child(3){width:16%}#v46Attendance .history th:nth-child(4){width:28%}#v46Attendance .history th:nth-child(5){width:10%}#v46Attendance .history th:nth-child(6){width:16%}#v46Attendance .history th:nth-child(7){width:19%}#v46Attendance .history th:nth-child(8){width:11%}#v46Attendance .history .empty{display:table-cell}#v46Attendance .choice{flex-wrap:wrap}#v46Attendance .choice input{flex:1 0 100%}#v46Attendance .main th:first-child{width:40px}#v46Attendance .main th:last-child{width:128px}#v46Attendance .main[data-subject] th:last-child{width:150px}}
@media(max-width:560px){#v46Attendance .fields{gap:11px}#v46Attendance .fields .full{grid-column:1/-1}}`;

const MARKUP=`<div class="panel"><div class="fields">
<div class="field full"><label for="v46Date">नेपाली मिति (वि.सं.)</label><div class="date"><input id="v46Date" type="text" inputmode="numeric" placeholder="2083-09-09" maxlength="10" autocomplete="off"><button class="btn alt" type="button" id="v46Today">Today (BS)</button></div></div>
<div class="field"><label for="v46Class">कक्षा</label><select id="v46Class"></select></div>
<div class="field"><label for="v46Type">हाजिरी प्रकार</label><select id="v46Type"><option value="daily">दैनिक</option><option value="subject">विषयगत</option></select></div>
<div class="field full" id="v46SubjectWrap" hidden><label for="v46Subject">विषय</label><select id="v46Subject"></select></div></div>
<div class="att-bar"><button class="btn" id="v46Show" type="button">Show Students</button><button class="btn alt" id="v46AllPresent" type="button">सबै उपस्थित</button></div>
<p id="v46Message" class="hint" role="status" aria-live="polite"></p>
<div class="stats" id="v46Counts"><div class="card"><div class="statlabel">कुल</div><div class="num" data-count="total">0</div></div><div class="card"><div class="statlabel">उपस्थित</div><div class="num" data-count="present">0</div></div><div class="card"><div class="statlabel">अनुपस्थित</div><div class="num" data-count="absent">0</div></div><div class="card" id="v46LeaveCard"><div class="statlabel">बिदा</div><div class="num" data-count="leave">0</div></div></div>
<div class="tablewrap"><table class="main"><thead><tr id="v46Head"></tr></thead><tbody id="v46Rows"></tbody></table></div>
<div class="att-bar"><button class="btn wide" id="v46Save" type="button">हाजिरी Save गर्नुहोस्</button><button class="btn alt" id="v46Print" type="button">Print / PDF</button><button class="btn alt" id="v46Export" type="button">Export Excel / CSV</button></div></div>
<div class="panel history"><h3>छानिएको मितिको हाजिरी विवरण</h3><div class="att-bar"><button class="btn alt wide" id="v46History" type="button">हाजिरी विवरण हेर्नुहोस्</button><button class="btn alt" id="v46HistoryPrint" type="button">History Print</button><button class="btn alt" id="v46HistoryExport" type="button">History Export CSV</button></div>
<div class="tablewrap"><table><thead><tr><th>मिति</th><th>कक्षा</th><th>प्रकार</th><th>विषय</th><th>कुल</th><th>उपस्थित</th><th>अनुपस्थित</th><th>बिदा</th></tr></thead><tbody id="v46HistoryRows"></tbody></table></div></div>`;
const HISTORY_HEADERS=['मिति','कक्षा','प्रकार','विषय','कुल','उपस्थित','अनुपस्थित','बिदा'];

export function mountV46Attendance({host,connection=null,schoolId,expectedRole=null,authorization=Promise.resolve(true),isCurrent=()=>true}){
 const box=document.createElement('div');box.id='v46Attendance';box.innerHTML=MARKUP;host.append(box);
 const $=id=>box.querySelector('#v46'+id),make=(tag,text='',cls='')=>{const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n};
 const option=(select,value,label)=>{const o=make('option',label);o.value=value;select.append(o)};
 let disposed=false,actor=null,auth=null,db=null,api=null,unsubscribe=null,duties=[],school={nameEnglish:'',addressEnglish:''};
 let rows=[],shown=null,history=[],request=0,saving=false,dirty=false,loading=false,previous=null;
 const active=()=>!disposed&&isCurrent();
 const check=()=>{if(!active()||!actor||auth?.currentUser?.uid!==actor.uid)throw Error('School session changed')};
 const say=(text,bad=false)=>{if(active()){$('Message').textContent=text;$('Message').classList.toggle('bad',bad)}};
 const read=async path=>{const s=await api.getDocFromServer(api.doc(db,...path.split('/')));return s.exists()?s.data():null};
 const verify=async()=>{check();const m=await verifySchoolSession({schoolId,uid:actor.uid,readDocument:read});check();if(m.role!==actor.role)throw Error('School membership changed')};
 const serverApi=()=>({...api,getDocs:api.getDocsFromServer,getDoc:api.getDocFromServer});
 const canSave=()=>['school_admin','teacher'].includes(actor?.role);
 const daily=()=>$('Type').value==='daily';
 const dateAd=()=>assessmentBsToAd2083(normalBsDate($('Date').value));
 const scope=()=>({classId:$('Class').value,type:$('Type').value,subjectId:daily()?'':$('Subject').value,subject:daily()?'':$('Subject').selectedOptions[0]?.textContent??'',date:dateAd()});
 const same=(a,b)=>!!a&&!!b&&['classId','type','subjectId','date'].every(k=>a[k]===b[k]);

 // ── Screen ───────────────────────────────────────────────────────────────
 function controls(){
  const off=saving||!actor;
  for(const id of ['Date','Today','Class','Type','Subject'])$(id).disabled=off;
  $('Show').disabled=off||loading;$('History').disabled=off||loading;
  $('AllPresent').hidden=$('Save').hidden=!canSave();
  $('AllPresent').disabled=$('Save').disabled=off||loading||!rows.length;
  $('Print').disabled=$('Export').disabled=off||loading||!rows.length;
  $('HistoryPrint').disabled=$('HistoryExport').disabled=off||!history.length;
  for(const n of $('Rows').querySelectorAll('select,input'))n.disabled=off||loading||!canSave();
 }
 function counts(){const c=countStatuses(rows.map(r=>r.status));for(const n of box.querySelectorAll('[data-count]'))n.textContent=c[n.dataset.count]}
 function empty(text,span=6){const tr=make('tr'),td=make('td',text,'empty');td.colSpan=span;tr.append(td);return tr}
 function paint(text='विद्यार्थी सूची लोड गरिएको छैन।'){
  const subject=!daily();
  $('LeaveCard').hidden=!subject;$('Counts').dataset.cards=subject?'4':'3';$('SubjectWrap').hidden=!subject;$('Head').closest('table').toggleAttribute('data-subject',subject);
  $('Head').replaceChildren(make('th','Roll'),make('th','Admission No.','adm'),make('th','विद्यार्थीको नाम'),make('th',subject?'हाजिरी / कैफियत':'हाजिरी'));
  $('Rows').replaceChildren(...(rows.length?rows.map(row=>{
   const tr=make('tr'),status=make('select');tr.dataset.student=row.id;status.setAttribute('aria-label','हाजिरी: '+row.name);
   if(!row.status)option(status,'','—'); // someone who may only look must not see an unsaved day as Present
   for(const [v,l] of subject?STATUS:DAILY_STATUS)option(status,v,l);
   const mark=()=>{status.dataset.value=status.value};status.value=row.status;mark();
   status.onchange=()=>{row.status=status.value;dirty=true;mark();counts()};
   const pick=make('td'),choice=make('div','','choice');choice.append(status);pick.append(choice);tr.append(make('td',row.roll||'—'),make('td',row.admission||'—','adm'),make('td',row.name),pick);
   if(subject){const note=make('input');note.maxLength=300;note.value=row.remark;note.placeholder='Remarks';note.setAttribute('aria-label','कैफियत: '+row.name);note.oninput=()=>{row.remark=note.value;dirty=true};choice.append(note)}
   return tr;
  }):[empty(text)]));
  counts();controls();
 }
 function paintHistory(text='हाजिरी विवरण लोड गरिएको छैन।'){
  $('HistoryRows').replaceChildren(...(history.length?history.map(r=>{const tr=make('tr');for(const v of r)tr.append(make('td',String(v)));return tr}):[empty(text,8)]));
  controls();
 }

 // ── Reading ──────────────────────────────────────────────────────────────
 async function readDaily(want){
  const saved=new Map();let cursor=null;
  do{const page=await loadAttendanceByClassDate({db,api:serverApi(),actor,schoolId,schoolClass:want.classId,date:want.date,pageSize:100,cursor});check();
   for(const r of page.records)saved.set(r.studentId,{status:r.present?'present':'absent',remark:'',revision:0});
   cursor=page.hasMore?page.cursor:null;
  }while(cursor);
  return saved;
 }
 async function readSubject(want,subjectId=want.subjectId){
  const snap=await api.getDocsFromServer(api.query(api.collection(db,'schools',schoolId,'subject_attendance',want.classId,'subjects',subjectId,'days',want.date,'students'),api.limit(1501)));check();
  if(snap.docs.length>1500)throw Error('Subject attendance exceeds the class limit');
  const saved=new Map();
  for(const d of snap.docs){
   const r=d.data();
   if(r.schoolId!==schoolId||r.classId!==want.classId||r.subjectId!==subjectId||r.date!==want.date||r.studentId!==d.id||!Number.isSafeInteger(r.revision)||r.revision<1)throw Error('Stored attendance scope invalid');
   validateSubjectAttendance({...r,expectedRevision:r.revision});
   saved.set(d.id,{status:r.status,remark:r.remark,revision:r.revision});
  }
  return saved;
 }
 /** In classes 9–12 only the students who take the subject are listed. */
 async function takes(want){
  if(!UPPER.includes(want.classId))return null;
  const snap=await api.getDocsFromServer(api.query(api.collection(db,'schools',schoolId,'subject_assignments'),api.where('subjectId','==',want.subjectId),api.limit(1501)));check();
  if(snap.docs.length>1500)throw Error('Subject enrollment exceeds the class limit');
  return new Set(snap.docs.map(d=>d.data()).filter(d=>d.schoolId===schoolId&&d.class===want.classId&&d.subjectId===want.subjectId&&isActiveEnrolledStudent(d)).map(d=>d.studentId));
 }
 const readSaved=want=>want.type==='daily'?readDaily(want):readSubject(want);
 async function subjects(classId){
  const mine=actor.role==='teacher'?duties:null,list=await readSchoolSubjectCatalog({db,api,actor,schoolId,schoolClass:classId,assertCurrent:check});check();
  return subjectAttendanceOptions(list,classId,mine);
 }
 async function load(note=''){
  if(!actor||saving)return;
  const mine=++request;rows=[];shown=null;dirty=false;history=[];loading=true;
  previous={date:$('Date').value,class:$('Class').value,type:$('Type').value,subject:$('Subject').value};
  paint('लोड हुँदैछ…');paintHistory();
  const want=scope(),current=()=>mine===request&&active();
  try{
   if(!want.date){paint();say('मिति २०८३ सालको वर्ष-महिना-दिन (जस्तै 2083-09-08) मा लेख्नुहोस्।',true);return}
   if(want.type==='subject'&&!want.subjectId){paint('विषय छानेपछि विद्यार्थी देखिन्छन्।');say($('Subject').options.length>1?'विषय छान्नुहोस्।':'यो कक्षामा विषय भेटिएन।');return}
   say('विद्यार्थी लोड हुँदैछ…');
   const [roster,saved,enrolled]=await Promise.all([
    loadCompleteClassRoster({db,api:serverApi(),actor,schoolId,classId:want.classId,activeOnly:true,allowEmpty:true}),readSaved(want),want.type==='subject'?takes(want):null]);
   check();if(!current())return;
   rows=roster.students.filter(s=>!enrolled||enrolled.has(s.id)).map(s=>{const old=saved.get(s.id);return {
    id:s.id,roll:String(s.rollNo??s.roll??''),admission:String(s.admissionNo??''),name:String(s.nameEnglish||s.nameEn||s.name||s.studentName||s.id),
    status:old?.status??(canSave()?'present':''),remark:old?.remark??'',old:old??null}})
    .sort((a,b)=>(Number(a.roll)||9999)-(Number(b.roll)||9999)||a.name.localeCompare(b.name));
   shown=want;loading=false;paint('यो कक्षामा विद्यार्थी भेटिएनन्।');
   const done=rows.filter(r=>r.old).length;
   say(note||(!rows.length?'यो कक्षामा विद्यार्थी भेटिएनन्।':done===rows.length?'यो मितिको हाजिरी Save भइसकेको छ।'+(canSave()?' सच्याउनु परे सच्याएर फेरि Save गर्नुहोस्।':'')
    :done?rows.length+' मध्ये '+done+' विद्यार्थीको मात्र हाजिरी Save भएको छ।'
    :'यो मितिको हाजिरी Save भएको छैन।'+(canSave()?' अनुपस्थित विद्यार्थी मिलाएर Save गर्नुहोस्।':'')));
  }catch(e){if(current()){rows=[];loading=false;paint();say('हाजिरी लोड भएन: '+neError(e),true)}}
  finally{if(current()){loading=false;controls()}}
 }
 async function fillSubjects(){
  const classId=$('Class').value,mine=++request,select=$('Subject');rows=[];shown=null;history=[];select.replaceChildren();option(select,'','Select Subject');
  if(daily())return true;
  loading=true;paint('विषय लोड हुँदैछ…');
  try{const list=await subjects(classId);if(mine!==request||!active())return false;for(const [id,name] of list)option(select,id,name);return true}
  catch(e){if(mine===request&&active()){paint();say('विषय लोड भएन: '+neError(e),true)}return false}
  finally{if(mine===request){loading=false;controls()}}
 }

 // ── Saving ───────────────────────────────────────────────────────────────
 async function save(){
  if(saving||loading||!rows.length||!canSave())return;
  const want=scope();if(!same(want,shown)){say('मिति वा कक्षा बदलिएको छ। पहिले Show Students थिच्नुहोस्।',true);return}
  saving=true;controls();say('हाजिरी Save हुँदैछ…');
  let result='',failed=false;
  const session=()=>{check();if(!same(scope(),want))throw Error('Attendance selection changed')};
  try{
   await verify();
   if(actor.role==='teacher'&&want.type==='daily')await verifyTeacherAttendanceDuty({db,api:serverApi(),actor,schoolId,classId:want.classId,revalidate:verify});
   // Somebody else may have saved this day after it was opened here; never write over that unseen.
   const now=await readSaved(want);session();
   const changedElsewhere=rows.some(r=>{const n=now.get(r.id);return (n?.status??'')!==(r.old?.status??'')||(n?.remark??'')!==(r.old?.remark??'')||(n?.revision??0)!==(r.old?.revision??0)});
   if(changedElsewhere)throw Object.assign(Error('changed'),{changedElsewhere});
   const progress=n=>say('हाजिरी Save हुँदैछ… '+n+' / '+rows.length);
   if(want.type==='daily'){
    const entries=rows.map(r=>({date:want.date,class:want.classId,studentId:r.id,present:r.status==='present'})),onProgress=({saved})=>progress(saved);
    if(actor.role==='school_admin')await saveAuthoritativeClassAttendance({db,api,actor,schoolId,classId:want.classId,date:want.date,entries,assertSession:session,onProgress});
    else await saveTeacherClassAttendance({db,api,actor,schoolId,entries,assertSession:session,onProgress});
   }else{
    const list=rows.filter(r=>!r.old||r.old.status!==r.status||r.old.remark!==r.remark.trim());let n=rows.length-list.length;
    for(let i=0;i<list.length;i+=SUBJECT_SAVE)await saveSubjectAttendancePage({db,api,actor,schoolId,assertCurrent:session,verify,expected:{classId:want.classId,subjectId:want.subjectId,date:want.date},
     entries:list.slice(i,i+SUBJECT_SAVE).map(r=>({classId:want.classId,subjectId:want.subjectId,date:want.date,studentId:r.id,status:r.status,remark:r.remark.trim(),expectedRevision:r.old?.revision??0})),onSaved:()=>progress(++n)});
   }
   session();result='हाजिरी सुरक्षित भयो।';
  }catch(e){
   failed=true;
   result=e.changedElsewhere?'यो मितिको हाजिरी अर्को ठाउँबाट बदलिएको छ। हालको हाजिरी देखाइएको छ; मिलाएर फेरि Save गर्नुहोस्।':'Save पूरा भएन: '+neError(e.cause??e);
   // Keep what was chosen; only find out which rows are stored, so that Save can simply be pressed again.
   if(!e.changedElsewhere){
    try{const now=await readSaved(want);session();for(const r of rows)r.old=now.get(r.id)??null;
     const done=rows.filter(r=>r.old&&r.old.status===r.status&&r.old.remark===r.remark.trim()).length;result+=' '+rows.length+' मध्ये '+done+' विद्यार्थीको हाजिरी Save भएको छ। फेरि Save थिच्नुहोस्।'}
    catch{result+=' Show Students थिचेर जाँच्नुहोस्।'}
    saving=false;if(active()){controls();say(result,true)}return;
   }
  }
  saving=false;dirty=false;
  if(active()){await load(result);if(failed&&shown)say(result,true)}
 }

 // ── The day's summary, print and export ──────────────────────────────────
 async function openHistory(){
  if(!actor||saving||loading)return;
  const want=scope();if(!want.date){say('सही मिति लेख्नुहोस्।',true);return}
  const mine=++request;loading=true;history=[];paintHistory('लोड हुँदैछ…');
  try{
   const bs=assessmentAdToBs2083(want.date),line=(type,subject,list)=>{const c=countStatuses(list);return [bs,classLabel(want.classId),type,subject||'—',c.total,c.present,c.absent,c.leave]},found=[];
   if(actor.role!=='teacher'||duties.some(d=>d.classId===want.classId&&d.subjectId==='attendance')){const list=[...(await readDaily(want)).values()];if(list.length)found.push(line('दैनिक','',list.map(r=>r.status)))}
   const each=await boundedReadBatch(await subjects(want.classId),4,async([id,name])=>[name,[...(await readSubject(want,id)).values()]],check);
   for(const [name,list] of each)if(list.length)found.push(line('विषयगत',name,list.map(r=>r.status)));
   if(actor.role!=='teacher'){const old=await readLegacyAttendance({db,api,actor,schoolId,date:want.date,assertCurrent:check});
    for(const b of old.batches)if(classOfV46Name(b.className)===want.classId)found.push(line(b.attendanceType==='subject'?'विषयगत':'दैनिक',b.subject,b.students.map(s=>s.status)))}
   check();if(mine!==request)return;
   history=found;loading=false;paintHistory('छानिएको मिति र कक्षाको हाजिरी भेटिएन।');
  }catch(e){if(mine===request&&active()){loading=false;paintHistory('हाजिरी विवरण खोल्न सकिएन: '+neError(e))}}
 }
 const heading=()=>'विद्यार्थी हाजिरी — '+classLabel(shown.classId)+' — '+assessmentAdToBs2083(shown.date)+(shown.subject?' — '+shown.subject:'');
 const label=v=>STATUS.find(s=>s[0]===v)?.[1]??'';
 const sheet=()=>{const subject=shown.type==='subject';return {headers:['Roll No.','Admission No.','विद्यार्थीको नाम','हाजिरी स्थिति',...(subject?['कैफियत']:[])],rows:rows.map(r=>[r.roll,r.admission,r.name,label(r.status),...(subject?[r.remark]:[])])}};
 const print=(title,headers,list)=>openPrintable(attendancePrintHtml({school:school.nameEnglish,address:school.addressEnglish,title,headers,rows:list}),title);
 function download(filename,list){
  const url=URL.createObjectURL(new Blob([attendanceCsv(list)],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download=filename;
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
 // What is printed or exported must be what is stored, not a choice still waiting for Save.
 const stored=()=>{if(!shown||!rows.length)return false;if(rows.every(r=>r.old&&r.old.status===r.status&&r.old.remark===r.remark.trim()))return true;say('पहिले हाजिरी Save गर्नुहोस्, त्यसपछि Print वा Export गर्नुहोस्।',true);return false};

 const leave=()=>!dirty||globalThis.confirm('Save नगरेको हाजिरी हट्छ। अगाडि बढ्ने?');
 const restore=()=>{$('Date').value=previous.date;$('Class').value=previous.class;$('Type').value=previous.type;$('Subject').value=previous.subject};
 $('Date').onchange=()=>{const n=normalBsDate($('Date').value);if(n)$('Date').value=n;if(!leave())return restore();void load()};
 $('Today').onclick=()=>{const today=assessmentAdToBs2083(nepalGregorianDate());if(!leave())return;$('Date').value=today;void load()};
 $('Class').onchange=async()=>{if(!leave())return restore();dirty=false;typeOptions();if(await fillSubjects())void load()};
 $('Type').onchange=async()=>{if(!leave())return restore();dirty=false;if(await fillSubjects())void load()};
 $('Subject').onchange=()=>{if(!leave())return restore();void load()};
 $('Show').onclick=()=>{if(leave())void load()};
 $('AllPresent').onclick=()=>{for(const r of rows)r.status='present';dirty=true;paint()};
 $('Save').onclick=()=>void save();
 $('History').onclick=()=>void openHistory();
 $('Print').onclick=()=>{if(!stored())return;const s=sheet();print(heading(),s.headers,s.rows)};
 $('Export').onclick=()=>{if(!stored())return;const s=sheet(),bs=assessmentAdToBs2083(shown.date);download('Attendance_'+shown.classId+(shown.subject?'_'+shown.subject.replace(/[^\p{L}\p{M}\p{N}]+/gu,'-'):'')+'_'+bs+'.csv',[['मिति','कक्षा',...(shown.subject?['विषय']:[]),...s.headers],...s.rows.map(r=>[bs,classLabel(shown.classId),...(shown.subject?[shown.subject]:[]),...r])])};
 $('HistoryPrint').onclick=()=>{if(history.length)print('हाजिरी विवरण',HISTORY_HEADERS,history)};
 $('HistoryExport').onclick=()=>{if(history.length)download('Attendance_History.csv',[HISTORY_HEADERS,...history])};

 /** A teacher takes daily attendance only in the class given for it, and subject attendance in their own subjects. */
 function typeOptions(){
  if(actor?.role!=='teacher')return;
  const c=$('Class').value,mine=duties.filter(d=>d.classId===c),type=$('Type'),can={daily:mine.some(d=>d.subjectId==='attendance'),subject:mine.some(d=>d.subjectId!=='attendance')};
  for(const o of type.options)o.disabled=o.hidden=!can[o.value];
  if(!can[type.value])type.value=can.daily?'daily':'subject';
 }
 async function start(){
  try{
   validateSchoolId(schoolId??'');
   if(await authorization!==true||!active())return;
   const connected=connection??await connectSchoolFirebase();if(!active())return;({auth,db,api}=connected);const {authSdk}=connected;
   if(!await enforceSchoolIdle(auth,authSdk)||!active())throw Error('Login required');
   const uid=auth.currentUser?.uid;if(!uid)throw Error('Login required');
   const session=await verifySchoolSession({schoolId,uid,readDocument:read});
   if(!active()||auth.currentUser?.uid!==uid||expectedRole&&session.role!==expectedRole)throw Error('Login changed');
   const member={role:session.role,active:true,schoolId,uid};actor=member;
   unsubscribe=authSdk.onAuthStateChanged(auth,user=>{if(active()&&user?.uid!==member.uid){actor=null;request++;rows=[];history=[];dirty=false;paint();paintHistory();say('लगइन परिवर्तन भयो। फेरि लगइन गर्नुहोस्।',true)}});
   let classes=SCHOOL_CLASSES;
   if(member.role==='teacher'){
    duties=await readTeacherDashboardDuties({db,api,schoolId,uid,assertSession:check});check();
    classes=SCHOOL_CLASSES.filter(c=>duties.some(d=>d.classId===c));
    if(!classes.length){actor=null;controls();say('तपाईंलाई कुनै कक्षाको हाजिरी जिम्मेवारी तोकिएको छैन। School Admin सँग सम्पर्क गर्नुहोस्।',true);return}
   }
   const profile=await read('schools/'+schoolId+'/school_settings/profile').catch(()=>null),registry=await read('schools/'+schoolId);check();
   school=schoolProfileView(profile??{},registry?.name);
   if(!$('Class').options.length)for(const c of classes)option($('Class'),c,classLabel(c));
   typeOptions();
   if(await fillSubjects())await load();
  }catch(e){if(active()){actor=null;controls();say('हाजिरी खोल्न सकिएन: '+neError(e),true)}}
 }
 // The page is shown at once; only a teacher's classes have to wait for the duties to be read.
 $('Date').value=assessmentAdToBs2083(nepalGregorianDate());
 if(expectedRole&&expectedRole!=='teacher')for(const c of SCHOOL_CLASSES)option($('Class'),c,classLabel(c));
 paint();paintHistory();void start();
 const dispose=()=>{if(disposed)return;disposed=true;request++;unsubscribe?.();actor=null;box.remove()};
 dispose.mayLeave=()=>{if(!active())return true;if(saving){say('हाजिरी Save भइसकेपछि मात्र अर्को Menu खोल्नुहोस्।',true);return false}return leave()};
 return dispose;
}
