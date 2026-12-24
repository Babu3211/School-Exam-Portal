// A4 print pages for the Grade Sheet, the ledgers and the wall result. Presentation only: it takes
// sheets, tables and GPAs V47 has already verified and never reads, computes or writes marks.
import {todayAssessmentDate2083} from './assessment-date-2083.mjs';
import {rollOrSymbol} from './v46-ledger-layout.mjs';
import {wallStatements,wallTerm,nepaliDigits} from './wall-statement.mjs';
const MM=96/25.4;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const page=(title,css,body)=>'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>'+esc(title)+'</title><style>'+css+'</style></head><body>'+body+'</body></html>';
// Lay a page out off screen, apart from the portal's own styles, to size it before it is printed.
function measure(doc,css,html,work){
 const host=doc.createElement('div');host.style.cssText='position:absolute;left:-20000px;top:0;width:4000px;visibility:hidden';
 const root=host.attachShadow({mode:'open'});root.innerHTML='<style>'+css.replace(/(^|\})body\{/g,'$1.page-root{')+'</style><div class="page-root">'+html+'</div>';doc.body.append(host);
 try{return work(root)}finally{host.remove()}
}

// ---- Grade Sheets -------------------------------------------------------------------------
const CARD_PAGE='@page{size:A5 portrait;margin:6mm}',PRINT_H=277;
// The school logo from School Profile, on sheets that do not carry one yet.
export function withSchoolLogo(html,logo){
 if(typeof html!=='string'||!/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(logo??'')||html.includes('<img class="school-logo"'))return html;
 return html.replace('</style>',()=>'.sheet .school-logo~.ribbon{width:74%}</style>').replace(/<main class="sheet"[^>]*>/g,tag=>tag+'<img class="school-logo" src="'+logo+'" alt="School logo">');
}
function sheetParts(html){
 const m=html?.match(/^([\s\S]*)<\/style>([\s\S]*?<\/head><body>)(<main class="sheet"[^>]*>[\s\S]*<\/main>)<\/body><\/html>$/);
 if(!m)throw Error('Original Grade Sheet required');
 return {head:m[1],tail:m[2],sheet:m[3]};
}
// Scale that makes each sheet fill its place on the paper, smaller when a sheet has many subjects.
function sheetScales(doc,head,sheets,scale,maxHeight){
 const css=head.slice(head.indexOf('<style>')+7);
 return measure(doc,css,sheets.join(''),root=>[...root.querySelectorAll('.sheet')].map(s=>Math.min(scale,maxHeight*MM/s.getBoundingClientRect().height)));
}
const zoomed=(sheet,z)=>Math.abs(z-1)<.0005?sheet:sheet.replace('<main class="sheet"','<main class="sheet" style="--z:'+z.toFixed(4)+'"');
// One terminal student on a full A4 page. The screen and the JPG keep the original card.
export function singleSheetA4(doc,html){
 if(!html.includes(CARD_PAGE)||html.includes('<div class="terminal-pair">'))return html;
 const {head,tail,sheet}=sheetParts(html),[z]=sheetScales(doc,head,[sheet],1.397,PRINT_H-1);
 return head+'@page{size:A4 portrait;margin:10mm}@media print{.sheet{zoom:var(--z,1)}}</style>'+tail+zoomed(sheet,z)+'</body></html>';
}
// Every student of the class in one print: one or two (terminal only) on each A4 page.
export function classSheetsHtml(doc,htmls,{perPage=1}={}){
 if(!htmls.length)throw Error('Grade Sheet required');
 const parts=htmls.map(sheetParts),head=parts[0].head,terminal=head.includes(CARD_PAGE);
 const plain=v=>v.replace(/<title>[^<]*<\/title>/,'');
 if(parts.some(p=>plain(p.head)!==plain(head)))throw Error('Grade Sheet styles differ');
 const pair=terminal&&perPage===2,sheets=parts.map(p=>p.sheet);
 const scales=sheetScales(doc,head,sheets,terminal&&!pair?1.397:1,pair?197.6:PRINT_H-1);
 const placed=sheets.map((s,i)=>zoomed(s,scales[i])),pages=[];
 for(let i=0;i<placed.length;i+=pair?2:1)pages.push('<div class="a4">'+placed.slice(i,i+(pair?2:1)).join('')+'</div>');
 const css='.sheet{zoom:var(--z,1);max-width:none!important}.a4{break-after:page;break-inside:avoid}.a4:last-child{break-after:auto}@media screen{.a4{margin:0 auto 8mm}}'
  +(pair?'.a4{display:grid;grid-template-columns:136mm 136mm;gap:8mm;justify-content:center;align-items:start;width:285mm}.a4 .sheet{margin:0}':'');
 return head.replace(/<title>[^<]*<\/title>/,'<title>Grade Sheets</title>').replace(CARD_PAGE,pair?'@page{size:A4 landscape;margin:6mm}':'@page{size:A4 portrait;margin:10mm}')+css+'</style>'+parts[0].tail+pages.join('')+'</body></html>';
}

