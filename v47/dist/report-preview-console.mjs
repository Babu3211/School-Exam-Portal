import {neError} from './nepali-feedback.mjs';
import {connectSchoolFirebase,startVerifiedSchoolActivity,enforceSchoolIdle,trustedSchoolHint} from './school-firebase-client.mjs';
import {createV46ReadOnlyBridge} from './v46-readonly-bridge.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
import {assertIemisSchoolId} from './iemis-school-identity.mjs';
import {auditV46ReportReferences} from './report-reference-audit.mjs';
import {previewV46MarkSummaries,classReportExamOptions} from './mark-summary-preview.mjs?build=f5f5988b1bf6073c802454597f724ef99337ed37';
import {inspectClassMarkCoverage} from './class-mark-coverage-preview.mjs';
// A school selection is only a navigation hint, never permission. The shared
// Auth session, idle timeout, and fresh server membership checks remain required.
export function savedReportSchoolHint(storage){
 try {const value=storage.getItem('smss-v47-dashboard-school');return value?assertIemisSchoolId(value):null;}
 catch{return null;}
}
// Standalone and dashboard render paths use the SAME report controller.
export function mountReportPreview({root=document,connection=null,schoolHint=new URL(location.href).searchParams.get('schoolId'),isCurrent=()=>true,expectedRole=null,navigate=url=>location.assign(url.href)}={}){
const $=id=>root.getElementById(id);
let disposed=false,unsubscribe=null,reportRole=null;
const active=()=>!disposed&&isCurrent();
let auth,authSdk,db,firestoreApi,epoch=0,busy=false,connecting=false,loginTask=null,loggingOut=false,reportRows=null,verifyingReport=false,verifiedReportUid=null;
const status=message=>{if(active())$('message').textContent=message};
function clear(){reportRole=null;reportRows=null;verifiedReportUid=null;$('primaryAnnualReportArea').hidden=true;$('primaryAnnualReportOpen').disabled=true;$('summaryRows').replaceChildren();for(const id of ['summaryExam','summaryClass','summaryAnnual','summaryRun','coverageSubject','coverageSection','coverageRun'])$(id).disabled=true;$('summaryResult').textContent='Choose an exam and class after loading records.';$('coverageResult').textContent='Class-wide coverage not checked.';epoch++;$('report').hidden=true;$('counts').replaceChildren();$('school').textContent='';$('password').value=''}
function currentSession(requestEpoch,uid){return active()&&requestEpoch===epoch&&auth?.currentUser?.uid===uid}
$('connect').onclick=async()=>{
 if(!active()||connecting||auth)return;
 connecting=true;$('connect').disabled=true;
 try{
  const connected=connection??await connectSchoolFirebase();
  if(!active())return;
  ({auth,authSdk,db}=connected);firestoreApi=connected.api;
  unsubscribe=authSdk.onAuthStateChanged(auth,user=>{
   if(!active())return;
   if(verifiedReportUid&&(!user||user.uid!==verifiedReportUid)){clear();status('विद्यालयको Login फेरिएको छ। पुनः प्रमाणित गर्नुहोस्।')}
  });
  $('login').disabled=false;
  const requestedSchool=schoolHint??(!connection&&auth.currentUser?(savedReportSchoolHint(sessionStorage)??trustedSchoolHint()):null);
  if(requestedSchool)$('schoolId').value=assertIemisSchoolId(requestedSchool);
  status(auth.currentUser?'V47 session भेटियो। विद्यालय पुनः प्रमाणित गर्दै…':'V47 connected. Sign in to inspect your school.');
  // Dashboard already passes the selected IEMIS school in its verified link.
  // Reuse that Firebase login, but always reload live school membership and records.
  if(requestedSchool&&auth.currentUser)queueMicrotask(()=>{if(active())$('login').click()});
 }catch(error){if(active()){status(neError(error));$('connect').disabled=false}}
 finally{connecting=false}
};
$('login').onclick=()=>{
 if(!active()||busy||loggingOut)return;
 loginTask=(async()=>{
 busy=true;
 // clear() deliberately blanks password fields. Capture the submitted value
 // first so a deliberate standalone sign-in does not submit an empty password.
 const email=$('email').value,password=$('password').value;
 clear();const current=epoch;let freshSignIn=false,signedUid=null;
 $('login').disabled=true;$('logout').disabled=false;
 try{
  const schoolId=assertIemisSchoolId($('schoolId').value.trim());
  if(connection&&schoolId!==schoolHint)throw Error('Dashboard school scope changed');
  freshSignIn=!auth.currentUser;
  if(connection&&freshSignIn)throw Error('Verified dashboard login required');
  const credential=freshSignIn?await authSdk.signInWithEmailAndPassword(auth,email,password):{user:auth.currentUser};
  signedUid=credential.user.uid;
  if(freshSignIn)startVerifiedSchoolActivity();
  if(!await enforceSchoolIdle(auth,authSdk))throw new Error('Login expired due to inactivity');
  $('password').value='';
  if(!currentSession(current,credential.user.uid))return;
  const bridge=await createV46ReadOnlyBridge({schoolId,auth,db,firestoreApi});
  if(!currentSession(current,credential.user.uid))return;
  if(expectedRole&&bridge.role!==expectedRole)throw Error('Dashboard school role changed');
  // A verified report shell is useful immediately; expensive multi-page
  // records must never delay painting the authenticated work area.
  verifiedReportUid=credential.user.uid;
  $('school').textContent='IEMIS School ID: '+bridge.schoolId;
  $('audit').textContent='अभिलेख जाँच हुँदैछ…';
  $('summaryResult').textContent='अभिलेख लोड हुँदैछन्…';
  $('report').hidden=false;
  status('विद्यालय प्रमाणित भयो। प्रतिवेदनका अभिलेख लोड हुँदैछन्…');
  const rows=await bridge.loadExamReportRows();
  if(!currentSession(current,credential.user.uid))return;
  if(rows.publicationAllowed!==false||rows.complete!==false)throw new Error('Preview-only report protection missing');
  $('school').textContent='IEMIS School ID: '+rows.schoolId;
  for(const [label,key] of [['Students','students'],['Subjects','subjects'],['Exams','exams'],['Marks','marks'],['Mark Settings','markSettings']]){
   const tr=document.createElement('tr'),name=document.createElement('td'),count=document.createElement('td');
   name.textContent=label;count.textContent=String(rows[key].length);tr.append(name,count);$('counts').append(tr);
  }
  const audit=auditV46ReportReferences(rows);
  $('audit').textContent=audit.valid?'Mark references: no missing, unchecked or duplicate entries ('+audit.checkedMarks+' marks inspected).':'Mark references: '+audit.missing.length+' unresolved, '+audit.unchecked.length+' unchecked fields, '+audit.duplicates.length+' duplicate entries across '+audit.checkedMarks+' marks. Review V46 data before enabling results.';
  reportRole=bridge.role;
  reportRows={...rows,verifiedUid:credential.user.uid};
  const examSelect=$('summaryExam');examSelect.replaceChildren(new Option('Select class first',''));
  const classSelect=$('summaryClass');classSelect.replaceChildren(new Option('Select class',''));
  for(let n=1;n<=12;n++)classSelect.add(new Option('Class '+n,String(n)));
  for(const id of ['summaryClass','summaryAnnual','coverageSection','coverageSubject'])$(id).disabled=false;
  updateReportExamOptions();
  $('primaryAnnualReportArea').hidden=bridge.role!=='school_admin';$('primaryAnnualReportOpen').disabled=bridge.role!=='school_admin';
  $('report').hidden=false;status('हेर्न मात्र मिल्ने प्रतिवेदनका विवरण लोड भए। कुनै नतिजा प्रकाशित गरिएको छैन।');
 }catch(error){if(active()&&current===epoch){clear();try{if(freshSignIn&&signedUid&&auth?.currentUser?.uid===signedUid)await authSdk.signOut(auth)}catch{}status('प्रतिवेदन उपलब्ध भएन: '+neError(error))}}
 finally{busy=false;if(active()){$('login').disabled=!auth||loggingOut;if(!auth?.currentUser)$('logout').disabled=true}}
 })();
};
$('logout').onclick=async()=>{
 if(!active()||loggingOut||connection)return;
 loggingOut=true;
 clear();$('logout').disabled=true;$('login').disabled=true;
 try{
  // A pending sign-in may finish after signOut; wait and sign out again.
  if(loginTask){try{await loginTask}catch{ /* still sign out after a failed login */ }}
  if(auth)await authSdk.signOut(auth);
  status('सफलतापूर्वक लगआउट भयो।');
 }catch(error){status('लगआउट गर्न सकिएन: '+neError(error))}
 finally{loggingOut=false;if(active())$('login').disabled=!auth;loginTask=null}
};

// The preview is a cached snapshot. Check live membership and inactivity before
// each interaction; do not display a cached school result after role revocation.
async function withVerifiedReportSnapshot(render){
 if(!active()||!reportRows||busy||loggingOut||verifyingReport||!auth?.currentUser)return;
 verifyingReport=true;
 const snapshot=reportRows,requestEpoch=epoch,uid=snapshot.verifiedUid;
 try{
  if(!currentSession(requestEpoch,uid))throw new Error('Login session changed');
  if(!await enforceSchoolIdle(auth,authSdk))throw new Error('Login expired');
  const session=await verifySchoolSession({
   schoolId:snapshot.schoolId,uid,
   readDocument:async path=>{
    const ref=firestoreApi.doc(db,...path.split('/'));
    const doc=await firestoreApi.getDocFromServer(ref);
    return doc.exists()?doc.data():null;
   }
  });
  if((expectedRole&&session.role!==expectedRole)||session.schoolId!==snapshot.schoolId||!currentSession(requestEpoch,uid)||reportRows!==snapshot)
   throw new Error('Verified school session changed');
  $('primaryAnnualReportArea').hidden=session.role!=='school_admin';$('primaryAnnualReportOpen').disabled=session.role!=='school_admin';
  render(snapshot,session);
 }catch(error){
  if(active()&&reportRows===snapshot){
   clear();
   status('विद्यालयको अनुमति पुनः जाँच्न सकिएन। फेरि Login गर्नुहोस्: '+neError(error));
  }
 }finally{verifyingReport=false}
}

const onVisibility=()=>{if(active()&&!document.hidden&&reportRows)void withVerifiedReportSnapshot(()=>{});};
document.addEventListener('visibilitychange',onVisibility);

// Term choices are filters for V47 NEB Drafts, never invented exam documents.
const nebTerms=new Map([['1st','First Term'],['2nd','Second Term'],['3rd','Third Term'],['final','Final Term']]);
const upperClass=()=>['11','12'].includes($('summaryClass').value);
function resetReportSelection(){
 $('summaryRows').replaceChildren();
 $('coverageResult').textContent='Class-wide coverage not checked.';
 const upper=upperClass();
 for(const id of ['summaryAnnual','coverageSection','coverageSubject']){
  $(id).disabled=upper;
  $(id).closest('label').hidden=upper;
 }
 $('coverageRun').hidden=$('coverageResult').hidden=upper;
 $('summaryRun').textContent=upper?'Open NEB Grade Ledger':'Inspect mark grades';
 if(upper){
  $('summaryAnnual').checked=false;
  $('coverageRun').disabled=true;
  $('summaryRun').disabled=!reportRows||reportRole!=='school_admin'||!nebTerms.has($('summaryExam').value);
  $('summaryResult').textContent=reportRole==='school_admin'?'NEB समीक्षा गर्न Term छान्नुहोस्। विषय र विद्यार्थीको विषय दर्ता अनुसार विवरण खुल्छ।':'NEB समीक्षा School Admin का लागि मात्र उपलब्ध छ।';
  return;
 }
 const valid=!!reportRows&&!!$('summaryExam').value&&classReportExamOptions(reportRows,Number($('summaryClass').value)).some(item=>item.id===$('summaryExam').value);
 $('summaryRun').disabled=$('coverageRun').disabled=!valid;
 $('summaryResult').textContent=valid?'Choose Inspect mark grades or Check class-wide marks.':'कक्षा र त्यस कक्षाको मूल परीक्षा छान्नुहोस्।';
}
function updateReportExamOptions(){
 const classNo=Number($('summaryClass').value);
 const select=$('summaryExam');
 if(upperClass()){
  select.replaceChildren(new Option('Select NEB Term',''),...[...nebTerms].map(([id,label])=>new Option(label,id)));
  select.disabled=reportRole!=='school_admin';
  resetReportSelection();
  return;
 }
 const options=classReportExamOptions(reportRows,classNo);
 select.replaceChildren(new Option('Select exam',''),...options.map(item=>new Option(item.label,item.id)));
 select.disabled=!options.length;
 resetReportSelection();
 if(classNo&&!options.length)$('summaryResult').textContent='यस कक्षाका लागि मिलेको परीक्षा अभिलेख भेटिएन।';
}
$('summaryClass').onchange=()=>{if(reportRows)updateReportExamOptions()};
$('summaryExam').onchange=resetReportSelection;
$('summaryAnnual').onchange=resetReportSelection;



$('summaryRun').onclick=()=>withVerifiedReportSnapshot((rows,session)=>{
 try{
  $('summaryRows').replaceChildren();
  const classNo=Number($('summaryClass').value),examId=$('summaryExam').value;
  if(upperClass()){
   if(session.role!=='school_admin'||reportRole!=='school_admin'||!nebTerms.has(examId))throw Error('Verified NEB selection required');
   const destination=new URL('./grade-ledger.html',location.href);
   destination.searchParams.set('schoolId',rows.schoolId);
   destination.searchParams.set('classId',String(classNo));
   destination.searchParams.set('term',examId);
   navigate(destination);
   return;
  }
  if(!classReportExamOptions(rows,classNo).some(item=>item.id===examId))throw Error('Choose an exact class exam');
  const preview=previewV46MarkSummaries(rows,{classNo,examId,annual:$('summaryAnnual').checked});
  const body=$('summaryRows');body.replaceChildren();
  for(const item of preview.records){
   const tr=document.createElement('tr');
   for(const value of [item.studentId,item.subject,item.obtained,item.full,item.grade,item.absent?'Absent (flagged)':item.complete?'Complete':'Incomplete']){
    const td=document.createElement('td');td.textContent=value==null?'—':String(value);tr.append(td);
   }
   body.append(tr);
  }
  $('summaryResult').textContent='Diagnostic only: '+preview.completeCount+'/'+preview.records.length+' mark records have complete grade inputs. Absent (flagged): '+preview.absentCount+'. Incomplete: '+(preview.records.length-preview.completeCount-preview.absentCount)+'. Official GPA and publication disabled.';
 }catch(error){$('summaryRows').replaceChildren();$('summaryResult').textContent='जाँच गर्न सकिएन: '+neError(error)}
});

$('coverageRun').onclick=()=>withVerifiedReportSnapshot(rows=>{
 try{
  if(upperClass()||!classReportExamOptions(rows,Number($('summaryClass').value)).some(item=>item.id===$('summaryExam').value))throw Error('Choose an exact class exam');
  const result=inspectClassMarkCoverage(rows,{examId:$('summaryExam').value,classNo:Number($('summaryClass').value),subject:$('coverageSubject').value,section:$('coverageSection').value.trim()||null});
  $('coverageResult').textContent='Read-only class check: '+result.rosterCount+' students, '+result.markCount+' marks; missing '+result.missing.length+', duplicate '+result.duplicates.length+', outsider '+result.outsiders.length+'. '+(result.complete?'Roster covered.':'Not complete.')+' Save and publication disabled.';
 }catch(error){$('coverageResult').textContent='कक्षाका अभिलेखको पूर्णता जाँच उपलब्ध भएन: '+neError(error)}
});

$('primaryAnnualReportOpen').onclick=()=>withVerifiedReportSnapshot((rows,session)=>{
 if(session.role!=='school_admin')throw Error('School Admin required');
 const destination=new URL('./primary-assessment.html#portfolioArea',location.href);
 destination.searchParams.set('schoolId',rows.schoolId);
 navigate(destination);
});

// Dashboard passes the verified school scope; the child still verifies Auth,
// school and membership itself before revealing report data.
if(schoolHint||(!connection&&savedReportSchoolHint(sessionStorage)))queueMicrotask(()=>{if(active())$('connect').click()});
return ()=>{if(disposed)return;disposed=true;epoch++;reportRows=null;verifiedReportUid=null;unsubscribe?.();document.removeEventListener('visibilitychange',onVisibility);};
}
if(location.pathname.endsWith('/report-preview.html'))mountReportPreview();
