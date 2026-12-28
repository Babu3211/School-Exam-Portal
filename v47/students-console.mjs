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
import {withClassRolls,byClassList} from './class-roll.mjs';
import {followEnglishName,nepaliName} from './nepali-name.mjs';
import {withoutNepaliName,showNepaliNames,nepaliNamesButton} from './student-nepali-names.mjs';
import {STUDENT_OPTIONAL_FIELDS} from './student-validation.mjs';
import {validateSchoolId,schoolRouteHint} from './school-paths.mjs';
import {nextPageState} from './pagination.mjs';
import {bsToday} from './bs-today.mjs';
import {readStudentFile,planStudentUpload,studentClassFromExcel,studentSample,studentWorkbook,studentFileName} from './student-excel-upload.mjs';
import {downloadFile} from './record-excel-file.mjs';
import {uploadPanel,uploadError} from './excel-upload-panel.mjs';
import {collectCompleteSchoolStudentExport} from './complete-school-student-excel.mjs';
export function mountStudents({root=document,connection=null,requestedSchool=schoolRouteHint(location.search),expectedRole=null,isCurrent=()=>true}={}){
let disposed=false,unsubscribe=null;
const active=()=>!disposed&&isCurrent();
const optionalFields=Object.keys(STUDENT_OPTIONAL_FIELDS).filter(key=>!['rollNo','optionalSubject1','optionalSubject2'].includes(key));
for(const key of optionalFields){const label=document.createElement('label');label.textContent=key.replace(/([A-Z])/g,' $1').replace(/^./,x=>x.toUpperCase());const input=document.createElement('input');input.dataset.studentField=key;input.maxLength=STUDENT_OPTIONAL_FIELDS[key];label.append(input);root.getElementById('additionalStudentFields').append(label)}
const $=id=>root.getElementById(id);const status=msg=>{if(active())$('message').textContent=msg};let auth,authSdk,db,api,store,cursor=null,records=[],schoolId=null,loadEpoch=0,actor=null,loading=false,savingStudent=false,hasMore=false,previewRequest=0,exportingAllStudents=false;
const workspace=installStudentWorkspace(root);
const importSave=$('saveStudentImport'),upload=uploadPanel({rows:$('importResults'),counts:$('importArea').querySelector('.upload-counts'),save:importSave,noun:'विद्यार्थी'});
let reviewedImport=null;
function resetImportReview(){reviewedImport=null;upload.clear();}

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
 const request=electiveEpoch,member=actor,sid=schoolId,uid=member.uid;electivePanel.hidden=false;electiveMessage.textContent='Loading…';
 const current=()=>{if(!active()||request!==electiveEpoch||actor!==member||schoolId!==sid||auth?.currentUser?.uid!==uid||$('newClass').value!==klass)throw Error('Class or session changed')};
 try{
  const rows=await readSchoolSubjectCatalog({db,api,actor:member,schoolId:sid,schoolClass:klass,assertCurrent:current});current();
  const options=electiveOptionsForClass(klass,rows);
  for(const [key,select] of electiveInputs){for(const item of options[key])select.append(new Option(item.name,item.name));select.disabled=!options[key].length;}
  electiveScope={klass,member,sid,options};electiveMessage.textContent=electiveSlots.some(k=>!options[k].length)?'कुनै ऐच्छिक विषय सूची खाली छ। Assessment Settings जाँच्नुहोस्।':'कक्षा अनुसार राखिएका ऐच्छिक विषय छान्नुहोस्।';
 }catch(e){if(request===electiveEpoch&&active())electiveMessage.textContent='विषय सूची लोड भएन: '+neError(e);}
}
$('newClass').onchange=loadElectives;refreshElectives.onclick=()=>{if(!savingStudent)void loadElectives()};
const profileInputs=new Map(),profilePanel=document.createElement('div');
 profilePanel.className='student-edit-profile';
 for(const key of EDITABLE_STUDENT_PROFILE_FIELDS){const label=document.createElement('label'),input=document.createElement('input');label.textContent=key.replace(/([A-Z])/g,' $1').replace(/^./,x=>x.toUpperCase());input.maxLength=STUDENT_OPTIONAL_FIELDS[key];input.dataset.editStudentProfile=key;label.append(input);profilePanel.append(label);profileInputs.set(key,input);}
 root.getElementById('editName').closest('label').after(profilePanel);workspace.groupEditProfile(profilePanel);workspace.groupAddProfile();
 // The Nepali name stands right under the English one and is written while the English one is typed.
 const newNepali=root.querySelector('[data-student-field="studentNameNepali"]'),editNepali=profileInputs.get('studentNameNepali');
 $('newName').closest('label').after(newNepali.closest('label'));$('editName').closest('label').after(editNepali.closest('label'));
 followEnglishName($('newName'),newNepali);const fillEditNepali=followEnglishName($('editName'),editNepali);
 const nepaliNames=document.createElement('button');nepaliNames.type='button';nepaliNames.id='nepaliNamesAction';nepaliNames.hidden=true;workspace.add.after(nepaliNames);
 setRevisionAction($('saveStudentEdit'),1,'student details');
 let editStudent=null,connecting=false;
 const existingElective=document.createElement('div');existingElective.className='student-elective-summary';existingElective.hidden=true;profilePanel.before(existingElective);
