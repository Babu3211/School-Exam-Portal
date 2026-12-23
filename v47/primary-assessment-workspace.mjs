// Classes 1–5 CDC assessment: choose class, subject and theme, then mark the whole class,
// mark one student on the subject's own CDC form, or view and print reports for one or all.
import {connectSchoolFirebase,enforceSchoolIdle,bindVerifiedModuleActivity} from './school-firebase-client.mjs';
import {validateSchoolId} from './school-paths.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
import {assessmentThemeReference} from './primary-assessment-reference.mjs';
import {readLocalAssessmentSource} from './primary-assessment-local-source.mjs';
import {readSchoolSubjectCatalog} from './subject-catalog-view.mjs';
import {readTeacherDashboardDuties} from './teacher-dashboard-duties.mjs';
import {loadCompleteClassRoster} from './complete-class-roster.mjs';
import {buildAssessmentWorksheet,primarySubjectKey} from './primary-assessment-teacher-worksheet.mjs';
import {saveCanonicalCdcAssessment} from './primary-assessment-canonical-save.mjs';
import {todayAssessmentDate2083,validAssessmentDate2083} from './assessment-date-2083.mjs';
import {upperAnnualSubjects,lowerAnnualSubjects,summarizeAnnualAttendance,annualLegacyClassNames} from './primary-assessment-annual-review.mjs';
import {schoolProfileView} from './school-settings-profile.mjs';
import {nepalGregorianDate} from './nepal-date.mjs';
import {neError} from './nepali-feedback.mjs';
import {openPrintable} from './print-preview.mjs';
import {formOfficeFile,formPagesFromHtml,downloadBlob} from './office-form-export.mjs';
import {createAssessmentRecordStore,indexSubjectRecords,assessmentRecord,savedRecord} from './primary-assessment-records.mjs';
import {STAGES,FORM_CSS,assessmentForm,subjectSummaryPage,annualProgressPage,printableHtml,themeSlots,themeLabel,themeResult,outcomeText,cellScore,noteColumn,isIndicatorModel,neDigits} from './primary-assessment-cdc-form.mjs';

