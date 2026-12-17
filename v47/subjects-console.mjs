import {requestPermanentDeleteReview,requestPermanentDeleteExecution} from './delete-review-client.mjs';
import {setRevisionAction} from './save-control-presentation.mjs';
import {updateSchoolSubjectName} from './subject-name-edit.mjs';
import {isEnglishSubjectName,validateEnglishSubjectName} from './subject-validation.mjs';
import {showProtectedRecordReview,clearProtectedRecordReview} from './native-academic-presentation.mjs';
import {redirectBareAcademicPage} from './academic-workspace-route.mjs';
import {neError,confirmSaveReview} from './nepali-feedback.mjs';
import {connectSchoolFirebase,startVerifiedSchoolActivity,bindVerifiedModuleActivity,enforceSchoolIdle} from './school-firebase-client.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
import {validateSchoolId,schoolRouteHint} from './school-paths.mjs';
import {readSchoolSubjectCatalog} from './subject-catalog-view.mjs';
import {createSchoolSubject} from './subject-create-service.mjs';
import {addMissingSubjectCreditHour} from './legacy-subject-credit-repair.mjs';
export function mountSubjects({root=document,connection=null,requestedSchool=schoolRouteHint(location.search),expectedRole=null,isCurrent=()=>true}={}){
let disposed=false,unsubscribe=null,connecting=false;
const active=()=>!disposed&&isCurrent();
const $=id=>root.getElementById(id),status=msg=>{if(active())$('message').textContent=msg};
let auth,authSdk,api,db,actor,schoolId,busy=false,epoch=0,inspected=null,catalogRequest=0;
const canEdit=()=>active()&&actor?.role==='school_admin'&&actor.active===true;
let editSubject=null;
const doc=root.ownerDocument??root;
$('subjectName').placeholder='e.g. Mathematics, Nepali, Hamro Serofero';
$('subjectName').setAttribute('aria-label','Subject name in English or Roman letters');
const subjectTable=$('catalogRows').closest('table');subjectTable.setAttribute('aria-label','Class-wise subject records');subjectTable.classList.add('class-subject-table');const tableScroll=subjectTable.parentElement;tableScroll.classList.add('class-subject-scroll');const classHead=doc.createElement('th');classHead.textContent='Class';classHead.scope='col';subjectTable.tHead.rows[0].cells[0].after(classHead);for(const th of subjectTable.tHead.rows[0].cells)th.scope='col';const tableStyle=doc.createElement('style');tableStyle.textContent='.class-subject-scroll{overflow:auto;max-width:100%;max-height:65vh;border:1px solid #dbe5ef;border-radius:8px}.class-subject-table{border-collapse:separate;border-spacing:0;min-width:650px}.class-subject-table th{position:sticky;top:0;z-index:1;background:#e8f2fc;color:#194b78}.class-subject-table tbody tr:nth-child(even){background:#f6faff}.class-subject-table td:nth-child(4){min-width:140px;white-space:normal;overflow-wrap:anywhere}.class-subject-table td button{margin:2px}#catalogStatus{font-weight:700;color:#175e9e}';(root.nodeType===9?root.head:root).append(tableStyle);
const addSubject=$('addSubjectAction')??doc.createElement('button');
addSubject.id='addSubjectAction';addSubject.type='button';addSubject.textContent='Add Subject';addSubject.hidden=true;
if(!addSubject.parentElement)$('refreshCatalog').after(addSubject);
const subjectActions=doc.createElement('div');subjectActions.className='subject-list-actions';const classLabel=$('catalogClass').closest('label');classLabel.before(subjectActions);subjectActions.append(classLabel,addSubject,$('refreshCatalog'));const actionStyle=doc.createElement('style');actionStyle.textContent='.subject-list-actions{display:flex;flex-wrap:wrap;align-items:end;gap:8px;margin:8px 0}.subject-list-actions label{margin:0;min-width:130px}.subject-list-actions select{display:block;width:100%;min-height:44px;margin-top:4px}.subject-list-actions button{margin:0;min-height:44px;box-sizing:border-box;padding:8px 14px;font-size:14px;line-height:1.35;border-radius:8px}.subject-list-actions button[hidden]{display:none!important}@media(max-width:700px){.subject-list-actions label{flex:1 1 100%}}';(root.nodeType===9?root.head:root).append(actionStyle);
const repairDisclosure=$('repairWork').closest('details');
function showSubjectList(){
 $('catalogWork').hidden=!actor;$('work').hidden=true;$('repairWork').hidden=!canEdit();
 if(repairDisclosure)repairDisclosure.hidden=!canEdit();
 addSubject.hidden=!canEdit();
}
function showSubjectForm(){
 if(!canEdit()||busy)return;
 clearProtectedRecordReview(root);invalidateInspection();
 $('catalogWork').hidden=true;$('work').hidden=false;$('repairWork').hidden=true;
 if(repairDisclosure){repairDisclosure.hidden=true;repairDisclosure.open=false;}
 cancelEdit.hidden=false;
 $('work').scrollIntoView({block:'start'});$('subjectName').focus({preventScroll:true});
}
addSubject.onclick=()=>{
 if(!canEdit()||busy||$('refreshCatalog').disabled)return;
 resetEdit();for(const id of ['subjectId','subjectName','theoryFullMarks','practicalFullMarks','creditHour'])$(id).value='';
 $('heading').textContent='Add Subject — Class '+$('catalogClass').value;showSubjectForm();
};
const warning=root.querySelector('main > p.warn');
if(warning)warning.textContent='कक्षाअनुसार विषय हेर्नुहोस्। Admin ले विषय थप्न र नाम सच्याउन सक्छ। पुराना पूर्णाङ्क, Credit Hour र अङ्क सुरक्षित रहन्छन्।';
const cancelEdit=document.createElement('button');cancelEdit.type='button';cancelEdit.id='cancelSubjectEdit';cancelEdit.textContent='Back to Subject List';cancelEdit.hidden=true;$('save').after(cancelEdit);
const editHint=document.createElement('p');editHint.id='subjectEditHint';editHint.hidden=true;editHint.textContent='विषयको नाम मात्र सच्याउन मिल्छ। पुराना रिपोर्टमा देखिने नाम बदलिन सक्छ। Subject ID, कक्षा, Credit Hour र पूर्णाङ्क परिवर्तन हुँदैनन्।';$('heading').after(editHint);
function resetEdit(){if(editSubject){for(const id of ['subjectId','subjectName','theoryFullMarks','practicalFullMarks','creditHour'])$(id).value='';}editSubject=null;cancelEdit.hidden=true;editHint.hidden=true;for(const id of ['subjectId','theoryFullMarks','practicalFullMarks','creditHour'])$(id).readOnly=false;setRevisionAction($('save'),0,'new subject');}
cancelEdit.onclick=()=>{if(!busy){resetEdit();showSubjectList();$('heading').textContent='New subject — Class '+$('catalogClass').value;}};
function openEdit(item,klass){resetEdit();editSubject={...item,classId:klass};$('subjectId').value=item.id;$('subjectName').value=item.name;for(const id of ['theoryFullMarks','practicalFullMarks','creditHour'])$(id).value=item[id]??'';for(const id of ['subjectId','theoryFullMarks','practicalFullMarks','creditHour'])$(id).readOnly=true;cancelEdit.hidden=false;editHint.hidden=false;setRevisionAction($('save'),1,'subject name');$('heading').textContent='Edit subject — Class '+klass;showSubjectForm();}
function clear(){addSubject.hidden=true;if(repairDisclosure){repairDisclosure.hidden=true;repairDisclosure.open=false;}resetEdit();clearProtectedRecordReview(root);$('subjectAssessmentSettingsLink').hidden=true;$('subjectAssessmentSettingsLink').removeAttribute('href');epoch++;catalogRequest++;$('catalogWork').hidden=true;$('catalogRows').replaceChildren();$('catalogStatus').textContent='';$('catalogMode').textContent='';$('refreshCatalog').disabled=true;actor=null;schoolId=null;inspected=null;$('repairWork').hidden=true;$('applyRepair').disabled=true;$('repairDetails').textContent='';$('work').hidden=true;$('logout').disabled=true;$('save').disabled=true}
function lock(value){busy=value;addSubject.disabled=value||!canEdit();cancelEdit.disabled=value;for(const id of ['subjectId','subjectName','theoryFullMarks','practicalFullMarks','creditHour'])$(id).disabled=value;$('catalogClass').disabled=value;$('schoolClass').disabled=true;$('login').disabled=value||!auth;$('logout').disabled=value||!actor;$('save').disabled=value||!canEdit();$('inspectRepair').disabled=value||!canEdit();$('applyRepair').disabled=value||!canEdit()||!inspected}
$('connect').onclick=async()=>{if(!active()||connecting||auth)return;connecting=true;try{const connected=connection??await connectSchoolFirebase();if(!active())return;({auth,authSdk,db,api}=connected);unsubscribe=authSdk.onAuthStateChanged(auth,user=>{if(!active())return;if(actor&&user?.uid!==actor.uid){clear();status('प्रयोगकर्ता सत्र परिवर्तन भयो। पुनः लगइन गर्नुहोस्।')}else if(!busy)lock(false)});$('connect').disabled=true;lock(false);if(requestedSchool){$('schoolId').value=validateSchoolId(requestedSchool);if(auth.currentUser)queueMicrotask(()=>{if(active())$('login').click()})}status('V47 मा जडान भयो।')}catch(e){status('जडान असफल: '+neError(e))}finally{connecting=false}};
$('login').onclick=async()=>{if(!active()||busy||!auth)return;clear();const attempt=epoch;lock(true);try{const id=validateSchoolId($('schoolId').value.trim());if(connection&&id!==requestedSchool)throw Error('Dashboard school changed');const freshSignIn=!auth.currentUser;if(connection&&freshSignIn)throw Error('Dashboard login required');const credential=freshSignIn?await authSdk.signInWithEmailAndPassword(auth,$('email').value,$('password').value):{user:auth.currentUser};$('password').value='';if(!freshSignIn&&!await enforceSchoolIdle(auth,authSdk))throw Error('School session expired');if(!active()||attempt!==epoch)return;if(attempt!==epoch)return;const uid=credential.user.uid;const session=await verifySchoolSession({schoolId:id,uid,readDocument:async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null;}});if(attempt!==epoch||auth.currentUser?.uid!==uid||!['school_admin','teacher','viewer'].includes(session.role)||(expectedRole&&session.role!==expectedRole))throw new Error('School membership required');const school=await api.getDocFromServer(api.doc(db,'schools',id));if(attempt!==epoch||auth.currentUser?.uid!==uid||!school.exists()||school.data().active!==true)throw new Error('School inactive');schoolId=id;actor={uid,role:session.role,active:true,schoolId};if(freshSignIn)startVerifiedSchoolActivity();{const activityMember=actor;bindVerifiedModuleActivity(activityMember,()=>active()&&actor===activityMember&&auth?.currentUser?.uid===activityMember.uid);}$('heading').textContent='New subject — '+String(school.data().name??id);showSubjectList();const settingsLink=$('subjectAssessmentSettingsLink');settingsLink.hidden=actor.role!=='school_admin';if(actor.role==='school_admin'){const settingsUrl=new URL('./marks-entry.html#settingsCreateArea',location.href);settingsUrl.searchParams.set('schoolId',schoolId);settingsLink.href=settingsUrl.href;}$('catalogMode').textContent=canEdit()?'विषय थप्न र नाम सच्याउन मिल्छ। पूर्णाङ्क र Credit Hour परिवर्तन छुट्टै सुरक्षित प्रक्रियाबाट मात्र।':'विषय सूची हेर्न मात्र मिल्छ। Add, Edit वा Save अनुमति छैन।';status('विद्यालय प्रमाणित भयो।');void loadCatalog()}catch(e){if(active()&&attempt===epoch){clear();try{if(!connection)await authSdk.signOut(auth)}catch{}status('लगइन असफल: '+neError(e))}}finally{lock(false)}};
$('logout').onclick=async()=>{if(!active()||busy||connection)return;lock(true);clear();try{await authSdk.signOut(auth);status('सफलतापूर्वक लगआउट भयो।')}catch(e){status('लगआउट असफल: '+neError(e))}finally{lock(false)}};
$('save').onclick=async()=>{if(busy||!canEdit())return;const attempt=epoch,currentActor=actor,currentSchool=schoolId,editing=editSubject;lock(true);try{const input={id:$('subjectId').value.trim(),name:validateEnglishSubjectName($('subjectName').value),class:$('catalogClass').value,theoryFullMarks:$('theoryFullMarks').value,practicalFullMarks:$('practicalFullMarks').value,creditHour:$('creditHour').value};if(auth.currentUser?.uid!==currentActor.uid)throw new Error('Authentication changed');const session=await verifySchoolSession({schoolId:currentSchool,uid:currentActor.uid,readDocument:async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null;}});if(attempt!==epoch||actor!==currentActor||schoolId!==currentSchool||auth.currentUser?.uid!==currentActor.uid||session.role!=='school_admin'||$('catalogClass').value!==input.class||$('schoolClass').value!==input.class)throw new Error('School Admin session changed');if(!confirmSaveReview('Class: '+input.class+' | Subject: '+input.name+(editing?'\nपुराना अङ्क र पूर्णाङ्क परिवर्तन हुँदैनन्।':''),editing?'Update':'Save'))return;let subject;if(editing){if(editSubject!==editing||input.id!==editing.id||input.class!==editing.classId)throw Error('Subject edit selection changed');subject=await updateSchoolSubjectName({db,api,auth,actor:currentActor,schoolId:currentSchool,subjectId:editing.id,classId:editing.classId,expectedName:editing.name,name:input.name,assertCurrent:()=>{if(!active()||attempt!==epoch||actor!==currentActor||schoolId!==currentSchool||editSubject!==editing||$('catalogClass').value!==editing.classId)throw Error('Subject edit selection changed')}});}else subject=await createSchoolSubject({db,api,actor:currentActor,schoolId:currentSchool,input});if(attempt===epoch&&actor===currentActor&&auth.currentUser?.uid===currentActor.uid){$('subjectId').value='';$('subjectName').value='';$('theoryFullMarks').value='';$('practicalFullMarks').value='';$('creditHour').value='';resetEdit();status((editing?'विषयको नाम अद्यावधिक भयो: ':'V47 मा विषय सिर्जना भयो: ')+subject.id);window.alert(editing?'Updated successfully.':'Saved successfully.');$('catalogClass').value=input.class;void loadCatalog()}}catch(e){if(attempt===epoch)status((editing?'Update असफल: ':'सिर्जना असफल: ')+neError(e))}finally{lock(false)}};

