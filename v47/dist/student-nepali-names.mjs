// Students of the open class who have no Nepali name yet: the names are worked out from the
// English ones, shown side by side for correction, and saved only when the School Admin says so.
import {nepaliName} from './nepali-name.mjs';
import {isActiveEnrolledStudent} from './student-enrollment-status.mjs';
import {neError} from './nepali-feedback.mjs';
const digits=n=>String(n).replace(/[0-9]/g,d=>'०१२३४५६७८९'[d]);
const text=v=>typeof v==='string'?v.trim():v??'';
export const withoutNepaliName=students=>students.filter(s=>isActiveEnrolledStudent(s)&&text(s.name)&&!text(s.studentNameNepali)&&!text(s.nameNepali));
export function showNepaliNames({root,anchor,students,save,done}){
 root.getElementById('protectedRecordReview')?.remove();
 const doc=root.ownerDocument??root,section=doc.createElement('section');
 // Same id as the shared review box, so opening another one or leaving the list closes this one.
 section.id='protectedRecordReview';section.className='nepali-names';section.setAttribute('role','region');
 const make=(tag,value,props={})=>{const e=doc.createElement(tag);if(value)e.textContent=value;return Object.assign(e,props)};
 const inputs=new Map(),rows=make('div');
 for(const s of students){const label=make('label',s.name),input=make('input','',{type:'text',maxLength:500,value:nepaliName(s.name)});input.lang='ne';label.append(input);rows.append(label);inputs.set(s,input)}
 const info=make('p','English नामबाट बनेका नेपाली नाम हेर्नुहोस्, हिज्जे नमिलेको सच्याउनुहोस् अनि Save थिच्नुहोस्।');info.setAttribute('role','status');
 const ok=make('button','Save',{type:'button',className:'save-names'}),cancel=make('button','रद्द',{type:'button'});
 section.append(make('h3','नेपाली नाम — '+digits(students.length)+' विद्यार्थी'),info,rows,ok,cancel);anchor.before(section);
 let busy=false;
 cancel.onclick=()=>{if(!busy)section.remove()};
 ok.onclick=async()=>{
  if(busy)return;busy=true;ok.disabled=cancel.disabled=true;
  const failed=[];let saved=0;
  try{
   await save(async one=>{
    for(const [s,input] of inputs){
     const value=input.value.trim();if(!value)continue;
     info.textContent='सुरक्षित हुँदैछ… '+digits(saved)+' / '+digits(inputs.size);
     try{await one(s,value);saved++}catch(e){console.error('V47 Nepali name not saved',e);failed.push(s.name+' ('+neError(e)+')')}
    }
   });
   section.remove();await done(saved,failed);
  }catch(e){console.error('V47 Nepali names stopped',e);info.textContent='सुरक्षित भएन: '+neError(e);busy=false;ok.disabled=cancel.disabled=false}
 };
 section.scrollIntoView({block:'nearest'});
}
export const nepaliNamesButton=n=>'नेपाली नाम बनाउने ('+digits(n)+')';
