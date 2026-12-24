// Subject Management for Classes 11 and 12: add the usual subjects in one step, and tick who takes which.
import {NEB_SUBJECT_GROUPS,nebKey,nebParts} from './neb-subject-catalog.mjs';
import {planUpperRosters,upperRosterRef,upperRosterIds} from './upper-subject-roster.mjs';
import {loadDisplayClassRoster} from './draft-roster-source.mjs';
import {createSchoolSubject} from './subject-create-service.mjs';
import {buildSettings,defaultSubjectMarks,newSubjectId,np} from './subject-manager-core.mjs';
import {studentDisplayName} from './student-display-name.mjs';
import {rollOrSymbol} from './v46-ledger-layout.mjs';
const TERMS=[['1st','पहिलो त्रैमासिक'],['2nd','दोस्रो त्रैमासिक'],['3rd','तेस्रो त्रैमासिक'],['final','वार्षिक']];
// ctx: {el,db,api,actor,schoolId,view,run,load,status,editor,closeEditor}
export function upperSubjectButtons(ctx){
 const {el,view,run}=ctx;
 return el('div',{class:'row upper-actions'},
  el('button',{type:'button',id:'addNebSubjects',onclick:()=>openNebSubjects(ctx)},'+ कक्षा ११/१२ का विषय छानेर थप्नुहोस्'),
  ...(view.subjects.length?[el('button',{type:'button',id:'chooseStudentSubjects',onclick:()=>run('विद्यार्थीको विषय खोल्दै',()=>openChoices(ctx))},'कुन विद्यार्थीले कुन विषय पढ्छ?')]:[]));
}
function openNebSubjects({el,db,api,actor,schoolId,view,run,load,status,editor,closeEditor}){
 const cls=view.cls,have=new Set(view.subjects.map(s=>nebKey(s.name))),picks=[],terms=[];
 const body=NEB_SUBJECT_GROUPS.filter(g=>g.subjects.some(s=>!have.has(nebKey(s.name)))).map(({group,subjects})=>el('fieldset',{class:'neb-group'},el('legend',{},group),...subjects.filter(s=>!have.has(nebKey(s.name))).map(s=>{
  const box=el('input',{type:'checkbox'});picks.push([box,s]);
  return el('label',{class:'neb-pick'},box,el('span',{},s.name),el('small',{},'CH '+np(s.creditHour)+' · TH '+np(s.theory)+' / IN '+np(s.internal)));
 })));
 const termRow=el('fieldset',{class:'neb-group'},el('legend',{},'यी परीक्षाको पूर्णाङ्क पनि राख्ने'),...TERMS.map(([t,label])=>{const box=el('input',{type:'checkbox'});box.checked=t!=='3rd';terms.push([box,t]);return el('label',{class:'neb-pick'},box,el('span',{},label))}));
 const save=el('button',{type:'button',id:'saveNebSubjects'},'छानेका विषय थप्नुहोस्');
 save.onclick=()=>run('विषय थप्दै',async()=>{
  const chosen=picks.filter(([b])=>b.checked).map(([,s])=>s),exams=terms.filter(([b])=>b.checked).map(([,t])=>t);
  if(!chosen.length)throw Error('कम्तीमा एउटा विषय छान्नुहोस्।');
  const ids=new Set(view.subjects.map(s=>s.id));
  for(const s of chosen){
   const id=newSubjectId(cls,s.name,ids);ids.add(id);
   await createSchoolSubject({db,api,actor,schoolId,input:{id,name:s.name,class:cls,creditHour:s.creditHour,...defaultSubjectMarks(cls,s.name)}});
   for(const examId of exams){
    const data=buildSettings({schoolId,classId:cls,subjectId:id,examId,parts:nebParts(s.name)}),r=api.doc(db,'schools',schoolId,'mark_settings',data.id);
    await api.runTransaction(db,async tx=>{if(!(await tx.get(r)).exists())tx.set(r,data)});
   }
  }
  closeEditor();await load();status(np(chosen.length)+' विषय थपियो। सबै विद्यार्थीले नपढ्ने विषय भए "कुन विद्यार्थीले कुन विषय पढ्छ?" मा छान्नुहोस्।');
 });
 editor('कक्षा '+cls+' — विषय छान्नुहोस्',el('p',{class:'meta'},'CH = Credit Hour, TH = Theory, IN = Internal / Practical। थपेपछि पूर्णाङ्क र Credit Hour बदल्न मिल्छ। सूचीमा नभएको विषय "+ नयाँ विषय" बाट थप्नुहोस्।'),...body,termRow,
  el('div',{class:'row'},save,el('button',{type:'button',class:'light',onclick:closeEditor},'रद्द')));
}
async function openChoices({el,db,api,actor,schoolId,view,run,load,status,editor,closeEditor}){
 const cls=view.cls,subjects=view.subjects.filter(s=>s.active===true);
 const roster=await loadDisplayClassRoster({db,api,actor,schoolId,classId:cls});
 if(!roster.students.length)throw Error('यो कक्षामा विद्यार्थी छैनन्। पहिले विद्यार्थी थप्नुहोस्।');
 const read=async()=>new Map((await Promise.all(subjects.map(async s=>{const d=await api.getDocFromServer(upperRosterRef(api,db,schoolId,cls,s.id));return d.exists()?[s.id,{...d.data(),ids:upperRosterIds(d.data(),{schoolId,classId:cls,subjectId:s.id})}]:null}))).filter(Boolean));
 const existing=await read(),students=[...roster.students].sort((a,b)=>(Number(rollOrSymbol(a))||1e9)-(Number(rollOrSymbol(b))||1e9)||studentDisplayName(a).localeCompare(studentDisplayName(b),'en'));
 const boxes=new Map(subjects.map(s=>[s.id,new Map()])),counts=new Map();
 const count=s=>{counts.get(s.id).textContent=np([...boxes.get(s.id).values()].filter(b=>b.checked).length)};
 const table=el('table',{class:'v46 choices'}),head=el('tr',{},el('th',{},'विद्यार्थी'));
 for(const s of subjects){
  const n=el('small'),all=el('button',{type:'button',class:'light all','aria-label':s.name+' सबैलाई',onclick:()=>{const list=[...boxes.get(s.id).values()],on=list.some(b=>!b.checked);for(const b of list)b.checked=on;count(s)}},'सबै');
  counts.set(s.id,n);head.append(el('th',{},el('span',{},s.name),n,all));
 }
 const tb=el('tbody');
 for(const st of students){
  const no=rollOrSymbol(st),tr=el('tr',{},el('th',{scope:'row'},(no?no+'. ':'')+studentDisplayName(st)));
  for(const s of subjects){const b=el('input',{type:'checkbox','aria-label':studentDisplayName(st)+' — '+s.name});b.checked=!existing.has(s.id)||existing.get(s.id).ids.includes(st.id);b.onchange=()=>count(s);boxes.get(s.id).set(st.id,b);tr.append(el('td',{},b))}
  tb.append(tr);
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
  el('div',{class:'tw'},table),el('div',{class:'row'},save,el('button',{type:'button',class:'light',onclick:closeEditor},'रद्द')));
}
