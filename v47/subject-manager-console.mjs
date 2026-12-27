// Subject Manager page: School Admin adds/edits/deletes subjects and per-exam settings.
// Firestore Rules are the authority (edit only before class marks are saved; deletes cascade).
import {connectSchoolFirebase,startVerifiedSchoolActivity,enforceSchoolIdle,bindVerifiedModuleActivity} from './school-firebase-client.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
import {schoolRouteHint,validateSchoolId} from './school-paths.mjs';
import {isUpperClass} from './class-scope.mjs';
import {upperSubjectButtons} from './upper-subjects-panel.mjs';
import {createSchoolSubject} from './subject-create-service.mjs';
import {hasNepaliText} from './subject-english-name.mjs';
import {isEnglishSubjectName} from './subject-validation.mjs';
import {updateSchoolSubjectName} from './subject-name-edit.mjs';
import {electiveSlotForSubject} from './elective-roster-review.mjs';
import {neError} from './nepali-feedback.mjs';
import {MAIN_TERMS,EXTRA_TERMS,termLabel,isPrimaryClass,primaryAchievements,settingsSummary,buildSettings,partTemplates,suggestFromOtherTerms,newSubjectId,defaultSubjectMarks,renameKeepsOldMarks,deleteBatches,countsText,np,nepaliNamedSubjects} from './subject-manager-core.mjs';

