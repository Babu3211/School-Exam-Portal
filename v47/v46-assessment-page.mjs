// Classes 1–5 assessment and its report page exactly as in V46 (v46-assessment.mjs), opened for one
// verified V47 school. A class is read when it is chosen, not all five at once.
import {connectSchoolFirebase,enforceSchoolIdle,bindVerifiedModuleActivity} from './school-firebase-client.mjs';
import {validateSchoolId} from './school-paths.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
import {readSchoolSubjectCatalog} from './subject-catalog-view.mjs';
import {readTeacherDashboardDuties} from './teacher-dashboard-duties.mjs';
import {loadCompleteClassRoster} from './complete-class-roster.mjs';
import {schoolProfileView} from './school-settings-profile.mjs';
import {neError} from './nepali-feedback.mjs';
import {useAssessmentSchool,refreshAssessmentRole,mayLeaveAssessment} from './v46-assessment-bridge.mjs';
import {narrowNamesOnScroll} from './narrow-names.mjs';
import {openCdcAssessment,loadCdcReportHub} from './v46-assessment.mjs';

// V46's own page styles for the parts this page uses.
export const V46_CSS=`.v46{--blue:#1769d2;--navy:#12345b;--line:#e4ebf4;--muted:#718096;display:block;min-width:0;color:#26364a;font-family:Arial,"Noto Sans Devanagari",sans-serif;font-size:16px;line-height:normal}
.v46 *{box-sizing:border-box}.v46 [hidden]{display:none!important}.v46 :is(button,input,select){font:inherit}
.v46 .head h2{font-size:21px;color:var(--navy);margin:0 0 5px}.v46 .head p{margin:0 0 12px;color:var(--muted);font-size:13px}
.v46 .hint{font-size:12px;color:var(--muted);line-height:1.65;margin-top:5px}
.v46 .panel{background:#fff;border:1px solid var(--line);border-radius:13px;padding:17px;min-width:0;box-shadow:0 4px 14px #12345b0a;margin-bottom:14px}.v46 .panel h3{font-size:16px;color:var(--navy);margin:0 0 14px}
.v46 .toolbar{display:flex;gap:9px;flex-wrap:wrap;margin:13px 0}.v46 .toolbar input{flex:1;min-width:160px}.v46 .toolbar :is(input,select){border:1px solid #dce5f0;border-radius:8px;padding:11px;font-size:13px;background:#fff;min-width:0}
.v46 .btn{background:var(--blue);color:#fff;border:0;border-radius:8px;padding:11px 14px;font-size:12px;font-weight:bold;cursor:pointer}.v46 .btn.alt{background:#edf3fb;color:#31516f}.v46 a.btn{display:inline-block;text-decoration:none}.v46 .btn:disabled{opacity:.55;cursor:not-allowed}
.v46 [data-cdc="multiActions"] .btn[aria-pressed=true]{background:#17466e;color:#fff}
.v46 .tablewrap{overflow:auto;border:1px solid var(--line);border-radius:10px;background:#fff;width:100%;max-width:100%;-webkit-overflow-scrolling:touch}
.v46 table{width:100%;border-collapse:collapse;min-width:680px}.v46 :is(th,td){text-align:left;padding:12px;border-bottom:1px solid var(--line);font-size:12px}.v46 th{background:#f7faff;color:#60738a;font-size:11px}.v46 .tablewrap table{min-width:640px}.v46 .tablewrap :is(th,td){white-space:normal;overflow-wrap:anywhere}
.v46 .fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px}.v46 .panel .fields>label{display:flex;align-items:center;gap:9px;padding:10px 12px;border:1px solid #dce5f0;border-radius:9px;background:#fbfdff;font-size:13px;font-weight:600;color:#31516f;cursor:pointer;min-height:44px}
.v46 .fields select{min-width:0;flex:1;max-width:100%}
.v46 .say{margin:0 0 10px;padding:9px 12px;border-radius:8px;background:#eef4fa;font-size:14px}.v46 .say:empty{display:none}
.v46 [data-cdc-matrix-table] :is([data-cdc-matrix-name],thead tr:first-child th:first-child){position:sticky;left:0;z-index:1;background:#f7faff;border-right:1px solid var(--line)}
@media(max-width:700px){.v46 .fields{grid-template-columns:minmax(0,1fr)!important}.v46 .toolbar{flex-direction:column;gap:8px}.v46 .toolbar :is(input,select){width:100%;font-size:16px;min-height:46px}.v46 .toolbar button{width:100%;min-height:46px}.v46 .panel{padding:14px}.v46 .tablewrap table{min-width:680px}.v46 .tablewrap{border-radius:12px}.v46 .toolbar>*,.v46 :is(input,select,textarea,button){max-width:100%}.v46 .panel .fields>label{flex-wrap:wrap}}
/* The view's own section and label rules are for the older boxes below; V46's page has none of them. */
.v46 section{background:none;border:0;border-radius:0;margin:0;padding:0}.v46 label{display:inline;margin:0;gap:normal;flex-direction:row}.v46 .panel .fields>label{gap:9px}
/* Phone: one frame instead of four, and a mark's name, date and rating side by side without moving the table. */
@media screen and (max-width:700px){
.v46 :is(select,input:not([type=checkbox]):not([type=radio])){font-size:16px!important}
.v46{margin:0 -8px}
.v46 .panel{border:0;border-radius:0;box-shadow:none;padding:0}
.v46 .fields{gap:0}.v46 .panel .fields>label{padding:0;border:0;background:none;min-height:0}
.v46 .panel [data-cdc-matrix-outcome]{border-width:1px 0 0!important;border-radius:0!important;padding:10px 0!important}
.v46 [data-cdc-matrix-table]{width:852px!important;min-width:852px!important}.v46 [data-cdc-matrix-table] col{width:166px!important}.v46 [data-cdc-matrix-table] col:first-child{width:152px!important}.v46 [data-cdc-matrix-table] col:is(:nth-child(2),:nth-child(5)){width:116px!important}.v46 [data-cdc-matrix-table] col:is(:nth-child(3),:nth-child(6)){width:68px!important}
.v46 [data-cdc-matrix-table] :is(th,td){padding:8px 5px;font-size:13px}.v46 [data-cdc-matrix-table] th{font-size:12px}.v46 [data-cdc-matrix-table] :is(input,select){width:100%!important;max-width:100%}
.v46 .panel #cdcAssessmentDialog [data-cdc="annexTable"]{width:max-content!important;min-width:100%!important}
.v46 #cdcAssessmentDialog [data-cdc="annexTable"] :is(th,td){padding:7px 5px;font-size:13px}
.v46 #cdcAssessmentDialog [data-cdc="annexTable"] tbody td{max-width:134px}
.v46 #cdcAssessmentDialog [data-cdc="annexTable"] tbody td[rowspan]{vertical-align:top}
.v46 #cdcAssessmentDialog [data-cdc="annexTable"] tbody td[rowspan]:first-child:has(+td[rowspan]){width:62px;max-width:62px}
.v46 #cdcAssessmentDialog [data-cdc="annexTable"] [data-lead]{position:sticky;left:0;z-index:1;width:var(--lead,140px);min-width:var(--lead,140px);max-width:var(--lead,140px);box-shadow:inset 0 1px 0 #94a3b8,1px 0 0 #94a3b8}.v46 #cdcAssessmentDialog [data-cdc="annexTable"] td[data-lead]{background:#fff}
.v46 .panel #cdcAssessmentDialog [data-cdc="annexTable"] td[data-lead],.v46 .panel #cdcAssessmentDialog [data-cdc="annexTable"] td[data-lead] *{font-size:11px;line-height:1.4}
.v46 [data-lead-long] [data-lead-text]{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden}.v46 [data-lead-long]::after{content:'पूरा पढ्ने ▾';color:#1769d2;font-size:11px;font-weight:600}
.v46 [data-lead-long=open] [data-lead-text]{-webkit-line-clamp:none}.v46 [data-lead-long=open]::after{content:'छोटो पार्ने ▴'}
.v46 #cdcAssessmentDialog [data-cdc-grid-date]{width:100px!important;min-width:0!important}.v46 #cdcAssessmentDialog [data-cdc-grid-rating]{min-width:0!important;width:76px}.v46 #cdcAssessmentDialog [data-cdc-grid-edit]{max-width:76px;margin:4px 0 0!important}.v46 #cdcAssessmentDialog [data-cdc="annexTable"] .btn:not(.alt){min-width:64px}
.v46 #cdcAssessmentDialog [data-cdc-grid-date]::placeholder{font-size:11px}
}`;

