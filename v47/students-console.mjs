import {neError} from './nepali-feedback.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
import {connectSchoolFirebase,startVerifiedSchoolActivity,bindVerifiedModuleActivity} from './school-firebase-client.mjs';
import {createSchoolStore} from './firestore-adapter.mjs';
import {createSchoolStudent} from './student-service.mjs';
import {STUDENT_OPTIONAL_FIELDS} from './student-validation.mjs';
import {validateSchoolId} from './school-paths.mjs';
import {nextPageState} from './pagination.mjs';
import {excelWorkbook} from './excel-workbook.mjs';
import {STUDENT_EXCEL_HEADERS,studentExcelRow} from './v46-student-excel-schema.mjs';
import {mapV46StudentExcelRows} from './v46-student-import-mapping.mjs';
import {parsePastedStudentTable} from './pasted-student-table.mjs';
import {checkExistingStudentIemisIds} from './student-import-duplicate-preflight.mjs';
import {readV47StudentXlsx} from './read-v47-student-xlsx.mjs';
import {collectCompleteSchoolStudentExport} from './complete-school-student-excel.mjs';
const requestedSchool=new URL(location.href).searchParams.get('schoolId');
const optionalFields=Object.keys(STUDENT_OPTIONAL_FIELDS).filter(key=>key!=='rollNo');
for(const key of optionalFields){const label=document.createElement('label');label.textContent=key.replace(/([A-Z])/g,' $1').replace(/^./,x=>x.toUpperCase());const input=document.createElement('input');input.dataset.studentField=key;input.maxLength=STUDENT_OPTIONAL_FIELDS[key];label.append(input);document.getElementById('additionalStudentFields').append(label)}
const $=id=>document.getElementById(id);const status=msg=>{$('message').textContent=msg};let auth,authSdk,db,api,store,cursor=null,records=[],schoolId=null,loadEpoch=0,actor=null,loading=false,savingStudent=false,hasMore=false,previewRequest=0,exportingAllStudents=false;
function clear(){previewRequest++;$('previewImport').disabled=false;loadEpoch++;hasMore=false;$('exportExcel').disabled=true;$('exportAllExcel').disabled=true;loading=false;actor=null;$('createArea').hidden=true;$('importArea').hidden=true;$('iemisPreviewLink').href='./student-import-preview.html';$('importResults').replaceChildren();$('importSummary').textContent='';store=null;cursor=null;records=[];schoolId=null;$('students').replaceChildren();$('recordsArea').hidden=true;$('next').disabled=true;$('count').textContent='';}
$('connect').onclick=async()=>{try{({auth,authSdk,db,api}=await connectSchoolFirebase());authSdk.onAuthStateChanged(auth,user=>{if(actor&&user?.uid!==actor.uid){clear();$('logout').disabled=true;status('प्रयोगकर्ता सत्र परिवर्तन भयो। विद्यार्थी विवरण हटाइएको छ। पुनः लगइन गर्नुहोस्।')}});$('connect').disabled=true;$('login').disabled=false;if(requestedSchool){try{$('schoolId').value=validateSchoolId(requestedSchool);if(auth.currentUser)queueMicrotask(()=>$('login').click())}catch(e){status('विद्यालय छनोट अमान्य: '+neError(e))}}status('V47 मा जडान भयो।');}catch(e){status(neError(e))}};
$('login').onclick=async()=>{clear();const attempt=loadEpoch;try{schoolId=validateSchoolId($('schoolId').value.trim());const freshSignIn=!auth.currentUser;const credential=freshSignIn?await authSdk.signInWithEmailAndPassword(auth,$('email').value,$('password').value):{user:auth.currentUser};$('password').value='';const uid=credential.user.uid;const selectedSchool=schoolId;const session=await verifySchoolSession({schoolId:selectedSchool,uid,readDocument:async path=>{const snap=await api.getDoc(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null;}});if(attempt!==loadEpoch||auth.currentUser?.uid!==uid||schoolId!==selectedSchool)throw new Error('Authentication changed during verification');const school=await api.getDoc(api.doc(db,'schools',selectedSchool));if(attempt!==loadEpoch||!school.exists()||school.data().active!==true||auth.currentUser?.uid!==uid)throw new Error('School inactive or unavailable');const member={uid,role:session.role,active:true,schoolId:selectedSchool};actor=member;if(freshSignIn)startVerifiedSchoolActivity();{const activityMember=actor;bindVerifiedModuleActivity(activityMember,()=>actor===activityMember&&auth?.currentUser?.uid===activityMember.uid);}$('createArea').hidden=member.role!=='school_admin';$('importArea').hidden=member.role!=='school_admin';$('iemisPreviewLink').href='./student-import-preview.html?schoolId='+encodeURIComponent(selectedSchool);store=createSchoolStore({db,api,member,schoolId,assertSession:()=>{if(auth?.currentUser?.uid!==uid||actor!==member||schoolId!==selectedSchool)throw new Error('School session changed; sign in again');}});$('heading').textContent='Students — '+String(school.data().name??schoolId);$('recordsArea').hidden=false;$('logout').disabled=false;$('exportAllExcel').disabled=false;await load(true);}catch(e){if(attempt===loadEpoch){clear();try{if(auth?.currentUser)await authSdk.signOut(auth)}catch{}status(neError(e))}}};
$('logout').onclick=async()=>{if(savingStudent){status('विद्यार्थी विवरण सुरक्षित गर्ने प्रक्रिया पूरा भएपछि लगआउट गर्नुहोस्।');return}clear();try{await authSdk.signOut(auth);$('logout').disabled=true;status('सफलतापूर्वक लगआउट भयो।')}catch(e){status(neError(e))}};
async function load(reset=false){if(!store||loading)return;const epoch=loadEpoch;loading=true;$('next').disabled=true;$('exportExcel').disabled=true;try{const result=await store.listPage('students',{pageSize:50,cursor:reset?null:cursor});if(epoch!==loadEpoch||!actor||auth?.currentUser?.uid!==actor.uid)return;const state=nextPageState(reset?[]:records,result.records,result.hasMore);records=state.records;cursor=result.cursor;hasMore=state.hasMore;$('exportExcel').disabled=hasMore||records.length===0;const tbody=$('students');tbody.replaceChildren();for(const student of records){const tr=document.createElement('tr');for(const value of [student.id,student.name??student.studentName??'',student.class??student.className??'',student.rollNo??student.roll??'']){const td=document.createElement('td');td.textContent=String(value);tr.append(td)}tbody.append(tr)}$('count').textContent=records.length+' students loaded';$('next').disabled=!state.hasMore;status('विद्यार्थी विवरण लोड भयो: '+schoolId);}catch(e){if(epoch===loadEpoch){$('next').disabled=true;$('exportExcel').disabled=true;status('विद्यार्थी विवरण लोड भएन: '+neError(e))}}finally{if(epoch===loadEpoch)loading=false}}
$('refresh').onclick=()=>{loadEpoch++;loading=false;cursor=null;records=[];hasMore=false;$('exportExcel').disabled=true;load(true)};
$('next').onclick=()=>load(false);

$('createStudent').onclick=async()=>{if(savingStudent)return;try{if(actor?.role!=='school_admin'||auth?.currentUser?.uid!==actor.uid||actor.schoolId!==schoolId)throw new Error('School Admin sign-in required');const button=$('createStudent');savingStudent=true;button.disabled=true;$('logout').disabled=true;$('login').disabled=true;try{const selectedActor=actor,selectedSchool=schoolId,uid=auth.currentUser.uid;const freshSession=await verifySchoolSession({schoolId:selectedSchool,uid,readDocument:async path=>{const snap=await api.getDoc(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null;}});if(freshSession.role!=='school_admin'||actor!==selectedActor||schoolId!==selectedSchool||auth.currentUser?.uid!==uid)throw new Error('School Admin permission changed before save');const result=await createSchoolStudent({db,api,auth,actor,schoolId,input:{name:$('newName').value,class:$('newClass').value,rollNo:$('newRoll').value,...Object.fromEntries([...document.querySelectorAll('[data-student-field]')].map(input=>[input.dataset.studentField,input.value]))}});$('newName').value='';$('newRoll').value='';for(const input of document.querySelectorAll('[data-student-field]'))input.value='';loadEpoch++;loading=false;cursor=null;records=[];await load(true);status('विद्यार्थी विवरण सुरक्षित भयो: '+result.id)}finally{savingStudent=false;button.disabled=false;$('logout').disabled=false;$('login').disabled=false}}catch(e){status('विद्यार्थी विवरण सुरक्षित भएन: '+neError(e))}};


$('previewImport').onclick=async()=>{
 const request=++previewRequest;
 $('importResults').replaceChildren();$('importSummary').textContent='';
 try{
  if(actor?.role!=='school_admin'||auth?.currentUser?.uid!==actor.uid||actor.schoolId!==schoolId)throw new Error('School Admin sign-in required');
  const file=$('importXlsx').files?.[0];
  const cells=file?await readV47StudentXlsx(file):parsePastedStudentTable($('importPaste').value);
  const report=mapV46StudentExcelRows({headers:cells[0],rows:cells.slice(1),schoolId});
  const epoch=loadEpoch,selectedActor=actor,selectedSchool=schoolId,uid=auth.currentUser.uid;
  $('previewImport').disabled=true;
  let existing={duplicates:[],scanned:0};
  try{
   const freshSession=await verifySchoolSession({schoolId:selectedSchool,uid,readDocument:async path=>{
    const snap=await api.getDoc(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null;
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
 }catch(e){if(request===previewRequest){$('importSummary').textContent='पूर्वावलोकन अस्वीकृत: '+neError(e);status('पूर्वावलोकन असफल: '+neError(e))}}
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
   const snap=await api.getDoc(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null;
  }});
  if(epoch!==loadEpoch||auth?.currentUser?.uid!==uid||schoolId!==selectedSchool||!actor||hasMore||loading||savingStudent)throw new Error('School access or loaded records changed');
  const rows=records.map(studentExcelRow);
  downloadExcel(excelWorkbook(STUDENT_EXCEL_HEADERS,rows,{sheetName:'Students'}),'smss-v47-students-'+selectedSchool+'.xlsx');
  status('Exported '+rows.length+' loaded student records to Excel. Not a complete school backup.');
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
  const snap=await api.getDoc(api.doc(db,...path.split('/')));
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
if(requestedSchool)queueMicrotask(()=>$('connect').click());
