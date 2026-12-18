import {setRevisionAction} from './save-control-presentation.mjs';
// One selected theme/outcome, all active students, canonical V46-shaped CDC evidence service.
// No new grading formula, collection, permissions, or official publication.
import {draftThemeSlots} from './primary-assessment-teacher-worksheet.mjs';
import {validateMathDraftValues,hasAssessmentStages} from './primary-assessment-math-draft.mjs';
import {readCanonicalCdcWorksheet} from './primary-assessment-canonical-reader.mjs';
import {buildCanonicalCdcRecords} from './primary-assessment-canonical-record-builder.mjs';
import {saveCanonicalCdcAssessment} from './primary-assessment-canonical-save.mjs';
import {validAssessmentDate2083,todayAssessmentDate2083} from './assessment-date-2083.mjs';

export function classOutcomePatch({saved,slotCount,index,binary,values,date,defaultDate}){
 const width=binary?4:1,count=slotCount*width;
 if(!Number.isInteger(slotCount)||slotCount<1||!Number.isInteger(index)||index<0||index>=slotCount||typeof values!=='string'||values.length!==width||!(binary?/^[01_]+$/:/^[1-4_]$/).test(values))throw Error('Invalid assessment outcome');
 const prior=saved?.ratings??'_'.repeat(count),start=index*width,old=prior.slice(start,start+width);
 if([...old].some((v,i)=>v!=='_'&&values[i]==='_'))throw Error('Use individual form for explicit removal; class entry does not erase saved ratings');
 if(!/[^_]/.test(values))return null;
 const priorDate=saved?.rowDates?.slice(index*10,index*10+10)||saved?.date||'';
 const selectedDate=date||(/[^_]/.test(old)?priorDate:'')||defaultDate;
 if(values===old&&selectedDate===priorDate)return null;
 if(!validAssessmentDate2083(selectedDate))throw Error('Invalid assessment date');
 const ratings=prior.slice(0,start)+values+prior.slice(start+width);
 const baseDate=saved?.date||selectedDate;
 const dates=saved?.rowDates??baseDate.repeat(slotCount);
 const rowDates=dates.slice(0,index*10)+selectedDate+dates.slice((index+1)*10);
 const payload=validateMathDraftValues({ratings,date:baseDate,rowDates,count,binary,remarks:saved?.remarks});
 return {...payload,expectedRevision:saved?.revision??0};
}
// Merge changed outcomes into a single revision-checked save per student and stage.
export function classThemePatch({saved,slotCount,binary,entries,defaultDate}){
 let current=saved,changed=false;
 for(const {index,values,date} of entries){
  const patch=classOutcomePatch({saved:current,slotCount,index,binary,values,date,defaultDate});
  if(patch){const {expectedRevision,...data}=patch;current={...data,revision:saved?.revision??0};changed=true;}
 }
 if(!changed)return null;
 const {revision,...payload}=current;
 return {...payload,expectedRevision:saved?.revision??0};
}
export function createClassAssessmentEntry({document,verify,selection,freshModel,feedback}){
 const el=id=>document.getElementById(id);
 let session=null,serial=0;
 const status=message=>{el('teacherMatrixStatus').textContent=message};
 function reset(){serial++;session=null;el('teacherMatrixArea').hidden=true;el('teacherMatrixRows').replaceChildren();setRevisionAction(el('teacherMatrixSave'),0,'Save');el('teacherMatrixSave').disabled=true;status('');}
 function check(s){if(session!==s||s.serial!==serial)throw Error('Class selection changed');s.args.assertCurrent()}
 function lock(s,busy){s.busy=busy;el('teacherMatrixSave').disabled=busy;for(const input of el('teacherMatrixRows').querySelectorAll('input,select'))input.disabled=busy;el('teacherMatrixDefaultDate').disabled=busy;}
 const td=(tr,value)=>{const cell=document.createElement('td');cell.textContent=value;tr.append(cell);return cell};
 const stageName=s=>s==='regular'?'Regular Assessment':s==='support'?'Assessment after Remedial Class':'Assessment';
 const outcomeText=slot=>[slot.sourceText.title,slot.sourceText.titleEn,slot.sourceText.achievement,slot.sourceText.aspect,slot.sourceText.tool,...(slot.sourceText.criteria??[]).map((v,i)=>(4-i)+' — '+v.join(' / ')),...(slot.sourceText.indicators??[]).map((v,i)=>(i+1)+'. '+v)].filter(Boolean).join(' / ');
 const key=(student,stage)=>student+'|'+(stage??'assessment');
 function show(s){
  check(s);const width=s.binary?4:1,body=el('teacherMatrixRows');body.replaceChildren();s.controls=new Map();
  for(const [index,slot] of s.slots.entries()){
   const block=document.createElement('section');block.dataset.matrixOutcome=String(index);block.className='matrix-outcome';
   const title=document.createElement('h4');title.textContent=(index+1)+'. '+outcomeText(slot);block.append(title);
   const wrap=document.createElement('div');wrap.className='wrap';const table=document.createElement('table');table.className='class-matrix-table';table.style.tableLayout='fixed';
   const cols=document.createElement('colgroup');for(const size of ['190px',...s.stages.flatMap(()=>['145px',s.binary?'310px':'125px'])]){const col=document.createElement('col');col.style.width=size;cols.append(col)}table.append(cols);
   const head=document.createElement('thead'),top=document.createElement('tr'),sub=document.createElement('tr');const th=(row,label)=>{const t=document.createElement('th');t.textContent=label;row.append(t);return t};
   th(top,'Student').rowSpan=2;for(const stage of s.stages){th(top,stageName(stage)).colSpan=2;th(sub,'Date (BS)');th(sub,s.binary?'Indicators / 4':'Rating / 4')}head.append(top,sub);table.append(head);
   const rows=document.createElement('tbody');
   for(const [i,student] of s.args.model.students.entries()){
    const tr=document.createElement('tr');tr.dataset.student=student.id;td(tr,(i+1)+'. '+student.name+(student.section?' / '+student.section:''));
    for(const stage of s.stages){
     const id=key(student.id,stage),d=s.saved.get(id),date=document.createElement('input');date.dataset.matrixDate=stage??'assessment';date.placeholder='2083-MM-DD';date.maxLength=10;date.setAttribute('aria-label',stageName(stage)+' date (BS)');date.value=d&&/[^_]/.test(d.ratings.slice(index*width,(index+1)*width))?(d.rowDates?.slice(index*10,index*10+10)||d.date):'';date.onfocus=()=>{if(!date.value)date.value=el('teacherMatrixDefaultDate').value};td(tr,'').append(date);
     const ratingCell=td(tr,''),ratings=[];
     for(let j=0;j<width;j++){
      const select=document.createElement('select');select.dataset.matrixRating=stage??'assessment';select.setAttribute('aria-label',stageName(stage)+(s.binary?' indicator '+(j+1):' rating / 4'));select.append(new Option('—',''));
      if(s.binary)select.append(new Option('सकेको','1'),new Option('नसकेको','0'));else for(let n=1;n<=4;n++)select.append(new Option(String(n),String(n)));
      const v=d?.ratings[index*width+j];select.value=v&&v!=='_'?v:'';ratingCell.append(select);ratings.push(select);
     }
     if(!s.controls.has(id))s.controls.set(id,{studentId:student.id,stage,entries:[]});s.controls.get(id).entries.push({index,date,ratings});
    }
    rows.append(tr);
   }
   table.append(rows);wrap.append(table);block.append(wrap);body.append(block);
  }
  setRevisionAction(el('teacherMatrixSave'),0,'Save');
  lock(s,false);
 }
 function changes(s){const defaultDate=el('teacherMatrixDefaultDate').value.trim();return [...s.controls.values()].map(c=>({studentId:c.studentId,stage:c.stage,patch:classThemePatch({saved:s.saved.get(key(c.studentId,c.stage)),slotCount:s.slots.length,binary:s.binary,defaultDate,entries:c.entries.map(e=>({index:e.index,date:e.date.value.trim(),values:e.ratings.map(r=>r.value||'_').join('')}))})})).filter(c=>c.patch)}
 async function verifyFresh(s){await verify();check(s);const fresh=await freshModel(s.args);check(s);if(JSON.stringify(fresh.students)!==JSON.stringify(s.args.model.students)||JSON.stringify(fresh.themes[s.args.themeIndex]?.sourceRows)!==JSON.stringify(s.args.model.themes[s.args.themeIndex]?.sourceRows))throw Error('Class roster or theme changed; reopen worksheet');}
 el('teacherMatrixSave').onclick=async()=>{
  const s=session;if(!s||s.busy)return;
  let pending;try{check(s);pending=changes(s)}catch(e){status(feedback(e));return}
  if(!pending.length){status('नयाँ अङ्क परिवर्तन छैन।');return}
  s.saving=true;lock(s,true);let confirmed=0;
  try{
   await verifyFresh(s);
   for(let start=0;start<pending.length;start+=6){
    check(s);
    const batch=pending.slice(start,start+6);
    const results=await Promise.allSettled(batch.map(async ({studentId,stage,patch})=>{
     check(s);
     const prior=s.saved.get(key(studentId,stage)),student=s.args.model.students.find(v=>v.id===studentId);
     if(!student)throw Error('Student left the verified roster');
     const remarks=patch.remarks===undefined?undefined:patch.remarks.split('\n');
     const previousRemarks=prior?.remarks===undefined?undefined:prior.remarks.split('\n');
     const records=buildCanonicalCdcRecords({model:s.args.model,themeIndex:s.args.themeIndex,stage,
      ratings:patch.ratings,date:patch.date,rowDates:patch.rowDates,remarks,
      previousRatings:prior?.ratings,previousDate:prior?.date,previousRowDates:prior?.rowDates,previousRemarks,previousMethods:prior?.methods,previousUsedTools:prior?.usedTools});
     await saveCanonicalCdcAssessment({...s.args,student:{...student,schoolId:s.args.model.schoolId,class:String(s.args.model.grade),active:true},
      records,assertCurrent:()=>check(s)});
     check(s);
     const saved=await readCanonicalCdcWorksheet({...s.args,studentId,themeIndex:s.args.themeIndex,stage,assertCurrent:()=>check(s)});
     check(s);
     return {studentId,stage,saved};
    }));
    let failure=null;
    for(let i=0;i<results.length;i++){
     const result=results[i];
     if(result.status==='fulfilled'){
      const v=result.value;s.saved.set(key(v.studentId,v.stage),v.saved);confirmed++;
     }else if(!failure)failure=result.reason;
    }
    status(confirmed+' / '+pending.length+' विद्यार्थी/चरण मुख्य अभिलेख सुरक्षित।');
    if(failure)throw failure;
   }
   show(s);status(confirmed+' विद्यार्थी/चरणको मूल्याङ्कन मुख्य अभिलेखमा सुरक्षित भयो। Admin समीक्षा र प्रकाशन स्वीकृति अलग छन्।');
  }catch(e){if(session===s){status(confirmed+' / '+pending.length+' मुख्य अभिलेख पुष्टि भयो। थप Save अघि पुनः खोल्नुहोस्; अन्तिम अनुरोधको अवस्था पुनः जाँच गर्नुहोस्। '+feedback(e));}}
 finally{s.saving=false;}
 };
 async function open(){
  reset();const args=selection(),slots=draftThemeSlots(args.model,args.themeIndex);
  if(!(args.actor?.role==='teacher'||args.actor?.role==='school_admin'&&args.model.entryOwnerRole==='school_admin')||!slots.every(s=>s.sourceText)||!args.model.students.length||args.model.students.length>1500)throw Error('Verified class worksheet required');
  const stages=hasAssessmentStages(args.model)?['regular','support']:[undefined],binary=args.model.key==='serophero';
  const s={serial,args,slots,binary,stages,saved:new Map(),busy:true};session=s;
  el('teacherMatrixArea').hidden=false;el('teacherMatrixDefaultDate').value=todayAssessmentDate2083();
  status('कक्षाका मुख्य मूल्याङ्कन अभिलेख जाँच हुँदैछन्…');
  try{if(slots.length*args.model.students.length*stages.length*(binary?4:1)>50000)throw Error('Class form exceeds 50000 rating cells; use individual form');
   await verifyFresh(s);
   for(let i=0;i<args.model.students.length;i+=8){check(s);await Promise.all(args.model.students.slice(i,i+8).flatMap(student=>stages.map(async stage=>{const saved=await readCanonicalCdcWorksheet({...args,studentId:student.id,themeIndex:args.themeIndex,stage,assertCurrent:()=>check(s)});check(s);s.saved.set(key(student.id,stage),saved)})));}
   check(s);show(s);status(args.model.students.length+' विद्यार्थी र '+slots.length+' उपलब्धि उपलब्ध छन्।');
  }catch(e){if(session===s){status('कक्षागत मुख्य अभिलेख खोल्न सकिएन: '+feedback(e));el('teacherMatrixSave').disabled=true;}}
 }
 function hasUnsaved(){
  const s=session;if(!s?.controls)return false;
  try{return changes(s).length>0}catch{return true}
 }
 function mayLeave(confirmDiscard){
  if(session?.saving){status('Save को पुष्टि नभएसम्म फाराम परिवर्तन नगर्नुहोस्।');return false}
  return !hasUnsaved()||confirmDiscard('सुरक्षित नगरेका मूल्याङ्कन अङ्क छन्। परिवर्तन त्यागेर अगाडि बढ्ने?')===true;
 }
 function restoreSelection(){
  const s=session;if(!s)return;
  el('teacherGrade').value=s.args.model.grade;
  el('teacherSubject').value=s.args.model.subjectId;
  el('teacherTheme').value=String(s.args.themeIndex);
  el('teacherStudent').value=s.args.studentId;
  if(s.args.stage!==undefined)el('teacherStage').value=s.args.stage;
  el('teacherEntryMode').value='class';
 }
 reset();return {open,reset,hasUnsaved,mayLeave,restoreSelection};
}
