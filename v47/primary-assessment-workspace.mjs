// Classes 1–5 CDC reports for one student or a whole class at once: view, print, Word and Excel.
// Marks are entered on V46's own page (v46-assessment-page.mjs); nothing here writes a record.
import {connectSchoolFirebase,enforceSchoolIdle,bindVerifiedModuleActivity} from './school-firebase-client.mjs';
import {validateSchoolId} from './school-paths.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
import {assessmentThemeReference} from './primary-assessment-reference.mjs';
import {readLocalAssessmentSource} from './primary-assessment-local-source.mjs';
import {readSchoolSubjectCatalog} from './subject-catalog-view.mjs';
import {loadCompleteClassRoster} from './complete-class-roster.mjs';
import {buildAssessmentWorksheet,primarySubjectKey} from './primary-assessment-teacher-worksheet.mjs';
import {upperAnnualSubjects,lowerAnnualSubjects,summarizeAnnualAttendance,annualLegacyClassNames} from './primary-assessment-annual-review.mjs';
import {schoolProfileView} from './school-settings-profile.mjs';
import {nepalGregorianDate} from './nepal-date.mjs';
import {neError} from './nepali-feedback.mjs';
import {openPrintable} from './print-preview.mjs';
import {formOfficeFile,formPagesFromHtml,downloadBlob} from './office-form-export.mjs';
import {createAssessmentRecordStore,indexSubjectRecords} from './primary-assessment-records.mjs';
import {FORM_CSS,assessmentForm,subjectSummaryPage,annualProgressPage,printableHtml,themeLabel,themeResult,isIndicatorModel,neDigits} from './primary-assessment-cdc-form.mjs';

const LARGE_READ=3000,LOCAL='hamrodhunibeshi';
const MARKUP=`<div class="top"><h2>सबै विद्यार्थीको प्रतिवेदन</h2><p class="who"></p></div>
<p class="msg" role="status" aria-live="polite">खुल्दैछ…</p>
<div class="body" hidden>
<div class="pick"><label>कक्षा<select data-f="grade"></select></label><label>विषय<select data-f="subject"></select></label></div>
<div><div class="pick"><label>प्रतिवेदन<select data-f="kind"></select></label><label>विद्यार्थी<select data-f="who"></select></label><label data-only="form">विषयक्षेत्र / थिम<select data-f="rtheme"></select></label><label data-only="annual">विद्यालय सञ्चालन भएको दिन (ऐच्छिक)<input data-f="days" inputmode="numeric" maxlength="3"></label></div>
<label class="tick" data-only="annual"><input type="checkbox" data-f="attendance" checked> हाजिरी पनि राख्ने</label>
<div class="acts"><button type="button" class="main" data-a="view">हेर्नुहोस्</button><button type="button" data-a="print">प्रिन्ट / PDF</button><button type="button" data-a="docx">Word</button><button type="button" data-a="xlsx">Excel</button></div>
<div class="paper" tabindex="0" aria-label="प्रतिवेदन"></div></div>
</div>`;
export const WORKSPACE_CSS=`.cw{display:block;box-sizing:border-box;color:#193550;font:15px system-ui,"Noto Sans Devanagari",sans-serif;min-width:0}.cw *{box-sizing:border-box}.cw [hidden]{display:none!important}
.cw .top h2{font-size:18px;margin:0;color:#17466e}.cw .who{margin:2px 0 8px;font-size:13px;color:#53677e}.cw .msg{margin:6px 0;padding:8px 11px;border-radius:8px;background:#eef4fa;font-size:14px}.cw .msg:empty{display:none}.cw .msg.ok{background:#e6f6ec;color:#14532d}.cw .msg.bad{background:#fdecec;color:#8a1c1c}
.cw .pick{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;margin:10px 0}.cw label{display:flex;flex-direction:column;gap:5px;font-size:13px;font-weight:600;color:#53677e;min-width:0}.cw :is(select,input:not([type=checkbox])){width:100%;min-width:0;min-height:44px;padding:8px 10px;border:1px solid #c9d6e4;border-radius:8px;background:#fff;color:#193550;font:16px system-ui,"Noto Sans Devanagari",sans-serif}.cw .tick{flex-direction:row;align-items:center;margin:4px 0 10px}.cw .tick input{width:20px;height:20px}
.cw button{min-height:44px;padding:8px 14px;border:1px solid #c9d6e4;border-radius:8px;background:#fff;color:#17466e;font:600 14px system-ui,"Noto Sans Devanagari",sans-serif;cursor:pointer}.cw button.main{background:#1769d2;border-color:#1769d2;color:#fff}.cw button:disabled{opacity:.5;cursor:not-allowed}.cw :is(button,select,input):focus-visible{outline:3px solid #8ab6ee;outline-offset:1px}
.cw .acts{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}.cw .paper{overflow-x:auto;max-width:100%}.cw .paper .form-page{border:1px solid #c9d6e4;padding:18px;margin:0 0 14px;min-width:980px}.cw .paper .form-page[data-orientation=portrait]{min-width:720px;max-width:820px}
${FORM_CSS.replaceAll('.form-page','.cw .form-page')}
@media(max-width:560px){.cw .pick{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.cw .acts button{flex:1 1 40%}}`;

