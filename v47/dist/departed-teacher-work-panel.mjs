import {requestDepartedTeacherWork} from './departed-teacher-work-client.mjs';
export function historicalEvidenceTable(result){
 const d=result.record;
 if(result.scope.kind==='marks'){
  const keys=[...new Set(d.entries.flatMap(e=>Object.keys(e.values??{})))].sort();
  return {head:['Student ID','Absent',...keys,'Total'],rows:d.entries.map(e=>[e.studentId,e.isAbsent?'Yes':'No',...keys.map(k=>e.isAbsent?'—':e.values[k]??'—'),e.isAbsent?'—':e.totalObtained])};
 }
 return {head:['Student ID','Theme','Ratings','Date','Row dates','Remarks'],rows:[[d.studentId,d.themeName,d.ratings,d.date,d.rowDates??'—',d.remarks??'—']]};
}
export function mountDepartedTeacherWorkPanel({root,context,assertCurrent,verifyAdmin,fetcher=globalThis.fetch}){
 const doc=root.ownerDocument??root,area=root.getElementById('reviewArea');
 const section=doc.createElement('details');section.id='departedTeacherWorkPanel';section.hidden=true;
 const title=doc.createElement('summary');title.textContent='Former Teacher Records';
 const hint=doc.createElement('p');hint.textContent='पुरानो अभिलेख हेर्न मात्र। शिक्षक UID, कक्षा, विषय र Term छान्नुहोस्। CDC का लागि Student ID र Theme ID चाहिन्छ। यसबाट Save वा Publish हुँदैन।';
 const field=(label,id)=>{const l=doc.createElement('label'),el=doc.createElement('input');l.textContent=label+' ';el.id=id;el.maxLength=128;el.autocomplete='off';l.append(el);return [l,el]};
 const [teacherLabel,teacher]=field('Former teacher UID','historicalTeacherUid'),[subjectLabel,subject]=field('Subject ID','historicalSubjectId'),[studentLabel,student]=field('Student ID','historicalStudentId'),[themeLabel,theme]=field('Theme ID','historicalThemeId');
 theme.maxLength=64;
 const cl=root.getElementById('classId').cloneNode(true);cl.id='historicalClass';const clLabel=doc.createElement('label');clLabel.textContent='Class ';clLabel.append(cl);
 const term=root.getElementById('examId').cloneNode(true);term.id='historicalTerm';const termLabel=doc.createElement('label');termLabel.textContent='Term ';termLabel.append(term);
 const kind=doc.createElement('select');kind.id='historicalKind';for(const [v,l] of [['marks','Marks'],['assessment','CDC Assessment']]){const o=doc.createElement('option');o.value=v;o.textContent=l;kind.append(o)}
 const kindLabel=doc.createElement('label');kindLabel.textContent='Record type ';kindLabel.append(kind);
 const load=doc.createElement('button');load.type='button';load.textContent='Load historical records';load.id='historicalWorkLoad';
 const feedback=doc.createElement('p');feedback.setAttribute('role','status');
 const scroll=doc.createElement('div');scroll.className='scroll';const table=doc.createElement('table');table.setAttribute('aria-label','Historical student work, read-only');
 const head=doc.createElement('thead'),body=doc.createElement('tbody');table.append(head,body);scroll.append(table);
 section.append(title,hint,kindLabel,teacherLabel,clLabel,subjectLabel,termLabel,studentLabel,themeLabel,load,feedback,scroll);area.append(section);
 let controller=null,generation=0,disposed=false;
 const reset=()=>{generation++;controller?.abort();controller=null;load.disabled=false;head.replaceChildren();body.replaceChildren();feedback.textContent='';};
 const update=()=>{reset();termLabel.hidden=kind.value!=='marks';studentLabel.hidden=themeLabel.hidden=kind.value!=='assessment'};
 for(const el of [teacher,subject,cl,term,student,theme,kind]){el.addEventListener('input',update);el.addEventListener('change',update)}
 update();
 const currentScope=schoolId=>({schoolId,teacherUid:teacher.value.trim(),classId:cl.value,subjectId:subject.value.trim(),kind:kind.value,...(kind.value==='marks'?{examId:term.value}:{studentId:student.value.trim(),themeId:theme.value.trim()})});
 load.onclick=async()=>{
  if(controller||disposed||section.hidden)return;
  reset();const ctx=context();if(!ctx?.actor||ctx.actor.role!=='school_admin')return;
  const scope=currentScope(ctx.schoolId),g=generation,c=new AbortController();controller=c;load.disabled=true;
  const check=()=>{assertCurrent(ctx);if(disposed||generation!==g||c.signal.aborted||JSON.stringify(scope)!==JSON.stringify(currentScope(ctx.schoolId)))throw Error('Historical selection changed')};
  feedback.textContent='पुरानो अभिलेख जाँच हुँदैछ…';
  try{
   check();await verifyAdmin(ctx);check();
   const result=await requestDepartedTeacherWork({auth:ctx.auth,scope,assertCurrent:check,signal:c.signal,fetcher});check();
   const model=historicalEvidenceTable(result);
   const row=(parent,values,tag)=>{const tr=doc.createElement('tr');for(const value of values){const cell=doc.createElement(tag);cell.textContent=String(value??'—');tr.append(cell)}parent.append(tr)};
   row(head,model.head,'th');for(const values of model.rows)row(body,values,'td');
   feedback.textContent='पुरानो Draft — '+model.rows.length+' अभिलेख। आधिकारिक नतिजा होइन।';
  }catch{if(!disposed&&generation===g&&!c.signal.aborted)feedback.textContent='अभिलेख उपलब्ध भएन। Historical service र विवरण जाँच गर्नुहोस्। कुनै डाटा परिवर्तन भएको छैन।'}
  finally{if(generation===g){controller=null;load.disabled=false}}
 };
 // The static Spark host has no Node endpoint. Never show an inert feature
 // unless the exact same-origin capability check returns enabled JSON.
 const connect=async(ctx)=>{
  reset();section.hidden=true;const g=generation;
  try{
   const r=await fetcher('/api/v47/teachers/departed-work/status',{method:'GET',cache:'no-store',credentials:'same-origin',redirect:'error'});
   if(!r.ok||!/^application\/json(?:\s*;|$)/i.test(r.headers.get('content-type')??''))return;
   const data=await r.json();assertCurrent(ctx);
   if(!disposed&&g===generation&&data?.format==='smss-v47-departed-work-status-v1'&&data.enabled===true)section.hidden=false;
  }catch{/* capability absent; leave hidden */}
 };
 return {connect,clear:()=>{reset();section.hidden=true;section.open=false;teacher.value=subject.value=student.value=theme.value=''},dispose:()=>{disposed=true;reset();section.remove()}};
}
