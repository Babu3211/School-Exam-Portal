import {neError,neRegistryIssue} from './nepali-feedback.mjs';
import {installIdleLogout} from './idle-logout.mjs';
import {createIsolatedAdminAccount} from './first-admin-account.mjs';
import {loadPlatformSchoolCounts} from './super-admin-dashboard.mjs';
import {estimateSparkDay} from './spark-capacity.mjs';
import {onboardSchool} from './school-onboarding.mjs';
import {V47_FIREBASE_CONFIG} from './v47-firebase-config.mjs';
import {listSchools} from './school-list-service.mjs';
import {setSchoolActive} from './school-status-service.mjs';
import {mountSchoolApplications} from './school-applications.mjs';
import {mountSchoolPlans} from './school-plans.mjs';
const $=id=>document.getElementById(id);let auth,db,api,actor=null,cursor=null,mutating=false,connecting=false,signingIn=false,signingOut=false,resetBusy=false,sessionEpoch=0,refreshEpoch=0;
const status=message=>{$('message').textContent=message};
const cleanAuthError=error=>{const message=error?.message;if(typeof message==='string'&&['विद्यालयको IEMIS Code ५–२० अङ्कको हुनुपर्छ।','School ID र IEMIS Code एउटै हुनुपर्छ।','विद्यालयको नाम ३–१६० अक्षरको हुनुपर्छ।','Admin UID मान्य छैन।','पहिले School Admin को खाता बनाउनुहोस्।'].includes(message))return message;const code=String(error?.code??'');if(code==='auth/invalid-credential'||code==='auth/wrong-password'||code==='auth/user-not-found')return 'Email वा Password मिलेन।';if(code==='auth/operation-not-allowed')return 'यो सुविधा अहिले उपलब्ध छैन।';if(code==='auth/user-disabled')return 'यो खाता निष्क्रिय छ।';if(code==='auth/network-request-failed')return 'Internet जडान असफल भयो। पुनः प्रयास गर्नुहोस्।';if(code.startsWith('auth/'))return 'प्रमाणीकरण असफल भयो। Email, Password वा अनुमति जाँच्नुहोस्।';if(code==='permission-denied'||code==='firestore/permission-denied')return 'अनुमति छैन। Super Admin अधिकार जाँच्नुहोस्।';if(code==='unavailable'||code==='firestore/unavailable')return 'सेवा अहिले उपलब्ध छैन। पुनः प्रयास गर्नुहोस्।';return 'अनुरोध पूरा भएन। विवरण जाँचेर पुनः प्रयास गर्नुहोस्।';};
const showError=error=>status(cleanAuthError(error));
const superScope={token:()=>auth.currentUser.getIdToken(),isCurrent:()=>!!actor&&auth?.currentUser?.uid===actor.uid},reloadSchools=()=>{cursor=null;void refresh();void refreshCounts()};
// One part of the page at a time; every part stays loaded behind its tab.
const PANES={schools:'paneSchools',add:'paneAdd',plans:'panePlans',applications:'paneApplications'},tabs=[...document.querySelectorAll('.admin-nav [data-pane]')];
function openPane(name){for(const [key,id] of Object.entries(PANES))$(id).hidden=key!==name;for(const tab of tabs)tab.dataset.pane===name?tab.setAttribute('aria-current','page'):tab.removeAttribute('aria-current')}
for(const tab of tabs)tab.onclick=event=>{event.preventDefault();openPane(tab.dataset.pane)};
const plans=mountSchoolPlans({...superScope,onChanged:reloadSchools,onNeedsPayment:()=>openPane('plans')}),applications=mountSchoolApplications({...superScope,onPending:count=>{$('applicationsBadge').textContent=count||'';$('applicationsBadge').hidden=!count},onApproved:()=>{reloadSchools();void plans.load()}});
let countsEpoch=0,stopIdle=null,signOutForIdle=null;
function clearAdmin(){applications.clear();plans.clear();stopIdle?.();stopIdle=null;$('newAdminPassword').value='';$('newAdminEmail').value='';$('adminUid').value='';$('accountStatus').textContent='';$('existingAdmin').open=false;openPane('schools');countsEpoch++;$('platformCounts').textContent='विद्यालयको संख्या लोड भएको छैन।';$('quotaResult').textContent='';sessionEpoch++;refreshEpoch++;actor=null;cursor=null;document.body.classList.remove('super-verified');$('superLoginFields').hidden=false;$('logout').hidden=true;$('adminArea').hidden=true;$('logout').disabled=true;$('identity').textContent='साइन इन भएको छैन';$('schools').replaceChildren();$('next').disabled=true;$('next').onclick=null;}
const firebaseBase='https://www.gstatic.com/firebasejs/11.10.0/';
$('connect').onclick=async()=>{if(connecting||db)return;connecting=true;$('connect').disabled=true;$('connect').hidden=true;try{
 const config=V47_FIREBASE_CONFIG;
 if(config.projectId!=='smss-exam-portal-v47')throw new Error('यही Portal को Project मात्र प्रयोग गर्न मिल्छ।');
 const appSdk=await import(firebaseBase+'firebase-app.js');
 const authSdk=await import(firebaseBase+'firebase-auth.js');
 api=await import(firebaseBase+'firebase-firestore.js');
 const app=appSdk.getApps().find(x=>x.name==='smss-v47-admin')??appSdk.initializeApp(config,'smss-v47-admin');const candidateAuth=authSdk.getAuth(app);await authSdk.setPersistence(candidateAuth,authSdk.inMemoryPersistence);auth=candidateAuth;db=api.getFirestore(app);
 authSdk.onAuthStateChanged(auth,user=>{if(actor&&user?.uid!==actor.uid){clearAdmin();status('सत्र परिवर्तन भयो। फेरि साइन इन गर्नुहोस्।')}});
 $('connect').disabled=true;$('login').disabled=false;$('connection').textContent='जडान भयो।';
 $('createAdminAccount').onclick=async()=>{
  if(mutating||signingIn||signingOut||!actor||auth?.currentUser?.uid!==actor.uid)return;
  const selected=actor,epoch=sessionEpoch,email=$('newAdminEmail').value.trim(),password=$('newAdminPassword').value;
  $('newAdminPassword').value='';
  const current=()=>actor===selected&&sessionEpoch===epoch&&auth?.currentUser?.uid===selected.uid;
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254||password.length<12||password.length>128){$('accountStatus').textContent='मान्य इमेल र १२–१२८ अक्षरको अस्थायी पासवर्ड राख्नुहोस्।';return}
  if(!confirm('यो इमेलका लागि नयाँ खाता बनाउने हो? '+email+'। विद्यालय दर्ता र सक्रिय नभएसम्म विद्यालयको अनुमति प्राप्त हुँदैन।'))return;
  if(!current())return;
  mutating=true;$('createAdminAccount').disabled=true;$('register').disabled=true;$('logout').disabled=true;
  $('accountStatus').textContent='खाता बनाइँदैछ…';
  try{
   const result=await createIsolatedAdminAccount({appSdk,authSdk,config,actor:selected,email,password,assertCurrent:()=>{if(!current())throw Error('Session changed')},
    verifyPrivilege:()=>api.getDocsFromServer(api.query(api.collection(db,'schools'),api.limit(1)))});
   if(!current())return;
   $('adminUid').value=result.uid;
   $('accountStatus').textContent='✓ खाता बन्यो। अब तल “विद्यालय दर्ता गर्ने” थिच्नुहोस्।';
  }catch(e){if(current())$('accountStatus').textContent=e?.code==='auth/email-already-in-use'?'यो इमेल पहिल्यै दर्ता छ। अर्को इमेल राख्नुहोस्, वा “विद्यालय दर्ता” फारामबाट आवेदन दिएर Approve गर्नुहोस्।':'खाता बनेको पुष्टि हुन सकेन। केही समयपछि पुनः प्रयास गर्नुहोस्। खाता बनिसकेको हुन सक्छ।'}
  finally{mutating=false;$('createAdminAccount').disabled=false;if(current()){$('register').disabled=false;$('logout').disabled=false}}
 };

 $('login').onclick=async()=>{if(signingIn||signingOut||mutating)return;signingIn=true;$('login').disabled=true;try{await authSdk.signInWithEmailAndPassword(auth,$('email').value,$('password').value);$('password').value='';await verifyAdmin();}catch(e){clearAdmin();try{if(auth?.currentUser)await authSdk.signOut(auth)}catch{}showError(e)}finally{$('password').value='';signingIn=false;showPassword(false);$('login').disabled=false}};
 $('forgotPasswordPanel').onsubmit=async event=>{event.preventDefault();if(resetBusy)return;
  const email=$('forgotPasswordEmail').value.trim(),say=text=>{$('forgotPasswordStatus').textContent=text};
  if(!email||!$('forgotPasswordEmail').validity.valid){say('दर्ता भएको सही Email लेख्नुहोस्।');return}
  resetBusy=true;$('sendPasswordReset').disabled=true;say('पठाउँदै…');
  // The server answers the same whether or not the account exists, so this never says which emails are registered.
  try{await authSdk.sendPasswordResetEmail(auth,email);$('forgotPasswordEmail').value='';say('यो Email दर्ता छ भने Reset Link पठाइयो। Inbox र Spam हेर्नुहोस्। Link 1 घण्टा चल्छ।')}
  catch(e){say(e?.code==='auth/invalid-email'?'दर्ता भएको सही Email लेख्नुहोस्।':e?.code==='auth/too-many-requests'?'धेरै पटक मागियो। 15 मिनेटपछि फेरि प्रयास गर्नुहोस्।':'Link पठाउन सकिएन। Internet जाँचेर फेरि प्रयास गर्नुहोस्।')}
  finally{resetBusy=false;$('sendPasswordReset').disabled=false}};
 signOutForIdle=()=>authSdk.signOut(auth);
 $('logout').onclick=async()=>{if(mutating||signingIn||signingOut){status('हालको प्रक्रिया पूरा नभएसम्म पर्खनुहोस्।');return}signingOut=true;$('logout').disabled=true;try{await authSdk.signOut(auth);clearAdmin();status('सफलतापूर्वक साइन आउट भयो।')}catch(e){showError(e)}finally{signingOut=false;if(actor)$('logout').disabled=false}};
 status('जडान भयो। अधिकृत Super Admin बाट साइन इन गर्नुहोस्।');
 }catch(e){db=null;auth=null;api=null;showError(e);$('connect').disabled=false;$('connect').hidden=false}finally{connecting=false}};
