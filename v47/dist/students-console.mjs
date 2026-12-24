import {loadCompleteClassRoster} from './complete-class-roster.mjs';
import {installStudentWorkspace} from './student-workspace-layout.mjs';
import {readSchoolSubjectCatalog} from './subject-catalog-view.mjs';
import {electiveOptionsForClass,validateElectiveChoices} from './student-elective-options.mjs';
import {reviewStudentDelete,deleteStudent,unfinishedStudentDeletes,finishStudentDelete} from './student-delete.mjs';
import {showStudentDelete,showUnfinishedDeletes} from './student-delete-panel.mjs';
import {setRevisionAction} from './save-control-presentation.mjs';
import {clearProtectedRecordReview} from './native-academic-presentation.mjs';
import {neError,confirmSaveReview} from './nepali-feedback.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
import {connectSchoolFirebase,startVerifiedSchoolActivity,bindVerifiedModuleActivity,enforceSchoolIdle} from './school-firebase-client.mjs';
import {createSchoolStore} from './firestore-adapter.mjs';
import {createSchoolStudent} from './student-service.mjs';
import {restampElectiveRosters,followNewStudentElectives} from './elective-roster-manifest.mjs';
import {renameStudentWithRosterManifest,EDITABLE_STUDENT_PROFILE_FIELDS} from './student-roster-transaction.mjs';
import {studentDisplayName} from './student-display-name.mjs';
import {STUDENT_OPTIONAL_FIELDS} from './student-validation.mjs';
import {validateSchoolId,schoolRouteHint} from './school-paths.mjs';
import {nextPageState} from './pagination.mjs';
import {excelWorkbook} from './excel-workbook.mjs';
import {STUDENT_EXCEL_HEADERS,studentExcelRow} from './v46-student-excel-schema.mjs';
import {mapV46StudentExcelRows} from './v46-student-import-mapping.mjs';
import {parsePastedStudentTable} from './pasted-student-table.mjs';
import {checkExistingStudentIemisIds} from './student-import-duplicate-preflight.mjs';
import {readV47StudentXlsx} from './read-v47-student-xlsx.mjs';
import {requestStudentImport,studentImportAvailable} from './student-import-client.mjs';
import {collectCompleteSchoolStudentExport} from './complete-school-student-excel.mjs';
export function mountStudents({root=document,connection=null,requestedSchool=schoolRouteHint(location.search),expectedRole=null,isCurrent=()=>true}={}){
let disposed=false,unsubscribe=null;
const active=()=>!disposed&&isCurrent();
const optionalFields=Object.keys(STUDENT_OPTIONAL_FIELDS).filter(key=>!['rollNo','optionalSubject1','optionalSubject2'].includes(key));
for(const key of optionalFields){const label=document.createElement('label');label.textContent=key.replace(/([A-Z])/g,' $1').replace(/^./,x=>x.toUpperCase());const input=document.createElement('input');input.dataset.studentField=key;input.maxLength=STUDENT_OPTIONAL_FIELDS[key];label.append(input);root.getElementById('additionalStudentFields').append(label)}
const $=id=>root.getElementById(id);const status=msg=>{if(active())$('message').textContent=msg};let auth,authSdk,db,api,store,cursor=null,records=[],schoolId=null,loadEpoch=0,actor=null,loading=false,savingStudent=false,hasMore=false,previewRequest=0,exportingAllStudents=false;
const workspace=installStudentWorkspace(root);
const importSave=document.createElement('button');importSave.type='button';importSave.textContent='Save reviewed students';importSave.hidden=true;importSave.disabled=true;$('previewImport').after(importSave);
let reviewedImport=null;
function resetImportReview(){reviewedImport=null;importSave.hidden=true;importSave.disabled=true;}
for(const field of [$('importXlsx'),$('importPaste')])field.addEventListener('input',()=>{previewRequest++;resetImportReview();$('previewImport').disabled=false;$('importSummary').textContent='Excel changed. Validate again.'});

const electiveSlots=['optionalSubject1','optionalSubject2'];
const electivePanel=document.createElement('div'),electiveMessage=document.createElement('p'),electiveInputs=new Map();
electivePanel.hidden=true;electiveMessage.setAttribute('role','status');
for(const [i,key] of electiveSlots.entries()){const label=document.createElement('label'),select=document.createElement('select');label.textContent='Optional Subject '+(i===0?'I':'II');select.dataset.studentElective=key;select.append(new Option('Select subject',''));label.append(select);electivePanel.append(label);electiveInputs.set(key,select);}
const refreshElectives=document.createElement('button');refreshElectives.type='button';refreshElectives.textContent='Refresh Subjects';electivePanel.append(refreshElectives,electiveMessage);
$('newClass').closest('label').after(electivePanel);
let electiveEpoch=0,electiveScope=null;
function resetElectives(){electiveEpoch++;electiveScope=null;for(const select of electiveInputs.values()){select.replaceChildren(new Option('Select subject',''));select.disabled=true;}electivePanel.hidden=true;electiveMessage.textContent='';}
async function loadElectives(){
 resetElectives();const klass=$('newClass').value;
 if(!['9','10'].includes(klass)||actor?.role!=='school_admin')return;
 const request=electiveEpoch,member=actor,sid=schoolId,uid=member.uid;electivePanel.hidden=false;electiveMessage.textContent='Subject Settings बाट विषय लोड हुँदैछन्…';
 const current=()=>{if(!active()||request!==electiveEpoch||actor!==member||schoolId!==sid||auth?.currentUser?.uid!==uid||$('newClass').value!==klass)throw Error('Class or session changed')};
 try{
  const rows=await readSchoolSubjectCatalog({db,api,actor:member,schoolId:sid,schoolClass:klass,assertCurrent:current});current();
  const options=electiveOptionsForClass(klass,rows);
  for(const [key,select] of electiveInputs){for(const item of options[key])select.append(new Option(item.name,item.name));select.disabled=!options[key].length;}
  electiveScope={klass,member,sid,options};electiveMessage.textContent=electiveSlots.some(k=>!options[k].length)?'कुनै ऐच्छिक विषय सूची खाली छ। Subject Settings जाँच्नुहोस्।':'कक्षा अनुसार राखिएका ऐच्छिक विषय छान्नुहोस्।';
 }catch(e){if(request===electiveEpoch&&active())electiveMessage.textContent='विषय सूची लोड भएन: '+neError(e);}
}
$('newClass').onchange=loadElectives;refreshElectives.onclick=()=>{if(!savingStudent)void loadElectives()};
const profileInputs=new Map(),profilePanel=document.createElement('div');
 profilePanel.className='student-edit-profile';
 for(const key of EDITABLE_STUDENT_PROFILE_FIELDS){const label=document.createElement('label'),input=document.createElement('input');label.textContent=key.replace(/([A-Z])/g,' $1').replace(/^./,x=>x.toUpperCase());input.maxLength=STUDENT_OPTIONAL_FIELDS[key];input.dataset.editStudentProfile=key;label.append(input);profilePanel.append(label);profileInputs.set(key,input);}
 root.getElementById('editRoll').closest('label').after(profilePanel);workspace.groupEditProfile(profilePanel);workspace.groupAddProfile();
 setRevisionAction($('saveStudentEdit'),1,'student details');
 let editStudent=null,connecting=false;
 const existingElective=document.createElement('div');existingElective.className='student-elective-summary';existingElective.hidden=true;profilePanel.before(existingElective);
function cancelStudentEdit(){if(actor)workspace.show('list',actor.role);existingElective.hidden=true;existingElective.textContent='';editStudent=null;$('editArea').hidden=true;$('editName').value='';$('editRoll').value='';$('editIdentity').textContent='';for(const input of profileInputs.values())input.value='';}
function clear(){workspace.reset();$('unfinishedDeletes')?.remove();resetElectives();clearProtectedRecordReview(root);cancelStudentEdit();previewRequest++;resetImportReview();$('previewImport').disabled=false;loadEpoch++;hasMore=false;$('exportExcel').disabled=true;$('exportAllExcel').disabled=true;loading=false;actor=null;$('createArea').hidden=true;$('importArea').hidden=true;$('iemisPreviewLink').href='./student-import-preview.html';$('importResults').replaceChildren();$('importSummary').textContent='';store=null;cursor=null;records=[];schoolId=null;$('students').replaceChildren();$('recordsArea').hidden=true;$('next').disabled=true;$('count').textContent='';}
$('connect').onclick=async()=>{if(!active()||connecting||auth)return;connecting=true;try{const connected=connection??await connectSchoolFirebase();if(!active())return;({auth,authSdk,db,api}=connected);unsubscribe=authSdk.onAuthStateChanged(auth,user=>{if(!active())return;if(actor&&user?.uid!==actor.uid){clear();$('logout').disabled=true;status('प्रयोगकर्ता सत्र परिवर्तन भयो। विद्यार्थी विवरण हटाइएको छ। पुनः लगइन गर्नुहोस्।')}});$('connect').disabled=true;$('login').disabled=false;if(requestedSchool){try{$('schoolId').value=validateSchoolId(requestedSchool);if(auth.currentUser)queueMicrotask(()=>{if(active())$('login').click()})}catch(e){status('विद्यालय छनोट अमान्य: '+neError(e))}}status('जडान भयो।');}catch(e){status(neError(e))}finally{connecting=false}};
$('login').onclick=async()=>{if(!active()||!auth||savingStudent)return;clear();const attempt=loadEpoch;try{schoolId=validateSchoolId($('schoolId').value.trim());if(connection&&schoolId!==requestedSchool)throw Error('Dashboard school changed');const freshSignIn=!auth.currentUser;if(connection&&freshSignIn)throw Error('Dashboard login required');const credential=freshSignIn?await authSdk.signInWithEmailAndPassword(auth,$('email').value,$('password').value):{user:auth.currentUser};$('password').value='';const uid=credential.user.uid;const selectedSchool=schoolId;if((!freshSignIn&&!await enforceSchoolIdle(auth,authSdk))||!active()||attempt!==loadEpoch)return;const session=await verifySchoolSession({schoolId:selectedSchool,uid,readDocument:async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null;}});if(!active()||attempt!==loadEpoch||auth.currentUser?.uid!==uid||schoolId!==selectedSchool||(expectedRole&&session.role!==expectedRole))throw new Error('Authentication changed during verification');const school=await api.getDocFromServer(api.doc(db,'schools',selectedSchool));if(!active()||attempt!==loadEpoch||!school.exists()||school.data().active!==true||auth.currentUser?.uid!==uid)throw new Error('School inactive or unavailable');const member={uid,role:session.role,active:true,schoolId:selectedSchool};actor=member;if(freshSignIn)startVerifiedSchoolActivity();{const activityMember=actor;bindVerifiedModuleActivity(activityMember,()=>active()&&actor===activityMember&&auth?.currentUser?.uid===activityMember.uid);}workspace.show('list',member.role);$('iemisPreviewLink').href='./student-import-preview.html?schoolId='+encodeURIComponent(selectedSchool);store=createSchoolStore({db,api,member,schoolId,assertSession:()=>{if(!active()||auth?.currentUser?.uid!==uid||actor!==member||schoolId!==selectedSchool)throw new Error('School session changed; sign in again');}});$('heading').textContent='Students — '+String(school.data().name??schoolId);$('logout').disabled=false;$('exportAllExcel').disabled=false;await load(true);void checkUnfinished();}catch(e){if(active()&&attempt===loadEpoch){clear();try{if(!connection&&auth?.currentUser)await authSdk.signOut(auth)}catch{}status(neError(e))}}};
$('logout').onclick=async()=>{if(!active()||connection)return;if(savingStudent){status('विद्यार्थी विवरण सुरक्षित गर्ने प्रक्रिया पूरा भएपछि लगआउट गर्नुहोस्।');return}clear();try{await authSdk.signOut(auth);$('logout').disabled=true;status('सफलतापूर्वक लगआउट भयो।')}catch(e){status(neError(e))}};
async function load(reset=false){if(!store||loading)return;const epoch=loadEpoch;loading=true;$('next').disabled=true;$('exportExcel').disabled=true;try{const klass=workspace.classFilter.value;const pageCursor=reset?null:cursor;const member=actor,sid=schoolId;const check=()=>{if(!active()||epoch!==loadEpoch||actor!==member||schoolId!==sid||auth?.currentUser?.uid!==member.uid||workspace.classFilter.value!==klass)throw Error('School or class changed')};const verify=async()=>{check();const session=await verifySchoolSession({schoolId:sid,uid:member.uid,readDocument:async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));check();return snap.exists()?snap.data():null}});check();if(session.role!==member.role)throw Error('School permission changed')};let result;if(klass==='all'){result=await store.listPage('students',{pageSize:50,cursor:pageCursor});check()}else{await verify();const roster=await loadCompleteClassRoster({db,api:{...api,getDocs:async q=>{check();const snap=await api.getDocsFromServer(q);check();return snap}},actor:member,schoolId:sid,classId:klass,allowEmpty:true,maxStudents:1500/* viewing never blocks: the 100-student cap applies when adding */});await verify();result={records:roster.students,hasMore:false,cursor:null}}if(epoch!==loadEpoch||!actor||auth?.currentUser?.uid!==actor.uid)return;const state=nextPageState(reset||klass!=='all'?[]:records,result.records,result.hasMore);records=state.records;cursor=result.cursor;hasMore=state.hasMore;$('exportExcel').disabled=hasMore||records.length===0;const tbody=$('students');clearProtectedRecordReview(root);tbody.replaceChildren();for(const [index,student] of records.entries()){const tr=document.createElement('tr');tr.dataset.studentId=student.id;for(const value of [index+1,student.rollNo||student.roll||'—',studentDisplayName(student),student.class??student.className??'',student.studentIemisId??'—']){const td=document.createElement('td');td.textContent=String(value);tr.append(td)}const action=document.createElement('td');action.hidden=actor.role!=='school_admin';if(actor.role==='school_admin'){const button=document.createElement('button');button.type='button';button.textContent='Edit';button.className='record-edit';button.onclick=()=>{if(savingStudent||loading||actor?.role!=='school_admin'||auth?.currentUser?.uid!==actor.uid)return;editStudent={id:student.id,classId:student.class,name:student.name,rollNo:student.rollNo??'',profile:Object.fromEntries(EDITABLE_STUDENT_PROFILE_FIELDS.map(k=>[k,student[k]??'']))};for(const [key,input] of profileInputs){input.value=editStudent.profile[key];input.disabled=typeof editStudent.profile[key]!=='string';}existingElective.hidden=!['9','10'].includes(student.class);existingElective.replaceChildren();if(!existingElective.hidden){for(const [label,value] of [['Optional Subject I',student.optionalSubject1],['Optional Subject II',student.optionalSubject2]]){const row=document.createElement('p');row.textContent=label+': '+(value||'—');existingElective.append(row);}const note=document.createElement('small');note.textContent='पुरानो छनोट बदल्न अङ्क र नामावलीको सुरक्षित समीक्षा आवश्यक छ।';existingElective.append(note);}$('editIdentity').textContent=studentDisplayName(student)+' · Class '+student.class;$('editName').value=student.name??'';$('editRoll').value=student.rollNo??'';workspace.show('edit',actor.role);$('editArea').scrollIntoView({block:'start'});$('editName').focus({preventScroll:true});};action.append(button);const remove=document.createElement('button');remove.type='button';remove.textContent='Delete';remove.className='record-delete-review';remove.onclick=()=>void openStudentDelete(student);action.append(remove)}tr.append(action);tbody.append(tr)}$('count').textContent=(klass==='all'?'All classes':'Class '+klass)+' · '+records.length+' students'+(state.hasMore?' (more available)':'');$('next').disabled=!state.hasMore;$('next').hidden=!state.hasMore;status('विद्यार्थी विवरण लोड भयो: '+schoolId);return true;}catch(e){if(epoch===loadEpoch&&active()){ $('next').disabled=true;$('next').hidden=true;$('exportExcel').disabled=true;records=[];cursor=null;hasMore=false;$('students').replaceChildren();$('count').textContent='पूर्ण सूची उपलब्ध भएन। Refresh गर्नुहोस्।';status('विद्यार्थी विवरण लोड भएन: '+neError(e))}}finally{if(epoch===loadEpoch)loading=false}}
function refreshList(){if(savingStudent||!actor)return;cancelStudentEdit();loadEpoch++;loading=false;cursor=null;records=[];hasMore=false;$('students').replaceChildren();$('count').textContent='विद्यार्थी लोड हुँदैछन्…';$('exportExcel').disabled=true;$('next').disabled=true;return load(true)}
$('refresh').onclick=refreshList;
workspace.classFilter.onchange=refreshList;
workspace.add.onclick=()=>{if(savingStudent||actor?.role!=='school_admin')return;cancelStudentEdit();$('newName').value='';$('newRoll').value='';for(const input of root.querySelectorAll('[data-student-field]'))input.value='';const klass=workspace.classFilter.value;if(klass!=='all')$('newClass').value=klass;workspace.show('add',actor.role);void loadElectives();$('newName').focus();};
workspace.excel.onclick=()=>{if(!savingStudent&&actor){cancelStudentEdit();workspace.show('excel',actor.role);}};
for(const button of workspace.backButtons)button.onclick=()=>{if(!savingStudent&&actor){previewRequest++;resetImportReview();$('previewImport').disabled=false;resetElectives();cancelStudentEdit();workspace.show('list',actor.role);}};
$('next').onclick=()=>load(false);
// One student at a time; the list stays locked until the delete has ended.
function deleteSession(){
 const member=actor,sid=schoolId;
 const check=()=>{if(!active()||actor!==member||schoolId!==sid||member?.role!=='school_admin'||auth?.currentUser?.uid!==member.uid)throw Error('School session changed')};
 return {member,sid,check,args:{db,api,auth,actor:member,schoolId:sid,check}};
}
async function runDelete(session,work){
 const locks=['createStudent','login','logout','refresh','next','studentClassFilter'];
 savingStudent=true;for(const id of locks)$(id).disabled=true;
 try{return await work()}
 finally{savingStudent=false;if(actor===session.member&&schoolId===session.sid){for(const id of locks)$(id).disabled=false;$('next').disabled=!hasMore}}
}
async function openStudentDelete(student){
 if(savingStudent||loading||actor?.role!=='school_admin'||auth?.currentUser?.uid!==actor.uid)return;
 const session=deleteSession(),{args,check}=session,target={studentId:student.id,classId:student.class};
 const name=studentDisplayName(student);
 showStudentDelete({root,anchor:$('students').closest('table').parentElement,name,classId:student.class,rollNo:student.rollNo,
  review:()=>reviewStudentDelete({...args,...target}),
  execute:onProgress=>runDelete(session,()=>deleteStudent({...args,...target,onProgress})),
  done:async()=>{check();await refreshList();check();status(name+' र सम्बन्धित सबै अभिलेख मेटिए।')},
  failed:e=>{if(e?.code==='smss/student-delete-unfinished'){refreshList();void checkUnfinished()}}});
}
async function checkUnfinished(){
 if(actor?.role!=='school_admin')return;
 const session=deleteSession(),{args,check}=session;
 // Before the matching Rules are live this read is refused; the list must still open.
 let left=[];try{left=await unfinishedStudentDeletes(args);check()}catch{return}
 showUnfinishedDeletes({root,anchor:$('students').closest('table').parentElement,count:left.length,
  finish:onProgress=>runDelete(session,async()=>{for(const pending of left)await finishStudentDelete({...args,pending,onProgress})})});
}
$('cancelStudentEdit').onclick=()=>{if(!savingStudent)cancelStudentEdit()};
$('saveStudentEdit').onclick=async()=>{
 if(savingStudent||!editStudent||actor?.role!=='school_admin'||auth?.currentUser?.uid!==actor.uid)return;
 const original=editStudent,member=actor,sid=schoolId,epoch=loadEpoch,uid=actor.uid;
 const name=$('editName').value,rollNo=$('editRoll').value,profile=Object.fromEntries([...profileInputs].filter(([,input])=>!input.disabled).map(([key,input])=>[key,input.value]));
 if(!confirmSaveReview('Student: '+name+' | Class: '+original.classId+' | Roll: '+(rollNo||'—')+'\nपुराना अङ्क, कक्षा र पहिचान परिवर्तन हुँदैनन्।','Update'))return;
 let reopenList=false;
 savingStudent=true;status('विद्यार्थी विवरण सुरक्षित हुँदैछ…');
 for(const id of ['saveStudentEdit','cancelStudentEdit','createStudent','login','logout','refresh','next','studentClassFilter'])$(id).disabled=true;
 try{
  const saved=await renameStudentWithRosterManifest({db,api,auth,actor:member,schoolId:sid,studentId:original.id,name,rollNo,profile,expected:{classId:original.classId,name:original.name,rollNo:original.rollNo,profile:original.profile}});
  // Classes 9/10: the optional-subject lists follow the new class version, so their marks stay open.
  let electivesReady=true;
  if(saved.manifestUpdated)try{await restampElectiveRosters({db,api,auth,actor:member,schoolId:sid,classId:original.classId,fromVersion:saved.version-1})}catch(e){electivesReady=false;console.error('V47 elective list carry-over failed',e)}
  if(actor!==member||schoolId!==sid||auth?.currentUser?.uid!==uid||loadEpoch!==epoch)return;
  // Keep the list hidden until fresh rows are available and the save lock is released.
  cancelStudentEdit();workspace.show('loading',member.role);reopenList=true;
  $('students').replaceChildren();$('count').textContent='विद्यार्थी लोड हुँदैछन्…';
  loadEpoch++;loading=false;cursor=null;records=[];const refreshed=await load(true);
  if(!active()||actor!==member||schoolId!==sid||auth?.currentUser?.uid!==uid||loadEpoch!==epoch+1)return;
  const note=(electivesReady?'':' Marks Entry मा "ऐच्छिक सूची अद्यावधिक" थिच्नुहोस्।')+(saved.manifestUpdated?' नतिजा Online मा राखिसकेको भए नयाँ नाम देखाउन फेरि प्रकाशन गर्नुहोस्।':'');
  status((refreshed===true?'विद्यार्थीको विवरण सुरक्षित भयो।':'विद्यार्थीको विवरण सुरक्षित भयो, तर सूची पुनः लोड भएन। Refresh गर्नुहोस्।')+note);window.alert(refreshed===true?'Updated successfully.':'Updated successfully.\nPlease refresh the list.');
 }catch(e){if(actor===member&&schoolId===sid)status('विद्यार्थी विवरण सच्याउन सकिएन: '+neError(e))}
 finally{
  savingStudent=false;
  if(actor===member&&schoolId===sid){
   for(const id of ['saveStudentEdit','cancelStudentEdit','createStudent','login','logout','refresh','studentClassFilter'])$(id).disabled=false;
   $('next').disabled=!hasMore;
   if(reopenList&&active()&&auth?.currentUser?.uid===uid&&loadEpoch===epoch+1)workspace.show('list',member.role);
  }
 }
};