const LARGE_READ=3000,SAVE_AT_ONCE=4,LOCAL='hamrodhunibeshi';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const STAGE_NAME={regular:'नियमित मूल्याङ्कन',support:'थप सहायतापछि'};
const MARKUP=`<div class="top"><h2>कक्षा १–५ मूल्याङ्कन (CDC)</h2><p class="who"></p></div>
<p class="msg" role="status" aria-live="polite">खुल्दैछ…</p>
<div class="body" hidden>
<div class="pick"><label>कक्षा<select data-f="grade"></select></label><label>विषय<select data-f="subject"></select></label><label data-only="entry">विषयक्षेत्र / थिम<select data-f="theme"></select></label></div>
<div class="tabs" role="tablist"><button type="button" role="tab" data-tab="class">सबै विद्यार्थी</button><button type="button" role="tab" data-tab="student">एक विद्यार्थी</button><button type="button" role="tab" data-tab="report">प्रतिवेदन</button></div>
<div data-pane="class"><div class="pick"><label>चरण<select data-f="stage"><option value="regular">नियमित मूल्याङ्कन</option><option value="support">थप सहायतापछि</option></select></label><label>मिति (वि.सं.)<input data-f="date" inputmode="numeric" maxlength="10" placeholder="2083-01-01"></label></div>
<div class="step"><button type="button" data-a="prev" aria-label="अघिल्लो उपलब्धि">◀</button><select data-f="outcome" aria-label="सिकाइ उपलब्धि"></select><button type="button" data-a="next" aria-label="अर्को उपलब्धि">▶</button></div>
<div class="about"></div><div class="fill"></div><ul class="people"></ul></div>
<div data-pane="student"><div class="pick"><label>विद्यार्थी<select data-f="student"></select></label><label>मिति (वि.सं.)<input data-f="date2" inputmode="numeric" maxlength="10" placeholder="2083-01-01"></label></div><div class="sheet"></div></div>
<div class="savebar"><button type="button" class="main" data-a="save" disabled>Save</button><button type="button" data-a="undo" hidden>फेरबदल हटाउनुहोस्</button><span class="count"></span></div>
<div data-pane="report"><div class="pick"><label>प्रतिवेदन<select data-f="kind"></select></label><label>विद्यार्थी<select data-f="who"></select></label><label data-only="form">विषयक्षेत्र / थिम<select data-f="rtheme"></select></label><label data-only="annual">विद्यालय सञ्चालन भएको दिन (ऐच्छिक)<input data-f="days" inputmode="numeric" maxlength="3"></label></div>
<label class="tick" data-only="annual"><input type="checkbox" data-f="attendance" checked> हाजिरी पनि राख्ने</label>
<div class="acts"><button type="button" class="main" data-a="view">हेर्नुहोस्</button><button type="button" data-a="print">प्रिन्ट / PDF</button><button type="button" data-a="docx">Word</button><button type="button" data-a="xlsx">Excel</button></div>
<div class="paper" tabindex="0" aria-label="प्रतिवेदन"></div></div>
</div>`;
export const WORKSPACE_CSS=`.cw{display:block;box-sizing:border-box;color:#193550;font:15px system-ui,"Noto Sans Devanagari",sans-serif;min-width:0}.cw *{box-sizing:border-box}.cw [hidden]{display:none!important}
.cw .top h2{font-size:18px;margin:0;color:#17466e}.cw .who{margin:2px 0 8px;font-size:13px;color:#53677e}.cw .msg{margin:6px 0;padding:8px 11px;border-radius:8px;background:#eef4fa;font-size:14px}.cw .msg:empty{display:none}.cw .msg.ok{background:#e6f6ec;color:#14532d}.cw .msg.bad{background:#fdecec;color:#8a1c1c}
.cw .pick{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;margin:10px 0}.cw label{display:flex;flex-direction:column;gap:5px;font-size:13px;font-weight:600;color:#53677e;min-width:0}.cw :is(select,input:not([type=checkbox])){width:100%;min-width:0;min-height:44px;padding:8px 10px;border:1px solid #c9d6e4;border-radius:8px;background:#fff;color:#193550;font:16px system-ui,"Noto Sans Devanagari",sans-serif}.cw .tick{flex-direction:row;align-items:center;margin:4px 0 10px}.cw .tick input{width:20px;height:20px}
.cw button{min-height:44px;padding:8px 14px;border:1px solid #c9d6e4;border-radius:8px;background:#fff;color:#17466e;font:600 14px system-ui,"Noto Sans Devanagari",sans-serif;cursor:pointer}.cw button.main{background:#1769d2;border-color:#1769d2;color:#fff}.cw button:disabled{opacity:.5;cursor:not-allowed}.cw :is(button,select,input):focus-visible{outline:3px solid #8ab6ee;outline-offset:1px}
.cw .tabs{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:12px 0}.cw .tabs button[aria-selected=true]{background:#17466e;border-color:#17466e;color:#fff}.cw .tabs button{padding:8px 4px}
.cw .step{display:flex;gap:8px;margin:10px 0}.cw .step select{flex:1}.cw .about{font-size:14px;line-height:1.55;margin:4px 0 10px}.cw .about p{margin:3px 0}.cw .about .t{font-weight:700;font-size:16px;color:#193550}.cw .fill{display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:13px;color:#53677e;margin:8px 0}
.cw .people{list-style:none;margin:0;padding:0;border-top:1px solid #dce5f0}.cw .people li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px 12px;align-items:center;padding:9px 2px;border-bottom:1px solid #dce5f0}.cw .people li.changed,.cw .form-page.editing tbody.changed{background:#fff8e1}.cw .people .n{font-weight:600;overflow-wrap:anywhere}.cw .people small{display:block;font-weight:400;color:#53677e}
.cw .seg{display:inline-flex;gap:5px}.cw .seg button{min-width:44px;padding:6px 4px}.cw .seg button[aria-pressed=true]{background:#1769d2;border-color:#1769d2;color:#fff}.cw .seg button.no[aria-pressed=true]{background:#9a3412;border-color:#9a3412}.cw .four{display:grid;grid-template-columns:auto auto;gap:6px 14px}.cw .four>span{display:flex;align-items:center;gap:6px}
.cw .savebar{position:sticky;bottom:0;z-index:2;display:flex;flex-wrap:wrap;gap:8px;align-items:center;background:#fff;border-top:1px solid #dce5f0;padding:10px 0;margin-top:8px}.cw .savebar .main{min-width:170px}.cw .count{font-size:13px;color:#53677e}
.cw .acts{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}.cw .paper{overflow-x:auto;max-width:100%}.cw .paper .form-page{border:1px solid #c9d6e4;padding:18px;margin:0 0 14px;min-width:980px}.cw .paper .form-page[data-orientation=portrait]{min-width:720px;max-width:820px}
${FORM_CSS.replaceAll('.form-page','.cw .form-page')}
.cw .editing{font-size:13px}.cw .editing input{min-height:38px;padding:5px 6px;font-size:14px}.cw .editing .seg{gap:2px;flex-wrap:wrap;justify-content:center}.cw .editing td.mark{padding:4px 2px}.cw .editing .seg button{min-width:29px;min-height:36px;padding:3px}
@media(max-width:900px){.cw .editing table,.cw .editing :is(tbody,tr,td,tfoot){display:block;width:auto}.cw .editing :is(thead,colgroup){display:none}.cw .editing tbody.block{border:1px solid #c9d6e4;border-radius:10px;padding:8px 10px;margin:0 0 10px}.cw .editing tbody td{border:0;padding:4px 0}.cw .editing tbody tr{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:2px 12px;grid-auto-flow:dense}.cw .editing tbody td{grid-column:1/-1}.cw .editing tbody td.regular{grid-column:1}.cw .editing tbody td.support{grid-column:2}.cw .editing td.theme{font-size:12px;color:#53677e}.cw .editing td.theme.whole{display:none}.cw .editing td.outcome{font-weight:700;font-size:15px}.cw .editing td.serial{display:none}.cw .editing td.mid{text-align:left}.cw .editing td[data-l]::before{content:attr(data-l);display:block;font-size:12px;font-weight:600;color:#53677e;margin-bottom:3px}.cw .editing td.mark:not(.half)::before{content:none}.cw .editing td.half::before{content:attr(data-l)}.cw .editing .seg{justify-content:flex-start}.cw .editing .seg button{min-width:44px;min-height:44px}.cw .editing td.indicator{padding-top:10px;border-top:1px dashed #dce5f0}.cw .editing tfoot{border:1px solid #c9d6e4;border-radius:10px}.cw .editing tfoot tr{display:flex;justify-content:space-between;gap:10px;border-bottom:1px solid #dce5f0;padding:3px 8px}.cw .editing tfoot td{border:0}}
@media(max-width:560px){.cw .pick{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.cw .pick label:nth-child(3){grid-column:1/-1}.cw .people li.wide{grid-template-columns:minmax(0,1fr)}.cw .people .seg button{min-width:42px}.cw .acts button{flex:1 1 40%}}`;

