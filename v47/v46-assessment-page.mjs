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
@media(max-width:700px){.v46 .fields{grid-template-columns:minmax(0,1fr)!important}.v46 .toolbar{flex-direction:column;gap:8px}.v46 .toolbar :is(input,select){width:100%;font-size:16px;min-height:46px}.v46 .toolbar button{width:100%;min-height:46px}.v46 .panel{padding:14px}.v46 .tablewrap table{min-width:680px}.v46 .tablewrap{border-radius:12px}.v46 .toolbar>*,.v46 :is(input,select,textarea,button){max-width:100%}.v46 .panel .fields>label{flex-wrap:wrap}}`;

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