$('createStudent').onclick=async()=>{
 if(!active()||savingStudent||actor?.role!=='school_admin'||auth?.currentUser?.uid!==actor.uid||actor.schoolId!==schoolId)return;
 const member=actor,sid=schoolId,uid=member.uid,epoch=loadEpoch,klass=$('newClass').value;
 const input={name:$('newName').value,class:klass,rollNo:$('newRoll').value,...Object.fromEntries([...root.querySelectorAll('[data-student-field]')].map(field=>[field.dataset.studentField,field.value]))};
 const selected=Object.fromEntries([...electiveInputs].map(([key,field])=>[key,field.value]));
 const assertCurrent=()=>{if(!active()||actor!==member||schoolId!==sid||auth.currentUser?.uid!==uid||loadEpoch!==epoch||$('newClass').value!==klass)throw Error('School or class changed')};
 const locks=[...$('createArea').querySelectorAll('input,select,button'),workspace.classFilter,$('logout'),$('login'),$('refresh'),$('next')];
 const previous=new Map(locks.map(field=>[field,field.disabled]));
 let reopenList=false,created=false;
 savingStudent=true;for(const field of locks)field.disabled=true;
 status('विद्यार्थी विवरण सुरक्षित हुँदैछ…');
 try{
  const session=await verifySchoolSession({schoolId:sid,uid,readDocument:async path=>{assertCurrent();const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));assertCurrent();return snap.exists()?snap.data():null;}});
  assertCurrent();if(session.role!=='school_admin')throw Error('School Admin permission changed before save');
  let electives={};
  if(['9','10'].includes(klass)){
   if(!electiveScope||electiveScope.klass!==klass||electiveScope.member!==member||electiveScope.sid!==sid)throw Error('पहिले Subject Settings बाट ऐच्छिक विषय सूची लोड गर्नुहोस्।');
   const currentRows=await readSchoolSubjectCatalog({db,api,actor:member,schoolId:sid,schoolClass:klass,assertCurrent});assertCurrent();
   electives=validateElectiveChoices(klass,electiveOptionsForClass(klass,currentRows),selected);
  }
  assertCurrent();
  if(!confirmSaveReview('Student: '+input.name+' | Class: '+klass+' | Roll: '+(input.rollNo||'—'))){status('Save cancelled.');return;}
  const result=await createSchoolStudent({db,api,auth,actor:member,schoolId:sid,input:{...input,...electives}});
  created=true;
  if(result.manifestUpdated)try{await followNewStudentElectives({db,api,auth,actor:member,schoolId:sid,classId:klass,fromVersion:result.rosterVersion-1})}catch(e){console.error('V47 elective list update after a new student failed',e)}
  assertCurrent();
  for(const select of electiveInputs.values())select.value='';
  $('newName').value='';$('newRoll').value='';for(const field of root.querySelectorAll('[data-student-field]'))field.value='';
  workspace.classFilter.value=klass;workspace.show('loading',member.role);reopenList=true;
  $('students').replaceChildren();$('count').textContent='विद्यार्थी लोड हुँदैछन्…';
  loadEpoch++;loading=false;cursor=null;records=[];const refreshed=await load(true);
  if(!active()||actor!==member||schoolId!==sid||auth.currentUser?.uid!==uid||loadEpoch!==epoch+1)return;
  status(refreshed===true?'विद्यार्थी विवरण सुरक्षित भयो।':'विद्यार्थी विवरण सुरक्षित भयो, तर सूची पुनः लोड भएन। Refresh गर्नुहोस्।');window.alert(refreshed===true?'Saved successfully.':'Saved successfully.\nPlease refresh the list.');
 }catch(e){if(active()&&actor===member&&schoolId===sid)status(created?'विद्यार्थी सुरक्षित भएको छ। सूची Refresh गरी जाँच्नुहोस्।':'विद्यार्थी विवरण सुरक्षित भएन: '+neError(e))}
 finally{
  savingStudent=false;
  if(active()&&actor===member&&schoolId===sid&&auth.currentUser?.uid===uid){
   for(const [field,disabled] of previous)field.disabled=disabled;
   $('next').disabled=!hasMore;
   if(reopenList&&loadEpoch===epoch+1)workspace.show('list',member.role);
  }
 }
};

