// Original V47 reviewed Save grade loader, outside portal production mounting.
// One consistent read-only transaction; no writes or official publication.
import {createPublicKey,sign,verify} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {createBackend} from './backend.mjs';
import * as api from './firestore.mjs';
import {decode,fail} from './values.mjs';
import {privateDevicePath} from './offline-device-server.mjs';
import {checkedReportRequest,checkedReportSnapshot,checkedReportData,REPORT_SNAPSHOT,MAX_REPORT_BYTES,MAX_REPORT_BASE64} from './offline-report-contract.mjs';
import {CLOCK_SKEW_MS,asHex,fromHex,textBytes,same} from './offline-device-contract.mjs';
import {loadSparkReviewedSaveReport} from '../v47/spark-reviewed-save-report.mjs';
import {rollOrSymbol} from '../v47/v46-ledger-layout.mjs';
import {brandingMain} from '../v47/school-branding.mjs';
import {iemisEscape} from '../v47/iemis-ledger.js';
const denied=()=>fail('permission-denied','Active private School Admin device required');
const stale=()=>fail('failed-precondition','Complete reviewed class grades required; refresh online');
const invalid=()=>fail('invalid-argument','Invalid offline report request');
const P256=Buffer.from('3059301306072a8648ce3d020106082a8648ce3d030107034200','hex');
const opts=key=>({key,dsaEncoding:'ieee-p1363'});
// Strict parsing only of known, escaped, original V47 generated table fragments.
// This applies the same simplifyLedgerTable column-removal recipe on the server
// so DOB/parent/registration fields never enter the cached ledger payload.
function tableRows(html,tag){
 if(typeof html!=='string'||html.length>1500000)throw stale();
 const rows=[...html.matchAll(/<tr>(.*?)<\/tr>/gs)];
 if(rows.map(r=>r[0]).join('')!==html)throw stale();
 return rows.map(r=>{
  const cells=[...r[1].matchAll(new RegExp('<'+tag+'(?: (?:rowspan|colspan)="[1-9][0-9]?")?>([^<>]*)</'+tag+'>','g'))];
  if(!cells.length||cells.map(c=>c[0]).join('')!==r[1])throw stale();
  return cells.map(c=>({html:c[0],text:c[1]}));
 });
}
export function compactReportLedger(ledger,students){
 const head=tableRows(ledger.head,'th'),body=tableRows(ledger.body,'td');
 if(![1,2].includes(head.length)||body.length!==students.length)throw stale();
 const first=head[0],names=first.map(c=>c.text),symbol=names.findIndex(n=>/^Symbol (?:Number|No\.)$/.test(n));
 if(names[0]==='S.N.'&&names[1]==='Student Name'&&names[2]==='Roll / Symbol No.')return {head:ledger.head,body:ledger.body};
 if(symbol!==7||names.slice(0,8).join('|')!=='S.No.|School Name|School Code|Student Name|Dob|Father Name|Mother Name|Symbol Number'||body.some(r=>r.length<9))throw stale();
 first[0].html=first[0].html.replace('S.No.','S.N.');
 first[symbol].html=first[symbol].html.replace('Symbol Number','Roll / Symbol No.');
 for(let i=0;i<body.length;i++)if(!body[i][symbol].text.trim())body[i][symbol].html='<td>'+iemisEscape(rollOrSymbol(students[i]))+'</td>';
 for(const r of [first,...body])for(const i of [6,5,4,2,1])r.splice(i,1);
 const html=rows=>rows.map(r=>'<tr>'+r.map(c=>c.html).join('')+'</tr>').join('');
 return {head:html(head),body:html(body)};
}
function markedSheet(html,issuedAt){
 if(!html.startsWith('<!doctype html>')||!html.includes('</style></head><body><main class="sheet"'))throw stale();
 const note='OFFLINE COPY — INTERNAL ONLY — Snapshot '+new Date(issuedAt).toISOString();
 return html.replace('</style>','.sheet .smss-offline-copy{position:absolute;bottom:2mm;left:3mm;right:3mm;text-align:center;font:6pt Arial,sans-serif;color:#8a1d28;font-weight:bold;z-index:2}</style>')
  .replace(/<main class="sheet"[^>]*>/,tag=>tag+'<div class="smss-offline-copy">'+note+' — NOT OFFICIAL</div>');
}
export function createExperimentalOfflineReports({storage,rules,signingKey,allowSchool,now=Date.now}={}){
 if(!storage?.transaction||typeof rules!=='string'||signingKey?.type!=='private'||signingKey.asymmetricKeyType!=='ec'||signingKey.asymmetricKeyDetails?.namedCurve!=='prime256v1'||typeof allowSchool!=='function')throw Error('Explicit isolated report configuration required');
 async function snapshot(user,request){
  let body;try{body=checkedReportRequest(request);}catch{throw invalid();}
  const {scope,selection,deviceId,publicKey,serial}=body;
  if(user?.auth?.uid!==scope.uid||user.unrestricted===true||allowSchool(scope.schoolId)!==true)throw denied();
  if(Math.abs(now()-body.issuedAt)>CLOCK_SKEW_MS)throw stale();
  let verified=false;try{const key=createPublicKey({key:Buffer.concat([P256,Buffer.from(fromHex(publicKey,65))]),type:'spki',format:'der'});verified=verify('sha256',textBytes(body),opts(key),fromHex(request.proof,64));}catch{}
  if(!verified)throw denied();
  return storage.transaction(true,async tx=>{
   const root='schools/'+scope.schoolId,memberPath=root+'/members/'+scope.uid,devicePath=privateDevicePath(scope);
   const device=(await tx.read([devicePath])).get(devicePath)?.data;
   if(!device?.active||!same(device.scope,scope)||device.deviceId!==deviceId||device.publicKey!==publicKey||device.serial!==serial||device.role!=='school_admin'||device.selection?.classId!==selection.classId||!Number.isSafeInteger(device.expiresAt)||now()>=device.expiresAt)throw denied();
   // The outer repeatable read pins queries and all records. Inner commit
   // may verify read versions only; the storage proxy refuses actual writes.
   const backend=createBackend({rules,storage:{transaction:(_readOnly,work)=>work({read:p=>tx.read(p),list:(p,q)=>tx.list(p,q),write:async m=>{if(m.size)throw denied();}})},now});
   const allowed=p=>p===root||p===memberPath||p===root+'/school_settings/profile'||p===root+'/login_branding/main'||p===root+'/class_roster_manifests/'+selection.classId||p.startsWith(root+'/subjects/')||['mark_settings','spark_reviewed_class_saves','elective_roster_manifests'].some(c=>p.startsWith(root+'/'+c+'/'+selection.classId+'_'));
   const db=new api.Firestore(async(op,b)=>{
    if(op==='get'&&b.paths.every(allowed))return backend.get(user,b.paths);
    if(op==='commit'&&b.writes.every(w=>w.op==='verify'&&allowed(w.path)))return backend.commit(user,b.writes);
    if(op==='query'){
     const q=b.query,filters=q.filters.map(f=>[f.field?.join('.'),f.op,decode(f.value)]).sort((a,b)=>a[0].localeCompare(b[0]));
     const expect=q.collection===root+'/students'||q.collection===root+'/subjects'?[['class','==',selection.classId]]:q.collection===root+'/mark_settings'?[['active','==',true],['classId','==',selection.classId],['examId','==',selection.term]]:null;
     if(q.limit===101&&expect&&same(filters,expect))return backend.query(user,q);
    }
    throw denied();
   });
   const [s,m]=await backend.get(user,[root,memberPath]),school=s.data===undefined?null:decode(s.data),member=m.data===undefined?null:decode(m.data);
   if(school?.id!==scope.schoolId||school.active!==true||school.rosterManifestMode!=='ready'||school.sparkReviewedClassSavesEnabled!==true||member?.schoolId!==scope.schoolId||member.uid!==scope.uid||member.active!==true||member.role!=='school_admin'||m.version!==device.memberVersion)throw denied();
   let report;try{report=await loadSparkReviewedSaveReport({db,api,auth:{currentUser:{uid:scope.uid}},actor:{...scope,role:'school_admin',active:true},schoolId:scope.schoolId,classNo:selection.classId,term:selection.term,assertCurrent:()=>{},configuredGrade:true,reuseRoster:false});}catch(e){if(e?.name==='FirebaseError')throw e;throw stale();}
   if(!report.reviewedSavePreview||!report.configuredGradePreview||report.official!==false||report.publicationAllowed!==false||report.unconfiguredSubjectCount||report.missingSubjectCount||!Array.isArray(report.summary?.rows)||report.students.length<1||report.students.length>100||report.summary.rows.some(r=>!r.subjects.length||r.subjects.some(s=>s.missing||!(s.summary?.complete===true||s.summary?.absent===true))))throw stale();
   const issuedAt=now();if(issuedAt>=device.expiresAt)throw stale();
   const b=(await backend.get(user,[root+'/login_branding/main']))[0],logo=brandingMain(scope.schoolId,b.data===undefined?null:decode(b.data))?.logo??'';
   const schoolView={nameEnglish:report.school.nameEnglish,addressEnglish:report.school.addressEnglish??''};
   const sheets=report.students.map(st=>{
    const p=report.printFor(st.id);if(!p.ready||p.published)throw stale();
    return {id:st.id,name:String(st.nameEnglish??st.name??st.id),html:markedSheet(p.html,issuedAt)};
   });
   const data={school:schoolView,logo,ledger:compactReportLedger(report.ledger,report.students),sheets,source:'reviewed-save',internalOnly:true};
   try{checkedReportData(data);}catch{throw stale();}
   const plain=Buffer.from(JSON.stringify(data));if(plain.length>MAX_REPORT_BYTES)throw fail('resource-exhausted','Offline report exceeds safe size');
   const zip=gzipSync(plain).toString('base64');if(zip.length>MAX_REPORT_BASE64)throw fail('resource-exhausted','Offline report exceeds safe size');
   const envelope={schema:REPORT_SNAPSHOT,scope,deviceId,publicKey,serial,selection,issuedAt,expiresAt:device.expiresAt,encoding:'gzip+base64',data:zip};
   const result={...envelope,signature:asHex(sign('sha256',textBytes(envelope),opts(signingKey)))};
   checkedReportSnapshot(result);return result;
  });
 }
 return Object.freeze({snapshot});
}
export function experimentalReportHandlers(reports){
 return {'offline:reportSnapshot':async({body,user})=>{const a=await user();if(!a)throw fail('unauthenticated','Login required');return reports.snapshot({auth:{uid:a.uid,token:{sub:a.uid,email:a.email,email_verified:a.emailVerified===true}}},body);}};
}
