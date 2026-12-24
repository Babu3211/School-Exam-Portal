import {setRevisionAction} from './save-control-presentation.mjs';
import {neError,confirmSaveReview} from './nepali-feedback.mjs';
import {connectSchoolFirebase,startVerifiedSchoolActivity,enforceSchoolIdle} from './school-firebase-client.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
import {validateSchoolId,schoolRouteHint} from './school-paths.mjs';
import {schoolProfileView,validateSchoolProfile,canEditSchoolProfile,profileSignature,schoolProfileAlreadyStored,nepaliDigits,establishedEnglishFrom,SCHOOL_PROFILE_FIELDS} from './school-settings-profile.mjs';
export function mountSchoolProfile({root=document,connection=null,requestedSchool=schoolRouteHint(location.search),expectedRole=null,isCurrent=()=>true}={}){
const $=id=>root.getElementById(id);
let disposed=false,unsubscribe=null;
const active=()=>!disposed&&isCurrent();
let auth,authSdk,api,db,busy=false,epoch=0,actor=null,loadedProfile=null;
const message=text=>{if(active())$('message').textContent=text};
const registryRef=id=>api.doc(db,'schools',id);
const memberRef=(id,uid)=>api.doc(db,'schools',id,'members',uid);
const profileRef=id=>api.doc(db,'schools',id,'school_settings','profile');
const readDocument=async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null};
function reset(){
 epoch++;actor=null;loadedProfile=null;setRevisionAction($('saveProfile'),0,'school profile');$('settings').hidden=true;
 $('saveProfile').hidden=true;for(const id of ['iemis','name','active','role'])$(id).textContent='';
 for(const field of SCHOOL_PROFILE_FIELDS)$(field).value='';
}
// The English establishment fills itself from the Nepali one until the Admin writes it differently.
let suggested='';
$('establishedNepali').oninput=()=>{
 const english=$('establishedEnglish'),next=establishedEnglishFrom($('establishedNepali').value);
 if(!english.value.trim()||english.value===suggested)english.value=next;
 suggested=next;
};
$('establishedNepali').onchange=()=>{$('establishedNepali').value=nepaliDigits($('establishedNepali').value)};
function lock(value){
 busy=value;
 for(const id of ['login','logout','schoolId','email','password'])$(id).disabled=value;
 for(const field of SCHOOL_PROFILE_FIELDS)$(field).disabled=value||!canEditSchoolProfile(actor?.role);
 $('saveProfile').disabled=value||!canEditSchoolProfile(actor?.role);
 if(!value){
  $('login').disabled=!auth||!!actor;
  $('logout').disabled=!auth?.currentUser;
  $('schoolId').disabled=!!actor;
  $('email').disabled=!!actor;
  $('password').disabled=!!actor;
 }
}
$('connect').onclick=async()=>{
 if(!active()||auth)return;
 try{
  const connected=connection??await connectSchoolFirebase();
  if(!active())return;
  ({auth,authSdk,db,api}=connected);
  unsubscribe=authSdk.onAuthStateChanged(auth,user=>{
   if(!active())return;
   if(actor&&user?.uid!==actor.uid){reset();message('प्रयोगकर्ता सत्र परिवर्तन भयो। पुनः लगइन गर्नुहोस्।')}
   if(!busy)lock(false);
  });
  $('connect').disabled=true;lock(false);message(auth.currentUser?'Loading…':'Login गर्नुहोस्।');
  if(requestedSchool){try{$('schoolId').value=validateSchoolId(requestedSchool);if(auth.currentUser)queueMicrotask(()=>{if(active())$('login').click()})}catch(e){message('विद्यालय छनोट अमान्य: '+neError(e))}}
 }catch(e){message('जडान असफल: '+neError(e))}
};
$('login').onclick=async()=>{
 if(!active()||busy||!auth)return;
 reset();const request=epoch;lock(true);
 try{
  const id=validateSchoolId($('schoolId').value.trim());
  if(connection&&id!==requestedSchool)throw Error('Dashboard school changed');
  const freshSignIn=!auth.currentUser;
  if(connection&&freshSignIn)throw Error('Dashboard login required');
  const credential=freshSignIn?await authSdk.signInWithEmailAndPassword(auth,$('email').value,$('password').value):{user:auth.currentUser};
  $('password').value='';
  const uid=credential.user.uid;
  if((!freshSignIn&&!await enforceSchoolIdle(auth,authSdk))||!active()||request!==epoch)return;
  const session=await verifySchoolSession({schoolId:id,uid,readDocument});
  const [schoolSnap,profileSnap]=await Promise.all([api.getDocFromServer(registryRef(id)),api.getDocFromServer(profileRef(id))]);
  const fresh=await verifySchoolSession({schoolId:id,uid,readDocument});
  if(!active()||request!==epoch||auth.currentUser?.uid!==uid||id!==$('schoolId').value.trim()||fresh.role!==session.role||(expectedRole&&session.role!==expectedRole))
   throw new Error('Session or school selection changed');
  const school=schoolSnap.exists()?schoolSnap.data():null;
  if(!school||school.id!==id||school.iemisCode!==id||school.active!==true)
   throw new Error('Verified school settings unavailable');
  if(profileSnap.exists()&&profileSnap.data().schoolId!==id)throw new Error('Cross-school profile rejected');
  const profile=schoolProfileView(profileSnap.exists()?profileSnap.data():{},school.name);
  loadedProfile=profile;setRevisionAction($('saveProfile'),profileSnap.exists()?1:0,'school profile');actor={uid,schoolId:id,role:session.role};
  $('iemis').textContent=id;$('name').textContent=String(school.name);
  $('active').textContent='Active';$('role').textContent=session.role;
  for(const field of SCHOOL_PROFILE_FIELDS)$(field).value=profile[field];
  suggested=establishedEnglishFrom(profile.establishedNepali);
  $('profileAccess').textContent=canEditSchoolProfile(session.role)?
   'School Admin may edit this school profile. IEMIS ID and registered status are locked.':
   'Read-only — Teacher / Viewer accounts cannot save, edit or delete school settings.';
  $('saveProfile').hidden=!canEditSchoolProfile(session.role);
  $('settings').hidden=false;
  if(freshSignIn)startVerifiedSchoolActivity();
  message('विद्यालयको विवरण प्रमाणित भयो।');
 }catch(e){
  if(active()&&request===epoch){reset();try{if(!connection)await authSdk.signOut(auth)}catch{}message('विद्यालय पुष्टि असफल: '+neError(e))}
 }finally{lock(false)}
};
$('saveProfile').onclick=async()=>{
 if(!active()||busy||!actor||!canEditSchoolProfile(actor.role))return;
 const current=actor,request=epoch;lock(true);
 try{
  if(!await enforceSchoolIdle(auth,authSdk))throw new Error('एक घण्टाको निष्क्रियता: फेरि Login गर्नुहोस्');
  if(auth.currentUser?.uid!==current.uid)throw new Error('Login changed');
  const data=validateSchoolProfile(Object.fromEntries(SCHOOL_PROFILE_FIELDS.map(field=>[field,$(field).value])),current.schoolId);
  const currentSession=await verifySchoolSession({schoolId:current.schoolId,uid:current.uid,readDocument});
  if(!active()||currentSession.role!=='school_admin'||request!==epoch||actor!==current||auth.currentUser?.uid!==current.uid)
   throw new Error('School Admin permission changed');
  if(!confirmSaveReview('School ID: '+current.schoolId+'\nविद्यालयको नाम, ठेगाना र स्थापना पुनः जाँच गर्नुहोस्।','Update')){message('Update cancelled.');return;}
  const baseline=profileSignature(loadedProfile);
  const unchanged=await api.runTransaction(db,async transaction=>{
   const [schoolSnap,memberSnap,settingsSnap]=await Promise.all([
    transaction.get(registryRef(current.schoolId)),
    transaction.get(memberRef(current.schoolId,current.uid)),
    transaction.get(profileRef(current.schoolId))
   ]);
   const school=schoolSnap.data(),member=memberSnap.data(),settings=settingsSnap.exists()?settingsSnap.data():{};
   if(!schoolSnap.exists()||school?.id!==current.schoolId||school?.active!==true||
      school?.iemisCode!==current.schoolId||!memberSnap.exists()||member?.uid!==current.uid||
      member?.schoolId!==current.schoolId||member?.active!==true||member?.role!=='school_admin')
    throw new Error('School or membership changed before settings save');
   if(settingsSnap.exists()&&settings.schoolId!==current.schoolId)
    throw new Error('Invalid school profile scope');
   if(profileSignature(schoolProfileView(settings,school.name))!==baseline)
    throw new Error('Settings changed in another session. Sign in again to reload.');
   if(!active()||request!==epoch||actor!==current||auth.currentUser?.uid!==current.uid)
    throw new Error('Session changed before settings save');
   if(settingsSnap.exists()&&schoolProfileAlreadyStored(settings,data))return true;
   transaction.set(profileRef(current.schoolId),{...data,updatedBy:current.uid,updatedAt:api.serverTimestamp()},{merge:true});
   return false;
  },{maxAttempts:2});
  if(!active()||request!==epoch||actor!==current||auth.currentUser?.uid!==current.uid)return;
  loadedProfile=schoolProfileView(data);setRevisionAction($('saveProfile'),1,'school profile');
  message(unchanged?'विद्यालय विवरणमा परिवर्तन छैन। पुनः Write गरिएको छैन।':'विद्यालयको नाम, ठेगाना र स्थापना सुरक्षित गरियो। IEMIS ID परिवर्तन भएको छैन।');if(!unchanged)window.alert('Updated successfully.');
 }catch(e){if(request===epoch&&actor===current)message('विद्यालय विवरण सुरक्षित भएन: '+neError(e))}
 finally{lock(false)}
};
$('logout').onclick=async()=>{
 if(!active()||busy||connection)return;
 reset();lock(true);
 try{await authSdk.signOut(auth);message('Logout सफल भयो।')}
 catch(e){message('Logout असफल: '+neError(e))}finally{lock(false)}
};
if(requestedSchool)queueMicrotask(()=>{if(active())$('connect').click()});
return ()=>{if(disposed)return;disposed=true;epoch++;actor=null;loadedProfile=null;unsubscribe?.();};
}
if(location.pathname.endsWith('/school-settings.html'))mountSchoolProfile();