async function verifyAdmin(){clearAdmin();const uid=auth.currentUser?.uid,verificationSession=sessionEpoch;if(!uid)throw new Error('पहिले साइन इन गर्नुहोस्।');
 // This document is intentionally client-unreadable: authorization is verified by a harmless scoped query.
 await api.getDocsFromServer(api.query(api.collection(db,'schools'),api.limit(1)));
 if(sessionEpoch!==verificationSession||auth.currentUser?.uid!==uid)throw new Error('Super Admin पुष्टि भइरहँदा सत्र परिवर्तन भयो।');
 actor={active:true,role:'super_admin',uid};document.body.classList.add('super-verified');$('superLoginFields').hidden=true;$('logout').hidden=false;$('identity').textContent='प्रमाणित Super Admin: '+uid;$('logout').disabled=false;$('adminArea').hidden=false;status('Super Admin को अनुमति पुष्टि भयो।');
 stopIdle=installIdleLogout({timeoutMs:60*60*1000,onTimeout:()=>{
  // Lock and clear the UI synchronously even if a request is in flight.
  // Epoch checks prevent delayed responses from restoring this expired session.
  signingOut=true;$('login').disabled=true;clearAdmin();$('email').value='';$('password').value='';
  status('१ घण्टा निष्क्रिय भएकाले सत्र बन्द भयो। फेरि Login गर्नुहोस्।');
  void Promise.resolve().then(()=>signOutForIdle()).catch(()=>status('सत्रको UI बन्द भयो; sign-out पुष्टि हुन सकेन। पेज पुनः खोल्नुहोस्।')).finally(()=>{signingOut=false;$('login').disabled=false});
 }});
 void applications.load();void plans.load();await refresh();void refreshCounts();}