function cancelStudentEdit(){if(actor)workspace.show('list',actor.role);existingElective.hidden=true;existingElective.textContent='';editStudent=null;$('editArea').hidden=true;$('editName').value='';$('editIdentity').textContent='';for(const input of profileInputs.values())input.value='';}
function clear(){workspace.reset();$('unfinishedDeletes')?.remove();resetElectives();clearProtectedRecordReview(root);cancelStudentEdit();previewRequest++;resetImportReview();$('importXlsx').value='';loadEpoch++;hasMore=false;$('exportExcel').disabled=true;$('exportAllExcel').disabled=true;loading=false;actor=null;$('createArea').hidden=true;$('importArea').hidden=true;$('importSummary').textContent='';store=null;cursor=null;records=[];schoolId=null;$('students').replaceChildren();$('recordsArea').hidden=true;$('next').disabled=true;$('count').textContent='';}
$('connect').onclick=async()=>{if(!active()||connecting||auth)return;connecting=true;try{const connected=connection??await connectSchoolFirebase();if(!active())return;({auth,authSdk,db,api}=connected);unsubscribe=authSdk.onAuthStateChanged(auth,user=>{if(!active())return;if(actor&&user?.uid!==actor.uid){clear();$('logout').disabled=true;status('प्रयोगकर्ता सत्र परिवर्तन भयो। विद्यार्थी विवरण हटाइएको छ। पुनः लगइन गर्नुहोस्।')}});$('connect').disabled=true;$('login').disabled=false;if(requestedSchool){try{$('schoolId').value=validateSchoolId(requestedSchool);if(auth.currentUser)queueMicrotask(()=>{if(active())$('login').click()})}catch(e){status('विद्यालय छनोट अमान्य: '+neError(e))}}status(auth.currentUser?'Loading…':'Login गर्नुहोस्।');}catch(e){status(neError(e))}finally{connecting=false}};
$('login').onclick=async()=>{if(!active()||!auth||savingStudent)return;clear();const attempt=loadEpoch;try{schoolId=validateSchoolId($('schoolId').value.trim());if(connection&&schoolId!==requestedSchool)throw Error('Dashboard school changed');const freshSignIn=!auth.currentUser;if(connection&&freshSignIn)throw Error('Dashboard login required');const credential=freshSignIn?await authSdk.signInWithEmailAndPassword(auth,$('email').value,$('password').value):{user:auth.currentUser};$('password').value='';const uid=credential.user.uid;const selectedSchool=schoolId;if((!freshSignIn&&!await enforceSchoolIdle(auth,authSdk))||!active()||attempt!==loadEpoch)return;const session=await verifySchoolSession({schoolId:selectedSchool,uid,readDocument:async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null;}});if(!active()||attempt!==loadEpoch||auth.currentUser?.uid!==uid||schoolId!==selectedSchool||(expectedRole&&session.role!==expectedRole))throw new Error('Authentication changed during verification');const school=await api.getDocFromServer(api.doc(db,'schools',selectedSchool));if(!active()||attempt!==loadEpoch||!school.exists()||school.data().active!==true||auth.currentUser?.uid!==uid)throw new Error('School inactive or unavailable');const member={uid,role:session.role,active:true,schoolId:selectedSchool};schoolName=String(school.data().name??'');actor=member;if(freshSignIn)startVerifiedSchoolActivity();{const activityMember=actor;bindVerifiedModuleActivity(activityMember,()=>active()&&actor===activityMember&&auth?.currentUser?.uid===activityMember.uid);}workspace.show('list',member.role);store=createSchoolStore({db,api,member,schoolId,assertSession:()=>{if(!active()||auth?.currentUser?.uid!==uid||actor!==member||schoolId!==selectedSchool)throw new Error('School session changed; sign in again');}});$('heading').textContent='Students — '+String(school.data().name??schoolId);$('logout').disabled=false;$('exportAllExcel').disabled=false;await load(true);void checkUnfinished();}catch(e){if(active()&&attempt===loadEpoch){clear();try{if(!connection&&auth?.currentUser)await authSdk.signOut(auth)}catch{}status(neError(e))}}};
$('logout').onclick=async()=>{if(!active()||connection)return;if(savingStudent){status('विद्यार्थी विवरण सुरक्षित गर्ने प्रक्रिया पूरा भएपछि लगआउट गर्नुहोस्।');return}clear();try{await authSdk.signOut(auth);$('logout').disabled=true;status('सफलतापूर्वक लगआउट भयो।')}catch(e){status(neError(e))}};
async function load(reset=false){if(!store||loading)return;const epoch=loadEpoch;loading=true;nepaliNames.hidden=true;$('next').disabled=true;$('exportExcel').disabled=true;try{const klass=workspace.classFilter.value;const member=actor,sid=schoolId;const check=()=>{if(!active()||epoch!==loadEpoch||actor!==member||schoolId!==sid||auth?.currentUser?.uid!==member.uid||workspace.classFilter.value!==klass)throw Error('School or class changed')};const verify=async()=>{check();const session=await verifySchoolSession({schoolId:sid,uid:member.uid,readDocument:async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));check();return snap.exists()?snap.data():null}});check();if(session.role!==member.role)throw Error('School permission changed')};let result;if(klass==='all'){const all=await collectCompleteSchoolStudentExport({store,assertSession:check,toRow:x=>x});result={records:withClassRolls(all.rows),hasMore:false,cursor:null}}else{await verify();const roster=await loadCompleteClassRoster({db,api:{...api,getDocs:async q=>{check();const snap=await api.getDocsFromServer(q);check();return snap}},actor:member,schoolId:sid,classId:klass,allowEmpty:true,maxStudents:1500/* viewing never blocks: the 100-student cap applies when adding */});await verify();result={records:roster.students,hasMore:false,cursor:null}}if(epoch!==loadEpoch||!actor||auth?.currentUser?.uid!==actor.uid)return;const state=nextPageState(reset||klass!=='all'?[]:records,result.records,result.hasMore);records=[...state.records].sort(byClassList);cursor=result.cursor;hasMore=state.hasMore;$('exportExcel').disabled=hasMore||records.length===0;const tbody=$('students');clearProtectedRecordReview(root);tbody.replaceChildren();for(const [index,student] of records.entries()){const tr=document.createElement('tr');tr.dataset.studentId=student.id;for(const value of [index+1,student.rollNo||'—',studentDisplayName(student),student.class??student.className??'',student.studentIemisId??'—']){const td=document.createElement('td');td.textContent=String(value);tr.append(td)}const action=document.createElement('td');action.hidden=actor.role!=='school_admin';if(actor.role==='school_admin'){const button=document.createElement('button');button.type='button';button.textContent='Edit';button.className='record-edit';button.onclick=()=>{if(savingStudent||loading||actor?.role!=='school_admin'||auth?.currentUser?.uid!==actor.uid)return;editStudent={id:student.id,classId:student.class,name:student.name,profile:Object.fromEntries(EDITABLE_STUDENT_PROFILE_FIELDS.map(k=>[k,student[k]??'']))};for(const [key,input] of profileInputs){input.value=editStudent.profile[key];input.disabled=typeof editStudent.profile[key]!=='string';}existingElective.hidden=!['9','10'].includes(student.class);existingElective.replaceChildren();if(!existingElective.hidden){for(const [label,value] of [['Optional Subject I',student.optionalSubject1],['Optional Subject II',student.optionalSubject2]]){const row=document.createElement('p');row.textContent=label+': '+(value||'—');existingElective.append(row);}const note=document.createElement('small');note.textContent='पुरानो छनोट बदल्न अङ्क र नामावलीको सुरक्षित समीक्षा आवश्यक छ।';existingElective.append(note);}$('editIdentity').textContent=studentDisplayName(student)+' · Class '+student.class+(student.rollNo?' · Roll '+student.rollNo:'');$('editName').value=student.name??'';status('');if(!editNepali.disabled){const had=editNepali.value.trim();if(!had||had===nepaliName($('editName').value)){editNepali.value='';if(fillEditNepali()&&!had)status('नेपाली नाम English बाट बनाइएको छ। हिज्जे जाँचेर Update गर्नुहोस्।')}}workspace.show('edit',actor.role);$('editArea').scrollIntoView({block:'start'});$('editName').focus({preventScroll:true});};action.append(button);const remove=document.createElement('button');remove.type='button';remove.textContent='Delete';remove.className='record-delete-review';remove.onclick=()=>void openStudentDelete(student);action.append(remove)}tr.append(action);tbody.append(tr)}$('count').textContent=(klass==='all'?'All classes':'Class '+klass)+' · '+records.length+' students'+(state.hasMore?' (more available)':'');$('next').disabled=!state.hasMore;$('next').hidden=!state.hasMore;const missing=klass==='all'?0:withoutNepaliName(records).length;nepaliNames.hidden=!missing||actor.role!=='school_admin';nepaliNames.textContent=nepaliNamesButton(missing);status('');return true;}catch(e){if(epoch===loadEpoch&&active()){ $('next').disabled=true;$('next').hidden=true;$('exportExcel').disabled=true;records=[];cursor=null;hasMore=false;$('students').replaceChildren();$('count').textContent='पूर्ण सूची उपलब्ध भएन। Refresh गर्नुहोस्।';status('विद्यार्थी विवरण लोड भएन: '+neError(e))}}finally{if(epoch===loadEpoch)loading=false}}
function refreshList(){if(savingStudent||!actor)return;cancelStudentEdit();loadEpoch++;loading=false;cursor=null;records=[];hasMore=false;$('students').replaceChildren();$('count').textContent='Loading…';$('exportExcel').disabled=true;$('next').disabled=true;return load(true)}
$('refresh').onclick=refreshList;
workspace.classFilter.onchange=refreshList;
workspace.add.onclick=()=>{if(savingStudent||actor?.role!=='school_admin')return;cancelStudentEdit();$('newName').value='';for(const input of root.querySelectorAll('[data-student-field]'))input.value='';const klass=workspace.classFilter.value;if(klass!=='all')$('newClass').value=klass;status('');workspace.show('add',actor.role);void loadElectives();$('newName').focus();};
workspace.excel.onclick=()=>{if(savingStudent||actor?.role!=='school_admin')return;cancelStudentEdit();previewRequest++;resetImportReview();$('importXlsx').value='';$('importSummary').textContent='';status('');workspace.show('excel',actor.role);$('importXlsx').click();};
for(const button of workspace.backButtons)button.onclick=()=>{if(!savingStudent&&actor){previewRequest++;resetImportReview();resetElectives();cancelStudentEdit();workspace.show('list',actor.role);}};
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
nepaliNames.onclick=()=>{
 if(savingStudent||loading||actor?.role!=='school_admin'||auth?.currentUser?.uid!==actor.uid)return;
 const session=deleteSession(),{member,sid,check}=session,students=withoutNepaliName(records);if(!students.length)return;
 showNepaliNames({root,anchor:$('students').closest('table').parentElement,students,
  save:work=>runDelete(session,()=>work(async(s,studentNameNepali)=>{check();await renameStudentWithRosterManifest({db,api,auth,actor:member,schoolId:sid,studentId:s.id,name:s.name,profile:{studentNameNepali},expected:{classId:s.class,name:s.name,profile:{studentNameNepali:s.studentNameNepali??''}}})})),
  done:async(saved,failed)=>{check();await refreshList();check();status(saved+' विद्यार्थीको नेपाली नाम सुरक्षित भयो।'+(failed.length?' सुरक्षित नभएका: '+failed.join(', '):''))}});
};
$('cancelStudentEdit').onclick=()=>{if(!savingStudent)cancelStudentEdit()};
$('saveStudentEdit').onclick=async()=>{
 if(savingStudent||!editStudent||actor?.role!=='school_admin'||auth?.currentUser?.uid!==actor.uid)return;
 const original=editStudent,member=actor,sid=schoolId,epoch=loadEpoch,uid=actor.uid;
 const name=$('editName').value,profile=Object.fromEntries([...profileInputs].filter(([,input])=>!input.disabled).map(([key,input])=>[key,input.value]));
 if(!confirmSaveReview('Student: '+name+' | Class: '+original.classId+'\nपुराना अङ्क, कक्षा र पहिचान परिवर्तन हुँदैनन्।','Update'))return;
 let reopenList=false;
 savingStudent=true;status('विद्यार्थी विवरण सुरक्षित हुँदैछ…');
 for(const id of ['saveStudentEdit','cancelStudentEdit','createStudent','login','logout','refresh','next','studentClassFilter'])$(id).disabled=true;
 try{
  const saved=await renameStudentWithRosterManifest({db,api,auth,actor:member,schoolId:sid,studentId:original.id,name,profile,expected:{classId:original.classId,name:original.name,profile:original.profile}});
  // Classes 9/10: the optional-subject lists follow the new class version, so their marks stay open.
  let electivesReady=true;
  if(saved.manifestUpdated)try{await restampElectiveRosters({db,api,auth,actor:member,schoolId:sid,classId:original.classId,fromVersion:saved.version-1})}catch(e){electivesReady=false;console.error('V47 elective list carry-over failed',e)}
  if(actor!==member||schoolId!==sid||auth?.currentUser?.uid!==uid||loadEpoch!==epoch)return;
  // Keep the list hidden until fresh rows are available and the save lock is released.
  cancelStudentEdit();workspace.show('loading',member.role);reopenList=true;
  $('students').replaceChildren();$('count').textContent='Loading…';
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
 const input={name:$('newName').value,class:klass,...Object.fromEntries([...root.querySelectorAll('[data-student-field]')].map(field=>[field.dataset.studentField,field.value]))};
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
   if(!electiveScope||electiveScope.klass!==klass||electiveScope.member!==member||electiveScope.sid!==sid)throw Error('पहिले Assessment Settings बाट ऐच्छिक विषय सूची लोड गर्नुहोस्।');
   const currentRows=await readSchoolSubjectCatalog({db,api,actor:member,schoolId:sid,schoolClass:klass,assertCurrent});assertCurrent();
   electives=validateElectiveChoices(klass,electiveOptionsForClass(klass,currentRows),selected);
  }
  assertCurrent();
  if(!confirmSaveReview('Student: '+input.name+' | Class: '+klass)){status('Save cancelled.');return;}
  const result=await createSchoolStudent({db,api,auth,actor:member,schoolId:sid,input:{...input,...electives}});
  created=true;
  if(result.manifestUpdated)try{await followNewStudentElectives({db,api,auth,actor:member,schoolId:sid,classId:klass,fromVersion:result.rosterVersion-1})}catch(e){console.error('V47 elective list update after a new student failed',e)}
  assertCurrent();
  for(const select of electiveInputs.values())select.value='';
  $('newName').value='';for(const field of root.querySelectorAll('[data-student-field]'))field.value='';
  workspace.classFilter.value=klass;workspace.show('loading',member.role);reopenList=true;
  $('students').replaceChildren();$('count').textContent='Loading…';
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

// Every student of this school, read fresh from the server.
async function allStudents(check){
 const live=createSchoolStore({db,api:{...api,getDocs:api.getDocsFromServer},member:actor,schoolId,assertSession:check});
 return withClassRolls((await collectCompleteSchoolStudentExport({store:live,assertSession:check,toRow:x=>x})).rows);
}
async function requireAdmin(selectedSchool,uid,check){
 check();if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login समय समाप्त भयो');check();
 const freshSession=await verifySchoolSession({schoolId:selectedSchool,uid,readDocument:async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));check();return snap.exists()?snap.data():null;}});
 check();if(freshSession.role!=='school_admin')throw Error('School Admin permission changed');
}
async function planUpload(rows,member,sid,check){
 const electives={};
 for(const klass of ['9','10'])if(rows.some(r=>studentClassFromExcel(r.values.class)===klass&&(r.values.optionalSubject1||r.values.optionalSubject2)))
  electives[klass]=electiveOptionsForClass(klass,await readSchoolSubjectCatalog({db,api,actor:member,schoolId:sid,schoolClass:klass,assertCurrent:check}));
 return planStudentUpload({rows,schoolId:sid,existing:await allStudents(check),electives});
}
// Choosing the file only shows what it would do; nothing is saved yet.
$('importXlsx').onchange=async()=>{
 const request=++previewRequest,file=$('importXlsx').files?.[0];resetImportReview();
 if(!file||savingStudent||!active()||actor?.role!=='school_admin'||auth?.currentUser?.uid!==actor.uid||actor.schoolId!==schoolId){$('importSummary').textContent='';return}
 const epoch=loadEpoch,member=actor,sid=schoolId,uid=member.uid;
 const check=()=>{if(!active()||request!==previewRequest||epoch!==loadEpoch||actor!==member||schoolId!==sid||auth?.currentUser?.uid!==uid)throw Error('School or Excel changed')};
 $('importSummary').textContent='Excel जाँच हुँदैछ…';
 try{
  await requireAdmin(sid,uid,check);
  const rows=await readStudentFile(file);check();
  const plan=await planUpload(rows,member,sid,check);check();
  upload.show(plan);if(plan.add.length)reviewedImport={rows,check,member,sid,uid};
  $('importSummary').textContent=plan.add.length?'तल हेरेर ठीक भए थप्नुहोस्। अहिलेसम्म केही सुरक्षित भएको छैन।':plan.errors.length?'थप्न मिल्ने नयाँ विद्यार्थी छैन। Excel मा सच्याएर फेरि छान्नुहोस्।':plan.skip.length?'यो Excel का सबै विद्यार्थी पहिले नै दर्ता छन्।':'Excel मा विद्यार्थीको विवरण भेटिएन।';
 }catch(e){if(request===previewRequest&&active()){resetImportReview();$('importSummary').textContent=uploadError(e)}}
};
importSave.onclick=async()=>{
 const reviewed=reviewedImport;if(!reviewed||savingStudent||actor?.role!=='school_admin')return;
 const {rows,check,member,sid,uid}=reviewed;
 try{check()}catch{resetImportReview();return}
 if(!confirmSaveReview(importSave.textContent+'?\nपुराना विद्यार्थीको विवरण र अङ्क बदलिँदैनन्।'))return;
 const locked=[$('importXlsx'),importSave,...workspace.backButtons,workspace.classFilter,$('refresh'),$('next'),$('login'),$('logout')],before=locked.map(el=>[el,el.disabled]);
 savingStudent=true;for(const el of locked)el.disabled=true;
 let saved=0,total=0,electivesReady=true,failed=null,plan=null;const classes=new Set();
 try{
  await requireAdmin(sid,uid,check);$('importSummary').textContent='सुरक्षित हुँदैछ…';
  // Someone may have added students since the review: look again, and add only who is still new.
  plan=await planUpload(rows,member,sid,check);total=plan.add.length;
  if(!total)throw Error('नयाँ विद्यार्थी बाँकी छैन');
  // Each student is saved whole, together with the class list. If the network stops midway,
  // uploading the same file again adds only the ones that are left.
  for(const {student} of plan.add){
   check();const result=await createSchoolStudent({db,api,auth,actor:member,schoolId:sid,input:student});
   saved++;classes.add(student.class);
   if(result.manifestUpdated)try{await followNewStudentElectives({db,api,auth,actor:member,schoolId:sid,classId:student.class,fromVersion:result.rosterVersion-1})}catch(e){electivesReady=false;console.error('V47 elective list update after an Excel student failed',e)}
   check();$('importSummary').textContent=saved+' / '+total+' विद्यार्थी थपिए…';
  }
 }catch(e){failed=e;console.error('Student Excel upload stopped',e)}
 finally{savingStudent=false;if(active()&&actor===member&&schoolId===sid)for(const [el,disabled] of before)el.disabled=disabled}
 if(!active()||actor!==member||schoolId!==sid||auth?.currentUser?.uid!==uid)return;
 resetImportReview();$('importXlsx').value='';
 if(failed){$('importSummary').textContent=(saved?total+' मध्ये '+saved+' विद्यार्थी थपिए, त्यसपछि रोकियो: ':'विद्यार्थी थपिएनन्: ')+uploadError(failed)+(saved?'। बाँकी थप्न यही फाइल फेरि छान्नुहोस्; थपिइसकेका दोहोरिँदैनन्।':'। फाइल फेरि छान्नुहोस्।');return}
 workspace.classFilter.value=classes.size===1?[...classes][0]:'all';workspace.show('list',member.role);await refreshList();
 if(!active()||actor!==member||schoolId!==sid)return;
 status(saved+' नयाँ विद्यार्थी थपिए।'+(plan.errors.length?' सच्याउनुपर्ने '+plan.errors.length+' पङ्क्ति थपिएनन्।':'')+(electivesReady?'':' Marks Entry मा "ऐच्छिक सूची अद्यावधिक" थिच्नुहोस्।'));window.alert('Saved successfully.');
};
let schoolName='';const excelYear=()=>bsToday().slice(0,4);
$('sampleExcel').onclick=()=>{
 if(actor?.role!=='school_admin')return;
 downloadFile(studentSample(),'Students_Sample.xlsx');status('Excel Sample डाउनलोड भयो। भरेर "Excel Upload" थिच्नुहोस्।');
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
  const count=records.length,klass=workspace.classFilter.value;
  downloadFile(studentWorkbook(records,{klass,year:excelYear(),schoolName}),studentFileName(klass,excelYear()));
  status('कक्षा '+klass+' का '+count+' विद्यार्थीको विवरण Excel मा निस्कियो।');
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
   store:selectedStore,assertSession,toRow:x=>x,
   onProgress:count=>{assertSession();status('विद्यालयका '+count+' विद्यार्थी Excel Export का लागि जाँचिँदैछन्।');}
  });
  assertSession();
  // Reverify live membership after the potentially long multi-page query.
  const after=await verifySchoolSession({schoolId:selectedSchool,uid,readDocument});
  assertSession();
  if(after.role!==before.role)throw new Error('विद्यालय अनुमति परिवर्तन भयो।');
  downloadFile(studentWorkbook(withClassRolls(result.rows),{year:excelYear(),schoolName}),studentFileName('All',excelYear()));
  status('सबै '+result.count+' विद्यार्थीको विवरण Excel मा निस्कियो।');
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
