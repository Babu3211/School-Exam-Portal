import {connectSchoolFirebase,enforceSchoolIdle} from './school-firebase-client.mjs';
import {loadSchoolArchive} from './school-archive-reader.mjs';
import {validateSchoolId,schoolRouteHint} from './school-paths.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
import {ARCHIVE_CERTIFICATE_STYLE,renderArchivedCertificate} from './archive-certificate-layout.mjs';
export function mountSchoolArchive({root=document,connection=null,requestedSchool=schoolRouteHint(location.search),expectedRole=null,isCurrent=()=>true,requestedHash=location.hash,printDocument=null}={}){
const $=id=>root.getElementById(id);
const scope=connection?(requestedHash==='#gallery'?'gallery':'certificates'):'all';
const certificateStyle=document.createElement('style');certificateStyle.textContent=ARCHIVE_CERTIFICATE_STYLE;(root===document?document.head:root).append(certificateStyle);
let client=connection,unsubscribe=null,disposed=false,epoch=0,archive=null,busy=false,selectedId=null,certificateRequest=0;
const active=()=>!disposed&&isCurrent();
const checkRole=role=>!expectedRole||role===expectedRole;
const msg=t=>{if(active())$('message').textContent=t};
function clear(){epoch++;certificateRequest++;selectedId=null;archive=null;for(const id of ['certificates','gallery','printArea'])$(id).hidden=true;for(const id of ['rows','photos','certificatePrint'])$(id).replaceChildren();}
const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n};
async function refresh(){
 if(!active()||busy)return;busy=true;clear();const request=epoch;$('refresh').disabled=true;
 try{
  if(!client)client=await connectSchoolFirebase();
  if(!active()||request!==epoch)return;
  if(!unsubscribe)unsubscribe=client.authSdk.onAuthStateChanged(client.auth,user=>{if(active()&&(!user||archive&&user.uid!==archive.uid)){clear();msg('Login सत्र समाप्त भयो। Dashboard बाट फेरि Login गर्नुहोस्।')}});
  const {auth,authSdk,db,api}=client;
  if(!await enforceSchoolIdle(auth,authSdk)||!active()||!auth.currentUser)throw Error('Login required');
  const uid=auth.currentUser.uid,schoolId=validateSchoolId(requestedSchool);
  const assertCurrent=()=>{if(!active()||request!==epoch||auth.currentUser?.uid!==uid)throw Error('Session changed')};
  const data=await loadSchoolArchive({db,api,auth,schoolId,assertCurrent,expectedRole,scope});assertCurrent();
  archive={...data,uid};$('certificates').hidden=scope==='gallery';$('gallery').hidden=scope==='certificates';
  for(const c of data.certificates){
   const row=el('tr');for(const value of [c.certificateNumber,c.studentName,c.className,c.certificateType,c.issueDate])row.append(el('td',value));
   const td=el('td'),button=el('button','View / Print');button.type='button';button.onclick=()=>void showCertificate(c.id);td.append(button);row.append(td);$('rows').append(row);
  }
  if(!data.certificates.length){const row=el('tr'),cell=el('td','कुनै प्रमाणपत्र छैन।');cell.colSpan=6;row.append(cell);$('rows').append(row)}
  data.photos.forEach((src,i)=>{const photo=el('img');photo.src=src;photo.alt='विद्यालयको फोटो '+(i+1);photo.loading='lazy';$('photos').append(photo)});
  if(!data.photos.length)$('photos').append(el('p','विद्यालयका फोटो छैनन्।'));
  msg(scope==='certificates'?'विद्यालयका '+data.certificates.length+' प्रमाणपत्र प्रमाणित भए।':scope==='gallery'?'विद्यालयका '+data.photos.length+' फोटो प्रमाणित भए।':'विद्यालयका '+data.certificates.length+' प्रमाणपत्र र '+data.photos.length+' फोटो प्रमाणित भए।');
  if(requestedHash==='#gallery')$('gallery').scrollIntoView();
 }catch{if(active()){clear();msg('अभिलेख हेर्न मिलेन। प्रमाणित School Admin वा Viewer खाताबाट Dashboard हुँदै खोल्नुहोस्।')}}
 finally{busy=false;if(active())$('refresh').disabled=false}
}
async function showCertificate(id){
 const current=archive;if(!active()||!current||busy||scope==='gallery')return false;
 const request=++certificateRequest;selectedId=null;$('printArea').hidden=true;$('certificatePrint').replaceChildren();
 const {auth,authSdk,db,api}=client;
 try{
  if(!await enforceSchoolIdle(auth,authSdk))throw Error('Expired');
  const fresh=await loadSchoolArchive({db,api,auth,schoolId:current.schoolId,expectedRole,scope,assertCurrent:()=>{if(!active()||request!==certificateRequest||archive!==current||auth.currentUser?.uid!==current.uid)throw Error('Session changed')}});
  const c=fresh.certificates.find(x=>x.id===id);
  if(!active()||request!==certificateRequest||!c||archive!==current)throw Error('Certificate changed');
  // ARCHIVED RECORD COPY: display only verified archived facts.
  renderArchivedCertificate($('certificatePrint'),fresh,c);
  selectedId=id;$('printArea').hidden=false;$('printArea').scrollIntoView();return true;
 }catch{if(active()&&request===certificateRequest){clear();msg('प्रमाणपत्रको अनुमति वा अभिलेख परिवर्तन भयो। पुनः Refresh गर्नुहोस्।')}return false}
}
$('refresh').onclick=()=>void refresh();
$('closePrint').onclick=()=>{certificateRequest++;selectedId=null;$('printArea').hidden=true;$('certificatePrint').replaceChildren()};
$('print').onclick=async()=>{
 const current=archive,id=selectedId,request=certificateRequest;
 if(!active()||!current||!client||!id||$('printArea').hidden)return;
 const {auth,authSdk,db,api}=client;
 const check=()=>{if(!active()||archive!==current||selectedId!==id||request!==certificateRequest||auth.currentUser?.uid!==current.uid)throw Error('Session changed')};
 try{
  if(!await enforceSchoolIdle(auth,authSdk))throw Error('Expired');check();
  const session=await verifySchoolSession({schoolId:current.schoolId,uid:current.uid,readDocument:async path=>{check();const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));check();return snap.exists()?snap.data():null}});
  check();if(!['school_admin','viewer'].includes(session.role)||!checkRole(session.role))throw Error('Membership changed');
  if(connection){if(!printDocument)throw Error('Print unavailable');printDocument($('certificatePrint'))}else window.print();
 }catch{if(active()&&request===certificateRequest){clear();msg('प्रमाणपत्रको अनुमति परिवर्तन भयो। पुनः Refresh गर्नुहोस्।')}}
};
void refresh();
return ()=>{if(disposed)return;disposed=true;unsubscribe?.();clear();certificateStyle.remove()};
}
if(location.pathname.endsWith('/school-archive.html'))mountSchoolArchive();
