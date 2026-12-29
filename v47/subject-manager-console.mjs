import {EXAM_YEAR} from './exam-choice.mjs';
// Subject Manager page: School Admin adds/edits/deletes subjects and per-exam settings.
// Firestore Rules are the authority (edit only before class marks are saved; deletes cascade).
import {connectSchoolFirebase,startVerifiedSchoolActivity,enforceSchoolIdle,bindVerifiedModuleActivity} from './school-firebase-client.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
import {schoolRouteHint,validateSchoolId} from './school-paths.mjs';
import {isUpperClass} from './class-scope.mjs';
import {upperSubjectButtons,streamButtons910} from './upper-subjects-panel.mjs';
import {optionalSubjectButton,hasOptionalChoices} from './optional-subjects-panel.mjs';
import {createSchoolSubject} from './subject-create-service.mjs';
import {missingFullMarks,missingFullMarksPanel} from './missing-full-marks-panel.mjs';
import {hasNepaliText} from './subject-english-name.mjs';
import {isEnglishSubjectName} from './subject-validation.mjs';
import {updateSchoolSubjectName} from './subject-name-edit.mjs';
import {electiveSlotForSubject} from './elective-roster-review.mjs';
import {neError} from './nepali-feedback.mjs';
import {MAIN_TERMS,EXTRA_TERMS,termLabel,isPrimaryClass,primaryAchievements,buildSettings,partTemplates,suggestFromOtherTerms,COPY_TERMS,firstTermCopies,newSubjectId,defaultSubjectMarks,renameKeepsOldMarks,deleteBatches,countsText,np,nepaliNamedSubjects} from './subject-manager-core.mjs';

