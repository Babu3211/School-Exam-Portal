import {requestPermanentDeleteReview,requestPermanentDeleteExecution} from './delete-review-client.mjs';
import {showProtectedRecordReview,clearProtectedRecordReview} from './native-academic-presentation.mjs';
import {createFinanceRoleManager,financeRoleChoices} from './finance-role-management.mjs';
import {matchTeacherStaff,readTeacherStaffRoster,addLinkedTeacherMember,verifiedMemberDisplayNames} from './teacher-staff-link.mjs';
import {readV47StudentXlsx} from './read-v47-student-xlsx.mjs';
import {excelWorkbook} from './excel-workbook.mjs';
import {TEACHER_ACCOUNT_HEADERS,MAX_TEACHER_ACCOUNTS,validateTeacherAccountRows,provisionTeacherAccountBatch} from './teacher-account-excel.mjs';
import {createIsolatedSchoolMemberAccount} from './first-admin-account.mjs';
import {V47_FIREBASE_CONFIG} from './v47-firebase-config.mjs';
import {neError} from './nepali-feedback.mjs';
import {connectSchoolFirebase,startVerifiedSchoolActivity,enforceSchoolIdle,bindVerifiedModuleActivity} from './school-firebase-client.mjs';
import {createSchoolStore} from './firestore-adapter.mjs';
import {collectSchoolAuditExcel} from './school-records-audit-excel.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
import {getSchoolDetails} from './school-detail-service.mjs';
import {listSchoolMembersPage} from './member-list-service.mjs';
import {findSchoolMember} from './member-lookup-service.mjs';
import {addSchoolMember} from './member-management.mjs';
import {setSchoolMemberActive} from './member-status-service.mjs';
import {createTeacherAssignment,setTeacherAssignmentActive} from './teacher-assignment-management.mjs';
import {validateSchoolId,schoolRouteHint} from './school-paths.mjs';
export function mountSchoolAdmin({root=document,connection=null,schoolHint=null,expectedUid=null,expectedRole=null,isCurrent=()=>true}={}){
let disposed=false,unsubscribe=null;
const active=()=>!disposed&&isCurrent();
const requestedSchool=schoolRouteHint(location.search);
const $=id=>root.getElementById(id);const status=msg=>{if(active())$('message').textContent=msg};let auth,authSdk,db,api,actor=null,schoolId=null,sessionEpoch=0,busy=false,loggingIn=false,signingOut=false,memberCursor=null,memberHasMore=false,memberLoading=false,memberRequest=0,memberRefreshPending=false,foundMember=null,lookupRequest=0,snapshotBusy=false;
let financeSelection=null,financeEpoch=0;
function clearFinanceRole(){financeEpoch++;financeSelection=null;$('financeRolePanel').open=false;$('financeRolePerson').textContent='सदस्य छान्नुहोस्।';$('financeRoleChoice').replaceChildren();$('financeRoleChoice').disabled=true;$('saveFinanceRole').disabled=true;$('financeRoleStatus').textContent='';}
function clearMemberAccount(){clearFinanceRole();for(const id of ['newMemberEmail','newMemberPassword','memberUid'])$(id).value='';$('memberAccountStatus').textContent='';$('newMemberAccount').open=false;clearTeacherBatch();}
function requireCurrentAdmin(){if(!active()||!actor||actor.role!=='school_admin'||actor.active!==true||actor.schoolId!==schoolId||auth?.currentUser?.uid!==actor.uid)throw new Error('विद्यालय प्रशासकको सत्र समाप्त भयो। फेरि लगइन गर्नुहोस्।');return {actor,schoolId,epoch:sessionEpoch}}
function assertSameAdmin(session){requireCurrentAdmin();if(session.epoch!==sessionEpoch||session.actor!==actor||session.schoolId!==schoolId)throw new Error('School session changed; retry after sign in')}
$('connect').onclick=async()=>{if(connection||!active())return;try{({auth,authSdk,db,api}=await connectSchoolFirebase());unsubscribe=authSdk.onAuthStateChanged(auth,user=>{if(!active())return;if(actor&&user?.uid!==actor.uid){clearMemberAccount();sessionEpoch++;memberRequest++;memberRefreshPending=false;lookupRequest++;foundMember=null;$('toggleFoundMember').disabled=true;$('memberLookupResult').textContent='';memberCursor=null;memberHasMore=false;$('moreMembers').disabled=true;actor=null;$('schoolArea').hidden=true;$('logout').disabled=true;status('Login परिवर्तन भयो। School Admin फेरि प्रमाणित गर्नुहोस्।')}});$('connect').disabled=true;$('login').disabled=false;if(requestedSchool){$('schoolId').value=validateSchoolId(requestedSchool);if(auth.currentUser)queueMicrotask(()=>$('login').click())}status('V47 मा जडान भयो।')}catch(e){status(neError(e))}};
$('login').onclick=async()=>{if(connection||!active())return;if(busy||loggingIn||signingOut)return;loggingIn=true;clearMemberAccount();$('login').disabled=true;$('logout').disabled=false;actor=null;$('schoolArea').hidden=true;const current=++sessionEpoch;memberRequest++;memberRefreshPending=false;lookupRequest++;foundMember=null;$('toggleFoundMember').disabled=true;$('memberLookupResult').textContent='';memberCursor=null;memberHasMore=false;$('moreMembers').disabled=true;const loginAuth=auth;try{const requestedSchool=validateSchoolId($('schoolId').value.trim());schoolId=requestedSchool;const freshSignIn=!auth.currentUser;const credential=freshSignIn?await authSdk.signInWithEmailAndPassword(auth,$('email').value,$('password').value):{user:auth.currentUser};$('password').value='';const uid=credential.user.uid;const selectedSchool=requestedSchool;if(current!==sessionEpoch){if(loginAuth.currentUser?.uid===uid)await authSdk.signOut(loginAuth);return}const session=await verifySchoolSession({schoolId:selectedSchool,uid,readDocument:async path=>{const snap=await api.getDoc(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null;}});if(current!==sessionEpoch){if(loginAuth.currentUser?.uid===uid)await authSdk.signOut(loginAuth);return}if(loginAuth.currentUser?.uid!==uid||schoolId!==selectedSchool||session.role!=='school_admin')throw new Error('School Admin membership required');actor={role:'school_admin',active:true,schoolId,uid};if(freshSignIn)startVerifiedSchoolActivity();{const activityMember=actor;bindVerifiedModuleActivity(activityMember,()=>actor===activityMember&&auth?.currentUser?.uid===activityMember.uid);}const school=await getSchoolDetails({db,api,actor,schoolId});if(current!==sessionEpoch||loginAuth.currentUser?.uid!==uid){actor=null;if(current!==sessionEpoch&&loginAuth.currentUser?.uid===uid)await authSdk.signOut(loginAuth);return}$('schoolTitle').textContent=school.name+' ('+school.id+')';$('teacherDraftAuditLink').href='./teacher-draft-review.html?schoolId='+encodeURIComponent(schoolId);$('schoolArea').hidden=false;$('logout').disabled=false;await refresh();}catch(e){if(current===sessionEpoch){actor=null;$('schoolArea').hidden=true;try{if(loginAuth?.currentUser)await authSdk.signOut(loginAuth)}catch{}status(neError(e))}}finally{loggingIn=false;$('login').disabled=signingOut;if(current===sessionEpoch&&!actor)$('logout').disabled=true}};
$('logout').onclick=async()=>{if(connection||!active())return;if(signingOut)return;if(busy){status('सदस्यता सुरक्षित गर्ने प्रक्रिया पूरा हुन दिनुहोस्।');return}signingOut=true;clearMemberAccount();sessionEpoch++;memberRequest++;memberRefreshPending=false;lookupRequest++;foundMember=null;$('toggleFoundMember').disabled=true;$('memberLookupResult').textContent='';memberCursor=null;memberHasMore=false;$('moreMembers').disabled=true;$('members').replaceChildren();actor=null;$('schoolArea').hidden=true;$('logout').disabled=true;$('login').disabled=true;try{await authSdk.signOut(auth);status('सफलतापूर्वक लगआउट भयो।')}catch(e){status(neError(e))}finally{signingOut=false;$('login').disabled=false}};
async function refresh(){memberRequest++;memberCursor=null;memberHasMore=false;$('moreMembers').disabled=true;$('members').replaceChildren();if(memberLoading){memberRefreshPending=true;return}await loadMembersPage();}
async function loadMembersPage(){
 if(!actor||memberLoading)return;
 const current=sessionEpoch,request=memberRequest,requestActor=actor,requestSchool=schoolId,cursor=memberCursor;
 memberLoading=true;$('refresh').disabled=true;$('moreMembers').disabled=true;
 try{
  const page=await listSchoolMembersPage({db,api,actor:requestActor,schoolId:requestSchool,cursor});
  if(current!==sessionEpoch||request!==memberRequest||actor!==requestActor||schoolId!==requestSchool||auth.currentUser?.uid!==requestActor.uid)return;
  const currentPage=()=>{if(current!==sessionEpoch||request!==memberRequest||actor!==requestActor||schoolId!==requestSchool||auth.currentUser?.uid!==requestActor.uid)throw Error('Member page changed')};
  let names=new Map(),labelUnavailable=false;
  try{
   currentPage();
   const store=createSchoolStore({db,api:{...api,getDocs:api.getDocsFromServer??api.getDocs},member:requestActor,schoolId:requestSchool,assertSession:currentPage});
   names=verifiedMemberDisplayNames(await readTeacherStaffRoster({store,assertCurrent:currentPage}),requestSchool);
  }catch{labelUnavailable=true;}
  if(current!==sessionEpoch||request!==memberRequest||actor!==requestActor||schoolId!==requestSchool||auth.currentUser?.uid!==requestActor.uid)return;
  const tbody=$('members');clearProtectedRecordReview(root);
  for(const member of page.records){const tr=document.createElement('tr');for(const value of [names.get(member.uid)??'—',member.uid,member.role,member.active?'Yes':'No']){const td=document.createElement('td');td.textContent=String(value);tr.append(td)}if(['teacher','viewer'].includes(member.role)){const td=document.createElement('td');const btn=document.createElement('button');btn.textContent=member.active?'Deactivate':'Activate';btn.onclick=async()=>{if(busy)return;const session=requireCurrentAdmin();if(!confirm((member.active?'Deactivate ':'Activate ')+member.role+' '+member.uid+'?'))return;assertSameAdmin(session);busy=true;btn.disabled=true;$('logout').disabled=true;try{await setSchoolMemberActive({db,api,actor:session.actor,schoolId:session.schoolId,uid:member.uid,active:!member.active,expectedActive:member.active});await refresh()}catch(e){status(neError(e))}finally{busy=false;btn.disabled=false;$('logout').disabled=false}};const remove=document.createElement('button');remove.type='button';remove.className='record-delete-review';remove.textContent='Delete review';remove.onclick=()=>{if(busy)return;try{const session=requireCurrentAdmin();assertSameAdmin(session);showProtectedRecordReview({root,anchor:tbody.closest('table').parentElement,operation:'Delete',recordLabel:(names.get(member.uid)??member.uid)+' · '+member.role,reason:'यो विद्यालयको सदस्यता र सम्बन्धित व्यक्तिगत जिम्मेवारी हटाउने हो। साझा विद्यार्थी नतिजा वा अर्को विद्यालयको खाता हटाइने छैन।',loadImpact:signal=>requestPermanentDeleteReview({auth,schoolId:session.schoolId,kind:'role',targetId:member.uid,signal,assertCurrent:()=>assertSameAdmin(session)}),confirmationText:'DELETE ROLE '+session.schoolId+'/'+member.uid,executeDelete:(review,typedConfirmation,signal)=>requestPermanentDeleteExecution({auth,signal,schoolId:session.schoolId,kind:'role',targetId:member.uid,reviewFingerprint:review.reviewFingerprint,typedConfirmation,assertCurrent:()=>assertSameAdmin(session)})});}catch(e){status(neError(e))}};td.append(btn,remove);tr.append(td)}let financeCell=tr.lastElementChild;if(!['teacher','viewer'].includes(member.role)){financeCell=document.createElement('td');tr.append(financeCell);}const financeBtn=document.createElement('button');financeBtn.type='button';financeBtn.textContent='Finance Role';financeBtn.onclick=()=>void selectFinanceRole(member,names.get(member.uid)??member.uid);financeCell.append(financeBtn);tbody.append(tr)}
  memberCursor=page.nextCursor;memberHasMore=page.hasMore;
  status(tbody.children.length+' सदस्य लोड भए।'+(page.hasMore?' थप सदस्य उपलब्ध छन्।':'')+(labelUnavailable?' Staff नाम उपलब्ध भएन; UID बाट सदस्यता जाँच्नुहोस्।':''));
 }catch(e){if(current===sessionEpoch&&request===memberRequest)status(neError(e))}
 finally{memberLoading=false;$('refresh').disabled=false;$('moreMembers').disabled=!memberHasMore||!actor||current!==sessionEpoch||request!==memberRequest;if(memberRefreshPending){memberRefreshPending=false;if(actor&&auth?.currentUser?.uid===actor.uid)void loadMembersPage();}}
}
$('findMember').onclick=async()=>{
 if(!actor||busy||loggingIn||signingOut)return;
 const session=requireCurrentAdmin(),uid=$('findMemberUid').value.trim(),request=++lookupRequest;
 foundMember=null;$('toggleFoundMember').disabled=true;$('findMember').disabled=true;$('memberLookupResult').textContent='खोजी भइरहेको छ…';
 try{
  const member=await findSchoolMember({db,api,actor:session.actor,schoolId:session.schoolId,uid});
  if(request!==lookupRequest||session.epoch!==sessionEpoch||session.actor!==actor||session.schoolId!==schoolId||auth?.currentUser?.uid!==session.actor.uid)return;
  foundMember=member;
  $('memberLookupResult').textContent=member?member.uid+' · '+member.role+' · '+(member.active?'Active':'Inactive'):'यस UID को सदस्य भेटिएन।';
  $('toggleFoundMember').disabled=!member||!['teacher','viewer'].includes(member.role);
  if(member)$('toggleFoundMember').textContent=member.active?'Deactivate found member':'Activate found member';
 }catch(e){if(request===lookupRequest&&session.epoch===sessionEpoch&&session.actor===actor)$('memberLookupResult').textContent='खोजी असफल: '+neError(e)}
 finally{if(request===lookupRequest)$('findMember').disabled=false}
};
$('toggleFoundMember').onclick=async()=>{
 if(busy||loggingIn||signingOut||!foundMember)return;
 const session=requireCurrentAdmin(),member=foundMember,request=lookupRequest;
 if(!['teacher','viewer'].includes(member.role)||$('findMemberUid').value.trim()!==member.uid)return;
 busy=true;$('toggleFoundMember').disabled=true;$('findMember').disabled=true;$('logout').disabled=true;
 try{
  const latest=await findSchoolMember({db,api,actor:session.actor,schoolId:session.schoolId,uid:member.uid});
  assertSameAdmin(session);
  if(request!==lookupRequest||foundMember!==member||$('findMemberUid').value.trim()!==member.uid)throw new Error('Member selection changed; search again');
  if(!latest||latest.role!==member.role||latest.active!==member.active)throw new Error('Member status changed; search again');
  if(!confirm((member.active?'Deactivate ':'Activate ')+member.role+' '+member.uid+'?'))return;
  assertSameAdmin(session);
  await setSchoolMemberActive({db,api,actor:session.actor,schoolId:session.schoolId,uid:member.uid,active:!member.active,expectedActive:member.active});
  assertSameAdmin(session);
  foundMember=null;lookupRequest++;$('memberLookupResult').textContent='सदस्यको अवस्था परिवर्तन भयो। पुनः खोजेर पुष्टि गर्नुहोस्।';
  await refresh();
 }catch(e){if(session.epoch===sessionEpoch&&session.actor===actor)$('memberLookupResult').textContent='परिवर्तन असफल: '+neError(e)}
 finally{busy=false;$('findMember').disabled=false;$('logout').disabled=false;$('toggleFoundMember').disabled=true}
};
async function selectFinanceRole(member,name){
 if(busy||loggingIn||signingOut||!actor)return;
 clearFinanceRole();const session=requireCurrentAdmin(),x=financeEpoch;const panel=$('financeRolePanel');panel.open=true;$('financeRolePerson').textContent=name+' · '+member.role;$('financeRoleStatus').textContent='अनुमति जाँच हुँदैछ…';
 const current=()=>{assertSameAdmin(session);if(x!==financeEpoch)throw Error('Selection changed');};
 const verify=async()=>{current();if(!await enforceSchoolIdle(auth,authSdk))throw Error('Session expired');const fresh=await verifySchoolSession({schoolId:session.schoolId,uid:session.actor.uid,readDocument:async p=>{const snap=await api.getDocFromServer(api.doc(db,...p.split('/')));return snap.exists()?snap.data():null;}});current();return fresh.role==='school_admin';};
 try{const manager=createFinanceRoleManager({db,api,schoolId:session.schoolId,adminUid:session.actor.uid,currentUid:()=>auth?.currentUser?.uid,verify});const state=await manager.read(member.uid);current();financeSelection={manager,uid:member.uid,state,session,x};const select=$('financeRoleChoice');const labels={accountant:'Accountant — लेखापाल',approver:'Approver — स्वीकृतकर्ता',auditor:'Auditor — लेखापरीक्षक',none:'None — जिम्मेवारी हटाउने'};for(const value of financeRoleChoices(state.member)){const o=document.createElement('option');o.value=value;o.textContent=labels[value];select.append(o);}select.value=state.grant?.active&&financeRoleChoices(state.member).includes(state.grant.role)?state.grant.role:'none';select.disabled=false;$('saveFinanceRole').disabled=false;$('financeRoleStatus').textContent='जिम्मेवारी छान्नुहोस्। शैक्षिक भूमिका परिवर्तन हुँदैन।';panel.scrollIntoView({block:'nearest'});}catch{if(x===financeEpoch)$('financeRoleStatus').textContent='वित्तीय सुविधा सक्रिय छैन वा अनुमति पुष्टि भएन।';}
}
$('saveFinanceRole').onclick=async()=>{const selected=financeSelection;if(!selected||busy||signingOut)return;const role=$('financeRoleChoice').value;if(!financeRoleChoices(selected.state.member).includes(role))return;if(!confirm('छानिएको वित्तीय जिम्मेवारी सुरक्षित गर्ने हो? पहिलेको मस्यौदा हेर्ने अधिकार परिवर्तन हुन सक्छ।'))return;assertSameAdmin(selected.session);busy=true;$('saveFinanceRole').disabled=true;$('financeRoleChoice').disabled=true;$('logout').disabled=true;try{const result=await selected.manager.save(selected.uid,role,selected.state);if(financeSelection!==selected||financeEpoch!==selected.x)return;selected.state=result;$('financeRoleStatus').textContent='जिम्मेवारी सुरक्षित भयो। वास्तविक तलब स्वीकृति वा भुक्तानी होइन।';$('financeRoleChoice').disabled=false;$('saveFinanceRole').disabled=false;}catch{if(financeSelection===selected){financeSelection=null;$('financeRoleStatus').textContent='परिवर्तन पुष्टि भएन। सदस्य सूचीबाट पुनः छानी वास्तविक अवस्था जाँच्नुहोस्।';}}finally{busy=false;if(actor)$('logout').disabled=false;}};
$('refresh').onclick=refresh;
$('moreMembers').onclick=()=>{if(memberHasMore)void loadMembersPage()};
$('createMemberAccount').onclick=async()=>{
 if(busy||loggingIn||signingOut||!actor)return;
 const session=requireCurrentAdmin(),email=$('newMemberEmail').value.trim(),password=$('newMemberPassword').value,role=$('role').value;
 $('newMemberPassword').value='';
 const current=()=>session.epoch===sessionEpoch&&session.actor===actor&&session.schoolId===schoolId&&auth?.currentUser?.uid===session.actor.uid;
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254||password.length<12||password.length>128||!['teacher','viewer'].includes(role)){$('memberAccountStatus').textContent='मान्य इमेल, भूमिका र १२–१२८ अक्षरको अस्थायी पासवर्ड राख्नुहोस्।';return}
 if(!confirm(email+' का लागि नयाँ '+role+' खाता बनाउने हो? खाता बनाउँदैमा विद्यालयको अनुमति प्राप्त हुँदैन।')||!current())return;
 // Never leave a previously provisioned UID selected when a new request fails.
 $('memberUid').value='';
 busy=true;for(const id of ['createMemberAccount','add','role','logout','login'])$(id).disabled=true;
 $('memberAccountStatus').textContent='खाता बनाइँदैछ…';
 const check=()=>assertSameAdmin(session);
 const verifyPrivilege=async()=>{
  if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login expired');
  check();
  const membership=await verifySchoolSession({schoolId:session.schoolId,uid:session.actor.uid,readDocument:async path=>{
   check();const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));check();return snap.exists()?snap.data():null;
  }});
  check();if(membership.role!=='school_admin')throw Error('School Admin permission required');
 };
 try{
  const appSdk=await import('https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js');
  const result=await createIsolatedSchoolMemberAccount({appSdk,authSdk,config:V47_FIREBASE_CONFIG,actor:session.actor,schoolId:session.schoolId,role,email,password,assertCurrent:check,verifyPrivilege});
  if(!current())return;
  $('memberUid').value=result.uid;
  $('memberAccountStatus').textContent='नयाँ खाता बन्यो र UID भरियो। Add member थिचेर निष्क्रिय सदस्यता बनाउनुहोस्।';
 }catch(e){if(current())$('memberAccountStatus').textContent=e?.code==='auth/email-already-in-use'?'यो इमेल पहिल्यै दर्ता छ। पहिलेको खाताको अधिकृत UID प्रयोग गर्नुहोस्।':'खाता बनेको पुष्टि भएन। '+neError(e)+' पुनः प्रयास गर्नुअघि Firebase Authentication जाँच्नुहोस्। खाता बनिसकेको हुन सक्छ।'}
 finally{busy=false;for(const id of ['createMemberAccount','add','role','login'])$(id).disabled=false;if(current())$('logout').disabled=false}
};
$('add').onclick=async()=>{if(busy)return;try{const session=requireCurrentAdmin();const uid=$('memberUid').value.trim(),role=$('role').value;if(!confirm(schoolId+' विद्यालयमा '+uid+' लाई '+role+' को निष्क्रिय सदस्यता दिने हो?'))return;assertSameAdmin(session);busy=true;$('add').disabled=true;$('logout').disabled=true;$('login').disabled=true;try{await addSchoolMember({db,api,actor:session.actor,schoolId:session.schoolId,uid,role});$('memberUid').value='';await refresh();status('सदस्यता निष्क्रिय अवस्थामा सिर्जना भयो। अधिकृत प्रशासकले Firebase खाता प्रमाणित गरेपछि मात्र सक्रिय गर्नुहोस्।')}finally{busy=false;$('add').disabled=false;$('logout').disabled=false;$('login').disabled=false}}catch(e){status(neError(e))}};

