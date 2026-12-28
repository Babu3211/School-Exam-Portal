// Subject Management for Classes 9 to 12: add the usual subjects in one step, and tick who takes which.
import {nebKey} from './neb-subject-catalog.mjs';
import {STREAMS,TECHNICAL_CHOICE_910,streamGroups,technicalSubjects,streamOf,generalStreams,OPTIONAL_SUBJECTS_OF_A_STUDENT} from './stream-subject-catalog.mjs';
import {planUpperRosters,upperRosterRef,upperRosterIds} from './upper-subject-roster.mjs';
import {loadDisplayClassRoster} from './draft-roster-source.mjs';
import {createSchoolSubject} from './subject-create-service.mjs';
import {isUpperClass} from './class-scope.mjs';
import {electiveSlotForSubject,isNotTaken,NOT_TAKEN} from './elective-roster-review.mjs';
import {saveOptionalChoices,savedInEarlierChoice} from './optional-subjects-panel.mjs';
import {electiveOptionsForClass} from './student-elective-options.mjs';
import {loadCompleteClassRoster} from './complete-class-roster.mjs';
import {MAIN_TERMS,buildSettings,newSubjectId,np,partTemplates} from './subject-manager-core.mjs';
import {studentDisplayName} from './student-display-name.mjs';
import {rollOrSymbol} from './v46-ledger-layout.mjs';
import {byStudentName} from './class-roll.mjs';
const TERMS=MAIN_TERMS;
// ctx: {el,db,api,actor,schoolId,view,run,load,status,editor,closeEditor}
export function upperSubjectButtons(ctx){
 const {el,view,run}=ctx;
 return el('div',{class:'row upper-actions'},
  chooseSubjectsButton(ctx),
  ...(view.subjects.length?[el('button',{type:'button',id:'chooseStudentSubjects',onclick:()=>run('विद्यार्थीको विषय खोल्दै',()=>openChoices(ctx))},'Subjects of Each Student')]:[]));
}
const chooseSubjectsButton=ctx=>ctx.el('button',{type:'button',id:'addNebSubjects',onclick:()=>openNebSubjects(ctx)},'+ Choose Class '+(isUpperClass(ctx.view.cls)?'11/12':'9/10')+' Subjects');
// Classes 9/10: Optional I/II have their own table; who follows which stream is asked only where another stream runs.
export function streamButtons910(ctx){
 const {view,run}=ctx,other=otherStreamKeys(view.cls);
 return [chooseSubjectsButton(ctx),...(view.subjects.some(s=>s.active===true&&other.has(nebKey(s.name)))?[ctx.el('button',{type:'button',id:'chooseStudentStreams',onclick:()=>run('विद्यार्थीको Stream खोल्दै',()=>openChoices(ctx))},'Stream of Each Student')]:[])];
}
export function otherStreamKeys(cls){
 const general=new Set(streamGroups(cls,'General')[0].subjects.map(s=>nebKey(s.name)));
 return new Set([...streamGroups(cls,'Technical').flatMap(g=>technicalSubjects(cls,g.name)),...TECHNICAL_CHOICE_910,...streamGroups(cls,'Traditional').flatMap(g=>g.subjects)].map(s=>nebKey(s.name)).filter(k=>!general.has(k)));
}
// "Optional I: Economics", "Opt. I - Economics" and "Optional I Economics" are one subject.
const pickKey=name=>(electiveSlotForSubject(name)??'')+nebKey(electiveSlotForSubject(name)?name.replace(/^\s*opt(?:ional|\.)?\s*(?:ii|i|2|1)\s*[:.\-–—]?\s*/i,''):name);
function openNebSubjects({el,db,api,actor,schoolId,view,run,load,status,editor,closeEditor}){
 const cls=view.cls,upper=isUpperClass(cls),have=new Set(view.subjects.map(s=>pickKey(s.name))),picks=new Map(),terms=[];
 // Names used before the full list: the same subject is not offered a second time.
 for(const [was,now] of [['Social Studies and Life Skills','Social Studies and Life Skills Education'],['Mass Communication','Mass Communication and Journalism'],['Jurisprudence and Legal Theory','Jurisprudence and Legal Theories']])if(have.has(pickKey(was)))have.add(pickKey(now));
 // One tick for one subject, also where several groups share it.
 const pick=s=>{
  const box=el('input',{type:'checkbox'}),known=picks.get(s.name)??{subject:s,on:false,boxes:[]};picks.set(s.name,known);known.boxes.push(box);
  box.onchange=()=>{known.on=box.checked;for(const b of known.boxes)b.checked=box.checked};
  const label=el('label',{class:'neb-pick'},box,el('span',{},s.name),el('small',{},[s.creditHour===null?'':'CH '+np(s.creditHour),s.theory===null?'':'TH '+np(s.theory)+' / IN '+np(s.internal)].filter(Boolean).join(' · ')));
  // Not settled by the official sources: the school writes it, nothing is guessed.
  const ask=(key,text)=>{const input=el('input',{type:'number',min:'0',step:'any','aria-label':s.name+' — '+text});input.oninput=()=>{known.typed={...known.typed,[key]:input.value}};return el('label',{class:'neb-ask'},text+' ',input)};
  const split=()=>{const box=el('select',{'aria-label':s.name+' — Full Marks'},...[['','Full Marks…'],['75','TH 75 / IN 25'],['50','TH 50 / IN 50']].map(([v,t])=>el('option',{value:v},t)));box.onchange=()=>{known.typed={theory:box.value,internal:box.value&&String(100-Number(box.value))}};return el('label',{class:'neb-ask'},box)};
  const asked=!upper&&s.theory===null?[split()]:[...(s.creditHour===null?[ask('creditHour','Credit Hour')]:[]),...(s.theory===null?[ask('theory','Theory'),ask('internal','Internal / Practical')]:[])];
  if(!asked.length)return label;
  const more=el('div',{class:'neb-more'},...asked),was=box.onchange;more.hidden=true;box.onchange=()=>{was();more.hidden=!box.checked};
  return el('div',{},label,more);
 };
 const fields=(name,subjects,all)=>{
  const left=subjects.filter(s=>!have.has(pickKey(s.name)));if(!left.length)return '';
  const set=el('fieldset',{class:'neb-group'},el('legend',{},name),...left.map(pick));
  if(all)set.append(el('button',{type:'button',class:'light',onclick:()=>{const boxes=[...set.querySelectorAll('input[type=checkbox]')],on=boxes.some(b=>!b.checked);for(const b of boxes){b.checked=on;b.onchange()}}},'Select All'));
  return set;
 };
 // One stream at a time, each technical group being one, as in a school's own list. A technical group has fixed
 // subjects, so all of them come ticked. Only what is shown is added: ticks of a stream left behind are taken off.
 const optionalNames=g=>!upper&&/^Optional /.test(g.name)?g.subjects.map(s=>({...s,name:g.name+': '+s.name})):g.subjects;
 const technical=streamGroups(cls,'Technical'),general=generalStreams(cls),choices=STREAMS.flatMap(s=>s==='Technical'?technical.map(g=>g.name):s==='General'?[s,...general.map(g=>g.name)]:[s]);
 const part=Object.fromEntries(choices.map(name=>{
  const group=technical.find(g=>g.name===name),usual=general.find(g=>g.name===name),sets=usual?[fields(name,[...usual.compulsory,...usual.fixed],false),fields('Optional: choose what the school teaches',[...usual.options,...usual.other],false)]:group?[fields(name,technicalSubjects(cls,name),true),...(upper?[]:[fields('In Place of Social Studies',TECHNICAL_CHOICE_910,false)])]:streamGroups(cls,name).map(g=>fields(g.name,optionalNames(g),false));
  return [name,el('div',{'data-stream':name},...(sets.some(Boolean)?sets:[el('p',{class:'meta'},'यो Stream का सबै विषय यो कक्षामा थपिइसकेका छन्।')]))];
 }));
 const option=s=>el('option',{value:s},s),choose=el('select',{id:'subjectStream'},option('General'),...(general.length?[el('optgroup',{label:'General: by Stream'},...general.map(g=>option(g.name)))]:[]),el('optgroup',{label:'Technical'},...technical.map(g=>option(g.name))),...STREAMS.filter(s=>!['General','Technical'].includes(s)).map(option));
 const show=()=>{
  for(const [s,box] of Object.entries(part))box.hidden=s!==choose.value;
  for(const p of picks.values())if(p.on){p.on=false;for(const b of p.boxes){b.checked=false;b.onchange()}}
  if([...technical,...general].some(g=>g.name===choose.value)){const first=part[choose.value].querySelector('fieldset');if(first?.querySelector('legend').textContent===choose.value)for(const b of first.querySelectorAll('input[type=checkbox]')){b.checked=true;b.onchange()}}
 };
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
    const data=buildSettings({schoolId,classId:cls,subjectId:id,examId,parts:upper?[{name:'Theory',fullMarks:s.theory},...(s.internal?[{name:'Internal / Practical',fullMarks:s.internal}]:[])]:partTemplates(cls,s.internal===50?'Computer':'Nepali',examId)}),r=api.doc(db,'schools',schoolId,'mark_settings',data.id);
    await api.runTransaction(db,async tx=>{if(!(await tx.get(r)).exists())tx.set(r,data)});
   }
  }
  closeEditor();await load();status(np(chosen.length)+' विषय थपियो। सबै विद्यार्थीले नपढ्ने विषय भए "'+(upper?'Subjects of Each Student':chosen.some(s=>electiveSlotForSubject(s.name))?'Optional Subjects of Each Student':'Stream of Each Student')+'" मा छान्नुहोस्।');
 });
 editor('Class '+cls+' — Choose Subjects',el('p',{class:'meta'},'CH = Credit Hour, TH = Theory, IN = Internal / Practical। थपेपछि पूर्णाङ्क र Credit Hour बदल्न मिल्छ। सूचीमा नभएको विषय "+ New Subject" बाट थप्नुहोस्।'),...body,termRow,
  el('div',{class:'row'},save,el('button',{type:'button',class:'light',onclick:closeEditor},'Cancel')));
}
async function openChoices({el,db,api,auth,actor,schoolId,view,run,load,status,editor,closeEditor}){
 const cls=view.cls,upper=isUpperClass(cls),subjects=view.subjects.filter(s=>s.active===true&&(upper||!electiveSlotForSubject(s.name)));
 // Classes 9/10: Optional I/II is the student's own choice, kept on the student record.
 const optional=upper?null:electiveOptionsForClass(cls,view.subjects),slots=upper?[]:Object.keys(optional).filter(k=>optional[k].length);
 const roster=upper?await loadDisplayClassRoster({db,api,actor,schoolId,classId:cls}):await loadCompleteClassRoster({db,api:{...api,getDocs:api.getDocsFromServer},actor,schoolId,classId:cls,activeOnly:true,maxStudents:1500});
 if(!roster.students.length)throw Error('यो कक्षामा विद्यार्थी छैनन्। पहिले विद्यार्थी थप्नुहोस्।');
 const read=async()=>new Map((await Promise.all(subjects.map(async s=>{const d=await api.getDocFromServer(upperRosterRef(api,db,schoolId,cls,s.id));return d.exists()?[s.id,{...d.data(),ids:upperRosterIds(d.data(),{schoolId,classId:cls,subjectId:s.id})}]:null}))).filter(Boolean));
 const existing=await read(),students=[...roster.students].sort(byStudentName);
 const boxes=new Map(subjects.map(s=>[s.id,new Map()])),counts=new Map();
 const count=s=>{counts.get(s.id).textContent=np([...boxes.get(s.id).values()].filter(b=>b.checked).length)};
 // The stream is not stored apart: it is the subjects a student takes. Choosing one ticks its subjects.
 const groups=streamGroups(cls,'Technical').filter(g=>g.subjects.some(x=>subjects.some(s=>nebKey(s.name)===nebKey(x.name)))),byKey=new Map(subjects.map(s=>[nebKey(s.name),s])),streams=new Map();
 // Classes 11/12: Science, Commerce ... where the class teaches their subjects.
 const usual=generalStreams(cls).map(g=>{const ids=list=>list.map(x=>byKey.get(nebKey(x.name))?.id).filter(Boolean);return {name:g.name,compulsory:ids(g.compulsory),fixed:ids(g.fixed),options:ids(g.options),other:ids(g.other),all:g.fixed.length}}).filter((g,_,all)=>g.all?g.fixed.length===g.all:g.options.some(id=>!all.some(o=>o!==g&&[...o.fixed,...o.options].includes(id))));
 const streamNames=[...usual.map(g=>g.name),...groups.map(g=>g.name)];
 const inGroup=new Map(groups.map(g=>[g.name,new Set(technicalSubjects(cls,g.name).map(x=>byKey.get(nebKey(x.name))?.id).filter(Boolean))]));
 const compulsory=new Set(streamGroups(cls,'General')[0].subjects.map(x=>byKey.get(nebKey(x.name))?.id).filter(Boolean)),technical=new Set([...[...inGroup.values()].flatMap(x=>[...x]),...(upper?[]:TECHNICAL_CHOICE_910.map(x=>byKey.get(nebKey(x.name))?.id).filter(Boolean))].filter(id=>!compulsory.has(id)));
 // A technical subject just added has no list yet. Nobody is put in it by itself: a student starts as General (or stays
 // in the saved group), and only the Technical ones are chosen. (Once saved, a technical subject keeps its list, also when all take it.)
 let preset=0;const touched=new Set();
 const startsWithout=st=>{
  const listed=s=>existing.get(s)?.ids,own=[...inGroup].find(([,ids])=>[...ids].some(id=>technical.has(id)&&listed(id)?.includes(st.id)));
  const general=!own&&!(slots.length>0&&slots.every(k=>isNotTaken(st[k])));
  return id=>technical.has(id)&&!existing.has(id)&&(own?!own[1].has(id):general);
 };
 const follow=id=>{const box=streams.get(id);if(box)box.value=streamOf(cls,subjects.filter(s=>boxes.get(s.id).get(id).checked).map(s=>s.name),nebKey)};
 // A stream of 11/12 ticks its fixed subjects; the rest only when there is nothing to choose between.
 const openChoice=g=>g.options.length>OPTIONAL_SUBJECTS_OF_A_STUDENT-g.fixed.length;
 const setUsual=(id,g)=>{const on=new Set([...g.compulsory,...(g.compulsory.length<3?g.other:[]),...g.fixed,...(openChoice(g)?[]:g.options)]);for(const s of subjects){boxes.get(s.id).get(id).checked=on.has(s.id);count(s)}
  status(openChoice(g)&&g.fixed.length<OPTIONAL_SUBJECTS_OF_A_STUDENT?g.name+': '+g.options.map(x=>subjects.find(s=>s.id===x).name).join(', ')+' मध्ये '+np(OPTIONAL_SUBJECTS_OF_A_STUDENT-g.fixed.length)+' विषयमा चिन्ह लगाउनुहोस्।':'')};
 const setStream=(id,name)=>{const g=usual.find(x=>x.name===name);if(g)return setUsual(id,g);for(const s of subjects){const b=boxes.get(s.id).get(id);if(name!=='General')b.checked=inGroup.get(name).has(s.id);else if(technical.has(s.id))b.checked=false;else if(compulsory.has(s.id))b.checked=true;count(s)}};
 // One choice for the whole class, for a class where all or nearly all follow the same stream.
 const setAll=()=>{const box=el('select',{id:'streamForAll','aria-label':'Set Stream for All'},...['','General',...streamNames].map(n=>el('option',{value:n},n||'Set All…')));box.onchange=()=>{if(!box.value)return;for(const [id,one] of streams){touched.add(id);one.value=box.value;setStream(id,box.value)}box.value=''};return box};
 const table=el('table',{class:'v46 choices'}),head=el('tr',{},el('th',{},'Student'),...(streamNames.length?[el('th',{},'Stream',setAll())]:[]));
 for(const s of subjects){
  const n=el('small'),all=el('button',{type:'button',class:'light all','aria-label':s.name+' सबैलाई',onclick:()=>{const list=[...boxes.get(s.id).values()],on=list.some(b=>!b.checked);for(const b of list)b.checked=on;count(s);for(const id of boxes.get(s.id).keys())follow(id)}},'All');
  counts.set(s.id,n);head.append(el('th',{},el('span',{},s.name),n,all));
 }
 const tb=el('tbody');
 for(const st of students){
  const no=rollOrSymbol(st),tr=el('tr',{},el('th',{scope:'row'},(no?no+'. ':'')+studentDisplayName(st)));
  if(streamNames.length){const box=el('select',{'aria-label':studentDisplayName(st)+' — Stream'},...['General',...streamNames].map(n=>el('option',{value:n},n)));box.onchange=()=>{touched.add(st.id);setStream(st.id,box.value)};streams.set(st.id,box);tr.append(el('td',{},box))}
  const without=startsWithout(st);
  for(const s of subjects){const b=el('input',{type:'checkbox','aria-label':studentDisplayName(st)+' — '+s.name});b.checked=existing.has(s.id)?existing.get(s.id).ids.includes(st.id):!without(s.id);if(!existing.has(s.id)&&!b.checked)preset++;b.onchange=()=>{count(s);follow(st.id)};boxes.get(s.id).set(st.id,b);tr.append(el('td',{},b))}
  tb.append(tr);follow(st.id);
 }
 table.append(el('thead',{},head),tb);for(const s of subjects)count(s);
 const save=el('button',{type:'button',id:'saveStudentSubjects'},'विद्यार्थीको विषय सेभ गर्नुहोस्');
 save.onclick=()=>run('सेभ गर्दै',async()=>{
  const manifest=(await api.getDocFromServer(api.doc(db,'schools',schoolId,'class_roster_manifests',cls))).data();
  if(manifest?.classId!==cls||manifest.ids.length!==students.length||students.some(s=>!manifest.ids.includes(s.id)))throw Error('विद्यार्थी सूची बदलियो। फेरि खोल्नुहोस्।');
  const chosen=new Map(subjects.map(s=>[s.id,[...boxes.get(s.id)].filter(([,b])=>b.checked).map(([id])=>id)]));
  // A stream chosen but its optional subjects left open would lose a subject without anybody noticing.
  const open=students.filter(st=>{const g=usual.find(x=>x.name===streams.get(st.id)?.value);return g&&touched.has(st.id)&&openChoice(g)&&[...g.fixed,...g.options].filter(id=>boxes.get(id).get(st.id).checked).length<OPTIONAL_SUBJECTS_OF_A_STUDENT});
  if(open.length)throw Error('Optional विषय छान्न बाँकी: '+open.slice(0,5).map(studentDisplayName).join(', ')+(open.length>5?' …':''));
  const none=students.filter(st=>!subjects.some(s=>boxes.get(s.id).get(st.id).checked));
  if(none.length)throw Error('यी विद्यार्थीको एउटा पनि विषय छैन: '+none.slice(0,5).map(studentDisplayName).join(', '));
  const changes=slots.length?students.flatMap(st=>{
   const out=(streams.get(st.id)?.value??'General')!=='General',next={},seen={},moved=[];
   for(const slot of slots){const now=st[slot]??'';if(out===isNotTaken(now))continue;next[slot]=out?NOT_TAKEN:'';seen[slot]=now;const was=optional[slot].find(o=>o.name===now);if(was)moved.push(was)}
   return Object.keys(next).length?[{studentId:st.id,name:studentDisplayName(st),next,seen,moved}]:[];
  }):[];
  const marks=await savedInEarlierChoice({db,api,schoolId,classId:cls,changes});
  if(marks.length&&!window.confirm('यी विद्यार्थीको Optional विषयमा अङ्क Save भइसकेको छ:\n\n'+marks.slice(0,15).join('\n')+'\n\nStream बदलेपछि त्यो अङ्क Ledger र Grade Sheet मा देखिँदैन। बदल्ने?')){status('Save भएन।');return}
  const plan=planUpperRosters({classId:cls,manifest,subjects,chosen,existing:await read(),keep:technical});
  for(let i=0;i<plan.length;i+=5){
   const batch=api.writeBatch(db);
   for(const p of plan.slice(i,i+5)){const r=upperRosterRef(api,db,schoolId,cls,p.subjectId);
    if(p.remove)batch.delete(r);else batch.set(r,{schoolId,classId:cls,subjectId:p.subjectId,classVersion:manifest.version,version:p.version,ids:p.ids,updatedBy:actor.uid,updatedAt:api.serverTimestamp()})}
   await batch.commit();
  }
  if(!upper)await saveOptionalChoices({db,api,auth,actor,schoolId,classId:cls,changes});
  closeEditor();await load();status('कक्षा '+cls+' का विद्यार्थीको विषय सेभ भयो।');
 });
 editor('कक्षा '+cls+' — कुन विद्यार्थीले कुन विषय पढ्छ?',el('p',{class:'meta'},'पढ्ने विषयमा चिन्ह लगाउनुहोस्। सुरुमा सबैले सबै विषय पढ्ने मानिन्छ। Mark Entry, Ledger र Grade Sheet मा विद्यार्थीको आफ्नै विषय मात्र आउँछ।'+(upper?'':' Optional I र II अर्को तालिकामा छानिन्छ; Technical विद्यार्थीलाई त्यो चाहिँदैन। पछि विद्यार्थी थपिए यहाँ फेरि छान्नुहोस्।')),
  el('div',{class:'tw'},table),el('div',{class:'row'},save,el('button',{type:'button',class:'light',onclick:closeEditor},'Cancel')));
 status(preset?'General मा राखिएको छ। Technical पढ्ने विद्यार्थीको मात्र Stream बदलेर Save गर्नुहोस्।':'');
}
