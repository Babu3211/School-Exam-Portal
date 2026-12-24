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
const SHOWN=100,PRINTED=40;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const STYLE=`:host{display:block;font:15px/1.5 system-ui,"Noto Sans Devanagari",sans-serif;color:#18344d}main{min-width:0}[hidden]{display:none!important}
section{background:#fff;border:1px solid #dbe5f0;border-radius:12px;padding:14px;margin:0 0 12px;box-sizing:border-box;min-width:0}h2{font-size:17px;margin:0 0 10px;color:#175e9e}p{margin:8px 0}.tip{font-size:13px;color:#55697e}
main button{font:inherit;font-weight:600;min-height:44px;padding:9px 16px;border-radius:9px;border:1px solid #c7d8ea;background:#eef4fb;color:#1b4a77;cursor:pointer;margin:4px 6px 4px 0}main button:disabled{opacity:.5;cursor:default}main button:focus-visible,summary:focus-visible{outline:3px solid #ffb44a;outline-offset:2px}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px}.cards div{background:#f3f8fd;border-radius:10px;padding:10px 12px;font-size:13px}.cards b{display:block;font-size:24px;line-height:1.3}
.states{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin:12px 0 0}.states button{margin:0;text-align:left;border-width:2px}.states button b{font-size:20px;margin-right:6px}.states button[aria-pressed=true]{outline:3px solid #175eb5;outline-offset:1px}
.bad{--c:#b42318;--b:#fdeceb}.todo{--c:#8a5300;--b:#fff4dc}.ok{--c:#146c37;--b:#e8f7ee}.unread{--c:#4a5b6c;--b:#eef1f5}.states button{color:var(--c);background:var(--b);border-color:var(--b)}
details{border:1px solid #dbe5f0;border-radius:10px;margin:0 0 8px;min-width:0}summary{cursor:pointer;padding:11px 12px;font-weight:600;min-height:22px}.check>summary{background:var(--b,#fff);border-radius:9px}.check .mark{color:var(--c);font-weight:800;margin-right:6px}.check small{font-weight:500;color:#55697e}.check .n{color:var(--c)}
.inside{padding:4px 12px 10px}.inside ul{margin:6px 0;padding-left:20px;max-height:340px;overflow:auto}.inside li{margin:3px 0;overflow-wrap:anywhere}
.right{display:flex;gap:8px;padding:9px 12px;border-bottom:1px solid #eef3f8}.right b{color:#146c37}.right small{color:#55697e}
.scroll{overflow-x:auto;overscroll-behavior-x:contain;max-width:100%}table{border-collapse:collapse;min-width:100%;font-size:14px}th,td{border-bottom:1px solid #e3ebf3;padding:7px 10px;text-align:left;vertical-align:top}th{background:#eef4fb;white-space:nowrap}td:first-child{white-space:nowrap}td.wide{min-width:200px}
label{display:inline-block;font-weight:600}select{display:block;min-height:44px;margin-top:4px;font:inherit;font-size:16px;padding:8px;border:1px solid #b9c9da;border-radius:8px;background:#fff;color:inherit}
#status{font-weight:600}#status:empty{display:none}#status.err{color:#b42318}
@media(max-width:560px){section{padding:11px}.actions button{width:100%;margin:4px 0}.states,.cards{grid-template-columns:1fr 1fr}}`;
const MARKUP=`<p id="status" role="status" aria-live="polite"></p><div id="body" hidden>
<section><h2>सारांश</h2><div class="cards" id="cards"></div><div class="states" id="states" role="group" aria-label="जाँचको नतिजा"></div>
<p class="actions"><button type="button" id="refresh">ताजा गर्ने</button><button type="button" id="print">छाप्ने / PDF</button><button type="button" id="excel">मिलाउनुपर्ने सूची Excel</button></p>
<p class="tip">यो पेजले हेर्ने र जाँच्ने मात्र गर्छ, कुनै विवरण बदल्दैन। <span id="when"></span></p></section>
<section><h2>के मिलेको छ, के मिलेको छैन</h2><div id="checks"></div></section>
<section id="resultBox" hidden><h2>परीक्षाको नतिजा</h2><label>परीक्षा<select id="term"></select></label><p id="resultStatus" class="tip" role="status"></p><div class="scroll" id="results"></div></section>
<section><h2>सबै विवरण</h2><div id="sections"></div></section></div>`;
export function reportPrintHtml({school,date,report,results,resultTitle}){
 const table=(headers,rows)=>'<table><thead><tr>'+headers.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
 const checks=STATES.map(([state,mark,label])=>{const list=report.checks.filter(c=>c.state===state);if(!list.length)return '';
  return '<h2>'+mark+' '+label+' ('+list.length+')</h2>'+list.map(c=>'<p class="c"><b>'+esc(c.area)+':</b> '+esc(c.title)+(c.items.length?' — '+c.items.length:'')+'</p>'+(c.items.length?'<ul'+(c.items.length>8&&c.items.every(i=>i.length<60)?' class="many"':'')+'>'+c.items.slice(0,PRINTED).map(i=>'<li>'+esc(i)+'</li>').join('')+(c.items.length>PRINTED?'<li>र थप '+(c.items.length-PRINTED)+' वटा (पूरा सूची Excel मा छ)</li>':'')+'</ul>':'')).join('')}).join('');
 return '<!doctype html><html lang="ne"><head><meta charset="utf-8"><title>सम्पूर्ण रिपोर्ट</title><style>@page{size:A4;margin:12mm}body{font:10.5pt/1.45 "Noto Sans Devanagari",Arial,sans-serif;color:#111;margin:0}h1{font-size:16pt;text-align:center;margin:0}.sub{text-align:center;margin:1mm 0 5mm}h2{font-size:12.5pt;margin:5mm 0 2mm;border-bottom:1px solid #888;break-after:avoid}table{border-collapse:collapse;width:100%;font-size:9pt}th,td{border:1px solid #888;padding:1mm 1.5mm;text-align:left;vertical-align:top;overflow-wrap:anywhere}th{background:#eee}tr{break-inside:avoid}thead{display:table-header-group}ul{margin:0 0 2mm;padding-left:6mm;font-size:9pt}ul.many{columns:3;column-gap:6mm}.c{margin:1mm 0;break-after:avoid}.n{font-size:9pt;margin:1mm 0}@media screen{body{padding:6mm}}</style></head><body><h1>'+esc(school)+'</h1><p class="sub">सम्पूर्ण रिपोर्ट — '+esc(date)+'</p>'
  +table(report.cards.map(c=>c[0]),[report.cards.map(c=>c[1])])+checks
  +(results?.length?'<h2>परीक्षाको नतिजा — '+esc(resultTitle)+'</h2>'+table(RESULT_HEADERS,results):'')
  +report.sections.map(s=>'<h2>'+esc(s.title)+'</h2>'+(s.note?'<p class="n">'+esc(s.note)+'</p>':'')+(s.rows.length?table(s.headers,s.rows):'')).join('')+'</body></html>';
}
export function mountNativeSchoolReport({host,connection,member,isCurrent,navigate=()=>{}}){
 const doc=host.ownerDocument,element=doc.createElement('div');element.id='nativeSchoolReport';
 const root=element.attachShadow({mode:'open'});root.innerHTML='<style>'+STYLE+'</style><main>'+MARKUP+'</main>';host.replaceChildren(element);
 const $=id=>root.getElementById(id),{auth,authSdk,db,api}=connection;
 let disposed=false,request=0,resultRequest=0,data=null,report=null,results=[],picked='';
 const close=()=>{disposed=true;element.remove()};
 if(member.role!=='school_admin'){root.querySelector('main').textContent='सम्पूर्ण रिपोर्ट School Admin ले मात्र हेर्न मिल्छ।';return close}
 const live=()=>!disposed&&isCurrent()&&auth?.currentUser?.uid===member.uid,say=(t,k='')=>{$('status').textContent=t;$('status').className=k};
 const el=(tag,text='',cls='')=>{const e=doc.createElement(tag);if(text!=='')e.textContent=text;if(cls)e.className=cls;return e};
 const table=(headers,rows)=>{
  const t=el('table'),head=t.createTHead().insertRow(),body=t.createTBody();for(const h of headers){const th=el('th',h);th.scope='col';head.append(th)}
  for(const r of rows){const tr=body.insertRow();for(const v of r)tr.append(el('td',String(v??''),String(v??'').length>40?'wide':''))}return t;
 };
 function drawChecks(){
  const order=STATES.map(s=>s[0]),list=report.checks.filter(c=>!picked||c.state===picked).sort((a,b)=>order.indexOf(a.state)-order.indexOf(b.state));
  for(const b of $('states').children)b.setAttribute('aria-pressed',String(b.dataset.state===picked));
  $('checks').replaceChildren(...list.map(c=>{
   const [,mark,label]=STATES.find(s=>s[0]===c.state);
   if(c.state==='ok'){const row=el('div','','right');row.dataset.state='ok';const m=el('b',mark);m.setAttribute('aria-label',label);const t=el('span',c.title+' ');t.append(el('small','· '+c.area));row.append(m,t);return row}
   const d=el('details','','check '+c.state),s=el('summary'),box=el('div','','inside'),ul=el('ul');d.dataset.state=c.state;
   const m=el('span',mark,'mark');m.setAttribute('aria-label',label);s.append(m,c.title+' ',el('span','— '+c.items.length,'n'),' ',el('small','· '+c.area));
   for(const i of c.items.slice(0,SHOWN))ul.append(el('li',i));if(c.items.length>SHOWN)ul.append(el('li','र थप '+(c.items.length-SHOWN)+' वटा। पूरा सूची Excel मा छ।'));
   box.append(ul);
   if(c.fix){const b=el('button',c.fix[1]+' खोल्ने');b.type='button';b.onclick=()=>{const url=new URL(c.fix[0],doc.baseURI);url.searchParams.set('schoolId',member.schoolId);navigate(url)};box.append(b)}
   d.append(s,box);return d;
  }));
  if(!list.length)$('checks').append(el('p','यहाँ देखाउने कुरा छैन।'));
 }
 function draw(){
  $('cards').replaceChildren(...report.cards.map(([label,n])=>{const d=el('div',label);d.prepend(el('b',String(n)));return d}));
  $('states').replaceChildren(...STATES.filter(([s])=>s!=='unread'||report.totals.unread).map(([state,mark,label])=>{const b=el('button','',state);b.type='button';b.dataset.state=state;b.append(el('b',String(report.totals[state])),mark+' '+label);b.onclick=()=>{picked=picked===state?'':state;drawChecks()};return b}));
  drawChecks();
  $('sections').replaceChildren(...report.sections.map(s=>{
   const d=el('details'),box=el('div','','inside');d.dataset.section=s.id;d.append(el('summary',s.title),box);if(s.note)box.append(el('p',s.note,'tip'));
   if(s.rows.length){const w=el('div','','scroll');w.append(table(s.headers,s.rows));box.append(w)}else if(!s.note)box.append(el('p','अभिलेख छैन।','tip'));return d}));
  $('excel').disabled=!report.checks.some(c=>c.state==='bad'||c.state==='todo');
  $('when').textContent='मिति: '+bsToday()+', '+new Date().toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})+' बजेको अवस्था।';
  $('resultBox').hidden=!report.started.length;$('term').replaceChildren(...MAIN_TERMS.filter(([t])=>report.started.includes(t)).map(([t,n])=>new Option(n,t)));
  if(report.started.length)$('term').value=report.started.at(-1);
 }
 // GPA comes from the same verified loader as the Grade Ledger, so both always show the same result.
 async function loadResults(){
  const mine=++resultRequest,term=$('term').value,source=data,out=[],closed=[];results=[];$('results').replaceChildren();if(!term||!source?.saves)return;
  const check=()=>{if(!live()||mine!==resultRequest||source!==data)throw Error('School session changed')};
  const actor={uid:member.uid,schoolId:member.schoolId,role:member.role,active:true},classes=[...new Set([...source.saves.keys()].filter(id=>id.endsWith('_'+term)).map(id=>id.split('_')[0]))].sort((a,b)=>a-b);
  for(const classNo of classes){
   $('resultStatus').textContent=classLabel(classNo)+' को नतिजा हेरिँदैछ… ('+(out.length+closed.length+1)+'/'+classes.length+')';
   try{const r=await loadSparkReviewedSaveReport({configuredGrade:true,db,api,auth,actor,schoolId:member.schoolId,classNo,term,assertCurrent:check});check();out.push(resultRow(classNo,wallResultRows(r)));results=[...out];$('results').replaceChildren(table(RESULT_HEADERS,out))}
   catch(e){if(!live()||mine!==resultRequest||source!==data)return;closed.push(classLabel(classNo)+': '+neError(e))}
  }
  $('resultStatus').textContent=closed.length?'नतिजा नखुलेका — '+closed.join('; '):'';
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
 $('refresh').onclick=()=>void load();$('term').onchange=()=>void loadResults();
 $('print').onclick=()=>{if(report&&live())openPrintable(reportPrintHtml({school:data.profile?.nameNepali||data.profile?.nameEnglish||data.school?.name||'',date:bsToday(),report,results,resultTitle:$('term').selectedOptions[0]?.text??''}),'सम्पूर्ण रिपोर्ट')};
 $('excel').onclick=()=>{
  if(!report||!live())return;const rows=STATES.slice(0,2).flatMap(([state,,label])=>report.checks.filter(c=>c.state===state).flatMap(c=>c.items.map(i=>[label,c.area,c.title,i]))).map((r,i)=>[i+1,...r]).slice(0,50000);
  const a=doc.createElement('a');a.href=URL.createObjectURL(excelWorkbook(['क्र.सं.','अवस्था','विषय','जाँच','मिलाउनुपर्ने विवरण'],rows,{sheetName:'Report',printable:true}));a.download='School-Report-'+member.schoolId+'-'+bsToday().replaceAll('/','-')+'.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
 };
 void load();return close;
}