async function assignmentAction(kind){
 if(busy||!actor)return;
 const session=requireCurrentAdmin();
 const uid=$('assignmentUid').value.trim(),classId=$('assignmentClass').value,subjectId=$('assignmentSubject').value.trim();
 if(!confirm(kind+' teacher '+uid+' for class '+classId+' / subject '+subjectId+'?'))return;
 assertSameAdmin(session);busy=true;
 for(const id of ['assignTeacher','activateAssignment','deactivateAssignment','logout'])$(id).disabled=true;
 try{
  if(kind==='Create')await createTeacherAssignment({db,api,actor:session.actor,schoolId:session.schoolId,uid,classId,subjectId});
  else await setTeacherAssignmentActive({db,api,actor:session.actor,schoolId:session.schoolId,uid,classId,subjectId,active:kind==='Activate'});
  status('Teacher assignment '+kind.toLowerCase()+' successful');
 }catch(e){status('शिक्षक जिम्मेवारी तोक्न सकिएन: '+neError(e))}
 finally{busy=false;for(const id of ['assignTeacher','activateAssignment','deactivateAssignment','logout'])$(id).disabled=false;}
}
$('assignTeacher').onclick=()=>assignmentAction('Create');
$('activateAssignment').onclick=()=>assignmentAction('Activate');
$('deactivateAssignment').onclick=()=>assignmentAction('Deactivate');


