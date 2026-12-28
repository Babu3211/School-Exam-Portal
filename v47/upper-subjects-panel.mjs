// Subject Management for Classes 11 and 12: add the usual subjects in one step, and tick who takes which.
import {nebKey} from './neb-subject-catalog.mjs';
import {STREAMS,streamGroups,technicalSubjects,streamOf} from './stream-subject-catalog.mjs';
import {planUpperRosters,upperRosterRef,upperRosterIds} from './upper-subject-roster.mjs';
import {loadDisplayClassRoster} from './draft-roster-source.mjs';
import {createSchoolSubject} from './subject-create-service.mjs';
import {MAIN_TERMS,buildSettings,newSubjectId,np} from './subject-manager-core.mjs';
import {studentDisplayName} from './student-display-name.mjs';
import {rollOrSymbol} from './v46-ledger-layout.mjs';
import {byStudentName} from './class-roll.mjs';
const TERMS=MAIN_TERMS;
// ctx: {el,db,api,actor,schoolId,view,run,load,status,editor,closeEditor}
export function upperSubjectButtons(ctx){
 const {el,view,run}=ctx;
 return el('div',{class:'row upper-actions'},
  el('button',{type:'button',id:'addNebSubjects',onclick:()=>openNebSubjects(ctx)},'+ Choose Class 11/12 Subjects'),
  ...(view.subjects.length?[el('button',{type:'button',id:'chooseStudentSubjects',onclick:()=>run('विद्यार्थीको विषय खोल्दै',()=>openChoices(ctx))},'Subjects of Each Student')]:[]));
}
function openNebSubjects({el,db,api,actor,schoolId,view,run,load,status,editor,closeEditor}){
 const cls=view.cls,have=new Set(view.subjects.map(s=>nebKey(s.name))),picks=new Map(),terms=[];
 // Names used before the full list: the same subject is not offered a second time.
 for(const [was,now] of [['Social Studies and Life Skills','Social Studies and Life Skills Education'],['Mass Communication','Mass Communication and Journalism'],['Jurisprudence and Legal Theory','Jurisprudence and Legal Theories']])if(have.has(nebKey(was)))have.add(nebKey(now));
 // One tick for one subject, also where several groups share it.
 const pick=s=>{
  const box=el('input',{type:'checkbox'}),known=picks.get(s.name)??{subject:s,on:false,boxes:[]};picks.set(s.name,known);known.boxes.push(box);
  box.onchange=()=>{known.on=box.checked;for(const b of known.boxes)b.checked=box.checked};
  const label=el('label',{class:'neb-pick'},box,el('span',{},s.name),el('small',{},[s.creditHour===null?'':'CH '+np(s.creditHour),s.theory===null?'':'TH '+np(s.theory)+' / IN '+np(s.internal)].filter(Boolean).join(' · ')));
  // Not settled by the official sources: the school writes it, nothing is guessed.
  const ask=(key,text)=>{const input=el('input',{type:'number',min:'0',step:'any','aria-label':s.name+' — '+text});input.oninput=()=>{known.typed={...known.typed,[key]:input.value}};return el('label',{class:'neb-ask'},text+' ',input)};
  const asked=[...(s.creditHour===null?[ask('creditHour','Credit Hour')]:[]),...(s.theory===null?[ask('theory','Theory'),ask('internal','Internal / Practical')]:[])];
  if(!asked.length)return label;
  const more=el('div',{class:'neb-more'},...asked),was=box.onchange;more.hidden=true;box.onchange=()=>{was();more.hidden=!box.checked};
  return el('div',{},label,more);
 };
 const fields=(name,subjects,all)=>{
  const left=subjects.filter(s=>!have.has(nebKey(s.name)));if(!left.length)return '';
  const set=el('fieldset',{class:'neb-group'},el('legend',{},name),...left.map(pick));
  if(all)set.append(el('button',{type:'button',class:'light',onclick:()=>{const boxes=[...set.querySelectorAll('input')],on=boxes.some(b=>!b.checked);for(const b of boxes){b.checked=on;b.onchange()}}},'Select All'));
  return set;
 };
 const part=Object.fromEntries(STREAMS.map(stream=>[stream,el('div',{'data-stream':stream},...streamGroups(cls,stream).map(g=>stream==='Technical'?fields(g.name,technicalSubjects(cls,g.name),true):fields(g.name,g.subjects,false)))]));
 const choose=el('select',{id:'subjectStream'},...STREAMS.map(s=>el('option',{value:s},s))),show=()=>{for(const [s,box] of Object.entries(part))box.hidden=s!==choose.value};
 choose.onchange=show;show();
 const body=[el('label',{},'Stream ',choose),...Object.values(part)];
 const termRow=el('fieldset',{class:'neb-group'},el('legend',{},'Also set full marks for these exams'),...TERMS.map(([t,label])=>{const box=el('input',{type:'checkbox'});box.checked=t!=='3rd';terms.push([box,t]);return el('label',{class:'neb-pick'},box,el('span',{},label))}));
 const save=el('button',{type:'button',id:'saveNebSubjects'},'Add Selected');
 save.onclick=()=>run('विषय थप्दै',async()=>{
  const chosen=[...picks.values()].filter(p=>p.on).map(p=>{
   const s={...p.subject};for(const key of ['creditHour','theory','internal'])if(s[key]===null){const v=p.typed?.[key];s[key]=v===undefined||v===''?NaN:Number(v)}
   if(!(s.creditHour>0&&s.creditHour<=20)||!(s.theory>0)||!(s.internal>=0))throw Error(s.name+' को Credit Hour र पूर्णाङ्क लेख्नुहोस्।');
   return s;
  }),exams=terms.filter(([b])=>b.checked).map(([,t])=>t);
  if(!chosen.length)throw Error('कम्तीमा एउटा विषय छान्नुहोस्।');
  const ids=new Set(view.subjects.map(s=>s.id));
  for(const s of chosen){
   const id=newSubjectId(cls,s.name,ids);ids.add(id);
   await createSchoolSubject({db,api,actor,schoolId,input:{id,name:s.name,class:cls,creditHour:s.creditHour,theoryFullMarks:s.theory,practicalFullMarks:s.internal}});
   for(const examId of exams){
    const data=buildSettings({schoolId,classId:cls,subjectId:id,examId,parts:[{name:'Theory',fullMarks:s.theory},...(s.internal?[{name:'Internal / Practical',fullMarks:s.internal}]:[])]}),r=api.doc(db,'schools',schoolId,'mark_settings',data.id);
    await api.runTransaction(db,async tx=>{if(!(await tx.get(r)).exists())tx.set(r,data)});
   }
  }
  closeEditor();await load();status(np(chosen.length)+' विषय थपियो। सबै विद्यार्थीले नपढ्ने विषय भए "Subjects of Each Student" मा छान्नुहोस्।');
 });
 editor('Class '+cls+' — Choose Subjects',el('p',{class:'meta'},'CH = Credit Hour, TH = Theory, IN = Internal / Practical। थपेपछि पूर्णाङ्क र Credit Hour बदल्न मिल्छ। सूचीमा नभएको विषय "+ New Subject" बाट थप्नुहोस्।'),...body,termRow,
  el('div',{class:'row'},save,el('button',{type:'button',class:'light',onclick:closeEditor},'Cancel')));
}
async function openChoices({el,db,api,actor,schoolId,view,run,load,status,editor,closeEditor}){
 const cls=view.cls,subjects=view.subjects.filter(s=>s.active===true);
 const roster=await loadDisplayClassRoster({db,api,actor,schoolId,classId:cls});
 if(!roster.students.length)throw Error('यो कक्षामा विद्यार्थी छैनन्। पहिले विद्यार्थी थप्नुहोस्।');
 const read=async()=>new Map((await Promise.all(subjects.map(async s=>{const d=await api.getDocFromServer(upperRosterRef(api,db,schoolId,cls,s.id));return d.exists()?[s.id,{...d.data(),ids:upperRosterIds(d.data(),{schoolId,classId:cls,subjectId:s.id})}]:null}))).filter(Boolean));
 const existing=await read(),students=[...roster.students].sort(byStudentName);
 const boxes=new Map(subjects.map(s=>[s.id,new Map()])),counts=new Map();
 const count=s=>{counts.get(s.id).textContent=np([...boxes.get(s.id).values()].filter(b=>b.checked).length)};
 // The stream is not stored apart: it is the subjects a student takes. Choosing one ticks its subjects.
 const groups=streamGroups(cls,'Technical').filter(g=>g.subjects.some(x=>subjects.some(s=>nebKey(s.name)===nebKey(x.name)))),byKey=new Map(subjects.map(s=>[nebKey(s.name),s])),streams=new Map();
 const inGroup=new Map(groups.map(g=>[g.name,new Set(technicalSubjects(cls,g.name).map(x=>byKey.get(nebKey(x.name))?.id).filter(Boolean))]));
 const compulsory=new Set(streamGroups(cls,'General')[0].subjects.map(x=>byKey.get(nebKey(x.name))?.id).filter(Boolean)),technical=new Set([...inGroup.values()].flatMap(x=>[...x]).filter(id=>!compulsory.has(id)));
 const follow=id=>{const box=streams.get(id);if(box)box.value=streamOf(cls,subjects.filter(s=>boxes.get(s.id).get(id).checked).map(s=>s.name),nebKey)};
 const setStream=(id,name)=>{for(const s of subjects){const b=boxes.get(s.id).get(id);if(name!=='General')b.checked=inGroup.get(name).has(s.id);else if(technical.has(s.id))b.checked=false;else if(compulsory.has(s.id))b.checked=true;count(s)}};
 const table=el('table',{class:'v46 choices'}),head=el('tr',{},el('th',{},'Student'),...(groups.length?[el('th',{},'Stream')]:[]));
 for(const s of subjects){
  const n=el('small'),all=el('button',{type:'button',class:'light all','aria-label':s.name+' सबैलाई',onclick:()=>{const list=[...boxes.get(s.id).values()],on=list.some(b=>!b.checked);for(const b of list)b.checked=on;count(s);for(const id of boxes.get(s.id).keys())follow(id)}},'All');
  counts.set(s.id,n);head.append(el('th',{},el('span',{},s.name),n,all));
 }
 const tb=el('tbody');
 for(const st of students){
  const no=rollOrSymbol(st),tr=el('tr',{},el('th',{scope:'row'},(no?no+'. ':'')+studentDisplayName(st)));
  if(groups.length){const box=el('select',{'aria-label':studentDisplayName(st)+' — Stream'},...['General',...groups.map(g=>g.name)].map(n=>el('option',{value:n},n)));box.onchange=()=>setStream(st.id,box.value);streams.set(st.id,box);tr.append(el('td',{},box))}
  for(const s of subjects){const b=el('input',{type:'checkbox','aria-label':studentDisplayName(st)+' — '+s.name});b.checked=!existing.has(s.id)||existing.get(s.id).ids.includes(st.id);b.onchange=()=>{count(s);follow(st.id)};boxes.get(s.id).set(st.id,b);tr.append(el('td',{},b))}
  tb.append(tr);follow(st.id);
 }
 table.append(el('thead',{},head),tb);for(const s of subjects)count(s);
 const save=el('button',{type:'button',id:'saveStudentSubjects'},'विद्यार्थीको विषय सेभ गर्नुहोस्');
 save.onclick=()=>run('सेभ गर्दै',async()=>{
  const manifest=(await api.getDocFromServer(api.doc(db,'schools',schoolId,'class_roster_manifests',cls))).data();
  if(manifest?.classId!==cls||manifest.ids.length!==students.length||students.some(s=>!manifest.ids.includes(s.id)))throw Error('विद्यार्थी सूची बदलियो। फेरि खोल्नुहोस्।');
  const chosen=new Map(subjects.map(s=>[s.id,[...boxes.get(s.id)].filter(([,b])=>b.checked).map(([id])=>id)]));
  const none=students.filter(st=>!subjects.some(s=>boxes.get(s.id).get(st.id).checked));
  if(none.length)throw Error('यी विद्यार्थीको एउटा पनि विषय छैन: '+none.slice(0,5).map(studentDisplayName).join(', '));
  const plan=planUpperRosters({classId:cls,manifest,subjects,chosen,existing:await read()});
  for(let i=0;i<plan.length;i+=5){
   const batch=api.writeBatch(db);
   for(const p of plan.slice(i,i+5)){const r=upperRosterRef(api,db,schoolId,cls,p.subjectId);
    if(p.remove)batch.delete(r);else batch.set(r,{schoolId,classId:cls,subjectId:p.subjectId,classVersion:manifest.version,version:p.version,ids:p.ids,updatedBy:actor.uid,updatedAt:api.serverTimestamp()})}
   await batch.commit();
  }
  closeEditor();await load();status('कक्षा '+cls+' का विद्यार्थीको विषय सेभ भयो।');
 });
 editor('कक्षा '+cls+' — कुन विद्यार्थीले कुन विषय पढ्छ?',el('p',{class:'meta'},'पढ्ने विषयमा चिन्ह लगाउनुहोस्। सुरुमा सबैले सबै विषय पढ्ने मानिन्छ। Mark Entry, Ledger र Grade Sheet मा विद्यार्थीको आफ्नै विषय मात्र आउँछ।'),
  el('div',{class:'tw'},table),el('div',{class:'row'},save,el('button',{type:'button',class:'light',onclick:closeEditor},'Cancel')));
 status('');
}
