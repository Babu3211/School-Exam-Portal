import {connectSchoolFirebase,enforceSchoolIdle} from '../school-firebase-client.mjs';
import {verifySchoolSession} from '../verified-school-session.mjs';
import {schoolProfileView} from '../school-settings-profile.mjs';
import {checkAccountingAccess,createPreviewVerificationGate} from './preview-access.mjs';
const root=document.getElementById('accountingWorkspace'),notice=document.getElementById('accountingGate');
const key='smss-v47-dashboard-school',requestedSchool=new URL(location.href).searchParams.get('schoolId');
let auth,authSdk,db,api,opened=false,closed=false,actor=null,academicRole=null;
const salaryPage=location.pathname.endsWith('/salary-setup-preview.html');
function deny(){closed=true;root.hidden=true;root.inert=true;notice.hidden=false;notice.textContent=(location.pathname.endsWith('/salary-setup-preview.html')?'Salary Setup':'Accounting')+' परीक्षण खोल्न V47 Dashboard बाट School Admin को रूपमा पुनः प्रवेश गर्नुहोस्।';if(opened)location.replace('../index.html');}
const verifyFresh=createPreviewVerificationGate(async()=>{
 if(closed)return false;
 try{
  if(!auth?.currentUser||!await enforceSchoolIdle(auth,authSdk))throw Error('Session expired');
  const uid=auth.currentUser.uid;
  if(actor&&actor!==uid)throw Error('Session changed');
  const session=await verifySchoolSession({schoolId:requestedSchool,uid,readDocument:async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null;}});
  if(academicRole&&academicRole!==session.role)throw Error('Role changed');
  if(salaryPage&&session.role==='teacher'){
   if(location.hash!=='#staff'||sessionStorage.getItem(key)!==requestedSchool)throw Error('Restricted salary route');
   const {readSalaryDraftAssignment}=await import('./finance-hosted-salary-draft-access.mjs');
   await readSalaryDraftAssignment({schoolId:requestedSchool,uid,currentUid:()=>auth.currentUser?.uid,readDocument:async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null;}});
  }else checkAccountingAccess({requestedSchool,selectedSchool:sessionStorage.getItem(key),uid,session,currentUid:auth.currentUser?.uid});
  academicRole=session.role;
  if(closed)throw Error('Closed');actor=uid;return true;
 }catch{deny();return false;}
});
async function verify(){
 if(closed)return false;
 // Every caller rechecks the local selection after the shared server request.
 const allowed=await verifyFresh();
 if(!allowed||closed||auth?.currentUser?.uid!==actor||sessionStorage.getItem(key)!==requestedSchool){if(!closed)deny();return false;}
 return true;
}
try{
 if(!requestedSchool||requestedSchool!==sessionStorage.getItem(key)||!/^\d{9}$/.test(requestedSchool))throw Error('School selection missing');
 ({auth,authSdk,db,api}=await connectSchoolFirebase());
 if(await verify()){
  authSdk.onAuthStateChanged(auth,user=>{if(user?.uid!==actor)deny();});
  if(location.pathname.endsWith('/salary-setup-preview.html')){
   const module=await import('./salary-setup-preview.mjs');
   const readStaff=async()=>{
    if(!await verify())throw Error('School session no longer valid');
    const snap=await api.getDocsFromServer(api.query(api.collection(db,'schools/'+requestedSchool+'/staff'),api.orderBy('__name__'),api.limit(201)));
    if(closed||auth.currentUser?.uid!==actor||sessionStorage.getItem(key)!==requestedSchool||!await verify())throw Error('School session changed');
    if(snap.docs.length>200)throw Error('Salary roster exceeds preview limit');
    return snap.docs.map(d=>{if(d.ref.path!=='schools/'+requestedSchool+'/staff/'+d.id)throw Error('Wrong school path');return {id:d.id,data:d.data()};});
   };
   const readProfile=async()=>{
    if(!await verify())throw Error('School session no longer valid');
    const base='schools/'+requestedSchool;
    const get=async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null;};
    const [registry,profile,branding,settings]=await Promise.all([get(base),get(base+'/school_settings/profile'),get(base+'/school_public_branding/main').catch(()=>null),get(base+'/school_settings/main').catch(()=>null)]);
    if(!registry||registry.id!==requestedSchool||[profile,branding,settings].some(r=>r&&r.schoolId!==requestedSchool)||!await verify())throw Error('School profile scope mismatch');
    const safeLogo=v=>typeof v==='string'&&v.length<=900000&&/^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(v);
    const logoData=[profile,branding,settings].filter(Boolean).flatMap(r=>[r.logoDataUrl,r.schoolLogo,r.logo,r.schoolLogoDataUrl]).find(safeLogo)??'';
    return {...schoolProfileView(profile??{},registry.name),schoolId:requestedSchool,logoData};
   };
   // No duplicate login or client-created grants. Unprovisioned schools keep preview mode.
   let draftAccess=null,draftLookup=null;
   try{const {connectHostedSalaryDraftLookup}=await import('./finance-hosted-salary-draft-access.mjs');draftLookup=await connectHostedSalaryDraftLookup({schoolId:requestedSchool,auth,db,api,verify});}catch{}
   if(draftLookup?.session.role==='accountant')try{const {connectHostedSalaryDraft}=await import('./finance-hosted-salary-draft-access.mjs');draftAccess=await connectHostedSalaryDraft({schoolId:requestedSchool,auth,db,api,verify});}catch{}
   if(closed||academicRole==='teacher'&&(!draftAccess||draftLookup?.session.role!=='accountant'))throw Error('Session closed or assignment unavailable');
   await module.openSalarySetup({schoolId:requestedSchool,readStaff,readProfile,draftAccess,draftLookup,restrictedMaker:academicRole==='teacher'});
   // A failed mount or a revoked role must not reveal the hidden workspace.
   if(!await verify())throw Error('School session changed during Salary setup');
  }else await import('./dashboard-preview.mjs');
  if(!closed){opened=true;root.inert=false;root.hidden=false;notice.hidden=true;}
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)void verify();});
  window.addEventListener('focus',()=>{void verify();});
  window.addEventListener('hashchange',()=>{if(academicRole==='teacher')void verify();});
  window.addEventListener('pageshow',e=>{if(e.persisted){root.hidden=true;location.reload();}});
  setInterval(()=>{if(!document.hidden)void verify();},300000);
 }
}catch{deny();}
