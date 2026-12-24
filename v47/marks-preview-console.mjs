import {neError} from './nepali-feedback.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
import {validateSchoolId} from './school-paths.mjs';
import {loadMarksByClassTerm} from './marks-query.mjs';
import {excelWorkbook} from './excel-workbook.mjs';
import {auditLoadedMarks} from './marks-audit.mjs';
import {connectSchoolFirebase,startVerifiedSchoolActivity,bindVerifiedModuleActivity,enforceSchoolIdle} from './school-firebase-client.mjs';
export function mountMarksPreview({root=document,connection=null,requestedSchool=new URL(location.href).searchParams.get('schoolId'),expectedRole=null,isCurrent=()=>true}={}){
let disposed=false,unsubscribe=null,connecting=false;
const active=()=>!disposed&&isCurrent();
const $=id=>root.getElementById(id),status=message=>{if(active())$('message').textContent=message};
let auth,authSdk,api,db,actor,schoolId,cursor=null,records=[],epoch=0,busy=false,loadingEpoch=null,hasMore=false;
function clear(){epoch++;actor=null;schoolId=null;cursor=null;records=[];busy=false;loadingEpoch=null;hasMore=false;$('work').hidden=true;$('rows').replaceChildren();$('count').textContent='';$('audit').textContent='Raw data audit not run';$('next').disabled=true;$('export').disabled=true;$('logout').disabled=true;}
$('connect').onclick=async()=>{if(!active()||connecting||auth)return;connecting=true;try{
 const connected=connection??await connectSchoolFirebase();if(!active())return;({auth,authSdk,db,api}=connected);
 unsubscribe=authSdk.onAuthStateChanged(auth,user=>{if(!active())return;if(actor&&user?.uid!==actor.uid){clear();status('लगइन परिवर्तन भयो। फेरि लगइन गर्नुहोस्।')}});
 $('connect').disabled=true;$('login').disabled=false;if(requestedSchool){try{$('schoolId').value=validateSchoolId(requestedSchool)}catch(e){status('विद्यालय ID अमान्य: '+neError(e));return}}status(auth.currentUser?'Loading…':'Login गर्नुहोस्।');
 if(connection&&auth.currentUser&&requestedSchool)queueMicrotask(()=>{if(active())$('login').click()});
}catch(error){status('जडान असफल: '+neError(error))}finally{connecting=false}};
$('login').onclick=async()=>{
 if(!active()||!auth||$('login').disabled)return;
 clear();const attempt=epoch;$('login').disabled=true;
 const schoolInput=$('schoolId').value.trim();
 try{
  const requestedId=validateSchoolId(schoolInput);
  if(connection&&requestedId!==requestedSchool)throw Error('Dashboard school changed');
  const freshSignIn=!auth.currentUser;if(connection&&freshSignIn)throw Error('Dashboard login required');
  if(!freshSignIn&&!await enforceSchoolIdle(auth,authSdk))throw Error('School session expired');
  const credential=freshSignIn?await authSdk.signInWithEmailAndPassword(auth,$('email').value,$('password').value):{user:auth.currentUser};
  $('password').value='';if(!active()||attempt!==epoch){if(!connection&&freshSignIn&&auth.currentUser?.uid===credential.user.uid)await authSdk.signOut(auth);return}
  const school=await api.getDocFromServer(api.doc(db,'schools',requestedId));if(attempt!==epoch)return;
  if(!school.exists()||school.data().active!==true)throw new Error('School inactive or unavailable');
  const uid=credential.user.uid;const session=await verifySchoolSession({schoolId:requestedId,uid,readDocument:async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null;}});if(!active()||attempt!==epoch||auth.currentUser?.uid!==uid||(expectedRole&&session.role!==expectedRole))throw new Error('Authentication changed');
  schoolId=requestedId;actor={uid,role:session.role,active:true,schoolId};
  if(freshSignIn)startVerifiedSchoolActivity();{const activityMember=actor;bindVerifiedModuleActivity(activityMember,()=>active()&&actor===activityMember&&auth?.currentUser?.uid===activityMember.uid);}
  $('heading').textContent='Marks — '+String(school.data().name??schoolId);$('work').hidden=false;$('logout').disabled=false;reset();
 }catch(e){if(active()&&attempt===epoch){clear();try{if(!connection&&auth?.currentUser)await authSdk.signOut(auth)}catch{}status('लगइन असफल: '+neError(e))}}
 finally{$('login').disabled=false}
};
$('logout').onclick=async()=>{if(!active()||connection)return;clear();$('login').disabled=true;try{await authSdk.signOut(auth);status('सफलतापूर्वक लगआउट भयो।')}catch(e){status('लगआउट असफल: '+neError(e))}finally{$('login').disabled=false}};
function render(){const body=$('rows');body.replaceChildren();for(const record of records){const row=document.createElement('tr');for(const value of [record.studentId,record.subjectId,record.theory,record.practical,record.term]){const cell=document.createElement('td');cell.textContent=String(value??'');row.append(cell)}body.append(row)}$('count').textContent=records.length+' raw mark records loaded';const audit=auditLoadedMarks(records,{schoolClass:$('schoolClass').value,term:$('term').value});$('audit').textContent=audit.checked+' loaded records checked; '+audit.issueCount+' raw data issues. This is NOT a completeness or CDC grade check.';$('export').disabled=records.length===0||records.length>1500||busy||hasMore}
async function load(reset=false){
 if(!active()||!actor)return;
 const current=epoch,expectedActor=actor,expectedUid=actor.uid,expectedSchoolId=schoolId;
 if(loadingEpoch===current)return;
 loadingEpoch=current;busy=true;$('next').disabled=true;$('export').disabled=true;
 const requestedClass=$('schoolClass').value,requestedTerm=$('term').value;
 try{
  const result=await loadMarksByClassTerm({db,api,actor,schoolId,schoolClass:requestedClass,term:requestedTerm,pageSize:50,cursor:reset?null:cursor});
  if(current!==epoch||actor!==expectedActor||auth.currentUser?.uid!==expectedUid||schoolId!==expectedSchoolId)return;
  const merged=reset?result.records:[...records,...result.records];
  if(merged.length>1500){records=[];cursor=null;hasMore=false;$('rows').replaceChildren();$('count').textContent='';throw new Error('Raw marks preview exceeds 1500 records; reload with a narrower class and term')}
  records=merged;cursor=result.cursor;hasMore=result.hasMore;
  render();$('next').disabled=!hasMore;status('प्रारम्भिक अङ्क लोड भए। CDC नतिजा प्रमाणित भएको छैन।');
 }catch(e){if(current===epoch)status('अङ्क लोड गर्न सकिएन: '+neError(e))}
 finally{if(loadingEpoch===current){loadingEpoch=null;busy=false;if(current===epoch){$('next').disabled=!hasMore;$('export').disabled=records.length===0||records.length>1500||hasMore;}}}
}
function reset(){epoch++;cursor=null;records=[];hasMore=false;$('next').disabled=true;$('export').disabled=true;$('rows').replaceChildren();$('count').textContent='';$('audit').textContent='Waiting for raw data audit';load(true)}
$('load').onclick=reset;$('schoolClass').onchange=reset;$('term').onchange=reset;$('next').onclick=()=>load(false);
async function confirmExportSession(expectedSchoolId,expectedUid,expectedRole){
 if(!active()||!await enforceSchoolIdle(auth,authSdk))throw Error('School session expired');
 if(auth?.currentUser?.uid!==expectedUid)throw new Error('Authentication changed');
 const session=await verifySchoolSession({schoolId:expectedSchoolId,uid:expectedUid,readDocument:async path=>{
  const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));
  return snap.exists()?snap.data():null;
 }});
 if(auth?.currentUser?.uid!==expectedUid||session.schoolId!==expectedSchoolId||session.role!==expectedRole)throw new Error('School access changed');
}
$('export').onclick=async()=>{
 if(!actor||busy||records.length===0||records.length>1500||hasMore)return;
 const current=epoch,selectedActor=actor,uid=actor.uid,expectedRole=actor.role,expectedSchoolId=schoolId,selectedClass=$('schoolClass').value,selectedTerm=$('term').value;
 $('export').disabled=true;
 try{
  await confirmExportSession(expectedSchoolId,uid,expectedRole);
  if(current!==epoch||actor!==selectedActor||actor.uid!==uid||actor.role!==expectedRole||schoolId!==expectedSchoolId||$('schoolClass').value!==selectedClass||$('term').value!==selectedTerm||busy||hasMore)return;
  const columns=['studentId','subjectId','class','term','theory','practical'];
  const workbook=excelWorkbook(columns,records.map(record=>columns.map(key=>record[key])),{sheetName:'Raw Marks'});
  const blob=workbook;
  const url=URL.createObjectURL(blob),link=document.createElement('a');
  try{
   link.href=url;link.download='smss-v47-raw-marks-'+expectedSchoolId+'-'+selectedClass+'-'+selectedTerm+'.xlsx';
   document.body.append(link);link.click();
  }finally{link.remove();URL.revokeObjectURL(url)}
  status('निर्यात भयो: '+records.length+' Excel raw records (not official grades)');
 }catch(e){if(current===epoch)status('निर्यात रोकियो: '+neError(e))}
 finally{if(current===epoch)$('export').disabled=!actor||busy||hasMore||records.length===0||records.length>1500}
};

if(requestedSchool)queueMicrotask(()=>{if(active())$('connect').click()});
return ()=>{if(disposed)return;disposed=true;epoch++;actor=null;schoolId=null;records=[];cursor=null;unsubscribe?.();};
}
if(location.pathname.endsWith('/marks-preview.html'))mountMarksPreview();
