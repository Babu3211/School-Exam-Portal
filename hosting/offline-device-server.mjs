// Experimental own-hosting device registration and signed least-data snapshots.
// Does not create accounts, change Rules, modify school documents or register live endpoints.
import {createHash,createPublicKey,sign,verify} from 'node:crypto';
import {createBackend} from './backend.mjs';
import {decode,encode,fail} from './values.mjs';
import {checkedScope,canonicalJson} from './offline-replay-contract.mjs';
import {DEVICE_GRANT,MAX_GRANT_MS,CLOCK_SKEW_MS,MAX_STAFF,checkedDeviceRequest,checkedGrant,textBytes,fromHex,asHex,fields,idOK} from './offline-device-contract.mjs';
import {compactDraftRoster} from '../v47/draft-roster-source.mjs';
import {isActiveEnrolledStudent} from '../v47/student-enrollment-status.mjs';
import {studentDisplayName} from '../v47/student-display-name.mjs';
const deny=()=>fail('permission-denied','Current authorized offline device required');
const invalid=()=>fail('invalid-argument','Invalid offline device request');
const stale=()=>fail('aborted','Offline roster changed; review online');
const keyOpts=key=>({key,dsaEncoding:'ieee-p1363'});
const P256_PREFIX=Buffer.from('3059301306072a8648ce3d020106082a8648ce3d030107034200','hex');
function importPoint(point){return createPublicKey({key:Buffer.concat([P256_PREFIX,Buffer.from(fromHex(point,65))]),type:'spki',format:'der'});}
export const privateDevicePath=scope=>'__smss_offline_devices__/'+createHash('sha256').update(canonicalJson(checkedScope(scope))).digest('hex');
const safe=x=>typeof x==='string'?x.trim().slice(0,160):'';
const query=(collection,filters,limit)=>({collection,filters:filters.map(([field,value])=>({field:[field],op:'==',value:encode(value)})),orders:[{field:null,down:false}],limit});
const idOf=(path,base)=>path.startsWith(base+'/')?path.slice(base.length+1):'';
function row(raw,base,schoolId){const id=idOf(raw.path,base),data=decode(raw.data);if(!idOK(id)||data?.schoolId!==schoolId)throw stale();return {id,data};}
export function createExperimentalOfflineDevices({storage,rules,signingKey,allowSchool,now=Date.now,grantTtlMs=12*60*60*1000}={}){
 if(!storage?.transaction||typeof rules!=='string'||signingKey?.type!=='private'||signingKey.asymmetricKeyType!=='ec'||signingKey.asymmetricKeyDetails?.namedCurve!=='prime256v1'||typeof allowSchool!=='function'||!Number.isSafeInteger(grantTtlMs)||grantTtlMs<1000||grantTtlMs>MAX_GRANT_MS)throw Error('Explicit experimental device configuration required');
 const publicKey=asHex(createPublicKey(signingKey).export({type:'spki',format:'der'}).subarray(-65));
 function owner(user,scope){if(user?.auth?.uid!==scope.uid||user.unrestricted===true||allowSchool(scope.schoolId)!==true)throw deny();}
 function request(user,input){
  let body;try{body=checkedDeviceRequest(input);}catch{throw invalid();}
  const scope=checkedScope(body.scope);owner(user,scope);
  if(Math.abs(now()-body.issuedAt)>CLOCK_SKEW_MS)throw fail('failed-precondition','Device clock or request expired; reconnect');
  let ok=false;try{ok=verify('sha256',textBytes(body),keyOpts(importPoint(body.publicKey)),fromHex(input.proof,64));}catch{}
  if(!ok)throw deny();return body;
 }
 async function snapshot(tx,user,scope,selection){
  const backend=createBackend({rules,storage:{transaction:(_readOnly,work)=>work(tx)},now});
  const base='schools/'+scope.schoolId,memberPath=base+'/members/'+scope.uid;
  const get=async p=>{const [r]=await backend.get(user,[p]);return [r.data===undefined?null:decode(r.data),r.version];};
  const [[school],[member,memberVersion]]=await Promise.all([get(base),get(memberPath)]);
  if(school?.id!==scope.schoolId||school.active!==true||school.rosterManifestMode!=='ready'||member?.schoolId!==scope.schoolId||member.uid!==scope.uid||member.active!==true||!['school_admin','teacher'].includes(member.role))throw deny();
  if(member.role==='teacher'){
   if(selection.includeStaff)throw deny();
   const dutyBase=base+'/teacher_assignments',found=(await backend.query(user,query(dutyBase,[['uid',scope.uid],['classId',selection.classId]],101))).docs;
   if(found.length>100)throw deny();
   let eligible=false;
   for(const r of found){
    const id=idOf(r.path,dutyBase),a=decode(r.data);
    if(a?.schoolId!==scope.schoolId)throw stale();
    if(a.uid!==scope.uid||a.classId!==selection.classId||a.active!==true||!idOK(a.subjectId)||id!==[scope.schoolId,scope.uid,selection.classId,a.subjectId].join(':'))continue;
    if(a.subjectId==='attendance'){eligible=true;break;}
    const [sub]=await get(base+'/subjects/'+a.subjectId);
    if(sub?.schoolId===scope.schoolId&&sub.class===selection.classId&&sub.active===true){eligible=true;break;}
   }
   if(!eligible)throw deny();
  }
  const [manifest]=await get(base+'/class_roster_manifests/'+selection.classId);
  let roster;try{roster=compactDraftRoster({exists:()=>manifest!==null,data:()=>manifest},scope.schoolId,selection.classId);}catch{throw stale();}
  const studentBase=base+'/students',students=[];
  for(let i=0;i<roster.studentIds.length;i+=25){
   const raw=await backend.get(user,roster.studentIds.slice(i,i+25).map(id=>studentBase+'/'+id));
   for(const r of raw){
    if(r.data===undefined)throw stale();const {id,data:d}=row(r,studentBase,scope.schoolId);
    if(d.class!==selection.classId||!isActiveEnrolledStudent(d))throw stale();
    students.push({id,name:safe(studentDisplayName({...d,id}))||id,classId:selection.classId,rollNo:safe(d.rollNo).slice(0,30)});
   }
  }
  const staff=[];
  if(selection.includeStaff){
   const staffBase=base+'/staff',found=(await backend.query(user,query(staffBase,[],MAX_STAFF+1))).docs;
   if(found.length>MAX_STAFF)throw fail('resource-exhausted','Offline staff list exceeds safe size');
   for(const r of found){const {id,data:d}=row(r,staffBase,scope.schoolId);staff.push({id,name:safe(d.nameEnglish)||safe(d.nameEn)||safe(d.name)||safe(d.nameNepali)||id,position:safe(d.position),subject:safe(d.subject),status:safe(d.status)});}
  }
  return {role:member.role,memberVersion,students,staff};
 }
 async function issue(user,input){
  const body=request(user,input),{scope,deviceId,publicKey,selection,action}=body,path=privateDevicePath(scope);
  return storage.transaction(false,async tx=>{
   const current=(await tx.read([path])).get(path)?.data;
   // A second enrollment can't silently replace the first device. Explicit owner revocation is required.
   if(action==='enroll'&&current?.active&&(current.deviceId!==deviceId||current.publicKey!==publicKey))throw fail('failed-precondition','Revoke previous device before enrolling another');
   if(action==='enroll'&&current&&!current.active&&(current.deviceId===deviceId||body.issuedAt<=current.lastProofAt||body.issuedAt<=current.revokedAt))throw deny();
   if(action==='renew'&&(!current?.active||current.deviceId!==deviceId||current.publicKey!==publicKey))throw deny();
   // The exact signed proof is single-use. A network retry makes a fresh proof.
   if(current?.active&&current.deviceId===deviceId&&body.issuedAt<=current.lastProofAt)throw fail('aborted','Offline device proof is stale');
   const data=await snapshot(tx,user,scope,selection);
   if(current?.active&&(current.role!==data.role||current.memberVersion!==data.memberVersion))throw deny();
   const issuedAt=now(),serial=(current?.serial??0)+1;
   if(!Number.isSafeInteger(serial))throw invalid();
   const grantBody={schema:DEVICE_GRANT,scope,deviceId,publicKey,selection,...data,serial,issuedAt,expiresAt:issuedAt+grantTtlMs};
   const grant={...grantBody,signature:asHex(sign('sha256',textBytes(grantBody),keyOpts(signingKey)))};
   try{checkedGrant(grant);}catch{throw invalid();}
   await tx.write(new Map([[path,{scope,deviceId,publicKey,active:true,role:data.role,memberVersion:data.memberVersion,lastProofAt:body.issuedAt,serial,selection,expiresAt:grantBody.expiresAt}]]));
   return grant;
  });
 }
 async function revoke(user,input){
  if(!fields(input,['scope','confirmed'])||input.confirmed!==true)throw invalid();
  let scope;try{scope=checkedScope(input.scope);}catch{throw invalid();}owner(user,scope);
  return storage.transaction(false,async tx=>{
   const path=privateDevicePath(scope),old=(await tx.read([path])).get(path)?.data;
   if(old?.active)await tx.write(new Map([[path,{...old,active:false,revokedAt:now()}]]));
   return {revoked:true};
  });
 }
 return Object.freeze({publicKey,issue,revoke});
}
export function experimentalDeviceHandlers(devices){
 const account=async fn=>{const a=await fn();if(!a)throw fail('unauthenticated','Login required');return {auth:{uid:a.uid,token:{sub:a.uid,email:a.email,email_verified:a.emailVerified===true}}};};
 return {'offline:deviceGrant':async({body,user})=>devices.issue(await account(user),body),'offline:deviceRevoke':async({body,user})=>devices.revoke(await account(user),body)};
}