// This page's own Nepali reasons are shown as they are; anything else is translated.
const said=e=>hasNepaliText(e?.message)?e.message:neError(e);
export function mountSubjectManager({root=document,connection=null,requestedSchool=null,search=location.search,isCurrent=()=>true}={}){
let disposed=false;const active=()=>!disposed&&isCurrent();
const $=id=>root.getElementById(id);
const status=t=>{$('status').textContent=t};
let auth,authSdk,db,api,schoolId,actor,busy=false,view=null,nepaliNames=[],rows=[];
// Inside Examinations the page shows one examination: its subjects and their full marks, class by class.
let term=null;const examOnly=[...MAIN_TERMS,...EXTRA_TERMS].find(([t])=>t===new URLSearchParams(search).get('examId'))?.[0]??null;
const el=(tag,props={},...kids)=>{const e=document.createElement(tag);for(const [k,v] of Object.entries(props)){if(k==='onclick')e.onclick=v;else if(k==='class')e.className=v;else if(v!==undefined)e.setAttribute(k,v)}for(const k of kids)e.append(k);return e};
const ref=(...p)=>api.doc(db,'schools',schoolId,...p);
const col=c=>api.collection(db,'schools',schoolId,c);
async function maybeGet(r){try{const s=await api.getDocFromServer(r);return s.exists()?s:null}catch(e){if(e?.code==='permission-denied')return null;throw e}}
async function guard(){
 if(!await enforceSchoolIdle(auth,authSdk))throw Error('Session expired');
 const s=await verifySchoolSession({schoolId,uid:auth.currentUser?.uid,readDocument:async p=>{const d=await api.getDocFromServer(api.doc(db,...p.split('/')));return d.exists()?d.data():null}});
 if(s.role!=='school_admin')throw Error('School Admin required');
}
// The class menu is locked too: a change made while busy was ignored, leaving another class's subjects under the new class name.
function lock(v){busy=v;for(const b of root.querySelectorAll('button,#cls'))b.disabled=v}
async function run(label,fn){if(busy)return;lock(true);status(label+'…');try{await guard();await fn();}catch(e){status('रोकियो: '+said(e))}finally{lock(false)}}

async function load(){
 const cls=$('cls').value,missing=examOnly?null:findMissing().catch(()=>null);
 const [subs,sets]=await Promise.all([
  api.getDocs(api.query(col('subjects'),api.where('class','==',cls))),
  api.getDocs(api.query(col('mark_settings'),api.where('classId','==',cls)))
 ]);
 const subjects=subs.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>String(a.name).localeCompare(String(b.name)));
 const settings=sets.docs.map(d=>({id:d.id,...d.data()})).filter(s=>typeof s.subjectId==='string'&&s.examId);
 const locked=new Map();
 await Promise.all(settings.map(async s=>{
  const [save,draft]=await Promise.all([maybeGet(ref('spark_reviewed_class_saves',s.id)),maybeGet(ref('class_mark_drafts',s.id))]);
  locked.set(s.id,!!(save||draft));
 }));
 view={cls,subjects,settings,locked};
 const found=await missing,panel=found&&missingFullMarksPanel({el,schoolId,run,status,createSetting,reload:load,said,mayDiscard,found});
 $('missing').replaceChildren(...(panel?[panel]:[]));
 render();
 if(!examOnly&&!nepaliNames.checked)await findNepaliNames();
 status(subjects.length?'कक्षा '+cls+': '+np(subjects.length)+' विषय।':'कक्षा '+cls+' मा विषय छैन। "+ New Subject" थिच्नुहोस्।');
}
// Every class at once, asked for together with the chosen class. A failure here never closes the page.
async function findMissing(){
 const rows=async c=>(await api.getDocs(col(c))).docs.map(d=>({...d.data(),id:d.id}));
 const [subjects,settings,exams]=await Promise.all([rows('subjects'),rows('mark_settings'),rows('exams')]);
 return missingFullMarks({schoolId,subjects,settings,exams:exams.map(e=>e.id)});
}
// Classes 9/10: choose subjects by stream, each student's stream, and Optional I/II.
function streamRow(){
 const ctx={el,db,api,auth,actor,schoolId,view,run,load,status,editor,closeEditor};
 return el('div',{class:'row upper-actions'},...streamButtons910(ctx),...(view.subjects.length?[optionalSubjectButton(ctx)]:[]));
}
function render(){
 const {cls,subjects,settings,locked}=view,list=$('list');list.replaceChildren();
 nameNotice();
 const ids=new Set(subjects.map(s=>s.id));
 const orphan=[...new Set(settings.filter(s=>!ids.has(s.subjectId)).map(s=>s.subjectId))];
 $('cleanup').hidden=!orphan.length||!!examOnly;$('cleanup').replaceChildren();
 if(orphan.length&&!examOnly)$('cleanup').append('मेटिएका विषयका केही अभिलेख बाँकी छन्। ',el('button',{type:'button',class:'danger',onclick:()=>run('बाँकी अभिलेख सफा गर्दै',async()=>{for(const id of orphan)await cascadeSubject({id,name:'(मेटिएको विषय)',class:cls},true);await load()})},'Clean up'));
 // (1) The subjects of the class, (2) their full marks in one examination.
 const th=(...h)=>el('tr',{},...h.map(x=>el('th',{},x)));
 const btn=(label,cls,fn)=>el('button',{type:'button',class:cls,onclick:fn},label);
 const subjTable=el('table',{class:'v46 subject-table'},el('thead',{},th('S.N.','Subject','Credit Hour','Action')));
 const sb=el('tbody');subjTable.append(sb);
 subjects.forEach((s,i)=>sb.append(el('tr',{},el('td',{},String(i+1)),el('td',{class:'name'},s.name+(s.active===false?' (Inactive)':'')),el('td',{},String(s.creditHour??'—')),el('td',{},el('div',{class:'row'},btn('Edit','light',()=>openSubject(s)),btn('Delete','danger',()=>run('विषय मेटाउँदै',()=>deleteSubject(s))))))));
 if(!subjects.length)sb.append(el('tr',{},el('td',{colspan:'4',class:'meta'},'यो कक्षामा विषय छैन। "+ New Subject" थिच्नुहोस्।')));
 if(!examOnly)list.append(el('div',{class:'card'},el('h2',{},'Class '+cls+' Subjects'),isUpperClass(cls)?upperSubjectButtons({el,db,api,actor,schoolId,view,run,load,status,editor,closeEditor}):hasOptionalChoices(cls)?streamRow():'',el('div',{class:'tw'},subjTable)));
 if(subjects.length)list.append(examTable());
}
// One table for one class and one examination: every subject with its full marks in boxes, saved from the table itself.
function examTable(){
 const {cls,subjects,settings,locked}=view,primary=isPrimaryClass(cls);
 // Typed and not yet saved marks stay in their boxes when the table is read again.
 const typed=new Map(rows.filter(r=>r.dirty()).map(r=>[r.s.id,r.parts.map(x=>x.input.value)]));rows=[];
 term=examOnly??term;
 const btn=(label,cls,fn)=>el('button',{type:'button',class:cls,onclick:fn},label);
 const saveAll=btn('Update All','',()=>saveRows(rows.filter(r=>r.st&&r.dirty()))),addAll=btn('Add All','light',()=>saveRows(rows.filter(r=>!r.st)));
 saveAll.id='saveAllSettings';addAll.id='addAllSettings';
 const refresh=()=>{const changed=rows.filter(r=>r.st&&r.dirty()).length,missing=rows.filter(r=>!r.st).length;saveAll.textContent=changed>1?'Update All ('+changed+')':'Update All';saveAll.hidden=changed<2;addAll.textContent='Add All ('+missing+')';addAll.hidden=missing<2};
 const tb=el('tbody'),columns=[],lines=[];
 for(const [i,s] of term?subjects.entries():[]){
  const own=settings.filter(x=>x.subjectId===s.id),st=own.find(x=>x.examId===term)||null,closed=!!st&&locked.get(st.id);
  const hint=st?null:suggestFromOtherTerms({schoolId,classId:cls,subject:s,term,own});
  const row={s,term,st,parts:[]},sum=el('b',{class:'sum'}),cells=new Map();
  const count=primaryAchievements(st)?.count??hint?.achievements??'';
  const values=primary?[{name:'Learning Achievements',fullMarks:count}]:st?.components??hint?.parts??partTemplates(cls,s.name,term);
  const save=btn(st?'Save':'Add','',()=>saveRows([row]));save.dataset.row='save';
  const changed=()=>{const marks=row.parts.map(x=>Number(x.input.value)||0);sum.textContent=String(primary?(marks[0]||0)*4||'—':marks.reduce((a,b)=>a+b,0)||'—');if(st)save.hidden=!row.dirty();refresh()};
  // A setting of Classes 1–5 kept in another form is shown as it is; typing a count replaces it.
  const other=primary&&st&&!primaryAchievements(st);
  for(const v of values){
   const input=el('input',{type:'number',inputmode:'decimal',min:primary?'1':'0.5',step:primary?'1':'any',value:v.fullMarks,'aria-label':s.name+' — '+v.name});
   input.disabled=closed;input.oninput=changed;input.onkeydown=e=>{if(e.key==='Enter'&&!save.hidden){e.preventDefault();save.click()}};
   row.parts.push({name:v.name,input,was:String(v.fullMarks)});
   // The same part of every subject stands in one column; a part named twice in one subject gets a second column.
   let key=v.name;while(cells.has(key))key+=' ';
   cells.set(key,[input]);if(!columns.includes(key))columns.push(key);
  }
  if(other)cells.get('Learning Achievements').push(el('small',{class:'meta'},st.components.map(c=>c.name+' '+c.fullMarks).join(', ')));
  row.dirty=()=>row.parts.some(x=>x.input.value!==x.was);
  row.read=()=>primary?{achievements:row.parts[0].input.value}:{parts:row.parts.map(x=>({name:x.name,fullMarks:x.input.value}))};
  const acts=el('div',{class:'row'});
  if(closed)acts.append(el('span',{class:'lock',title:'अङ्क Save भइसकेकाले पूर्णाङ्क बदल्न मिल्दैन।'},'Marks saved'));else acts.append(save);
  if(!primary&&!closed)acts.append(btn('Parts','light',()=>openSettings(s,term,st,own)));
  if(examOnly)acts.append(btn('Edit Name','light',()=>openSubject(s)));
  if(st)acts.append(btn('Delete','danger',()=>run('सेटिङ मेटाउँदै',()=>deleteSetting(s,st))));
  const before=closed?null:typed.get(s.id);if(before?.length===row.parts.length)row.parts.forEach((x,n)=>{x.input.value=before[n]});
  row.closed=closed;rows.push(row);changed();
  tb.append(el('tr',{class:st?undefined:'missing','data-subject':s.id},el('td',{class:'sn'},String(i+1)),el('td',{class:'name'},s.name),el('td',{class:'tot'},sum),el('td',{},acts)));lines.push(cells);
 }
 for(const [i,tr] of [...tb.children].entries())tr.querySelector('.tot').before(...columns.map(c=>lines[i].has(c)?el('td',{class:'mark'},...lines[i].get(c)):el('td',{class:'mark none'},'—')));
 refresh();
 const picks=el('div',{class:'picks',role:'group','aria-label':'Exam Type'});
 if(!examOnly)for(const [t,label] of [...MAIN_TERMS,...EXTRA_TERMS])picks.append(el('button',{type:'button','aria-pressed':String(t===term),'data-term':t,onclick:()=>{if(busy||t===term||!mayDiscard())return;term=t;rows=[];closeEditor();render()}},label));
 if(!term)return el('div',{class:'card',id:'examTable'},el('h2',{},'Class '+cls+' Full Marks'),picks,el('p',{class:'meta'},'पूर्णाङ्क हेर्न वा राख्न माथिको परीक्षा थिच्नुहोस्।'));
 return el('div',{class:'card',id:'examTable'},el('h2',{},termLabel(term)+' '+EXAM_YEAR+' — Class '+cls+' Full Marks'),examOnly?'':picks,
  COPY_TERMS.includes(term)?el('div',{class:'row table-actions'},el('button',{type:'button',id:'copyFirstTerm',onclick:copyFirstTerm},'Copy from First Term (All Classes)')):'',
  el('p',{class:'meta'},(primary?'सिकाइ उपलब्धि संख्या लेख्नुहोस्, पूर्णाङ्क (संख्या × 4) आफैँ आउँछ। ':'')+(rows.some(r=>!r.st)?'पहेँलो विषय यो परीक्षामा अझै थपिएको छैन। अङ्क जाँचेर Add थिच्नुहोस्। ':'')+(rows.some(r=>r.closed)?'अङ्क Save भइसकेको विषयको पूर्णाङ्क बदल्न मिल्दैन; अङ्क सच्याउन Marks Entry खोल्नुहोस्।':'')),
  el('div',{class:'tw'},el('table',{class:'v46 exam-table'},el('thead',{},el('tr',{},el('th',{class:'sn'},'S.N.'),el('th',{class:'name'},'Subject'),...columns.map(h=>el('th',{class:'mark'},h.trim())),el('th',{class:'tot'},'Total'),el('th',{},'Action'))),tb)),
  el('div',{class:'row table-actions'},addAll,saveAll));
}
const unsaved=()=>rows.some(r=>r.dirty());
const mayDiscard=()=>!unsaved()||window.confirm('बदलेको पूर्णाङ्क Save भएको छैन। Save नगरी अगाडि बढ्ने?');
async function writeSetting(s,examId,existing,input){
 const data=buildSettings({schoolId,classId:view.cls,subjectId:s.id,examId,previous:existing,...input});
 if(existing)await api.updateDoc(ref('mark_settings',data.id),{components:data.components});
 else await createSetting(data);
}
// Never over a setting that is already there.
async function createSetting(data){
 const r=ref('mark_settings',data.id);
 await api.runTransaction(db,async tx=>{const cur=await tx.get(r);if(cur.exists())throw Error('यो सेटिङ पहिले नै छ। फेरि लोड गर्नुहोस्।');tx.set(r,data)});
}
// Every subject of every class that First Term has and this term has not, with First Term's full marks.
function copyFirstTerm(){
 if(!mayDiscard())return;
 const target=term;rows=[];closeEditor();
 return run('First Term का विषय हेर्दै',async()=>{
  const read=async(c,...where)=>(await api.getDocs(api.query(col(c),...where))).docs.map(d=>({id:d.id,...d.data()}));
  const [subjects,first,later]=await Promise.all([read('subjects'),read('mark_settings',api.where('examId','==','1st')),read('mark_settings',api.where('examId','==',target))]);
  const {copies,changes,failed}=firstTermCopies({schoolId,term:target,subjects,settings:[...first,...later]}),kept=[],updates=[];
  // Full marks of a subject that already has marks in this term stay (the Rules refuse the change as well).
  if(changes.length){
   const held=await Promise.all(changes.map(async c=>(await Promise.all([maybeGet(ref('spark_reviewed_class_saves',c.data.id)),maybeGet(ref('class_mark_drafts',c.data.id)),api.getDocs(api.query(col('marks'),api.where('class','==',c.classId),api.where('term','==',target),api.where('subjectId','==',c.subject.id),api.limit(1)))])).some(x=>x?.docs?x.docs.length:x)));
   changes.forEach((c,i)=>held[i]?kept.push('Class '+c.classId+' '+c.subject.name):updates.push(c));
  }
  const keptNote=kept.length?' अङ्क भइसकेकाले पूर्णाङ्क नबदलिएका: '+kept.join(' · '):'';
  if(!copies.length&&!updates.length){await load();status(!first.length?'First Term मा कुनै विषयको सेटिङ छैन।':failed.length?'यी विषय ल्याउन सकिएन, आफैँ थप्नुहोस्: '+failed.join(' · '):'First Term का सबै विषय '+termLabel(target)+' मा पहिल्यै छन्।'+keptNote);return}
  if(!window.confirm(termLabel(target)+' को पूर्णाङ्क First Term जति नै बनाउने?\n\nनयाँ थपिने विषय: '+np(copies.length)+'\nपूर्णाङ्क बदलिने विषय: '+np(updates.length)+(updates.length?' ('+updates.map(c=>'Class '+c.classId+' '+c.subject.name).join(' · ')+')':'')+'\n\nअङ्क भइसकेको विषय र First Term मा केही बदलिँदैन।'+keptNote)){await load();status('रद्द गरियो।');return}
  let done=0,changed=0;const queue=[...copies,...updates],total=queue.length;
  await Promise.all(Array.from({length:4},async()=>{for(let c;active()&&(c=queue.shift());){try{if(updates.includes(c)){await api.updateDoc(ref('mark_settings',c.data.id),{components:c.data.components});changed++}else{await createSetting(c.data);done++}status(termLabel(target)+' मा राख्दै… '+np(done+changed)+' / '+np(total))}catch(e){failed.push('Class '+c.classId+' '+c.subject.name+': '+said(e))}}}));
  if(!active())return;
  await load();status('First Term का '+np(done)+' विषय '+termLabel(target)+' मा थपिए।'+(changed?' '+np(changed)+' विषयको पूर्णाङ्क First Term जति नै भयो।':'')+keptNote+(failed.length?' भएनन् — '+failed.join(' · '):''));
 });
}
function saveRows(chosen){
 if(!chosen.length)return;
 if(chosen.some(r=>r.st)&&!window.confirm('पूर्णाङ्क बदल्दा यस परीक्षाका पुराना अङ्कको Grade पनि नयाँ पूर्णाङ्क अनुसार हिसाब हुन्छ। Save गर्ने?'))return;
 return run('सेटिङ सेभ गर्दै',async()=>{
  const failed=[];let done=0;
  for(const row of chosen){try{await writeSetting(row.s,row.term,row.st,row.read());for(const x of row.parts)x.was=x.input.value;done++}catch(e){failed.push(row.s.name+': '+said(e))}}
  if(done)await load();
  status((done?np(done)+' विषयको '+termLabel(term)+' सेटिङ Save भयो।':'')+(failed.length?' Save भएनन् — '+failed.join(' · '):''));
 });
}
function closeEditor(){$('editor').hidden=true;$('editor').replaceChildren()}
function editor(title,...body){const e=$('editor');e.replaceChildren(el('h2',{},title),...body);e.hidden=false;e.scrollIntoView({behavior:'smooth',block:'start'})}
const field=(label,input)=>el('label',{},label,el('br'),input);