// ---- Mark, Mark Entry and Grade Ledger ----------------------------------------------------
const LEDGER_CSS='*{box-sizing:border-box}body{margin:0;font-family:Arial,"Noto Sans Devanagari",sans-serif;color:#111}'
 +'.v46-ledger-heading{margin:0 0 3mm;padding:0 20mm;font-size:10pt;min-height:19mm}.v46-ledger-heading img{width:18mm;height:18mm}.v46-ledger-heading h2{font-size:14pt}.v46-ledger-heading h3{margin:.4mm 0;font-size:9.5pt}'
 +'table{border-collapse:collapse;margin:0 auto;width:auto}th,td{border:1px solid #444;padding:.2em .42em;text-align:center;line-height:1.2;white-space:nowrap}'
 // A heading takes no more room than its longest word, so columns follow the marks below them.
 +'th{white-space:normal;width:1px;font-size:.88em;background:#e9f0fa;-webkit-print-color-adjust:exact;print-color-adjust:exact}td.n{text-align:left}'
 +'table.wrap td.n{white-space:normal;width:1px;min-width:11em}thead{display:table-header-group}tr{break-inside:avoid}'
 +'.signatures{display:flex;justify-content:space-between;gap:6mm;padding:15mm 6mm 0;break-inside:avoid;font-size:10pt}.signatures span{border-top:1px solid #333;padding-top:1mm;min-width:42mm;text-align:center}';
// Three signatures at the end of every ledger and wall result.
const SIGNERS=['Class Teacher','Exam Coordinator','Head Teacher'],signatures=SIGNERS.map(name=>'<span>'+name+'</span>').join(''),SIGN_MM=22;
export function ledgerPrintHtml(doc,{table,heading,headingCss='',schoolCode='',title='Ledger'}){
 const t=table.cloneNode(true),first=t.tHead?.rows[0];
 if(!first||!t.tBodies[0]?.rows.length)throw Error('Ledger table required');
 const names=[...first.cells].flatMap((c,i)=>i<8&&/^Student Name$/.test(c.textContent.trim())?[i]:[]);
 for(const row of t.tBodies[0].rows)for(const i of names)row.cells[i]?.classList.add('n');
 for(const el of t.querySelectorAll('[style],[id]')){el.removeAttribute('style');el.removeAttribute('id')}
 const head=schoolCode&&heading.includes('</h2>')?heading.replace('</h2>','</h2><h3>School Code: '+esc(schoolCode)+'</h3>'):heading;
 const css=headingCss+LEDGER_CSS;
 const layout=measure(doc,css,head+t.outerHTML,root=>{
  const area=root.querySelector('.page-root'),el=root.querySelector('table'),top=root.querySelector('.v46-ledger-heading');
  const width=size=>{el.style.fontSize=size+'pt';return el.getBoundingClientRect().width/MM};
  // Largest letter size (to a quarter point) at which the whole table fits the paper width.
  const largest=(room,max)=>{let s=Math.min(max,Math.floor(max*room/width(max)*4)/4);while(s>4&&width(s)>room)s-=.25;return s};
  const place=(landscape,wrap)=>{
   const w=landscape?280:193,h=(landscape?194:281)-1;area.style.width=w+'mm';el.classList.toggle('wrap',wrap);
   let size=largest(w,11);const tall=()=>{width(size);return (el.getBoundingClientRect().height+(top?.getBoundingClientRect().height??0))/MM+4+SIGN_MM};
   // A class that nearly fits goes on one page rather than leaving a few rows on the next.
   let one=size;while(one>=8&&(size=one,tall()>h))one-=.25;
   if(one<8)size=largest(w,11);
   return {landscape,wrap,size};
  };
  const portrait=place(false,false);if(portrait.size>=8.5)return portrait;
  const wide=place(true,false);return wide.size>=6.75?wide:place(true,true);
 });
 if(layout.wrap)t.classList.add('wrap');t.style.fontSize=layout.size+'pt';
 return page(title,'@page{size:A4 '+(layout.landscape?'landscape':'portrait')+';margin:8mm}'+css+'@media screen{body{padding:5mm}}',head+t.outerHTML+'<footer class="signatures">'+signatures+'</footer>');
}

