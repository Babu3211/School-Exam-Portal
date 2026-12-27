import {askOption,ASK_EXAM_FIRST} from './exam-choice.mjs';
// "सम्पूर्ण रिपोर्ट": one page with everything the school has recorded, and what matches or does not (School Admin only).
// Reads only. It never corrects anything; every finding links to the page where the Admin can correct it.
import {neError} from './nepali-feedback.mjs';
import {enforceSchoolIdle} from './school-firebase-client.mjs';
import {loadSchoolReportData} from './school-report-data.mjs';
import {buildSchoolReport,resultRow,RESULT_HEADERS,classLabel} from './school-report-core.mjs';
import {MAIN_TERMS} from './subject-manager-core.mjs';
import {loadSparkReviewedSaveReport} from './spark-reviewed-save-report.mjs';
import {wallResultRows} from './report-print.mjs';
import {openPrintable} from './print-preview.mjs';
import {excelWorkbook} from './excel-workbook.mjs';
import {bsToday} from './bs-today.mjs';
const STATES=[['bad','✗','नमिलेको'],['todo','!','भर्न बाँकी'],['unread','?','जाँच्न नसकिएको'],['ok','✓','मिलेको']];
const SHOWN=100,PRINTED={bad:40,todo:10,unread:10};// long "to fill in" lists of names stay in the Excel file
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const STYLE=`:host{display:block;font:15px/1.5 system-ui,"Noto Sans Devanagari",sans-serif;color:#18344d}main{min-width:0}[hidden]{display:none!important}
section{background:#fff;border:1px solid #dbe5f0;border-radius:12px;padding:14px;margin:0 0 12px;box-sizing:border-box;min-width:0}h2{font-size:17px;margin:0 0 10px;color:#175e9e}p{margin:8px 0}.tip{font-size:13px;color:#55697e}
main button{font:inherit;font-weight:600;min-height:44px;padding:9px 16px;border-radius:9px;border:1px solid #c7d8ea;background:#eef4fb;color:#1b4a77;cursor:pointer;margin:4px 6px 4px 0}main button:disabled{opacity:.5;cursor:default}main button:focus-visible,summary:focus-visible{outline:3px solid #ffb44a;outline-offset:2px}
.bad{--c:#b42318;--b:#fdeceb}.todo{--c:#8a5300;--b:#fff4dc}.ok{--c:#146c37;--b:#e8f7ee}.unread{--c:#4a5b6c;--b:#eef1f5}
.states{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 6px}.states span{flex:1 1 76px;min-width:0;color:var(--c);background:var(--b);border-radius:10px;padding:8px 12px;font-weight:600;font-size:14px}.states b{display:block;font-size:26px;line-height:1.25}
summary{cursor:pointer;min-height:24px}.area{border-top:1px solid #e3ebf3}.area:first-child{border-top:0}.area>summary{display:flex;align-items:center;gap:8px;padding:13px 2px;list-style:none;font-weight:600;font-size:16px}.area>summary::-webkit-details-marker{display:none}.area>summary::after{content:"›";font-size:22px;line-height:1;color:#7b8ea3;transition:transform .15s}.area[open]>summary::after{transform:rotate(90deg)}.area>summary .name{flex:1;min-width:0}
.pill{font-size:13px;font-weight:700;color:var(--c);background:var(--b);border-radius:20px;padding:3px 10px;white-space:nowrap}
.inside{padding:0 0 14px}.check>summary{padding:9px 0}.check .n{color:var(--c);font-weight:700}.check ul,.rights ul{margin:2px 0 8px;padding-left:20px;max-height:300px;overflow:auto}.check li,.rights li{margin:3px 0;overflow-wrap:anywhere}.rights>summary{padding:9px 0;color:#146c37}h3{font-size:14px;margin:14px 0 6px;color:#175e9e}
.scroll{overflow-x:auto;overscroll-behavior-x:contain;max-width:100%}table{border-collapse:collapse;min-width:100%;font-size:14px}th,td{border-bottom:1px solid #e3ebf3;padding:7px 10px;text-align:left;vertical-align:top}th,td{overflow-wrap:break-word;word-break:normal}th{background:#eef4fb;white-space:nowrap}td:first-child{white-space:nowrap}td.wide{min-width:200px}
label{display:inline-block;font-weight:600}select{display:block;min-height:44px;margin-top:4px;font:inherit;font-size:16px;padding:8px;border:1px solid #b9c9da;border-radius:8px;background:#fff;color:inherit}
#status{font-weight:600}#status:empty{display:none}#status.err{color:#b42318}
@media(max-width:560px){section{padding:12px}.actions{display:flex;gap:8px}.actions button{flex:1;margin:0;padding:9px 6px}.states span{padding:8px 10px;font-size:13px}.area>summary{flex-wrap:wrap}.area>summary .name{flex:1 1 calc(100% - 40px);order:0}.area>summary::after{order:1}.area>summary .pill{order:2}}`;
const MARKUP=`<p id="status" role="status" aria-live="polite"></p><div id="body" hidden>
<section><div class="states" id="states"></div>
<p class="actions"><button type="button" id="print">छाप्ने</button><button type="button" id="excel">Excel</button><button type="button" id="refresh">ताजा गर्ने</button></p></section>
<section><p class="tip" style="margin-top:0">नाम थिचेर विवरण खोल्नुहोस्। <span id="when"></span></p><div id="areas"></div></section>
<div id="resultBox"><label>परीक्षाको नतिजा<select id="term"></select></label><p id="resultStatus" class="tip" role="status"></p><div class="scroll" id="results"></div></div></div>`;
export function reportPrintHtml({school,date,report,results,resultTitle}){
 const table=(headers,rows)=>'<table><thead><tr>'+headers.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
 const checks=STATES.slice(0,3).map(([state,mark,label])=>{const list=report.checks.filter(c=>c.state===state);if(!list.length)return '';
  return '<h2>'+mark+' '+label+'</h2>'+list.map(c=>'<p class="c"><b>'+esc(c.area)+':</b> '+esc(c.title)+' — '+c.items.length+(c.items.length>PRINTED[state]?' (सूची Excel मा)':'')+'</p>'+(c.items.length>PRINTED[state]?'':'<ul'+(c.items.length>8&&c.items.every(i=>i.length<60)?' class="many"':'')+'>'+c.items.map(i=>'<li>'+esc(i)+'</li>').join('')+'</ul>')).join('')}).join('');
 return '<!doctype html><html lang="ne"><head><meta charset="utf-8"><title>सम्पूर्ण रिपोर्ट</title><style>@page{size:A4;margin:12mm}body{font:10.5pt/1.45 "Noto Sans Devanagari",Arial,sans-serif;color:#111;margin:0}h1{font-size:16pt;text-align:center;margin:0}.sub{text-align:center;margin:1mm 0 5mm}h2{font-size:12.5pt;margin:5mm 0 2mm;border-bottom:1px solid #888;break-after:avoid}table{border-collapse:collapse;width:100%;font-size:9pt}th,td{border:1px solid #888;padding:1mm 1.5mm;text-align:left;vertical-align:top;overflow-wrap:anywhere}th{background:#eee}tr{break-inside:avoid}thead{display:table-header-group}ul{margin:0 0 2mm;padding-left:6mm;font-size:9pt}ul.many{columns:3;column-gap:6mm}.c{margin:1mm 0;break-after:avoid}.n{font-size:9pt;margin:1mm 0}@media screen{body{padding:6mm}}</style></head><body><h1>'+esc(school)+'</h1><p class="sub">सम्पूर्ण रिपोर्ट — '+esc(date)+'</p>'
  +table(report.cards.map(c=>c[0]),[report.cards.map(c=>c[1])])
  +'<h2>के मिलेको छ, के मिलेको छैन</h2>'+table(['विषय','नमिलेको','भर्न बाँकी','मिलेको'],report.areas.map(a=>[a.title,a.unread.length?'जाँचिएको छैन':a.bad.length||'—',a.todo.length||'—',a.ok.length||'—']))+checks
  +(results?.length?'<h2>परीक्षाको नतिजा — '+esc(resultTitle)+'</h2>'+table(RESULT_HEADERS,results):'')
  +report.sections.map(s=>'<h2>'+esc(s.title)+'</h2>'+(s.note?'<p class="n">'+esc(s.note)+'</p>':'')+(s.rows.length?table(s.headers,s.rows):'')).join('')+'</body></html>';
}
export function mountNativeSchoolReport({host,connection,member,isCurrent,navigate=()=>{}}){
 const doc=host.ownerDocument,element=doc.createElement('div');element.id='nativeSchoolReport';
 const root=element.attachShadow({mode:'open'});root.innerHTML='<style>'+STYLE+'</style><main>'+MARKUP+'</main>';host.replaceChildren(element);
 const $=id=>root.getElementById(id),{auth,authSdk,db,api}=connection;
 let disposed=false,request=0,resultRequest=0,data=null,report=null,results=[];
 // The results sit inside the marks part, which is drawn again on every refresh.
 const resultBox=$('resultBox'),termSelect=$('term'),resultStatus=$('resultStatus'),resultTable=$('results');resultBox.remove();
 const close=()=>{disposed=true;element.remove()};
 if(member.role!=='school_admin'){root.querySelector('main').textContent='सम्पूर्ण रिपोर्ट School Admin ले मात्र हेर्न मिल्छ।';return close}
 const live=()=>!disposed&&isCurrent()&&auth?.currentUser?.uid===member.uid,say=(t,k='')=>{$('status').textContent=t;$('status').className=k};
 const el=(tag,text='',cls='')=>{const e=doc.createElement(tag);if(text!=='')e.textContent=text;if(cls)e.className=cls;return e};
 const table=(headers,rows)=>{
  const t=el('table'),head=t.createTHead().insertRow(),body=t.createTBody();for(const h of headers){const th=el('th',h);th.scope='col';head.append(th)}
  for(const r of rows){const tr=body.insertRow();for(const v of r)tr.append(el('td',String(v??''),String(v??'').length>40?'wide':''))}return t;
 };
 const open=new Set();
 const pill=(state,label)=>el('span',label,'pill '+state);
 const fixButton=([href,label])=>{const b=el('button',label+' खोल्ने');b.type='button';b.onclick=()=>{const url=new URL(href,doc.baseURI);url.searchParams.set('schoolId',member.schoolId);navigate(url)};return b};
 const checkRow=c=>{
  const d=el('details','','check '+c.state),s=el('summary',c.title+' '),ul=el('ul');s.append(el('span','— '+c.items.length,'n'));
  for(const i of c.items.slice(0,SHOWN))ul.append(el('li',i));if(c.items.length>SHOWN)ul.append(el('li','र थप '+(c.items.length-SHOWN)+' वटा। पूरा सूची Excel मा छ।'));
  d.append(s,ul);if(c.fix)d.append(fixButton(c.fix));return d;
 };
 function areaRow(a){
  const d=el('details','','area'),s=el('summary'),box=el('div','','inside');d.dataset.area=a.id;d.open=open.has(a.id);d.ontoggle=()=>d.open?open.add(a.id):open.delete(a.id);
  s.append(el('span',a.title,'name'));
  for(const [state,,label] of STATES.slice(0,3))if(a[state].length)s.append(pill(state,a[state].length+' '+label));
  if(!a.bad.length&&!a.todo.length&&!a.unread.length&&a.ok.length)s.append(pill('ok','✓ मिलेको'));
  if(!a.sections.some(x=>x.rows.length)&&!a.unread.length)s.append(pill('unread','अभिलेख छैन'));
  box.append(...[...a.bad,...a.todo,...a.unread].map(checkRow));
  if(a.ok.length){const r=el('details','','rights'),ul=el('ul');r.append(el('summary','✓ मिलेका '+a.ok.length+' कुरा'),ul);for(const c of a.ok)ul.append(el('li',c.title));box.append(r)}
  for(const x of a.sections){
   if(a.sections.length>1)box.append(el('h3',x.title));
   if(x.rows.length){const w=el('div','','scroll');w.append(table(x.headers,x.rows));box.append(w)}
   if(x.note||!x.rows.length)box.append(el('p',x.note||'अभिलेख छैन।','tip'));
  }
  if(a.id==='marks'&&report.started.length)box.append(resultBox);
  d.append(s,box);return d;
 }
 function draw(){
  $('states').replaceChildren(...STATES.filter(([s])=>s!=='unread'||report.totals.unread).map(([state,,label])=>{const b=el('span',label,state);b.dataset.state=state;b.prepend(el('b',String(report.totals[state])));return b}));
  resultBox.remove();$('areas').replaceChildren(...report.areas.map(areaRow));
  $('excel').disabled=!report.checks.some(c=>c.state==='bad'||c.state==='todo');
  $('when').textContent='मिति: '+bsToday()+', '+new Date().toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})+' बजेको अवस्था।';
  const chosen=termSelect.value;termSelect.replaceChildren(askOption(doc),...MAIN_TERMS.filter(([t])=>report.started.includes(t)).map(([t,n])=>new Option(n,t)));
  termSelect.value=report.started.includes(chosen)?chosen:'';
 }
 // GPA comes from the same verified loader as the Grade Ledger, so both always show the same result.
 async function loadResults(){
  const mine=++resultRequest,term=termSelect.value,source=data;results=[];resultTable.replaceChildren();if(!term)resultStatus.textContent=ASK_EXAM_FIRST;if(!term||!source?.saves)return;
  const check=()=>{if(!live()||mine!==resultRequest||source!==data)throw Error('School session changed')};
  const actor={uid:member.uid,schoolId:member.schoolId,role:member.role,active:true},classes=[...new Set([...source.saves.keys()].filter(id=>id.endsWith('_'+term)).map(id=>id.split('_')[0]))].sort((a,b)=>a-b);
  // All classes side by side (their reads travel together); the table always keeps the order of the classes.
  let next=0,done=0;const rowOf=new Map(),shut=new Map(),progress=()=>{resultStatus.textContent='नतिजा हेरिँदैछ… ('+done+'/'+classes.length+')'};progress();
  await Promise.all(Array.from({length:12},async()=>{
   while(next<classes.length){
    const classNo=classes[next++];
    try{const r=await loadSparkReviewedSaveReport({configuredGrade:true,db,api,auth,actor,schoolId:member.schoolId,classNo,term,assertCurrent:check});check();rowOf.set(classNo,resultRow(classNo,wallResultRows(r)));results=classes.filter(c=>rowOf.has(c)).map(c=>rowOf.get(c));resultTable.replaceChildren(table(RESULT_HEADERS,results))}
    catch(e){if(!live()||mine!==resultRequest||source!==data)return;shut.set(classNo,classLabel(classNo)+': '+neError(e))}
    done++;progress();
   }
  }));
  if(!live()||mine!==resultRequest||source!==data)return;
  const closed=classes.filter(c=>shut.has(c)).map(c=>shut.get(c));
  resultStatus.textContent=closed.length?'नतिजा नखुलेका — '+closed.join('; '):'';
 }
 async function load(){
  const mine=++request;resultRequest++;$('refresh').disabled=true;say('रिपोर्ट तयार हुँदैछ…');
  const check=()=>{if(!live()||mine!==request)throw Error('School session changed')};
  try{
   if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login expired');check();
   const next=await loadSchoolReportData({db,api,schoolId:member.schoolId,assertCurrent:check,onProgress:say});check();
   report=buildSchoolReport(next);data=next;draw();$('body').hidden=false;say('');void loadResults();
  }catch(e){if(live()&&mine===request)say('रिपोर्ट तयार भएन: '+neError(e),'err')}
  finally{if(!disposed&&mine===request)$('refresh').disabled=false}
 }
 $('refresh').onclick=()=>void load();termSelect.onchange=()=>void loadResults();
 $('print').onclick=()=>{if(report&&live())openPrintable(reportPrintHtml({school:data.profile?.nameNepali||data.profile?.nameEnglish||data.school?.name||'',date:bsToday(),report,results,resultTitle:termSelect.selectedOptions[0]?.text??''}),'सम्पूर्ण रिपोर्ट')};
 $('excel').onclick=()=>{
  if(!report||!live())return;const rows=STATES.slice(0,2).flatMap(([state,,label])=>report.checks.filter(c=>c.state===state).flatMap(c=>c.items.map(i=>[label,c.area,c.title,i]))).map((r,i)=>[i+1,...r]).slice(0,50000);
  const a=doc.createElement('a');a.href=URL.createObjectURL(excelWorkbook(['क्र.सं.','अवस्था','विषय','जाँच','मिलाउनुपर्ने विवरण'],rows,{sheetName:'Report',printable:true}));a.download='School-Report-'+member.schoolId+'-'+bsToday().replaceAll('/','-')+'.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
 };
 void load();return close;
}
