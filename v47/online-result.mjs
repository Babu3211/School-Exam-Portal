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
 // An opened Grade Sheet gets the whole screen: everything else on the page is hidden until Back.
 const output=$('Output'),home=output.parentNode,after=output.nextSibling,OPEN='online-result-open';
 const isOpen=()=>root.body.classList.contains(OPEN);
 function openView(){
  if(isOpen())return;
  root.body.append(output);root.body.classList.add(OPEN);
  history.pushState({...history.state,onlineResult:true},'');window.scrollTo(0,0);
 }
 function closeView(leaving=false){
  if(!isOpen())return;
  root.body.classList.remove(OPEN);home.insertBefore(output,after);
  if(!leaving&&history.state?.onlineResult)history.back();
 }
 const options=(select,title,items)=>{
  select.replaceChildren(new Option(title,''),...items.map(([name,id])=>new Option(name,id)));
  select.disabled=!items.length;
 };
 function clear(leaving=false){
  revision++;clearTimeout(timer);closeView(leaving);
  if(url)URL.revokeObjectURL(url);
  url=null;$('Output').replaceChildren();code.value='';status.textContent='';
 }
 function reset(leaving=false){
  clear(leaving===true);list=[];grade.value='';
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
    frame.title='Grade Sheet';
    // Lay the sheet out at its real paper width and scale the finished picture to the screen. CSS zoom is
    // not used: Safari rounds zoomed table lines down to nothing. The two size rules keep iPhone Safari from
    // enlarging single lines by itself; set here so sheets published earlier are right too.
    const holder=root.createElement('div');holder.className='online-result-paper';holder.append(frame);
    const fit=()=>{try{
     const d=frame.contentDocument,paper=d?.querySelector('.terminal-pair,.sheet');if(!paper)return;
     if(!d.getElementById('smssFitToScreen')){
      const st=d.createElement('style');st.id='smssFitToScreen';
      st.textContent='html{-webkit-text-size-adjust:100%;text-size-adjust:100%}.sheet .wm{font-size:5.5pt;line-height:12px}.sheet .wm div:nth-child(even){margin-left:-20mm}.sheet .remark-box{border-top:1px solid #1000cc;margin-top:2.5mm;width:fit-content;max-width:100%;box-sizing:border-box;padding:.7mm 2.2mm;min-height:0}';d.head.append(st);
     }
     // Measure on a wide frame first, so a narrow phone never squeezes the sheet.
     frame.style.width='1200px';const box=paper.getBoundingClientRect(),width=Math.ceil(box.width)+2,height=Math.ceil(box.height)+2;
     const scale=Math.min(1.6,holder.clientWidth/width);
     frame.style.width=width+'px';frame.style.height=height+'px';frame.style.transform='scale('+scale+')';
     frame.style.marginLeft=Math.max(0,(holder.clientWidth-width*scale)/2)+'px';holder.style.height=Math.ceil(height*scale)+'px';}catch{}};
    frame.onload=fit;let fitWidth=0;window.addEventListener('resize',()=>{if(holder.isConnected&&holder.clientWidth!==fitWidth){fitWidth=holder.clientWidth;fit()}});
    frame.srcdoc=sheet.html;
    const bar=root.createElement('div'),back=root.createElement('button'),print=root.createElement('button');
    bar.className='online-result-bar';back.type=print.type='button';back.textContent='← फर्कनुहोस्';back.onclick=()=>clear();print.textContent='Print / Save PDF';
    print.onclick=()=>{try{frame.contentWindow.focus();frame.contentWindow.print()}catch{print.textContent='Browser को Print प्रयोग गर्नुहोस्'}};
    bar.append(back,print);openView();
    $('Output').append(bar,holder);
   }
   status.textContent='प्रकाशित नतिजा भेटियो।';
   timer=setTimeout(()=>{clear();status.textContent='सुरक्षाका लागि नतिजा बन्द गरियो। फेरि हेर्न Result Code राख्नुहोस्।'},120000);
  }catch{if(current(n,sid))status.textContent='Result Code मिलेन वा नतिजा उपलब्ध छैन।'}
  finally{if(current(n,sid))search.disabled=code.disabled=false}
 };
 school.addEventListener('input',()=>reset());
 school.addEventListener('change',()=>{if(!panel.hidden)void load()});
 window.addEventListener('pagehide',()=>reset(true));
 window.addEventListener('popstate',()=>{if(isOpen())clear(true)});
 reset();return {load,reset};
}
