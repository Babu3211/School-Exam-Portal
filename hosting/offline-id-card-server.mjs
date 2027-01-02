// Isolated V47 ID card reader: actual Rules, read-only consistent snapshot, no live routes.
import {makeOfflineAdmitData} from './offline-admit-data.mjs';
import {createPublicKey,sign,verify} from 'node:crypto';
import {createBackend} from './backend.mjs';
import {decode,encode,fail} from './values.mjs';
import {privateDevicePath} from './offline-device-server.mjs';
import {checkedCardRequest,checkedCardSnapshot,projectCardPerson,CARD_SNAPSHOT} from './offline-id-card-contract.mjs';
import {CLOCK_SKEW_MS,MAX_STAFF,MAX_STUDENTS,MAX_SNAPSHOT_BYTES,asHex,fromHex,textBytes,same,idOK} from './offline-device-contract.mjs';
import {studentPerson,staffPerson} from '../v47/native-id-cards-view.mjs';
import {designsFor} from '../v47/id-card-designs.mjs';
import {brandingMain} from '../v47/school-branding.mjs';
import {bsToday} from '../v47/bs-today.mjs';
import {toNepaliDigits} from '../v47/salary-book-store.mjs';
import {withClassRolls} from '../v47/class-roll.mjs';
import {compactDraftRoster} from '../v47/draft-roster-source.mjs';
import {isActiveEnrolledStudent} from '../v47/student-enrollment-status.mjs';
const deny=()=>fail('permission-denied','Active private School Admin device required');
const stale=()=>fail('failed-precondition','Class or staff details changed; refresh online');
const P256=Buffer.from('3059301306072a8648ce3d020106082a8648ce3d030107034200','hex');
const opts=key=>({key,dsaEncoding:'ieee-p1363'});
const text=x=>typeof x==='string'||typeof x==='number'?String(x).trim():'';
const query=(collection,filters,limit)=>({collection,filters:filters.map(([field,value])=>({field:[field],op:'==',value:encode(value)})),orders:[{field:null,down:false}],limit});
export function createExperimentalOfflineCards({storage,rules,signingKey,allowSchool,now=Date.now}={}){
 if(!storage?.transaction||typeof rules!=='string'||signingKey?.type!=='private'||signingKey.asymmetricKeyType!=='ec'||signingKey.asymmetricKeyDetails?.namedCurve!=='prime256v1'||typeof allowSchool!=='function')throw Error('Explicit isolated card configuration required');
 async function snapshot(user,request){
  let body;try{body=checkedCardRequest(request);}catch{throw fail('invalid-argument','Invalid offline card request');}
  const {scope,selection,deviceId,publicKey,serial}=body,teacher=selection.kind==='teacher';
  if(user?.auth?.uid!==scope.uid||user.unrestricted===true||allowSchool(scope.schoolId)!==true)throw deny();
  if(Math.abs(now()-body.issuedAt)>CLOCK_SKEW_MS)throw stale();
  let valid=false;try{const key=createPublicKey({key:Buffer.concat([P256,Buffer.from(fromHex(publicKey,65))]),type:'spki',format:'der'});valid=verify('sha256',textBytes(body),opts(key),fromHex(request.proof,64));}catch{}
  if(!valid)throw deny();
  return storage.transaction(true,async tx=>{
   const root='schools/'+scope.schoolId,memberPath=root+'/members/'+scope.uid,devicePath=privateDevicePath(scope);
   const device=(await tx.read([devicePath])).get(devicePath)?.data;
   if(!device?.active||!same(device.scope,scope)||device.deviceId!==deviceId||device.publicKey!==publicKey||device.serial!==serial||device.role!=='school_admin'||(teacher?device.selection?.includeStaff!==true:device.selection?.classId!==selection.classId)||!Number.isSafeInteger(device.expiresAt)||now()>=device.expiresAt)throw deny();
   const backend=createBackend({rules,storage:{transaction:(_ro,work)=>work({read:p=>tx.read(p),list:(p,q)=>tx.list(p,q),write:async m=>{if(m.size)throw deny();}})},now});
   const get=async p=>{const [r]=await backend.get(user,[p]);return [r.data===undefined?null:decode(r.data),r.version];};
   const [[school],[member,memberVersion]]=await Promise.all([get(root),get(memberPath)]);
   if(school?.id!==scope.schoolId||school.active!==true||school.rosterManifestMode!=='ready'||member?.schoolId!==scope.schoolId||member.uid!==scope.uid||member.active!==true||member.role!=='school_admin'||memberVersion!==device.memberVersion)throw deny();
   const collection=root+(teacher?'/staff':'/students'),limit=teacher?MAX_STAFF:MAX_STUDENTS;
   const found=(await backend.query(user,query(collection,teacher?[]:[['class',selection.classId]],limit+1))).docs;
   if(found.length>limit)throw fail('resource-exhausted','Offline roster exceeds safe limit');
   const records=found.map(r=>{const id=r.path.slice(collection.length+1),d=decode(r.data);if(!idOK(id)||d?.schoolId!==scope.schoolId||!teacher&&d.class!==selection.classId)throw stale();return {...d,id};});
   const eligible=teacher?records.filter(r=>staffPerson(r,true).working):withClassRolls(records).filter(isActiveEnrolledStudent).sort((a,b)=>(parseInt(a.rollNo,10)||1e9)-(parseInt(b.rollNo,10)||1e9)||String(a.name).localeCompare(String(b.name)));
   const rosterIds=(teacher?records:eligible).map(r=>r.id).sort();let manifestVersion=null;
   if(!teacher){
    const [manifest]=await get(root+'/class_roster_manifests/'+selection.classId);let roster;
    try{roster=compactDraftRoster({exists:()=>manifest!==null,data:()=>manifest},scope.schoolId,selection.classId);}catch{throw stale();}
    if(!same(rosterIds,[...roster.studentIds].sort()))throw stale();manifestVersion=manifest.version;
   }
   if(!eligible.length)throw stale();
   const [[profile],[brand],[saved]]=await Promise.all([get(root+'/school_settings/profile'),get(root+'/login_branding/main'),get(root+'/school_settings/id_cards')]);
   if(profile&&profile.schoolId!==scope.schoolId)throw stale();
   const p={...(profile??{})};p.nameEnglish||=text(school.name);
   const s=saved?.schoolId===scope.schoolId?saved:{},year=bsToday().slice(0,4)||'2083',language=['ne','en'].includes(s.language)?s.language:'ne',design=designsFor(teacher).some(d=>d.id===s[selection.kind])?s[selection.kind]:teacher?'staff-1':'id-1';
   const schoolText=ne=>({name:text(ne?p.nameNepali||p.nameEnglish:p.nameEnglish||p.nameNepali),address:text(ne?p.addressNepali||p.addressEnglish:p.addressEnglish||p.addressNepali),established:text(ne?p.establishedNepali&&'स्था. '+toNepaliDigits(p.establishedNepali):p.establishedEnglish&&'Estd. '+p.establishedEnglish),phone:text(s.phone),email:text(s.email)});
   const projector=teacher?staffPerson:studentPerson;
   const logo=brandingMain(scope.schoolId,brand)?.logo??'', schoolNames={ne:schoolText(true),en:schoolText(false)};
   const data=selection.kind==='admit'?await makeOfflineAdmitData({selection,root,schoolId:scope.schoolId,year,eligible,rosterIds,manifestVersion,school:schoolNames,logo,get,backend,user}):{school:schoolNames,logo,year,valid:typeof s.valid==='string'?s.valid:year+'-12-30',design,language,rosterIds,people:eligible.map(r=>({id:r.id,ne:projectCardPerson(projector(r,true),selection.kind),en:projectCardPerson(projector(r,false),selection.kind)}))};
   const issuedAt=now();if(issuedAt>=device.expiresAt)throw stale();
   const envelope={schema:CARD_SNAPSHOT,scope,deviceId,publicKey,serial,selection,issuedAt,expiresAt:device.expiresAt,data};
   if(textBytes(envelope).byteLength>MAX_SNAPSHOT_BYTES-1024)throw fail('resource-exhausted','Offline card packet exceeds safe size');
   const result={...envelope,signature:asHex(sign('sha256',textBytes(envelope),opts(signingKey)))};
   try{checkedCardSnapshot(result);}catch{throw stale();}
   return result;
  });
 }
 return Object.freeze({snapshot});
}
export function experimentalCardHandlers(cards){
 return {'offline:cardSnapshot':async({body,user})=>{const a=await user();if(!a)throw fail('unauthenticated','Login required');return cards.snapshot({auth:{uid:a.uid,token:{sub:a.uid,email:a.email,email_verified:a.emailVerified===true}}},body);}};
}