// Read-only Excel audit, NOT an atomic or restorable Firestore database backup.
$('exportSchoolSnapshot').onclick=async()=>{
 if(snapshotBusy||busy||loggingIn||signingOut||!actor)return;
 const session=requireCurrentAdmin();
 if(!window.confirm('सम्बन्धित विद्यालयका विद्यार्थी, Staff, अंक, सेटिङ तथा सदस्यको गोप्य विवरण सहितको Excel Audit बनाउने हो? फाइल सुरक्षित राख्नुहोस्। यो Firestore Database Backup होइन।'))return;
 snapshotBusy=true;busy=true;$('exportSchoolSnapshot').disabled=true;$('logout').disabled=true;
 const check=()=>assertSameAdmin(session);
 const readDocument=async path=>{
  check();
  const snap=await api.getDoc(api.doc(db,...path.split('/')));
  check();
  return snap.exists()?snap.data():null;
 };
 try{
  if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login समय समाप्त भयो');
  check();
  const before=await verifySchoolSession({schoolId:session.schoolId,uid:session.actor.uid,readDocument});
  check();
  if(before.role!=='school_admin')throw Error('School Admin membership changed');
  const store=createSchoolStore({
   db,api,member:session.actor,schoolId:session.schoolId,assertSession:check
  });
  const result=await collectSchoolAuditExcel({
   store,actor:session.actor,schoolId:session.schoolId,assertSession:check,
   onProgress:({collection,count,total})=>{
    check();$('snapshotStatus').textContent=collection+': '+count+' records. Total '+total+'; verifying complete pages…';
   }
  });
  check();
  const after=await verifySchoolSession({schoolId:session.schoolId,uid:session.actor.uid,readDocument});
  check();
  if(after.role!==before.role)throw Error('School Admin role changed');
  if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login समय समाप्त भयो');
  check();
  const url=URL.createObjectURL(result.blob),anchor=document.createElement('a');
  try{
   anchor.href=url;anchor.download=result.filename;document.body.append(anchor);anchor.click();
  }finally{anchor.remove();URL.revokeObjectURL(url)}
  $('snapshotStatus').textContent=result.recordCount+' विद्यालय अभिलेख '+result.filename+
   ' मा Audit गरिएको छ। संवेदनशील Field '+result.redactedFields+
   ' ठाउँमा REDACTED छ। यो पूर्ण Firestore Backup होइन; Restore सुविधा उपलब्ध छैन।';
 }catch(e){
  try{check();$('snapshotStatus').textContent='Excel Audit रोकियो: '+neError(e)+'। अपूर्ण फाइल निकालिएको छैन।';}
  catch{}
 }finally{
  snapshotBusy=false;busy=false;
  if(actor===session.actor&&sessionEpoch===session.epoch){
   $('exportSchoolSnapshot').disabled=false;$('logout').disabled=false;
  }
 }
};


