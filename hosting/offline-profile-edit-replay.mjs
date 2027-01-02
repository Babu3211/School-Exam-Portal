// Device-bound Admin-only profile edits. No account, finance, enrollment,
// external ID, photo, roster membership, subject assignment or result changes.
import {createHash,createPublicKey,verify} from 'node:crypto';
import * as api from './firestore.mjs';
import {equal,fail} from './values.mjs';
import {compactDraftRoster} from '../v47/draft-roster-source.mjs';
import {materializeDisplayRoster} from '../v47/display-roster-candidate.mjs';
import {isActiveEnrolledStudent} from '../v47/student-enrollment-status.mjs';
import {studentDisplayName} from '../v47/student-display-name.mjs';
import {renameStudentWithRosterManifest} from '../v47/student-roster-transaction.mjs';
import {saveStaffProfile,staffEditSnapshot} from '../v47/staff-profile-edit.mjs';
import {isEnglishName} from '../v47/nepali-name.mjs';
import {privateDevicePath} from './offline-device-server.mjs';
import {CLOCK_SKEW_MS,textBytes,fromHex} from './offline-device-contract.mjs';
import {checkedProfileProof,profileRequestScope,profileBodyText} from './offline-profile-edit-contract.mjs';
import {fields,same,plain,invalid,stale,denied,draftOf,replaySigner,multiStage,activeActor,priorReceipt,commitReceipt,originalError} from './offline-multi-replay.mjs';
const MODULE='profile-edit',SCHEMA='smss-v47-offline-profile-edit-basis-v1';
const PREFIX=Buffer.from('3059301306072a8648ce3d020106082a8648ce3d030107034200','hex');
const staffFields=['nameEnglish','nameNepali','qualification','subject'];
const studentFields=sel=>['studentNameNepali','section',...(!['9','10','11','12'].includes(sel.classId)?['name']:[])];
const editableFields=sel=>sel.kind==='staff'?staffFields:studentFields(sel);
const English=v=>isEnglishName(v)&&/^[A-Za-z0-9 .,'()\/&-]+$/.test(v);
const max=(k)=>['nameEnglish','name'].includes(k)?160:['studentNameNepali','section'].includes(k)?500:300;
function paths(scope,sel){const root='schools/'+scope.schoolId;return {root,record:root+'/'+(sel.kind==='student'?'students':'staff')+'/'+sel.id,roster:sel.kind==='student'?root+'/class_roster_manifests/'+sel.classId:null};}
function checkedChanges(sel,changes){
 if(!plain(changes)||!Object.keys(changes).length||Object.keys(changes).some(k=>!editableFields(sel).includes(k)||typeof changes[k]!=='string'||changes[k]!==changes[k].trim()||changes[k].length>max(k)||(['name','nameEnglish'].includes(k)&&(!English(changes[k])||changes[k].length<2))))throw invalid();
 return changes;
}
function checkedRequest(operation,request,cfg,user){
 if(!fields(request,['body','proof']))throw invalid();
 let parsed,proof;
 try{parsed=profileRequestScope(operation,request.body);proof=checkedProfileProof(request.proof);}catch{throw invalid();}
 const {scope,selection}=parsed;cfg.owner(user,scope);
 if(proof.operation!==operation||!same(proof.scope,scope)||proof.digest!==createHash('sha256').update(profileBodyText(request.body)).digest('hex'))throw denied();
 if(Math.abs(cfg.now()-proof.issuedAt)>CLOCK_SKEW_MS)throw fail('failed-precondition','Device proof expired; reconnect');
 let ok=false;
 try{const key=createPublicKey({key:Buffer.concat([PREFIX,Buffer.from(fromHex(proof.publicKey,65))]),type:'spki',format:'der'});ok=verify('sha256',textBytes(proof),{key,dsaEncoding:'ieee-p1363'},fromHex(request.proof.signature,64));}catch{}
 if(!ok)throw denied();return {scope,sel:selection,proof};
}
async function verifiedDevice(tx,stage,scope,sel,proof,now){
 const path=privateDevicePath(scope),device=(await tx.read([path])).get(path)?.data;
 if(!device?.active||!same(device.scope,scope)||device.deviceId!==proof.deviceId||device.publicKey!==proof.publicKey||device.serial!==proof.serial||device.role!=='school_admin'||device.memberVersion!==stage.versions()['schools/'+scope.schoolId+'/members/'+scope.uid])throw denied();
 if(!Number.isSafeInteger(device.expiresAt)||now()>=device.expiresAt)throw fail('failed-precondition','Offline device grant expired');
 if(sel.kind==='student'?device.selection?.classId!==sel.classId:device.selection?.includeStaff!==true)throw denied();
 return {deviceId:device.deviceId,publicKey:device.publicKey};
}
async function evidence(stage,scope,sel,school,device){
 if(school.rosterManifestMode!=='ready'||school.academicWriteFrozen!==undefined&&school.academicWriteFrozen!==false)throw denied();
 const p=paths(scope,sel),record=await stage.read(p.record);
 if(record?.schoolId!==scope.schoolId)throw denied();
 let roster=null,expected,editable;
 try{
  if(sel.kind==='student'){
   if(record.class!==sel.classId||!isActiveEnrolledStudent(record)||typeof record.name!=='string'||studentDisplayName(record)!==record.name||!English(record.name))throw stale();
   roster=await stage.read(p.roster);
   const ids=compactDraftRoster({exists:()=>roster!==null,data:()=>roster},scope.schoolId,sel.classId).studentIds;
   if(!ids.includes(sel.id))throw denied();
   if(Object.hasOwn(roster,'names')){
    materializeDisplayRoster({schoolId:scope.schoolId,classId:sel.classId,manifest:roster,expectedIds:ids,expectedVersion:roster.version});
    if(roster.names[sel.id]!==record.name)throw stale();
   }
   // For name edits require a named roster. Never modify upper-class elective stamps.
   editable=Object.fromEntries(editableFields(sel).filter(k=>k!=='name'||Object.hasOwn(roster,'names')).map(k=>[k,record[k]??'']));
   expected={classId:sel.classId,name:record.name,profile:{studentNameNepali:record.studentNameNepali??'',section:record.section??''}};
  }else{
   expected=staffEditSnapshot(record);if(!English(expected.values.nameEnglish))throw stale();
   editable=Object.fromEntries(staffFields.map(k=>[k,expected.values[k]]));
  }
  if(Object.entries(editable).some(([k,v])=>typeof v!=='string'||v.length>max(k)))throw stale();
 }catch(e){originalError(e);}
 return {ticket:{versions:stage.versions(),device,editable},record,roster,expected};
}
function unchangedExcept(before,after,allowed){
 return !!after&&[...new Set([...Object.keys(before),...Object.keys(after)])].every(k=>allowed.has(k)||(Object.hasOwn(before,k)===Object.hasOwn(after,k)&&equal(before[k],after[k])));
}
export function createExperimentalProfileEdits(options){
 const cfg=replaySigner(options,SCHEMA),{storage,rules,now}=cfg;
 async function profileBasis(user,request){
  const {scope,sel,proof}=checkedRequest('profileBasis',request,cfg,user);
  return storage.transaction(true,async tx=>{
   const stage=multiStage({rules,tx,now,user}),{school}=await activeActor(stage,scope,['school_admin']),device=await verifiedDevice(tx,stage,scope,sel,proof,now);
   return cfg.issue(scope,sel,(await evidence(stage,scope,sel,school,device)).ticket);
  });
 }
 async function replayProfile(user,request){
  const {scope,sel,proof}=checkedRequest('profileReplay',request,cfg,user),draft=request.body,digest=draftOf(draft,MODULE);
  if(!fields(draft.payload,['selection','changes','confirmed'])||draft.payload.confirmed!==true)throw invalid();
  const changes=checkedChanges(sel,draft.payload.changes),basis=cfg.verify(draft.basis,scope,sel),p=paths(scope,sel);
  return storage.transaction(false,async tx=>{
   const stage=multiStage({rules,tx,now,user,targets:[p.record,...(p.roster?[p.roster]:[])]}),{school,actor}=await activeActor(stage,scope,['school_admin']),device=await verifiedDevice(tx,stage,scope,sel,proof,now);
   if(!same(basis.evidence.device,device))throw denied();
   const old=await priorReceipt(tx,draft,digest);if(old)return old;
   const e=await evidence(stage,scope,sel,school,device);cfg.fresh(basis,e.ticket);
   if(Object.keys(changes).some(k=>!Object.hasOwn(e.ticket.editable,k)))throw invalid();
   let result;
   try{
    if(sel.kind==='student'){
     const {name,...profile}=changes;
     result=await renameStudentWithRosterManifest({db:stage.db,api,auth:{currentUser:{uid:scope.uid}},actor,schoolId:scope.schoolId,studentId:sel.id,name:name??e.record.name,profile,expected:e.expected});
    }else{
     result=await saveStaffProfile({db:stage.db,api,actor,schoolId:scope.schoolId,id:sel.id,expected:e.expected,values:{...e.expected.values,...changes},confirmed:true,assertCurrent:()=>cfg.owner(user,scope)});
    }
   }catch(error){originalError(error);}
   const actual=await stage.read(p.record),allowed=new Set(Object.keys(changes));
   if(sel.kind==='staff'&&allowed.has('nameEnglish')){allowed.add('nameEn');if(Object.hasOwn(e.record,'nameEnglish')||Object.hasOwn(e.record,'position')||!Object.hasOwn(e.record,'name'))allowed.add('name');}
   if(!unchangedExcept(e.record,actual,allowed))throw stale();
   const values=sel.kind==='staff'?staffEditSnapshot(actual).values:actual;
   if(Object.entries(changes).some(([k,v])=>(values[k]??'')!==v))throw stale();
   if(sel.kind==='staff'&&allowed.has('nameEnglish')&&(actual.nameEn!==changes.nameEnglish||allowed.has('name')&&actual.name!==changes.nameEnglish))throw stale();
   if(sel.kind==='student'){
    const r=await stage.read(p.roster),rename=Object.hasOwn(changes,'name')&&changes.name!==e.record.name;
    if(rename){
     if(!stage.staged.has(p.roster)||!equal(r,{...e.roster,version:e.roster.version+1,names:{...e.roster.names,[sel.id]:changes.name},lastRenamed:sel.id}))throw stale();
    }else if(stage.staged.has(p.roster)||!equal(r,e.roster))throw stale();
   }
   if(result.unchanged===true&&stage.staged.size||result.unchanged!==true&&!stage.staged.has(p.record))throw stale();
   return commitReceipt(tx,stage,draft,digest,now,{atomic:true,unchanged:result.unchanged===true,kind:sel.kind,fields:Object.keys(changes).sort(),manifestUpdated:result.manifestUpdated===true,publicationAllowed:false});
  });
 }
 return Object.freeze({profileBasis,replayProfile});
}