function openSubject(s){
 const isNew=!s;const cls=view.cls;
 const name=el('input',{value:s?.name??'',maxlength:'160',placeholder:'e.g. Social Studies'});
 const credit=el('input',{type:'number',min:'0.5',max:'100',step:'any',value:s?.creditHour??''});
 const save=el('button',{type:'button'},isNew?'Add Subject':'Save');
 save.onclick=()=>run('सेभ गर्दै',async()=>{
  const n=name.value.trim(),c=Number(credit.value);
  if(n.length<2||n.length>160)throw Error('विषयको नाम २ देखि १६० अक्षरको हुनुपर्छ।');
  if(!Number.isFinite(c)||c<=0||c>100)throw Error('Credit Hour ० भन्दा बढी हुनुपर्छ।');
  if(view.subjects.some(x=>x.id!==s?.id&&x.name.trim().toLowerCase()===n.toLowerCase()))throw Error('यो कक्षामा यही नामको विषय पहिले नै छ।');
  if(isNew){
   if(!isEnglishSubjectName(n))throw Error('नयाँ विषयको नाम English अक्षरमा लेख्नुहोस्।');
   const id=newSubjectId(cls,n,new Set(view.subjects.map(x=>x.id)));
   await createSchoolSubject({db,api,actor,schoolId,input:{id,name:n,class:cls,creditHour:c,...defaultSubjectMarks(cls,n)}});
  }else{
   if(n!==s.name&&!isEnglishSubjectName(n))throw Error('विषयको नाम English अक्षरमा लेख्नुहोस्।');
   if(n!==s.name&&!renameKeepsOldMarks(s.name,n,cls)){
    const old=await api.getDocs(api.query(col('marks'),api.where('subjectId','==',s.id),api.limit(1)));
    if(!old.empty)throw Error('यस विषयमा पुराना अङ्क छन्। नाम पूरै बदल्दा ती Report मा देखिँदैनन्, त्यसैले नाम बदल्न मिल्दैन। Credit Hour भने बदल्न मिल्छ।');
   }
   // An optional subject is known by its name in each student's record, so both change together.
   if(n!==s.name&&['9','10'].includes(cls)&&electiveSlotForSubject(s.name)){await renameSubject(s,n);if(c!==s.creditHour)await api.updateDoc(ref('subjects',s.id),{creditHour:c})}
   else await api.updateDoc(ref('subjects',s.id),{name:n,creditHour:c});
  }
  nepaliNames=nepaliNames.filter(x=>x.id!==s?.id||!isEnglishSubjectName(n));nepaliNames.checked=true;
  closeEditor();await load();status(isNew?'नयाँ विषय थपियो। अब हरेक परीक्षाको सेटिङ थप्नुहोस्।':'विषय अद्यावधिक भयो।');
 });
 editor(isNew?'Class '+cls+' — New Subject':'Edit Subject — '+s.name,field('Subject Name',name),field('Credit Hour',credit),
  el('div',{class:'row'},save,el('button',{type:'button',class:'light',onclick:closeEditor},'Cancel')));
}

