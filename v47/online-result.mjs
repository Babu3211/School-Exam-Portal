import {assertIemisSchoolId} from './iemis-school-identity.mjs';
// Public exam metadata only. Private V46 collections, drafts and marks are never queried.
// A released sheet requires an independent random 128-bit Result Code and an encrypted PDF.
export async function openPublishedPdf(exam,code,read){
 const normalized=code.trim().replace(/[ -]/g,'').toUpperCase();
 if(!/^[0-9A-F]{32}$/.test(normalized))throw Error('Invalid code');
 const context=JSON.stringify([exam.schoolId,exam.year,exam.classId,exam.id,exam.version]);
 const encoder=new TextEncoder(),aad=encoder.encode(context);
 const hash=async label=>new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(label+'|'+context+'|'+normalized)));
 const key=await crypto.subtle.importKey('raw',await hash('key'),'AES-GCM',false,['decrypt']);
 const id=Array.from(await hash('lookup'),b=>b.toString(16).padStart(2,'0')).join('');
 const record=await read(exam.schoolId,'released_sheets',id);
 if(!record||record.active!==true||record.schoolId!==exam.schoolId||record.version!==exam.version||record.examId!==exam.id)throw Error('Unavailable');
 const pdf=await crypto.subtle.decrypt({name:'AES-GCM',iv:record.iv.toUint8Array(),additionalData:aad},key,record.ciphertext.toUint8Array());
 if(pdf.byteLength>950000||new TextDecoder().decode(pdf.slice(0,5))!=='%PDF-')throw Error('Invalid sheet');
 return new Blob([pdf],{type:'application/pdf'});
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
   const pdf=await openPublishedPdf(item,value,read);
   if(!current(n,sid))return;
   url=URL.createObjectURL(pdf);
   const link=root.createElement('a');link.href=url;link.target='_blank';link.rel='noopener noreferrer';
   link.textContent='Grade Sheet खोल्नुहोस् / Print PDF';$('Output').append(link);
   status.textContent='प्रकाशित नतिजा भेटियो।';timer=setTimeout(clear,120000);
  }catch{if(current(n,sid))status.textContent='Result Code मिलेन वा नतिजा उपलब्ध छैन।'}
  finally{if(current(n,sid))search.disabled=code.disabled=false}
 };
 school.addEventListener('input',reset);
 school.addEventListener('change',()=>{if(!panel.hidden)void load()});
 window.addEventListener('pagehide',reset);
 reset();return {load,reset};
}