// The column that says what is being marked (the outcome or indicator, just before the marks; the outcome itself when
// tools come between) stays in view when the form is moved sideways on a phone.
export function markLeadColumn(table){
 for(const old of table.querySelectorAll('[data-lead]'))delete old.dataset.lead;
 const heads=[...table.tHead?.rows[0]?.cells??[]],marks=heads.findIndex(c=>c.colSpan>1);if(marks<1)return;
 const lead=heads[marks-1].textContent.trim()==='साधन'?0:marks-1,taken=[];heads[lead].dataset.lead='';
 [...table.tBodies[0].rows].forEach((row,y)=>{let x=0;
  for(const cell of row.cells){
   while(taken[y]?.[x])x++;
   for(let j=y;j<y+cell.rowSpan;j++)for(let i=x;i<x+cell.colSpan;i++)(taken[j]??=[])[i]=true;
   if(x===lead)cell.dataset.lead='';x+=cell.colSpan;
  }});
}

// On a phone that column gets the narrowest width that keeps every text within four lines. A text too long even for
// the widest one shows three lines and "पूरा पढ्ने"; a tap shows all of it.
const LEAD_WIDTHS=[140,160,180,200,220],LEAD_LINES=4,opened=new Set();
export function fitLeadColumn(table){
 const cells=[...table.querySelectorAll('tbody td[data-lead]')];
 if(!cells.length||!table.offsetParent||!matchMedia('(max-width:700px)').matches)return false;
 const lines=cell=>{const range=document.createRange();range.selectNodeContents(cell);let n=0,last=-Infinity;for(const top of [...range.getClientRects()].map(b=>b.top).sort((a,b)=>a-b))if(top-last>6){n++;last=top}return n};
 for(const cell of cells)delete cell.dataset.leadLong;
 let counts=[];
 for(const width of LEAD_WIDTHS){table.style.setProperty('--lead',width+'px');counts=cells.map(lines);if(Math.max(...counts)<=LEAD_LINES)return true}
 // Mostly long outcomes (Classes 4 and 5): stay narrow, so the date and rating keep their place.
 if(counts.filter(n=>n>LEAD_LINES).length*4>cells.length){table.style.setProperty('--lead',LEAD_WIDTHS[0]+'px');counts=cells.map(lines)}
 cells.forEach((cell,i)=>{if(counts[i]<=LEAD_LINES)return;
  // Classes 4 and 5 keep the outcome in a button of its own.
  const box=cell.querySelector('button')??cell;
  if(!box.querySelector('[data-lead-text]')){const text=document.createElement('span');text.dataset.leadText='';text.append(...box.childNodes);box.append(text)}
  // Capture: the button of Classes 4 and 5 draws the rows again, and the text stays as the tap left it.
  const key=cell.textContent;cell.dataset.leadLong=opened.has(key)?'open':'';
  if('leadTap' in cell.dataset)return;cell.dataset.leadTap='';
  cell.addEventListener('click',()=>{if(!opened.delete(key))opened.add(key);cell.dataset.leadLong=opened.has(key)?'open':''},{capture:true})});
 return true;
}