// ---- subject names in English ----
const renameSubject=(s,name)=>updateSchoolSubjectName({db,api,auth,actor,schoolId,subjectId:s.id,classId:s.class,expectedName:s.name,name,assertCurrent:()=>{if(!active())throw Error('School session changed')}});
async function findNepaliNames(){
 const all=await api.getDocs(col('subjects')),order=[...$('cls').options].map(o=>o.value);
 const rows=all.docs.map(d=>({id:d.id,...d.data()}));
 nepaliNames=nepaliNamedSubjects(rows).sort((a,b)=>order.indexOf(a.class)-order.indexOf(b.class)||String(a.name).localeCompare(String(b.name)));
 nepaliNames.all=rows;nepaliNames.checked=true;nameNotice();
}
function nameNotice(){
 let box=$('nepaliNames');
 if(!box){box=el('div',{id:'nepaliNames',class:'warn'});$('cleanup').before(box)}
 box.hidden=!nepaliNames.length||!!examOnly;box.replaceChildren();
 if(!box.hidden)box.append(np(nepaliNames.length)+' विषयको नाम अझै नेपालीमा छ। ',el('button',{type:'button',id:'openEnglishNames',onclick:openEnglishNames},'Change All to English'));
}
function openEnglishNames(){
 const inputs=nepaliNames.map(s=>[s,el('input',{value:s.english,maxlength:'160','aria-label':'Class '+s.class+' '+s.name,placeholder:'English name'})]);
 const table=el('table',{class:'v46'},el('thead',{},el('tr',{},...['Class','Current Name','English Name'].map(h=>el('th',{},h)))),el('tbody',{},...inputs.map(([s,i])=>el('tr',{},el('td',{},s.class),el('td',{'data-keep-nepali':''},s.name),el('td',{},i)))));
 const save=el('button',{type:'button',id:'saveEnglishNames'},'Save');
 save.onclick=()=>run('नाम मिलाउँदै',async()=>{
  const failed=[],same=(a,b)=>String(a).trim().toLowerCase()===String(b).trim().toLowerCase();let done=0,left=0;
  for(const [s,input] of inputs){
   const name=input.value.trim(),where='कक्षा '+s.class+' '+s.name;
   if(!name){left++;continue}
   try{
    if(!isEnglishSubjectName(name))throw Error('नाम English अक्षरमा लेख्नुहोस्।');
    if(nepaliNames.all.some(x=>x.id!==s.id&&x.class===s.class&&same(x.name,name)))throw Error('यो कक्षामा "'+name+'" नामको विषय पहिले नै छ।');
    if(!renameKeepsOldMarks(s.name,name,s.class)&&!(await api.getDocs(api.query(col('marks'),api.where('subjectId','==',s.id),api.limit(1)))).empty)throw Error('पुराना अङ्क छन्, र यो नाम राख्दा ती Report मा देखिँदैनन्।');
    if((await maybeGet(ref('elective_roster_manifests',s.class+'_'+s.id)))&&['9','10'].includes(s.class))throw Error('यस विषयको विद्यार्थी सूची बनिसकेको छ, त्यसैले नाम बदल्न मिल्दैन।');
    await renameSubject(s,name);nepaliNames.all.find(x=>x.id===s.id).name=name;done++;
   }catch(e){failed.push(where+': '+said(e))}
  }
  closeEditor();await findNepaliNames();await load();
  status(np(done)+' विषयको नाम English मा मिल्यो।'+(left?' '+np(left)+' विषयको नाम खाली छोडिएकाले बदलिएन।':'')+(failed.length?' यी बदलिएनन् — '+failed.join(' · '):''));
 });
 editor('Subject Names in English',el('p',{class:'meta'},'नाम जाँच्नुहोस्, फरक भए सच्याउनुहोस्। अङ्क, पूर्णाङ्क र शिक्षकको जिम्मेवारी बदलिँदैन। खाली छोडेको विषय बदलिँदैन।'),el('div',{class:'tw'},table),
  el('div',{class:'row'},save,el('button',{type:'button',class:'light',onclick:closeEditor},'Cancel')));
}

