// Terminal exam admit cards in two forms. The usual one is the school's own Excel form (Result Management System, sheet
// ADMIT CARD), enlarged to four on a landscape A4 page, blue border, no subjects. The other: four on an upright page with the exam routine.
// The routine is one small document per exam: school_settings/admit_{year}_{term} (existing Rules: School Admin only).
import {escapeHtml as e,EMBLEM,safePicture} from './card-parts.mjs';
import {toNepaliDigits} from './salary-book-store.mjs';
import {electiveSlotForSubject,isNotTaken} from './elective-roster-review.mjs';
import {bsWeekday} from './bs-today.mjs';
export const ADMIT_TERMS=Object.freeze([['1st','प्रथम त्रैमासिक परीक्षा','First Terminal Examination'],['2nd','दोस्रो त्रैमासिक परीक्षा','Second Terminal Examination'],['3rd','तेस्रो त्रैमासिक परीक्षा','Third Terminal Examination'],['final','अन्तिम (वार्षिक) परीक्षा','Annual (Final) Examination']]);
const DAYS=[['आइत','Sun'],['सोम','Mon'],['मङ्गल','Tue'],['बुध','Wed'],['बिही','Thu'],['शुक्र','Fri'],['शनि','Sat']];
export const admitDocId=(year,term)=>{if(!/^20\d\d$/.test(year)||!ADMIT_TERMS.some(t=>t[0]===term))throw Error('Invalid exam');return 'admit_'+year+'_'+term};
// '२०८३/९/५' → '2083-09-05'; '' stays ''; anything that is not a real BS day is refused.
export function cleanExamDate(value){
 const text=String(value??'').trim().replace(/[०-९]/g,d=>'०१२३४५६७८९'.indexOf(d));if(!text)return '';
 const m=/^(20\d\d)[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(text),date=m&&m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0');
 if(!date||bsWeekday(date)===null)throw Object.assign(Error('मिति मिलेन: '+value+'। २०८३-०९-१५ जस्तो लेख्नुहोस्।'),{code:'smss/admit-date'});
 return date;
}
// The exam time typed in Nepali, offered for the English card; '' when it holds words that need a person to translate.
export function englishTime(value){
 const text=String(value??'').replace(/[०-९]/g,d=>'०१२३४५६७८९'.indexOf(d)).replace(/बिहान|दिउँसो|बजे|सम्म/g,' ').replace(/देखि/g,' – ').replace(/\s+/g,' ').trim();
 return /[\u0900-\u097F]/.test(text)?'':text;
}
const norm=v=>typeof v==='string'?v.normalize('NFC').trim().toLowerCase().replace(/\s+/g,' '):'';
// Which subjects one student sits. unsure=true: the student's optional subject is not recorded, so it is left off and named to the Admin.
export function studentSubjects({student,subjects,classId,assignments=null,lists=null}){
 if(assignments){const own=assignments.get(student.id);return own?.size?{subjects:subjects.filter(s=>own.has(s.id)),unsure:false}:{subjects,unsure:true}}
 if(!['9','10'].includes(classId))return {subjects,unsure:false};
 if(lists)subjects=subjects.filter(s=>!lists.get(s.id)||lists.get(s.id).includes(student.id));
 let unsure=false;const slots=new Map();
 for(const s of subjects){const slot=electiveSlotForSubject(s.name);if(slot)slots.set(slot,[...(slots.get(slot)??[]),s])}
 const chosen=new Set();
 for(const [slot,list] of slots){if(isNotTaken(student[slot]))continue;const hit=list.filter(s=>norm(s.name)===norm(student[slot]));if(hit.length===1)chosen.add(hit[0].id);else unsure=true}
 return {subjects:subjects.filter(s=>!electiveSlotForSubject(s.name)||chosen.has(s.id)),unsure};
}
// Dated subjects first, in exam order; undated ones keep the school's subject order.
export function examRows(subjects,routine){
 return subjects.map((s,i)=>({name:s.name,date:routine?.subjects?.[s.id]?.date??'',off:routine?.subjects?.[s.id]?.off===true,i})).filter(r=>!r.off).sort((a,b)=>(a.date||'9').localeCompare(b.date||'9')||a.i-b.i);
}
export function admitCardHtml({person,school,term,year,rows,time='',note='',language='ne',hasLogo=false,hasSign=false}){
 const ne=language==='ne',i=ne?0:1,n=v=>ne?toNepaliDigits(v):String(v),t=ADMIT_TERMS.find(x=>x[0]===term),photo=safePicture(person.photo);
 const field=(label,value)=>'<div class="f"><b>'+label+'</b><span>: '+e(value)+'</span></div>';
 return '<div class="admit"><header><div class="logo">'+(hasLogo?'':EMBLEM)+'</div><div class="head"><strong>'+e(school.name)+'</strong><span>'+e(school.address)+'</span><em>'+t[i+1]+' '+n(year)+'</em></div></header>'+
  '<h3>'+(ne?'प्रवेश-पत्र':'ADMIT CARD')+'</h3><div class="who"><div>'+field(ne?'नाम':'Name',person.name)+field(ne?'कक्षा':'Class',person.klass)+field(ne?'रोल नं.':'Roll No.',person.roll)+(person.symbol?field(ne?'सिम्बल नं.':'Symbol No.',person.symbol):'')+field(ne?'अभिभावक':'Guardian',person.guardian)+(time?field(ne?'परीक्षा समय':'Exam time',time):'')+'</div>'+
  (photo?'<img class="photo" alt="" src="'+photo+'">':'<div class="photo">'+(ne?'फोटो':'PHOTO')+'</div>')+'</div>'+
  '<table><thead><tr><th>'+(ne?'क्र.सं.':'S.N.')+'</th><th>'+(ne?'विषय':'Subject')+'</th><th>'+(ne?'मिति':'Date')+'</th><th>'+(ne?'बार':'Day')+'</th></tr></thead><tbody>'+
  rows.map((r,k)=>'<tr><td>'+n(k+1)+'</td><td>'+e(r.name)+'</td><td>'+n(r.date)+'</td><td>'+(r.date?DAYS[bsWeekday(r.date)]?.[i]??'':'')+'</td></tr>').join('')+'</tbody></table>'+
  '<p class="note">'+e(note)+'</p><footer><div>'+(ne?'कक्षा शिक्षक':'Class Teacher')+'</div><div><i class="'+(hasSign?'signed':'')+'"></i>'+(ne?'प्रधानाध्यापक':'Principal')+'</div></footer></div>';
}
export function simpleAdmitHtml({person,school,term,year,number='symbol',language='ne',hasLogo=false,hasSign=false}){
 const ne=language==='ne',t=ADMIT_TERMS.find(x=>x[0]===term),photo=safePicture(person.photo);
 const row=(label,value)=>'<div class="r"><b>'+label+'</b><span>'+e(value)+'</span></div>';
 return '<div class="cell"><div class="xadmit"><strong class="school">'+e(school.name)+'</strong><div class="place">'+e(school.address)+'</div><div class="exam">'+(ne?t[1]+' - '+toNepaliDigits(year):t[2]+' - '+e(year))+'</div><div class="title">'+(ne?'प्रवेश-पत्र':'ADMIT-CARD')+'</div>'+
  '<div class="logo">'+(hasLogo?'':EMBLEM)+'</div>'+(photo?'<img class="photo" alt="" src="'+photo+'">':'<div class="photo"></div>')+
  '<div class="rows">'+row(ne?'नाम:':'NAME:',person.name)+row(ne?'कक्षा:':'GRADE:',person.klass)+(number==='roll'?row(ne?'रोल नं.:':'ROLL NO.:',person.roll):row(ne?'सिम्बल नं.:':'SYMBOL NO.:',person.symbol))+row(ne?'दर्ता नं.:':'REGISTRATION NO.:',person.registration)+'</div>'+
  '<div class="by left">'+(ne?'परीक्षा संयोजक':'EXAM-COORDINATOR')+'</div><div class="by right"><i class="'+(hasSign?'signed':'')+'"></i>'+(ne?'प्रधानाध्यापक':'HEADTEACHER')+'</div></div></div>';
}
export function admitCss({logo='',sign=''}={}){
 const L=safePicture(logo),S=safePicture(sign);
 return `.page.admits{grid-template-columns:repeat(2,97mm);grid-auto-rows:139mm;gap:6mm 5mm;padding:6mm 5.5mm}
.admit,.admit *{box-sizing:border-box}.admit{--fs:9.5pt;width:97mm;height:139mm;border:.5mm solid #102d64;border-radius:2.5mm;overflow:hidden;display:flex;flex-direction:column;background:#fff;color:#101e35;font:500 var(--fs)/1.3 "Noto Sans Devanagari","Kohinoor Devanagari","Nirmala UI",Mangal,Arial,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.admit header{flex:none;display:flex;align-items:center;gap:2mm;padding:2mm 2.5mm;min-height:21mm;background:linear-gradient(115deg,#164aa5,#102d64);border-bottom:.9mm solid #e2c346;color:#fff}
.admit .logo{flex:none;width:15mm;height:15mm;border-radius:50%;background:#fff center/84% no-repeat;border:.4mm solid #e2c346;color:#164aa5}${L?'.admit .logo{background-image:url('+L+')}':''}
.admit .head{flex:1;min-width:0;text-align:center;padding-right:4mm}.admit .head *{display:block;font-style:normal}.admit .head strong{font-size:12pt;line-height:1.25}.admit .head span{font-size:8.5pt;color:#fff599}.admit .head em{font-size:9.5pt;font-weight:700}
.admit h3{flex:none;align-self:center;margin:1.6mm 0 1mm;padding:.6mm 6mm;border-radius:5mm;background:#102d64;color:#fff696;border-bottom:.6mm solid #b22e35;font-size:11pt;line-height:1.3}
.admit .who{flex:none;display:flex;gap:2mm;padding:0 3mm 1.5mm}.admit .who>div:first-child{flex:1;min-width:0}.admit .f{display:grid;grid-template-columns:20mm 1fr;padding:.35mm 0}.admit .f b{color:#102d64}.admit .f:first-child span{font-weight:700}.admit .f span{overflow-wrap:anywhere}
.admit .photo{flex:none;width:21mm;height:25mm;object-fit:cover;border:.3mm dashed #97abc6;border-radius:1mm;display:grid;place-items:center;color:#536982;font-size:8pt}.admit img.photo{border:.3mm solid #164aa5}
.admit table{flex:none;width:calc(100% - 6mm);margin:0 3mm;border-collapse:collapse}.admit th,.admit td{border:.25mm solid #8fa4c4;padding:.45mm 1.4mm;text-align:left}.admit th{background:#e8eef9;color:#102d64}.admit :is(th,td):first-child{width:11mm;text-align:center}.admit :is(th,td):nth-child(3){width:23mm;white-space:nowrap}.admit :is(th,td):nth-child(4){width:15mm}
.admit .note{flex:none;margin:1.2mm 3mm 0;font-size:.86em}.admit footer{flex:none;margin-top:auto;display:flex;justify-content:space-between;padding:0 5mm 2mm}.admit footer div{position:relative;width:32mm;border-top:.3mm solid #102d64;text-align:center;padding-top:.5mm;margin-top:9mm;font-size:8.5pt}
.admit footer i{position:absolute;left:2mm;right:2mm;bottom:100%;height:8.5mm;background:center/contain no-repeat;mix-blend-mode:multiply}${S?'.admit footer i.signed{background-image:url('+S+')}':''}
.page.quarters{width:297mm;height:209.5mm;grid-template-columns:repeat(2,148.5mm);grid-template-rows:repeat(2,104.7mm)}
.cell{box-sizing:border-box;contain:strict;width:148.5mm;height:104.7mm;padding:5mm}.cell:nth-child(odd){border-right:.25mm dashed #555}.cell:nth-child(n+3){border-top:.25mm dashed #555}
.xadmit,.xadmit *{box-sizing:border-box}.xadmit{position:relative;width:138mm;height:94.4mm;border:2.4mm solid #0000cc;border-radius:8mm;background:#fff;color:#0000cc;text-align:center;font:11.5pt/1.25 "Times New Roman",Tinos,"Liberation Serif","Noto Sans Devanagari","Kohinoor Devanagari","Nirmala UI",Mangal,serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.xadmit>*{position:absolute}.xadmit .school{left:5mm;right:5mm;top:2.5mm;font-size:18pt;line-height:8.5mm;white-space:nowrap;text-transform:uppercase}.xadmit .place{left:28mm;right:33mm;top:11.5mm;font-size:11pt;line-height:5.5mm;font-weight:700;text-transform:uppercase;white-space:nowrap}
.xadmit .exam{left:28mm;right:33mm;top:18mm;font-size:13pt;line-height:6.5mm;text-transform:uppercase;white-space:nowrap}.xadmit .title{left:28mm;right:33mm;top:25.5mm;color:#f00;font-size:21pt;line-height:9mm;font-weight:700}
.xadmit .logo{left:5mm;top:12.5mm;width:21mm;height:21mm;color:#0000cc;background:center/contain no-repeat}${L?'.xadmit .logo{background-image:url('+L+')}':''}
.xadmit .photo{right:5mm;top:13mm;width:26mm;height:32mm;border:.4mm solid #0000cc;border-radius:3.5mm;object-fit:cover}
.xadmit .rows{left:7mm;right:33mm;top:38mm;text-align:left}.xadmit .r{display:flex;align-items:baseline;gap:3mm;min-height:8mm}.xadmit .r b{flex:none;min-width:24mm;color:#002060;font-size:11.5pt}.xadmit .r span{min-width:0;overflow-wrap:anywhere;color:#000;text-transform:uppercase;font:700 14pt/1.15 "Courier New",Cousine,"Liberation Mono","Noto Sans Devanagari","Kohinoor Devanagari","Nirmala UI",Mangal,monospace}
.xadmit .by{bottom:2.5mm;width:50mm;border-top:.25mm dashed #000;padding-top:.8mm;color:#002060}.xadmit .by.left{left:5mm}.xadmit .by.right{right:5mm}
.xadmit i{position:absolute;left:3mm;right:3mm;bottom:100%;height:10mm;background:center/contain no-repeat;mix-blend-mode:multiply}${S?'.xadmit i.signed{background-image:url('+S+')}':''}`;
}
export const admitPages=(cards,simple=false)=>{let out='';for(let i=0;i<cards.length;i+=4)out+='<div class="page '+(simple?'quarters':'admits')+'">'+cards.slice(i,i+4).join('')+'</div>';return out};
export function fitAdmits(root){
 for(const line of root.querySelectorAll('.xadmit :is(.school,.place,.exam)')){let size=line.matches('.school')?18:line.matches('.exam')?13:11;while(line.scrollWidth>line.clientWidth+1&&size>6)line.style.fontSize=(size-=.5)+'pt'}
 for(const rows of root.querySelectorAll('.xadmit .rows')){let size=14;while(rows.offsetHeight>rows.parentElement.clientHeight*.39&&size>6){size-=.5;for(const v of rows.querySelectorAll('span'))v.style.fontSize=size+'pt'}}
 for(const card of root.querySelectorAll('.admit')){let size=9.5;while(card.scrollHeight>card.clientHeight+1&&size>5.5)card.style.setProperty('--fs',(size-=.25)+'pt')}}
