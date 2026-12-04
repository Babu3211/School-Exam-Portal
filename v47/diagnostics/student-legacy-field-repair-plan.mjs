// Pure create-missing-field repair plan. No Firestore mutations, no identity
// inference and no plaintext student information printed by this module.
// Requires a separate reviewed Student Rules schema extension before use.
import assert from 'node:assert/strict';
export const SAFE_LEGACY_FIELDS=Object.freeze({iemisCode:20,school:500,sourceClass:80,sourceSerialNo:30,age:30,isTransferred:80,optionalSubject1:500,optionalSubject2:500});
const idOk=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const scalar=v=>v?.stringValue??v?.integerValue??(typeof v?.doubleValue==='number'&&Number.isFinite(v.doubleValue)?String(v.doubleValue):typeof v?.booleanValue==='boolean'?String(v.booleanValue):undefined);
const normalizedClass=v=>String(v??'').trim().replace(/[०-९]/g,c=>String('०१२३४५६७८९'.indexOf(c))).replace(/^(class|कक्षा)\s*/i,'').toUpperCase();
export function planStudentLegacyFieldRepair({schoolId,source,target}){
 if(!/^\d{5,20}$/.test(schoolId)||!(source instanceof Map)||!(target instanceof Map)||source.size>1500||target.size>1500)throw Error('Invalid scoped student inventory');
 const summary={source:source.size,target:target.size,eligibleStudents:0,fieldsToAdd:{},heldStudents:0,existingFieldConflicts:0,invalidSourceFields:0,portalCodesHeldPrivate:0,writeAuthorized:false};
 const patches=[];
 for(const [id,s] of source){
  if(!idOk(id)||!s||typeof s!=='object')throw Error('Invalid source record');
  if(scalar(s.studentPortalCode))summary.portalCodesHeldPrivate++;
  const t=target.get(id);
  if(!t||t.schoolId?.stringValue!==schoolId||s.schoolId!==undefined&&scalar(s.schoolId)!==schoolId||typeof scalar(s.studentName)!=='string'||scalar(s.studentName).trim()!==scalar(t.name)?.trim()||normalizedClass(scalar(s.class))!==normalizedClass(scalar(t.class))){summary.heldStudents++;continue}
  const sIemis=scalar(s.studentIemisNo),tIemis=scalar(t.studentIemisId);
  if(sIemis&&sIemis.trim()!==tIemis?.trim()){summary.heldStudents++;continue}
  const fields={};
  for(const [key,max] of Object.entries(SAFE_LEGACY_FIELDS)){
   if(!Object.hasOwn(s,key)||'nullValue' in s[key])continue;
   const v=scalar(s[key]);
   if(v===undefined){summary.invalidSourceFields++;continue}
   if(!v.trim())continue;
   if(v.length>max||key==='iemisCode'&&v.trim()!==schoolId){summary.invalidSourceFields++;continue}
   if(Object.hasOwn(t,key)){if(scalar(t[key])!==v)summary.existingFieldConflicts++;continue}
   fields[key]={stringValue:v};
  }
  if(Object.keys(fields).length){patches.push({id,fields});summary.eligibleStudents++;for(const key of Object.keys(fields))summary.fieldsToAdd[key]=(summary.fieldsToAdd[key]??0)+1}
 }
 return {summary,patches};
}
export function selfTestStudentLegacyFieldRepair(){
 const str=x=>({stringValue:x}),sid='300160003';
 const s={studentName:str('Synthetic'),class:str('Class 9'),studentIemisNo:str('001'),age:{integerValue:'14'},optionalSubject1:str('Test elective'),studentPortalCode:str('synthetic-private-code')};
 const t={name:str('Synthetic'),class:str('9'),schoolId:str(sid),studentIemisId:str('001'),age:str('15')};
 const res=planStudentLegacyFieldRepair({schoolId:sid,source:new Map([['a',s]]),target:new Map([['a',t]])});
 assert.deepEqual(res.patches,[{id:'a',fields:{optionalSubject1:str('Test elective')}}]);
 assert.equal(res.summary.existingFieldConflicts,1);
 assert.equal(res.summary.portalCodesHeldPrivate,1);
 assert.equal(res.summary.writeAuthorized,false);
 assert.equal(planStudentLegacyFieldRepair({schoolId:sid,source:new Map([['a',s]]),target:new Map([['a',{...t,name:str('Different')} ]])}).patches.length,0);
 assert.equal(planStudentLegacyFieldRepair({schoolId:sid,source:new Map([['a',s]]),target:new Map([['a',{...t,schoolId:str('99999')} ]])}).patches.length,0);
 console.log('PASS student additive repair plan: identity, no overwrite, private code exclusion');
}
