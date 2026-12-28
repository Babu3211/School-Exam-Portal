import {requestPermanentDeleteReview,requestPermanentDeleteExecution} from './delete-review-client.mjs';
import {showProtectedRecordReview,clearProtectedRecordReview} from './native-academic-presentation.mjs';
import {createFinanceRoleManager,financeRoleChoices} from './finance-role-management.mjs';
import {matchTeacherStaff,readTeacherStaffRoster,addLinkedTeacherMember,readMemberDisplayNames,memberAccountLabel} from './teacher-staff-link.mjs';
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
import {orderV46SubjectRows} from './v46-subject-order.mjs';
import {setSchoolMemberActive,setSchoolMemberRole} from './member-status-service.mjs';
import {createTeacherAssignment,setTeacherAssignmentActive} from './teacher-assignment-management.mjs';
import {validateSchoolId,schoolRouteHint} from './school-paths.mjs';
export function mountSchoolAdmin({root=document,connection=null,schoolHint=null,expectedUid=null,expectedRole=null,isCurrent=()=>true}={}){
let disposed=false,unsubscribe=null;
const active=()=>!disposed&&isCurrent();
const requestedSchool=schoolRouteHint(location.search);
const $=id=>root.getElementById(id);const status=msg=>{if(active())$('message').textContent=msg};let auth,authSdk,db,api,actor=null,schoolId=null,sessionEpoch=0,busy=false,loggingIn=false,signingOut=false,memberCursor=null,memberHasMore=false,memberLoading=false,memberRequest=0,memberRefreshPending=false,snapshotBusy=false;
let members=[],memberNames=new Map(),linkedAccounts=[],extraAccounts=[],subjectNames=new Map(),subjectRequest=0,dutyRequest=0;
let financeSelection=null,financeEpoch=0;
function clearFinanceRole(){financeEpoch++;financeSelection=null;$('financeRolePanel').open=false;$('financeRolePanel').hidden=true;$('financeRolePerson').textContent='सदस्य छान्नुहोस्।';$('financeRoleChoice').replaceChildren();$('financeRoleChoice').disabled=true;$('saveFinanceRole').disabled=true;$('financeRoleStatus').textContent='';}
function clearMemberAccount(){clearFinanceRole();for(const id of ['newMemberEmail','newMemberPassword','memberUid'])$(id).value='';$('memberAccountStatus').textContent='';$('newMemberAccount').open=false;clearTeacherBatch();}
function requireCurrentAdmin(){if(!active()||!actor||actor.role!=='school_admin'||actor.active!==true||actor.schoolId!==schoolId||auth?.currentUser?.uid!==actor.uid)throw new Error('विद्यालय प्रशासकको सत्र समाप्त भयो। फेरि लगइन गर्नुहोस्।');return {actor,schoolId,epoch:sessionEpoch}}
function assertSameAdmin(session){requireCurrentAdmin();if(session.epoch!==sessionEpoch||session.actor!==actor||session.schoolId!==schoolId)throw new Error('School session changed; retry after sign in')}
$('connect').onclick=async()=>{if(connection||!active())return;try{({auth,authSdk,db,api}=await connectSchoolFirebase());unsubscribe=authSdk.onAuthStateChanged(auth,user=>{if(!active())return;if(actor&&user?.uid!==actor.uid){clearMemberAccount();sessionEpoch++;memberRequest++;memberRefreshPending=false;clearMembers();memberCursor=null;memberHasMore=false;actor=null;$('schoolArea').hidden=true;$('logout').disabled=true;status('Login परिवर्तन भयो। School Admin फेरि प्रमाणित गर्नुहोस्।')}});$('connect').disabled=true;$('login').disabled=false;if(requestedSchool){$('schoolId').value=validateSchoolId(requestedSchool);if(auth.currentUser)queueMicrotask(()=>$('login').click())}status(auth.currentUser?'Loading…':'Login गर्नुहोस्।')}catch(e){status(neError(e))}};
$('login').onclick=async()=>{if(connection||!active())return;if(busy||loggingIn||signingOut)return;loggingIn=true;clearMemberAccount();$('login').disabled=true;$('logout').disabled=false;actor=null;$('schoolArea').hidden=true;const current=++sessionEpoch;memberRequest++;memberRefreshPending=false;clearMembers();memberCursor=null;memberHasMore=false;const loginAuth=auth;try{const requestedSchool=validateSchoolId($('schoolId').value.trim());schoolId=requestedSchool;const freshSignIn=!auth.currentUser;const credential=freshSignIn?await authSdk.signInWithEmailAndPassword(auth,$('email').value,$('password').value):{user:auth.currentUser};$('password').value='';const uid=credential.user.uid;const selectedSchool=requestedSchool;if(current!==sessionEpoch){if(loginAuth.currentUser?.uid===uid)await authSdk.signOut(loginAuth);return}const session=await verifySchoolSession({schoolId:selectedSchool,uid,readDocument:async path=>{const snap=await api.getDoc(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null;}});if(current!==sessionEpoch){if(loginAuth.currentUser?.uid===uid)await authSdk.signOut(loginAuth);return}if(loginAuth.currentUser?.uid!==uid||schoolId!==selectedSchool||session.role!=='school_admin')throw new Error('School Admin membership required');actor={role:'school_admin',active:true,schoolId,uid};if(freshSignIn)startVerifiedSchoolActivity();{const activityMember=actor;bindVerifiedModuleActivity(activityMember,()=>actor===activityMember&&auth?.currentUser?.uid===activityMember.uid);}const school=await getSchoolDetails({db,api,actor,schoolId});if(current!==sessionEpoch||loginAuth.currentUser?.uid!==uid){actor=null;if(current!==sessionEpoch&&loginAuth.currentUser?.uid===uid)await authSdk.signOut(loginAuth);return}$('schoolTitle').textContent=school.name+' ('+school.id+')';$('schoolArea').hidden=false;$('logout').disabled=false;await refresh();}catch(e){if(current===sessionEpoch){actor=null;$('schoolArea').hidden=true;try{if(loginAuth?.currentUser)await authSdk.signOut(loginAuth)}catch{}status(neError(e))}}finally{loggingIn=false;$('login').disabled=signingOut;if(current===sessionEpoch&&!actor)$('logout').disabled=true}};
$('logout').onclick=async()=>{if(connection||!active())return;if(signingOut)return;if(busy){status('सदस्यता सुरक्षित गर्ने प्रक्रिया पूरा हुन दिनुहोस्।');return}signingOut=true;clearMemberAccount();sessionEpoch++;memberRequest++;memberRefreshPending=false;clearMembers();memberCursor=null;memberHasMore=false;actor=null;$('schoolArea').hidden=true;$('logout').disabled=true;$('login').disabled=true;try{await authSdk.signOut(auth);status('सफलतापूर्वक लगआउट भयो।')}catch(e){status(neError(e))}finally{signingOut=false;$('login').disabled=false}};
// One job at a time: every part stays loaded behind its tab.
const PANES={members:'paneMembers',duty:'paneDuty',add:'paneAdd',more:'paneMore'},tabs=[...root.querySelectorAll('.part-tabs [data-pane]')];
function openPane(name){for(const [key,id] of Object.entries(PANES))$(id).hidden=key!==name;for(const tab of tabs)tab.dataset.pane===name?tab.setAttribute('aria-current','page'):tab.removeAttribute('aria-current')}
for(const tab of tabs)tab.onclick=()=>openPane(tab.dataset.pane);
const ROLE_LABELS={school_admin:'विद्यालय प्रशासक',teacher:'शिक्षक',viewer:'हेर्ने मात्र'};
const ROLE_ORDER=['school_admin','teacher','viewer'];
function fillSelect(select,placeholder,rows){
 const previous=select.value,options=[['',placeholder],...rows].map(([value,label])=>{const o=document.createElement('option');o.value=value;o.textContent=label;return o});
 select.replaceChildren(...options);select.value=rows.some(([value])=>value===previous)?previous:'';
}
// Names come only from exact UID links: the Staff record, or the V46 role record of the same account.
const memberLabel=uid=>memberAccountLabel(memberNames,uid,uid===actor?.uid?'तपाईंको खाता':undefined);
function clearMembers(){
 openPane('members'); members=[];memberNames=new Map();linkedAccounts=[];extraAccounts=[];subjectNames=new Map();subjectRequest++;dutyRequest++;
 clearProtectedRecordReview(root);$('members').replaceChildren();$('dutyList').replaceChildren();$('dutyArea').hidden=true;$('assignmentStatus').textContent='';$('assignmentClass').value='';$('manualMemberUid').value='';
 fillSelect($('findMemberUid'),'सबै सदस्य',[]);fillSelect($('assignmentUid'),'शिक्षक छान्नुहोस्',[]);fillSelect($('assignmentSubject'),'पहिले कक्षा छान्नुहोस्',[]);$('assignmentSubject').disabled=true;fillSelect($('memberUid'),'Select Account',[]);
}
function renderAccountChoices(){
 const known=new Set(members.map(m=>m.uid)),rows=new Map();
 for(const [uid,label] of [...linkedAccounts,...extraAccounts])if(!known.has(uid))rows.set(uid,label);
 fillSelect($('memberUid'),rows.size?'Select Account':'थप्न बाँकी खाता छैन',[...rows]);
 // With no account waiting, the only way on is a new one, so its form is already open.
 $('accountPick').hidden=$('addStep').hidden=!rows.size;if(!rows.size)$('newMemberAccount').open=true;
}
function selectAccount(uid,label){extraAccounts.push([uid,label]);renderAccountChoices();$('memberUid').value=uid;return $('memberUid').value===uid}
function renderMemberChoices(){
 const rows=members.map(m=>[m.uid,memberLabel(m.uid)]);
 fillSelect($('findMemberUid'),'सबै सदस्य',rows);
 const teacher=$('assignmentUid').value,teachers=rows.filter((row,i)=>members[i].role==='teacher'&&members[i].active);
 fillSelect($('assignmentUid'),teachers.length?'शिक्षक छान्नुहोस्':'सक्रिय शिक्षक छैन',teachers);
 if($('assignmentUid').value!==teacher)void loadDuties();
 renderAccountChoices();
}
function menuButton(label,action,className=''){const b=document.createElement('button');b.type='button';b.textContent=label;b.className=className;b.onclick=action;return b}
// Your own email goes on a smaller line below the name.
function nameSpan(label){
 const el=document.createElement('span'),own=/^(.+ )(\([^()\s]+@[^()\s]+\))$/.exec(label);el.className='member-name';
 if(own){const mail=document.createElement('small');mail.textContent=own[2];el.append(own[1],mail)}else el.textContent=label;
 return el;
}
// Leads straight to one teacher's classes and subjects.
function openDuties(uid){$('assignmentStatus').textContent='';$('assignmentUid').value=uid;openPane('duty');void loadDuties()}
// Shows one person in the list with the actions already open.
function showMember(uid){
 $('findMemberUid').value='';renderMembers();openPane('members');
 const row=[...$('members').querySelectorAll('.member-row')].find(line=>line.dataset.uid===uid);if(!row)return;
 row.querySelector('.member-menu-button').click();row.scrollIntoView({block:'center'});
}
// One table line per person; "कार्य" opens that person's actions on the line below.
function memberRows(member,index){
 const label=memberLabel(member.uid),row=document.createElement('tr'),cell=(css,...content)=>{const td=document.createElement('td');td.className=css;td.append(...content);row.append(td)};
 const span=(css,text)=>{const el=document.createElement('span');el.className=css;el.textContent=text;return el};
 row.className='member-row';row.dataset.uid=member.uid;row.dataset.active=String(member.active);
 const menuRow=document.createElement('tr'),menuCell=document.createElement('td'),menu=document.createElement('div'),toggle=menuButton('कार्य ▾',()=>{
  const open=menuRow.hidden;
  for(const other of $('members').querySelectorAll('.member-menu-row'))other.hidden=true;
  for(const other of $('members').querySelectorAll('.member-menu-button'))other.setAttribute('aria-expanded','false');
  menuRow.hidden=!open;toggle.setAttribute('aria-expanded',String(open));
 },'member-menu-button');
 toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label',label+' — कार्य');
 cell('num',String(index+1));
 cell('who',nameSpan(label),...(memberNames.has(member.uid)?[]:[span('member-uid','UID: '+member.uid)]));
 cell('role',ROLE_LABELS[member.role]);
 cell('state',span(member.active?'tag on':'tag off',member.active?'सक्रिय':'निष्क्रिय'));
 cell('act',toggle);
 menuRow.className='member-menu-row';menuRow.dataset.for=member.uid;menuRow.hidden=true;menuCell.colSpan=5;menu.className='member-menu';
 if(member.role==='teacher'&&member.active)menu.append(menuButton('Class & Subject',()=>openDuties(member.uid),'first'));
 const managed=['teacher','viewer'].includes(member.role);
 if(managed)menu.append(menuButton(member.active?'निष्क्रिय गर्नुहोस्':'सक्रिय गर्नुहोस्',()=>void toggleMember(member,label),member.active?'':'first'));
 if(managed)menu.append(menuButton(member.role==='viewer'?'Change to Teacher':'Change to View Only',()=>void changeRole(member,label)));
 menu.append(menuButton('वित्तीय जिम्मेवारी',()=>void selectFinanceRole(member,label)));
 if(managed)menu.append(menuButton('हटाउने',()=>reviewMemberDelete(member,label,menu),'danger'));
 menuCell.append(menu);menuRow.append(menuCell);return [row,menuRow];
}
function renderMembers(){
 clearProtectedRecordReview(root);const only=$('findMemberUid').value;
 $('members').replaceChildren(...members.filter(m=>!only||m.uid===only).flatMap(memberRows));
}
async function toggleMember(member,label){
 if(busy||loggingIn||signingOut)return;
 const action=member.active?'निष्क्रिय':'सक्रिय';let session=null;
 try{
  session=requireCurrentAdmin();busy=true;$('logout').disabled=true;
  const latest=await findSchoolMember({db,api,actor:session.actor,schoolId:session.schoolId,uid:member.uid});
  assertSameAdmin(session);
  if(!latest||latest.role!==member.role||latest.active!==member.active){await refresh();status('सदस्यको अवस्था अन्यत्रबाट परिवर्तन भइसकेको छ। नयाँ सूची जाँच्नुहोस्।');return}
  if(!confirm(label+' ('+ROLE_LABELS[member.role]+') लाई '+action+' गर्ने हो?'))return;
  assertSameAdmin(session);
  await setSchoolMemberActive({db,api,actor:session.actor,schoolId:session.schoolId,uid:member.uid,active:!member.active,expectedActive:member.active});
  assertSameAdmin(session);
  if(await refresh())status(label+' लाई '+action+' गरियो।');
 }catch(e){if(!session||session.epoch===sessionEpoch)status(neError(e))}
 finally{busy=false;if(actor)$('logout').disabled=false}
}
// Teacher <-> View Only. The server's Rules allow only these two, and never the Admin's own account.
async function changeRole(member,label){
 if(busy||loggingIn||signingOut)return;
 const role=member.role==='viewer'?'teacher':'viewer',name={teacher:'Teacher',viewer:'View Only'}[role];let session=null;
 try{
  session=requireCurrentAdmin();busy=true;$('logout').disabled=true;
  const latest=await findSchoolMember({db,api,actor:session.actor,schoolId:session.schoolId,uid:member.uid});
  assertSameAdmin(session);
  if(!latest||latest.role!==member.role||latest.active!==member.active){await refresh();status('सदस्यको विवरण अन्यत्रबाट परिवर्तन भइसकेको छ। नयाँ सूची जाँच्नुहोस्।');return}
  if(!confirm(label+' को भूमिका '+name+' बनाउने हो? '+(role==='teacher'?'“Class & Subject” मा दिइएको कक्षा र विषयको मात्र काम गर्न पाउनेछ।':'अब हेर्न मात्र पाउनेछ, अङ्क र हाजिरी राख्न पाउने छैन। पहिले सुरक्षित भएका अङ्क मेटिँदैनन्।')))return;
  assertSameAdmin(session);
  await setSchoolMemberRole({db,api,actor:session.actor,schoolId:session.schoolId,uid:member.uid,role,expectedRole:member.role});
  assertSameAdmin(session);
  if(await refresh()){showMember(member.uid);status(label+' को भूमिका '+name+' भयो।'+(role==='teacher'&&member.active?' अब “Class & Subject” थिचेर कक्षा र विषय दिनुहोस्।':''))}
 }catch(e){if(!session||session.epoch===sessionEpoch)status(neError(e))}
 finally{busy=false;if(actor)$('logout').disabled=false}
}
function reviewMemberDelete(member,label,anchor){
 if(busy)return;
 try{const session=requireCurrentAdmin();assertSameAdmin(session);showProtectedRecordReview({root,anchor,operation:'Delete',recordLabel:label+' · '+ROLE_LABELS[member.role],reason:'यो विद्यालयको सदस्यता र सम्बन्धित व्यक्तिगत जिम्मेवारी हटाउने हो। साझा विद्यार्थी नतिजा वा अर्को विद्यालयको खाता हटाइने छैन।',loadImpact:signal=>requestPermanentDeleteReview({auth,schoolId:session.schoolId,kind:'role',targetId:member.uid,signal,assertCurrent:()=>assertSameAdmin(session)}),confirmationText:'DELETE ROLE '+session.schoolId+'/'+member.uid,executeDelete:(review,typedConfirmation,signal)=>requestPermanentDeleteExecution({auth,signal,schoolId:session.schoolId,kind:'role',targetId:member.uid,reviewFingerprint:review.reviewFingerprint,typedConfirmation,assertCurrent:()=>assertSameAdmin(session)})});}catch(e){status(neError(e))}
}
async function refresh(){memberRequest++;memberCursor=null;memberHasMore=false;if(memberLoading){memberRefreshPending=true;return false}return loadMembersPage();}
// Reads every member page before showing the list; a partial list is never shown.
async function loadMembersPage(){
 if(!actor||memberLoading)return false;
 const current=sessionEpoch,request=memberRequest,requestActor=actor,requestSchool=schoolId;
 const currentPage=()=>{if(current!==sessionEpoch||request!==memberRequest||actor!==requestActor||schoolId!==requestSchool||auth.currentUser?.uid!==requestActor.uid)throw Error('Member page changed')};
 memberLoading=true;$('refresh').disabled=true;
 try{
  const records=[];
  do{
   if(records.length>=2000)throw Error('सदस्य सूचीको सीमा नाघ्यो।');
   const page=await listSchoolMembersPage({db,api,actor:requestActor,schoolId:requestSchool,cursor:memberCursor});
   if(current!==sessionEpoch||request!==memberRequest||actor!==requestActor||schoolId!==requestSchool||auth.currentUser?.uid!==requestActor.uid)return false;
   records.push(...page.records);memberCursor=page.nextCursor;memberHasMore=page.hasMore;
  }while(memberHasMore);
  let names=new Map(),staffNames=new Map(),labelUnavailable=false;
  try{
   currentPage();
   ({names,staffNames}=await readMemberDisplayNames({db,api,actor:requestActor,schoolId:requestSchool,assertCurrent:currentPage}));
  }catch{labelUnavailable=true;}
  if(current!==sessionEpoch||request!==memberRequest||actor!==requestActor||schoolId!==requestSchool||auth.currentUser?.uid!==requestActor.uid)return false;
  if(!names.has(requestActor.uid)&&auth.currentUser.email)names.set(requestActor.uid,'तपाईंको खाता ('+auth.currentUser.email+')');
  memberNames=names;
  members=records.sort((a,b)=>ROLE_ORDER.indexOf(a.role)-ROLE_ORDER.indexOf(b.role)||memberNames.has(b.uid)-memberNames.has(a.uid)||memberLabel(a.uid).localeCompare(memberLabel(b.uid)));
  linkedAccounts=[...staffNames].filter(([uid])=>/^[A-Za-z0-9_-]{6,128}$/.test(uid)).map(([uid])=>[uid,memberLabel(uid)]);
  renderMemberChoices();renderMembers();
  status(members.length+' सदस्य लोड भए।'+(labelUnavailable?' कर्मचारीको नाम उपलब्ध भएन; UID बाट सदस्य जाँच्नुहोस्।':''));
  return true;
 }catch(e){if(current===sessionEpoch&&request===memberRequest)status(neError(e));return false}
 finally{memberLoading=false;$('refresh').disabled=false;if(memberRefreshPending){memberRefreshPending=false;if(actor&&auth?.currentUser?.uid===actor.uid)void loadMembersPage();}}
}
$('findMemberUid').onchange=renderMembers;
async function selectFinanceRole(member,name){
 if(busy||loggingIn||signingOut||!actor)return;
 clearFinanceRole();const session=requireCurrentAdmin(),x=financeEpoch;const panel=$('financeRolePanel');panel.hidden=false;panel.open=true;$('financeRolePerson').textContent=name+' · '+ROLE_LABELS[member.role];panel.scrollIntoView({block:'nearest'});$('financeRoleStatus').textContent='अनुमति जाँच हुँदैछ…';
 const current=()=>{assertSameAdmin(session);if(x!==financeEpoch)throw Error('Selection changed');};
 const verify=async()=>{current();if(!await enforceSchoolIdle(auth,authSdk))throw Error('Session expired');const fresh=await verifySchoolSession({schoolId:session.schoolId,uid:session.actor.uid,readDocument:async p=>{const snap=await api.getDocFromServer(api.doc(db,...p.split('/')));return snap.exists()?snap.data():null;}});current();return fresh.role==='school_admin';};
 try{const manager=createFinanceRoleManager({db,api,schoolId:session.schoolId,adminUid:session.actor.uid,currentUid:()=>auth?.currentUser?.uid,verify});const state=await manager.read(member.uid);current();financeSelection={manager,uid:member.uid,state,session,x};const select=$('financeRoleChoice');const labels={accountant:'Accountant — लेखापाल',approver:'Approver — स्वीकृतकर्ता',auditor:'Auditor — लेखापरीक्षक',none:'None — जिम्मेवारी हटाउने'};for(const value of financeRoleChoices(state.member)){const o=document.createElement('option');o.value=value;o.textContent=labels[value];select.append(o);}select.value=state.grant?.active&&financeRoleChoices(state.member).includes(state.grant.role)?state.grant.role:'none';select.disabled=false;$('saveFinanceRole').disabled=false;$('financeRoleStatus').textContent='जिम्मेवारी छान्नुहोस्। शैक्षिक भूमिका परिवर्तन हुँदैन।';panel.scrollIntoView({block:'nearest'});}catch{if(x===financeEpoch)$('financeRoleStatus').textContent='वित्तीय सुविधा सक्रिय छैन वा अनुमति पुष्टि भएन।';}
}
$('saveFinanceRole').onclick=async()=>{const selected=financeSelection;if(!selected||busy||signingOut)return;const role=$('financeRoleChoice').value;if(!financeRoleChoices(selected.state.member).includes(role))return;if(!confirm('छानिएको वित्तीय जिम्मेवारी सुरक्षित गर्ने हो? पहिलेको मस्यौदा हेर्ने अधिकार परिवर्तन हुन सक्छ।'))return;assertSameAdmin(selected.session);busy=true;$('saveFinanceRole').disabled=true;$('financeRoleChoice').disabled=true;$('logout').disabled=true;try{const result=await selected.manager.save(selected.uid,role,selected.state);if(financeSelection!==selected||financeEpoch!==selected.x)return;selected.state=result;$('financeRoleStatus').textContent='जिम्मेवारी सुरक्षित भयो। वास्तविक तलब स्वीकृति वा भुक्तानी होइन।';$('financeRoleChoice').disabled=false;$('saveFinanceRole').disabled=false;}catch{if(financeSelection===selected){financeSelection=null;$('financeRoleStatus').textContent='परिवर्तन पुष्टि भएन। सदस्य सूचीबाट पुनः छानी वास्तविक अवस्था जाँच्नुहोस्।';}}finally{busy=false;if(actor)$('logout').disabled=false;}};
$('refresh').onclick=()=>void refresh();
// Admin helps a user who forgot the password: Firebase emails a reset link to that user only.
let memberResetLast=0;
$('sendMemberReset').onclick=async()=>{
 if(busy||loggingIn||signingOut||!actor)return;
 const out=$('memberResetStatus'),email=$('resetMemberEmail').value.trim();
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254){out.textContent='मान्य Email लेख्नुहोस्।';return}
 if(Date.now()-memberResetLast<30000){out.textContent='केही समयपछि फेरि प्रयास गर्नुहोस्।';return}
 if(!confirm(email+' मा Password Reset Link पठाउने हो?'))return;
 memberResetLast=Date.now();$('sendMemberReset').disabled=true;out.textContent='पठाउँदै…';
 try{requireCurrentAdmin();await authSdk.sendPasswordResetEmail(auth,email);out.textContent='✅ '+email+' मा Reset Link पठाइयो (यदि यो Email दर्ता छ भने)। Inbox वा Spam हेर्न भन्नुहोस्।';$('resetMemberEmail').value=''}
 catch(e){out.textContent=e?.code==='auth/invalid-email'?'Email मिलेन।':e?.code==='auth/too-many-requests'?'धेरै प्रयास भयो, केही समयपछि गर्नुहोस्।':'पठाउन सकिएन: '+(e?.message||e)}
 finally{$('sendMemberReset').disabled=false}
};
$('createMemberAccount').onclick=async()=>{
 if(busy||loggingIn||signingOut||!actor)return;
 const session=requireCurrentAdmin(),email=$('newMemberEmail').value.trim(),password=$('newMemberPassword').value,role=$('role').value;
 $('newMemberPassword').value='';
 const current=()=>session.epoch===sessionEpoch&&session.actor===actor&&session.schoolId===schoolId&&auth?.currentUser?.uid===session.actor.uid;
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254||password.length<12||password.length>128||!['teacher','viewer'].includes(role)){$('memberAccountStatus').textContent='मान्य इमेल, भूमिका र १२–१२८ अक्षरको अस्थायी पासवर्ड राख्नुहोस्।';return}
 if(!confirm(email+' का लागि नयाँ '+ROLE_LABELS[role]+' खाता बनाउने हो? खाता बनाउँदैमा विद्यालयको अनुमति प्राप्त हुँदैन।')||!current())return;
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
  selectAccount(result.uid,email+' (नयाँ खाता)');
  $('memberAccountStatus').textContent='नयाँ खाता बन्यो र छानियो। अब तलको “Add Member” थिच्नुहोस्।';
 }catch(e){if(current())$('memberAccountStatus').textContent=e?.code==='auth/email-already-in-use'?'यो इमेल पहिल्यै दर्ता छ। खाता सूचीमा नाम छान्नुहोस्। सूचीमा नभए “More” को “Add by Account ID” मा उक्त खाताको ID राख्नुहोस्।':'खाता बनेको पुष्टि भएन। '+neError(e)+' पुनः प्रयास गर्नुअघि खाता सूची जाँच्नुहोस्। खाता बनिसकेको हुन सक्छ।'}
 finally{busy=false;for(const id of ['createMemberAccount','add','role','login'])$(id).disabled=false;if(current())$('logout').disabled=false}
};
$('add').onclick=async()=>{if(busy)return;try{const session=requireCurrentAdmin();const uid=$('memberUid').value,role=$('role').value;if(!uid){status('पहिले खाता छान्नुहोस्।');return}const label=$('memberUid').selectedOptions[0].textContent;if(!confirm(label+' लाई '+ROLE_LABELS[role]+' को रूपमा थप्ने हो? सदस्यता सुरुमा निष्क्रिय हुन्छ।'))return;assertSameAdmin(session);busy=true;$('add').disabled=true;$('logout').disabled=true;$('login').disabled=true;try{await addSchoolMember({db,api,actor:session.actor,schoolId:session.schoolId,uid,role});$('memberUid').value='';if(await refresh())showMember(uid);status('सदस्य थपियो (निष्क्रिय)। व्यक्ति सही हो भनी जाँचेर “Activate” थिच्नुहोस्।')}finally{busy=false;$('add').disabled=false;$('logout').disabled=false;$('login').disabled=false}}catch(e){status(neError(e))}};