let teacherBatchEpoch=0,teacherBatchRows=null,teacherBatchSession=null,teacherBatchMatches=null;
function clearTeacherBatch(){
 teacherBatchEpoch++;teacherBatchRows=null;teacherBatchSession=null;teacherBatchMatches=null;
 if(!$('teacherBatchFile'))return;
 $('teacherBatchFile').value='';$('teacherBatchRows').replaceChildren();
 $('teacherBatchStatus').textContent='';$('teacherBatchCreate').disabled=true;
 $('teacherBatchPreview').disabled=false;$('teacherBatchFile').disabled=false;
}
function renderTeacherBatchRow(row){
 const tr=document.createElement('tr');
 for(const value of [row.row,row.name,row.email,row.uid??'',row.staffStatus==='matched'?'Staff matched':row.staffStatus==='conflict'?'Staff conflict':row.staffStatus==='unmatched'?'No Staff match':'',row.status==='inactive'?'निष्क्रिय सदस्यता बन्यो':row.status==='check'?'खाता र सदस्यता जाँच्नुहोस्':'तयार']){
  const td=document.createElement('td');td.textContent=String(value);tr.append(td);
 }
 return tr;
}
if($('teacherBatchFile')){
 $('teacherBatchFile').onchange=()=>{
  teacherBatchEpoch++;teacherBatchRows=null;teacherBatchSession=null;teacherBatchMatches=null;
  $('teacherBatchRows').replaceChildren();$('teacherBatchStatus').textContent='';
  $('teacherBatchCreate').disabled=true;$('teacherBatchPreview').disabled=false;
 };
 $('teacherBatchSample').onclick=()=>{
  if(!actor||busy||loggingIn||signingOut)return;
  try{
   requireCurrentAdmin();
   const blob=excelWorkbook(TEACHER_ACCOUNT_HEADERS,[['','','']],{sheetName:'Teacher_Accounts'});
   const url=URL.createObjectURL(blob),a=document.createElement('a');
   try{a.href=url;a.download='smss-v47-teacher-accounts.xlsx';document.body.append(a);a.click()}
   finally{a.remove();URL.revokeObjectURL(url)}
  }catch{$('teacherBatchStatus').textContent='Excel नमुना तयार भएन।'}
 };
 $('teacherBatchPreview').onclick=async()=>{
  if(!actor||busy||loggingIn||signingOut)return;
  const file=$('teacherBatchFile').files?.[0],attempt=++teacherBatchEpoch;
  teacherBatchRows=null;teacherBatchSession=null;teacherBatchMatches=null;$('teacherBatchCreate').disabled=true;
  $('teacherBatchRows').replaceChildren();$('teacherBatchPreview').disabled=true;
  const session=requireCurrentAdmin();
  const check=()=>{assertSameAdmin(session);if(attempt!==teacherBatchEpoch)throw Error('Excel परिवर्तन भयो।')};
  try{
   if(!file||!file.name.toLowerCase().endsWith('.xlsx'))throw Error('मान्य .xlsx फाइल छान्नुहोस्।');
   if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login समय समाप्त भयो।');
   check();
   const rows=validateTeacherAccountRows(await readV47StudentXlsx(file,{columns:3,maxDataRows:MAX_TEACHER_ACCOUNTS}));
   check();
   const verifyRead=async path=>{check();const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));check();return snap.exists()?snap.data():null;};
   const verified=await verifySchoolSession({schoolId:session.schoolId,uid:session.actor.uid,readDocument:verifyRead});
   if(verified.role!=='school_admin')throw Error('School Admin required');
   const store=createSchoolStore({db,api:{...api,getDocs:api.getDocsFromServer},member:session.actor,schoolId:session.schoolId,assertSession:check});
   const roster=await readTeacherStaffRoster({store,assertCurrent:check});
   const matches=matchTeacherStaff(rows,roster,session.schoolId);
   check();teacherBatchRows=rows;teacherBatchSession=session;teacherBatchMatches=matches;
   for(let i=0;i<rows.length;i++)$('teacherBatchRows').append(renderTeacherBatchRow({row:rows[i].row,name:rows[i].name,email:rows[i].email,staffStatus:matches[i].status}));
   const conflicts=matches.filter(m=>m.status==='conflict').length,matched=matches.filter(m=>m.status==='matched').length;
   $('teacherBatchStatus').textContent=rows.length+' शिक्षकको विवरण तयार भयो। '+matched+' Staff मिले; '+conflicts+' विवादित; '+(rows.length-matched-conflicts)+' Staff भेटिएनन्। कुनै खाता बनेको छैन।';
   $('teacherBatchCreate').disabled=conflicts>0;
  }catch(e){if(attempt===teacherBatchEpoch)$('teacherBatchStatus').textContent='Excel पूर्वावलोकन असफल। शीर्षक, फाइल, इमेल र पासवर्ड जाँच्नुहोस्। '+(e?.message?.startsWith('पङ्क्ति ')?e.message:'')}
  finally{if(attempt===teacherBatchEpoch){$('teacherBatchFile').value='';$('teacherBatchPreview').disabled=false}}
 };
 $('teacherBatchCreate').onclick=async()=>{
  if(!actor||busy||loggingIn||signingOut||!teacherBatchRows||!teacherBatchSession||!teacherBatchMatches||teacherBatchMatches.some(m=>m.status==='conflict'))return;
  const session=teacherBatchSession,rows=teacherBatchRows,matches=teacherBatchMatches,attempt=teacherBatchEpoch;
  const check=()=>{assertSameAdmin(session);if(attempt!==teacherBatchEpoch)throw Error('Excel परिवर्तन भयो।')};
  try{check()}catch{clearTeacherBatch();return}
  if(!confirm(session.schoolId+' विद्यालयका '+rows.length+' शिक्षकको नयाँ खाता र निष्क्रिय सदस्यता बनाउने हो? मिलेका Staff मा Email र UID जोडिन्छ; नमिलेका Staff मा कुनै परिवर्तन हुँदैन। पहिलेदेखिको खातालाई परिवर्तन गरिँदैन।'))return;
  teacherBatchRows=null;teacherBatchSession=null;teacherBatchMatches=null;busy=true;
  const controls=['teacherBatchCreate','teacherBatchPreview','teacherBatchFile','teacherBatchSample','createMemberAccount','add','role','login','logout'];
  for(const id of controls)$(id).disabled=true;
  $('memberUid').value='';$('newMemberPassword').value='';
  $('teacherBatchRows').replaceChildren();
  $('teacherBatchStatus').textContent='शिक्षक खाता सिर्जना हुँदैछ…';
  const verifyPrivilege=async()=>{
   if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login expired');
   check();
   const membership=await verifySchoolSession({schoolId:session.schoolId,uid:session.actor.uid,readDocument:async path=>{
    check();const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));check();return snap.exists()?snap.data():null;
   }});
   check();if(membership.role!=='school_admin')throw Error('School Admin permission required');
  };
  try{
   const appSdk=await import('https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js');
   check();
   await verifyPrivilege();
   const store=createSchoolStore({db,api:{...api,getDocs:api.getDocsFromServer},member:session.actor,schoolId:session.schoolId,assertSession:check});
   const latest=matchTeacherStaff(rows,await readTeacherStaffRoster({store,assertCurrent:check}),session.schoolId);
   if(JSON.stringify(latest)!==JSON.stringify(matches))throw Error('Staff सूची परिवर्तन भयो।');
   let index=0;
   const result=await provisionTeacherAccountBatch({rows,actor:session.actor,schoolId:session.schoolId,assertCurrent:check,verifyPrivilege,
    createAccount:({email,password,role})=>createIsolatedSchoolMemberAccount({appSdk,authSdk,config:V47_FIREBASE_CONFIG,actor:session.actor,schoolId:session.schoolId,role,email,password,assertCurrent:check,verifyPrivilege}),
    addMember:({uid,role})=>{
     const match=matches[index];
     if(match.status==='matched')return addLinkedTeacherMember({db,api,actor:session.actor,schoolId:session.schoolId,uid,match,assertCurrent:check});
     return addSchoolMember({db,api,actor:session.actor,schoolId:session.schoolId,uid,role});
    },
    onResult:row=>{check();$('teacherBatchRows').append(renderTeacherBatchRow({...row,staffStatus:matches[index++].status}))}
   });
   check();
   $('teacherBatchStatus').textContent=result.created+' निष्क्रिय सदस्यता बन्यो। '+(result.stopped?'प्रक्रिया रोकियो। '+result.remaining+' पङ्क्ति बाँकी छन्। पुनः प्रयास गर्नुअघि Firebase खाता र सदस्यता जाँच्नुहोस्।':'सदस्यता प्रमाणित गरेर अलग्गै सक्रिय गर्नुहोस्।');
   await refresh();
  }catch{
   if(attempt===teacherBatchEpoch&&actor===session.actor)$('teacherBatchStatus').textContent='प्रक्रिया रोकियो। केही खाता बनिसकेको हुन सक्छ; पुनः प्रयास गर्नुअघि Firebase Authentication र सदस्यता जाँच्नुहोस्।';
  }finally{
   busy=false;
   for(const id of controls)$(id).disabled=false;
   $('teacherBatchCreate').disabled=true;
   $('logout').disabled=!actor;
  }
 };
}