function invalidateInspection(){inspected=null;$('applyRepair').disabled=true;$('repairDetails').textContent='';}
$('repairSubjectId').oninput=invalidateInspection;
$('repairCreditHour').oninput=invalidateInspection;
$('inspectRepair').onclick=async()=>{
 if(busy||!canEdit())return;
 const attempt=epoch;invalidateInspection();lock(true);
 try{
  const id=$('repairSubjectId').value.trim();
  const creditHour=Number($('repairCreditHour').value);
  if(!/^[A-Za-z0-9_-]{1,128}$/.test(id))throw new Error('Invalid Subject ID');
  if(!$('repairCreditHour').value.trim()||!Number.isFinite(creditHour)||creditHour<=0||creditHour>100)throw new Error('Invalid credit hours');
  const snap=await api.getDoc(api.doc(db,'schools',schoolId,'subjects',id));
  if(attempt!==epoch||auth.currentUser?.uid!==actor?.uid)return;
  if(!snap.exists())throw new Error('Subject not found');
  const data=snap.data();
  if(data.schoolId!==schoolId||data.active!==true)throw new Error('Subject not active in selected school');
  if(Object.hasOwn(data,'creditHour'))throw new Error('Credit hours already exist; overwrite blocked');
  inspected={id,creditHour,schoolId,uid:actor.uid};
  $('repairDetails').textContent='Subject: '+String(data.name??id)+' | Class: '+String(data.class??'')+' | Proposed credit hours: '+creditHour+'. Verify before confirming.';
  status('विषय जाँच पूरा भयो। सही भए मात्र Confirm गर्नुहोस्।');
 }catch(e){if(attempt===epoch)status('जाँच असफल: '+neError(e))}finally{lock(false)}
};
$('applyRepair').onclick=async()=>{
 if(busy||!inspected||!canEdit())return;
 const selected=inspected,attempt=epoch;
 if(auth.currentUser?.uid!==actor.uid){invalidateInspection();status('सत्र परिवर्तन भएको छ। फेरि Login गर्नुहोस्।');return}
 if(selected.id!==$('repairSubjectId').value.trim()||Number($('repairCreditHour').value)!==selected.creditHour||selected.schoolId!==schoolId||selected.uid!==actor.uid){invalidateInspection();status('फेरि विषय जाँच गर्नुहोस्।');return}
 if(!confirmSaveReview('यो विषयमा '+selected.creditHour+' Credit Hours एकपटक मात्र थप्ने हो।','Update'))return;
 if(attempt!==epoch||auth.currentUser?.uid!==selected.uid){invalidateInspection();return}
 lock(true);
 try{
  if(!await enforceSchoolIdle(auth,authSdk)||!active()||attempt!==epoch||auth.currentUser?.uid!==selected.uid)throw Error('School session changed');
  await addMissingSubjectCreditHour({db,api,actor,schoolId,subjectId:selected.id,creditHour:selected.creditHour});
  if(attempt===epoch){invalidateInspection();status('Credit Hours सुरक्षित रूपमा थपियो: '+selected.id);window.alert('Updated successfully.');void loadCatalog()}
 }catch(e){if(attempt===epoch){invalidateInspection();status('सुधार असफल: '+neError(e))}}finally{lock(false)}
};

