// Classes 9 and 10: which optional subject each student takes, the whole class in one table with one Save.
// A student's choice is optionalSubject1/2 on the student record; the lists used by Marks Entry follow from it.
// No mark is written or deleted here: marks saved in an earlier choice stay in that subject's ledger.
import {electiveOptionsForClass} from './student-elective-options.mjs';
import {refreshElectiveRosterManifests} from './elective-roster-manifest.mjs';
import {loadCompleteClassRoster} from './complete-class-roster.mjs';
import {isNotTaken} from './elective-roster-review.mjs';
import {completeClassDraftId} from './complete-class-draft-document.mjs';
import {savedRowIds} from './class-scope.mjs';
import {MAIN_TERMS,np} from './subject-manager-core.mjs';
import {studentDisplayName} from './student-display-name.mjs';
import {byStudentName} from './class-roll.mjs';
import {legacySettingsSubjectKey} from './preview-v46-mark-settings-migration.mjs';
export const OPTIONAL_SLOTS=Object.freeze([['optionalSubject1','Optional I'],['optionalSubject2','Optional II']]);
const OPEN='__open__'; // nothing usable chosen yet
const norm=v=>typeof v==='string'?v.normalize('NFC').trim().toLowerCase().replace(/\s+/g,' '):'';
export const hasOptionalChoices=classId=>['9','10'].includes(classId);
// What each student has now: known = a subject of today's list, otherwise the text kept on the record.
export function reviewOptionalChoices({students,options}){
 return students.map(st=>({id:st.id,name:studentDisplayName(st),slots:Object.fromEntries(OPTIONAL_SLOTS.map(([slot])=>{
  const seen=typeof st[slot]==='string'?st[slot]:'',known=options[slot].find(o=>norm(o.name)===norm(seen))??null;
  return [slot,{seen,known,open:isNotTaken(seen)?false:options[slot].length?!known:!!norm(seen)}];
 }))}));
}
// picked: student id -> {slot: subject name}. Only real changes are returned.
export function planOptionalChoices({rows,options,picked}){
 const changes=[];
 for(const row of rows){
  const next={},seen={},moved=[];
  for(const [slot] of OPTIONAL_SLOTS){
   const value=picked.get(row.id)?.[slot],now=row.slots[slot];
   if(value===undefined||value===now.seen||now.known&&value===now.known.name)continue;
   if(value===''?options[slot].length>0:!options[slot].some(o=>o.name===value))throw Error('विषय सूची बदलियो। फेरि खोल्नुहोस्।');
   next[slot]=value;seen[slot]=now.seen;if(now.known)moved.push(now.known);
  }
  if(Object.keys(next).length)changes.push({studentId:row.id,name:row.name,next,seen,moved});
 }
 return changes;
}
// The subject each student took in the First Term of the earlier portal: its marks say it; without marks, the
// choice kept on the student record under another spelling. More than one subject in a group is left to the Admin.
// Returns student id -> {slot: subject name}.
const OLD_FIELDS={optionalSubject1:['optionalSubject1','optionalI','optionalFirstSubject'],optionalSubject2:['optionalSubject2','optionalII','optionalSecondSubject']};
export function earlierOptionalChoices({classId,students,options,records}){
 const key=name=>typeof name==='string'&&name.trim()?legacySettingsSubjectKey(name,classId):null,result=new Map();
 for(const [slot] of OPTIONAL_SLOTS){
  const list=options[slot].map(o=>({...o,key:key(o.name)})),byKey=k=>{const same=k?list.filter(o=>o.key===k):[];return same.length===1?same[0]:null};
  const one=rows=>{const found=new Set(rows.map(r=>(list.find(o=>o.id===r.subjectId)??byKey(key(r.subject)))?.name).filter(Boolean));return found.size===1?[...found][0]:found.size?null:undefined};
  for(const st of students){
   const rows=records.filter(r=>r.studentId===st.id);let name=one(rows);
   if(name===null)name=one(rows.filter(r=>r.isAbsent!==true));
   if(name===undefined)name=OLD_FIELDS[slot].map(f=>byKey(key(st[f]))?.name).find(Boolean);
   if(name)result.set(st.id,{...result.get(st.id),[slot]:name});
  }
 }
 return result;
}
// All choices together or none of them; a record changed meanwhile by someone else stops the Save.
export async function saveOptionalChoices({db,api,auth,actor,schoolId,classId,changes,check=()=>{}}){
 if(changes.length)await api.runTransaction(db,async tx=>{
  const refs=changes.map(c=>api.doc(db,'schools',schoolId,'students',c.studentId)),now=await Promise.all(refs.map(r=>tx.get(r)));check();
  changes.forEach((c,i)=>{
   const d=now[i].exists()?now[i].data():null;
   if(d?.schoolId!==schoolId||d.class!==classId||Object.keys(c.next).some(slot=>(d[slot]??'')!==c.seen[slot]))throw Error('विद्यार्थीको विवरण भर्खरै बदलियो। फेरि खोल्नुहोस्।');
  });
  changes.forEach((c,i)=>tx.update(refs[i],c.next));
 },{maxAttempts:2});
 check();
 // Students still without a choice are reported on the screen; the lists of the others are written all the same.
 try{await refreshElectiveRosterManifests({db,api,auth,actor,schoolId,classId,check});return {complete:true}}
 catch(e){if(e?.code!=='smss/elective-selection-incomplete')throw e;return {complete:false}}
}
// Students who move away from a subject where they already have saved marks.
export async function savedInEarlierChoice({db,api,schoolId,classId,changes}){
 const found=[],subjects=new Map(changes.flatMap(c=>c.moved.map(s=>[s.id,s.name])));
 await Promise.all([...subjects].flatMap(([subjectId,subject])=>MAIN_TERMS.map(async([examId,label])=>{
  const s=await api.getDocFromServer(api.doc(db,'schools',schoolId,'spark_reviewed_class_saves',completeClassDraftId({classId,subjectId,examId})));
  if(!s.exists())return;
  const ids=new Set(savedRowIds(s.data().draft));
  for(const c of changes)if(ids.has(c.studentId)&&c.moved.some(x=>x.id===subjectId))found.push(c.name+' — '+subject+' ('+label+')');
 })));
 return found.sort();
}
// The column already says Optional I or II.
export const shortName=name=>name.replace(/^\s*optional\s+(?:ii|i)\s*[:\-–—]\s*(?=\S)/i,'');
// ctx: the same as the Class 11/12 panel, with auth.
export function optionalSubjectButton(ctx){
 return ctx.el('button',{type:'button',id:'chooseStudentSubjects',onclick:()=>ctx.run('विद्यार्थीको Optional Subject खोल्दै',()=>openOptional(ctx))},'Optional Subjects of Each Student');
}
async function openOptional({el,db,api,auth,actor,schoolId,view,run,load,status,editor,closeEditor}){
 const cls=view.cls,options=electiveOptionsForClass(cls,view.subjects);
 if(OPTIONAL_SLOTS.every(([slot])=>!options[slot].length))throw Error('यो कक्षामा Optional विषय छैन। "+ New Subject" बाट "Optional I: ..." वा "Optional II: ..." नामको विषय थप्नुहोस्।');
 const [roster,old]=await Promise.all([loadCompleteClassRoster({db,api:{...api,getDocs:api.getDocsFromServer},actor,schoolId,classId:cls,activeOnly:true,maxStudents:1500}),
  api.getDocsFromServer(api.query(api.collection(db,'schools',schoolId,'marks'),api.where('class','==',cls),api.where('term','==','1st'),api.limit(3001)))]);
 if(!roster.students.length)throw Error('यो कक्षामा विद्यार्थी छैनन्। पहिले विद्यार्थी थप्नुहोस्।');
 const earlier=earlierOptionalChoices({classId:cls,students:roster.students,options,records:old.docs.length>3000?[]:old.docs.map(d=>d.data())});
 const rows=reviewOptionalChoices({students:[...roster.students].sort(byStudentName),options});
 // A group without subjects is shown only when a student still has something written in it.
 const columns=OPTIONAL_SLOTS.filter(([slot])=>options[slot].length||rows.some(r=>r.slots[slot].seen)),selects=new Map(rows.map(r=>[r.id,{}]));
 const left=el('p',{class:'meta',id:'optionalLeft'});
 const mark=()=>{
  let n=0;
  for(const r of rows){let open=false;for(const [slot] of columns){const s=selects.get(r.id)[slot],miss=s.selectedOptions[0].hasAttribute('data-open');s.closest('td').classList.toggle('open-choice',miss);open||=miss}if(open)n++}
  left.textContent=n?np(n)+' जनाको विषय छान्न बाँकी छ (पहेँलो)।':'सबै विद्यार्थीको विषय छानिएको छ।';
 };
 const choice=(value,text,open)=>el('option',{value,...(open?{'data-open':''}:{})},text);
 const head=el('tr',{},el('th',{},'Student'));
 for(const [slot,label] of columns){
  const th=el('th',{},el('span',{},label));
  if(options[slot].length){
   const all=el('select',{'aria-label':label+' — Fill Empty'},choice('','Fill Empty…'),...options[slot].map(o=>choice(o.name,shortName(o.name))));
   all.onchange=()=>{if(all.value)for(const r of rows){const s=selects.get(r.id)[slot];if(s.selectedOptions[0].hasAttribute('data-open'))s.value=all.value}all.value='';mark()};
   th.append(all);
  }
  head.append(th);
 }
 const body=el('tbody');
 rows.forEach((r,i)=>{
  const tr=el('tr',{},el('th',{scope:'row'},(i+1)+'. '+r.name));
  for(const [slot,label] of columns){
   const now=r.slots[slot],s=el('select',{'aria-label':r.name+' — '+label});
   if(now.open)s.append(choice(OPEN,now.seen?now.seen+' (not in the subject list)':'Select Subject',true));
   if(isNotTaken(now.seen))s.append(choice(now.seen,now.seen));
   if(!options[slot].length)s.append(choice('','None'));
   for(const o of options[slot])s.append(choice(o.name,shortName(o.name)));
   s.value=now.open?OPEN:now.known?.name??(isNotTaken(now.seen)?now.seen:'');s.onchange=mark;selects.get(r.id)[slot]=s;tr.append(el('td',{},s));
  }
  body.append(tr);
 });
 // Empty choices are filled from the First Term at once; a choice made here changes only by the button.
 const other=[];let filled=0;
 for(const r of rows){
  let any=false;
  for(const [slot] of columns){
   const name=earlier.get(r.id)?.[slot],now=r.slots[slot],s=selects.get(r.id)[slot];if(!name)continue;
   if(now.open){s.value=name;any=true}else if(now.known&&now.known.name!==name)other.push([s,name,r.id]);
  }
  if(any)filled++;
 }
 const differ=new Set(other.map(x=>x[2])).size,note=el('p',{class:'meta',id:'optionalFilled'},filled?np(filled)+' जनाको बाँकी विषय First Term मा जे थियो त्यही राखियो। मिल्यो भने Save थिच्नुहोस्।':'');note.hidden=!filled;
 const same=el('button',{type:'button',class:'light',id:'sameAsFirstTerm',onclick:()=>{for(const [s,name] of other)s.value=name;same.hidden=true;note.hidden=false;note.textContent=np(differ)+' जनाको विषय First Term मा जे थियो त्यही राखियो। मिल्यो भने Save थिच्नुहोस्।';mark()}},'Same as First Term ('+differ+')');same.hidden=!differ;
 mark();
 const save=el('button',{type:'button',id:'saveStudentSubjects'},'Save');
 save.onclick=()=>run('सेभ गर्दै',async()=>{
  const picked=new Map(rows.map(r=>[r.id,Object.fromEntries(columns.map(([slot])=>[slot,selects.get(r.id)[slot].value]).filter(([,v])=>v!==OPEN))]));
  const changes=planOptionalChoices({rows,options,picked}),marks=await savedInEarlierChoice({db,api,schoolId,classId:cls,changes});
  if(marks.length&&!window.confirm('यी विद्यार्थीको पहिलेको विषयमा अङ्क Save भइसकेको छ:\n\n'+marks.slice(0,15).join('\n')+(marks.length>15?'\n… थप '+np(marks.length-15):'')+'\n\nविषय बदलेपछि त्यो अङ्क Ledger र Grade Sheet मा देखिँदैन र नयाँ विषयको अङ्क राख्नुपर्छ। बदल्ने?')){status('Save भएन। केही बदलिएको छैन।');return}
  const {complete}=await saveOptionalChoices({db,api,auth,actor,schoolId,classId:cls,changes});
  closeEditor();await load();
  status('Class '+cls+': '+np(changes.length)+' विद्यार्थीको Optional Subject Save भयो।'+(complete?' अब Marks Entry मा यी विषय खुल्छन्।':' केही विद्यार्थीको विषय छान्न अझै बाँकी छ। सबैको छानेपछि मात्र Marks Entry मा यी विषय खुल्छन्।'));
 });
 editor('Class '+cls+' — Optional Subjects',left,note,same,el('div',{class:'tw'},el('table',{class:'v46 choices optional-choices'},el('thead',{},head),body)),
  el('div',{class:'row'},save,el('button',{type:'button',class:'light',onclick:closeEditor},'Cancel')));
 status('');
}
