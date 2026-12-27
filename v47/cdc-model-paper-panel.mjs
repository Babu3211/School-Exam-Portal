import {ASK_EXAM,ASK_EXAM_FIRST} from './exam-choice.mjs';
/** "CDC model question paper" panel on the Question Paper page.
 * Makes a new paper in the browser, shows it, prints it and saves it as Word. Nothing is
 * written to the school's database; only the numbers of used questions stay in this browser,
 * so that the next set is different, and the topics a teacher ticked for each exam. */
import {neError} from './nepali-feedback.mjs';
import {CDC_MODEL_PAPERS} from './cdc-model-catalog.mjs';
import {buildPaper,nextRecent} from './cdc-model-engine.mjs';
import {customSpec,forTeacher} from './cdc-model-custom.mjs';
import {topicGroups} from './cdc-model-topics.mjs';
import {renderPaper} from './cdc-model-render.mjs';
import {buildPaperDocx} from './cdc-model-docx.mjs';
const NE_CLASS={6:'६',7:'७',8:'८',9:'९',10:'१०'};
const MARKUP=`<style>.cdcm{max-width:640px}.cdcm-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.cdcm-fields label{display:block;margin:0;font-weight:600;font-size:14px}.cdcm-fields select,.cdcm-fields input{display:block;box-sizing:border-box;width:100%;min-height:48px;margin-top:4px;font:inherit;font-size:16px}.cdcm-fields .wide{grid-column:1/-1}.cdcm-main{display:block;width:100%;min-height:52px;margin:16px 0 4px;font-size:17px;font-weight:700}.cdcm details{margin:8px 0}.cdcm summary{display:inline-flex;align-items:center;min-height:44px;cursor:pointer;color:#145495;font-weight:600}.cdcm-save{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:8px 0}.cdcm-save button{min-height:48px;margin:0;font-weight:700}.cdcm-show{display:flex;flex-wrap:wrap;gap:4px 20px;margin:4px 0 10px}.cdcm-show label{display:inline-flex;flex-direction:row;align-items:center;gap:8px;margin:0;min-height:44px}.cdcm-show input{width:20px;height:20px;margin:0}.cdcm fieldset{border:0;margin:14px 0 0;padding:0;min-width:0}.cdcm legend{padding:0;font-weight:600;font-size:14px}.cdcm-pick label,#cdcModelTopics label{display:flex;flex-direction:row;align-items:center;gap:10px;margin:0;min-height:44px;font-weight:500;font-size:16px;line-height:1.35}.cdcm-pick input,#cdcModelTopics input{flex:0 0 20px;width:20px;height:20px;min-height:0;margin:0}.cdcm-topics{border:1px solid #c6d3e0;border-radius:10px;padding:10px 12px;margin-top:6px}.cdcm-group{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:8px;font-weight:700}.cdcm-group button{min-height:44px;margin:0;padding:4px 14px;font-size:14px}#cdcModelTopics .cdcm-group button{background:#fff;color:#145495;border:1px solid #145495}.cdcm [hidden]{display:none!important}#cdcModelStatus{margin:10px 0;font-weight:600}#cdcModelStatus:empty{display:none}</style>
<div class="cdcm"><h2>प्रश्नपत्र बनाउनुहोस्</h2>
<p lang="ne">कक्षा र विषय छानेर बटन थिच्नुहोस्। CDC को Grid र नमुना प्रश्न अनुसार नयाँ प्रश्नपत्र बन्छ।</p>
<div class="cdcm-fields"><label class="wide">कक्षा<select id="cdcModelGrade"></select></label><label class="wide">विषय<select id="cdcModelSubject"></select></label>
<label class="wide">परीक्षा<select id="cdcModelTerm"></select></label><label class="wide" hidden>परीक्षाको नाम<input id="cdcModelExam" maxlength="120" autocomplete="off"></label></div>
<fieldset class="cdcm-pick"><legend>कुन पाठबाट प्रश्न राख्ने ?</legend><label><input id="cdcModelWhole" type="radio" name="cdcModelPart" checked>पूरा पाठ्यक्रम</label><label><input id="cdcModelTaught" type="radio" name="cdcModelPart">पढाएको पाठ मात्र छान्ने</label></fieldset>
<div id="cdcModelTopicArea" class="cdcm-topics" hidden><div class="cdcm-fields"><label class="wide">पूर्णाङ्क<input id="cdcModelMarks" type="number" inputmode="numeric" min="5" max="100" step="1" autocomplete="off"></label></div><div id="cdcModelTopics"></div></div>
<button id="cdcModelGenerate" class="cdcm-main" type="button">प्रश्नपत्र बनाउनुहोस्</button>
<details id="cdcModelMore"><summary>थप विकल्प (भाषा, सेट, विद्यालयको नाम)</summary><div class="cdcm-fields"><label>भाषा<select id="cdcModelLanguage"><option value="both">नेपाली र English</option><option value="ne">नेपाली मात्र</option><option value="en">English only</option></select></label><label>सेट<input id="cdcModelSet" maxlength="20" placeholder="Set A" autocomplete="off"></label>
<label class="wide">विद्यालयको नाम<input id="cdcModelSchool" maxlength="160" autocomplete="off"></label></div></details>
<p id="cdcModelStatus" role="status" aria-live="polite"></p></div>
<div id="cdcModelResult" hidden><div class="cdcm"><div class="cdcm-save"><button id="cdcModelPrint" type="button" disabled>Print / PDF</button><button id="cdcModelWord" type="button" disabled>Word फाइल</button></div>
<div class="cdcm-show"><label><input id="cdcModelAnswers" type="checkbox">उत्तर पनि राख्ने</label><label><input id="cdcModelGrid" type="checkbox">Grid तालिका पनि राख्ने</label></div></div>
<iframe id="cdcModelFrame" sandbox="allow-same-origin allow-modals" title="प्रश्नपत्र"></iframe></div>`;
const TERMS=['पहिलो त्रैमासिक परीक्षा','दोस्रो त्रैमासिक परीक्षा','तेस्रो त्रैमासिक परीक्षा','वार्षिक परीक्षा'],ne=n=>String(n).replace(/[0-9]/g,d=>'०१२३४५६७८९'[d]);
const MAKE='प्रश्नपत्र बनाउनुहोस्',AGAIN='अर्को नयाँ प्रश्नपत्र बनाउनुहोस्';
export function mountCdcModelPanel({host,permits,context,verify,catalog=CDC_MODEL_PAPERS,storage=globalThis.localStorage}){
 if(!host)return {refresh(){},reset(){}};
 const doc=host.ownerDocument;host.innerHTML=MARKUP;
 const $=name=>host.querySelector('#cdcModel'+name),say=t=>{$('Status').textContent=t};
 let current=null,run=0,busy=false,school=null,drawn=0,topicsOf=null;
 const option=(value,text)=>{const o=doc.createElement('option');o.value=String(value);o.textContent=text;return o;};
 const open=()=>catalog.filter(p=>permits(p.grade,p.key));
 const entry=()=>open().find(p=>String(p.grade)===$('Grade').value&&p.key===$('Subject').value);
 const historyKey=p=>'smss_cdc_model_paper_'+context().schoolId+'_'+p.grade+'_'+p.key;
 const read=key=>{try{const v=JSON.parse(storage.getItem(key)||'{}');return v&&typeof v==='object'?v:{}}catch{return {}}};
 const keep=(key,v)=>{try{storage.setItem(key,JSON.stringify(v))}catch{/* private browsing: the next set may repeat a question */}};
 const examName=()=>$('Term').value.trim()||$('Exam').value.trim(),taught=()=>$('Taught').checked;
 {const ask=option(' ',ASK_EXAM);ask.disabled=ask.hidden=true;$('Term').append(ask,...TERMS.map(x=>option(x,x)),option('','अर्को नाम लेख्ने'));$('Term').value=' ';}
 // Topics of the chosen class and subject. The ticks are remembered for each exam.
 const topicKey=p=>historyKey(p)+'_topics',ticks=()=>[...$('Topics').querySelectorAll('input')],chosen=()=>ticks().filter(x=>x.checked).map(x=>x.value);
 function keepTopics(){if(topicsOf)keep(topicKey(topicsOf),{...read(topicKey(topicsOf)),[examName()]:{topics:chosen(),marks:$('Marks').value}});}
 async function topics(){
  const mine=++drawn,p=entry();$('TopicArea').hidden=!taught()||!p;if(!taught()||!p)return;
  topicsOf=null;$('Topics').replaceChildren();
  const spec=(await p.load()).default;if(mine!==drawn)return;
  const saved=read(topicKey(p))[examName()],on=saved&&Array.isArray(saved.topics)?new Set(saved.topics):null;
  $('Marks').value=saved?.marks||spec.fullMarks;
  topicGroups(spec).forEach((g,i)=>{
   const head=doc.createElement('div'),title=doc.createElement('span'),all=doc.createElement('button'),rows=[];
   head.className='cdcm-group';title.textContent=g.title;all.type='button';head.append(title,all);$('Topics').append(head);
   const name=()=>{all.textContent=rows.every(x=>x.checked)?'सबै हटाउने':'सबै छान्ने'};
   for(const x of g.topics){
    const label=doc.createElement('label'),box=doc.createElement('input');box.type='checkbox';box.value=x.id;
    // Lessons start empty. The skills of a language paper (grammar, writing) start ticked.
    box.checked=on?on.has(x.id):i>0&&['nepali','english'].includes(p.key);
    box.onchange=()=>{name();keepTopics();clear();};rows.push(box);label.append(box,x.name);$('Topics').append(label);
   }
   all.onclick=()=>{const v=!rows.every(x=>x.checked);rows.forEach(x=>{x.checked=v});name();keepTopics();clear();};name();
  });
  topicsOf=p;
 }
 const drawTopics=()=>topics().catch(e=>say('पाठको सूची खुलेन: '+neError(e)));
 function chosenPaper(p,spec,more,seed){
  if(topicsOf!==p)throw forTeacher('पाठको सूची खुल्दै छ। एकछिनपछि फेरि थिच्नुहोस्।');
  const key=historyKey(p)+'_chosen',old=read(key).ids,used=Array.isArray(old)?old:[],fullMarks=Number($('Marks').value),r=customSpec(spec,{topics:chosen(),fullMarks,seed,used,more});
  if(!r.spec)throw forTeacher('छानिएको पाठबाट ठीक '+ne(fullMarks)+' पूर्णाङ्क मिल्दैन। '+(fullMarks>r.max&&r.max?'यी पाठबाट बढीमा '+ne(r.max)+' सम्म बन्छ। ':'')+(r.near.length?'मिल्ने पूर्णाङ्क: '+r.near.map(ne).join(' वा ')+'। ':'')+'पाठ थप्नुहोस् वा पूर्णाङ्क बदल्नुहोस्।');
  const paper=buildPaper(r.spec,{seed});keep(key,{ids:[...r.ids,...used].slice(0,r.ids.length*3)});
  return {spec:r.spec,paper,text:'छानिएको पाठबाट ठीक '+ne(r.spec.fullMarks)+' पूर्णाङ्कको प्रश्नपत्र तयार भयो।'+r.notes.map(x=>' '+x).join('')+(r.left.length?' छानिएको पाठबाट प्रश्न नबन्ने भाग राखिएन: '+r.left.join(', ')+'।':'')};
 }
 function clear(text=''){
  run++;current=null;const f=$('Frame');f.onload=null;f.removeAttribute('srcdoc');$('Result').hidden=true;$('Generate').textContent=MAKE;
  $('Print').disabled=$('Word').disabled=true;say(text);
 }
 function subjects(){
  const list=open().filter(p=>String(p.grade)===$('Grade').value),old=$('Subject').value;
  $('Subject').replaceChildren(...list.map(p=>option(p.key,p.name)));
  if(list.some(p=>p.key===old))$('Subject').value=old;
  languages();drawTopics();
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
 const settings=()=>({schoolName:$('School').value.trim(),examName:examName(),setName:$('Set').value.trim(),answers:$('Answers').checked,grid:$('Grid').checked,lang:current.spec.lang==='both'?$('Language').value:current.spec.lang});
 function show(){
  if(!current)return;
  const f=$('Frame'),mine=++run,made=current;$('Print').disabled=$('Word').disabled=true;
  f.onload=()=>{if(mine!==run||current!==made)return;$('Print').disabled=$('Word').disabled=false;};
  $('Result').hidden=false;$('Generate').textContent=AGAIN;f.srcdoc=renderPaper(made.spec,made.paper,settings());
 }
 const guarded=async(work,failed)=>{
  if(busy)return;busy=true;$('Generate').disabled=true;const mine=run;
  try{await work()}catch(e){if(mine===run||current===null)clear();say(e?.forTeacher?e.message:failed+neError(e))}
  finally{busy=false;$('Generate').disabled=false}
 };
 $('Generate').onclick=()=>guarded(async()=>{
  if($('Term').value===' '){$('Term').focus();clear(ASK_EXAM_FIRST);return}
  const p=entry();if(!p)return;
  clear('प्रश्नपत्र बन्दै छ…');const mine=run,same=await verify(p.grade,p.key),spec=(await p.load()).default,more=taught()&&p.more?(await p.more()).default[p.grade]:[];
  same();if(mine!==run)return;
  const seed=globalThis.crypto.getRandomValues(new Uint32Array(1))[0];let text;
  if(taught()){const made=chosenPaper(p,spec,more,seed);current={entry:p,spec:made.spec,paper:made.paper};text='कक्षा '+NE_CLASS[p.grade]+' '+spec.titleNe+': '+made.text;}
  else{const recent=read(historyKey(p)),paper=buildPaper(spec,{seed,recent});keep(historyKey(p),nextRecent(spec,paper,recent));current={entry:p,spec,paper};text='कक्षा '+NE_CLASS[p.grade]+' '+spec.titleNe+' को प्रश्नपत्र तयार भयो (पूर्णाङ्क '+ne(spec.fullMarks)+')।';}
  show();say(text+' शिक्षकले एक पटक पढेर मात्र प्रयोग गर्नुहोस्।');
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
 $('Grade').onchange=()=>{clear();subjects()};$('Subject').onchange=()=>{clear();languages();drawTopics()};
 $('Whole').onchange=$('Taught').onchange=()=>{clear();drawTopics()};$('Marks').onchange=()=>{keepTopics();clear()};
 $('Term').onchange=()=>{$('Exam').closest('label').hidden=!!$('Term').value;if(taught()){clear();drawTopics();}else show();};
 $('Exam').onchange=()=>{keepTopics();show()};
 for(const n of ['Language','Set','School','Answers','Grid'])$(n).onchange=show;
 return {refresh,reset(){school=null;host.hidden=true;$('School').value='';clear();}};
}