if(requestedSchool)queueMicrotask(()=>{if(active())$('connect').click()});

async function loadCatalog(){
 if(!actor)return;
 resetEdit();showSubjectList();
 const member=actor,request=++catalogRequest,klass=$('catalogClass').value;
 // One class selection governs both catalogue and creation; the settings
 // route carries the same class as a display hint, never as write authority.
 $('schoolClass').value=klass;$('schoolClass').disabled=true;
 if(canEdit()){const link=$('subjectAssessmentSettingsLink'),url=new URL('./marks-entry.html#settingsCreateArea',location.href);url.searchParams.set('schoolId',member.schoolId);url.searchParams.set('classId',klass);link.href=url.href;link.textContent='Subject / Assessment Settings — Class '+klass;}
 $('heading').textContent='New subject — Class '+klass;
 const current=()=>active()&&request===catalogRequest&&actor===member&&auth?.currentUser?.uid===member.uid&&$('catalogClass').value===klass;
 clearProtectedRecordReview(root);$('catalogRows').replaceChildren();$('refreshCatalog').disabled=true;$('catalogStatus').textContent='विषय सूची लोड हुँदैछ…';
 const head=$('catalogRows').closest('table').tHead.rows[0];let actionHead=head.querySelector('[data-subject-action]');
 if(!actionHead){actionHead=document.createElement('th');actionHead.dataset.subjectAction='';actionHead.textContent='Action';head.append(actionHead)}actionHead.hidden=!canEdit();
 try{
  const rows=await readSchoolSubjectCatalog({db,api,actor:member,schoolId:member.schoolId,schoolClass:klass,assertCurrent:()=>{if(!current())throw Error('School or class changed')}});
  if(!current())return;
  rows.forEach((item,i)=>{
   const row=document.createElement('tr');
   for(const val of [i+1,klass,item.id,item.name,item.creditHour,item.theoryFullMarks,item.practicalFullMarks,item.active===true?'Active':item.active===false?'Inactive':'—']){
    const td=document.createElement('td');td.textContent=String(val??'—');row.append(td);
   }
   if(canEdit()){
    const cell=document.createElement('td'),edit=document.createElement('button'),remove=document.createElement('button');
    const allowed=()=>current()&&canEdit()&&!busy;
    edit.type='button';edit.className='record-edit';edit.textContent='Edit';
    edit.disabled=item.active!==true;
    edit.onclick=()=>{if(allowed()&&item.active===true)openEdit(item,klass);};
    if(item.creditHour===null&&item.active===true){const repairButton=document.createElement('button');repairButton.type='button';repairButton.textContent='Edit Credit Hour';repairButton.className='record-edit';repairButton.onclick=()=>{if(!allowed())return;const repair=$('repairWork');const disclosure=repair.closest('details');if(disclosure)disclosure.open=true;$('repairSubjectId').value=item.id;invalidateInspection();repair.scrollIntoView({block:'start'});$('repairCreditHour').focus();};cell.append(repairButton);}
    remove.type='button';remove.textContent='Delete review';remove.className='record-delete-review';
    remove.onclick=()=>{if(!allowed())return;showProtectedRecordReview({root,anchor:$('catalogRows').closest('table').parentElement,operation:'Delete',recordLabel:item.name+' · Class '+klass,reason:'Subject Settings, विद्यार्थी/शिक्षक जिम्मेवारी, पुराना अङ्क र CDC अभिलेख नबिग्रने गरी हटाउने प्रक्रिया आवश्यक छ। सीधा Delete बन्द छ।',loadImpact:signal=>requestPermanentDeleteReview({auth,schoolId:member.schoolId,kind:'subject',targetId:item.id,signal,assertCurrent:()=>{if(!allowed())throw Error('School or class changed')}}),confirmationText:'DELETE SUBJECT '+member.schoolId+'/'+item.id,executeDelete:(review,typedConfirmation,signal)=>requestPermanentDeleteExecution({auth,signal,schoolId:member.schoolId,kind:'subject',targetId:item.id,reviewFingerprint:review.reviewFingerprint,typedConfirmation,assertCurrent:()=>{if(!allowed())throw Error('School or class changed')}})});};
    cell.append(edit,remove);row.append(cell);
   }
   $('catalogRows').append(row);
  });
  const legacyNames=rows.filter(s=>s.active===true&&!isEnglishSubjectName(s.name)).length;
  $('catalogStatus').textContent='Class '+klass+' · '+rows.length+' subjects · '+rows.filter(s=>s.active===true).length+' active'+(rows.length?'':' — यस कक्षामा विषय भेटिएन।')+(legacyNames?' · '+legacyNames+' subject name(s) require an English/Roman correction in Subject Settings. पुराना नाम स्वतः परिवर्तन हुँदैनन्।':'');
 }catch(e){if(current()){$('catalogRows').replaceChildren();$('catalogStatus').textContent='विषय सूची उपलब्ध भएन: '+neError(e)}}
 finally{if(current())$('refreshCatalog').disabled=false}
}
$('catalogClass').onchange=loadCatalog;$('refreshCatalog').onclick=loadCatalog;

return ()=>{if(disposed)return;disposed=true;epoch++;catalogRequest++;actor=null;schoolId=null;inspected=null;unsubscribe?.();};
}
if(location.pathname.endsWith('/subjects.html')&&!redirectBareAcademicPage())mountSubjects();