$('previewImport').onclick=async()=>{
 if(savingStudent||!active()||actor?.role!=='school_admin'||auth?.currentUser?.uid!==actor.uid||actor.schoolId!==schoolId)return;
 const request=++previewRequest;resetImportReview();
 const epoch=loadEpoch,selectedActor=actor,selectedSchool=schoolId,uid=auth.currentUser.uid;
 const check=()=>{if(!active()||request!==previewRequest||epoch!==loadEpoch||actor!==selectedActor||schoolId!==selectedSchool||auth?.currentUser?.uid!==uid)throw Error('School or Excel changed')};
 $('previewImport').disabled=true;$('importResults').replaceChildren();$('importSummary').textContent='';
 try{
  const file=$('importXlsx').files?.[0];
  const cells=file?await readV47StudentXlsx(file):parsePastedStudentTable($('importPaste').value);
  check();
  const report=mapV46StudentExcelRows({headers:cells[0],rows:cells.slice(1),schoolId:selectedSchool});
  let existing={duplicates:[],scanned:0};
  try{
   const freshSession=await verifySchoolSession({schoolId:selectedSchool,uid,readDocument:async path=>{
    const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null;
   }});
   if(freshSession.role!=='school_admin')throw new Error('School Admin permission changed');
   existing=await checkExistingStudentIemisIds({store,accepted:report.accepted,assertSession:()=>{
    if(epoch!==loadEpoch||actor!==selectedActor||schoolId!==selectedSchool||auth?.currentUser?.uid!==uid)throw new Error('School session changed during preview');
   }});
  }finally{if(request===previewRequest)$('previewImport').disabled=false}
  if(request!==previewRequest||epoch!==loadEpoch||actor!==selectedActor||schoolId!==selectedSchool||auth?.currentUser?.uid!==uid)return;
  for(const duplicate of existing.duplicates){report.errors.push({row:duplicate.row,error:duplicate.kind+' already exists in this school'});}
  report.ready=report.errors.length===0;
  $('importSummary').textContent=report.accepted.length+' valid spreadsheet rows; '+report.errors.length+' errors; '+existing.scanned+' existing students checked. Preview only — no students saved.';
  for(const item of report.errors.slice(0,100)){
   const tr=document.createElement('tr'),row=document.createElement('td'),detail=document.createElement('td');
   row.textContent=String(item.row);detail.textContent=item.error;tr.append(row,detail);$('importResults').append(tr);
  }
  if(report.errors.length>100)status('पहिला १०० वटा त्रुटि मात्र देखाइएका छन्।');
  else status(report.ready?'पूर्वावलोकन मान्य छ। आयात गरी सुरक्षित गर्ने सुविधा अझै बन्द छ।':'आयात गर्नुअघि Excel का त्रुटि सच्याउनुहोस्।');
  if(report.ready&&report.accepted.length&&cells.length<=101&&await studentImportAvailable(fetch)){
   check();
   const review=await requestStudentImport({schoolId:selectedSchool,cells,getIdToken:()=>auth.currentUser.getIdToken(),fetchImpl:fetch,assertCurrent:check});
   check();if(review.count!==report.accepted.length)throw Error('Import row count changed');
   reviewedImport={cells,review,check,member:selectedActor,schoolId:selectedSchool};importSave.hidden=false;importSave.disabled=false;
   $('importSummary').textContent=review.count+' new students reviewed; no records saved.';
   status('नयाँ विद्यार्थी आयात गर्न तयार छ। सुरक्षित गर्नुअघि पुष्टि गर्नुहोस्।');
  }
 }catch(e){if(request===previewRequest&&active()){$('importSummary').textContent='पूर्वावलोकन अस्वीकृत: '+neError(e);status('पूर्वावलोकन असफल: '+neError(e))}}
 finally{if(request===previewRequest&&active())$('previewImport').disabled=false}
};

