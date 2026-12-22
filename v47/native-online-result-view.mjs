// Manage Exam → Online Result Publish (School Admin only). Pick a term and class,
// tick students (or keep all), publish once. Reads one class at a time, only when
// it is chosen; publishing itself stays in online-result-publish.mjs and the Rules.
import {neError} from './nepali-feedback.mjs';
import {enforceSchoolIdle} from './school-firebase-client.mjs';
import {loadSparkReviewedSaveReport} from './spark-reviewed-save-report.mjs';
import {resultMarksIncomplete,resultCodeName,publishClassOnlineResult,unpublishClassOnlineResult,ensureResultCodes,resultCodeSlipsHtml,withdrawStudentsOnlineResult} from './online-result-publish.mjs';
const CLASSES=['1','2','3','4','5','6','7','8','9','10'],TERMS=[['1st','First Term'],['2nd','Second Term'],['final','Final Term']];
const nameOf=st=>st.nameEnglish||st.name||st.nameNepali||st.id;
const nepali=n=>String(n).replace(/\d/g,d=>'०१२३४५६७८९'[d]);
const errorText=e=>/^smss\/(?:online-result|result-code|elective)-/.test(e?.code??'')||/^(?:पूरा|छानिएका)/.test(e?.message??'')?e.message:neError(e);
// Why a class cannot be opened yet, with the next step.
export function classProblem(e){
 if(e?.code==='smss/report-reviewed-save-missing')return 'यो कक्षाको अङ्क Mark Ledger मा Save भएको छैन। Marks Entry मा कक्षा खोलेर "तयार विषय एकैपटक Save गर्नुहोस्" थिच्नुहोस्।';
 if(e?.code==='smss/report-settings-missing')return 'यो कक्षाको पूर्णाङ्क सेटिङ बाँकी छ। Assessment Settings मा मिलाउनुहोस्।';
 return errorText(e);
}
// A student is ready when every mark is saved and an English name exists for the Result Code.
export function studentStates(report){
 return report.students.map(st=>{
  const row=report.summary.rows.find(r=>r.studentId===st.id),reason=!row||resultMarksIncomplete(row)?'अङ्क अपूरो':!resultCodeName(st)?'अङ्ग्रेजी नाम छैन':'';
  return {id:st.id,name:nameOf(st),rollNo:st.rollNo,ready:!reason,reason};
 });
}
const STYLE=`:host{display:block;font:15px system-ui,"Noto Sans Devanagari",sans-serif;color:#18344d}main{min-width:0}[hidden]{display:none!important}
section{background:#fff;border:1px solid #dbe5f0;border-radius:12px;padding:14px;margin:0 0 12px;max-width:820px;box-sizing:border-box}h2{font-size:17px;margin:0 0 8px}p{margin:8px 0;line-height:1.5}
.pick{display:grid;grid-template-columns:1fr 1fr;gap:10px;max-width:460px}label{display:block;font-weight:600}select,input[type=text]{display:block;width:100%;box-sizing:border-box;min-height:44px;margin-top:4px;font:inherit;padding:8px;border:1px solid #b9c9da;border-radius:8px;background:#fff;color:inherit}
button{font:inherit;font-weight:600;min-height:44px;padding:9px 16px;border-radius:9px;border:1px solid #c7d8ea;background:#eef4fb;color:#1b4a77;cursor:pointer;margin:4px 6px 4px 0}button:disabled{opacity:.5;cursor:default}
button.main{background:#0f766e;border-color:#0f766e;color:#fff;font-size:16px;min-height:50px}button.stop{background:#fdecec;border-color:#f1b9b9;color:#a11d1d}
.list{border:1px solid #dbe5f0;border-radius:10px;max-height:420px;overflow:auto;margin:10px 0}.list label{display:flex;align-items:center;gap:12px;min-height:44px;padding:4px 12px;border-bottom:1px solid #eef3f8;font-weight:500}.list label:last-child{border:0}.list label.off{color:#7b8a99}.list .all{background:#f3f8fd;font-weight:700;position:sticky;top:0}
input[type=checkbox]{width:22px;height:22px;flex:none;margin:0}.why{margin-left:auto;font-size:13px;color:#b45309}.state{border-radius:10px;padding:10px 12px;background:#fff6dd;border:1px solid #f0d58a}.state.live{background:#e8f7ee;border-color:#a9dcbd}
#status{white-space:pre-line;font-weight:600}#status.err{color:#b42318}#status.ok{color:#15803d}#status:empty{display:none}details{margin-top:10px}summary{cursor:pointer;min-height:44px;display:flex;align-items:center;font-weight:600;color:#175eb5}
@media(max-width:560px){button.main{width:100%;margin-right:0}}`;
const MARKUP=`<section><div class="pick"><label>परीक्षा<select id="term"></select></label><label>कक्षा<select id="classId"></select></label></div></section>
<section id="work" hidden><p id="state" class="state"></p><div class="list" id="students"></div><button type="button" class="main" id="publish"></button><button type="button" id="codes">Result Code सूची</button>
<details><summary>नतिजा हटाउने</summary><button type="button" class="stop" id="removeChosen">छानिएका विद्यार्थीको हटाउने</button><button type="button" class="stop" id="removeClass">पूरै कक्षाको हटाउने</button></details></section>
<p id="status" role="status" aria-live="polite"></p>
<section id="everyone"><h2>सबै कक्षा एकैपटक</h2><p>छानिएको परीक्षामा अङ्क पूरा भएका सबै कक्षाको नतिजा प्रकाशन हुन्छ।</p><button type="button" id="publishAll">सबै कक्षा प्रकाशन गर्ने</button></section>
<p>विद्यार्थीले Login पृष्ठको <b>Online Result</b> मा आफ्नो Result Code राखेर नतिजा हेर्छन्।</p>`;
export function mountNativeOnlineResult({host,connection,member,isCurrent,authorization=Promise.resolve(true),destination=null}){
 const element=host.ownerDocument.createElement('div');element.id='nativeOnlineResult';
 const root=element.attachShadow({mode:'open'}),doc=element.ownerDocument;
 root.innerHTML='<style>'+STYLE+'</style><main>'+MARKUP+'</main>';host.replaceChildren(element);
 const $=id=>root.getElementById(id),{auth,authSdk,db,api}=connection,year='2083';
 let disposed=false,busy=false,request=0,report=null,catalog=null;
 const live=()=>!disposed&&isCurrent()&&auth?.currentUser?.uid===member.uid;
 const say=(t,k='')=>{$('status').textContent=t;$('status').className=k};
 const actor={uid:member.uid,schoolId:member.schoolId,role:member.role,active:true},base={db,api,auth,actor,schoolId:member.schoolId,year};
 for(const [v,t] of TERMS)$('term').add(new Option(t,v));
 $('classId').add(new Option('— छान्नुहोस् —',''));for(const c of CLASSES)$('classId').add(new Option('Class '+c,c));
 const asked=destination?.searchParams;if(TERMS.some(t=>t[0]===asked?.get('term')))$('term').value=asked.get('term');
 if(member.role!=='school_admin'){root.querySelector('main').textContent='Online Result School Admin ले मात्र प्रकाशन गर्न मिल्छ।';return ()=>{disposed=true;element.remove()}}
 const boxes=()=>[...$('students').querySelectorAll('input[value]')],chosen=()=>boxes().filter(b=>b.checked).map(b=>b.value);
 const version=()=>catalog?.versions?.[year+'_'+$('classId').value+'_'+$('term').value];
 function sync(){
  const n=chosen().length,ready=boxes().filter(b=>!b.disabled).length,all=$('students').querySelector('#chooseAll');
  if(all){all.checked=ready>0&&n===ready;all.indeterminate=n>0&&n<ready;all.disabled=busy||!ready}
  for(const id of ['term','classId','codes','removeClass','publishAll'])$(id).disabled=busy;
  $('removeClass').disabled=$('removeChosen').disabled=busy||!version();if(!n)$('removeChosen').disabled=true;
  $('publish').disabled=busy||!n;$('publish').textContent=n?nepali(n)+' विद्यार्थीको नतिजा प्रकाशन गर्ने':'विद्यार्थी छान्नुहोस्';
 }
 function show(){
  const states=studentStates(report),waiting=states.filter(s=>!s.ready).length,v=version(),missing=report.missingSubjectNames??[];
  $('state').className='state'+(v?' live':'');
  $('state').textContent=(v?'✓ यो कक्षाको नतिजा Online मा छ।':'अझै Online मा राखिएको छैन।')+(waiting?' '+nepali(waiting)+' विद्यार्थी बाँकी छन्।':' सबै विद्यार्थी तयार छन्।')+(missing.length?' अङ्क Save बाँकी विषय: '+missing.join(', ')+'।':'');
  const list=$('students');list.replaceChildren();
  const row=(text,props,why='')=>{const l=doc.createElement('label'),b=doc.createElement('input'),t=doc.createElement('span');b.type='checkbox';Object.assign(b,props);t.textContent=text;l.append(b,t);if(why){const w=doc.createElement('span');w.className='why';w.textContent=why;l.append(w);l.className='off'}list.append(l);return l};
  row('सबै विद्यार्थी',{id:'chooseAll'}).className='all';
  for(const s of states)row((s.rollNo?s.rollNo+'. ':'')+s.name,{value:s.id,checked:s.ready,disabled:!s.ready},s.reason);
  $('work').hidden=false;sync();
 }
 const session=()=>{if(!live())throw Error('School session changed')};
 const readCatalog=async()=>{const s=await api.getDocFromServer(api.doc(db,'schools',member.schoolId,'released_exam_catalog','current'));session();catalog=s.exists()?s.data():null};
 const load=(classNo,term,check,onProgress=()=>{})=>loadSparkReviewedSaveReport({configuredMarks:false,configuredGrade:true,db,api,auth,actor,schoolId:member.schoolId,classNo,term,assertCurrent:check,onProgress});
 async function open(){
  const mine=++request,classNo=$('classId').value,term=$('term').value;report=null;$('work').hidden=true;say('');
  if(!classNo){sync();return}
  const check=()=>{session();if(mine!==request)throw Error('Selection changed')};
  say('कक्षा '+nepali(classNo)+' को अङ्क जाँचिँदैछ…');
  try{if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login expired');check();if(!catalog)await readCatalog();const data=await load(classNo,term,check);check();report=data;say('');show()}
  catch(e){if(mine===request&&live())say(classProblem(e),'err')}
 }
 async function run(question,fn){
  if(busy||!live()||question&&!doc.defaultView.confirm(question))return;
  const data=report,mine=request,check=()=>{session();if(report!==data||mine!==request)throw Error('Selection changed')};
  busy=true;sync();
  try{if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login expired');check();await fn(check,data);catalog=null;await readCatalog()}
  catch(e){if(live())say('रोकियो: '+errorText(e),'err')}
  finally{busy=false;if(live()){if(report){const keep=new Set(chosen());show();for(const b of boxes())b.checked=keep.has(b.value)}sync()}}
 }
 const expiresAt=()=>new Date(Date.now()+400*86400000),skippedText=r=>r.skipped.length?'\nबाँकी: '+r.skipped.map(s=>s.name+' ('+s.reason+')').join(', '):'';
 const termName=()=>$('term').selectedOptions[0].textContent;
 $('term').onchange=$('classId').onchange=()=>void open();
 $('students').onchange=e=>{if(e.target.id==='chooseAll')for(const b of boxes())if(!b.disabled)b.checked=e.target.checked;sync()};
 $('publish').onclick=()=>{const ids=chosen(),klass=$('classId').value,whole=ids.length===report?.students.length;
  return run('कक्षा '+nepali(klass)+', '+termName()+': '+nepali(ids.length)+' विद्यार्थीको नतिजा Online मा राख्ने?',async(check,data)=>{
   const r=await publishClassOnlineResult({...base,report:data,studentIds:whole?null:ids,expiresAt:expiresAt(),check,onProgress:t=>say(t)});
   say('✓ '+nepali(r.published)+' विद्यार्थीको नतिजा प्रकाशन भयो।'+skippedText(r)+'\n"Result Code सूची" छापेर विद्यार्थीलाई दिनुहोस्।','ok');
  })};
 $('codes').onclick=()=>run('',async(check,data)=>{
  const klass=$('classId').value,{codes,unnamed}=await ensureResultCodes({db,api,auth,actor,schoolId:member.schoolId,classId:klass,students:data.students,check});
  const url=URL.createObjectURL(new Blob([resultCodeSlipsHtml({schoolName:data.school?.nameEnglish||member.schoolId,classId:klass,students:data.students,codes})],{type:'text/html'})),a=doc.createElement('a');
  a.href=url;a.download='Result-Code-Class-'+klass+'.html';doc.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  say('Result Code सूची Download भयो।'+(unnamed.length?'\nअङ्ग्रेजी नाम थप्नुपर्ने: '+unnamed.map(nameOf).join(', '):''),'ok');
 });
 $('removeChosen').onclick=()=>{const ids=chosen();return run(nepali(ids.length)+' विद्यार्थीको Online नतिजा हटाउने?',async check=>{const r=await withdrawStudentsOnlineResult({...base,classId:$('classId').value,term:$('term').value,studentIds:ids,check});say(nepali(r.removed)+' विद्यार्थीको नतिजा हटाइयो।','ok')})};
 $('removeClass').onclick=()=>run('कक्षा '+nepali($('classId').value)+', '+termName()+' को पूरै Online नतिजा हटाउने?',async check=>{const r=await unpublishClassOnlineResult({...base,classId:$('classId').value,term:$('term').value,check});say(r.removed?'कक्षाको Online नतिजा हटाइयो।':'यो नतिजा Online मा थिएन।','ok')});
 $('publishAll').onclick=()=>{const term=$('term').value;return run(termName()+': अङ्क पूरा भएका सबै कक्षाको नतिजा Online मा राख्ने?',async()=>{
  const lines=[];
  for(const c of CLASSES){
   say('कक्षा '+nepali(c)+' जाँचिँदैछ…\n'+lines.join('\n'));
   try{
    const data=await load(c,term,session);session();
    if(data.summary?.complete!==true){lines.push('कक्षा '+nepali(c)+': अङ्क अपूरो');continue}
    const r=await publishClassOnlineResult({...base,report:data,expiresAt:expiresAt(),check:session});
    lines.push('✓ कक्षा '+nepali(c)+': '+nepali(r.published)+' प्रकाशित'+(r.skipped.length?' ('+r.skipped.map(s=>s.name+': '+s.reason).join(', ')+')':''));
   }catch(e){session();if(e?.code==='smss/online-result-disabled')throw e;lines.push('कक्षा '+nepali(c)+': '+(/^smss\/report-/.test(e?.code??'')?'अङ्क वा सेटिङ बाँकी':errorText(e)))}
  }
  say(lines.join('\n'),'ok');
 })};
 sync();element.inert=true;
 void Promise.resolve(authorization).then(allowed=>{if(allowed===true&&!disposed&&isCurrent()){element.inert=false;const c=asked?.get('classId');if(CLASSES.includes(c)){$('classId').value=c;void open()}}});
 return ()=>{disposed=true;request++;element.remove()};
}
