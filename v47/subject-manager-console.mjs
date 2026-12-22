// Subject Manager page: School Admin adds/edits/deletes subjects and per-exam settings.
// Firestore Rules are the authority (edit only before class marks are saved; deletes cascade).
import {connectSchoolFirebase,startVerifiedSchoolActivity,enforceSchoolIdle,bindVerifiedModuleActivity} from './school-firebase-client.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
import {schoolRouteHint,validateSchoolId} from './school-paths.mjs';
import {createSchoolSubject} from './subject-create-service.mjs';
import {isEnglishSubjectName} from './subject-validation.mjs';
import {neError} from './nepali-feedback.mjs';
import {MAIN_TERMS,EXTRA_TERMS,termLabel,isPrimaryClass,primaryAchievements,settingsSummary,buildSettings,partTemplates,suggestFromOtherTerms,newSubjectId,defaultSubjectMarks,renameKeepsOldMarks,deleteBatches,countsText,np} from './subject-manager-core.mjs';

const $=id=>document.getElementById(id);
const status=t=>{$('status').textContent=t};
let auth,authSdk,db,api,schoolId,actor,busy=false,view=null;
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
function lock(v){busy=v;for(const b of document.querySelectorAll('button,#cls'))b.disabled=v}
async function run(label,fn){if(busy)return;lock(true);status(label+'…');try{await guard();await fn();}catch(e){status('रोकियो: '+neError(e))}finally{lock(false)}}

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
 status(subjects.length?'कक्षा '+cls+': '+np(subjects.length)+' विषय।':'कक्षा '+cls+' मा विषय छैन। "+ नयाँ विषय" थिच्नुहोस्।');
}
function render(){
 const {cls,subjects,settings,locked}=view,list=$('list');list.replaceChildren();
 const ids=new Set(subjects.map(s=>s.id));
 const orphan=[...new Set(settings.filter(s=>!ids.has(s.subjectId)).map(s=>s.subjectId))];
 $('cleanup').hidden=!orphan.length;$('cleanup').replaceChildren();
 if(orphan.length)$('cleanup').append('मेटिएका विषयका केही अभिलेख बाँकी छन्। ',el('button',{type:'button',class:'danger',onclick:()=>run('बाँकी अभिलेख सफा गर्दै',async()=>{for(const id of orphan)await cascadeSubject({id,name:'(मेटिएको विषय)',class:cls},true);await load()})},'सफा गर्नुहोस्'));
 for(const s of subjects){
  const own=settings.filter(x=>x.subjectId===s.id);
  const terms=[...MAIN_TERMS,...EXTRA_TERMS.filter(([t])=>own.some(x=>x.examId===t))];
  const grid=el('div',{class:'terms'});
  for(const [t,label] of terms){
   const st=own.find(x=>x.examId===t);
   const box=el('div',{class:'term'+(st?' set':'')},el('div',{class:'t'},label));
   if(st){
    box.append(el('div',{class:'s'},settingsSummary(st)));
    if(locked.get(st.id))box.append(el('div',{class:'lock'},'यस परीक्षाको अङ्क सेभ भइसकेकाले पूर्णाङ्क बदल्न मिल्दैन (सेभ भएका अङ्क सुरक्षित राख्न)। सेटिङ मेटाए यस परीक्षाका सबै अङ्क पनि मेटिन्छन्।'));
    const r=el('div',{class:'row'});
    if(!locked.get(st.id))r.append(el('button',{type:'button',class:'light',onclick:()=>openSettings(s,t,st,own)},'सम्पादन'));
    r.append(el('button',{type:'button',class:'danger',onclick:()=>run('सेटिङ मेटाउँदै',()=>deleteSetting(s,st))},'मेटाउनुहोस्'));
    box.append(r);
   }else{
    box.append(el('div',{class:'s meta'},'सेटिङ छैन'),el('button',{type:'button',onclick:()=>openSettings(s,t,null,own)},'+ सेटिङ थप्नुहोस्'));
   }
   grid.append(box);
  }
  list.append(el('div',{class:'card'},
   el('div',{class:'head'},el('div',{},el('h2',{},s.name),el('div',{class:'meta'},'Credit Hour: '+np(s.creditHour??'—')+(s.active===false?' · निष्क्रिय':''))),
    el('div',{class:'row'},el('button',{type:'button',class:'light',onclick:()=>openSubject(s)},'विषय सम्पादन'),el('button',{type:'button',class:'danger',onclick:()=>run('विषय मेटाउँदै',()=>deleteSubject(s))},'विषय मेटाउनुहोस्'))),
   grid));
 }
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
   if(n!==s.name&&!renameKeepsOldMarks(s.name,n)){
    const old=await api.getDocs(api.query(col('marks'),api.where('subjectId','==',s.id),api.limit(1)));
    if(!old.empty)throw Error('यस विषयमा पुराना अङ्क छन्। नाम पूरै बदल्दा ती Report मा देखिँदैनन्, त्यसैले नाम बदल्न मिल्दैन। Credit Hour भने बदल्न मिल्छ।');
   }
   await api.updateDoc(ref('subjects',s.id),{name:n,creditHour:c});
  }
  closeEditor();await load();status(isNew?'नयाँ विषय थपियो। अब हरेक परीक्षाको सेटिङ थप्नुहोस्।':'विषय अद्यावधिक भयो।');
 });
 editor(isNew?'कक्षा '+cls+' — नयाँ विषय':'विषय सम्पादन — '+s.name,field('विषयको नाम',name),field('Credit Hour',credit),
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
  hint?el('p',{class:'meta'},termLabel(hint.from)+' को सेटिङबाट भरिएको छ। आवश्यक भए पूर्णाङ्क बदलेर सेभ गर्नुहोस्।'):(!existing&&!primary?el('p',{class:'meta'},'V46/NEB ढाँचाबाट भरिएको छ। आवश्यक भए बदल्नुहोस्।'):''),...body,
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
 const elective=['9','10'].includes(cls)?await maybeGet(ref('elective_roster_manifests',cls+'_'+s.id)):null;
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
 ({auth,authSdk,db,api}=await connectSchoolFirebase());
 try{schoolId=validateSchoolId(schoolRouteHint(location.search))}catch{schoolId=null}
 if(!auth.currentUser||!schoolId){$('signin').hidden=false;status('');return}
 await guard();
 actor={uid:auth.currentUser.uid,role:'school_admin',schoolId,active:true};
 try{startVerifiedSchoolActivity()}catch{}
 bindVerifiedModuleActivity?.({uid:actor.uid,schoolId,role:'school_admin'},()=>true);
 const hint=new URLSearchParams(location.search).get('classId');
 if(hint&&[...$('cls').options].some(o=>o.value===hint))$('cls').value=hint;
 $('app').hidden=false;
 $('cls').onchange=()=>{closeEditor();run('लोड गर्दै',load)};
 $('reload').onclick=()=>run('लोड गर्दै',load);
 $('addSubject').onclick=()=>openSubject(null);
 await run('लोड गर्दै',load);
}
start().catch(e=>{status('खोल्न सकिएन: '+neError(e));$('signin').hidden=false});