async function initializeNative(){
 const current=++sessionEpoch;
 try{
  if(!active()||expectedRole!=='school_admin')throw Error('School Admin required');
  ({auth,authSdk,db}=connection);
  api={...connection.api,getDoc:connection.api.getDocFromServer,getDocs:connection.api.getDocsFromServer};
  schoolId=validateSchoolId(schoolHint);
  const check=()=>{if(!active()||current!==sessionEpoch||auth.currentUser?.uid!==expectedUid)throw Error('School session changed')};
  if(!expectedUid||!await enforceSchoolIdle(auth,authSdk))throw Error('Login required');check();
  unsubscribe=authSdk.onAuthStateChanged(auth,user=>{
   if(!active()||user?.uid===expectedUid)return;
   invalidate();status('Login परिवर्तन भयो। Dashboard बाट पुनः खोल्नुहोस्।');
  });
  const session=await verifySchoolSession({schoolId,uid:expectedUid,readDocument:async path=>{check();const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));check();return snap.exists()?snap.data():null}});
  check();if(session.role!=='school_admin'||session.role!==expectedRole)throw Error('School Admin required');
  actor={role:'school_admin',active:true,schoolId,uid:expectedUid};
  const school=await getSchoolDetails({db,api,actor,schoolId});check();
  const activityMember=actor;bindVerifiedModuleActivity(activityMember,()=>active()&&actor===activityMember&&auth.currentUser?.uid===expectedUid);
  $('schoolId').value=schoolId;$('schoolTitle').textContent=school.name+' ('+school.id+')';
  $('teacherDraftAuditLink').href='./teacher-draft-review.html?schoolId='+encodeURIComponent(schoolId);
  $('schoolArea').hidden=false;await refresh();
 }catch(e){if(active()&&current===sessionEpoch){invalidate();status('विद्यालयको Admin अनुमति पुष्टि भएन: '+neError(e))}}
}
function invalidate(){
 clearMemberAccount();sessionEpoch++;memberRequest++;lookupRequest++;memberRefreshPending=false;foundMember=null;actor=null;memberCursor=null;memberHasMore=false;
 $('schoolArea').hidden=true;$('members').replaceChildren();$('memberLookupResult').textContent='';$('toggleFoundMember').disabled=true;$('moreMembers').disabled=true;
 for(const id of ['password','email','findMemberUid','assignmentUid','assignmentSubject'])$(id).value='';
}
if(connection)void initializeNative();
else if(requestedSchool)queueMicrotask(()=>$('connect').click());
const dispose=()=>{if(disposed)return;disposed=true;unsubscribe?.();invalidate()};
dispose.mayLeave=()=>{if(busy){status('सुरक्षित गर्ने प्रक्रिया पूरा भएपछि मात्र अर्को मेनु खोल्नुहोस्।');return false}return true};
return dispose;
}
if(location.pathname.endsWith('/school-admin.html'))mountSchoolAdmin();