export function mountPrimaryAssessmentWorkspace({host,connection=null,schoolId,expectedRole=null,isCurrent=()=>true}){
 const box=host.ownerDocument.createElement('section');box.className='cw';box.id='cdcWorkspace';box.innerHTML=MARKUP;host.append(box);
 const f=name=>box.querySelector('[data-f="'+name+'"]'),q=s=>box.querySelector(s);
 let disposed=false,actor=null,auth=null,db=null,api=null,authSdk=null,unsubscribe=null,catalogue=null,school=null,store=null;
 let work=null,busy=false,loadNo=0,report=null;
 const classes=new Map();
 const active=()=>!disposed&&isCurrent();
 const check=()=>{if(!active()||!actor||auth?.currentUser?.uid!==actor.uid)throw Error('School session changed')};
 const say=(text,kind='')=>{const m=q('.msg');m.textContent=text;m.className='msg'+(kind?' '+kind:'')};
 const read=async path=>{const s=await api.getDocFromServer(api.doc(db,...path.split('/')));return s.exists()?s.data():null};
 const verify=async()=>{check();const m=await verifySchoolSession({schoolId,uid:actor.uid,readDocument:read});check();if(m.role!==actor.role)throw Error('School membership changed')};
 const options=(select,list,value)=>{select.replaceChildren(...list.map(([v,t])=>new Option(t,v)));if(value!==undefined&&list.some(([v])=>v===value))select.value=value};

 // One class is read once: its students and its registered CDC subjects.
 async function loadClass(grade){
  if(classes.has(grade))return classes.get(grade);
  const [roster,subjects]=await Promise.all([
   loadCompleteClassRoster({db,api:{...api,getDocs:api.getDocsFromServer},actor,schoolId,classId:grade,activeOnly:true,allowEmpty:true}),
   readSchoolSubjectCatalog({db,api,actor,schoolId,schoolClass:grade,assertCurrent:check})]);check();
  const students=roster.students.map(s=>({id:s.id,schoolId,class:grade,section:s.section,active:true,name:String(s.nameEnglish||s.name||s.id),roll:s.rollNo===undefined||s.rollNo===null?'':String(s.rollNo)}))
   .sort((a,b)=>(Number(a.roll)||1e9)-(Number(b.roll)||1e9)||a.name.localeCompare(b.name));
  const list=subjects.filter(s=>s.active===true).map(s=>({id:s.id,name:s.name,key:primarySubjectKey(s.name)})).filter(s=>s.key&&(s.key===LOCAL||hasReference(grade,s.key)));
  const data={grade,students,roster,subjects:list,knownIds:new Set(subjects.map(s=>s.id)),models:new Map()};
  classes.set(grade,data);return data;
 }
 function hasReference(grade,key){try{return assessmentThemeReference({catalogue,grade,subject:key}).rows.length>0}catch{return false}}
 async function modelOf(data,subject){
  if(data.models.has(subject.id))return data.models.get(subject.id);
  let ref=null;
  if(subject.key!==LOCAL)ref=assessmentThemeReference({catalogue,grade:data.grade,subject:subject.key});
  else if(actor.role==='school_admin')ref=await readLocalAssessmentSource({db,api,actor,schoolId,grade:data.grade,subjectId:subject.id,assertCurrent:check});
  check();
  const model=ref?.rows?.length?buildAssessmentWorksheet({schoolId,grade:data.grade,subjectId:subject.id,subjectName:subject.name,key:subject.key,roster:data.roster,ref}):null;
  if(model||subject.key!==LOCAL)data.models.set(subject.id,model);
  return model;
 }
 const collectionsFor=model=>[isIndicatorModel(model)?'cdc_serofero_indicators':'cdc_observations'];

 // ── Loading the chosen subject and theme ─────────────────────────────────
 async function chooseGrade(){
  const no=++loadNo;say('कक्षा खुल्दैछ…');work=null;clearReport();
  try{
   const data=await loadClass(f('grade').value);if(no!==loadNo)return;
   const list=data.subjects;
   options(f('subject'),list.map(s=>[s.id,s.name]));
   const people=data.students.map(s=>[s.id,(s.roll?neDigits(s.roll)+'. ':'')+s.name]);
   options(f('who'),[['','सबै विद्यार्थी'],...people]);
   if(!data.students.length){say('यस कक्षामा सक्रिय विद्यार्थी छैनन्।','bad');return}
   if(!list.length){say('यस कक्षामा CDC मूल्याङ्कनका विषय दर्ता छैनन्। Subject Manager मा विषय थप्नुहोस्।','bad');return}
   await chooseSubject();
  }catch(e){if(active()&&no===loadNo)say('कक्षा खोल्न सकिएन: '+neError(e),'bad')}
 }
 async function chooseSubject(){
  const no=++loadNo;work=null;clearReport();options(f('rtheme'),[]);say('विषय खुल्दैछ…');
  try{
   const data=classes.get(f('grade').value),subject=data?.subjects.find(s=>s.id===f('subject').value);if(!subject)return;
   const model=await modelOf(data,subject);if(no!==loadNo)return;
   if(!model){say(actor.role==='school_admin'?'यस स्थानीय विषयको पाठ्यक्रम राखिएको छैन। तलको "स्थानीय पाठ्यक्रम" मा राख्नुहोस्।':'यस स्थानीय विषयको पाठ्यक्रम विद्यालयले राखेको छैन।','bad');return}
   work={data,model};
   const themes=model.themes.map((_,i)=>[String(i),neDigits(i+1)+'. '+themeLabel(model,i)]);
   options(f('rtheme'),[['','सबै विषयक्षेत्र'],...themes]);
   say('');
  }catch(e){if(active()&&no===loadNo)say('विषय खोल्न सकिएन: '+neError(e),'bad')}
 }
 // ── Reports ──────────────────────────────────────────────────────────────
 const confirmLarge=what=>n=>n<LARGE_READ||confirm(what+' मा '+neDigits(n)+' वटा अभिलेख पढ्नुपर्छ। दिनको निःशुल्क सीमा ५०,००० हो। अगाडि बढ्ने?');
 async function subjectPages(kind,students,theme){
  const {model,data}=work,one=students.length===1&&f('who').value?students[0].id:null;
  const scope={className:data.grade,subjectId:model.subjectId,...(theme===null?{}:{unit:model.themes[theme].theme}),...(one?{studentId:one}:{})};
  const records=await store.read(collectionsFor(model),scope,{confirmRead:one||theme!==null?null:confirmLarge('सबै विद्यार्थीको प्रतिवेदन')});check();
  if(!records)return null;
  const index=indexSubjectRecords(model,records,data.knownIds);
  const cellOf=(student,t)=>(i,s)=>index.cell(student.id,t,i,s);
  if(kind==='summary')return students.map(student=>subjectSummaryPage({school,model,student,cellOf:t=>cellOf(student,t)}));
  const themes=theme===null?model.themes.map((_,t)=>t):[theme];
  return students.flatMap(student=>themes.map(t=>assessmentForm({school,model,themeIndex:t,student,cell:cellOf(student,t)})));
 }
 async function annualPages(students){
  const data=classes.get(f('grade').value),grade=data.grade,lower=Number(grade)<=3,one=f('who').value||null;
  const daysText=f('days').value.trim(),days=daysText?Number(daysText.replace(/[०-९]/g,d=>'०१२३४५६७८९'.indexOf(d))):null;
  if(days!==null&&(!Number.isInteger(days)||days<1||days>366))throw Object.assign(Error('days'),{ne:'सञ्चालन भएको दिन १ देखि ३६६ सम्मको अङ्कमा लेख्नुहोस्।'});
  const names=['cdc_observations',...(lower?['cdc_serofero_indicators']:[])];
  const records=await store.read(names,one?{studentId:one}:{className:grade},{confirmRead:one?null:confirmLarge('सबै विद्यार्थीको वार्षिक प्रतिवेदन')});check();
  if(!records)return null;
  const attendance=f('attendance').checked?await readAttendance(grade,one):null;if(attendance===undefined)return null;
  const lines=[];
  for(const [key,label,hours] of lower?lowerAnnualSubjects:upperAnnualSubjects){
   const matches=data.subjects.filter(s=>s.key===key);
   if(matches.length!==1){lines.push({label,hours,note:matches.length?'विषय दर्ता अस्पष्ट':'विषय दर्ता बाँकी'});continue}
   const model=await modelOf(data,matches[0]);
   lines.push(model?{label,hours,model,index:indexSubjectRecords(model,records,data.knownIds)}:{label,hours,note:'स्थानीय पाठ्यक्रम बाँकी'});
  }
  const asOf=nepalGregorianDate();
  return students.map(student=>{
   const rows=lines.map(({label,hours,note,model,index})=>{
    if(!model)return {label,hours,note,sum:0,count:0,expected:0};
    const total=model.themes.reduce((a,_,t)=>{const r=themeResult(model,t,(i,s)=>index.cell(student.id,t,i,s));return {sum:a.sum+r.sum,count:a.count+r.count,expected:a.expected+r.expected}},{sum:0,count:0,expected:0});
    return {label,hours,note:'',...total};
   });
   let present=null;
   if(attendance){const a=summarizeAnnualAttendance({schoolId,grade,studentId:student.id,docs:attendance.docs.get(student.id)??[],legacyDocs:attendance.legacy,section:String(student.section??''),asOf});present=a.recorded?a:null}
   return annualProgressPage({school,grade,student,rows,attendance:present,operatingDays:days});
  });
 }
 async function readAttendance(grade,studentId){
  const ref=api.collection(db,'schools',schoolId,'attendance');
  const own=api.query(ref,studentId?api.where('studentId','==',studentId):api.where('class','==',grade)),legacy=api.query(ref,api.where('className','in',annualLegacyClassNames(grade)));
  if(!studentId){
   const n=(await api.getCountFromServer(own)).data().count;check();
   if(!confirmLarge('सबै विद्यार्थीको हाजिरी')(n))return undefined;
  }
  const [a,b]=await Promise.all([api.getDocsFromServer(own),api.getDocsFromServer(legacy)]);check();
  const docs=new Map();for(const d of a.docs){const id=d.data().studentId;docs.set(id,[...(docs.get(id)??[]),d])}
  return {docs,legacy:b.docs};
 }
 const reportKey=()=>JSON.stringify(['grade','subject','kind','who','rtheme','days'].map(n=>f(n).value).concat(f('attendance').checked));
 async function makeReport(){
  const key=reportKey();if(report?.key===key)return report;
  const data=classes.get(f('grade').value),kind=f('kind').value,who=f('who').value;
  if(!data||kind!=='annual'&&!work)return null;
  const students=who?data.students.filter(s=>s.id===who):data.students;if(!students.length)return null;
  say('प्रतिवेदन बन्दैछ…');await verify();
  const pages=kind==='annual'?await annualPages(students):await subjectPages(kind,students,kind==='form'&&f('rtheme').value!==''?Number(f('rtheme').value):null);check();
  if(!pages){say('रोकियो। एक विद्यार्थी वा एउटा विषयक्षेत्र छानेर हेर्न सकिन्छ।');return null}
  if(key!==reportKey())return null;
  const names={form:'CDC फाराम',summary:'विषयगत सारांश',annual:'वार्षिक प्रगति'},file={form:'CDC-Form',summary:'CDC-Subject-Summary',annual:'CDC-Annual-Progress'}[kind]+'-Class-'+data.grade+'-2083';
  report={key,pages,title:names[kind]+' — कक्षा '+neDigits(data.grade),file};
  say(neDigits(students.length)+' विद्यार्थी · '+neDigits(pages.length)+' पाना','ok');
  return report;
 }
 async function output(kind){
  if(busy)return;busy=true;for(const b of q('.acts').children)b.disabled=true;
  try{
   const r=await makeReport();if(!r)return;
   if(kind==='view'||!q('.paper').childElementCount||q('.paper').dataset.key!==r.key){q('.paper').innerHTML=r.pages.join('');q('.paper').dataset.key=r.key}
   if(kind==='print')openPrintable(printableHtml(r.pages,r.title),r.title);
   else if(kind!=='view')downloadBlob(formOfficeFile(formPagesFromHtml(printableHtml(r.pages,r.title)),kind),r.file+'.'+kind);
  }catch(e){if(active())say(e.ne??'प्रतिवेदन तयार भएन: '+neError(e),'bad')}
  finally{busy=false;if(!disposed){for(const b of q('.acts').children)b.disabled=false}}
 }
 function clearReport(){report=null;q('.paper').replaceChildren();delete q('.paper').dataset.key}

 // ── Page behaviour ───────────────────────────────────────────────────────
 function showKind(){
  const kind=f('kind').value;
  for(const e of box.querySelectorAll('[data-only]'))e.hidden=e.dataset.only!==kind;
  f('subject').closest('label').hidden=kind==='annual';
 }
 box.addEventListener('change',e=>{
  const n=e.target.dataset.f;
  if(n==='grade')void chooseGrade();
  else if(n==='subject')void chooseSubject();
  else{clearReport();say('');if(n==='kind')showKind()}
 });
 box.addEventListener('click',e=>{const a=e.target.closest('button:enabled')?.dataset.a;if(a)void output(a)});

 async function start(){
  try{
   validateSchoolId(schoolId??'');
   const connected=connection??await connectSchoolFirebase();if(!active())return;({auth,authSdk,db,api}=connected);
   if(!await enforceSchoolIdle(auth,authSdk)||!active())throw Error('Login required');
   const uid=auth.currentUser?.uid;if(!uid)throw Error('Login required');
   const reference=fetch('./primary-assessment-reference-2083.json').then(r=>{if(!r.ok)throw Error('Reference file unavailable');return r.json()});
   reference.catch(()=>{});
   const session=await verifySchoolSession({schoolId,uid,readDocument:read});
   if(!active()||auth.currentUser?.uid!==uid||expectedRole&&session.role!==expectedRole)throw Error('Login changed');
   if(!['school_admin','viewer'].includes(session.role))throw Error('Report access required');
   actor={...session,active:true};
   unsubscribe=authSdk.onAuthStateChanged(auth,user=>{if(active()&&user?.uid!==actor?.uid){actor=null;q('.body').hidden=true;say('लगइन परिवर्तन भयो। Dashboard बाट पुनः खोल्नुहोस्।','bad')}});
   const [registry,profile]=await Promise.all([read('schools/'+schoolId),read('schools/'+schoolId+'/school_settings/profile').catch(()=>null)]);check();
   school={...schoolProfileView(profile??{},registry?.name),code:registry?.iemisCode||schoolId};
   catalogue=await reference;check();
   store=createAssessmentRecordStore({db,api,schoolId,check});
   bindVerifiedModuleActivity(actor,()=>active()&&!!actor);
   q('.who').textContent=(school.nameNepali||school.nameEnglish)+' · शैक्षिक सत्र २०८३';
   options(f('grade'),['1','2','3','4','5'].map(g=>[g,neDigits(g)]));
   options(f('kind'),[['form','CDC मूल्याङ्कन फाराम'],['summary','विषयगत सारांश'],['annual','वार्षिक प्रगति प्रतिवेदन']]);
   showKind();
   q('.body').hidden=false;await chooseGrade();
  }catch(e){if(active()){q('.body').hidden=true;say('मूल्याङ्कन खोल्न सकिएन। Dashboard बाट लगइन गरी फेरि खोल्नुहोस्: '+neError(e),'bad')}}
 }
 void start();
 const dispose=()=>{if(disposed)return;disposed=true;unsubscribe?.();box.remove()};
 return dispose;
}