// This page's own Nepali reasons are shown as they are; anything else is translated.
const said=e=>hasNepaliText(e?.message)?e.message:neError(e);
export function mountSubjectManager({root=document,connection=null,requestedSchool=null,search=location.search,isCurrent=()=>true}={}){
let disposed=false;const active=()=>!disposed&&isCurrent();
const $=id=>root.getElementById(id);
const status=t=>{$('status').textContent=t};
let auth,authSdk,db,api,schoolId,actor,busy=false,view=null,nepaliNames=[];
// Inside Examinations the page shows one examination: its subjects and their full marks, class by class.
const examOnly=[...MAIN_TERMS,...EXTRA_TERMS].find(([t])=>t===new URLSearchParams(search).get('examId'))?.[0]??null;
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
 const cls=$('cls').value;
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
 render();
 if(!examOnly&&!nepaliNames.checked)await findNepaliNames();
 status(subjects.length?'कक्षा '+cls+': '+np(subjects.length)+' विषय।':'कक्षा '+cls+' मा विषय छैन। "+ नयाँ विषय" थिच्नुहोस्।');
}
function render(){
 const {cls,subjects,settings,locked}=view,list=$('list');list.replaceChildren();
 nameNotice();
 const ids=new Set(subjects.map(s=>s.id));
 const orphan=[...new Set(settings.filter(s=>!ids.has(s.subjectId)).map(s=>s.subjectId))];
 $('cleanup').hidden=!orphan.length||!!examOnly;$('cleanup').replaceChildren();
 if(orphan.length&&!examOnly)$('cleanup').append('मेटिएका विषयका केही अभिलेख बाँकी छन्। ',el('button',{type:'button',class:'danger',onclick:()=>run('बाँकी अभिलेख सफा गर्दै',async()=>{for(const id of orphan)await cascadeSubject({id,name:'(मेटिएको विषय)',class:cls},true);await load()})},'सफा गर्नुहोस्'));
 // V46 layout: (1) class subjects table, (2) Assessment Settings form, (3) saved settings table.
 const th=(...h)=>el('tr',{},...h.map(x=>el('th',{},x)));
 const btn=(label,cls,fn)=>el('button',{type:'button',class:cls,onclick:fn},label);
 const subjTable=el('table',{class:'v46'},el('thead',{},th('S.N.','विषय','Credit Hour','कार्य')));
 const sb=el('tbody');subjTable.append(sb);
 subjects.forEach((s,i)=>sb.append(el('tr',{},el('td',{},np(i+1)),el('td',{},s.name+(s.active===false?' (निष्क्रिय)':'')),el('td',{},np(s.creditHour??'—')),el('td',{},el('div',{class:'row'},btn('सम्पादन','light',()=>openSubject(s)),btn('मेटाउनुहोस्','danger',()=>run('विषय मेटाउँदै',()=>deleteSubject(s))))))));
 if(!subjects.length)sb.append(el('tr',{},el('td',{colspan:'4',class:'meta'},'यो कक्षामा विषय छैन। "+ नयाँ विषय" थिच्नुहोस्।')));
 if(!examOnly)list.append(el('div',{class:'card'},el('h2',{},'१. कक्षा '+cls+' का विषय'),isUpperClass(cls)?upperSubjectButtons({el,db,api,actor,schoolId,view,run,load,status,editor,closeEditor}):'',el('div',{class:'tw'},subjTable)));
 // Assessment Settings form (V46): choose subject and examination, then fill the parts.
 if(subjects.length&&!examOnly){
  const subSel=el('select',{});for(const s of subjects)subSel.append(el('option',{value:s.id},s.name));
  const termSel=el('select',{});for(const [t,label] of [...MAIN_TERMS,...EXTRA_TERMS])termSel.append(el('option',{value:t},label));
  const open=()=>{const s=subjects.find(x=>x.id===subSel.value);if(!s)return;const own=settings.filter(x=>x.subjectId===s.id);const st=own.find(x=>x.examId===termSel.value)||null;
   if(st&&locked.get(st.id)){status(s.name+' — '+termLabel(st.examId)+': अङ्क सेभ भइसकेकाले पूर्णाङ्क बदल्न मिल्दैन।');return}
   openSettings(s,termSel.value,st,own)};
  list.append(el('div',{class:'card'},el('h2',{},'२. Assessment Settings — मूल्याङ्कन सेटिङ'),
   el('p',{class:'meta'},isPrimaryClass(cls)?'कक्षा १–५: सिकाइ उपलब्धि संख्या राख्नुहोस्। Full Marks = संख्या × ४ हुन्छ।':'विषय र परीक्षा छानेर मूल्याङ्कनका भाग र पूर्णाङ्क राख्नुहोस्। Marks Entry मा यही सेटिङ लागू हुन्छ।'),
   el('div',{class:'bar'},el('label',{},'विषय ',subSel),el('label',{},'परीक्षा ',termSel),btn('सेटिङ भर्नुहोस् / सम्पादन','',open))));
 }
 // Saved settings table (V46 "सुरक्षित गरिएको मूल्याङ्कन सेटिङ").
 const setTable=el('table',{class:'v46'},el('thead',{},examOnly?th('विषय','कार्य','मूल्याङ्कन भागहरू','जम्मा पूर्णाङ्क'):th('विषय','परीक्षा','मूल्याङ्कन भागहरू','जम्मा पूर्णाङ्क','कार्य')));
 const tb=el('tbody');setTable.append(tb);
 // For one examination the term stands in the heading, and the buttons come next to the name so a phone shows them.
 const line=(cls,name,label,parts,total,acts)=>el('tr',{class:cls},el('td',{},name),...(examOnly?[acts,parts,total]:[el('td',{},label),parts,total,acts]));
 const nameButton=s=>examOnly?[btn('नाम','light',()=>openSubject(s))]:[];
 for(const s of subjects){
  const own=settings.filter(x=>x.subjectId===s.id);
  // The school uses 1st, 2nd and Final; 3rd and extra exams show only when configured.
  const terms=[...MAIN_TERMS,...EXTRA_TERMS].filter(([t])=>examOnly?t===examOnly:['1st','2nd','final'].includes(t)||own.some(x=>x.examId===t));
  for(const [t,label] of terms){
   const st=own.find(x=>x.examId===t);
   if(!st){tb.append(line('missing',s.name,label,el('td',{class:'meta'},'सेटिङ छैन'),el('td',{},'—'),el('td',{},el('div',{class:'row'},btn('+ थप्नुहोस्','',()=>openSettings(s,t,null,own)),...nameButton(s)))));continue}
   const p=primaryAchievements(st),parts=p?'सिकाइ उपलब्धि '+np(p.count):st.components.map(c=>c.name+' '+np(c.fullMarks)).join(', ');
   const total=p?p.full:st.components.reduce((n,c)=>n+Number(c.fullMarks||0),0);
   const acts=el('div',{class:'row'});
   if(locked.get(st.id))acts.append(el('span',{class:'lock'},'अङ्क सेभ भइसकेको'));else acts.append(btn('सम्पादन','light',()=>openSettings(s,t,st,own)));
   acts.append(...nameButton(s));
   if(!examOnly)acts.append(btn('मेटाउनुहोस्','danger',()=>run('सेटिङ मेटाउँदै',()=>deleteSetting(s,st))));
   tb.append(line(undefined,s.name,label,el('td',{},parts),el('td',{},np(total)),el('td',{},acts)));
  }
 }
 if(subjects.length)list.append(el('div',{class:'card'},el('h2',{},examOnly?termLabel(examOnly)+' — कक्षा '+cls+' का विषय र पूर्णाङ्क':'सुरक्षित गरिएको मूल्याङ्कन सेटिङ'),
  examOnly&&settings.some(s=>s.examId===examOnly&&locked.get(s.id))?el('p',{class:'meta'},'अङ्क Save भइसकेको विषयको पूर्णाङ्क बदल्न मिल्दैन, किनभने Save भएको अङ्क र Grade बिग्रन्छ। अङ्क सच्याउन Marks Entry खोल्नुहोस्।'):'',
  el('div',{class:'tw'},setTable)));
}
function closeEditor(){$('editor').hidden=true;$('editor').replaceChildren()}
function editor(title,...body){const e=$('editor');e.replaceChildren(el('h2',{},title),...body);e.hidden=false;e.scrollIntoView({behavior:'smooth',block:'start'})}
const field=(label,input)=>el('label',{},label,el('br'),input);

