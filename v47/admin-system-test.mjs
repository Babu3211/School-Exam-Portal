// Explicit, bounded, read-only school Admin diagnostics. Never a release certificate.
import {verifySchoolSession} from './verified-school-session.mjs';
import {validateConfiguredMarkComponents,inspectConfiguredClassMarks} from './configured-mark-preflight.mjs';
import {completeClassDraftId} from './complete-class-draft-document.mjs';
import {previewGrade,previewFinalGrade} from './iemis-grade-preview.mjs';
import {validateAttendance} from './attendance-service.mjs';
import {rowsFromV46IemisXlsxTable} from './iemis-preview-xlsx-rows.mjs';
export const SYSTEM_TEST_QUERY_CAP=31;
export const SYSTEM_TEST_COUNT_CAP=1001;
const idOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const scopes=Object.freeze(['5','9']);
const term='1st';
const routes=Object.freeze(['exams','subjects','marks-entry','mark-ledger','grade-ledger','grade-sheet','primary-assessment','attendance','students','staff','report-preview']);
const fail=()=>{throw Error('Diagnostic validation failed')};
function synthetic(){
 const s='999990001',scope={schoolId:s,classId:'5',subjectId:'sample',examId:term};
 const settings={...scope,active:true,components:[{key:'count',name:'No. of Learning Achievement',fullMarks:5},{key:'score',name:'Obtained Learning Achievement',fullMarks:20}]};
 const valid=inspectConfiguredClassMarks({...scope,settings,expectedStudentIds:['sample'],drafts:[{studentId:'sample',values:{count:5,score:20}}]});
 const invalid=inspectConfiguredClassMarks({...scope,settings,expectedStudentIds:['sample'],drafts:[{studentId:'sample',values:{count:2,score:9}}]});
 const cases=[
 ['Primary mark validation',valid.complete&&!invalid.complete&&valid.writeAuthorized===false],
 ['Grade calculation',previewGrade(90)?.grade==='A+'&&previewGrade(34)?.grade==='NG'&&previewFinalGrade(4)?.grade==='A+'&&previewGrade(101)===null],
 ['Attendance validation',validateAttendance({date:'2026-12-09',class:'5',studentId:'sample',present:true}).present===true],
 ['Excel table validation',rowsFromV46IemisXlsxTable([['IEMIS Code','Student Name','Class','Student IEMIS Id'],[s,'Synthetic student','5','sample']]).length===1]
 ];
 return cases.map(([label,ok])=>({label,kind:'synthetic',status:ok?'PASS':'FAIL',detail:'Local sample only; no real records changed.'}));
}
export async function runAdminSystemTest({schoolId,uid,role,readDocument,list,readCount,assertSession,routeAvailable,build}){
 if(role!=='school_admin'||!idOk(uid)||typeof assertSession!=='function'||typeof readDocument!=='function'||typeof list!=='function'||typeof readCount!=='function'||typeof routeAvailable!=='function')throw Error('School Admin required');
 const rows=[];let calls=0;let stopped=false;let rosterReady=false;let stage='Initial school authorization';
 const add=(label,status,detail,kind='live-read')=>rows.push(Object.freeze({label,status,detail,kind}));
 const read=async(fn)=>{assertSession();calls++;const result=await fn();assertSession();return result};
 const check=async()=>{assertSession();const s=await verifySchoolSession({schoolId,uid,readDocument:path=>read(async()=>{const result=await readDocument(path);if(path==='schools/'+schoolId)rosterReady=result?.rosterManifestMode==='ready';return result})});assertSession();if(s.role!=='school_admin')throw Error('School Admin required')};
 // Initial authorization fails closed without any report or additional data reads.
 await check();
 add('School Admin permission','PASS','Fresh server membership and school verification.');
 const capCount=async(name,filters=[])=>{
  const n=await read(()=>readCount(name,filters,SYSTEM_TEST_COUNT_CAP));
  if(!Number.isSafeInteger(n)||n<0||n>SYSTEM_TEST_COUNT_CAP)fail();
  return n;
 };
 const ntext=n=>n===SYSTEM_TEST_COUNT_CAP?'1001+':String(n);
 const countRow=async(label,name,filters=[])=>{
  stage=label;const n=await capCount(name,filters);add(label,n?'PASS':'REVIEW',ntext(n)+' records accessible; count only.');
 };
 try{
  await countRow('Student records','students');
  await countRow('Staff records','staff');
  await countRow('Examinations','exams');
  await countRow('Attendance records','attendance');
  await countRow('CDC observations (2083)','cdc_observations',[['schoolId',schoolId],['academicYear','2083']]);
  await countRow('CDC indicator blocks (2083)','cdc_serofero_indicators',[['schoolId',schoolId],['academicYear','2083']]);
  // Sample two fixed classes, one term; never scan the entire marks collection.
  for(const cls of scopes){
   const prefix='Class '+cls+' / First Term';
   stage=prefix+' roster';
   // Rules permit manifest reads ONLY for explicitly ready schools. Legacy or
   // bootstrap schools must not probe a known-denied path or activate anything.
   const manifest=rosterReady?await read(()=>readDocument('schools/'+schoolId+'/class_roster_manifests/'+cls)):null;
   const valid=manifest?.schoolId===schoolId&&manifest.classId===cls&&Number.isSafeInteger(manifest.version)&&manifest.version>0&&Array.isArray(manifest.ids)&&manifest.ids.length<=1500&&manifest.ids.every(idOk)&&new Set(manifest.ids).size===manifest.ids.length;
   add(prefix+' roster',valid&&manifest.ids.length?'PASS':'REVIEW',valid?String(manifest.ids.length)+' active roster entries.':rosterReady?'Compact roster not verified.':'School roster mode not ready; manifest read skipped.');
   stage=prefix+' subjects';const subjects=await read(()=>list('subjects',[['class',cls],['active',true]],SYSTEM_TEST_QUERY_CAP));
   stage=prefix+' examination settings';const settings=await read(()=>list('mark_settings',[['classId',cls],['examId',term],['active',true]],SYSTEM_TEST_QUERY_CAP));
   if(!Array.isArray(subjects)||!Array.isArray(settings)||subjects.length>SYSTEM_TEST_QUERY_CAP||settings.length>SYSTEM_TEST_QUERY_CAP)fail();
   if(subjects.length===SYSTEM_TEST_QUERY_CAP||settings.length===SYSTEM_TEST_QUERY_CAP){add(prefix+' settings','REVIEW','Sample cap reached; coverage not certified.');}
   else{
    const expected=new Set();let good=0,bad=0;
    for(const s of subjects){if(s.schoolId!==schoolId||s.class!==cls||s.active!==true||!idOk(s.id)||expected.has(s.id))fail();expected.add(s.id)}
    const seen=new Set();
    for(const item of settings){
     try{
      if(!expected.has(item.subjectId)||seen.has(item.subjectId)||item.id!==completeClassDraftId({classId:cls,subjectId:item.subjectId,examId:term}))fail();
      seen.add(item.subjectId);
      validateConfiguredMarkComponents(item,{schoolId,classId:cls,subjectId:item.subjectId,examId:term});good++;
     }catch{bad++}
    }
    add(prefix+' subject / examination settings',expected.size>0&&good===expected.size&&!bad?'PASS':'REVIEW',good+'/'+expected.size+' valid canonical settings; '+bad+' invalid or duplicate.');
   }
   await countRow(prefix+' saved Admin drafts','class_mark_drafts',[['classId',cls],['examId',term]]);
   await countRow(prefix+' saved historical marks','marks',[['class',cls],['term',term]]);
  }
  stage='Native route checks';
  // Route checks are registered authorized native entries, not end-to-end rendering.
  for(const name of routes)add(name+' route',routeAvailable(name)?'PASS':'FAIL','Native route registration and Admin menu only.','route');
  stage='Local sample validation';rows.push(...synthetic().map(Object.freeze));
  stage='Final school authorization';await check();add('Final Admin verification','PASS','Fresh server school and membership verification.');
 }catch(error){
  // Stop on first remote error; do not retry quota or denied reads or expose error strings.
  assertSession();stopped=true;
  const code=String(error?.code??'').split('/').pop();
  const safe=['resource-exhausted','permission-denied','unavailable','deadline-exceeded','unauthenticated','failed-precondition'].includes(code)?code:'validation-or-connection';
  add('System test stopped','FAIL',stage+': '+safe+'; remaining checks not run. Final permission not verified.');
  // No previously collected school counts when final membership cannot be verified.
  rows.splice(0,rows.length-1);
 }
 assertSession();
 add('Real Save / Edit / Publish','NOT TESTED','No mutations permitted.','manual');
 add('Report rendering / print / actual Excel file / mobile','NOT TESTED','Manual or independent browser acceptance required.','manual');
 add('Teacher / Viewer / second school / IEMIS parity','NOT TESTED','Independent live authorization and comparison required.','manual');
 return Object.freeze({format:'smss-v47-read-only-system-test-v1',build:/^(?:[a-f0-9]{7,40}|local)$/.test(build??'')?build:'unknown',checkedAt:new Date().toISOString(),sample:'Classes 5 and 9 / First Term; CDC 2083',readOnly:true,publicationAllowed:false,releaseCertified:false,finalAdminVerified:!stopped,serverRequests:calls,rows:Object.freeze(rows)});
}
export function systemTestReportText(report){
 if(report?.format!=='smss-v47-read-only-system-test-v1'||report.readOnly!==true||report.releaseCertified!==false||report.publicationAllowed!==false||!Array.isArray(report.rows))throw Error('Diagnostic report required');
 return JSON.stringify(report,null,2);
}
