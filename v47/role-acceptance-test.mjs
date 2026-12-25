// Explicit role smoke evidence, never production or write authorization.
import {verifySchoolSession} from './verified-school-session.mjs';
import {SCHOOL_CLASSES} from './class-catalog.mjs';
export async function runRoleAcceptance({schoolId,uid,role,readDocument,readDuties,readStudentCount,routeAvailable,assertSession,build}){
 if(!['teacher','viewer'].includes(role)||typeof assertSession!=='function'||typeof routeAvailable!=='function')throw Error('Teacher or Viewer required');
 const rows=[];let requests=0;
 const read=async fn=>{assertSession();requests++;const value=await fn();assertSession();return value};
 const check=async()=>{const session=await verifySchoolSession({schoolId,uid,readDocument:path=>read(()=>readDocument(path))});assertSession();if(session.role!==role)throw Error('Role changed')};
 const add=(label,ok,detail)=>rows.push({label,status:ok?'PASS':'FAIL',detail});
 await check();add('Fresh role verification',true,'Server school and active membership verified.');
 if(role==='teacher'){
  // The existing reader validates every assignment identity and bounds pagination.
  const duties=await read(()=>readDuties());
  if(!Array.isArray(duties)||duties.length>300||duties.some(d=>!SCHOOL_CLASSES.includes(d.classId)||!/^[A-Za-z0-9_-]{1,128}$/.test(d.subjectId??'')))throw Error('Invalid duties');
  rows.push({label:'Active assigned duties',status:duties.length?'PASS':'REVIEW',detail:duties.length+' active duties; count only.'});
  const subject=duties.some(d=>d.subjectId!=='attendance');
  for(const [path,expected] of [['teacher-assigned-class',subject],['attendance',duties.length>0],['primary-assessment',duties.some(d=>d.subjectId!=='attendance'&&['1','2','3','4','5'].includes(d.classId))],['question-paper',duties.some(d=>d.subjectId!=='attendance'&&['6','7','8','9','10'].includes(d.classId))],['students',false],['school-admin',false],['marks-entry#settingsCreateArea',false]])
   add(path+' menu permission',routeAvailable(path)===expected,expected?'Assigned menu should be available.':'Menu should be restricted.');
 }else{
  const count=await read(()=>readStudentCount());
  if(!Number.isSafeInteger(count)||count<0||count>1001)throw Error('Invalid bounded count');
  rows.push({label:'Student record access',status:count?'PASS':'REVIEW',detail:(count===1001?'1001+':count)+' records accessible; count only.'});
  for(const [path,expected] of [['students',true],['staff',true],['attendance',true],['subjects',true],['marks-entry',true],['mark-ledger',true],['grade-ledger',true],['grade-sheet',true],['teacher-assigned-class',false],['school-admin',false],['marks-entry#settingsCreateArea',false]])
   add(path+' menu permission',routeAvailable(path)===expected,expected?'Read-only menu should be available.':'Menu should be restricted.');
 }
 await check();add('Final role verification',true,'Server role rechecked.');
 rows.push({label:'Actual module rendering / Save denial / cross-school / physical device',status:'NOT TESTED',detail:'No write attempts. Menu checks are not Firestore write-denial or release proof.'});
 return Object.freeze({format:'smss-v47-role-smoke-v1',role,build:/^(?:[a-f0-9]{7,40}|local)$/.test(build??'')?build:'unknown',checkedAt:new Date().toISOString(),readOnly:true,releaseCertified:false,publicationAllowed:false,finalRoleVerified:true,readOperations:requests,rows});
}