const REPORT_HEAD=['Assessment Reports (Class 1–5)','कक्षा १–५ का सुरक्षित मूल्याङ्कन अभिलेख, Portfolio र प्रगति प्रतिवेदन'],ENTRY_HEAD=['Assessment (Class 1–5)','CDC विद्यार्थी मूल्याङ्कन — कक्षा १–५'];

export function mountV46Assessment({root,host,connection=null,schoolId,expectedRole=null,isCurrent=()=>true,reports=false}){
 narrowNamesOnScroll(host,'[data-cdc-matrix-name],[data-cdc-matrix-table] thead tr:first-child th:first-child');
 const box=document.createElement('section');box.className='v46';box.id='v46Assessment';
 const make=(tag,text='',cls='')=>{const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n};
 const head=make('div','','head'),line=make('p','Loading…','say'),page=make('div','','panel');line.setAttribute('role','status');page.hidden=true;
 box.append(head,line,page);host.append(box);
 let disposed=false,actor=null,auth=null,db=null,api=null,unsubscribe=null;
 const classes=new Map(),loading=new Map(),students=[];
 let schoolReady;const schoolGiven=new Promise(resolve=>{schoolReady=resolve});
 const active=()=>!disposed&&isCurrent();
 const check=()=>{if(!active()||!actor||auth?.currentUser?.uid!==actor.uid)throw Error('School session changed')};
 const say=text=>{line.textContent=text};
 const read=async path=>{const s=await api.getDocFromServer(api.doc(db,...path.split('/')));return s.exists()?s.data():null};
 const verify=async()=>{check();const m=await verifySchoolSession({schoolId,uid:actor.uid,readDocument:read});check();if(m.role!==actor.role)throw Error('School membership changed')};
 async function loadClass(grade){
  const [roster,subjects]=await Promise.all([
   loadCompleteClassRoster({db,api:{...api,getDocs:api.getDocsFromServer},actor,schoolId,classId:grade,activeOnly:true,allowEmpty:true}),
   readSchoolSubjectCatalog({db,api,actor,schoolId,schoolClass:grade,assertCurrent:check})]);check();
  const list=roster.students.map(s=>({id:s.id,class:grade,section:String(s.section??''),rollNo:s.rollNo??'',name:String(s.name||s.nameEnglish||s.id),studentNameEnglish:String(s.nameEnglish||s.name||s.id),active:true}))
   .sort((a,b)=>(Number(a.rollNo)||1e9)-(Number(b.rollNo)||1e9)||a.studentNameEnglish.localeCompare(b.studentNameEnglish));
  const mine=actor.role==='teacher'?new Set(actor.duties.filter(d=>d.classId===grade).map(d=>d.subjectId)):null;
  classes.set(grade,{students:list,subjects:subjects.filter(s=>s.active===true&&(!mine||mine.has(s.id))).map(s=>({id:s.id,name:s.name,active:true}))});
  await schoolGiven;check();
  students.push(...list);refreshAssessmentRole();
 }
 const ensureClass=grade=>{
  if(!loading.has(grade)){const p=loadClass(grade);loading.set(grade,p);p.catch(()=>loading.delete(grade))}
  return loading.get(grade);
 };
 async function openEntry(grades){
  await ensureClass(grades[0]);
  openCdcAssessment({host:page,students,classes:grades,subjectsFor:g=>[...new Set((classes.get(g)?.subjects??[]).map(s=>s.name))]});
  const form=page.querySelector('[data-cdc="annexTable"]');
  let fitted='';
  const fit=()=>{const size=String(form.parentElement.clientWidth);if(fitted!==size&&fitLeadColumn(form))fitted=size};
  new MutationObserver(()=>{markLeadColumn(form);fitted='';fit()}).observe(form.tBodies[0],{childList:true});
  new ResizeObserver(fit).observe(form.parentElement);
  const select=page.querySelector('[data-cdc="class"]'),changed=select.onchange;
  // V46 had every class in memory; here the chosen one is read first.
  select.onchange=async()=>{
   const grade=select.value;
   if(!classes.has(grade)){
    select.disabled=true;say('Loading…');
    try{await ensureClass(grade);say('')}catch(e){if(active())say('कक्षा खोल्न सकिएन: '+neError(e));return}finally{select.disabled=false}
   }
   if(active())changed();
  };
 }
 async function openReports(){
  page.id='cdcReportHub';const detail=make('div','','panel');detail.id='cdcReportDetail';detail.hidden=true;page.after(detail);
  await loadCdcReportHub();
 }
 async function start(){
  try{
   validateSchoolId(schoolId??'');
   const connected=connection??await connectSchoolFirebase();if(!active())return;({auth,db,api}=connected);const {authSdk}=connected;
   if(!await enforceSchoolIdle(auth,authSdk)||!active())throw Error('Login required');
   const uid=auth.currentUser?.uid;if(!uid)throw Error('Login required');
   const session=await verifySchoolSession({schoolId,uid,readDocument:read});
   if(!active()||auth.currentUser?.uid!==uid||expectedRole&&session.role!==expectedRole)throw Error('Login changed');
   actor={...session,active:true,duties:[]};
   unsubscribe=authSdk.onAuthStateChanged(auth,user=>{if(active()&&user?.uid!==actor?.uid){actor=null;page.replaceChildren();page.hidden=true;say('लगइन परिवर्तन भयो। Dashboard बाट पुनः खोल्नुहोस्।')}});
   let grades=['1','2','3','4','5'];
   if(actor.role==='teacher'){
    actor.duties=(await readTeacherDashboardDuties({db,api,schoolId,uid,assertSession:check})).filter(d=>d.subjectId!=='attendance');check();
    grades=grades.filter(g=>actor.duties.some(d=>d.classId===g));
    if(!grades.length){say('यस खातामा कक्षा १–५ को मूल्याङ्कन जिम्मेवारी तोकिएको छैन। School Admin लाई विषय तोक्न भन्नुहोस्।');return}
   }
   const showReports=reports&&actor.role!=='teacher',[title,about]=showReports?REPORT_HEAD:ENTRY_HEAD;
   head.append(make('h2',title),make('p',about));
   if(!showReports)ensureClass(grades[0]); // read together with the school's details, not after them
   const [registry,profile]=await Promise.all([read('schools/'+schoolId),read('schools/'+schoolId+'/school_settings/profile').catch(()=>null)]);check();
   bindVerifiedModuleActivity(actor,()=>active()&&!!actor);
   useAssessmentSchool({root,auth,db,api,schoolId,actor,school:{...schoolProfileView(profile??{},registry?.name),code:registry?.iemisCode||schoolId},check,verify,ensureClass,classes,grades,say});schoolReady();
   if(showReports)await openReports();else await openEntry(grades);
   check();page.hidden=false;say('');
  }catch(e){if(active()){page.hidden=true;say('मूल्याङ्कन खोल्न सकिएन। Dashboard बाट लगइन गरी फेरि खोल्नुहोस्: '+neError(e))}}
 }
 const beforeUnload=e=>{if(page.querySelector('[data-cdc-grid-editor]')){e.preventDefault();e.returnValue=''}};
 addEventListener('beforeunload',beforeUnload);
 void start();
 const dispose=()=>{if(disposed)return;disposed=true;unsubscribe?.();removeEventListener('beforeunload',beforeUnload);box.remove();useAssessmentSchool(null)};
 dispose.mayLeave=()=>disposed||mayLeaveAssessment();
 return dispose;
}
