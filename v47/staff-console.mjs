import {requestPermanentDeleteReview,requestPermanentDeleteExecution} from './delete-review-client.mjs';
import {setRevisionAction} from './save-control-presentation.mjs';
import {showProtectedRecordReview,clearProtectedRecordReview} from './native-academic-presentation.mjs';
import {neError,confirmSaveReview} from './nepali-feedback.mjs';
import {connectSchoolFirebase,startVerifiedSchoolActivity,enforceSchoolIdle,bindVerifiedModuleActivity} from './school-firebase-client.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
import {validateSchoolId,schoolRouteHint} from './school-paths.mjs';
import {createSchoolStore} from './firestore-adapter.mjs';
import {collectCompleteSchoolStaffExport} from './complete-school-staff-excel.mjs';
import {V46_STAFF_EXCEL_HEADERS,v46StaffExcelRow} from './v46-staff-excel-schema.mjs';
import {readStaffFile,planStaffUpload,staffSample,staffWorkbook} from './staff-excel-upload.mjs';
import {downloadFile} from './record-excel-file.mjs';
import {uploadPanel,uploadError,UPLOAD_STYLE} from './excel-upload-panel.mjs';
import {staffEditSnapshot,saveStaffProfile,STAFF_EDIT_FIELDS} from './staff-profile-edit.mjs';
import {importNewStaff} from './staff-import-save.mjs';
import {APPOINTMENT_TYPES} from './staff-appointment-types.mjs';
import {manualStaffImportCells} from './manual-staff-registration.mjs';
import {narrowNamesOnScroll} from './narrow-names.mjs';
import {pairNameFields,isEnglishName} from './nepali-name.mjs';
export function mountStaff({root=document,connection=null,requestedSchool=schoolRouteHint(location.search),expectedRole=null,isCurrent=()=>true}={}){
let disposed=false,unsubscribe=null,connecting=false;
const active=()=>!disposed&&isCurrent();
const $=id=>root.getElementById(id);
for(const name of Object.values(APPOINTMENT_TYPES)){const o=document.createElement('option');o.value=name;$('staffAppointmentTypes').append(o);}
for(const [id,name] of Object.entries(APPOINTMENT_TYPES)){const o=document.createElement('option');o.value=id;o.textContent=name;$('manualStaffAppointment').append(o);}
let auth,authSdk,db,api,actor=null,store=null,schoolId=null,epoch=0,busy=false,loading=false,exporting=false,previewBusy=false,previewToken=0,cursor=null,seen=new Set(),hasMore=false;
setRevisionAction($('saveStaffEdit'),1,'staff details');
pairNameFields($('manualStaffName'),$('manualStaffNepali'),s=>{$('manualStaffStatus').textContent=s});
const editNames=pairNameFields($('editStaff-nameEnglish'),$('editStaff-nameNepali'),s=>{$('staffEditStatus').textContent=s});
const ENGLISH_NAME_NEEDED='Name (English) मा English अक्षरमा नाम लेख्नुहोस्।';
let reviewedRows=null,importing=false,editing=false,editState=null;
function clearEdit(){editState=null;$('saveStaffEdit').disabled=true;$('editStaffId').value='';for(const k of STAFF_EDIT_FIELDS)$('editStaff-'+k).value='';$('staffEditStatus').textContent='';}
const upload=uploadPanel({rows:$('staffImportRows'),counts:$('staffImportArea').querySelector('.upload-counts'),save:$('saveStaffImport'),noun:'कर्मचारी'});
const clearImport=()=>{reviewedRows=null;upload.clear();};
// One screen at a time: the list, the add form, the edit form or the Excel upload.
const SCREENS={list:'records',add:'staffAddArea',edit:'staffEditArea',excel:'staffImportArea'};
function show(name){
 const admin=actor?.role==='school_admin';
 for(const [key,id] of Object.entries(SCREENS))$(id).hidden=key!==name||key!=='list'&&!admin;
 for(const id of ['addStaffAction','staffExcelAction','downloadStaffTemplate','staffActionHeader'])$(id).hidden=!admin;
}
const waiting=()=>busy||loading||exporting||importing||editing||previewBusy;
$('addStaffAction').onclick=()=>{if(waiting()||actor?.role!=='school_admin')return;$('manualStaffStatus').textContent='';status('');show('add');$('manualStaffId').focus()};
$('staffExcelAction').onclick=()=>{if(waiting()||actor?.role!=='school_admin')return;clearImport();$('staffImportFile').value='';$('staffImportSummary').textContent='';status('');show('excel');$('staffImportFile').click()};
for(const back of root.querySelectorAll('.staff-back'))back.onclick=()=>{if(waiting()||!actor)return;previewToken++;clearImport();clearEdit();show('list')};
// The Admin's list shows every detail of a person on one line, and what is still to fill in.
const DETAIL_COLUMNS=[['स्थिति'],['Appointment Type',6,true],['Appointment Date (BS)',5,true],['Qualification',7,true],['Subject',8],['Phone',9,true],['Permanent Address',3],['Status',10]];
const staffTable=$('staffRows').closest('table');
{const style=document.createElement('style');style.textContent='.staff-lines{width:auto;min-width:100%;border-collapse:separate;border-spacing:0}.staff-lines th,.staff-lines td{white-space:nowrap;vertical-align:middle;padding:6px 10px}.staff-lines .who{position:sticky;left:0;z-index:1;background:#fff;font-weight:600;box-shadow:inset -2px 0 #b8c8d8}.staff-lines button{min-height:36px;margin:0 4px 0 0;padding:5px 10px;font-size:13px;white-space:nowrap}.staff-lines .ok{color:#15803d;font-weight:600}.staff-lines .todo{color:#b45309;font-weight:600}@media(max-width:700px){.staff-lines td.who{max-width:42vw;overflow:hidden;text-overflow:ellipsis}}.staff-back{background:#fff;color:#175e9e;border-color:#a7bed6;margin:0 0 12px}'+UPLOAD_STYLE;staffTable.before(style);staffTable.classList.add('staff-lines');narrowNamesOnScroll(staffTable.parentElement,'.who');staffTable.querySelectorAll('thead th')[1].classList.add('who');}
function showDetailColumns(on){
 for(const th of staffTable.querySelectorAll('th[data-detail]'))th.remove();
 if(on)for(const [label] of DETAIL_COLUMNS){const th=document.createElement('th');th.dataset.detail='';th.textContent=label;$('staffActionHeader').before(th)}
}
function detailCells(fields){
 const names=['Name (English)','नाम (नेपाली)','Position'],missing=[2,1,4].map((k,i)=>fields[k]?'':names[i]).filter(Boolean).concat(DETAIL_COLUMNS.filter(([,k,need])=>need&&!fields[k]).map(([label])=>label));
 return DETAIL_COLUMNS.map(([label,k,need])=>{
  const td=document.createElement('td');td.dataset.label=label;
  if(k===undefined){td.className=missing.length?'todo':'ok';td.textContent=missing.length?'⚠ '+missing.length+' बाँकी':'✓ मिलेको';td.title=missing.join(', ')}
  else{const value=String(fields[k]??'');td.textContent=k===6?APPOINTMENT_TYPES[value]??value:value;if(need&&!value){td.className='todo';td.textContent='भर्न बाँकी'}}
  return td;
 });
}
const status=s=>{if(active())$('message').textContent=s;};
const readDocument=async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null;};
function reset(){
 epoch++;previewToken++;clearImport();clearEdit();actor=null;show(null);showDetailColumns(false);
 $('staffImportFile').value='';$('manualStaffForm').reset();$('manualStaffStatus').textContent='';
 $('staffImportSummary').textContent='';store=null;schoolId=null;cursor=null;seen=new Set();hasMore=false;loading=false;
 clearProtectedRecordReview(root);$('staffRows').replaceChildren();$('count').textContent='';
 $('next').disabled=true;$('exportAll').disabled=true;$('logout').disabled=true;
}
const assertCurrent=(token,selectedActor,selectedStore,selectedSchool,uid)=>{
 if(!active()||token!==epoch||!selectedActor||actor!==selectedActor||store!==selectedStore||
    schoolId!==selectedSchool||auth?.currentUser?.uid!==uid)
  throw new Error('विद्यालय वा Login परिवर्तन भयो। फेरि प्रमाणित गर्नुहोस्।');
};
$('connect').onclick=async()=>{
 if(!active()||auth||connecting)return;connecting=true;
 try{
  const connected=connection??await connectSchoolFirebase();if(!active())return;
  ({auth,authSdk,db,api}=connected);
  unsubscribe=authSdk.onAuthStateChanged(auth,user=>{
   if(!active())return;
   if(actor&&user?.uid!==actor.uid){reset();status('Login फेरिएको छ। पुनः Login गर्नुहोस्।');}
  });
  $('connect').disabled=true;$('login').disabled=false;
  if(requestedSchool){
   try{$('schoolId').value=validateSchoolId(requestedSchool);if(auth.currentUser)queueMicrotask(()=>{if(active())$('login').click()});}
   catch(e){status('विद्यालय छनोट अमान्य: '+neError(e));}
  }else status(auth.currentUser?'Loading…':'School Login प्रमाणित गर्नुहोस्।');
 }catch(e){status('जडान असफल: '+neError(e))}finally{connecting=false}
};
$('login').onclick=async()=>{
 if(!active()||!auth||busy||loading||exporting||importing||editing||previewBusy)return;
 reset();const request=epoch;busy=true;$('login').disabled=true;
 try{
  const selectedSchool=validateSchoolId($('schoolId').value.trim());
  if(connection&&selectedSchool!==requestedSchool)throw Error('Dashboard school changed');
  const freshSignIn=!auth.currentUser;if(connection&&freshSignIn)throw Error('Dashboard login required');
  if(!freshSignIn&&!await enforceSchoolIdle(auth,authSdk))throw Error('School session expired');
  const credential=freshSignIn?await authSdk.signInWithEmailAndPassword(auth,$('email').value,$('password').value):{user:auth.currentUser};
  $('password').value='';const uid=credential.user.uid;
  const session=await verifySchoolSession({schoolId:selectedSchool,uid,readDocument});
  const school=await readDocument('schools/'+selectedSchool);
  if(!active()||request!==epoch||auth.currentUser?.uid!==uid||(expectedRole&&session.role!==expectedRole)||school?.active!==true||school?.id!==selectedSchool)
   throw new Error('विद्यालय वा Login प्रमाणित भएन।');
  const member={uid,schoolId:selectedSchool,role:session.role,active:true};
  const selectedStore=createSchoolStore({db,api,member,schoolId:selectedSchool,
   assertSession:()=>{if(request!==epoch||auth?.currentUser?.uid!==uid||actor!==member||schoolId!==selectedSchool)throw new Error('School session changed')}});
  actor=member;schoolId=selectedSchool;store=selectedStore;
  if(freshSignIn)startVerifiedSchoolActivity();{const activityMember=actor;bindVerifiedModuleActivity(activityMember,()=>active()&&actor===activityMember&&auth?.currentUser?.uid===activityMember.uid);}
  $('heading').textContent='Teacher / Staff — '+String(school.name??selectedSchool);
  show('list');showDetailColumns(member.role==='school_admin');$('logout').disabled=false;$('exportAll').disabled=false;
  busy=false;await loadPage(true);
 }catch(e){
  if(active()&&request===epoch){reset();try{if(!connection&&auth?.currentUser)await authSdk.signOut(auth)}catch{}status('Login असफल: '+neError(e))}
 }finally{busy=false;$('login').disabled=!auth}
};
$('logout').onclick=async()=>{
 if(!active()||connection)return;
 reset();
 try{if(auth)await authSdk.signOut(auth);status('Logout सफल भयो।')}
 catch(e){status('Logout असफल: '+neError(e))}
};
async function loadPage(resetPage=false){
 if(!actor||!store||loading||exporting)return;
 const token=epoch,selectedActor=actor,selectedStore=store,selectedSchool=schoolId,uid=actor.uid;
 loading=true;$('next').disabled=true;$('refresh').disabled=true;
 try{
  const next=await selectedStore.listPage('staff',{pageSize:50,cursor:resetPage?null:cursor});
  assertCurrent(token,selectedActor,selectedStore,selectedSchool,uid);
  if(resetPage){clearProtectedRecordReview(root);$('staffRows').replaceChildren();seen=new Set();}
  for(const item of next.records){
   if(seen.has(item.id))throw new Error('Duplicate staff page: refresh required');
   seen.add(item.id);
   const fields=v46StaffExcelRow(item),tr=document.createElement('tr');
   for(const value of [fields[0],fields[2],fields[1],fields[4],item.email??item.emailId??'']){
    const td=document.createElement('td');td.textContent=String(value??'');tr.append(td);
   }
   tr.children[1].classList.add('who');
   if(selectedActor.role==='school_admin'){tr.append(...detailCells(fields));for(const td of [...tr.children].slice(1,4))if(!td.textContent){td.classList.add('todo');td.textContent='भर्न बाँकी'}}
   if(selectedActor.role==='school_admin'){const td=document.createElement('td'),button=document.createElement('button');button.type='button';button.textContent='Edit';button.className='record-edit';button.onclick=()=>openEdit(item.id);td.append(button);const remove=document.createElement('button');remove.type='button';remove.textContent='Delete review';remove.className='record-delete-review';remove.onclick=()=>{if(editing||importing||previewBusy||!active()||actor!==selectedActor||auth?.currentUser?.uid!==uid||actor.role!=='school_admin')return;showProtectedRecordReview({root,anchor:$('staffRows').closest('table').parentElement,operation:'Delete',recordLabel:String(fields[2]??item.id),reason:'कर्मचारीको Login, जिम्मेवारी, हाजिरी र तलबसँगको सम्बन्ध सुरक्षित राख्नुपर्ने भएकाले सीधा Delete बन्द छ।',loadImpact:signal=>requestPermanentDeleteReview({auth,schoolId:selectedSchool,kind:'staff',targetId:item.id,signal,assertCurrent:()=>assertCurrent(token,selectedActor,selectedStore,selectedSchool,uid)}),confirmationText:'DELETE STAFF '+selectedSchool+'/'+item.id,executeDelete:(review,typedConfirmation,signal)=>requestPermanentDeleteExecution({auth,signal,schoolId:selectedSchool,kind:'staff',targetId:item.id,reviewFingerprint:review.reviewFingerprint,typedConfirmation,assertCurrent:()=>assertCurrent(token,selectedActor,selectedStore,selectedSchool,uid)})});};td.append(remove);tr.append(td)}
   $('staffRows').append(tr);
  }
  cursor=next.cursor;hasMore=next.hasMore;
  $('count').textContent='जम्मा '+seen.size+' जना'+(hasMore?' देखाइयो; बाँकीका लागि Load more थिच्नुहोस्':'');
  $('next').hidden=!hasMore;status('');
 }catch(e){if(token===epoch){hasMore=false;$('next').disabled=true;status('Staff विवरण लोड भएन: '+neError(e))}}
 finally{if(token===epoch){loading=false;$('refresh').disabled=false;$('next').disabled=!hasMore;$('exportAll').disabled=!actor||exporting;}}
}
async function openEdit(id){
 if(editing||importing||previewBusy||actor?.role!=='school_admin')return;
 clearEdit();const token=epoch,selectedActor=actor,selectedStore=store,selectedSchool=schoolId,uid=actor.uid;
 const check=()=>assertCurrent(token,selectedActor,selectedStore,selectedSchool,uid);
 editing=true;
 try{
  if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login expired');check();
  const record=await readDocument('schools/'+selectedSchool+'/staff/'+id);check();
  if(record?.schoolId!==selectedSchool)throw Error('Staff record unavailable');
  const expected=staffEditSnapshot(record);
  editState={id,expected,token,selectedActor,selectedStore,selectedSchool,uid};
  $('editStaffId').value=expected.staffId;
  for(const k of STAFF_EDIT_FIELDS)$('editStaff-'+k).value=expected.values[k];
  $('editStaff-email').readOnly=expected.linked;
  show('edit');$('saveStaffEdit').disabled=false;
  $('staffEditStatus').textContent=expected.linked?'जोडिएको खाताको इमेल परिवर्तन गर्न मिल्दैन।':'कर्मचारी विवरण सम्पादन गरी सुरक्षित गर्नुहोस्।';
  const nameNote=editNames.open();if(nameNote)$('staffEditStatus').textContent+=' '+nameNote;
  $('staffEditArea').scrollIntoView({block:'start'});
 }catch(e){if(token===epoch)status('Staff विवरण सम्पादन गर्न मिलेन: '+neError(e))}
 finally{editing=false}
}
$('cancelStaffEdit').onclick=()=>{if(!editing){clearEdit();show('list')}};
$('saveStaffEdit').onclick=async()=>{
 if(editing||!editState||actor?.role!=='school_admin')return;
 const {id,expected,token,selectedActor,selectedStore,selectedSchool,uid}=editState;
 const check=()=>assertCurrent(token,selectedActor,selectedStore,selectedSchool,uid);
 if(!isEnglishName($('editStaff-nameEnglish').value)){$('staffEditStatus').textContent=ENGLISH_NAME_NEEDED;$('editStaff-nameEnglish').focus();return}
 if(!confirmSaveReview('Staff ID: '+id+'\nकर्मचारी विवरण पुनः जाँच गर्नुहोस्।','Update'))return;
 const values=Object.fromEntries(STAFF_EDIT_FIELDS.map(k=>[k,$('editStaff-'+k).value]));
 editing=true;$('saveStaffEdit').disabled=true;$('cancelStaffEdit').disabled=true;
 try{
  if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login expired');check();
  await saveStaffProfile({db,api,actor:selectedActor,schoolId:selectedSchool,id,expected,values,confirmed:true,assertCurrent:check});
  check();clearEdit();show('list');await loadPage(true);status('कर्मचारी विवरण सुरक्षित भयो।');if(active())window.alert('Updated successfully.');
 }catch(e){if(token===epoch){clearEdit();show('list');status('सम्पादन पुष्टि भएन: '+neError(e)+'। सूची पुनः लोड गरी जाँच्नुहोस्।')}}
 finally{editing=false;$('cancelStaffEdit').disabled=false}
};
$('downloadStaffTemplate').onclick=()=>{
 if(actor?.role!=='school_admin'||!actor.active)return;
 downloadFile(staffSample(),'Teacher-Staff-Sample.xlsx');status('Excel Sample डाउनलोड भयो। भरेर "Excel Upload" थिच्नुहोस्।');
};
// Every staff record of this school, read fresh from the server.
async function allStaff(check,toRow=x=>x){
 const live=createSchoolStore({db,api:{...api,getDocs:api.getDocsFromServer},member:actor,schoolId,assertSession:check});
 return (await collectCompleteSchoolStaffExport({store:live,assertSession:check,toRow})).rows;
}
async function requireAdmin(selectedSchool,uid,check){
 check();if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login समय समाप्त भयो');check();
 const session=await verifySchoolSession({schoolId:selectedSchool,uid,readDocument});check();
 if(session.role!=='school_admin')throw Error('School Admin permission required');
}
// Choosing the file only shows what it would do; nothing is saved yet.
$('staffImportFile').onchange=async()=>{
 clearImport();const review=++previewToken,file=$('staffImportFile').files?.[0];
 if(!file||importing||actor?.role!=='school_admin'){$('staffImportSummary').textContent='';return}
 const token=epoch,selectedActor=actor,selectedStore=store,selectedSchool=schoolId,uid=actor.uid;
 const check=()=>{assertCurrent(token,selectedActor,selectedStore,selectedSchool,uid);if(review!==previewToken)throw Error('Excel selection changed')};
 previewBusy=true;$('staffImportSummary').textContent='Excel जाँच हुँदैछ…';
 try{
  await requireAdmin(selectedSchool,uid,check);
  const rows=await readStaffFile(file);check();
  const plan=await planStaffUpload({rows,existing:await allStaff(check)});check();
  upload.show(plan);if(plan.add.length)reviewedRows=rows;
  $('staffImportSummary').textContent=plan.add.length?'तल हेरेर ठीक भए थप्नुहोस्। अहिलेसम्म केही सुरक्षित भएको छैन।':plan.errors.length?'थप्न मिल्ने नयाँ कर्मचारी छैन। Excel मा सच्याएर फेरि छान्नुहोस्।':plan.skip.length?'यो Excel का सबै कर्मचारी पहिले नै दर्ता छन्।':'Excel मा कर्मचारीको विवरण भेटिएन।';
 }catch(e){if(token===epoch&&review===previewToken){clearImport();$('staffImportSummary').textContent=uploadError(e)}}
 finally{if(review===previewToken||token!==epoch)previewBusy=false}
};
$('saveStaffImport').onclick=async()=>{
 if(importing||previewBusy||!reviewedRows||actor?.role!=='school_admin')return;
 const rows=reviewedRows,token=epoch,review=previewToken,selectedActor=actor,selectedStore=store,selectedSchool=schoolId,uid=actor.uid;
 if(!confirmSaveReview($('saveStaffImport').textContent+'?\nपुराना कर्मचारीको विवरण र Login खाता बदलिँदैनन्।'))return;
 importing=true;$('saveStaffImport').disabled=true;$('staffImportFile').disabled=true;$('login').disabled=true;$('logout').disabled=true;
 const check=()=>{assertCurrent(token,selectedActor,selectedStore,selectedSchool,uid);if(review!==previewToken)throw Error('Excel selection changed')};
 try{
  await requireAdmin(selectedSchool,uid,check);$('staffImportSummary').textContent='सुरक्षित हुँदैछ…';
  // Someone may have added staff since the review: look again, and add only what is still new.
  const plan=await planStaffUpload({rows,existing:await allStaff(check)});check();
  if(!plan.add.length)throw Error('नयाँ कर्मचारी बाँकी छैन');
  const liveStore=createSchoolStore({db,api:{...api,getDocs:api.getDocsFromServer},member:selectedActor,schoolId:selectedSchool,assertSession:check});
  const saved=await importNewStaff({db,api,actor:selectedActor,schoolId:selectedSchool,cells:[[...V46_STAFF_EXCEL_HEADERS],...plan.add.map(x=>x.cells)],store:liveStore,confirmed:true,assertCurrent:check});
  check();clearImport();$('staffImportFile').value='';show('list');await loadPage(true);
  status(saved.count+' नयाँ कर्मचारी थपिए।'+(plan.errors.length?' सच्याउनुपर्ने '+plan.errors.length+' पङ्क्ति थपिएनन्।':''));window.alert('Saved successfully.');
 }catch(e){if(token===epoch&&actor===selectedActor){clearImport();$('staffImportFile').value='';$('staffImportSummary').textContent='कर्मचारी थपिएनन्: '+uploadError(e)+'। फाइल फेरि छान्नुहोस्।'}}
 finally{importing=false;$('staffImportFile').disabled=false;$('login').disabled=!auth;$('logout').disabled=!actor}
};
$('manualStaffForm').onsubmit=async e=>{
 e.preventDefault();
 if(importing||previewBusy||editing||busy||loading||exporting||actor?.role!=='school_admin'||!actor.active)return;
 const token=epoch,selectedActor=actor,selectedStore=store,selectedSchool=schoolId,uid=actor.uid;
 const check=()=>assertCurrent(token,selectedActor,selectedStore,selectedSchool,uid);
 if(!isEnglishName($('manualStaffName').value)){$('manualStaffStatus').textContent=ENGLISH_NAME_NEEDED;$('manualStaffName').focus();return}
 let cells;
 try{cells=manualStaffImportCells({schoolId:selectedSchool,fields:{employeeId:$('manualStaffId').value,nameEnglish:$('manualStaffName').value,nameNepali:$('manualStaffNepali').value,appointment:$('manualStaffAppointment').value,level:$('manualStaffLevel').value,date:$('manualStaffDate').value,address:$('manualStaffAddress').value,qualification:$('manualStaffQualification').value,subject:$('manualStaffSubject').value,phone:$('manualStaffPhone').value}});}
 catch(e){$('manualStaffStatus').textContent=neError(e);return;}
 if(!confirmSaveReview('Staff: '+$('manualStaffName').value+' | ID: '+$('manualStaffId').value+'\nपुराना कर्मचारी र Login account परिवर्तन हुँदैनन्।'))return;
 importing=true;clearImport();$('manualStaffSave').disabled=true;$('staffImportFile').disabled=true;$('login').disabled=true;$('logout').disabled=true;
 try{
  check();if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login समय समाप्त भयो');
  const fresh=await verifySchoolSession({schoolId:selectedSchool,uid,readDocument});check();if(fresh.role!=='school_admin')throw Error('School Admin permission required');
  const liveStore=createSchoolStore({db,api:{...api,getDocs:api.getDocsFromServer},member:selectedActor,schoolId:selectedSchool,assertSession:check});
  const saved=await importNewStaff({db,api,actor:selectedActor,schoolId:selectedSchool,cells,store:liveStore,confirmed:true,assertCurrent:check});
  check();if(saved.count!==1)throw Error('Staff save not verified');
  $('manualStaffForm').reset();show('list');await loadPage(true);
  status('नयाँ कर्मचारी दर्ता भयो। Salary को कर्मचारी विवरणमा आफैं आउँछ; खाता नं., PAN जस्ता बाँकी विवरण त्यहीँ थप्नुहोस्।');window.alert('Saved successfully.');
 }catch(e){if(token===epoch&&actor===selectedActor)$('manualStaffStatus').textContent='दर्ता पुष्टि भएन: '+neError(e)+'। पुनः प्रयास गर्नुअघि सूची रुजु गर्नुहोस्।';}
 finally{importing=false;$('manualStaffSave').disabled=false;$('staffImportFile').disabled=false;$('login').disabled=!auth;$('logout').disabled=!actor;}
};
$('refresh').onclick=()=>loadPage(true);
$('next').onclick=()=>loadPage(false);
$('exportAll').onclick=async()=>{
 if(!actor||!store||exporting||loading||importing)return;
 const token=epoch,selectedActor=actor,selectedStore=store,selectedSchool=schoolId,uid=actor.uid;
 exporting=true;$('exportAll').disabled=true;
 const assertSession=()=>assertCurrent(token,selectedActor,selectedStore,selectedSchool,uid);
 try{
  if(!await enforceSchoolIdle(auth,authSdk))throw new Error('Login समय समाप्त भयो।');
  assertSession();
  const before=await verifySchoolSession({schoolId:selectedSchool,uid,readDocument});
  if(before.role!==selectedActor.role)throw new Error('विद्यालय अनुमति फेरियो।');
  const result=await collectCompleteSchoolStaffExport({
   store:selectedStore,assertSession,onProgress:count=>{assertSession();status(count+' Staff Excel Export का लागि जाँचिँदैछन्।');}
  });
  assertSession();
  const after=await verifySchoolSession({schoolId:selectedSchool,uid,readDocument});
  if(after.role!==before.role)throw new Error('विद्यालय अनुमति फेरियो।');
  if(!await enforceSchoolIdle(auth,authSdk))throw new Error('Login समय समाप्त भयो।');
  assertSession();
  downloadFile(staffWorkbook(result.rows),'Teacher-Staff-'+selectedSchool+'.xlsx');
  status(result.count+' कर्मचारीको विवरण Excel मा निस्कियो।');
 }catch(e){if(token===epoch&&actor===selectedActor)status('Excel Export रोकियो: '+neError(e))}
 finally{exporting=false;if(token===epoch&&actor===selectedActor)$('exportAll').disabled=false}
};
if(requestedSchool)queueMicrotask(()=>{if(active())$('connect').click()});
return ()=>{if(disposed)return;disposed=true;epoch++;previewToken++;actor=null;schoolId=null;store=null;reviewedRows=null;editState=null;seen.clear();unsubscribe?.();};
}
if(location.pathname.endsWith('/staff.html'))mountStaff();