importSave.onclick=async()=>{
 const plan=reviewedImport;if(!plan||savingStudent||actor?.role!=='school_admin')return;
 try{plan.check()}catch{resetImportReview();return}
 if(!confirmSaveReview(plan.review.count+' नयाँ विद्यार्थी चयन गरिएको विद्यालयमा थप्ने? पुराना अभिलेख परिवर्तन हुँदैनन्।'))return;
 savingStudent=true;resetImportReview();const locked=[$('importXlsx'),$('importPaste'),$('previewImport'),...workspace.backButtons,workspace.classFilter,$('refresh'),$('next'),$('logout')],states=locked.map(el=>[el,el.disabled]);
 for(const field of locked)field.disabled=true;
 try{
  const result=await requestStudentImport({schoolId:plan.schoolId,cells:plan.cells,reviewDigest:plan.review.reviewDigest,getIdToken:()=>auth.currentUser.getIdToken(),fetchImpl:fetch,assertCurrent:plan.check});
  plan.check();$('importSummary').textContent=result.count+' new students saved.';status('विद्यार्थी आयात सफल भयो। सूची Refresh गर्नुहोस्।');window.alert('Saved successfully.');$('importPaste').value='';$('importXlsx').value='';
 }catch(e){if(active()&&actor===plan.member&&schoolId===plan.schoolId)status('आयातको परिणाम पुष्टि भएन। पुनः Validate गरी सूची जाँच्नुहोस्। '+neError(e))}
 finally{savingStudent=false;if(active()&&actor===plan.member&&schoolId===plan.schoolId)for(const [el,disabled] of states)el.disabled=disabled}
};
function downloadExcel(blob,name){
 const url=URL.createObjectURL(blob),link=document.createElement('a');
 try{link.href=url;link.download=name;document.body.append(link);link.click()}finally{link.remove();URL.revokeObjectURL(url)}
}
$('sampleExcel').onclick=()=>{
 try{downloadExcel(excelWorkbook(STUDENT_EXCEL_HEADERS,[STUDENT_EXCEL_HEADERS.map(()=> '')],{sheetName:'Students_Template'}),'smss-v47-students-sample.xlsx');status('Excel नमुना डाउनलोड भयो। V47 मा आयात सुविधा अझै सक्षम छैन।')}
 catch(e){status('Excel नमुना बनाउन सकिएन: '+neError(e))}
};
$('exportExcel').onclick=async()=>{
 if(!actor||!store||loading||savingStudent||hasMore||!records.length)return;
 const epoch=loadEpoch,selectedSchool=schoolId,uid=auth?.currentUser?.uid;
 $('exportExcel').disabled=true;
 try{
  if(!uid)throw new Error('Sign-in required');
  await verifySchoolSession({schoolId:selectedSchool,uid,readDocument:async path=>{
   const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null;
  }});
  if(epoch!==loadEpoch||auth?.currentUser?.uid!==uid||schoolId!==selectedSchool||!actor||hasMore||loading||savingStudent)throw new Error('School access or loaded records changed');
  const rows=records.map(studentExcelRow);
  downloadExcel(excelWorkbook(STUDENT_EXCEL_HEADERS,rows,{sheetName:'Students'}),'smss-v47-students-'+selectedSchool+'-'+workspace.classFilter.value+'.xlsx');
  status(rows.length+' विद्यार्थी ('+workspace.classFilter.value+') Excel मा Export भए।');
 }catch(e){status('Excel निर्यात रोकियो: '+neError(e))}
 finally{$('exportExcel').disabled=!actor||hasMore||loading||savingStudent||!records.length}
};