// ---- Result of a class for the wall -------------------------------------------------------
// Words of the sheet in each language; the two-language sheet carries English headings and both statements.
const WORDS={en:{sn:'S.N.',roll:'Roll',symbol:'Symbol',name:'Student Name',result:'RESULT : CLASS ',date:'Date: ',era:' B.S.',signers:SIGNERS},
 ne:{sn:'क्र.सं.',roll:'रोल नं.',symbol:'सिम्बोल नं.',name:'विद्यार्थीको नाम',result:'नतिजा : कक्षा ',date:'मिति: ',era:'',signers:['कक्षा शिक्षक','परीक्षा संयोजक','प्रधानाध्यापक']}};
// GPA as on the Grade Sheet; without one, the reason instead of a blank.
export function wallResultRows(report){
 const byId=new Map((report?.summary?.rows??[]).map(r=>[r?.studentId,r]));
 return (report?.students??[]).map(st=>{
  const row=byId.get(st.id),subjects=row?.subjects??[],has=Number.isFinite(row?.gpa);
  return {name:String(st.nameEnglish??st.nameEn??row?.studentName??st.name??''),nameNepali:String(st.nameNepali??st.studentNameNepali??'').trim(),roll:rollOrSymbol(st),symbol:[st.symbolNo,st.symbolNumber,st.examSymbolNo].some(v=>String(v??'').trim()),
   gpa:has?row.gpa.toFixed(2):!subjects.length||subjects.some(s=>!s.summary||s.summary.missing||s.summary.absent!==true&&s.summary.complete!==true)?'Pending':subjects.some(s=>s.summary.absent)?'Absent':'NG',complete:has};
 });
}
const WALL_CSS='*{box-sizing:border-box}body{margin:0;font-family:Arial,"Noto Sans Devanagari",sans-serif;color:#111}'
 +'.wall{position:relative;width:190mm;height:276mm;margin:0 auto;border:1.2mm solid #1000cc;padding:5mm 5mm 0;overflow:hidden;break-after:page}.wall:last-child{break-after:auto}'
 +'.wall:after{content:"";position:absolute;inset:.9mm;border:.4mm solid #1000cc;pointer-events:none}'
 +'.wall header{height:36mm;text-align:center;padding:0 24mm;position:relative}.wall header img{position:absolute;left:1mm;top:0;width:23mm;height:23mm;object-fit:contain}'
 +'.wall h1{margin:0;color:#1a1aa6;font-family:Georgia,"Times New Roman",serif;text-transform:uppercase;line-height:1.15}.wall header p{margin:1mm 0 0;font-size:11pt}.wall header p.exam{font-weight:bold;font-size:13pt;text-transform:uppercase}'
 +'.wall h2{display:inline-block;margin:2mm 0 0;padding:1.2mm 9mm;background:#d8312a;color:#fff;font-size:17pt;border-radius:2mm;-webkit-print-color-adjust:exact;print-color-adjust:exact}'
 +'.cols{display:flex;gap:4mm;justify-content:center;align-items:flex-start}.wall .say{margin:0 3mm 2mm;font-size:11pt;line-height:1.35;text-align:justify}.wall .say p{margin:0 0 1mm}.cols table{border-collapse:collapse;table-layout:fixed}'
 +'.cols th,.cols td{border:1px solid #1000cc;padding:0 1.2mm;text-align:center;overflow:hidden;white-space:nowrap;line-height:1}.cols th{background:#e4eafb;color:#102b65;font-size:.82em;-webkit-print-color-adjust:exact;print-color-adjust:exact}'
 +'.cols tbody tr:nth-child(even){background:#f5f7ff;-webkit-print-color-adjust:exact;print-color-adjust:exact}.cols .n{text-align:left}.cols td.n,.cols td.g{font-weight:bold}'
 +'.wall footer{position:absolute;left:9mm;right:9mm;bottom:4mm;height:19mm;display:flex;justify-content:space-between;align-items:flex-end;font-size:10pt}.wall footer span{border-top:1px solid #333;padding-top:1mm;min-width:42mm;text-align:center}.wall footer em{position:absolute;left:0;top:0;font-style:normal}';
