/** "CDC model question paper" panel on the Question Paper page.
 * Makes a new paper in the browser, shows it, prints it and saves it as Word. Nothing is
 * written to the school's database; only the numbers of used questions stay in this browser,
 * so that the next set is different. */
import {neError} from './nepali-feedback.mjs';
import {CDC_MODEL_PAPERS} from './cdc-model-catalog.mjs';
import {buildPaper,nextRecent} from './cdc-model-engine.mjs';
import {renderPaper} from './cdc-model-render.mjs';
import {buildPaperDocx} from './cdc-model-docx.mjs';
const NE_CLASS={6:'६',7:'७',8:'८',9:'९',10:'१०'};
const MARKUP=`<style>.cdcm{max-width:640px}.cdcm-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.cdcm-fields label{display:block;margin:0;font-weight:600;font-size:14px}.cdcm-fields select,.cdcm-fields input{display:block;box-sizing:border-box;width:100%;min-height:48px;margin-top:4px;font:inherit;font-size:16px}.cdcm-fields .wide{grid-column:1/-1}.cdcm-main{display:block;width:100%;min-height:52px;margin:16px 0 4px;font-size:17px;font-weight:700}.cdcm details{margin:8px 0}.cdcm summary{display:inline-flex;align-items:center;min-height:44px;cursor:pointer;color:#145495;font-weight:600}.cdcm-save{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:8px 0}.cdcm-save button{min-height:48px;margin:0;font-weight:700}.cdcm-show{display:flex;flex-wrap:wrap;gap:4px 20px;margin:4px 0 10px}.cdcm-show label{display:inline-flex;flex-direction:row;align-items:center;gap:8px;margin:0;min-height:44px}.cdcm-show input{width:20px;height:20px;margin:0}#cdcModelStatus{margin:10px 0;font-weight:600}#cdcModelStatus:empty{display:none}</style>
<div class="cdcm"><h2>प्रश्नपत्र बनाउनुहोस्</h2>
<p lang="ne">कक्षा र विषय छानेर बटन थिच्नुहोस्। CDC को Grid र नमुना प्रश्न अनुसार नयाँ प्रश्नपत्र बन्छ।</p>
<div class="cdcm-fields"><label class="wide">कक्षा<select id="cdcModelGrade"></select></label><label class="wide">विषय<select id="cdcModelSubject"></select></label>
<label class="wide">परीक्षाको नाम<input id="cdcModelExam" maxlength="120" value="वार्षिक परीक्षा" autocomplete="off"></label></div>
<button id="cdcModelGenerate" class="cdcm-main" type="button">प्रश्नपत्र बनाउनुहोस्</button>
<details id="cdcModelMore"><summary>थप विकल्प (भाषा, सेट, विद्यालयको नाम)</summary><div class="cdcm-fields"><label>भाषा<select id="cdcModelLanguage"><option value="both">नेपाली र English</option><option value="ne">नेपाली मात्र</option><option value="en">English only</option></select></label><label>सेट<input id="cdcModelSet" maxlength="20" placeholder="Set A" autocomplete="off"></label>
<label class="wide">विद्यालयको नाम<input id="cdcModelSchool" maxlength="160" autocomplete="off"></label></div></details>
<p id="cdcModelStatus" role="status" aria-live="polite"></p></div>
<div id="cdcModelResult" hidden><div class="cdcm"><div class="cdcm-save"><button id="cdcModelPrint" type="button" disabled>Print / PDF</button><button id="cdcModelWord" type="button" disabled>Word फाइल</button></div>
<div class="cdcm-show"><label><input id="cdcModelAnswers" type="checkbox">उत्तर पनि राख्ने</label><label><input id="cdcModelGrid" type="checkbox">Grid तालिका पनि राख्ने</label></div></div>
<iframe id="cdcModelFrame" sandbox="allow-same-origin allow-modals" title="प्रश्नपत्र"></iframe></div>`;
const MAKE='प्रश्नपत्र बनाउनुहोस्',AGAIN='अर्को नयाँ प्रश्नपत्र बनाउनुहोस्';
export function mountCdcModelPanel({host,permits,context,verify,catalog=CDC_MODEL_PAPERS,storage=globalThis.localStorage}){
 if(!host)return {refresh(){},reset(){}};
 const doc=host.ownerDocument;host.innerHTML=MARKUP;
 const $=name=>host.querySelector('#cdcModel'+name),say=t=>{$('Status').textContent=t};
 let current=null,run=0,busy=false,school=null;
 const option=(value,text)=>{const o=doc.createElement('option');o.value=String(value);o.textContent=text;return o;};
 const open=()=>catalog.filter(p=>permits(p.grade,p.key));
 const entry=()=>open().find(p=>String(p.grade)===$('Grade').value&&p.key===$('Subject').value);
 const historyKey=p=>'smss_cdc_model_paper_'+context().schoolId+'_'+p.grade+'_'+p.key;
 const readHistory=p=>{try{const v=JSON.parse(storage.getItem(historyKey(p))||'{}');return v&&typeof v==='object'?v:{}}catch{return {}}};
 const keepHistory=(p,v)=>{try{storage.setItem(historyKey(p),JSON.stringify(v))}catch{/* private browsing: the next set may repeat a question */}};
 function clear(text=''){
  run++;current=null;const f=$('Frame');f.onload=null;f.removeAttribute('srcdoc');$('Result').hidden=true;$('Generate').textContent=MAKE;
  $('Print').disabled=$('Word').disabled=true;say(text);
 }
 function subjects(){
  const list=open().filter(p=>String(p.grade)===$('Grade').value),old=$('Subject').value;
  $('Subject').replaceChildren(...list.map(p=>option(p.key,p.name)));
  if(list.some(p=>p.key===old))$('Subject').value=old;
  languages();
 }
 // Language papers have one language; the others are printed as CDC prints them, or in one language.
 function languages(){const fixed=['nepali','english'].includes($('Subject').value)||entry()?.oneLanguage;$('Language').closest('label').hidden=!!fixed;}
 function refresh(){
  const who=context(),list=who?open():[];host.hidden=!list.length;
  if(!list.length){clear();return;}
  if(school!==who.schoolId){school=who.schoolId;$('School').value=who.schoolName;}
  const grades=[...new Set(list.map(p=>p.grade))].sort((a,b)=>a-b),old=$('Grade').value;
  $('Grade').replaceChildren(...grades.map(g=>option(g,'कक्षा '+NE_CLASS[g])));
  $('Grade').value=grades.some(g=>String(g)===old)?old:String(grades.at(-1));
  subjects();
  if(current&&!permits(current.entry.grade,current.entry.key))clear();
 }
 const settings=()=>({schoolName:$('School').value.trim(),examName:$('Exam').value.trim(),setName:$('Set').value.trim(),answers:$('Answers').checked,grid:$('Grid').checked,lang:current.spec.lang==='both'?$('Language').value:current.spec.lang});
 function show(){
  if(!current)return;
  const f=$('Frame'),mine=++run,made=current;$('Print').disabled=$('Word').disabled=true;
  f.onload=()=>{if(mine!==run||current!==made)return;$('Print').disabled=$('Word').disabled=false;};
  $('Result').hidden=false;$('Generate').textContent=AGAIN;f.srcdoc=renderPaper(made.spec,made.paper,settings());
 }
 const guarded=async(work,failed)=>{
  if(busy)return;busy=true;$('Generate').disabled=true;const mine=run;
  try{await work()}catch(e){if(mine===run||current===null)clear();say(failed+neError(e))}
  finally{busy=false;$('Generate').disabled=false}
 };
 $('Generate').onclick=()=>guarded(async()=>{
  const p=entry();if(!p)return;
  clear('प्रश्नपत्र बन्दै छ…');const mine=run,same=await verify(p.grade,p.key),spec=(await p.load()).default;
  same();if(mine!==run)return;
  const seed=globalThis.crypto.getRandomValues(new Uint32Array(1))[0],recent=readHistory(p),paper=buildPaper(spec,{seed,recent});
  keepHistory(p,nextRecent(spec,paper,recent));current={entry:p,spec,paper};show();
  say('कक्षा '+NE_CLASS[p.grade]+' '+spec.titleNe+' को प्रश्नपत्र तयार भयो (पूर्णाङ्क '+spec.fullMarks+')। शिक्षकले एक पटक पढेर मात्र प्रयोग गर्नुहोस्।');
  $('Status').scrollIntoView?.({block:'start',behavior:'smooth'});
 },'प्रश्नपत्र बनाउन सकिएन: ');
 $('Print').onclick=()=>guarded(async()=>{
  const made=current,mine=run;if(!made)return;
  (await verify(made.entry.grade,made.entry.key))();if(mine!==run)return;
  $('Frame').contentWindow.focus();$('Frame').contentWindow.print();
 },'छपाइ रोकियो: ');
 $('Word').onclick=()=>guarded(async()=>{
  const made=current,mine=run;if(!made)return;
  const same=await verify(made.entry.grade,made.entry.key),o=settings(),bytes=await buildPaperDocx(made.spec,made.paper,o);
  same();if(mine!==run)return;
  const url=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'})),a=doc.createElement('a');
  a.href=url;a.download='Class-'+made.spec.grade+'-'+made.spec.titleEn.replace(/[^A-Za-z0-9]+/g,'-')+(o.setName?'-'+o.setName.replace(/[^A-Za-z0-9]+/g,'-'):'')+(o.answers?'-Answers':'')+'.docx';
  doc.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
  say('Word फाइल तयार भयो।');
 },'Word फाइल बनाउन सकिएन: ');
 $('Grade').onchange=()=>{clear();subjects()};$('Subject').onchange=()=>{clear();languages()};
 for(const n of ['Language','Set','School','Exam','Answers','Grid'])$(n).onchange=show;
 return {refresh,reset(){school=null;host.hidden=true;$('School').value='';clear();}};
}
