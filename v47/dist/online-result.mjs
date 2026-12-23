import {assertIemisSchoolId} from './iemis-school-identity.mjs';
import {openSealedSheet} from './online-result-seal.mjs';
// Public exam metadata only. Private V46 collections, drafts and marks are never queried.
// A released sheet opens only with the student's secret Result Code (see online-result-seal.mjs).
// Candidate PDF sheets (legacy 32-hex code) and V47 HTML Grade Sheets share one sealing scheme.
export async function openPublishedPdf(exam,code,read){
 const sheet=await openSealedSheet(exam,code,read);
 if(sheet.kind!=='pdf')throw Error('Invalid sheet');
 return sheet.blob;
}
export function installResult(root,read){
 const $=id=>root.getElementById('onlineResult'+id);
 const school=root.getElementById('dashboardSchool'),panel=$('Panel'),status=$('Message');
 const year=$('Year'),grade=$('Class'),exam=$('Exam'),code=$('Code'),search=$('SearchBtn');
 let revision=0,list=[],url=null,timer;
 const options=(select,title,items)=>{
  select.replaceChildren(new Option(title,''),...items.map(([name,id])=>new Option(name,id)));
  select.disabled=!items.length;
 };
 function clear(){
  revision++;clearTimeout(timer);
  if(url)URL.revokeObjectURL(url);
  url=null;$('Output').replaceChildren();code.value='';status.textContent='';
 }
 function reset(){
  clear();list=[];grade.value='';
  options(year,'वर्ष छान्नुहोस्',[]);options(exam,'Select Exam',[]);
  search.disabled=code.disabled=true;
 }
 const current=(n,sid)=>revision===n&&school.value.trim()===sid&&!panel.hidden;
 async function load(){
  reset();
  const n=revision,sid=school.value.trim();
  try{assertIemisSchoolId(sid)}catch{status.textContent='पहिले विद्यालयको IEMIS ID राख्नुहोस्।';return}
  status.textContent='प्रकाशित परीक्षा खोजिँदैछ…';
  try{
   const data=await read(sid,'released_exam_catalog','current');
   if(!current(n,sid))return;
   if(data&&data.schoolId===sid&&data.active===true&&Array.isArray(data.exams)){
    list=data.exams.filter(e=>e?.active===true&&e.schoolId===sid&&typeof e.year==='string'&&/^\d{4}$/.test(e.year)&&
     typeof e.classId==='string'&&/^(?:[1-9]|1[012])$/.test(e.classId)&&[e.id,e.version].every(v=>typeof v==='string'&&/^[\w-]{1,100}$/.test(v))&&typeof e.name==='string'&&e.name.trim());
   }
   options(year,'वर्ष छान्नुहोस्',[...new Set(list.map(e=>e.year))].sort().reverse().map(y=>[y,y]));
   status.textContent=list.length?'वर्ष, कक्षा र परीक्षा छान्नुहोस्।':'अहिलेसम्म नतिजा प्रकाशित भएको छैन।';
  }catch{if(current(n,sid))status.textContent='यस विद्यालयको सार्वजनिक नतिजा सेवा अहिले उपलब्ध छैन।'}
 }
 function filter(){
  clear();search.disabled=code.disabled=true;
  const matches=list.flatMap((e,i)=>e.year===year.value&&e.classId===grade.value?[[e.name,String(i)]]:[]);
  options(exam,'Select Exam',matches);
  if(year.value&&grade.value&&!matches.length)status.textContent='यस कक्षाको नतिजा प्रकाशित भएको छैन।';
 }
 year.onchange=grade.onchange=filter;
 exam.onchange=()=>{clear();search.disabled=code.disabled=!exam.value};
 code.oninput=()=>{if(url){const value=code.value;clear();code.value=value}};
 search.onclick=async()=>{
  const item=list[exam.value],sid=school.value.trim(),value=code.value;
  if(!value.trim()){status.textContent='विद्यालयबाट प्राप्त Result Code राख्नुहोस्।';return}
  if(!item||item.schoolId!==sid||item.year!==year.value||item.classId!==grade.value||search.disabled)return;
  clear();const n=revision;search.disabled=code.disabled=true;status.textContent='Result Code जाँच हुँदैछ…';
  try{
   const sheet=await openSealedSheet(item,value,read);
   if(!current(n,sid))return;
   if(sheet.kind==='pdf'){
    url=URL.createObjectURL(sheet.blob);
    const link=root.createElement('a');link.href=url;link.target='_blank';link.rel='noopener noreferrer';
    link.textContent='Grade Sheet खोल्नुहोस् / Print PDF';$('Output').append(link);
   }else{
    // Static sheet in a script-less sandbox; the parent may only ask it to print.
    const frame=root.createElement('iframe');
    frame.setAttribute('sandbox','allow-same-origin allow-modals');frame.setAttribute('referrerpolicy','no-referrer');
    frame.title='Grade Sheet';frame.style.cssText='width:100%;min-height:900px;border:1px solid #ccc;background:#fff';
    // Phone screens: scale the whole A4 sheet to the screen width (screen only; Print keeps A4).
    const fit=()=>{try{
     // Use the full screen width, outside the login card's padding, so the whole sheet with its final grade column is visible.
     frame.style.width='100%';frame.style.marginLeft='0';const screenWidth=root.documentElement.clientWidth;
     if(screenWidth<600){frame.style.width=(screenWidth-8)+'px';frame.style.maxWidth='none';frame.style.marginLeft=(4-frame.getBoundingClientRect().left)+'px'}
     const d=frame.contentDocument,paper=d?.querySelector('.terminal-pair,.sheet');if(!paper)return;d.getElementById('smssFitToScreen')?.remove();
     // Lay the sheet out at its paper width (as on the school's Grade Sheet screen), then scale it down.
     const paperWidth=d.querySelector('.terminal-pair')?1080:d.querySelector('.grade-scale')?740:530;
     const st=d.createElement('style');st.id='smssFitToScreen';st.textContent='@media screen{html{min-width:'+paperWidth+'px}}';d.head.append(st);
     const natural=Math.ceil(d.documentElement.scrollWidth),height=Math.ceil(paper.getBoundingClientRect().height)+24,avail=Math.floor(frame.clientWidth)-2,zoom=avail>0&&natural>avail?avail/natural:1;
     if(zoom<1)st.textContent='@media screen{html{min-width:'+paperWidth+'px;zoom:'+zoom.toFixed(4)+'}}';
     frame.style.minHeight='0';frame.style.height=Math.max(300,Math.ceil(height*zoom))+'px';}catch{}};
    frame.onload=fit;let fitWidth=0;window.addEventListener('resize',()=>{if(frame.isConnected&&frame.clientWidth!==fitWidth){fitWidth=frame.clientWidth;fit()}});
    frame.srcdoc=sheet.html;
    const print=root.createElement('button');print.type='button';print.textContent='Print / Save PDF';
    print.onclick=()=>{try{frame.contentWindow.focus();frame.contentWindow.print()}catch{status.textContent='Print खुल्न सकेन; browser को Print प्रयोग गर्नुहोस्।'}};
    $('Output').append(print,frame);
   }
   status.textContent='प्रकाशित नतिजा भेटियो।';timer=setTimeout(clear,120000);
  }catch{if(current(n,sid))status.textContent='Result Code मिलेन वा नतिजा उपलब्ध छैन।'}
  finally{if(current(n,sid))search.disabled=code.disabled=false}
 };
 school.addEventListener('input',reset);
 school.addEventListener('change',()=>{if(!panel.hidden)void load()});
 window.addEventListener('pagehide',reset);
 reset();return {load,reset};
}
