// In-page confirmation for deleting one student (window.prompt is not available in every app view).
import {neError} from './nepali-feedback.mjs';
const digits=n=>String(n).replace(/[0-9]/g,d=>'०१२३४५६७८९'[d]);
// Our own Nepali reasons are shown as they are; everything else through the shared wording.
const reason=e=>/^smss\//.test(e?.code??'')&&/[\u0900-\u097F]/.test(e.message)?e.message:neError(e);
const LABELS={marks:'अङ्कका अभिलेख',attendance:'हाजिरी',cdc:'CDC मूल्याङ्कन',certificates:'प्रमाणपत्र'};
export function deleteSummary(counts){
 return Object.entries(LABELS).filter(([k])=>counts[k]>0).map(([k,label])=>label+': '+digits(counts[k])).join(' · ')||'अङ्क वा हाजिरी भेटिएन';
}
const same=(a,b)=>a.normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase()===b.normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();
function box(root,anchor,id){
 root.getElementById(id)?.remove();
 const doc=root.ownerDocument??root,section=doc.createElement('section');
 section.id=id;section.setAttribute('role','region');section.setAttribute('aria-live','polite');
 const add=(tag,text,props={})=>{const e=doc.createElement(tag);if(text)e.textContent=text;Object.assign(e,props);section.append(e);return e};
 anchor.before(section);
 return {section,add};
}
export function showStudentDelete({root,anchor,name,classId,rollNo,review,execute,done,failed}){
 // Same id as the shared review box, so opening another one or leaving the list closes this one.
 const {section,add}=box(root,anchor,'protectedRecordReview');
 add('h3','विद्यार्थी मेटाउने — '+name);
 add('p','कक्षा '+classId+(rollNo?' · Roll '+rollNo:''));
 add('p','यो विद्यार्थीको नाम, सबै परीक्षाका अङ्क, हाजिरी, मूल्याङ्कन, Result Code र Online नतिजा स्थायी रूपमा मेटिन्छन्। फर्काउन मिल्दैन। अरू विद्यार्थीको अभिलेख बदलिँदैन।',{className:'permanent-delete-warning'});
 const info=add('p','सम्बन्धित अभिलेख हेर्दैछ…');info.setAttribute('role','status');
 const label=add('label','पक्का गर्न विद्यार्थीको नाम लेख्नुहोस्: '+name),input=label.ownerDocument.createElement('input');
 input.type='text';input.autocomplete='off';input.disabled=true;label.append(input);
 const remove=add('button','सधैँका लागि मेटाउनुहोस्',{type:'button',disabled:true}),cancel=add('button','रद्द',{type:'button'});
 let busy=false;
 cancel.onclick=()=>{if(!busy)section.remove()};
 input.oninput=()=>{remove.disabled=busy||!same(input.value,name)};
 remove.onclick=async()=>{
  if(busy||!same(input.value,name))return;
  busy=true;remove.disabled=input.disabled=cancel.disabled=true;
  try{await execute(text=>{info.textContent=text});section.remove();await done()}
  catch(e){console.error('V47 student delete failed',e);info.textContent=e?.code==='smss/student-delete-unfinished'?e.message:'मेटिएन: '+reason(e);busy=false;cancel.disabled=false;failed(e)}
 };
 section.scrollIntoView({block:'nearest'});
 return review().then(r=>{if(!section.isConnected)return;info.textContent='मेटिने अभिलेख — '+deleteSummary(r.counts);input.disabled=false;input.focus({preventScroll:true})})
  .catch(e=>{console.error('V47 student delete review failed',e);if(section.isConnected)info.textContent='सम्बन्धित अभिलेख हेर्न सकिएन। केही मेटिएको छैन। '+reason(e)});
}
export function showUnfinishedDeletes({root,anchor,count,finish}){
 root.getElementById('unfinishedDeletes')?.remove();
 if(!count)return;
 const {section,add}=box(root,anchor,'unfinishedDeletes');
 const text=add('p','मेटाइएका '+digits(count)+' विद्यार्थीका केही पुराना अभिलेख बाँकी छन्।'),button=add('button','बाँकी अभिलेख हटाउनुहोस्',{type:'button'});
 button.onclick=async()=>{
  button.disabled=true;
  try{await finish(t=>{text.textContent=t});section.remove()}
  catch(e){console.error('V47 student delete completion failed',e);text.textContent='पूरा भएन: '+reason(e);button.disabled=false}
 };
}
