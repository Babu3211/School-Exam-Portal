// V47 Online Result publication (School Admin, browser, Firebase Spark only).
// Publishes the verified Main Ledger Grade Sheets of one class and term as
// encrypted per-student sheets that open only with each student's secret Result
// Code. Nothing is published unless Super Admin has turned on the school flag
// onlineResultPublishingEnabled, and Rules enforce that too.
import {generateResultCode,normalizeResultCode,sealGradeSheet,formatResultCode} from './online-result-seal.mjs';
import {MAX_CLASS_STUDENTS} from './class-size-limit.mjs';
export const RELEASED_CATALOG_KEYS=Object.freeze(['schoolId','active','expiresAt','exams','versions','updatedBy','updatedAt']);
const TERM_NAMES=Object.freeze({'1st':'First Term','2nd':'Second Term','3rd':'Third Term',final:'Final Term'});
const uidOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
export function resultScopeId({year,classId,term}){
 if(typeof year!=='string'||!/^\d{4}$/.test(year)||typeof classId!=='string'||!/^(?:[1-9]|10)$/.test(classId)||!Object.hasOwn(TERM_NAMES,term))throw Error('Invalid result scope');
 return year+'_'+classId+'_'+term;
}
export function nextResultVersion(current){
 if(current===undefined||current===null)return 'v1';
 const m=/^v([1-9]\d{0,8})$/.exec(current);if(!m)throw Error('Invalid published version');
 return 'v'+(Number(m[1])+1);
}
// Pure: new catalog content with this exam added/replaced (or removed when exam is null).
export function nextCatalog({schoolId,prior,scopeId,exam,expiresAt,uid,timestamp}){
 const exams=(Array.isArray(prior?.exams)?prior.exams:[]).filter(e=>e?.id!==scopeId&&e?.active===true&&e.schoolId===schoolId);
 const versions={...(prior?.versions&&typeof prior.versions==='object'?prior.versions:{})};
 delete versions[scopeId];
 for(const k of Object.keys(versions))if(!exams.some(e=>e.id===k))delete versions[k];
 if(exam){exams.push(exam);versions[scopeId]=exam.version}
 if(exams.length>240)throw Error('Too many published exams');
 const priorExpiry=prior?.expiresAt?.toDate?.()??(prior?.expiresAt instanceof Date?prior.expiresAt:null);
 const keep=priorExpiry&&priorExpiry>expiresAt?priorExpiry:expiresAt;
 return {schoolId,active:exams.length>0,expiresAt:keep,exams,versions,updatedBy:uid,updatedAt:timestamp};
}
function requireAdmin({auth,actor,schoolId}){
 const uid=auth?.currentUser?.uid;
 if(!uid||actor?.uid!==uid||actor.role!=='school_admin'||actor.active!==true||actor.schoolId!==schoolId)throw Error('School Admin required');
 return uid;
}
async function readSchool({db,api,schoolId,verify}){
 const s=await api.getDocFromServer(api.doc(db,'schools',schoolId));verify();
 const d=s.exists()?s.data():null;
 if(d?.id!==schoolId||d.active!==true)throw Error('Active school required');
 if(d.onlineResultPublishingEnabled!==true)throw Object.assign(Error('यस विद्यालयमा Online Result प्रकाशन अझै खुला छैन। Super Admin ले अनुमति दिनुपर्छ।'),{code:'smss/online-result-disabled'});
 return d;
}
// Read (and create when missing) the private Result Codes of a class. Admin only.
export async function ensureResultCodes({db,api,auth,actor,schoolId,studentIds,check=()=>{},create=true}){
 const uid=requireAdmin({auth,actor,schoolId});
 const verify=()=>{check();requireAdmin({auth,actor,schoolId})};
 if(!Array.isArray(studentIds)||!studentIds.length||studentIds.length>MAX_CLASS_STUDENTS||studentIds.some(x=>!uidOk(x))||new Set(studentIds).size!==studentIds.length)throw Error('Verified class students required');
 const codes=new Map(),missing=[];
 for(let i=0;i<studentIds.length;i+=25){
  const part=await Promise.all(studentIds.slice(i,i+25).map(async id=>[id,await api.getDocFromServer(api.doc(db,'schools',schoolId,'result_codes',id))]));verify();
  for(const [id,snap] of part){
   if(snap.exists()){const d=snap.data();if(d.schoolId!==schoolId||d.studentId!==id)throw Error('Invalid Result Code record');codes.set(id,normalizeResultCode(d.code))}
   else missing.push(id);
  }
 }
 const created=[];
 if(missing.length&&create){
  const used=new Set(codes.values()),batch=api.writeBatch(db);
  for(const id of missing){
   let code;do{code=generateResultCode()}while(used.has(code));used.add(code);
   batch.set(api.doc(db,'schools',schoolId,'result_codes',id),{schoolId,studentId:id,code,createdBy:uid,createdAt:api.serverTimestamp()});
   codes.set(id,code);created.push(id);
  }
  verify();await batch.commit();verify();
 }
 return {codes,created,missing:create?[]:missing};
}
// Publish (or republish as a new version) one class+term from a verified Grade report.
export async function publishClassOnlineResult({db,api,auth,actor,schoolId,year,report,expiresAt,check=()=>{},onProgress=()=>{}}){
 const uid=requireAdmin({auth,actor,schoolId});
 const verify=()=>{check();requireAdmin({auth,actor,schoolId})};
 if(report?.schoolId!==schoolId||report.configuredGradePreview!==true||typeof report.printFor!=='function'||report.summary?.complete!==true)throw Error('पूरा र प्रमाणित Main Ledger Grade report चाहिन्छ (सबै विषयको अङ्क Save भएको)।');
 const classId=String(report.classNo),term=report.term,scopeId=resultScopeId({year,classId,term});
 if(!(expiresAt instanceof Date)||!(expiresAt.getTime()>Date.now()+86400000))throw Error('Future expiry required');
 await readSchool({db,api,schoolId,verify});
 const students=report.students.map(s=>s.id);
 onProgress('Result Code तयार हुँदैछ…');
 const {codes,created}=await ensureResultCodes({db,api,auth,actor,schoolId,studentIds:students,check});
 const catalogRef=api.doc(db,'schools',schoolId,'released_exam_catalog','current');
 const priorSnap=await api.getDocFromServer(catalogRef);verify();
 const prior=priorSnap.exists()?priorSnap.data():null;
 const version=nextResultVersion(prior?.versions?.[scopeId]);
 const exam={schoolId,year,classId,id:scopeId,version,name:TERM_NAMES[term],active:true};
 onProgress('Grade Sheet गोप्य बनाइँदैछ…');
 const sheets=[],skipped=[];
 for(const st of report.students){
  const sheet=report.printFor(st.id,{published:true});
  if(sheet?.ready===false||!sheet?.html){skipped.push({studentId:st.id,name:st.nameEnglish||st.name||st.id,reason:sheet?.reason||'Not eligible'});continue}
  if(sheet.published!==true)throw Error('Published Grade Sheet layout required');
  sheets.push(await sealGradeSheet(exam,codes.get(st.id),sheet.html,{expiresAt}));
 }
 verify();
 if(!sheets.length)throw Error('प्रकाशन गर्न मिल्ने Grade Sheet छैन।');
 if(new Set(sheets.map(s=>s.documentId)).size!==sheets.length)throw Error('Duplicate Result Code');
 onProgress('प्रकाशन हुँदैछ…');
 const batch=api.writeBatch(db);
 for(const {documentId,record} of sheets)batch.set(api.doc(db,'schools',schoolId,'released_sheets',documentId),{...record,iv:api.Bytes.fromUint8Array(record.iv),ciphertext:api.Bytes.fromUint8Array(record.ciphertext),expiresAt:api.Timestamp.fromDate(record.expiresAt)});
 const catalog=nextCatalog({schoolId,prior,scopeId,exam,expiresAt,uid,timestamp:api.serverTimestamp()});
 batch.set(catalogRef,{...catalog,expiresAt:api.Timestamp.fromDate(catalog.expiresAt)});
 verify();await batch.commit();verify();
 return Object.freeze({scopeId,version,published:sheets.length,skipped,newCodes:created.length});
}
// Withdraw one class+term from the public catalog (sheets stay unreadable: no catalog version).
export async function unpublishClassOnlineResult({db,api,auth,actor,schoolId,year,classId,term,check=()=>{}}){
 const uid=requireAdmin({auth,actor,schoolId});
 const verify=()=>{check();requireAdmin({auth,actor,schoolId})};
 const scopeId=resultScopeId({year,classId:String(classId),term});
 await readSchool({db,api,schoolId,verify});
 const ref=api.doc(db,'schools',schoolId,'released_exam_catalog','current');
 const snap=await api.getDocFromServer(ref);verify();
 if(!snap.exists()||!snap.data().versions?.[scopeId])return {scopeId,removed:false};
 const prior=snap.data();
 const catalog=nextCatalog({schoolId,prior,scopeId,exam:null,expiresAt:new Date(Date.now()+86400000*2),uid,timestamp:api.serverTimestamp()});
 await api.setDoc(ref,{...catalog,expiresAt:api.Timestamp.fromDate(catalog.expiresAt)});verify();
 return {scopeId,removed:true};
}
// Printable Result Code slips (Admin only). Codes are shown, never logged.
export function resultCodeSlipsHtml({schoolName,classId,students,codes}){
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const rows=students.map((s,i)=>'<tr><td>'+(i+1)+'</td><td>'+esc(s.nameEnglish||s.name||s.id)+'</td><td style="font:bold 16px monospace;letter-spacing:1px">'+esc(codes.has(s.id)?formatResultCode(codes.get(s.id)):'—')+'</td></tr>').join('');
 return '<!doctype html><html lang="ne"><head><meta charset="utf-8"><title>Result Code — Class '+esc(classId)+'</title><meta name="robots" content="noindex,nofollow"><style>body{font-family:Arial,sans-serif}table{border-collapse:collapse;width:100%}td,th{border:1px solid #555;padding:8px}</style></head><body><h2>'+esc(schoolName)+' — कक्षा '+esc(classId)+' Result Code</h2><p>यो सूची गोप्य राख्नुहोस्। हरेक विद्यार्थीलाई आफ्नो Code मात्र दिनुहोस्।</p><table><thead><tr><th>S.N.</th><th>Student</th><th>Result Code</th></tr></thead><tbody>'+rows+'</tbody></table></body></html>';
}
