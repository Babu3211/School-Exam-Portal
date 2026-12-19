import {primaryAchievementPair} from './configured-mark-preflight.mjs';
import {saveVerifiedCompleteClassDraft} from './save-verified-class-draft.mjs';
import {savePrivateClassReview,loadCurrentPrivateClassReview} from './private-class-draft-review.mjs';
import {sameMarkJson} from './mark-json-equality.mjs';
import {neError,confirmSaveReview} from './nepali-feedback.mjs';
import {saveReviewedClass,readReviewedClass} from './spark-reviewed-class-save.mjs';
import {reviewedSaveReportAvailable} from './spark-reviewed-save-source.mjs';
import {sameFirestoreRecord} from './firestore-record-equality.mjs';
// Teacher cannot write school-internal marks; only the Admin approval may.
const canSaveTeacherReview=({school,actor,review})=>review?.electiveReview!==true&&actor?.role==='school_admin'&&reviewedSaveReportAvailable({school,actor,classId:review.classId,term:review.examId})&&school.academicWriteFrozen!==true;
// School Admin review and explicit create-only transfer to Admin Draft; never official publication.
import {connectSchoolFirebase,startVerifiedSchoolActivity,enforceSchoolIdle,bindVerifiedModuleActivity} from './school-firebase-client.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
import {validateSchoolId} from './school-paths.mjs';
import {loadSchoolAdminTeacherDraftReview,compareAdminDraftToTeacherReview} from './school-admin-teacher-draft-review.mjs';
import {completeClassDraftId} from './complete-class-draft-document.mjs';
import {teacherDraftReviewExcel} from './teacher-draft-review-excel.mjs';
import {readSchoolSubjectCatalog} from './subject-catalog-view.mjs';
import {studentDisplayName} from './student-display-name.mjs';
import {mountDepartedTeacherWorkPanel} from './departed-teacher-work-panel.mjs';
export function mountTeacherDraftReview({root=document,connection=null,requestedSchool=new URL(location.href).searchParams.get('schoolId'),expectedRole=null,isCurrent=()=>true}={}){
let disposed=false,unsubscribe=null,connecting=false;
const active=()=>!disposed&&isCurrent();
const $=id=>root.getElementById(id);
let auth,authSdk,db,api,actor=null,schoolId=null,epoch=0,busy=false,requestId=0,verifiedSelection=null,verifiedRevision=null,verifiedReview=null;
const status=msg=>{if(active())$('loginStatus').textContent=msg};
let assignmentRequest=0,reviewAssignments=[],matchingAdminRevision=null;
const historicalContext=()=>({actor,auth,schoolId,epoch});
const historical=mountDepartedTeacherWorkPanel({root,context:historicalContext,assertCurrent:ctx=>{if(!active()||actor!==ctx.actor||epoch!==ctx.epoch||schoolId!==ctx.schoolId||auth?.currentUser?.uid!==ctx.actor?.uid)throw Error('School session changed')},verifyAdmin:async ctx=>{if(!await enforceSchoolIdle(auth,authSdk))throw Error('School session expired');await reverifyAdmin(ctx.actor.uid,ctx.schoolId)}});
function clearAssignmentIdentity(){$('teacherUid').value='';$('subjectId').value='';}
function clearAssignmentChoices(){assignmentRequest++;reviewAssignments=[];clearAssignmentIdentity();$('reviewAssignment').replaceChildren(new Option('Select an assignment',''));$('reviewAssignment').disabled=true;$('assignmentStatus').textContent='';}
$('classId').addEventListener('change',clearAssignmentChoices);
function clearReview(msg=''){
 requestId++;verifiedSelection=null;verifiedRevision=null;verifiedReview=null;matchingAdminRevision=null;$('approveMatchingDraft').textContent='Confirm Admin Review (Not Published)';$('copyDraft').disabled=true;$('exportDraft').disabled=true;$('approveMatchingDraft').disabled=true;$('privateReviewStatus').textContent='';
 $('reviewHeader').replaceChildren();$('reviewRows').replaceChildren();$('adminDraftStatus').textContent='';
 $('reviewStatus').textContent=msg;
}
function clearSession(){
 historical.clear();
 epoch++;actor=null;schoolId=null;clearAssignmentChoices();clearReview('विद्यालय प्रशासकको सत्र प्रमाणित गर्न आवश्यक छ।');
 $('reviewArea').hidden=true;$('logout').disabled=true;$('schoolId').disabled=false;
}
const readDocument=async path=>{
 const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));
 return snap.exists()?snap.data():null;
};
async function reverifyAdmin(uid,id){
 if(!active()||(connection&&(id!==requestedSchool||expectedRole!=='school_admin')))throw Error('School Admin scope changed');
 const session=await verifySchoolSession({schoolId:id,uid,readDocument});
 if(!active()||auth?.currentUser?.uid!==uid||session.role!=='school_admin')
  throw Error('Active School Admin membership required');
}
$('connect').onclick=async()=>{
 if(!active()||auth||connecting)return;connecting=true;
 $('connect').disabled=true;
 try{
  const connected=connection??await connectSchoolFirebase();if(!active())return;
  ({auth,authSdk,db,api}=connected);
  unsubscribe=authSdk.onAuthStateChanged(auth,user=>{
   if(!active())return;
   if(actor&&user?.uid!==actor.uid){clearSession();status('Login परिवर्तन भयो। फेरि लगइन गर्नुहोस्।')}
  });
  $('login').disabled=false;
  status('छुट्टै V47 Firebase परियोजनामा जडान भयो।');
  if(requestedSchool){
   $('schoolId').value=validateSchoolId(requestedSchool);
   $('adminBack').href='./school-admin.html?schoolId='+encodeURIComponent(requestedSchool);
   if(auth.currentUser)queueMicrotask(()=>{if(active())$('login').click()});
  }
 }catch(e){$('connect').disabled=false;status('जडान असफल: '+neError(e))}finally{connecting=false}
};
$('login').onclick=async()=>{
 if(!active()||busy||!auth)return;
 busy=true;clearSession();const current=epoch;
 $('login').disabled=true;
 try{
  const id=validateSchoolId($('schoolId').value.trim());
  const existing=!!auth.currentUser;
  if(connection&&(!existing||id!==requestedSchool||expectedRole!=='school_admin'))throw Error('Dashboard Admin scope changed');
  if(existing&&!await enforceSchoolIdle(auth,authSdk))throw Error('School session expired');
  const user=existing?auth.currentUser:(await authSdk.signInWithEmailAndPassword(
   auth,$('email').value,$('password').value)).user;
  $('password').value='';
  if(!active()||current!==epoch)throw Error('Login changed');
  await reverifyAdmin(user.uid,id);
  if(!active()||current!==epoch||id!==$('schoolId').value.trim())throw Error('School selection changed');
  actor={uid:user.uid,role:'school_admin',active:true,schoolId:id};
  schoolId=id;$('schoolId').disabled=true;if(!existing)startVerifiedSchoolActivity();{const activityMember=actor;bindVerifiedModuleActivity(activityMember,()=>active()&&actor===activityMember&&auth?.currentUser?.uid===activityMember.uid);}
  $('reviewArea').hidden=false;$('logout').disabled=false;void historical.connect(historicalContext());
  $('adminBack').href='./school-admin.html?schoolId='+encodeURIComponent(id);
  status('विद्यालयको School Admin प्रमाणित भयो: '+id+'. Reviews are read-only.');
 }catch(e){
  if(current===epoch){clearSession();status('प्रमाणीकरण असफल: '+neError(e))}
 }finally{busy=false;$('login').disabled=!auth}
};
$('logout').onclick=async()=>{
 if(!active()||busy||connection)return;
 clearSession();
 try{if(auth)await authSdk.signOut(auth);status('सफलतापूर्वक लगआउट भयो।')}catch(e){status('लगआउट असफल: '+neError(e))}
};
for(const id of ['teacherUid','classId','subjectId','examId']){
 $(id).addEventListener('input',()=>clearReview('Selection changed. Verify the Draft again.'));
 $(id).addEventListener('change',()=>clearReview('Selection changed. Verify the Draft again.'));
}
$('loadReviewAssignments').onclick=async()=>{
 if(busy||!actor)return;
 clearAssignmentChoices();clearReview();busy=true;
 const selected=actor,id=schoolId,cl=$('classId').value,current=epoch,request=assignmentRequest;
 const check=()=>{if(epoch!==current||assignmentRequest!==request||actor!==selected||auth?.currentUser?.uid!==selected.uid||schoolId!==id||$('classId').value!==cl)throw Error('School session changed');};
 $('loadReviewAssignments').disabled=true;$('assignmentStatus').textContent='तोकिएका शिक्षक र विषय जाँच हुँदैछन्…';
 try{
  if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login expired');
  check();await reverifyAdmin(selected.uid,id);check();
  const subjects=await readSchoolSubjectCatalog({db,api,actor:selected,schoolId:id,schoolClass:cl,assertCurrent:check});
  const subjectMap=new Map(subjects.filter(x=>x.active===true).map(x=>[x.id,x.name]));
  const snap=await api.getDocsFromServer(api.query(api.collection(db,'schools',id,'teacher_assignments'),api.where('classId','==',cl),api.where('active','==',true),api.limit(201)));check();
  if(snap.docs.length>200)throw Error('Assignment selection exceeds safe limit');
  const candidates=[],seen=new Set(),uidPattern=/^[A-Za-z0-9_-]{1,128}$/;
  for(const doc of snap.docs){
   const x=doc.data();
   if(x.schoolId!==id||x.classId!==cl||x.active!==true||!uidPattern.test(x.uid??'')||!uidPattern.test(x.subjectId??'')||doc.id!==[id,x.uid,cl,x.subjectId].join(':')||seen.has(doc.id))throw Error('Invalid assignment identity');
   seen.add(doc.id);
   if(subjectMap.has(x.subjectId))candidates.push({uid:x.uid,subjectId:x.subjectId,subjectName:subjectMap.get(x.subjectId)});
  }
  const byUid=new Map();
  // At most 200 assignments; check each distinct membership once, and look up
  // only explicitly linked staff records (no whole-school staff scan).
  for(const uid of new Set(candidates.map(x=>x.uid))){
   check();
   const member=await api.getDocFromServer(api.doc(db,'schools',id,'members',uid));check();
   const m=member.exists()?member.data():null;
   if(!m||m.uid!==uid||m.schoolId!==id||m.role!=='teacher'||m.active!==true)continue;
   const staff=await api.getDocsFromServer(api.query(api.collection(db,'schools',id,'staff'),api.where('authUid','==',uid),api.limit(2)));check();
   const record=staff.docs.length===1?staff.docs[0].data():null;
   if(record&&(record.schoolId!==id||record.authUid!==uid))throw Error('Cross-school staff record rejected');
   byUid.set(uid,record?studentDisplayName({...record,id:uid}):uid);
  }
  await reverifyAdmin(selected.uid,id);check();
  reviewAssignments=candidates.filter(x=>byUid.has(x.uid)).map(x=>({...x,teacherName:byUid.get(x.uid)})).sort((a,b)=>a.teacherName.localeCompare(b.teacherName)||a.subjectName.localeCompare(b.subjectName)||a.uid.localeCompare(b.uid));
  for(const [i,row] of reviewAssignments.entries())$('reviewAssignment').append(new Option(row.teacherName+' — '+row.subjectName+(row.teacherName===row.uid?'':' ('+row.uid+')'),String(i)));
  $('reviewAssignment').disabled=!reviewAssignments.length;
  $('assignmentStatus').textContent=reviewAssignments.length+' सक्रिय विषय जिम्मेवारी भेटिए। Draft छ कि छैन छुट्टै प्रमाणित गर्नुहोस्।';
 }catch(e){if(current===epoch&&request===assignmentRequest){clearAssignmentChoices();$('assignmentStatus').textContent='जिम्मेवारी सूची उपलब्ध भएन: '+neError(e)}}
 finally{busy=false;$('loadReviewAssignments').disabled=!actor;}
};
$('reviewAssignment').onchange=()=>{
 if(busy||!actor)return;
 const value=$('reviewAssignment').value;
 clearReview('छानिएको Draft पुनः प्रमाणित गर्नुहोस्।');
 clearAssignmentIdentity();
 if(value==='')return;
 const row=reviewAssignments[Number(value)];if(!row){$('reviewAssignment').value='';return}
 $('teacherUid').value=row.uid;$('subjectId').value=row.subjectId;
};
$('review').onclick=async()=>{
 if(busy||!actor)return;
 busy=true;clearReview('Teacher Draft र अधिकार जाँच हुँदैछन्…');
 const request=requestId,current=epoch,selected=actor,id=schoolId;
 const selection={
  teacherUid:$('teacherUid').value.trim(),classId:$('classId').value,
  subjectId:$('subjectId').value.trim(),examId:$('examId').value
 };
 const check=()=>{
  if(current!==epoch||request!==requestId||actor!==selected||schoolId!==id||$('schoolId').value.trim()!==id||
   auth?.currentUser?.uid!==selected.uid||
   Object.entries(selection).some(([field,value])=>$(field).value.trim()!==value))
   throw Error('Login or selection changed; reload Draft');
 };
 $('review').disabled=true;
 try{
  check();
  if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login expired after one hour inactivity');
  check();await reverifyAdmin(selected.uid,id);check();
  const result=await loadSchoolAdminTeacherDraftReview({
   db,api:{...api,getDoc:api.getDocFromServer,getDocs:api.getDocsFromServer},auth,actor:selected,schoolId:id,...selection,assertSession:check
  });
  check();console.info('[V47 Admin console stage] review service returned',result.found,result.sharedLedger,result.revision,result.saveRevision,result.electiveReview===true,!!result.electiveCopyContext);
  if(!result.found){$('reviewStatus').textContent='यस शिक्षक, कक्षा, विषय र Term को Draft भेटिएन। कुनै अंक परिवर्तन गरिएको छैन।';return}
  const pair=primaryAchievementPair(result.components,selection.classId);
  const fields=['Student','Student ID','Absent',...result.components.map(c=>c.name+' / '+c.fullMarks),'Total'];
  const header=document.createDocumentFragment();
  for(const field of fields){const th=document.createElement('th');th.textContent=field;header.append(th)}
  const rows=document.createDocumentFragment();
  for(const entry of result.entries){
   const tr=document.createElement('tr');
   const cells=[entry.studentName,entry.studentId,entry.isAbsent?'Yes':'No',
    ...result.components.map(c=>entry.isAbsent?'—':String(entry.values[c.key])),
    entry.isAbsent?'—':String(pair?entry.values[pair.scoreKey]:entry.totalObtained)];
   for(const value of cells){const td=document.createElement('td');td.textContent=value;tr.append(td)}
   rows.append(tr);
  }
  console.info('[V47 Admin console stage] before existing Admin Draft read');
  const target=await api.getDocFromServer(api.doc(db,'schools',id,'class_mark_drafts',completeClassDraftId(selection)));check();
  console.info('[V47 Admin console stage] existing Admin Draft read');
  await reverifyAdmin(selected.uid,id);check();
  const comparison=compareAdminDraftToTeacherReview(result,target.exists()?target.data():null);
  $('adminDraftStatus').textContent=result.electiveReview===true&&!result.electiveCopyContext?'ऐच्छिक विषयको प्रमाणित Teacher Draft हेर्न र Excel निकाल्न मिल्छ। प्रतिलिपिका लागि प्रमाणित compact roster चाहिन्छ।':!comparison.exists?'नयाँ Admin Draft बनाउन मिल्छ।':comparison.valid?'Admin Draft Revision '+comparison.revision+' पहिल्यै सुरक्षित छ। फरक अङ्क भएका विद्यार्थी: '+comparison.differences+'। पुरानो Draft बदल्न मिल्दैन।':'पहिलेको Admin Draft हालको विद्यार्थी सूची वा Settings सँग मिलेन। प्रतिलिपि रोकिएको छ।';
  check();$('reviewHeader').append(header);$('reviewRows').append(rows);
  verifiedSelection=Object.freeze({...selection});verifiedRevision=result.revision;verifiedReview=result;$('copyDraft').disabled=result.sharedLedger===true||!comparison.copyAllowed;
  matchingAdminRevision=result.sharedLedger===true?null:(result.electiveReview!==true||!!result.electiveCopyContext)&&comparison.exists&&comparison.valid&&comparison.differences===0?comparison.revision:null;
  console.info('[V47 Admin console stage] before school readback');
  const schoolSnapshot=await api.getDocFromServer(api.doc(db,'schools',id));check();
  console.info('[V47 Admin console stage] school readback complete');
  const internal=schoolSnapshot.exists()&&canSaveTeacherReview({school:schoolSnapshot.data(),actor:selected,review:result});
  $('approveMatchingDraft').textContent=internal?'Save to Ledger':'Confirm Admin Review (Not Published)';
  $('approveMatchingDraft').disabled=matchingAdminRevision===null;
  $('exportDraft').disabled=result.sharedLedger===true;
  const displayRevision=result.sharedLedger===true?result.saveRevision:result.revision;
  $('reviewStatus').textContent=(result.sharedLedger===true?'Main Mark Ledger':'प्रमाणित Draft')+' Revision '+displayRevision+' · '+result.rosterCount+
   ' विद्यार्थी · '+result.subjectName+' · Read-only, NOT official/published.';
  console.info('[V47 Admin console stage] final review status',$('reviewStatus').textContent);
 }catch(e){if(current===epoch&&request===requestId){
  console.error('[V47 Admin Main Ledger Review diagnostic]',e);
  clearReview('Review रोकियो: '+neError(e)+' पुनः प्रमाणित गरेर खोल्नुहोस्।');
 }}finally{busy=false;$('review').disabled=!actor}
};
$('exportDraft').onclick=async()=>{
 if(busy||!actor||!verifiedSelection||verifiedRevision===null)return;
 busy=true;$('exportDraft').disabled=true;
 const current=epoch,request=requestId,selected=actor,id=schoolId,
  selection=verifiedSelection,revision=verifiedRevision;
 const check=()=>{
  if(epoch!==current||requestId!==request||actor!==selected||schoolId!==id||
     auth?.currentUser?.uid!==selected.uid||$('schoolId').value.trim()!==id||
     Object.entries(selection).some(([field,value])=>$(field).value.trim()!==value))
   throw Error('Session or Draft selection changed');
 };
 try{
  check();
  if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login expired');
  check();await reverifyAdmin(selected.uid,id);check();
  // A fresh authoritative read prevents exporting a cached, now revoked Draft.
  const fresh=await loadSchoolAdminTeacherDraftReview({
   db,api:{...api,getDoc:api.getDocFromServer,getDocs:api.getDocsFromServer},auth,actor:selected,schoolId:id,...selection,assertSession:check
  });
  check();
  if(!fresh.found||fresh.revision!==revision||!sameMarkJson(fresh.entries,verifiedReview.entries)||!sameMarkJson(fresh.components,verifiedReview.components))throw Error('Draft revision changed; review again');
  const file=teacherDraftReviewExcel(fresh);
  check();
  const url=URL.createObjectURL(file.blob),a=document.createElement('a');
  try{
   check();a.href=url;a.download=file.filename;document.body.append(a);a.click();
  }finally{a.remove();URL.revokeObjectURL(url)}
  $('reviewStatus').textContent='Draft Excel: '+file.count+
   ' विद्यार्थी · Revision '+revision+' · NOT OFFICIAL / NOT PUBLISHED.';
 }catch(e){if(current===epoch&&request===requestId)
  clearReview('Excel Export रोकियो: '+neError(e)+'। फेरि Draft Review गर्नुहोस्।');
 }finally{busy=false;$('exportDraft').disabled=!verifiedSelection||verifiedRevision===null}
};
$('copyDraft').onclick=async()=>{
 if(busy||!actor||!verifiedSelection||!verifiedReview||$('copyDraft').disabled)return;
 const current=epoch,request=requestId,selected=actor,id=schoolId,selection=verifiedSelection,review=verifiedReview;
 if(!window.confirm('यो शिक्षकको प्रमाणित Draft बाट नयाँ Admin Draft मात्र बनाउने हो। पहिलेको Admin Draft बदलिँदैन। आधिकारिक अङ्क प्रकाशित हुँदैनन्। अगाडि बढ्ने?'))return;
 busy=true;$('copyDraft').disabled=true;$('exportDraft').disabled=true;$('review').disabled=true;
 const check=()=>{if(epoch!==current||requestId!==request||actor!==selected||schoolId!==id||auth?.currentUser?.uid!==selected.uid||Object.entries(selection).some(([field,value])=>$(field).value.trim()!==value))throw Error('Review selection changed')};
 try{
  check();if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login expired');check();
  const serverApi={...api,getDoc:api.getDocFromServer,getDocs:api.getDocsFromServer};
  const fresh=await loadSchoolAdminTeacherDraftReview({db,api:serverApi,auth,actor:selected,schoolId:id,...selection,assertSession:check});
  check();
  if((fresh.electiveReview===true&&!fresh.electiveCopyContext)||!fresh.found||fresh.revision!==review.revision||!sameMarkJson(fresh.entries,review.entries)||!sameMarkJson(fresh.components,review.components))throw Error('Teacher Draft changed; review again');
  const result=await saveVerifiedCompleteClassDraft({db,api:serverApi,auth,actor:selected,schoolId:id,classId:selection.classId,subjectId:selection.subjectId,examId:selection.examId,
   drafts:fresh.entries.map(e=>({studentId:e.studentId,isAbsent:e.isAbsent,values:e.isAbsent?{}:e.values})),expectedRevision:0,loadedContext:fresh.electiveCopyContext??null,reviewedTeacher:{teacherUid:selection.teacherUid,revision:fresh.revision,components:fresh.components},assertCurrent:check});
  check();matchingAdminRevision=result.revision;$('approveMatchingDraft').disabled=matchingAdminRevision===null;$('adminDraftStatus').textContent='Admin Draft Revision '+result.revision+' सुरक्षित छ। पुरानो Draft बदल्न मिल्दैन।';$('reviewStatus').textContent=result.rosterCount+' विद्यार्थीको नयाँ Admin Draft सुरक्षित भयो। शिक्षकको मूल Draft र आधिकारिक Marks यथावत् छन्।';
 }catch(e){if(current===epoch&&request===requestId)clearReview('प्रतिलिपिको अवस्था पुनः जाँच्नुहोस्: '+neError(e)+'। पहिलेको Admin Draft बदलिएको छैन; Network समस्या भए नयाँ Draft सुरक्षित भइसकेको हुन सक्छ।')}
 finally{busy=false;$('review').disabled=!actor;$('exportDraft').disabled=!verifiedReview;$('copyDraft').disabled=true}
};
// Separate explicit private review of the saved, matching Admin Draft.
$('approveMatchingDraft').onclick=async()=>{
 if(busy||actor?.role!=='school_admin'||!verifiedSelection||!verifiedReview||!Number.isSafeInteger(matchingAdminRevision)||matchingAdminRevision<1||$('approveMatchingDraft').disabled)return;
 const current=epoch,request=requestId,selected=actor,id=schoolId,selection=verifiedSelection,source=verifiedReview,expectedRevision=matchingAdminRevision;
 const scope={schoolId:id,classId:selection.classId,subjectId:selection.subjectId,examId:selection.examId};
 const check=()=>{if(!active()||epoch!==current||requestId!==request||actor!==selected||schoolId!==id||$('schoolId').value.trim()!==id||auth?.currentUser?.uid!==selected.uid||matchingAdminRevision!==expectedRevision||Object.entries(selection).some(([field,value])=>$(field).value.trim()!==value))throw Error('Review selection changed')};
 busy=true;$('approveMatchingDraft').disabled=true;$('review').disabled=true;$('exportDraft').disabled=true;$('copyDraft').disabled=true;
 const show=msg=>{$('privateReviewStatus').textContent=msg};
 show('सुरक्षित Admin Draft र Teacher Draft फेरि तुलना हुँदैछन्…');
 try{
  check();if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login expired');check();
  const serverApi={...api,getDoc:api.getDocFromServer,getDocs:api.getDocsFromServer};
  const fresh=await loadSchoolAdminTeacherDraftReview({db,api:serverApi,auth,actor:selected,schoolId:id,...selection,assertSession:check});check();
  if((fresh.electiveReview===true&&!fresh.electiveCopyContext)||!fresh.found||fresh.revision!==source.revision||!sameMarkJson(fresh.entries,source.entries)||!sameMarkJson(fresh.components,source.components))throw Error('Teacher Draft changed; review again');
  const target=await api.getDocFromServer(api.doc(db,'schools',id,'class_mark_drafts',completeClassDraftId(scope)));check();
  const expectedDraftSnapshot=target.exists()?target.data():null;
  const comparison=compareAdminDraftToTeacherReview(fresh,expectedDraftSnapshot);
  if(!comparison.exists||!comparison.valid||comparison.revision!==expectedRevision||comparison.differences!==0)throw Error('Matching Admin Draft changed; review again');
  await reverifyAdmin(selected.uid,id);check();
  const schoolSnapshot=await api.getDocFromServer(api.doc(db,'schools',id));check();
  const internal=schoolSnapshot.exists()&&canSaveTeacherReview({school:schoolSnapshot.data(),actor:selected,review:fresh});
  const details='Class: '+scope.classId+' | Term: '+scope.examId+' | Subject: '+fresh.subjectName+'\nStudents: '+fresh.rosterCount+' | Teacher revision: '+fresh.revision+' | Admin revision: '+expectedRevision;
  const approved=internal?confirmSaveReview(details+'\nSave verified teacher marks to the school-internal ledger. No public result publication.'):window.confirm('कक्षा '+scope.classId+' / '+fresh.subjectName+' / '+scope.examId+' / '+fresh.rosterCount+' विद्यार्थी / Admin Draft Revision '+expectedRevision+' को समीक्षा सुरक्षित गर्ने? यसले आधिकारिक अङ्क प्रकाशन गर्दैन।');
  if(!approved){show('समीक्षा रद्द भयो। कुनै अङ्क प्रकाशन भएको छैन।');return}
  check();
  const args={db,api:serverApi,auth,actor:selected,...scope,expectedRevision,assertCurrent:check};
  console.info('[V47 Admin approval stage] before private review transaction');
  const saved=await savePrivateClassReview({...args,confirmed:true,expectedDraftSnapshot,expectedTeacherReview:fresh});check();
  console.info('[V47 Admin approval stage] private review transaction returned',saved.reviewReverified);
  if(saved.reviewReverified!==true)throw Error('Saved review requires reload and verification');
  console.info('[V47 Admin approval stage] before private review readback');
  const verified=await loadCurrentPrivateClassReview(args);check();
  console.info('[V47 Admin approval stage] private review readback complete');
  if(internal){
   console.info('[V47 Admin approval stage] before existing Main Ledger read');
   const priorSnap=await api.getDocFromServer(api.doc(db,'schools',id,'spark_reviewed_class_saves',completeClassDraftId(scope)));check();
   console.info('[V47 Admin approval stage] existing Main Ledger read complete',priorSnap.exists());
   const prior=priorSnap.exists()?priorSnap.data():null;
   // A prior exact ledger revision is a read-only retry, not another write.
   const expectedEntries=Object.fromEntries((expectedDraftSnapshot?.entries??[]).map(({studentId,...entry})=>[studentId,entry]));
   const priorDraft=prior?.draft;
   const alreadySaved=Number.isSafeInteger(prior?.saveRevision)&&prior.saveRevision>0
    &&prior.schoolId===id&&prior.classId===scope.classId&&prior.subjectId===scope.subjectId&&prior.examId===scope.examId
    &&prior.savedBy===selected.uid&&priorDraft?.format==='smss-v47-admin-main-ledger-v1'&&priorDraft.state==='saved'
    &&priorDraft.schoolId===id&&priorDraft.classId===scope.classId&&priorDraft.subjectId===scope.subjectId&&priorDraft.examId===scope.examId
    &&priorDraft.settingsId===completeClassDraftId(scope)&&priorDraft.revision===expectedRevision
    &&priorDraft.rosterCount===expectedDraftSnapshot?.rosterCount&&priorDraft.updatedBy===selected.uid
    &&sameFirestoreRecord(priorDraft.entries,expectedEntries)&&sameFirestoreRecord(prior.components,verified.components);
   console.info('[V47 Admin approval stage] before Main Ledger transaction',alreadySaved);
   const saveRevision=alreadySaved?prior.saveRevision:(await saveReviewedClass({...args,expectedDraftRevision:expectedRevision,expectedSaveRevision:prior?.saveRevision??0,expectedDraftSnapshot})).saveRevision;
   console.info('[V47 Admin approval stage] Main Ledger transaction returned',saveRevision);
   check();
   console.info('[V47 Admin approval stage] before Main Ledger readback');
   const ledger=await readReviewedClass(args);check();
   console.info('[V47 Admin approval stage] Main Ledger readback complete',ledger.saveRevision);
   if(ledger.revision!==expectedRevision||ledger.saveRevision!==saveRevision||ledger.rosterCount!==fresh.rosterCount||ledger.publicationAllowed!==false)throw Error('Ledger Save verification incomplete; reload');
   show(verified.rosterCount+' विद्यार्थी · Save सफल। Ledger मा हेर्न मिल्छ।');
   console.info('[V47 Admin approval stage] before success alert');
   window.alert(alreadySaved?'Already saved.':'Saved successfully.');
   console.info('[V47 Admin approval stage] success alert closed');
  }else{
   show('Revision '+verified.revision+' — '+verified.rosterCount+' विद्यार्थीको निजी समीक्षा पुष्टि भयो। आधिकारिक प्रकाशन बन्द छ।');
  }
 }catch(e){console.error('[V47 Admin approval error]',e);if(current===epoch&&request===requestId){matchingAdminRevision=null;show('निजी समीक्षा पुष्टि भएन वा Ledger Save पुष्टि भएन। सुरक्षित Revision पुनः जाँच्नुहोस्; तुरुन्त पुनः Save नगर्नुहोस्। '+neError(e));}}
 finally{busy=false;$('review').disabled=!actor;$('exportDraft').disabled=!verifiedReview;$('approveMatchingDraft').disabled=!actor||matchingAdminRevision===null;}
};
if(requestedSchool)queueMicrotask(()=>{if(active())$('connect').click()});
return ()=>{if(disposed)return;historical.dispose();disposed=true;epoch++;requestId++;assignmentRequest++;actor=null;schoolId=null;verifiedSelection=null;verifiedRevision=null;verifiedReview=null;reviewAssignments=[];matchingAdminRevision=null;unsubscribe?.();};
}
if(location.pathname.endsWith('/teacher-draft-review.html'))mountTeacherDraftReview();