function openSettings(s,term,existing,own=[]){
 const cls=view.cls,primary=isPrimaryClass(cls);
 const hint=existing?null:suggestFromOtherTerms({schoolId,classId:cls,subject:s,term,own});
 const total=el('div',{class:'total'});
 const body=[];let read;
 if(primary){
  const n=el('input',{type:'number',min:'1',max:'1250',step:'1',value:primaryAchievements(existing)?.count??hint?.achievements??''});
  const show=()=>{const v=Number(n.value);total.textContent=Number.isSafeInteger(v)&&v>0?'Full Marks: '+v*4:''};n.oninput=show;show();
  body.push(field('Learning Achievements',n),total);read=()=>({achievements:n.value});
 }else{
  const box=el('div');
  const addRow=(p={name:'',fullMarks:''})=>{const r=el('div',{class:'part'},el('input',{value:p.name,placeholder:'Part name (e.g. Theory)',maxlength:'160'}),el('input',{type:'number',min:'0.5',step:'any',value:p.fullMarks,placeholder:'Full Marks'}),el('button',{type:'button',class:'danger',onclick:()=>{r.remove();sum()}},'✕'));for(const i of r.querySelectorAll('input'))i.oninput=sum;box.append(r)};
  const rows=()=>[...box.children].map(r=>{const [a,b]=r.querySelectorAll('input');return {name:a.value,fullMarks:b.value}});
  const sum=()=>{const t=rows().reduce((n,p)=>n+(Number(p.fullMarks)||0),0);total.textContent='Total Full Marks: '+t};
  for(const p of existing?.components??hint?.parts??partTemplates(cls,s.name,term))addRow(p);sum();
  body.push(el('p',{class:'meta'},'भाग (Theory, Internal, Practical…) र तिनको पूर्णाङ्क। बढीमा ६ भाग।'),box,el('button',{type:'button',class:'light',onclick:()=>{if(box.children.length<6)addRow()}},'+ Add Part'),total);
  read=()=>({parts:rows()});
 }
 const save=el('button',{type:'button'},'Save');
 save.onclick=()=>run('सेटिङ सेभ गर्दै',async()=>{
  await writeSetting(s,term,existing,read());
  closeEditor();await load();status(s.name+' — '+termLabel(term)+' को सेटिङ सेभ भयो।');
 });
 editor(s.name+' — '+termLabel(term)+(existing?' (Edit)':' (New)'),
  hint?el('p',{class:'meta'},termLabel(hint.from)+' को सेटिङबाट भरिएको छ। आवश्यक भए पूर्णाङ्क बदलेर सेभ गर्नुहोस्।'):(!existing&&!primary?el('p',{class:'meta'},'ढाँचाबाट भरिएको छ। आवश्यक भए बदल्नुहोस्।'):''),...body,
  existing?el('p',{class:'warn'},'पूर्णाङ्क बदल्दा यस परीक्षाका पुराना अङ्कको Grade पनि नयाँ पूर्णाङ्क अनुसार हिसाब हुन्छ।'):'',
  el('div',{class:'row'},save,el('button',{type:'button',class:'light',onclick:closeEditor},'Cancel')));
}