function openSubject(s){
 const isNew=!s;const cls=view.cls;
 const name=el('input',{value:s?.name??'',maxlength:'160',placeholder:'जस्तै: Social Studies'});
 const credit=el('input',{type:'number',min:'0.5',max:'100',step:'any',value:s?.creditHour??''});
 const save=el('button',{type:'button'},isNew?'विषय थप्नुहोस्':'परिवर्तन सेभ गर्नुहोस्');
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
 editor(isNew?'कक्षा '+cls+' — नयाँ विषय':'विषय सम्पादन — '+s.name,field('विषयको नाम',name),field('Credit Hour',credit),
  el('div',{class:'row'},save,el('button',{type:'button',class:'light',onclick:closeEditor},'रद्द')));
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
 if(!box.hidden)box.append(np(nepaliNames.length)+' विषयको नाम अझै नेपालीमा छ। ',el('button',{type:'button',id:'openEnglishNames',onclick:openEnglishNames},'सबै नाम English मा मिलाउनुहोस्'));
}
function openEnglishNames(){
 const inputs=nepaliNames.map(s=>[s,el('input',{value:s.english,maxlength:'160','aria-label':'कक्षा '+s.class+' '+s.name,placeholder:'English नाम लेख्नुहोस्'})]);
 const table=el('table',{class:'v46'},el('thead',{},el('tr',{},...['कक्षा','अहिलेको नाम','English नाम'].map(h=>el('th',{},h)))),el('tbody',{},...inputs.map(([s,i])=>el('tr',{},el('td',{},s.class),el('td',{},s.name),el('td',{},i)))));
 const save=el('button',{type:'button',id:'saveEnglishNames'},'सबै नाम सेभ गर्नुहोस्');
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
 editor('विषयको नाम English मा',el('p',{class:'meta'},'नाम जाँच्नुहोस्, फरक भए सच्याउनुहोस्। अङ्क, पूर्णाङ्क र शिक्षकको जिम्मेवारी बदलिँदैन। खाली छोडेको विषय बदलिँदैन।'),el('div',{class:'tw'},table),
  el('div',{class:'row'},save,el('button',{type:'button',class:'light',onclick:closeEditor},'रद्द')));
}