async function refreshCounts(){
 const selected=actor,request=++countsEpoch;
 if(!selected)return;
 const check=()=>{if(actor!==selected||auth?.currentUser?.uid!==selected.uid||request!==countsEpoch)throw Error('Session changed')};
 $('refreshCounts').disabled=true;
 try{const counts=await loadPlatformSchoolCounts({db,api,actor:selected,assertSession:check});check();
 $('platformCounts').textContent='कुल विद्यालय: '+counts.totalSchools+' · सक्रिय: '+counts.activeSchools+' · निष्क्रिय: '+counts.inactiveSchools;
 }catch{if(request===countsEpoch)$('platformCounts').textContent='विद्यालयको प्रमाणित संख्या उपलब्ध भएन।'}
 finally{if(request===countsEpoch)$('refreshCounts').disabled=false}
}
$('refreshCounts').onclick=()=>void refreshCounts();
$('estimateQuota').onclick=()=>{
 if(!actor||auth?.currentUser?.uid!==actor.uid)return;
 try{
 const num=id=>{const s=$(id).value.trim();if(!s)throw Error('Enter every scenario value');return Number(s)};
 const result=estimateSparkDay({schools:num('quotaSchools'),studentsPerSchool:num('quotaStudents'),
 attendancePerStudent:num('quotaAttendance'),otherReadsPerSchool:num('quotaReads'),otherWritesPerSchool:num('quotaWrites'),
 dashboardUsersPerSchool:num('quotaUsers'),activityHours:num('quotaHours')});
 $('quotaResult').textContent='अनुमानित पढाइ: '+result.reads.toLocaleString()+' / 50,000; लेखाइ: '+result.writes.toLocaleString()+
 ' / 20,000 (हाजिरी '+result.attendanceWrites.toLocaleString()+', activity '+result.heartbeatWrites.toLocaleString()+'). '+
 (result.withinEstimatedDailyQuota?'राखिएको अनुमानअनुसार मात्र सीमाभित्र छ।':'अनुमानित दैनिक सीमा नाघ्यो।')+' वास्तविक नियम जाँचका पढाइ, पुनः प्रयास र भण्डारण Firebase मा जाँच्नुहोस्।';
 }catch(e){$('quotaResult').textContent=neError(e)}
};
async function refresh(){if(!actor||auth?.currentUser?.uid!==actor.uid){clearAdmin();status('सत्र परिवर्तन भयो। फेरि Sign in गर्नुहोस्।');return}const requestedActor=actor,requestedSession=sessionEpoch,requestedRefresh=++refreshEpoch;try{$('next').disabled=true;const result=await listSchools({db,api,actor:requestedActor,pageSize:30,cursor,reviewInvalid:true});if(requestedRefresh!==refreshEpoch||sessionEpoch!==requestedSession)return;if(actor!==requestedActor||auth?.currentUser?.uid!==requestedActor.uid)throw new Error('विद्यालय सूची लिँदा सत्र परिवर्तन भयो।');const tbody=$('schools');tbody.replaceChildren();for(const school of result.schools){const tr=document.createElement('tr');for(const [label,value] of [['School ID',school.id],['Name',school.name],['Status',school.active?'Active':'Inactive']]){const td=document.createElement('td');td.dataset.label=label;if(label==='Status'){const pill=document.createElement('span');pill.className='school-status'+(school.active?' on':'');pill.textContent=value;td.append(pill)}else td.textContent=String(value??'');tr.append(td)}const td=document.createElement('td'),button=document.createElement('button');td.dataset.label='Action';button.textContent=school.active?'Deactivate':'Activate';button.className=school.active?'off':'';button.onclick=async()=>{if(mutating||signingIn||signingOut)return;if(!actor||auth?.currentUser?.uid!==actor.uid){clearAdmin();status('सत्र परिवर्तन भयो। फेरि Sign in गर्नुहोस्।');return}if(!school.active&&plans.needsPayment(school.id))return;if(!confirm('विद्यालय '+school.id+' को सक्रिय/निष्क्रिय अवस्था परिवर्तन गर्ने हो?'))return;if(!actor||auth?.currentUser?.uid!==actor.uid){clearAdmin();status('सत्र परिवर्तन भयो। फेरि Sign in गर्नुहोस्।');return}const mutationActor=actor,mutationSession=sessionEpoch;mutating=true;button.disabled=true;$('register').disabled=true;$('logout').disabled=true;$('refresh').disabled=true;$('next').disabled=true;try{await setSchoolActive({db,api,actor:mutationActor,schoolId:school.id,active:!school.active});if(sessionEpoch!==mutationSession||actor!==mutationActor||auth?.currentUser?.uid!==mutationActor.uid)return;cursor=null;await refresh();void refreshCounts()}catch(e){if(sessionEpoch===mutationSession&&actor===mutationActor&&auth?.currentUser?.uid===mutationActor.uid)showError(e)}finally{mutating=false;if(sessionEpoch===mutationSession&&actor===mutationActor&&auth?.currentUser?.uid===mutationActor.uid){button.disabled=false;$('register').disabled=false;$('logout').disabled=false;$('refresh').disabled=false}}};td.append(button);tr.append(td);tbody.append(tr)}for(const school of result.reviewRows){const tr=document.createElement('tr');tr.dataset.review='true';for(const [label,value] of [['School ID',school.id],['Name',school.name],['Status','Needs review'],['Details',school.issues.map(neRegistryIssue).join('। ')+'। परिवर्तन गर्न मिल्दैन।']]){const td=document.createElement('td');td.dataset.label=label;td.textContent=value;tr.append(td)}tbody.append(tr)}$('next').disabled=!result.hasMore;$('next').onclick=()=>{if(mutating||signingIn||signingOut||!actor||auth?.currentUser?.uid!==actor.uid)return;cursor=result.cursor;refresh()};status((result.reviewRows.length?result.reviewRows.length+' वटा पुराना वा नमिलेका विद्यालय विवरण जाँच आवश्यक छ। कुनै डाटा परिवर्तन गरिएको छैन।':''));}catch(e){if(requestedRefresh!==refreshEpoch||requestedSession!==sessionEpoch)return;$('next').disabled=true;if(!actor||auth?.currentUser?.uid!==actor.uid){clearAdmin();status('सत्र परिवर्तन भयो। फेरि Sign in गर्नुहोस्।')}else showError(e)}}
$('refresh').onclick=()=>{if(mutating||signingIn||signingOut)return;cursor=null;refresh();void refreshCounts()};
$('schoolId').addEventListener('input',()=>{$('iemis').value=$('schoolId').value.trim()});
$('register').onclick=async()=>{if(mutating||signingIn||signingOut)return;if(!actor||auth?.currentUser?.uid!==actor.uid){clearAdmin();status('सत्र परिवर्तन भयो। फेरि Sign in गर्नुहोस्।');return}try{const schoolId=$('schoolId').value.trim();const suppliedIemis=$('iemis').value.trim();if(!/^[0-9]{5,20}$/.test(schoolId))throw new Error('विद्यालयको IEMIS Code ५–२० अङ्कको हुनुपर्छ।');if(suppliedIemis!==schoolId)throw new Error('School ID र IEMIS Code एउटै हुनुपर्छ।');const schoolName=$('schoolName').value.trim(),adminUid=$('adminUid').value.trim();if(schoolName.length<3||schoolName.length>160)throw new Error('विद्यालयको नाम ३–१६० अक्षरको हुनुपर्छ।');if(!adminUid)throw new Error('पहिले School Admin को खाता बनाउनुहोस्।');if(!/^[A-Za-z0-9_-]{6,128}$/.test(adminUid))throw new Error('Admin UID मान्य छैन।');if(!confirm('यो विद्यालय निष्क्रिय अवस्थामा दर्ता गरी पहिलो Admin तोक्ने हो?'))return;if(!actor||auth?.currentUser?.uid!==actor.uid){clearAdmin();status('सत्र परिवर्तन भयो। फेरि Sign in गर्नुहोस्।');return}const form={id:schoolId,name:schoolName,iemisCode:schoolId};const mutationActor=actor,mutationSession=sessionEpoch;mutating=true;$('register').disabled=true;$('logout').disabled=true;$('refresh').disabled=true;$('next').disabled=true;try{await onboardSchool({db,api,actor:mutationActor,form,adminUid});if(sessionEpoch!==mutationSession||actor!==mutationActor||auth?.currentUser?.uid!==mutationActor.uid)return;cursor=null;await refresh();void refreshCounts();for(const id of ['schoolId','iemis','schoolName','adminUid','newAdminEmail'])$(id).value='';$('accountStatus').textContent='';openPane('schools');void plans.load();status('विद्यालय दर्ता भयो, अहिले बन्द छ। चलाउन “Activate” थिचेर भुक्तानी राख्नुहोस्।')}finally{mutating=false;if(sessionEpoch===mutationSession&&actor===mutationActor&&auth?.currentUser?.uid===mutationActor.uid){$('register').disabled=false;$('logout').disabled=false;$('refresh').disabled=false}}}catch(e){if(actor&&auth?.currentUser?.uid===actor.uid){showError(e);$('message').scrollIntoView({block:'center'})}}};

function showPassword(show){$('password').type=show?'text':'password';const b=$('passwordToggle'),name=show?'Hide password':'Show password';b.setAttribute('aria-pressed',String(show));b.setAttribute('aria-label',name);b.title=name}
$('passwordToggle').onclick=()=>showPassword($('password').type==='password');
$('forgotPassword').onclick=()=>{const panel=$('forgotPasswordPanel'),open=panel.hidden;panel.hidden=!open;$('forgotPassword').setAttribute('aria-expanded',String(open));if(open){$('forgotPasswordEmail').value=$('email').value.trim();$('forgotPasswordEmail').focus()}};
// Connect automatically; only a verified platform account can reveal school management.
queueMicrotask(()=>$('connect').click());