export function mountPrimaryAssessmentWorkspace({host,connection=null,schoolId,expectedRole=null,isCurrent=()=>true,startWithReport=false}){
 const box=host.ownerDocument.createElement('section');box.className='cw';box.id='cdcWorkspace';box.innerHTML=MARKUP;host.append(box);
 const f=name=>box.querySelector('[data-f="'+name+'"]'),q=s=>box.querySelector(s);
 let disposed=false,actor=null,auth=null,db=null,api=null,authSdk=null,unsubscribe=null,catalogue=null,school=null,store=null;
 let tab='class',grades=[],work=null,shownTheme=null,busy=false,loadNo=0,report=null;
 const classes=new Map(),edits=new Map();
 const active=()=>!disposed&&isCurrent();
 const check=()=>{if(!active()||!actor||auth?.currentUser?.uid!==actor.uid)throw Error('School session changed')};
 const say=(text,kind='')=>{const m=q('.msg');m.textContent=text;m.className='msg'+(kind?' '+kind:'')};
 const read=async path=>{const s=await api.getDocFromServer(api.doc(db,...path.split('/')));return s.exists()?s.data():null};
 const verify=async()=>{check();const m=await verifySchoolSession({schoolId,uid:actor.uid,readDocument:read});check();if(m.role!==actor.role)throw Error('School membership changed')};
 const canEnter=()=>['school_admin','teacher'].includes(actor?.role);
 const canAnnual=()=>['school_admin','viewer'].includes(actor?.role);
 const options=(select,list,value)=>{select.replaceChildren(...list.map(([v,t])=>new Option(t,v)));if(value!==undefined&&list.some(([v])=>v===value))select.value=value};
 const today=()=>todayAssessmentDate2083()||'';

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
  else if(canEnter())ref=await readLocalAssessmentSource({db,api,actor,schoolId,grade:data.grade,subjectId:subject.id,assertCurrent:check});
  check();
  const model=ref?.rows?.length?buildAssessmentWorksheet({schoolId,grade:data.grade,subjectId:subject.id,subjectName:subject.name,key:subject.key,roster:data.roster,ref}):null;
  if(model||subject.key!==LOCAL)data.models.set(subject.id,model);
  return model;
 }
 const collectionsFor=model=>[isIndicatorModel(model)?'cdc_serofero_indicators':'cdc_observations'];
 const subjectChoices=data=>{const mine=actor.role==='teacher'?data.subjects.filter(s=>actor.duties.some(d=>d.classId===data.grade&&d.subjectId===s.id)):data.subjects;return mine};

 // ── Unsaved entries ──────────────────────────────────────────────────────
 const editKey=(studentId,themeIndex,i,stage)=>[studentId,themeIndex,i,stage].join('|');
 const base=(studentId,themeIndex,i,stage)=>work.index.cell(studentId,themeIndex,i,stage);
 const shown=(studentId,themeIndex,i,stage)=>edits.get(editKey(studentId,themeIndex,i,stage))??base(studentId,themeIndex,i,stage);
 const same=(a,b)=>JSON.stringify([a?.v,a?.date,a?.note??'',a?.method??'',a?.tools??[]])===JSON.stringify([b?.v,b?.date,b?.note??'',b?.method??'',b?.tools??[]]);
 function change(studentId,themeIndex,i,stage,patch){
  const k=editKey(studentId,themeIndex,i,stage),old=base(studentId,themeIndex,i,stage),now=shown(studentId,themeIndex,i,stage);
  const next={v:null,date:'',note:'',method:'',tools:['','','',''],...now,...patch,studentId,themeIndex,i,stage};
  if(!next.date)next.date=f('date').value.trim();
  const empty=!old&&(next.v===null||Array.isArray(next.v)&&next.v.every(v=>v===null))&&!next.note&&!next.method&&!next.tools.some(Boolean);
  if(empty||old&&same(next,old))edits.delete(k);else edits.set(k,next);
  countEdits();
 }
 function countEdits(){
  const n=edits.size;q('[data-a=save]').disabled=busy||!n;q('[data-a=undo]').hidden=!n;
  q('.count').textContent=n?neDigits(n)+' वटा अङ्कन सुरक्षित गर्न बाँकी':'';
 }
 function mark(studentId,themeIndex,i,stage,value,j){
  const now=shown(studentId,themeIndex,i,stage),old=base(studentId,themeIndex,i,stage),date=f('date').value.trim();
  if(j===undefined){
   if(now?.v===value){
    if(!edits.has(editKey(studentId,themeIndex,i,stage))||old)return false;
    change(studentId,themeIndex,i,stage,{v:null});return true;
   }
   // Going back to the saved mark also brings its saved date back.
   change(studentId,themeIndex,i,stage,old&&old.v===value?{v:value,date:old.date}:{v:value,date});
   return true;
  }
  const v=[...(now?.v??[null,null,null,null])];
  if(v[j]===value){if(old)return false;v[j]=null}else v[j]=value;
  change(studentId,themeIndex,i,stage,old&&JSON.stringify(v)===JSON.stringify(old.v)?{v,date:old.date}:{v,date:now&&edits.has(editKey(studentId,themeIndex,i,stage))?now.date:date});
  return true;
 }
 const mayLeave=()=>!edits.size||confirm('सुरक्षित नगरिएका '+neDigits(edits.size)+' वटा अङ्कन हराउनेछन्। अगाडि बढ्ने?');

 // ── Loading the chosen subject and theme ─────────────────────────────────
 async function chooseGrade(){
  const no=++loadNo;say('कक्षा खुल्दैछ…');work=null;edits.clear();report=null;
  try{
   const data=await loadClass(f('grade').value);if(no!==loadNo)return;
   const list=subjectChoices(data);
   options(f('subject'),list.map(s=>[s.id,s.name]));
   const people=data.students.map(s=>[s.id,(s.roll?neDigits(s.roll)+'. ':'')+s.name]);
   options(f('student'),people);options(f('who'),[['','सबै विद्यार्थी'],...people]);
   if(!data.students.length){say('यस कक्षामा सक्रिय विद्यार्थी छैनन्।','bad');q('.sheet').replaceChildren();clearEntry();return}
   if(!list.length){say('यस कक्षामा CDC मूल्याङ्कनका विषय दर्ता छैनन्। Subject Manager मा विषय थप्नुहोस्।','bad');clearEntry();return}
   await chooseSubject();
  }catch(e){if(active()&&no===loadNo)say('कक्षा खोल्न सकिएन: '+neError(e),'bad')}
 }
 function clearEntry(){q('.people').replaceChildren();q('.about').replaceChildren();q('.fill').replaceChildren();q('.sheet').replaceChildren();options(f('outcome'),[]);options(f('theme'),[]);options(f('rtheme'),[]);q('.paper').replaceChildren();countEdits()}
 async function chooseSubject(){
  const no=++loadNo;edits.clear();work=null;report=null;clearEntry();say('विषय खुल्दैछ…');
  try{
   const data=classes.get(f('grade').value),subject=data?.subjects.find(s=>s.id===f('subject').value);if(!subject)return;
   const model=await modelOf(data,subject);if(no!==loadNo)return;
   if(!model){say(actor.role==='school_admin'?'यस स्थानीय विषयको पाठ्यक्रम राखिएको छैन। तल "थप" भित्रको "स्थानीय पाठ्यक्रम" मा राख्नुहोस्।':'यस स्थानीय विषयको पाठ्यक्रम विद्यालयले राखेको छैन।','bad');return}
   work={data,subject,model,records:[],index:indexSubjectRecords(model,[],data.knownIds)};
   const themes=model.themes.map((_,i)=>[String(i),neDigits(i+1)+'. '+themeLabel(model,i)]);
   options(f('theme'),themes);options(f('rtheme'),[['','सबै विषयक्षेत्र'],...themes]);
   await chooseTheme();
  }catch(e){if(active()&&no===loadNo)say('विषय खोल्न सकिएन: '+neError(e),'bad')}
 }
 const themeIndex=()=>Number(f('theme').value);
 async function readTheme(t){
  const {model,data}=work,current=work;
  const records=await store.read(collectionsFor(model),{className:data.grade,subjectId:model.subjectId,unit:model.themes[t].theme});check();
  if(work===current)merge(records);
 }
 function merge(records){
  const have=new Set(work.records.map(r=>r.id));work.records.push(...records.filter(r=>!have.has(r.id)));
  work.index=indexSubjectRecords(work.model,work.records,work.data.knownIds);
 }
 async function chooseTheme(){
  if(!work)return;
  const no=++loadNo,t=themeIndex(),model=work.model;
  const keep=shownTheme===model.subjectId+t?f('outcome').value:undefined;shownTheme=model.subjectId+t;
  options(f('outcome'),themeSlots(model,t).map((_,i)=>{const o=outcomeText(model,t,i);return [String(i),neDigits(i+1)+'/'+neDigits(themeSlots(model,t).length)+' · '+(o.content?o.content+' — ':'')+o.text]}),keep);
  if(tab==='report'){say('');return}
  say('सुरक्षित अङ्कन पढ्दै…');
  try{await readTheme(t);if(no!==loadNo)return;say('');draw()}
  catch(e){if(active()&&no===loadNo)say('अङ्कन पढ्न सकिएन: '+neError(e),'bad')}
 }

 // ── Whole class, one learning outcome at a time ──────────────────────────
 const segHtml=(value,attrs)=>'<span class="seg">'+[4,3,2,1].map(n=>'<button type="button" '+attrs+' data-v="'+n+'" aria-pressed="'+(value===n)+'">'+(work.model.key==='english'?n:neDigits(n))+'</button>').join('')+'</span>';
 const yesNo=(value,attrs)=>'<span class="seg"><button type="button" '+attrs+' data-v="yes" aria-pressed="'+(value===true)+'" aria-label="सकेको" title="सकेको">✓</button><button type="button" class="no" '+attrs+' data-v="no" aria-pressed="'+(value===false)+'" aria-label="नसकेको" title="नसकेको">✗</button></span>';
 function draw(){if(!work)return;if(tab==='class')drawClass();else if(tab==='student')drawStudent();countEdits()}
 function drawClass(){
  const {model,data}=work,t=themeIndex(),i=Number(f('outcome').value),stage=f('stage').value,binary=isIndicatorModel(model),o=outcomeText(model,t,i),source=themeSlots(model,t)[i].sourceText??{};
  q('.about').innerHTML='<p class="t">'+esc((o.content?o.content+' — ':'')+o.text)+'</p>'+(binary?source.indicators.map((x,j)=>'<p>'+neDigits(j+1)+'. '+esc(x)+'</p>').join(''):(source.criteria??[]).map(([ne],j)=>'<p>('+neDigits(4-j)+') '+esc(ne)+'</p>').join(''))+(source.tool?'<p>साधन: '+esc(source.tool)+'</p>':'');
  q('.fill').innerHTML='<span>खाली सबैलाई:</span>'+(binary?'<button type="button" data-fill="yes">सबै सूचक ✓</button>':[4,3,2,1].map(n=>'<button type="button" data-fill="'+n+'">'+neDigits(n)+'</button>').join(''));
  q('.people').innerHTML=data.students.map(s=>rowHtml(s,t,i,stage,binary)).join('');
  q('[data-a=prev]').disabled=i===0&&t===0;q('[data-a=next]').disabled=i===themeSlots(model,t).length-1&&t===model.themes.length-1;
 }
 function rowHtml(s,t,i,stage,binary){
  const c=shown(s.id,t,i,stage),changed=edits.has(editKey(s.id,t,i,stage)),a='data-s="'+esc(s.id)+'" data-i="'+i+'" data-g="'+stage+'"';
  const other=stage==='support'?cellScore(shown(s.id,t,i,'regular')):null,score=cellScore(c);
  const small=[c?.date?neDigits(c.date):'',binary&&score!==null?'अङ्क '+neDigits(score):'',other!==null?'नियमित: '+neDigits(other):''].filter(Boolean).join(' · ');
  return '<li data-row="'+esc(s.id)+'" class="'+(binary?'wide ':'')+(changed?'changed':'')+'"><span class="n">'+esc((s.roll?neDigits(s.roll)+'. ':'')+s.name)+'<small>'+esc(small)+'</small></span>'+
   (binary?'<span class="four">'+[0,1,2,3].map(j=>'<span>'+neDigits(j+1)+' '+yesNo(c?.v?.[j]??null,a+' data-j="'+j+'"')+'</span>').join('')+'</span>':segHtml(c?.v??null,a))+'</li>';
 }

 // ── One student on the subject's CDC form ────────────────────────────────
 function drawStudent(){
  const {model,data}=work,t=themeIndex(),student=data.students.find(s=>s.id===f('student').value);if(!student)return;
  const note=noteColumn(model),field=note.method?'method':'note',cell=(i,s)=>shown(student.id,t,i,s);
  const attrs=(i,s)=>'data-s="'+esc(student.id)+'" data-i="'+i+'" data-g="'+s+'"';
  q('.sheet').innerHTML=assessmentForm({school,model,themeIndex:t,student,cell,edit:{
   mark:(i,s,j)=>j===undefined?segHtml(cell(i,s)?.v??null,attrs(i,s)):yesNo(cell(i,s)?.v?.[j]??null,attrs(i,s)+' data-j="'+j+'"'),
   date:(i,s)=>'<input data-e="date" '+attrs(i,s)+' maxlength="10" inputmode="numeric" aria-label="'+STAGE_NAME[s]+' मिति" value="'+esc(cell(i,s)?.date??'')+'">',
   note:i=>'<input data-e="'+field+'" data-i="'+i+'" data-s="'+esc(student.id)+'" maxlength="'+note.max+'" aria-label="'+esc(note.label)+'" value="'+esc(cell(i,'support')?.[field]||cell(i,'regular')?.[field]||'')+'">',
   tool:(i,j,used,printed)=>'<input data-e="tool" data-i="'+i+'" data-j="'+j+'" data-s="'+esc(student.id)+'" maxlength="200" aria-label="मूल्याङ्कनका साधन" placeholder="'+esc(printed)+'" value="'+esc(used)+'">'
  }});
  if(isIndicatorModel(model))for(const e of q('.sheet').querySelectorAll('tbody td.mark'))e.classList.add('half');
  [...q('.sheet').querySelectorAll('tbody.block')].forEach((b,i)=>b.classList.toggle('changed',STAGES.some(s=>edits.has(editKey(student.id,t,i,s)))));
 }
 // Redraw one outcome's live parts only, so typing elsewhere is not interrupted.
 function refreshStudentRow(i){
  const {model}=work,t=themeIndex(),id=f('student').value,block=q('.sheet').querySelectorAll('tbody.block')[i];if(!block)return;
  for(const b of block.querySelectorAll('button[data-v]')){
   const v=shown(id,t,i,b.dataset.g)?.v,now=b.dataset.j===undefined?v===Number(b.dataset.v):v?.[Number(b.dataset.j)]===(b.dataset.v==='yes');
   b.setAttribute('aria-pressed',String(now));
  }
  for(const d of block.querySelectorAll('input[data-e=date]'))d.value=shown(id,t,i,d.dataset.g)?.date??'';
  const scores=block.querySelectorAll('td.score');STAGES.forEach((s,k)=>{if(scores[k]){const n=cellScore(shown(id,t,i,s));scores[k].textContent=n===null?'':neDigits(n)}});
  block.classList.toggle('changed',STAGES.some(s=>edits.has(editKey(id,t,i,s))));
  const student=work.data.students.find(s=>s.id===id),fresh=document.createElement('div');
  fresh.innerHTML=assessmentForm({school,model,themeIndex:t,student,cell:(k,s)=>shown(id,t,k,s)});
  q('.sheet tfoot').replaceWith(fresh.querySelector('tfoot'));
 }
 function noteChanged(input){
  const t=themeIndex(),i=Number(input.dataset.i),id=input.dataset.s;
  // The note belongs to the mark that counts: after support when there is one.
  const stage=shown(id,t,i,'support')?.v?'support':'regular',now=shown(id,t,i,stage);
  if(input.dataset.e==='tool'){const tools=[...(now?.tools??['','','',''])];tools[Number(input.dataset.j)]=input.value.trim();change(id,t,i,stage,{tools})}
  else change(id,t,i,stage,{[input.dataset.e]:input.value.trim()});
  refreshStudentRow(i);
 }

 // ── Save ─────────────────────────────────────────────────────────────────
 function problems(){
  const list=[],{model,data}=work;
  for(const e of edits.values()){
   const s=data.students.find(x=>x.id===e.studentId),where=(s?.name??'')+' — '+themeLabel(model,e.themeIndex)+' '+neDigits(e.i+1);
   if(cellScore(e)===null)list.push({e,text:where+(isIndicatorModel(model)?': चारै सूचकमा ✓ वा ✗ लगाउनुहोस्':': अङ्क छान्नुहोस्')});
   else if(!validAssessmentDate2083(e.date))list.push({e,text:where+': मिति २०८३ सालको वर्ष-महिना-दिन (जस्तै 2083-09-08) मा लेख्नुहोस्'});
   else if([e.note,e.method,...e.tools].some(v=>/[\u0000-\u001f\u007f]/.test(v)))list.push({e,text:where+': कैफियतमा सामान्य अक्षर मात्र लेख्नुहोस्'});
  }
  return list;
 }
 async function save(){
  if(!work||busy||!edits.size)return;
  const bad=problems();if(bad.length){
   const e=bad[0].e;if(e.themeIndex===themeIndex()&&tab==='class'){f('outcome').value=String(e.i);f('stage').value=e.stage;drawClass()}
   say('सुरक्षित भएन। '+bad[0].text+(bad.length>1?' (अरू '+neDigits(bad.length-1)+' ठाउँमा पनि)':'')+'।','bad');return;
  }
  busy=true;countEdits();say('सुरक्षित हुँदैछ…');
  const {model,data}=work,groups=new Map();
  for(const e of edits.values())groups.set(e.studentId,[...(groups.get(e.studentId)??[]),e]);
  const queue=[...groups];let saved=0,failure=null;
  const worker=async()=>{
   for(let next=queue.shift();next;next=queue.shift()){
    const [studentId,list]=next,student=data.students.find(s=>s.id===studentId);
    try{
     check();
     for(const e of list){
      const record=assessmentRecord({model,themeIndex:e.themeIndex,slotIndex:e.i,stage:e.stage,value:e.v,date:e.date,note:e.note,method:e.method,tools:e.tools,revision:work.index.count(studentId,e.themeIndex,e.i,e.stage)});
      const result=await saveCanonicalCdcAssessment({db,api,auth,actor,model,student,records:[record],assertCurrent:check});
      const doc=savedRecord({model,student,record,id:result.saved[0].id});
      store.add([doc]);work.records.push(doc);edits.delete(editKey(studentId,e.themeIndex,e.i,e.stage));saved++;
      if(saved%10===0)q('.count').textContent=neDigits(saved)+' सुरक्षित भयो, '+neDigits(edits.size)+' बाँकी';
     }
    }catch(error){failure=error}
   }
  };
  try{await verify();await Promise.all(Array.from({length:SAVE_AT_ONCE},worker))}catch(error){failure=error}
  busy=false;if(!active())return;
  if(work){work.records=[...new Map(work.records.map(r=>[r.id,r])).values()];work.index=indexSubjectRecords(model,work.records,data.knownIds)}
  report=null;draw();countEdits();
  if(failure)say(neDigits(saved)+' वटा सुरक्षित भयो, '+neDigits(edits.size)+' वटा भएन: '+neError(failure)+' फेरि Save थिच्नुहोस्।','bad');
  else say(neDigits(saved)+' वटा अङ्कन सुरक्षित भयो।','ok');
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
  say(neDigits(students.length)+' विद्यार्थी · '+neDigits(pages.length)+' पाना'+(edits.size?' · सुरक्षित नगरिएका अङ्कन यसमा छैनन्':''),'ok');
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
  finally{busy=false;if(!disposed){for(const b of q('.acts').children)b.disabled=false;countEdits()}}
 }
 function clearReport(){report=null;q('.paper').replaceChildren();delete q('.paper').dataset.key}

 // ── Page behaviour ───────────────────────────────────────────────────────
 function showTab(name){
  tab=name;
  for(const b of box.querySelectorAll('[data-tab]'))b.setAttribute('aria-selected',String(b.dataset.tab===name));
  for(const p of box.querySelectorAll('[data-pane]'))p.hidden=p.dataset.pane!==name;
  q('.savebar').hidden=name==='report';
  const kind=f('kind').value;
  for(const e of box.querySelectorAll('[data-only]'))e.hidden=e.dataset.only==='entry'?name==='report':e.dataset.only!==kind;
  f('subject').closest('label').hidden=name==='report'&&kind==='annual';
 }
 const previous={};
 box.addEventListener('focusin',e=>{const n=e.target.dataset?.f;if(n==='grade'||n==='subject')previous[n]=e.target.value});
 box.addEventListener('change',e=>{
  const el=e.target,n=el.dataset.f;
  if(el.dataset.e==='date'){change(el.dataset.s,themeIndex(),Number(el.dataset.i),el.dataset.g,{date:el.value.trim().replace(/[०-९]/g,d=>'०१२३४५६७८९'.indexOf(d))});refreshStudentRow(Number(el.dataset.i));return}
  if(el.dataset.e){noteChanged(el);return}
  if(n==='grade'||n==='subject'){
   if(!mayLeave()){el.value=previous[n];return}
   previous[n]=el.value;clearReport();void(n==='grade'?chooseGrade():chooseSubject());
  }else if(n==='theme')void chooseTheme();
  else if(n==='outcome'||n==='stage')drawClass();
  else if(n==='student')drawStudent();
  else if(n==='date'||n==='date2'){const v=el.value.trim().replace(/[०-९]/g,d=>'०१२३४५६७८९'.indexOf(d));f('date').value=f('date2').value=v;say(validAssessmentDate2083(v)?'':'मिति २०८३ सालको वर्ष-महिना-दिन (जस्तै 2083-09-08) मा लेख्नुहोस्।',validAssessmentDate2083(v)?'':'bad')}
  else if(['kind','who','rtheme','days','attendance'].includes(n)){clearReport();say('');if(n==='kind')showTab('report')}
 });
 async function step(by){
  const {model}=work,t=themeIndex(),i=Number(f('outcome').value)+by;
  if(i>=0&&i<themeSlots(model,t).length){f('outcome').value=String(i);drawClass();return}
  const next=t+by;if(next<0||next>=model.themes.length)return;
  f('theme').value=String(next);const pending=chooseTheme();
  if(by<0)f('outcome').value=String(themeSlots(model,next).length-1);
  await pending;
 }
 box.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b||b.disabled)return;
  if(b.dataset.tab){if(b.dataset.tab!==tab){showTab(b.dataset.tab);say('');if(tab!=='report'&&work)void chooseTheme().catch(()=>{})}return}
  if(b.dataset.v!==undefined&&work&&!busy){
   const raw=b.dataset.v,value=raw==='yes'?true:raw==='no'?false:Number(raw),i=Number(b.dataset.i),t=themeIndex(),j=b.dataset.j===undefined?undefined:Number(b.dataset.j);
   if(!mark(b.dataset.s,t,i,b.dataset.g,value,j)){say('सुरक्षित अङ्क मेटिँदैन। फेर्न अर्को अङ्क छान्नुहोस्।');return}
   if(q('.msg').textContent)say('');
   if(tab==='class'){
    const li=b.closest('li'),spot=[...li.querySelectorAll('button')].indexOf(b),holder=document.createElement('ul');
    holder.innerHTML=rowHtml(work.data.students.find(s=>s.id===b.dataset.s),t,i,b.dataset.g,isIndicatorModel(work.model));
    const fresh=holder.firstElementChild;li.replaceWith(fresh);fresh.querySelectorAll('button')[spot]?.focus({preventScroll:true});
   }else refreshStudentRow(i);
   return;
  }
  if(b.dataset.fill&&work&&!busy){
   const t=themeIndex(),i=Number(f('outcome').value),stage=f('stage').value;
   for(const s of work.data.students){
    const c=shown(s.id,t,i,stage);
    if(b.dataset.fill==='yes'){if(!c)change(s.id,t,i,stage,{v:[true,true,true,true],date:f('date').value.trim()})}
    else if(!c?.v)change(s.id,t,i,stage,{v:Number(b.dataset.fill),date:f('date').value.trim()});
   }
   drawClass();return;
  }
  const a=b.dataset.a;
  if(a==='save')void save();
  else if(a==='undo'){if(!busy&&mayLeave()){edits.clear();say('');draw();countEdits()}}
  else if(a==='prev'&&work)void step(-1);
  else if(a==='next'&&work)void step(1);
  else if(['view','print','docx','xlsx'].includes(a))void output(a);
 });
 const beforeUnload=e=>{if(edits.size){e.preventDefault();e.returnValue=''}};
 addEventListener('beforeunload',beforeUnload);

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
   actor={...session,active:true,duties:[]};
   unsubscribe=authSdk.onAuthStateChanged(auth,user=>{if(active()&&user?.uid!==actor?.uid){actor=null;edits.clear();q('.body').hidden=true;say('लगइन परिवर्तन भयो। Dashboard बाट पुनः खोल्नुहोस्।','bad')}});
   grades=['1','2','3','4','5'];
   if(actor.role==='teacher'){
    actor.duties=(await readTeacherDashboardDuties({db,api,schoolId,uid,assertSession:check})).filter(d=>d.subjectId!=='attendance');check();
    grades=grades.filter(g=>actor.duties.some(d=>d.classId===g));
    if(!grades.length){say('यस खातामा कक्षा १–५ को मूल्याङ्कन जिम्मेवारी तोकिएको छैन। School Admin लाई विषय तोक्न भन्नुहोस्।','bad');return}
   }
   const [registry,profile]=await Promise.all([read('schools/'+schoolId),read('schools/'+schoolId+'/school_settings/profile').catch(()=>null)]);check();
   school={...schoolProfileView(profile??{},registry?.name),code:registry?.iemisCode||schoolId};
   catalogue=await reference;check();
   store=createAssessmentRecordStore({db,api,schoolId,check});
   bindVerifiedModuleActivity(actor,()=>active()&&!!actor);
   q('.who').textContent=(school.nameNepali||school.nameEnglish)+' · शैक्षिक सत्र २०८३';
   options(f('grade'),grades.map(g=>[g,neDigits(g)]));
   options(f('kind'),[['form','CDC मूल्याङ्कन फाराम'],['summary','विषयगत सारांश'],...(canAnnual()?[['annual','वार्षिक प्रगति प्रतिवेदन']]:[])]);
   f('date').value=f('date2').value=today();
   for(const name of ['class','student'])q('[data-tab='+name+']').hidden=!canEnter();
   if(!canEnter())q('.tabs').hidden=true;
   showTab(canEnter()&&!startWithReport?'class':'report');
   q('.body').hidden=false;await chooseGrade();
  }catch(e){if(active()){q('.body').hidden=true;say('मूल्याङ्कन खोल्न सकिएन। Dashboard बाट लगइन गरी फेरि खोल्नुहोस्: '+neError(e),'bad')}}
 }
 void start();
 const dispose=()=>{if(disposed)return;disposed=true;unsubscribe?.();removeEventListener('beforeunload',beforeUnload);edits.clear();box.remove()};
 dispose.mayLeave=()=>disposed||mayLeave();
 return dispose;
}