const PER_PAGE=80,ROOM=203;
// classes: [{school,classNo,term,rows}]. Every class starts on its own A4 page.
export function wallResultHtml(doc,classes,{logo='',issueDate=todayAssessmentDate2083(),language='both'}={}){
 if(!classes.length)throw Error('Class result required');
 const picture=/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(logo)?'<img src="'+logo+'" alt="">':'';
 const pages=classes.flatMap(({school,classNo,term,rows})=>{
  const w=WORDS[language==='ne'?'ne':'en'],ne=language==='ne',dig=v=>ne?nepaliDigits(v):v,statements=wallStatements({term,classNo,language}),room=ROOM-statements.length*12;
  const nepaliName=String(school?.nameNepali??'').trim(),name=ne&&nepaliName||String(school?.nameEnglish??'').trim(),rolls=rows.some(r=>r.roll),out=[];
  if(!name||!rows.length)throw Error('Class result required');
  for(let start=0;start<rows.length;start+=PER_PAGE){
   const part=rows.slice(start,start+PER_PAGE),two=part.length>25,per=two?Math.ceil(part.length/2):part.length;
   const row=Math.min(10,room/(per+1)),size=Math.min(two?14:17,row*1.75),width=two?87:150,small=two?9:14;
   const cols=[small,...(rolls?[two?10:18]:[]),0,two?18:26];cols[cols.indexOf(0)]=width-cols.reduce((a,b)=>a+b,0);
   const side=(list,from)=>'<table style="width:'+width+'mm;font-size:'+size.toFixed(2)+'pt"><colgroup>'+cols.map(c=>'<col style="width:'+c+'mm">').join('')+'</colgroup><thead><tr style="height:'+row.toFixed(2)+'mm"><th>'+w.sn+'</th>'+(rolls?'<th>'+(rows.some(r=>r.symbol)?w.symbol:w.roll)+'</th>':'')+'<th class="n">'+w.name+'</th><th>GPA</th></tr></thead><tbody>'
    +list.map((r,i)=>'<tr style="height:'+row.toFixed(2)+'mm"><td>'+dig(from+i+1)+'</td>'+(rolls?'<td>'+esc(dig(r.roll))+'</td>':'')+'<td class="n">'+esc(ne&&r.nameNepali||r.name)+'</td><td class="g">'+esc(r.gpa)+'</td></tr>').join('')+'</tbody></table>';
   out.push('<section class="wall"><header>'+picture+'<h1 style="font-size:'+Math.min(20,560/name.length).toFixed(1)+'pt">'+esc(name)+'</h1><p>'+esc(ne&&school.addressNepali||(school.addressEnglish??''))+'</p><p class="exam">'+esc(wallTerm(term,ne?'ne':'en'))+' - '+dig('2083')+'</p><h2>'+w.result+esc(dig(classNo))+'</h2></header><div class="say">'+statements.map(([l,text])=>'<p lang="'+l+'">'+esc(text)+'</p>').join('')+'</div>'
    +'<div class="cols">'+side(part.slice(0,per),start)+(two?side(part.slice(per),start+per):'')+'</div><footer><em>'+w.date+(issueDate?esc(dig(issueDate))+w.era:'....................')+'</em>'+w.signers.map(s=>'<span>'+s+'</span>').join('')+'</footer></section>');
  }
  return out;
 });
 // Names on a page share one size, the largest at which they fit; a much longer name takes two lines. Nothing is cut off.
 const body=measure(doc,WALL_CSS,pages.join(''),root=>{
  const range=doc.createRange(),fit=td=>{range.selectNodeContents(td);const w=range.getBoundingClientRect().width;return w?Math.min(1,(td.clientWidth-2.4*MM-1)/w):1};
  for(const wall of root.querySelectorAll('.wall')){
   const names=[...wall.querySelectorAll('td.n')].map(td=>[td,fit(td)]),shared=Math.min(1,...names.map(([,f])=>f).filter(f=>f>=.72));
   for(const [td,f] of names){td.style.fontSize=(f<shared?Math.max(f,Math.min(shared*.8,f*1.6)):shared).toFixed(3)+'em';if(f<shared)td.style.whiteSpace='normal'}
   for(const td of wall.querySelectorAll('td:not(.n),th')){const f=fit(td);if(f<1)td.style.fontSize=(f*(td.tagName==='TH'?.82:1)).toFixed(3)+'em'}
  }
  return root.querySelector('.page-root').innerHTML;
 });
 return page('Result','@page{size:A4 portrait;margin:10mm}'+WALL_CSS+'@media screen{.wall{margin:4mm auto}}',body);
}
