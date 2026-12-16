import {requestPermanentDeleteReview} from './delete-review-client.mjs';
import {showProtectedRecordReview,clearProtectedRecordReview} from './native-academic-presentation.mjs';
import {redirectBareAcademicPage} from './academic-workspace-route.mjs';
import {neError,confirmSaveReview} from './nepali-feedback.mjs';
import {connectSchoolFirebase,startVerifiedSchoolActivity,bindVerifiedModuleActivity,enforceSchoolIdle} from './school-firebase-client.mjs';
import {partitionSchoolExams,availableSchoolExamTerms} from './exam-history.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
import {validateSchoolId,schoolRouteHint} from './school-paths.mjs';
import {createSchoolExamTerm} from './exam-term-service.mjs';
import {createCustomSchoolExamTerm,updateCustomSchoolExamTerm} from './custom-exam-term-service.mjs';
import {validateCustomExamTermDocument} from './custom-exam-term-schema.mjs';
export function mountExams({root=document,connection=null,requestedSchool=schoolRouteHint(location.search),expectedRole=null,isCurrent=()=>true}={}){
let disposed=false,unsubscribe=null,connecting=false;
const active=()=>!disposed&&isCurrent();
const $=id=>root.getElementById(id),status=message=>{if(active())$('message').textContent=message};
let auth,authSdk,api,db,actor,schoolId,busy=false,epoch=0;
const readableRoles=['school_admin','teacher','viewer'];
let availableTerms=null;
function syncTermAction(){const select=$('term');for(const option of select.options)option.disabled=availableTerms===null||!availableTerms.includes(option.value);if(availableTerms?.length&&!availableTerms.includes(select.value))select.value=availableTerms[0];$('create').disabled=busy||actor?.role!=='school_admin'||!availableTerms?.includes(select.value);$('term').disabled=busy||actor?.role!=='school_admin'||!availableTerms?.length;$('createCustom').disabled=busy||actor?.role!=='school_admin';$('customLabel').disabled=busy||actor?.role!=='school_admin';$('customOrder').disabled=busy||actor?.role!=='school_admin';}
$('term').onchange=syncTermAction;
async function editCustomTerm(row){
 if(!active()||busy||actor?.role!=='school_admin'||row?.kind!=='custom'||row.active!==true)return;
 const nextLabel=window.prompt('Custom Term Name',row.label);
 if(nextLabel===null)return;
 const rawOrder=window.prompt('Display Order (0–9999)',String(row.order));
 if(rawOrder===null)return;
 const nextOrder=Number(rawOrder);
 if(!Number.isSafeInteger(nextOrder)||nextOrder<0||nextOrder>9999){status('Display Order 0 देखि 9999 सम्मको पूर्णाङ्क हुनुपर्छ।');return;}
 if(nextLabel===row.label&&nextOrder===row.order){status('परिवर्तन गरिएको छैन।');return;}
 const attempt=epoch;lock(true);
 try{
  if(!confirmSaveReview('Custom Term: '+row.label+' → '+nextLabel+' (क्रम '+nextOrder+')'))return;
  const session=await reverifyRole(true);
  if(!active()||attempt!==epoch)return;
  const result=await updateCustomSchoolExamTerm({db,api,session,termId:row.id,label:nextLabel,order:nextOrder});
  if(attempt===epoch&&auth?.currentUser?.uid===actor?.uid){await loadTerms();status('Custom Term परिवर्तन सुरक्षित भयो: '+result.label);window.alert('Saved successfully.');}
 }catch(e){if(attempt===epoch)status('Custom Term परिवर्तन असफल: '+neError(e))}
 finally{lock(false)}
}
function clear(){availableTerms=null;clearProtectedRecordReview(root);epoch++;actor=null;schoolId=null;$('work').hidden=true;$('terms').replaceChildren();$('history').replaceChildren();$('logout').disabled=true;$('create').disabled=true;$('term').disabled=true;$('createCustom').disabled=true;$('customLabel').disabled=true;$('customOrder').disabled=true;$('examMarksLink').href='./marks-entry.html';$('examRoleNotice').textContent='';}
function lock(value){busy=value;$('login').disabled=value||!auth;$('logout').disabled=value||!actor;syncTermAction();$('refresh').disabled=value||!actor;}
$('connect').onclick=async()=>{if(!active()||connecting||auth)return;connecting=true;try{const connected=connection??await connectSchoolFirebase();if(!active())return;({auth,authSdk,db,api}=connected);unsubscribe=authSdk.onAuthStateChanged(auth,user=>{if(!active())return;if(actor&&user?.uid!==actor.uid){clear();lock(false);status('सत्र परिवर्तन भयो। पुनः लगइन गर्नुहोस्।')}});$('connect').disabled=true;lock(false);if(requestedSchool){$('schoolId').value=validateSchoolId(requestedSchool);if(auth.currentUser)queueMicrotask(()=>{if(active())$('login').click()})}status('V47 मा जडान भयो।')}catch(e){status('जडान असफल: '+neError(e))}finally{connecting=false}};
async function reverifyRole(adminOnly=false){
 const selected=actor,requested=schoolId,current=epoch;
 if(!active()||!selected||!requested||auth?.currentUser?.uid!==selected.uid||!readableRoles.includes(selected.role)||adminOnly&&selected.role!=='school_admin')throw Error('School membership changed');
 if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login expired');
 const session=await verifySchoolSession({schoolId:requested,uid:selected.uid,readDocument:async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null;}});
 if(!active()||actor!==selected||epoch!==current||session.role!==selected.role||auth.currentUser?.uid!==selected.uid||schoolId!==requested||adminOnly&&session.role!=='school_admin')throw Error('School membership changed');
 return session;
}
async function loadTerms(){
 if(!actor)return;
 const requested=schoolId,current=epoch,uid=auth?.currentUser?.uid;
 if(!uid)throw new Error('Sign-in required');
 availableTerms=null;syncTermAction();clearProtectedRecordReview(root);$('terms').replaceChildren();$('history').replaceChildren();
 await reverifyRole();
 const snap=await api.getDocsFromServer(api.query(api.collection(db,'schools',requested,'exams'),api.limit(5001)));
 if(snap.docs.length>5000)throw Error('Exam inventory exceeds reviewed limit');
 if(current!==epoch||schoolId!==requested||auth?.currentUser?.uid!==uid)return;
 await reverifyRole();
 if(current!==epoch||schoolId!==requested||auth?.currentUser?.uid!==uid)return;
 const verifiedCustomTerms=[];
 for(const item of snap.docs){
  if(!item.id.startsWith('custom_'))continue;
  const data=item.data();
  const term=validateCustomExamTermDocument({id:item.id,data,schoolId:requested});
  const labelSnap=await api.getDocFromServer(api.doc(db,'schools',requested,'exam_term_labels',term.labelKey));
  const index=labelSnap.exists()?labelSnap.data():null;
  if(!index||index.schoolId!==requested||index.labelKey!==term.labelKey||index.normalizedLabel!==term.normalizedLabel||index.termId!==term.id||index.createdBy!==data.createdBy)throw Error('Custom term label verification failed');
  verifiedCustomTerms.push({...term,kind:'custom'});
 }
 await reverifyRole();
 if(current!==epoch||schoolId!==requested||auth?.currentUser?.uid!==uid)return;
 const {configured,history}=partitionSchoolExams(requested,snap.docs,verifiedCustomTerms);
 availableTerms=availableSchoolExamTerms(configured);syncTermAction();
 for(const row of configured){const li=document.createElement('li');li.textContent=row.label+(row.kind==='custom'?' · Custom':'');
  if(actor.role==='school_admin'&&row.kind==='custom'&&row.active===true){const edit=document.createElement('button');edit.type='button';edit.textContent='Rename / Reorder';edit.className='record-edit-custom-term';edit.onclick=()=>{if(current===epoch&&schoolId===requested&&auth?.currentUser?.uid===uid)void editCustomTerm(row)};li.append(edit);}
  if(actor.role==='school_admin'){const remove=document.createElement('button');remove.type='button';remove.textContent='Delete review';remove.className='record-delete-review';remove.onclick=()=>{if(!active()||busy||current!==epoch||schoolId!==requested||auth?.currentUser?.uid!==uid||actor?.role!=='school_admin')return;showProtectedRecordReview({root,anchor:$('terms'),operation:'Delete',recordLabel:row.label,reason:'यस Term का Settings, Draft, Ledger र पुरानो नतिजाको सम्बन्ध सुरक्षित राख्नुपर्ने भएकाले परीक्षा अवधि सीधा हटाउन मिल्दैन।',loadImpact:signal=>requestPermanentDeleteReview({auth,schoolId:requested,kind:'exam',targetId:row.id,signal,assertCurrent:()=>{if(!active()||current!==epoch||schoolId!==requested||auth?.currentUser?.uid!==uid||actor?.role!=='school_admin')throw Error('School session changed')}})});};li.append(remove);}
  $('terms').append(li)}
 if(!configured.length){const li=document.createElement('li');li.textContent='No exam terms created';$('terms').append(li)}
 for(const row of history){const tr=document.createElement('tr');for(const val of [row.year,row.className,row.term,row.name,row.start,row.end]){const td=document.createElement('td');td.textContent=val;tr.append(td)}$('history').append(tr)}
 if(!history.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=6;td.textContent='No historical exams';tr.append(td);$('history').append(tr)}
 status('परीक्षा अवधि: '+configured.length+' · पुराना परीक्षा: '+history.length+(availableTerms.length?'':' · First, Second र Final Term पहिल्यै सुरक्षित छन्।'));
}
$('login').onclick=async()=>{if(!active()||busy||!auth)return;clear();const attempt=epoch;lock(true);try{const id=validateSchoolId($('schoolId').value.trim());if(connection&&id!==requestedSchool)throw Error('Dashboard school changed');const freshSignIn=!auth.currentUser;if(connection&&freshSignIn)throw Error('Dashboard login required');const credential=freshSignIn?await authSdk.signInWithEmailAndPassword(auth,$('email').value,$('password').value):{user:auth.currentUser};$('password').value='';if(!freshSignIn&&!await enforceSchoolIdle(auth,authSdk))throw Error('School session expired');if(!active()||attempt!==epoch)return;const uid=credential.user.uid;const session=await verifySchoolSession({schoolId:id,uid,readDocument:async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null;}});if(!active()||attempt!==epoch||auth.currentUser?.uid!==uid||!readableRoles.includes(session.role)||(expectedRole&&session.role!==expectedRole))throw new Error('School membership changed');const school=await api.getDocFromServer(api.doc(db,'schools',id));if(!active()||attempt!==epoch||auth.currentUser?.uid!==uid||!school.exists()||school.data().active!==true)throw new Error('School unavailable');schoolId=id;actor={role:session.role,active:true,schoolId,uid};if(freshSignIn)startVerifiedSchoolActivity();{const activityMember=actor;bindVerifiedModuleActivity(activityMember,()=>active()&&actor===activityMember&&auth?.currentUser?.uid===activityMember.uid);}$('heading').textContent='Exam Terms — '+String(school.data().name??id);$('work').hidden=false;$('examRoleNotice').textContent=actor.role==='school_admin'?'School Admin — परीक्षा अवधि सिर्जना गर्न मिल्छ।':'Read-only — परीक्षा हेर्न मिल्छ; सिर्जना वा परिवर्तन गर्न मिल्दैन।';const link=new URL(actor.role==='teacher'?'./teacher-assigned-class.html':'./marks-entry.html',location.href);link.searchParams.set('schoolId',id);$('examMarksLink').href=link.href;await loadTerms();}catch(e){if(active()&&attempt===epoch){clear();try{if(!connection)await authSdk.signOut(auth)}catch{}status('लगइन असफल: '+neError(e))}}finally{lock(false)}};
$('logout').onclick=async()=>{if(!active()||busy||connection)return;lock(true);clear();try{await authSdk.signOut(auth);status('सफलतापूर्वक लगआउट भयो।')}catch(e){status('लगआउट असफल: '+neError(e))}finally{lock(false)}};
$('refresh').onclick=async()=>{if(!active()||busy||!actor)return;lock(true);try{await loadTerms()}catch(e){status('विवरण लोड भएन: '+neError(e))}finally{lock(false)}};
$('createCustom').onclick=async()=>{if(!active()||busy||actor?.role!=='school_admin')return;const label=$('customLabel').value.trim(),order=Number($('customOrder').value);if(!label||!Number.isSafeInteger(order)||order<0||order>9999){status('Custom Term को नाम र क्रम सही राख्नुहोस्।');return;}const attempt=epoch;lock(true);try{if(!confirmSaveReview('Custom Term: '+label))return;const session=await reverifyRole(true);if(!active()||attempt!==epoch)return;const termId='custom_'+crypto.randomUUID().replaceAll('-','').slice(0,24);const result=await createCustomSchoolExamTerm({db,api,session,termId,label,order});if(attempt===epoch&&auth?.currentUser?.uid===actor?.uid){$('customLabel').value='';await loadTerms();status('Custom Term सिर्जना भयो: '+result.label);window.alert('Saved successfully.');}}catch(e){if(attempt===epoch)status('Custom Term सिर्जना असफल: '+neError(e))}finally{lock(false)}};
$('create').onclick=async()=>{if(!active()||busy||actor?.role!=='school_admin'||!availableTerms?.includes($('term').value))return;const attempt=epoch;lock(true);try{if(!confirmSaveReview('Term: '+$('term').value))return;await reverifyRole(true);if(!active()||attempt!==epoch)return;const result=await createSchoolExamTerm({db,api,actor,schoolId,term:$('term').value});if(attempt===epoch&&auth?.currentUser?.uid===actor?.uid){await loadTerms();status('परीक्षा अवधि सिर्जना भयो: '+result.term);window.alert('Saved successfully.');}}catch(e){if(attempt===epoch)status('सिर्जना असफल: '+neError(e))}finally{lock(false)}};

if(requestedSchool)queueMicrotask(()=>{if(active())$('connect').click()});
return ()=>{if(disposed)return;disposed=true;epoch++;actor=null;schoolId=null;unsubscribe?.();};
}
if(location.pathname.endsWith('/exams.html')&&!redirectBareAcademicPage())mountExams();