// Complete school Excel export is an authenticated, read-only operation.
// It scans paginated school-scoped records independently of the 50-row table.
$('exportAllExcel').onclick=async()=>{
 if(exportingAllStudents||!actor||!store)return;
 const epoch=loadEpoch,selectedActor=actor,selectedSchool=schoolId,uid=auth?.currentUser?.uid,selectedStore=store;
 exportingAllStudents=true;
 $('exportAllExcel').disabled=true;
 const assertSession=()=>{
  if(epoch!==loadEpoch||!selectedActor||actor!==selectedActor||store!==selectedStore||
     schoolId!==selectedSchool||auth?.currentUser?.uid!==uid||!uid)
   throw new Error('विद्यालय वा Login परिवर्तन भयो। Excel Export रोकियो।');
 };
 const readDocument=async path=>{
  const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));
  return snap.exists()?snap.data():null;
 };
 try{
  assertSession();
  const before=await verifySchoolSession({schoolId:selectedSchool,uid,readDocument});
  assertSession();
  if(before.role!==selectedActor.role)throw new Error('विद्यालय अनुमति परिवर्तन भयो।');
  const result=await collectCompleteSchoolStudentExport({
   store:selectedStore,assertSession,
   onProgress:count=>{assertSession();status('विद्यालयका '+count+' विद्यार्थी Excel Export का लागि जाँचिँदैछन्।');}
  });
  assertSession();
  // Reverify live membership after the potentially long multi-page query.
  const after=await verifySchoolSession({schoolId:selectedSchool,uid,readDocument});
  assertSession();
  if(after.role!==before.role)throw new Error('विद्यालय अनुमति परिवर्तन भयो।');
  const file=excelWorkbook(STUDENT_EXCEL_HEADERS,result.rows,{sheetName:'Students'});
  assertSession();
  downloadExcel(file,'smss-v47-all-students-'+selectedSchool+'.xlsx');
  status(result.count+' विद्यार्थी Excel (.xlsx) मा Export भए। यो दैनिक परिवर्तनशील सूची हो, आधिकारिक Database Backup होइन।');
 }catch(e){
  if(epoch===loadEpoch&&actor===selectedActor&&schoolId===selectedSchool)
   status('सम्पूर्ण विद्यार्थी Excel Export रोकियो: '+neError(e));
 }finally{
  exportingAllStudents=false;
  if(epoch===loadEpoch&&actor===selectedActor&&schoolId===selectedSchool)
   $('exportAllExcel').disabled=false;
 }
};

// Automatically resume a dashboard-selected school; authorization is rechecked on this page.
if(requestedSchool)queueMicrotask(()=>{if(active())$('connect').click()});
const dispose=()=>{if(disposed)return;resetElectives();disposed=true;loadEpoch++;previewRequest++;actor=null;store=null;records=[];schoolId=null;editStudent=null;unsubscribe?.();};
dispose.mayLeave=()=>{if(!active()||!savingStudent)return true;status('विद्यार्थी विवरण सुरक्षित गर्ने प्रक्रिया पूरा भएपछि अर्को Menu खोल्नुहोस्।');return false;};
return dispose;
}
if(location.pathname.endsWith('/students.html'))mountStudents();