// ---- cascade delete ----
async function teacherUids(){
 const m=await api.getDocs(api.query(col('members'),api.where('role','==','teacher')));
 return m.docs.map(d=>d.id);
}
async function settingDependents(cls,subjectId,examId,id,teachers){
 const [save,draft,marks,tdrafts]=await Promise.all([
  maybeGet(ref('spark_reviewed_class_saves',id)),maybeGet(ref('class_mark_drafts',id)),
  api.getDocs(api.query(col('marks'),api.where('subjectId','==',subjectId),api.where('class','==',cls),api.where('term','==',examId))),
  Promise.all(teachers.map(uid=>maybeGet(ref('teacher_mark_drafts',uid,'class_drafts',id))))
 ]);
 return {saves:save?[save.ref]:[],drafts:draft?[draft.ref]:[],teacherDrafts:tdrafts.filter(Boolean).map(d=>d.ref),marks:marks.docs.map(d=>d.ref)};
}
const total=o=>Object.values(o).reduce((n,a)=>n+a.length,0);
const counts=o=>Object.fromEntries(Object.entries(o).map(([k,a])=>[k,a.length]));
async function commitBatches(groups){
 for(const g of groups){const b=api.writeBatch(db);for(const r of g)b.delete(r);await b.commit()}
}
function confirmTyped(title,c,name){
 if(!Object.entries(c).some(([k,n])=>k!=='settings'&&n>0))return window.confirm(title+'? यसमा कुनै अङ्क छैन।');
 const typed=window.prompt(title+'\n\nयी सबै स्थायी रूपमा मेटिन्छन्, फर्काउन मिल्दैन:\n'+countsText(c)+'\n\nपक्का गर्न विषयको नाम ठ्याक्कै टाइप गर्नुहोस्:\n'+name);
 if(typed===null)return false;
 if(typed.trim()!==String(name).trim())throw Error('नाम मिलेन। केही मेटिएन।');
 return true;
}
async function deleteSetting(s,st){
 const teachers=await teacherUids();
 const dep=await settingDependents(view.cls,s.id,st.examId,st.id,teachers);
 if(!confirmTyped(s.name+' — '+termLabel(st.examId)+' को सेटिङ मेटाउने',{settings:[1],...counts(dep)},s.name)){status('रद्द गरियो।');return}
 const all=[...dep.saves,...dep.drafts,...dep.teacherDrafts,...dep.marks];
 await commitBatches(deleteBatches([ref('mark_settings',st.id)],all));
 await load();status(s.name+' — '+termLabel(st.examId)+' को सेटिङ र सम्बन्धित '+np(all.length)+' अभिलेख मेटिए।');
}
async function cascadeSubject(s,already=false){
 const cls=s.class??view.cls,teachers=await teacherUids();
 const [sets,tas,sas,marks]=await Promise.all([
  api.getDocs(api.query(col('mark_settings'),api.where('subjectId','==',s.id))),
  api.getDocs(api.query(col('teacher_assignments'),api.where('subjectId','==',s.id))),
  api.getDocs(api.query(col('subject_assignments'),api.where('subjectId','==',s.id))),
  api.getDocs(api.query(col('marks'),api.where('subjectId','==',s.id)))
 ]);
 const elective=['9','10','11','12'].includes(cls)?await maybeGet(ref('elective_roster_manifests',cls+'_'+s.id)):null;
 const per=await Promise.all(sets.docs.map(d=>settingDependents(d.data().classId,s.id,d.data().examId,d.id,teachers)));
 const seen=new Set(),uniq=a=>a.filter(r=>!seen.has(r.path)&&seen.add(r.path));
 const dep={settings:sets.docs.map(d=>d.ref),saves:per.flatMap(p=>p.saves),drafts:per.flatMap(p=>p.drafts),teacherDrafts:per.flatMap(p=>p.teacherDrafts),
  marks:uniq([...per.flatMap(p=>p.marks),...marks.docs.map(d=>d.ref)]),assignments:tas.docs.map(d=>d.ref),studentSubjects:sas.docs.map(d=>d.ref),electives:elective?[elective.ref]:[]};
 if(!already&&!confirmTyped('कक्षा '+cls+' को विषय "'+s.name+'" र यससँग सम्बन्धित सबै कुरा मेटाउने',{...counts(dep)},s.name)){status('रद्द गरियो।');return false}
 // 1) Subject with its access records; 2) everything that belonged to it.
 const first=[...(already?[]:[ref('subjects',s.id)]),...dep.assignments,...dep.studentSubjects,...dep.electives];
 if(first.length)await commitBatches(deleteBatches(first.slice(0,450),[]));
 if(first.length>450)await commitBatches(deleteBatches([],first.slice(450)));
 await commitBatches(deleteBatches([],[...dep.settings,...dep.saves,...dep.drafts,...dep.teacherDrafts,...dep.marks]));
 return total(dep);
}
async function deleteSubject(s){
 const n=await cascadeSubject(s);
 if(n===false)return;
 await load();status('विषय "'+s.name+'" र सम्बन्धित '+np(n)+' अभिलेख मेटिए।');
}