$('useManualUid').onclick=()=>{
 if(busy||!actor)return;
 const uid=$('manualMemberUid').value.trim();
 if(!/^[A-Za-z0-9_-]{6,128}$/.test(uid)){status('मान्य UID राख्नुहोस्।');return}
 if(!selectAccount(uid,memberNames.get(uid)??'UID: '+uid)){status('यो खाता पहिल्यै सदस्य छ।');return}
 $('manualMemberUid').value='';openPane('add');$('memberUid').scrollIntoView({block:'center'});$('memberUid').focus({preventScroll:true});
};
const validSubject=(data,classId)=>data?.schoolId===schoolId&&(!classId||data.class===classId)&&typeof data.name==='string'&&data.name.trim();
const readDocs=query=>(api.getDocsFromServer??api.getDocs)(query);
const dutyLabel=(classId,subjectId)=>'Class '+classId+' — '+(subjectId==='attendance'?'Daily Attendance':subjectNames.get(subjectId)??subjectId);
$('assignmentClass').onchange=async()=>{
 const request=++subjectRequest,select=$('assignmentSubject'),classId=$('assignmentClass').value;
 select.disabled=true;fillSelect(select,classId?'Loading…':'पहिले कक्षा छान्नुहोस्',[]);
 if(!classId||!actor)return;
 const session=requireCurrentAdmin(),check=()=>{assertSameAdmin(session);if(request!==subjectRequest)throw Error('Class changed')};
 try{
  const snap=await readDocs(api.query(api.collection(db,'schools',session.schoolId,'subjects'),api.where('class','==',classId),api.limit(201)));check();
  if(snap.docs.length>200)throw Error('विषय सूचीको सीमा नाघ्यो।');
  const rows=orderV46SubjectRows(snap.docs.map(d=>({...d.data(),id:d.id})).filter(r=>r.id!=='attendance'&&r.active===true&&validSubject(r,classId)),classId);
  for(const r of rows)subjectNames.set(r.id,r.name.trim());
  fillSelect(select,'विषय छान्नुहोस्',[...rows.map(r=>[r.id,r.name.trim()]),['attendance','Daily Attendance (Class Teacher)']]);select.disabled=false;
 }catch(e){if(request===subjectRequest){fillSelect(select,'विषय लोड भएन',[]);$('assignmentStatus').textContent='विषय सूची खुलेन। कक्षा फेरि छान्नुहोस्। '+neError(e)}}
};
// Active duties of the chosen teacher, so a duty can be seen and ended in one place.
async function loadDuties(){
 const request=++dutyRequest,uid=$('assignmentUid').value;
 $('dutyList').replaceChildren();$('dutyArea').hidden=!uid;if(!uid||!actor)return;
 $('dutyTitle').textContent=memberLabel(uid)+' — Loading…';
 const session=requireCurrentAdmin(),check=()=>{assertSameAdmin(session);if(request!==dutyRequest)throw Error('Teacher changed')};
 try{
  const snap=await readDocs(api.query(api.collection(db,'schools',session.schoolId,'teacher_assignments'),api.where('uid','==',uid),api.limit(301)));check();
  if(snap.docs.length>300)throw Error('जिम्मेवारी सूचीको सीमा नाघ्यो।');
  const duties=snap.docs.map(d=>d.data()).filter(d=>d.schoolId===session.schoolId&&d.uid===uid&&d.active===true);
  const unnamed=[...new Set(duties.map(d=>d.subjectId))].filter(id=>id!=='attendance'&&!subjectNames.has(id));
  const subjects=await Promise.all(unnamed.map(id=>api.getDoc(api.doc(db,'schools',session.schoolId,'subjects',id))));check();
  subjects.forEach((s,i)=>{if(s.exists()&&validSubject(s.data()))subjectNames.set(unnamed[i],s.data().name.trim())});
  duties.sort((a,b)=>a.classId.localeCompare(b.classId,'en',{numeric:true})||dutyLabel(a.classId,a.subjectId).localeCompare(dutyLabel(b.classId,b.subjectId)));
  $('dutyTitle').textContent=memberLabel(uid)+(duties.length?' — Current Classes & Subjects':' — No class or subject yet');
  $('dutyList').replaceChildren(...duties.map(d=>{const li=document.createElement('li'),text=document.createElement('span');text.textContent=dutyLabel(d.classId,d.subjectId);li.dataset.duty=d.classId+':'+d.subjectId;li.append(text,menuButton('Remove',()=>void changeDuty({uid,classId:d.classId,subjectId:d.subjectId,give:false})));return li}));
 }catch(e){if(request===dutyRequest)$('dutyTitle').textContent='हालका जिम्मेवारी लोड भएनन्। '+neError(e)}
}
$('assignmentUid').onchange=()=>{$('assignmentStatus').textContent='';void loadDuties()};
// Rules allow a duty to be created only as inactive, so giving one is a create
// followed by activation. A retry continues from an existing inactive duty.
async function changeDuty({uid,classId,subjectId,give}){
 if(busy||loggingIn||signingOut||!actor)return;
 const say=text=>{if(active())$('assignmentStatus').textContent=text};
 if(!uid||!classId||!subjectId){say('शिक्षक, कक्षा र विषय तीनै छान्नुहोस्।');return}
 const session=requireCurrentAdmin(),what=memberLabel(uid)+' लाई '+dutyLabel(classId,subjectId);
 if(!confirm(give?what+' को जिम्मेवारी दिने हो?':memberLabel(uid)+' को '+dutyLabel(classId,subjectId)+' जिम्मेवारी बन्द गर्ने हो? सुरक्षित अङ्क मेटिँदैन।'))return;
 assertSameAdmin(session);busy=true;
 for(const id of ['assignTeacher','logout'])$(id).disabled=true;
 const duty={db,api,actor:session.actor,schoolId:session.schoolId,uid,classId,subjectId};
 try{
  if(give){
   try{await createTeacherAssignment(duty)}catch(e){if(e?.message!=='Assignment already exists')throw e}
   assertSameAdmin(session);
  }
  await setTeacherAssignmentActive({...duty,active:give});assertSameAdmin(session);
  say(give?what+' को जिम्मेवारी दिइयो।':'जिम्मेवारी बन्द गरियो।');
 }catch(e){if(session.epoch===sessionEpoch)say((give?'जिम्मेवारी दिएको पुष्टि भएन। फेरि “जिम्मेवारी दिनुहोस्” थिच्न मिल्छ। ':'जिम्मेवारी बन्द भएको पुष्टि भएन। ')+neError(e))}
 finally{busy=false;$('assignTeacher').disabled=false;if(actor){$('logout').disabled=false;void loadDuties()}}
}
$('assignTeacher').onclick=()=>void changeDuty({uid:$('assignmentUid').value,classId:$('assignmentClass').value,subjectId:$('assignmentSubject').value,give:true});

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
   $('teacherBatchStatus').textContent=result.created+' निष्क्रिय सदस्यता बन्यो। '+(result.stopped?'प्रक्रिया रोकियो। '+result.remaining+' पङ्क्ति बाँकी छन्। पुनः प्रयास गर्नुअघि खाता र सदस्यता जाँच्नुहोस्।':'सदस्यता प्रमाणित गरेर अलग्गै सक्रिय गर्नुहोस्।');
   await refresh();
  }catch{
   if(attempt===teacherBatchEpoch&&actor===session.actor)$('teacherBatchStatus').textContent='प्रक्रिया रोकियो। केही खाता बनिसकेको हुन सक्छ; पुनः प्रयास गर्नुअघि खाता र सदस्यता जाँच्नुहोस्।';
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
  $('schoolArea').hidden=false;await refresh();
 }catch(e){if(active()&&current===sessionEpoch){invalidate();status('विद्यालयको Admin अनुमति पुष्टि भएन: '+neError(e))}}
}
function invalidate(){
 clearMemberAccount();sessionEpoch++;memberRequest++;memberRefreshPending=false;clearMembers();actor=null;memberCursor=null;memberHasMore=false;
 $('schoolArea').hidden=true;
 for(const id of ['password','email'])$(id).value='';
}
if(connection)void initializeNative();
else if(requestedSchool)queueMicrotask(()=>$('connect').click());
const dispose=()=>{if(disposed)return;disposed=true;unsubscribe?.();invalidate()};
dispose.mayLeave=()=>{if(busy){status('सुरक्षित गर्ने प्रक्रिया पूरा भएपछि मात्र अर्को मेनु खोल्नुहोस्।');return false}return true};
return dispose;
}
if(location.pathname.endsWith('/school-admin.html'))mountSchoolAdmin();
