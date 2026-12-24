// V47 Online Result publication (School Admin, browser, Firebase Spark only).
// Publishes the verified Main Ledger Grade Sheets of one class and term (all
// students, or chosen students) as encrypted per-student sheets that open only
// with each student's Result Code (first 2 + last-name 2 letters + class). Nothing is published unless Super Admin has turned on the school flag
// onlineResultPublishingEnabled, and Rules enforce that too.
import {resultCodeBase,normalizeResultCode,sealGradeSheet,formatResultCode,resultDocumentId} from './online-result-seal.mjs';
import {MAX_CLASS_STUDENTS} from './class-size-limit.mjs';
export const RELEASED_CATALOG_KEYS=Object.freeze(['schoolId','active','expiresAt','exams','versions','updatedBy','updatedAt']);
const TERM_NAMES=Object.freeze({'1st':'First Term','2nd':'Second Term','3rd':'Third Term',final:'Final Term'});
const uidOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
export function resultScopeId({year,classId,term}){
 if(typeof year!=='string'||!/^\d{4}$/.test(year)||typeof classId!=='string'||!/^(?:[1-9]|1[0-2])$/.test(classId)||!Object.hasOwn(TERM_NAMES,term))throw Error('Invalid result scope');
 return year+'_'+classId+'_'+term;
}
export function nextResultVersion(current){
 if(current===undefined||current===null)return 'v1';
 const m=/^v([1-9]\d{0,8})$/.exec(current);if(!m)throw Error('Invalid published version');
 return 'v'+(Number(m[1])+1);
}
// A class that is not online starts from the clock, never from v1 again: sheets of an
// earlier, withdrawn publication must not become readable when someone publishes anew.
export const freshVersion=(now=Date.now())=>'v'+Math.floor(now/1000-1_760_000_000);
// Which students are online, kept in the catalog as short one-way marks (no id, name or
// code can be read back), so the Admin's list needs no extra reads.
export async function studentMark({schoolId,scopeId,studentId}){
 const h=await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(['online',schoolId,scopeId,studentId])));
 return [...new Uint8Array(h).slice(0,5)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
export async function publishedStudents({catalog,schoolId,scopeId,studentIds}){
 const exam=catalog?.versions?.[scopeId]?catalog.exams?.find(e=>e.id===scopeId):null,online=new Set();
 if(exam)for(const id of studentIds)if(!Array.isArray(exam.students)||exam.students.includes(await studentMark({schoolId,scopeId,studentId:id})))online.add(id);
 return online;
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
// The first stored spelling with English letters; a Nepali-only name gives null.
export function resultCodeName(student){
 for(const key of ['nameEnglish','name','nameEn']){
  const value=student?.[key];
  if(typeof value==='string'&&/[A-Za-z]/.test(value.normalize('NFKD')))return value;
 }
 return null;
}
export const resultMarksIncomplete=row=>!!row&&row.subjects.some(x=>x.summary?.complete!==true)&&!row.subjects.some(x=>x.summary?.absent===true);
const displayName=st=>st.nameEnglish||st.name||st.nameNepali||st.id;
export const NO_ENGLISH_NAME='अङ्ग्रेजी नाम छैन, Result Code बनेन';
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
// Pure: name+class Result Codes for one class. A stored code is kept while it still
// matches the student's current name+class letters; clashes get -2, -3 … in roll order.
export function planResultCodes({classId,students,stored=new Map()}){
 const want=new Map(students.map(st=>[st.id,resultCodeBase(resultCodeName(st),classId)]));
 const ofBase=(code,base)=>code===base||new RegExp('^'+base.replace('-','\\-')+'-([2-9]|[1-9][0-9])$').test(code);
 const codes=new Map(),used=new Set();
 for(const st of students){const old=stored.get(st.id);if(old&&ofBase(old,want.get(st.id))&&!used.has(old)){codes.set(st.id,old);used.add(old)}}
 const order=[...students].sort((a,b)=>(Number(a.rollNo)||1e9)-(Number(b.rollNo)||1e9)||String(a.id).localeCompare(String(b.id)));
 for(const st of order){
  if(codes.has(st.id))continue;
  const base=want.get(st.id);let code=base,n=2;
  while(used.has(code)){code=base+'-'+n;n++;if(n>99)throw Error('Too many same Result Codes')}
  codes.set(st.id,code);used.add(code);
 }
 return codes;
}
// Read, (re)build and save the Result Codes of a class. Admin only.
// Spark read budget: ONE document per class (result_codes/{classId}) holds every
// student's code, so a class costs 1 read and at most 1 write instead of 100+.
export const resultCodesRef=(api,db,schoolId,classId)=>api.doc(db,'schools',schoolId,'result_codes',String(classId));
export async function ensureResultCodes({db,api,auth,actor,schoolId,classId,students,check=()=>{}}){
 const uid=requireAdmin({auth,actor,schoolId});
 const verify=()=>{check();requireAdmin({auth,actor,schoolId})};
 if(!Array.isArray(students)||!students.length||students.length>MAX_CLASS_STUDENTS||students.some(s=>!uidOk(s?.id))||new Set(students.map(s=>s.id)).size!==students.length)throw Error('Verified class students required');
 const ref=resultCodesRef(api,db,schoolId,classId);
 const snap=await api.getDocFromServer(ref);verify();
 const doc=snap.exists()?snap.data():null;
 if(doc&&(doc.schoolId!==schoolId||doc.classId!==String(classId)||typeof doc.codes!=='object'||doc.codes===null))throw Error('Invalid Result Code record');
 const stored=new Map(Object.entries(doc?.codes??{}).filter(([id,c])=>typeof c==='string'));
 // A student without an English name gets no code; classmates are not held back.
 const named=students.filter(resultCodeName),unnamed=students.filter(st=>!resultCodeName(st));
 if(!named.length)throw Object.assign(Error('यी विद्यार्थीको अङ्ग्रेजी नाम छैन, Result Code बन्न सकेन: '+unnamed.map(displayName).join(', ')),{code:'smss/result-code-name'});
 const codes=planResultCodes({classId,students:named,stored});
 const changed=named.filter(st=>stored.get(st.id)!==codes.get(st.id)).map(st=>st.id);
 const extra=[...stored.keys()].some(id=>!codes.has(id));
 let retired=[];
 if(changed.length||extra||!doc){
  const batch=api.writeBatch(db);
  batch.set(ref,{schoolId,classId:String(classId),codes:Object.fromEntries(codes),updatedBy:uid,updatedAt:api.serverTimestamp()});
  retired=await retireOldCodes({db,api,batch,uid,schoolId,classId:String(classId),old:[...stored].filter(([id,code])=>codes.get(id)!==code),verify});
  verify();await batch.commit();verify();
 }
 return {codes,created:changed,unnamed,retired};
}
// A corrected name gives a new Result Code. The Grade Sheet with the old name must not stay
// open under the old code: take it offline in every exam of the class, in the same write.
// Returns the ids of students who were online and need publishing again.
async function retireOldCodes({db,api,batch,uid,schoolId,classId,old,verify}){
 if(!old.length)return [];
 const catalogRef=api.doc(db,'schools',schoolId,'released_exam_catalog','current'),snap=await api.getDocFromServer(catalogRef);verify();
 const first=snap.exists()?snap.data():null,retired=new Set();let prior=first;
 for(const exam of (first?.exams??[]).filter(e=>e?.classId===classId&&first.versions?.[e.id])){
  const online=await publishedStudents({catalog:first,schoolId,scopeId:exam.id,studentIds:old.map(([id])=>id)}),gone=new Set();
  for(const [id,code] of old)if(online.has(id)){
   batch.delete(api.doc(db,'schools',schoolId,'released_sheets',await resultDocumentId({schoolId,year:exam.year,classId,id:exam.id,version:exam.version},code)));
   gone.add(await studentMark({schoolId,scopeId:exam.id,studentId:id}));retired.add(id);
  }
  if(!gone.size||!Array.isArray(exam.students))continue;
  const students=exam.students.filter(m=>!gone.has(m));
  prior=nextCatalog({schoolId,prior,scopeId:exam.id,exam:students.length?{...exam,students}:null,expiresAt:first.expiresAt?.toDate?.()??new Date(Date.now()+86400000*2),uid,timestamp:api.serverTimestamp()});
 }
 if(retired.size)await readSchool({db,api,schoolId,verify});
 if(prior!==first){const at=prior.expiresAt?.toDate?.()??prior.expiresAt;batch.set(catalogRef,{...prior,expiresAt:api.Timestamp.fromDate(at)})}
 return [...retired];
}
// studentIds omitted: whole class as a new version (corrections replace the old one).
// studentIds given: only those students, added to the class's current version (or v1).
export async function publishClassOnlineResult({db,api,auth,actor,schoolId,year,report,expiresAt,studentIds=null,check=()=>{},onProgress=()=>{}}){
 const uid=requireAdmin({auth,actor,schoolId});
 const verify=()=>{check();requireAdmin({auth,actor,schoolId})};
 if(report?.schoolId!==schoolId||report.configuredGradePreview!==true||typeof report.printFor!=='function')throw Error('प्रमाणित Main Ledger Grade report चाहिन्छ।');
 const subset=studentIds!==null;
 if(subset&&(!Array.isArray(studentIds)||!studentIds.length||studentIds.some(id=>!report.students.some(s=>s.id===id))))throw Error('छानिएका विद्यार्थी यस कक्षामा छैनन्');
 // Whole class needs every subject complete; a chosen student needs only their own marks complete.
 if(!subset&&report.summary?.complete!==true)throw Error('पूरा कक्षा प्रकाशन गर्न सबै विषयको अङ्क Save भएको हुनुपर्छ।');
 const classId=String(report.classNo),term=report.term,scopeId=resultScopeId({year,classId,term});
 if(!(expiresAt instanceof Date)||!(expiresAt.getTime()>Date.now()+86400000))throw Error('Future expiry required');
 await readSchool({db,api,schoolId,verify});
 onProgress('Result Code तयार हुँदैछ…');
 const {codes,created,retired}=await ensureResultCodes({db,api,auth,actor,schoolId,classId,students:report.students,check});
 const catalogRef=api.doc(db,'schools',schoolId,'released_exam_catalog','current');
 const priorSnap=await api.getDocFromServer(catalogRef);verify();
 const prior=priorSnap.exists()?priorSnap.data():null;
 const current=prior?.versions?.[scopeId];
 const version=!current?freshVersion():subset?current:nextResultVersion(current);
 const exam={schoolId,year,classId,id:scopeId,version,name:TERM_NAMES[term],active:true};
 onProgress('Grade Sheet गोप्य बनाइँदैछ…');
 const sheets=[],skipped=[],done=[];
 for(const st of report.students.filter(s=>!subset||studentIds.includes(s.id))){
  const row=report.summary?.rows?.find(r=>r.studentId===st.id);
  if(resultMarksIncomplete(row)){skipped.push({studentId:st.id,name:st.nameEnglish||st.name||st.id,reason:'अङ्क अपूरो'});continue}
  if(!codes.has(st.id)){skipped.push({studentId:st.id,name:displayName(st),reason:NO_ENGLISH_NAME});continue}
  const sheet=report.printFor(st.id,{published:true});
  if(sheet?.ready===false||!sheet?.html){skipped.push({studentId:st.id,name:st.nameEnglish||st.name||st.id,reason:sheet?.reason||'Not eligible'});continue}
  if(sheet.published!==true)throw Error('Published Grade Sheet layout required');
  done.push(await studentMark({schoolId,scopeId,studentId:st.id}));
  sheets.push(await sealGradeSheet(exam,codes.get(st.id),sheet.html,{expiresAt}));
 }
 verify();
 if(!sheets.length)throw Object.assign(Error('प्रकाशन गर्न मिल्ने Grade Sheet छैन। '+skipped.map(s=>s.name+' ('+s.reason+')').join(', ')),{code:'smss/online-result-none'});
 if(new Set(sheets.map(s=>s.documentId)).size!==sheets.length)throw Error('Duplicate Result Code');
 const before=subset&&current?prior.exams?.find(e=>e.id===scopeId)?.students:null;
 exam.students=[...new Set([...(Array.isArray(before)?before:[]),...done])];
 onProgress('प्रकाशन हुँदैछ…');
 const batch=api.writeBatch(db);
 for(const {documentId,record} of sheets)batch.set(api.doc(db,'schools',schoolId,'released_sheets',documentId),{...record,iv:api.Bytes.fromUint8Array(record.iv),ciphertext:api.Bytes.fromUint8Array(record.ciphertext),expiresAt:api.Timestamp.fromDate(record.expiresAt)});
 // A corrected whole class replaces the earlier sheets: do not leave them behind.
 if(!subset&&current)for(const code of codes.values())batch.delete(api.doc(db,'schools',schoolId,'released_sheets',await resultDocumentId({schoolId,year,classId,id:scopeId,version:current},code)));
 const catalog=nextCatalog({schoolId,prior,scopeId,exam,expiresAt,uid,timestamp:api.serverTimestamp()});
 batch.set(catalogRef,{...catalog,expiresAt:api.Timestamp.fromDate(catalog.expiresAt)});
 verify();await batch.commit();verify();
 return Object.freeze({scopeId,version,published:sheets.length,skipped,newCodes:created.length,retired:retired.map(id=>({studentId:id,name:displayName(report.students.find(s=>s.id===id)??{id})})),codes:subset?new Map(studentIds.map(id=>[id,codes.get(id)])):undefined});
}
async function readPublished({db,api,schoolId,classId,scopeId,verify}){
 const snap=await api.getDocFromServer(api.doc(db,'schools',schoolId,'released_exam_catalog','current'));verify();
 const prior=snap.exists()?snap.data():null,version=prior?.versions?.[scopeId];
 if(!version)return null;
 const codeSnap=await api.getDocFromServer(resultCodesRef(api,db,schoolId,classId));verify();
 return {prior,version,exam:prior.exams?.find(e=>e.id===scopeId)??null,codes:codeSnap.exists()?codeSnap.data().codes??{}:{}};
}
async function commitWithdrawal({db,api,schoolId,scopeId,year,classId,uid,found,studentIds,exam,verify}){
 const scope={schoolId,year,classId:String(classId),id:scopeId,version:found.version},batch=api.writeBatch(db);let n=0;
 for(const id of studentIds){
  if(typeof found.codes[id]!=='string')continue;
  batch.delete(api.doc(db,'schools',schoolId,'released_sheets',await resultDocumentId(scope,found.codes[id])));n++;
 }
 const expiry=found.prior.expiresAt?.toDate?.()??new Date(Date.now()+86400000*2);
 const catalog=nextCatalog({schoolId,prior:found.prior,scopeId,exam,expiresAt:exam?expiry:new Date(Date.now()+86400000*2),uid,timestamp:api.serverTimestamp()});
 batch.set(api.doc(db,'schools',schoolId,'released_exam_catalog','current'),{...catalog,expiresAt:api.Timestamp.fromDate(catalog.expiresAt)});
 verify();await batch.commit();verify();
 return n;
}
// Take one class and exam offline: catalog entry and every sheet, in one write.
export async function unpublishClassOnlineResult({db,api,auth,actor,schoolId,year,classId,term,check=()=>{}}){
 const uid=requireAdmin({auth,actor,schoolId});
 const verify=()=>{check();requireAdmin({auth,actor,schoolId})};
 const scopeId=resultScopeId({year,classId:String(classId),term});
 await readSchool({db,api,schoolId,verify});
 const found=await readPublished({db,api,schoolId,classId,scopeId,verify});
 if(!found)return {scopeId,removed:false};
 await commitWithdrawal({db,api,schoolId,scopeId,year,classId,uid,found,studentIds:Object.keys(found.codes),exam:null,verify});
 return {scopeId,removed:true};
}
// Take chosen students offline; the class entry goes too when nobody is left.
export async function withdrawStudentsOnlineResult({db,api,auth,actor,schoolId,year,classId,term,studentIds,check=()=>{}}){
 const uid=requireAdmin({auth,actor,schoolId});
 const verify=()=>{check();requireAdmin({auth,actor,schoolId})};
 const scopeId=resultScopeId({year,classId:String(classId),term});
 await readSchool({db,api,schoolId,verify});
 const found=await readPublished({db,api,schoolId,classId,scopeId,verify});
 if(!found)return {removed:0};
 const all=Object.keys(found.codes),online=await publishedStudents({catalog:found.prior,schoolId,scopeId,studentIds:all});
 const going=studentIds.filter(id=>online.has(id));if(!going.length)return {removed:0};
 const stay=[];for(const id of all)if(online.has(id)&&!going.includes(id))stay.push(await studentMark({schoolId,scopeId,studentId:id}));
 const n=await commitWithdrawal({db,api,schoolId,scopeId,year,classId,uid,found,studentIds:going,exam:stay.length&&found.exam?{...found.exam,students:stay}:null,verify});
 return {removed:n};
}
// Printable Result Code slips (Admin only). Codes are shown, never logged.
export function resultCodeSlipsHtml({schoolName,classId,students,codes}){
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const rows=students.map((s,i)=>'<tr><td>'+(i+1)+'</td><td>'+esc(s.nameEnglish||s.name||s.id)+'</td><td style="font:bold 16px monospace;letter-spacing:1px">'+esc(codes.has(s.id)?formatResultCode(codes.get(s.id)):'—')+'</td></tr>').join('');
 return '<!doctype html><html lang="ne"><head><meta charset="utf-8"><title>Result Code — Class '+esc(classId)+'</title><meta name="robots" content="noindex,nofollow"><style>body{font-family:Arial,sans-serif}table{border-collapse:collapse;width:100%}td,th{border:1px solid #555;padding:8px}</style></head><body><h2>'+esc(schoolName)+' — कक्षा '+esc(classId)+' Result Code</h2><p>यो सूची गोप्य राख्नुहोस्। हरेक विद्यार्थीलाई आफ्नो Code मात्र दिनुहोस्।</p><table><thead><tr><th>S.N.</th><th>Student</th><th>Result Code</th></tr></thead><tbody>'+rows+'</tbody></table></body></html>';
}
