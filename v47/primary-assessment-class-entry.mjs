// One selected theme/outcome, all active students, existing source-bound draft service.
// No new grading formula, collection, permissions, or official publication.
import {draftThemeSlots} from './primary-assessment-teacher-worksheet.mjs';
import {loadMathAssessmentDraft,saveMathAssessmentDraft,validateMathDraftValues} from './primary-assessment-math-draft.mjs';
import {validAssessmentDate2083,todayAssessmentDate2083} from './assessment-date-2083.mjs';

export function classOutcomePatch({saved,slotCount,index,binary,values,date,defaultDate}){
 const width=binary?4:1,count=slotCount*width;
 if(!Number.isInteger(slotCount)||slotCount<1||!Number.isInteger(index)||index<0||index>=slotCount||typeof values!=='string'||values.length!==width||!(binary?/^[01_]+$/:/^[1-4_]$/).test(values))throw Error('Invalid assessment outcome');
 const prior=saved?.ratings??'_'.repeat(count),start=index*width,old=prior.slice(start,start+width);
 if([...old].some((v,i)=>v!=='_'&&values[i]==='_'))throw Error('Use individual form for explicit removal; class entry does not erase saved ratings');
 if(!/[^_]/.test(values))return null;
 const priorDate=saved?.rowDates?.slice(index*10,index*10+10)||saved?.date||'';
 const selectedDate=date||priorDate||defaultDate;
 if(values===old&&selectedDate===priorDate)return null;
 if(!validAssessmentDate2083(selectedDate))throw Error('Invalid assessment date');
 const ratings=prior.slice(0,start)+values+prior.slice(start+width);
 const baseDate=saved?.date||selectedDate;
 const dates=saved?.rowDates??baseDate.repeat(slotCount);
 const rowDates=dates.slice(0,index*10)+selectedDate+dates.slice((index+1)*10);
 const payload=validateMathDraftValues({ratings,date:baseDate,rowDates,count,binary,remarks:saved?.remarks});
 return {...payload,expectedRevision:saved?.revision??0};
}
export function createClassAssessmentEntry({document,verify,selection,freshModel,feedback}){
 const el=id=>document.getElementById(id);
 let session=null,serial=0;
 const status=message=>{el('teacherMatrixStatus').textContent=message};
 function reset(){serial++;session=null;el('teacherMatrixArea').hidden=true;el('teacherMatrixOutcome').replaceChildren();el('teacherMatrixRows').replaceChildren();el('teacherMatrixSave').disabled=true;status('');}
 function check(s){if(session!==s||s.serial!==serial)throw Error('Class selection changed');s.args.assertCurrent()}
 function lock(s,busy){s.busy=busy;el('teacherMatrixSave').disabled=busy;el('teacherMatrixOutcome').disabled=busy;for(const input of el('teacherMatrixRows').querySelectorAll('input,select'))input.disabled=busy;}
 const td=(tr,value)=>{const cell=document.createElement('td');cell.textContent=value;tr.append(cell);return cell};
 const outcomeText=slot=>[slot.sourceText.title,slot.sourceText.titleEn,slot.sourceText.achievement,slot.sourceText.aspect,...(slot.sourceText.criteria??[]).map((v,i)=>(4-i)+' — '+v.join(' / ')),...(slot.sourceText.indicators??[]).map((v,i)=>(i+1)+'. '+v)].filter(Boolean).join(' / ');
 function show(s){
  check(s);const index=Number(el('teacherMatrixOutcome').value),slot=s.slots[index];
  if(!slot)throw Error('Invalid assessment outcome');
  const width=s.binary?4:1,body=el('teacherMatrixRows');body.replaceChildren();s.controls=[];
  el('teacherMatrixDescription').textContent=outcomeText(slot);
  for(const [i,student] of s.args.model.students.entries()){
   const d=s.saved.get(student.id),tr=document.createElement('tr');tr.dataset.student=student.id;
   td(tr,(i+1)+'. '+student.name+(student.section?' / '+student.section:''));
   const date=document.createElement('input');date.placeholder='2083-MM-DD';date.maxLength=10;date.setAttribute('aria-label','Assessment date (BS)');date.value=d&&/[^_]/.test(d.ratings.slice(index*width,(index+1)*width))?(d.rowDates?.slice(index*10,index*10+10)||d.date):'';date.onfocus=()=>{if(!date.value)date.value=el('teacherMatrixDefaultDate').value};td(tr,'').append(date);
   const ratingCell=td(tr,''),ratings=[];
   for(let j=0;j<width;j++){
    const select=document.createElement('select');select.setAttribute('aria-label',s.binary?'Indicator '+(j+1):'Achievement / 4');select.append(new Option('—',''));
    if(s.binary){select.append(new Option('सकेको','1'),new Option('नसकेको','0'))}else for(let n=1;n<=4;n++)select.append(new Option(String(n),String(n)));
    select.value=d?.ratings[index*width+j]==='_'?'':(d?.ratings[index*width+j]??'');ratingCell.append(select);ratings.push(select);
   }
   body.append(tr);s.controls.push({studentId:student.id,date,ratings});
  }
  s.index=index;lock(s,false);
 }
 function changes(s){const defaultDate=el('teacherMatrixDefaultDate').value.trim();return s.controls.map(c=>({studentId:c.studentId,patch:classOutcomePatch({saved:s.saved.get(c.studentId),slotCount:s.slots.length,index:s.index,binary:s.binary,values:c.ratings.map(r=>r.value||'_').join(''),date:c.date.value.trim(),defaultDate})})).filter(c=>c.patch)}
 el('teacherMatrixOutcome').onchange=()=>{
  const s=session;if(!s||s.busy)return;
  try{if(changes(s).length){el('teacherMatrixOutcome').value=String(s.index);status('अर्को उपलब्धि छान्नुअघि परिवर्तन सुरक्षित गर्नुहोस्।');return}show(s);status('')}catch(e){el('teacherMatrixOutcome').value=String(s.index);status(feedback(e))}
 };
 el('teacherMatrixSave').onclick=async()=>{
  const s=session;if(!s||s.busy)return;
  let pending;try{check(s);pending=changes(s)}catch(e){status(feedback(e));return}
  if(!pending.length){status('नयाँ अङ्क परिवर्तन छैन।');return}
  lock(s,true);let confirmed=0;
  try{
   await verify();check(s);
   const fresh=await freshModel(s.args);check(s);
   if(JSON.stringify(fresh.students)!==JSON.stringify(s.args.model.students)||JSON.stringify(fresh.themes[s.args.themeIndex]?.sourceRows)!==JSON.stringify(s.args.model.themes[s.args.themeIndex]?.sourceRows))throw Error('Class roster or theme changed; reopen worksheet');
   for(const {studentId,patch} of pending){check(s);const saved=await saveMathAssessmentDraft({...s.args,studentId,...patch,assertCurrent:()=>check(s)});check(s);s.saved.set(studentId,saved);confirmed++;status(confirmed+' / '+pending.length+' Draft सुरक्षित।')}
   show(s);status(confirmed+' विद्यार्थीको Draft सुरक्षित भयो। आधिकारिक मूल्याङ्कन होइन।');
  }catch(e){if(session===s){status(confirmed+' / '+pending.length+' Draft पुष्टि भयो। थप Save अघि पुनः खोल्नुहोस्; अन्तिम अनुरोधको अवस्था पुनः जाँच गर्नुहोस्। '+feedback(e));el('teacherMatrixSave').disabled=true;el('teacherMatrixOutcome').disabled=true;}}
 };
 async function open(){
  reset();const args=selection(),slots=draftThemeSlots(args.model,args.themeIndex);
  if(args.actor?.role!=='teacher'||!slots.every(s=>s.sourceText)||!args.model.students.length||args.model.students.length>1500)throw Error('Verified class worksheet required');
  const s={serial,args,slots,binary:args.model.key==='serophero',saved:new Map(),busy:true};session=s;
  el('teacherMatrixArea').hidden=false;el('teacherMatrixDefaultDate').value=todayAssessmentDate2083();
  el('teacherMatrixOutcome').disabled=true;status('कक्षाका सुरक्षित Draft जाँच हुँदैछन्…');
  try{await verify();check(s);const fresh=await freshModel(args);check(s);if(JSON.stringify(fresh.students)!==JSON.stringify(args.model.students)||JSON.stringify(fresh.themes[args.themeIndex]?.sourceRows)!==JSON.stringify(args.model.themes[args.themeIndex]?.sourceRows))throw Error('Class roster or theme changed; reopen worksheet');
   for(let i=0;i<args.model.students.length;i+=8){check(s);await Promise.all(args.model.students.slice(i,i+8).map(async student=>{const saved=await loadMathAssessmentDraft({...args,studentId:student.id,assertCurrent:()=>check(s)});check(s);s.saved.set(student.id,saved)}));}
   check(s);el('teacherMatrixOutcome').replaceChildren(...slots.map((slot,i)=>new Option((i+1)+'. '+slot.sourceText.title,String(i))));show(s);status(args.model.students.length+' विद्यार्थी उपलब्ध छन्।');
  }catch(e){if(session===s){status('कक्षागत Draft खोल्न सकिएन: '+feedback(e));el('teacherMatrixSave').disabled=true;}}
 }
 reset();return {open,reset};
}
