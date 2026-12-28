import {askForExam,ASK_EXAM_FIRST} from './exam-choice.mjs';
// Manage Exam → Online Result Publish (School Admin only). Pick a term and class,
// tick students (or keep all), publish once. Reads one class at a time, only when
// it is chosen; publishing itself stays in online-result-publish.mjs and the Rules.
import {neError} from './nepali-feedback.mjs';
import {enforceSchoolIdle} from './school-firebase-client.mjs';
import {onlineResultLink} from './online-result-link.mjs';
import {loadSparkReviewedSaveReport} from './spark-reviewed-save-report.mjs';
import {resultMarksIncomplete,resultCodeName,publishedStudents,publishClassOnlineResult,unpublishClassOnlineResult,ensureResultCodes,resultCodeSlipsHtml,withdrawStudentsOnlineResult} from './online-result-publish.mjs?v=3';
const CLASSES=['1','2','3','4','5','6','7','8','9','10','11','12'],TERMS=[['1st','First Term'],['2nd','Second Term'],['3rd','Third Term'],['final','Final Term']];
const nameOf=st=>st.nameEnglish||st.name||st.nameNepali||st.id;
const nepali=n=>String(n).replace(/\d/g,d=>'०१२३४५६७८९'[d]);
const errorText=e=>/^smss\/(?:online-result|result-code|elective)-/.test(e?.code??'')||/^(?:पूरा|छानिएका)/.test(e?.message??'')?e.message:neError(e);
const CLASS_REASONS=[
 [/no longer matches the full class roster|do not exactly match verified roster|Canonical complete roster order/,'अङ्क Save गरेपछि यो कक्षामा विद्यार्थी थपिएको वा हटेको छ। त्यसैले सुरक्षित अङ्क अहिलेको विद्यार्थी सूचीसँग मिलेन।'],
 [/^Inactive student in reviewed roster$/,'यो कक्षाको सूचीमा निष्क्रिय (Inactive) विद्यार्थी छ। Student Record मा त्यो विद्यार्थीको अवस्था जाँच्नुहोस्।'],
 [/^Class has no students$/,'यो कक्षामा विद्यार्थी दर्ता छैनन्।'],
 [/^Complete class subject catalog required$/,'यो कक्षामा विषय राखिएको छैन। Subjects मा विषय थप्नुहोस्।'],
 [/^Saved class is missing or stale$/,'अङ्क Save गरेपछि विषयको पूर्णाङ्क सेटिङ फेरिएको छ। Assessment Settings जाँच्नुहोस्।']
];
// Why a class cannot be opened yet, with the next step.
export function classProblem(e){
 if(e?.code==='smss/report-reviewed-save-missing')return 'यो कक्षाको अङ्क Mark Ledger मा Save भएको छैन। Marks Entry मा कक्षा खोलेर "तयार विषय एकैपटक Save गर्नुहोस्" थिच्नुहोस्।';
 if(e?.code==='smss/report-settings-missing')return 'यो कक्षाको पूर्णाङ्क सेटिङ बाँकी छ। Assessment Settings मा मिलाउनुहोस्।';
 const text=errorText(e),reason=String(e?.message??'');
 const known=CLASS_REASONS.find(([pattern])=>pattern.test(reason));
 if(known)return known[1];
 // Never leave only "request failed": name the technical reason so it can be found.
 return text===neError('')&&reason?text+'\nकारण: '+reason.slice(0,200):text;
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
.pick{display:grid;grid-template-columns:1fr 1fr;gap:10px;max-width:460px}label{display:block;font-weight:600}select,input[type=text]{display:block;width:100%;box-sizing:border-box;min-height:44px;margin-top:4px;font:inherit;font-size:16px;padding:8px;border:1px solid #b9c9da;border-radius:8px;background:#fff;color:inherit}
button{font:inherit;font-weight:600;min-height:44px;padding:9px 16px;border-radius:9px;border:1px solid #c7d8ea;background:#eef4fb;color:#1b4a77;cursor:pointer;margin:4px 6px 4px 0}button:disabled{opacity:.5;cursor:default}
button.main{background:#0f766e;border-color:#0f766e;color:#fff;font-size:16px;min-height:50px}button.stop{background:#fdecec;border-color:#f1b9b9;color:#a11d1d}
.list{border:1px solid #dbe5f0;border-radius:10px;max-height:420px;overflow:auto;margin:10px 0}.list label{display:flex;align-items:center;gap:12px;min-height:44px;padding:4px 12px;border-bottom:1px solid #eef3f8;font-weight:500}.list label:last-child{border:0}.list label.off{color:#7b8a99}.list .all{background:#f3f8fd;font-weight:700;position:sticky;top:0}
input[type=checkbox]{width:22px;height:22px;flex:none;margin:0}.why{margin-left:auto;font-size:13px;color:#b45309;text-align:right}.on{color:#15803d;font-weight:700}.tip{font-size:13px;color:#55697e}.two{display:flex;flex-wrap:wrap;gap:8px}.two button{margin:0 0 6px;min-height:50px}.state{border-radius:10px;padding:10px 12px;background:#fff6dd;border:1px solid #f0d58a}.state.live{background:#e8f7ee;border-color:#a9dcbd}
.classes{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px}.classes button{margin:0;min-height:52px}.classes button.live{background:#e8f7ee;border-color:#a9dcbd;color:#15803d}
#status{white-space:pre-line;font-weight:600}#status.err{color:#b42318}#status.ok{color:#15803d}#status:empty{display:none}details{margin-top:10px}summary{cursor:pointer;min-height:44px;display:flex;align-items:center;font-weight:600;color:#175eb5}
@media(max-width:560px){.two button{width:100%}.pick label:has(>#classId){grid-column:1/-1}}`;
const MARKUP=`<section><h2>कक्षा र विद्यार्थी छानेर प्रकाशन</h2><div class="pick"><label>परीक्षा<select id="term"></select></label><label>कक्षा<select id="classId"></select></label></div><div id="classPick"><p class="tip">कक्षा थिच्नुहोस्। विद्यार्थीको सूची आउँछ, अनि पूरा कक्षा वा चाहिएका विद्यार्थी मात्र छान्न मिल्छ।</p><div class="classes" id="classes"></div></div><button type="button" id="otherClass" style="margin-top:10px">← अर्को कक्षा छान्ने</button></section>
<section id="work" hidden><p id="state" class="state"></p><p class="tip">जसको नतिजा राख्ने वा हटाउने हो, उसमा ✓ लगाउनुहोस्।</p><div class="list" id="students"></div>
<div class="two"><button type="button" class="main" id="publish"></button><button type="button" class="stop" id="remove"></button></div><button type="button" id="codes">Result Code सूची छाप्ने</button></section>
<p id="status" role="status" aria-live="polite"></p>
<section id="everyone"><h2>सबै कक्षा एकैपटक</h2><p id="overview"></p><button type="button" id="publishAll">सबै कक्षाको प्रकाशन गर्ने</button><button type="button" class="stop" id="removeAll">सबै कक्षाको हटाउने</button><p class="tip">प्रकाशन गर्दा अङ्क पूरा भएका कक्षा मात्र Online मा जान्छन्।</p></section>
<section id="share"><h2>नतिजा हेर्ने Link</h2><p class="tip">यो Link विद्यार्थी र अभिभावकलाई पठाउनुहोस्। Login चाहिँदैन; आफ्नो Result Code राखेर नतिजा हेर्छन्।</p><input type="text" id="link" readonly aria-label="नतिजा हेर्ने Link"><div class="two" style="margin-top:8px"><button type="button" id="copyLink">Link Copy गर्ने</button><button type="button" id="shareLink">Link पठाउने (Share)</button></div><p id="linkNote" class="on" role="status"></p></section>
<p class="tip">बटन नथिचेसम्म कुनै नतिजा Online मा जाँदैन। प्रकाशित नतिजा विद्यार्थीले माथिको Link वा Login पृष्ठको <b>Online Result</b> मा Result Code राखेर हेर्छन्।</p>`;
export function mountNativeOnlineResult({host,connection,member,isCurrent,authorization=Promise.resolve(true),destination=null}){
 const element=host.ownerDocument.createElement('div');element.id='nativeOnlineResult';
 const root=element.attachShadow({mode:'open'}),doc=element.ownerDocument;
 root.innerHTML='<style>'+STYLE+'</style><main>'+MARKUP+'</main>';host.replaceChildren(element);
 const $=id=>root.getElementById(id),{auth,authSdk,db,api}=connection,year='2083';
 let disposed=false,busy=false,request=0,report=null,catalog,online=new Set();
 const live=()=>!disposed&&isCurrent()&&auth?.currentUser?.uid===member.uid;
 const say=(t,k='')=>{$('status').textContent=t;$('status').className=k};
 const actor={uid:member.uid,schoolId:member.schoolId,role:member.role,active:true},base={db,api,auth,actor,schoolId:member.schoolId,year};
 for(const [v,t] of TERMS)$('term').add(new Option(t,v));
 askForExam($('term'));
 $('classId').add(new Option('— छान्नुहोस् —',''));for(const c of CLASSES)$('classId').add(new Option('Class '+c,c));
 const asked=destination?.searchParams;if(TERMS.some(t=>t[0]===asked?.get('term')))$('term').value=asked.get('term');
 if(member.role!=='school_admin'){root.querySelector('main').textContent='Online Result School Admin ले मात्र प्रकाशन गर्न मिल्छ।';return ()=>{disposed=true;element.remove()}}
 for(const c of CLASSES){const b=doc.createElement('button');b.type='button';b.dataset.class=c;b.onclick=()=>{$('classId').value=c;void open()};$('classes').append(b)}
 $('otherClass').onclick=()=>{$('classId').value='';void open()};
 const link=onlineResultLink(member.schoolId),nav=doc.defaultView.navigator;$('link').value=link;$('shareLink').hidden=!nav.share;
 $('link').onclick=()=>$('link').select();
 $('copyLink').onclick=async()=>{try{await nav.clipboard.writeText(link);$('linkNote').textContent='✓ Link Copy भयो।'}catch{$('link').focus();$('link').select();$('linkNote').textContent='माथिको Link थिचेर Copy गर्नुहोस्।'}};
 $('shareLink').onclick=()=>nav.share({title:'Online Result',url:link}).catch(()=>{});
 const boxes=()=>[...$('students').querySelectorAll('input[value]')],chosen=()=>boxes().filter(b=>b.checked).map(b=>b.value);
 const scope=(c=$('classId').value)=>year+'_'+c+'_'+$('term').value,version=c=>catalog?.versions?.[scope(c)];
 function sync(){
  const ids=chosen(),n=ids.length,total=boxes().filter(b=>!b.disabled).length,all=$('students').querySelector('#chooseAll');
  if(all){all.checked=total>0&&n===total;all.indeterminate=n>0&&n<total;all.disabled=busy||!total}
  const ready=new Set(report?studentStates(report).filter(s=>s.ready).map(s=>s.id):[]),put=ids.filter(id=>ready.has(id)).length,off=ids.filter(id=>online.has(id)).length;
  for(const id of ['term','classId','codes','publishAll'])$(id).disabled=busy;
  $('publish').disabled=busy||!put;$('publish').textContent=put?nepali(put)+' विद्यार्थीको नतिजा प्रकाशन गर्ने':'प्रकाशन गर्ने (पहिले विद्यार्थी छान्नुहोस्)';
  $('remove').disabled=busy||!off;$('remove').textContent=off?nepali(off)+' विद्यार्थीको Online बाट हटाउने':'Online बाट हटाउने';$('remove').hidden=!online.size;
  const live=CLASSES.filter(version);
  for(const o of $('classId').options)if(o.value)o.textContent='Class '+o.value+(version(o.value)?' ✓ Online':'');
  const picked=!!$('classId').value;$('classPick').hidden=picked;$('otherClass').hidden=!picked;$('otherClass').disabled=busy;
  for(const b of $('classes').children){const on=!!version(b.dataset.class);b.disabled=busy;b.className=on?'live':'';b.textContent='कक्षा '+nepali(b.dataset.class)+(on?' ✓ Online':'')}
  $('overview').textContent=catalog===undefined||!$('term').value?'':live.length?'अहिले Online मा: कक्षा '+live.map(nepali).join(', '):'अहिले कुनै कक्षाको नतिजा Online मा छैन।';
  $('removeAll').disabled=busy||!live.length;if(!$('term').value)$('publishAll').disabled=true;
 }
 function show(){
  const states=studentStates(report),ready=states.filter(s=>s.ready).length,missing=report.missingSubjectNames??[];
  $('state').className='state'+(online.size?' live':'');
  $('state').textContent=(online.size?'✓ '+nepali(online.size)+' / '+nepali(states.length)+' विद्यार्थीको नतिजा Online मा छ।':'कसैको नतिजा Online मा छैन।')+' प्रकाशन गर्न तयार: '+nepali(ready)+'।'+(missing.length?' अङ्क Save बाँकी विषय: '+missing.join(', ')+'।':'');
  const list=$('students'),keep=new Set(chosen());list.replaceChildren();
  const row=(text,props,why='',kind='why')=>{const l=doc.createElement('label'),b=doc.createElement('input'),t=doc.createElement('span');b.type='checkbox';Object.assign(b,props);t.textContent=text;l.append(b,t);if(why){const w=doc.createElement('span');w.className='why '+kind;w.textContent=why;l.append(w)}if(b.disabled)l.className='off';list.append(l);return l};
  row('सबै विद्यार्थी',{id:'chooseAll'}).className='all';
  for(const s of states){const on=online.has(s.id);row((s.rollNo?s.rollNo+'. ':'')+s.name,{value:s.id,checked:keep.has(s.id),disabled:!s.ready&&!on},[on?'✓ Online':'',s.reason].filter(Boolean).join(' · '),on?'on':'')}
  $('work').hidden=false;sync();
 }
 const session=()=>{if(!live())throw Error('School session changed')};
 const readCatalog=async()=>{const s=await api.getDocFromServer(api.doc(db,'schools',member.schoolId,'released_exam_catalog','current'));session();catalog=s.exists()?s.data():null};
 const readOnline=async()=>{online=report?await publishedStudents({catalog,schoolId:member.schoolId,scopeId:scope(),studentIds:report.students.map(s=>s.id)}):new Set()};
 const load=(classNo,term,check,onProgress=()=>{})=>loadSparkReviewedSaveReport({configuredMarks:false,configuredGrade:true,db,api,auth,actor,schoolId:member.schoolId,classNo,term,assertCurrent:check,onProgress});
 async function open(){
  const mine=++request,classNo=$('classId').value,term=$('term').value;report=null;online=new Set();$('students').replaceChildren();$('work').hidden=true;say('');
  if(!classNo||!term){sync();if(!term)say(ASK_EXAM_FIRST);return}
  sync();const check=()=>{session();if(mine!==request)throw Error('Selection changed')};
  say('कक्षा '+nepali(classNo)+' को अङ्क जाँचिँदैछ…');
  try{if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login expired');check();if(catalog===undefined)await readCatalog();const data=await load(classNo,term,check);check();report=data;await readOnline();check();say('');show()}
  catch(e){if(mine===request&&live())say(classProblem(e),'err')}
 }
 async function run(question,fn){
  if(busy||!live()||question&&!doc.defaultView.confirm(question))return;
  const data=report,mine=request,check=()=>{session();if(report!==data||mine!==request)throw Error('Selection changed')};
  busy=true;sync();
  try{if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login expired');check();await fn(check,data)}
  catch(e){if(live())say('रोकियो: '+errorText(e),'err')}
  finally{busy=false;if(live()){try{await readCatalog();await readOnline()}catch{}if(live()){if(report)show();sync()}}}
 }
 const expiresAt=()=>new Date(Date.now()+400*86400000),skippedText=r=>r.skipped.length?'\nबाँकी: '+r.skipped.map(s=>s.name+' ('+s.reason+')').join(', '):'';
 // A corrected name takes the old Grade Sheet offline in every exam; say whose to publish again.
 const retiredText=r=>r.retired?.length?'\nनाम फेरिएकाले पुरानो Result Code बन्द भयो: '+r.retired.map(s=>s.name).join(', ')+'। अरू परीक्षाको नतिजा पनि Online मा थियो भने त्यो फेरि प्रकाशन गर्नुहोस्।':'';
 const termName=()=>$('term').selectedOptions[0].textContent;
 $('term').onchange=$('classId').onchange=()=>void open();
 $('students').onchange=e=>{if(e.target.id==='chooseAll')for(const b of boxes())if(!b.disabled)b.checked=e.target.checked;sync()};
 $('publish').onclick=()=>{const ready=new Set(studentStates(report).filter(s=>s.ready).map(s=>s.id)),ids=chosen().filter(id=>ready.has(id)),klass=$('classId').value,whole=ids.length===report?.students.length;
  return run('कक्षा '+nepali(klass)+', '+termName()+': '+nepali(ids.length)+' विद्यार्थीको नतिजा Online मा राख्ने?',async(check,data)=>{
   const r=await publishClassOnlineResult({...base,report:data,studentIds:whole?null:ids,expiresAt:expiresAt(),check,onProgress:t=>say(t)});
   say('✓ '+nepali(r.published)+' विद्यार्थीको नतिजा प्रकाशन भयो।'+skippedText(r)+retiredText(r)+'\n"Result Code सूची" छापेर विद्यार्थीलाई दिनुहोस्।','ok');
  })};
 $('codes').onclick=()=>run('',async(check,data)=>{
  const klass=$('classId').value,{codes,unnamed,retired}=await ensureResultCodes({db,api,auth,actor,schoolId:member.schoolId,classId:klass,students:data.students,check});
  const url=URL.createObjectURL(new Blob([resultCodeSlipsHtml({schoolName:data.school?.nameEnglish||member.schoolId,classId:klass,students:data.students,codes})],{type:'text/html'})),a=doc.createElement('a');
  a.href=url;a.download='Result-Code-Class-'+klass+'.html';doc.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  say('Result Code सूची Download भयो।'+(unnamed.length?'\nअङ्ग्रेजी नाम थप्नुपर्ने: '+unnamed.map(nameOf).join(', '):'')+(retired.length?'\nनाम फेरिएकाले पुरानो Result Code बन्द भयो, नतिजा फेरि प्रकाशन गर्नुहोस्: '+data.students.filter(s=>retired.includes(s.id)).map(nameOf).join(', '):''),'ok');
 });
 $('remove').onclick=()=>{const ids=chosen().filter(id=>online.has(id)),klass=$('classId').value;return run('कक्षा '+nepali(klass)+', '+termName()+': '+nepali(ids.length)+' विद्यार्थीको नतिजा Online बाट हटाउने? अङ्क मेटिँदैन; पछि फेरि प्रकाशन गर्न मिल्छ।',async check=>{
  const r=await withdrawStudentsOnlineResult({...base,classId:klass,term:$('term').value,studentIds:ids,check});say('✓ '+nepali(r.removed)+' विद्यार्थीको नतिजा Online बाट हटाइयो।','ok')})};
 $('removeAll').onclick=()=>{const list=CLASSES.filter(c=>version(c)),term=$('term').value;return run(termName()+': कक्षा '+list.map(nepali).join(', ')+' को सबै नतिजा Online बाट हटाउने? अङ्क मेटिँदैन।',async()=>{
  for(const c of list){say('कक्षा '+nepali(c)+' हटाइँदैछ…');await unpublishClassOnlineResult({...base,classId:c,term,check:session})}
  say('✓ '+termName()+' को सबै नतिजा Online बाट हटाइयो।','ok')})};
 $('publishAll').onclick=()=>{const term=$('term').value;return run(termName()+': अङ्क पूरा भएका सबै कक्षाको नतिजा Online मा राख्ने?',async()=>{
  const lines=[];
  for(const c of CLASSES){
   say('कक्षा '+nepali(c)+' जाँचिँदैछ…\n'+lines.join('\n'));
   try{
    const data=await load(c,term,session);session();
    if(data.summary?.complete!==true){lines.push('कक्षा '+nepali(c)+': अङ्क अपूरो');continue}
    const r=await publishClassOnlineResult({...base,report:data,expiresAt:expiresAt(),check:session});
    lines.push('✓ कक्षा '+nepali(c)+': '+nepali(r.published)+' प्रकाशित'+(r.skipped.length?' ('+r.skipped.map(s=>s.name+': '+s.reason).join(', ')+')':'')+(r.retired.length?' — नाम फेरिएका: '+r.retired.map(s=>s.name).join(', '):''));
   }catch(e){session();if(e?.code==='smss/online-result-disabled')throw e;lines.push('कक्षा '+nepali(c)+': '+(/^smss\/report-/.test(e?.code??'')?'अङ्क वा सेटिङ बाँकी':errorText(e)))}
  }
  say(lines.join('\n'),'ok');
 })};
 sync();element.inert=true;
 void Promise.resolve(authorization).then(allowed=>{if(allowed===true&&!disposed&&isCurrent()){element.inert=false;if(live()&&catalog===undefined)void readCatalog().then(()=>{if(!disposed)sync()}).catch(()=>{});const c=asked?.get('classId');if(CLASSES.includes(c)){$('classId').value=c;void open()}}});
 return ()=>{disposed=true;request++;element.remove()};
}
