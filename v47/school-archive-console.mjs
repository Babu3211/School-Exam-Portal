import {connectSchoolFirebase,enforceSchoolIdle} from './school-firebase-client.mjs';
import {loadSchoolArchive} from './school-archive-reader.mjs';
import {validateSchoolId} from './school-paths.mjs';
const $=id=>document.getElementById(id);
let client=null,epoch=0,archive=null,busy=false;
const msg=t=>$('message').textContent=t;
function clear(){epoch++;archive=null;for(const id of ['certificates','gallery','printArea'])$(id).hidden=true;for(const id of ['rows','photos','certificatePrint'])$(id).replaceChildren();}
const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n};
async function refresh(){
 if(busy)return;busy=true;clear();const request=epoch;$('refresh').disabled=true;
 try{
  if(!client){client=await connectSchoolFirebase();client.authSdk.onAuthStateChanged(client.auth,user=>{if(!user||archive&&user.uid!==archive.uid){clear();msg('Login सत्र समाप्त भयो। Dashboard बाट फेरि Login गर्नुहोस्।')}})}
  const {auth,authSdk,db,api}=client;
  if(!await enforceSchoolIdle(auth,authSdk)||!auth.currentUser)throw Error('Login required');
  const uid=auth.currentUser.uid,schoolId=validateSchoolId(new URL(location.href).searchParams.get('schoolId'));
  const assertCurrent=()=>{if(request!==epoch||auth.currentUser?.uid!==uid)throw Error('Session changed')};
  const data=await loadSchoolArchive({db,api,auth,schoolId,assertCurrent});assertCurrent();
  archive={...data,uid};$('certificates').hidden=false;$('gallery').hidden=false;
  for(const c of data.certificates){
   const row=el('tr');for(const value of [c.certificateNumber,c.studentName,c.className,c.certificateType,c.issueDate])row.append(el('td',value));
   const td=el('td'),button=el('button','View / Print');button.type='button';button.onclick=()=>void showCertificate(c.id);td.append(button);row.append(td);$('rows').append(row);
  }
  if(!data.certificates.length){const row=el('tr'),cell=el('td','कुनै प्रमाणपत्र छैन।');cell.colSpan=6;row.append(cell);$('rows').append(row)}
  data.photos.forEach((src,i)=>{const photo=el('img');photo.src=src;photo.alt='विद्यालयको फोटो '+(i+1);photo.loading='lazy';$('photos').append(photo)});
  if(!data.photos.length)$('photos').append(el('p','विद्यालयका फोटो छैनन्।'));
  msg('विद्यालयका '+data.certificates.length+' प्रमाणपत्र र '+data.photos.length+' फोटो प्रमाणित भए।');
  if(location.hash==='#gallery')$('gallery').scrollIntoView();
 }catch{clear();msg('अभिलेख हेर्न मिलेन। प्रमाणित School Admin वा Viewer खाताबाट Dashboard हुँदै खोल्नुहोस्।')}
 finally{busy=false;$('refresh').disabled=false}
}
async function showCertificate(id){
 const current=archive;if(!current||busy)return;
 const {auth,authSdk,db,api}=client;
 try{
  if(!await enforceSchoolIdle(auth,authSdk))throw Error('Expired');
  const fresh=await loadSchoolArchive({db,api,auth,schoolId:current.schoolId,assertCurrent:()=>{if(archive!==current||auth.currentUser?.uid!==current.uid)throw Error('Session changed')}});
  const c=fresh.certificates.find(x=>x.id===id);
  if(!c||archive!==current)throw Error('Certificate changed');
  const a=$('certificatePrint');a.replaceChildren();
  a.append(el('h2',fresh.schoolName),el('p',fresh.schoolAddress),el('p','Certificate No.: '+c.certificateNumber+'  |  Date: '+c.issueDate),el('h3',c.certificateType));
  // Display archived facts only: no newly invented certification or signature.
  for(const [label,value] of [['Student Name',c.studentName],['Class',c.className],['Academic Year',c.academicYear],['Parent / Guardian',c.fatherName||c.guardianName],['Remarks',c.remarks]])if(value)a.append(el('p',label+': '+value));
  a.append(el('p','ARCHIVED RECORD COPY — original signature and school seal not reproduced.'));
  $('printArea').hidden=false;$('printArea').scrollIntoView();
 }catch{clear();msg('प्रमाणपत्रको अनुमति वा अभिलेख परिवर्तन भयो। पुनः Refresh गर्नुहोस्।')}
}
$('refresh').onclick=()=>void refresh();
$('closePrint').onclick=()=>{$('printArea').hidden=true;$('certificatePrint').replaceChildren()};
$('print').onclick=async()=>{if(!archive||!client||$('printArea').hidden)return;if(!await enforceSchoolIdle(client.auth,client.authSdk)||client.auth.currentUser?.uid!==archive?.uid){clear();return}window.print()};
void refresh();