function openSettings(s,term,existing,own=[]){
 const cls=view.cls,primary=isPrimaryClass(cls);
 const hint=existing?null:suggestFromOtherTerms({schoolId,classId:cls,subject:s,term,own});
 const total=el('div',{class:'total'});
 const body=[];let read;
 if(primary){
  const n=el('input',{type:'number',min:'1',max:'1250',step:'1',value:primaryAchievements(existing)?.count??hint?.achievements??''});
  const show=()=>{const v=Number(n.value);total.textContent=Number.isSafeInteger(v)&&v>0?'पूर्णाङ्क: '+np(v*4):''};n.oninput=show;show();
  body.push(field('सिकाइ उपलब्धि संख्या',n),total);read=()=>({achievements:n.value});
 }else{
  const box=el('div');
  const addRow=(p={name:'',fullMarks:''})=>{const r=el('div',{class:'part'},el('input',{value:p.name,placeholder:'भागको नाम (जस्तै Theory)',maxlength:'160'}),el('input',{type:'number',min:'0.5',step:'any',value:p.fullMarks,placeholder:'पूर्णाङ्क'}),el('button',{type:'button',class:'danger',onclick:()=>{r.remove();sum()}},'✕'));for(const i of r.querySelectorAll('input'))i.oninput=sum;box.append(r)};
  const rows=()=>[...box.children].map(r=>{const [a,b]=r.querySelectorAll('input');return {name:a.value,fullMarks:b.value}});
  const sum=()=>{const t=rows().reduce((n,p)=>n+(Number(p.fullMarks)||0),0);total.textContent='जम्मा पूर्णाङ्क: '+np(t)};
  for(const p of existing?.components??hint?.parts??partTemplates(cls,s.name,term))addRow(p);sum();
  body.push(el('p',{class:'meta'},'भाग (Theory, Internal, Practical…) र तिनको पूर्णाङ्क। बढीमा ६ भाग।'),box,el('button',{type:'button',class:'light',onclick:()=>{if(box.children.length<6)addRow()}},'+ भाग थप्नुहोस्'),total);
  read=()=>({parts:rows()});
 }
 const save=el('button',{type:'button'},'सेटिङ सेभ गर्नुहोस्');
 save.onclick=()=>run('सेटिङ सेभ गर्दै',async()=>{
  const data=buildSettings({schoolId,classId:cls,subjectId:s.id,examId:term,previous:existing,...read()});
  const r=ref('mark_settings',data.id);
  if(existing)await api.updateDoc(r,{components:data.components});
  else await api.runTransaction(db,async tx=>{const cur=await tx.get(r);if(cur.exists())throw Error('यो सेटिङ पहिले नै छ। फेरि लोड गर्नुहोस्।');tx.set(r,data)});
  closeEditor();await load();status(s.name+' — '+termLabel(term)+' को सेटिङ सेभ भयो।');
 });
 editor(s.name+' — '+termLabel(term)+(existing?' (सम्पादन)':' (नयाँ सेटिङ)'),
  hint?el('p',{class:'meta'},termLabel(hint.from)+' को सेटिङबाट भरिएको छ। आवश्यक भए पूर्णाङ्क बदलेर सेभ गर्नुहोस्।'):(!existing&&!primary?el('p',{class:'meta'},'ढाँचाबाट भरिएको छ। आवश्यक भए बदल्नुहोस्।'):''),...body,
  existing?el('p',{class:'warn'},'पूर्णाङ्क बदल्दा यस परीक्षाका पुराना अङ्कको Grade पनि नयाँ पूर्णाङ्क अनुसार हिसाब हुन्छ।'):'',
  el('div',{class:'row'},save,el('button',{type:'button',class:'light',onclick:closeEditor},'रद्द')));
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
 if(examOnly){for(const n of root.querySelectorAll('main>h1,.help,#addSubject'))n.hidden=true}
 $('app').hidden=false;
 $('cls').onchange=()=>{closeEditor();run('Loading',load)};
 $('reload').onclick=()=>run('Loading',load);
 $('addSubject').onclick=()=>openSubject(null);
 await run('Loading',load);
}
start().catch(e=>{if(!active())return;status('खोल्न सकिएन: '+neError(e));$('signin').hidden=false});
return {dispose(){disposed=true}};
}
if(location.pathname.endsWith('/subject-manager.html'))mountSubjectManager();
