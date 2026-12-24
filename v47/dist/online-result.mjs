import {assertIemisSchoolId} from './iemis-school-identity.mjs';
import {openSealedSheet} from './online-result-seal.mjs';
import {brandingMain} from './school-branding.mjs';
import {renderGradeSheetJpeg,gradeSheetPdf} from './grade-sheet-jpeg.mjs?v=2';
// iPhone and iPad save a picture through the share sheet (Save Image / Save to Files); others download.
async function saveFile(root,blob,name){
 const nav=root.defaultView.navigator,file=new File([blob],name,{type:blob.type});
 if((/iP(?:hone|ad|od)/.test(nav.userAgent)||nav.platform==='MacIntel'&&nav.maxTouchPoints>1)&&nav.canShare?.({files:[file]})){
  try{await nav.share({files:[file]});return}catch(e){if(e?.name==='AbortError')return}
 }
 const link=root.createElement('a'),href=URL.createObjectURL(blob);
 link.href=href;link.download=name;root.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(href),30000);
}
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
 // The logo saved in School Profile, read once per school. Published sheets hold none, so it is added on opening:
 // results published earlier show it too. A slow or missing logo never keeps a result from opening.
 const logos=new Map();
 const schoolLogo=sid=>{
  if(!logos.has(sid))logos.set(sid,read(sid,'login_branding','main').then(d=>brandingMain(sid,d)?.logo??'').catch(()=>{logos.delete(sid);return ''}));
  return Promise.race([logos.get(sid),new Promise(done=>setTimeout(done,4000,''))]);
 };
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
 // A shared phone must not keep showing a result: close after two minutes without use.
 function keepOpen(){
  clearTimeout(timer);
  timer=setTimeout(()=>{clear();status.textContent='सुरक्षाका लागि नतिजा बन्द गरियो। फेरि हेर्न Result Code राख्नुहोस्।'},120000);
 }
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
   const logoReady=schoolLogo(sid),sheet=await openSealedSheet(item,value,read),logo=sheet.kind==='html'?await logoReady:'';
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
    // enlarging single lines by itself, and the ribbon stays clear of the logo; set here so sheets published earlier are right too.
    const holder=root.createElement('div');holder.className='online-result-paper';holder.append(frame);
    const fit=()=>{try{
     const d=frame.contentDocument,paper=d?.querySelector('.terminal-pair,.sheet');if(!paper)return;
     if(!d.getElementById('smssOnlineResultStyle')){
      const st=d.createElement('style');st.id='smssOnlineResultStyle';
      st.textContent='html{-webkit-text-size-adjust:100%;text-size-adjust:100%}.sheet .wm{font-size:5.5pt;line-height:12px}.sheet .wm div:nth-child(even){margin-left:-20mm}.sheet .remark-box{border-top:1px solid #1000cc;margin-top:2.5mm;width:fit-content;max-width:100%;box-sizing:border-box;padding:.7mm 2.2mm;min-height:0}.sheet .school-logo~.ribbon{width:74%}';d.head.append(st);
     }
     // Measure on a wide frame first, so a narrow phone never squeezes the sheet.
     frame.style.width='1200px';const box=paper.getBoundingClientRect(),width=Math.ceil(box.width)+2,height=Math.ceil(box.height)+2;
     const scale=Math.min(1.6,holder.clientWidth/width);
     frame.style.width=width+'px';frame.style.height=height+'px';frame.style.transform='scale('+scale+')';
     frame.style.marginLeft=Math.max(0,(holder.clientWidth-width*scale)/2)+'px';holder.style.height=Math.ceil(height*scale)+'px';}catch{}};
    // Draw the 300 dpi JPG as soon as the sheet is ready: Safari allows sharing only right after a tap.
    let picture=null;const draw=()=>picture??=(async()=>{const d=frame.contentDocument;return {blob:await renderGradeSheetJpeg(d,d.querySelector('.sheet').dataset.term),term:d.querySelector('.sheet').dataset.term,
     name:['Grade-Sheet',(d.querySelector('.student-info .fill')?.textContent||'').trim().replace(/[^A-Za-z0-9]+/g,'-'),item.year,'Class-'+item.classId].filter(Boolean).join('-')}})().catch(e=>{picture=null;throw e});
    const addLogo=()=>{const d=frame.contentDocument;if(logo)for(const paper of d?.querySelectorAll('.sheet')??[])if(!paper.querySelector('.school-logo')){
     const img=d.createElement('img');img.className='school-logo';img.alt='School logo';img.src=logo;paper.prepend(img)}};
    frame.onload=()=>{addLogo();fit();setTimeout(()=>{if(holder.isConnected)draw().catch(()=>{})},200)};
    let fitWidth=0;window.addEventListener('resize',()=>{if(holder.isConnected&&holder.clientWidth!==fitWidth){fitWidth=holder.clientWidth;fit()}});
    frame.srcdoc=sheet.html;
    const bar=root.createElement('div'),note=root.createElement('p');bar.className='online-result-bar';note.className='online-result-note';note.setAttribute('role','status');note.hidden=true;
    const say=text=>{note.textContent=text;note.hidden=!text};
    const button=(text,run)=>{const b=root.createElement('button');b.type='button';b.textContent=text;b.onclick=run;return b};
    const save=kind=>async event=>{
     const b=event.currentTarget;b.disabled=true;keepOpen();say('तयार हुँदैछ…');
     try{const {blob,term,name}=await draw();if(!holder.isConnected)return;await saveFile(root,kind==='pdf'?await gradeSheetPdf(blob,term):blob,name+'.'+kind);say('')}
     catch{say('File बनाउन सकिएन; Print प्रयोग गर्नुहोस्।')}finally{b.disabled=false}
    };
    bar.append(button('← फर्कनुहोस्',()=>clear()),button('JPG',save('jpg')),button('PDF',save('pdf')),
     button('Print',()=>{keepOpen();try{frame.contentWindow.focus();frame.contentWindow.print()}catch{say('Browser को Print प्रयोग गर्नुहोस्।')}}));
    openView();
    $('Output').append(bar,note,holder);
   }
   status.textContent='प्रकाशित नतिजा भेटियो।';
   keepOpen();
  }catch{if(current(n,sid))status.textContent='Result Code मिलेन वा नतिजा उपलब्ध छैन।'}
  finally{if(current(n,sid))search.disabled=code.disabled=false}
 };
 school.addEventListener('input',()=>reset());
 school.addEventListener('change',()=>{if(!panel.hidden)void load()});
 window.addEventListener('pagehide',()=>reset(true));
 window.addEventListener('popstate',()=>{if(isOpen())clear(true)});
 reset();return {load,reset};
}