async function start(){
 ({auth,authSdk,db,api}=connection??await connectSchoolFirebase());
 try{schoolId=validateSchoolId(requestedSchool??schoolRouteHint(search))}catch{schoolId=null}
 if(!auth.currentUser||!schoolId){$('signin').hidden=false;status('');return}
 await guard();if(!active())return;
 actor={uid:auth.currentUser.uid,role:'school_admin',schoolId,active:true};
 try{startVerifiedSchoolActivity()}catch{}
 bindVerifiedModuleActivity?.({uid:actor.uid,schoolId,role:'school_admin'},active);
 const hint=new URLSearchParams(search).get('classId');
 if(hint&&[...$('cls').options].some(o=>o.value===hint))$('cls').value=hint;
 if(examOnly){for(const n of root.querySelectorAll('main>h1,.help'))n.hidden=true}
 $('app').hidden=false;
 let shownClass=$('cls').value;
 $('cls').onchange=()=>{if(!mayDiscard()){$('cls').value=shownClass;return}shownClass=$('cls').value;rows=[];closeEditor();run('Loading',load)};
 $('reload').onclick=()=>{if(mayDiscard()){rows=[];run('Loading',load)}};
 $('addSubject').onclick=()=>openSubject(null);
 await run('Loading',load);
 // From the Students page: straight to the table of the class.
 if(active()&&new URLSearchParams(search).get('open')==='student-subjects')$('chooseStudentSubjects')?.click();
}
start().catch(e=>{if(!active())return;status('खोल्न सकिएन: '+neError(e));$('signin').hidden=false});
return {dispose(){disposed=true},mayLeave:()=>!busy&&mayDiscard()};
}
if(location.pathname.endsWith('/subject-manager.html'))mountSubjectManager();
