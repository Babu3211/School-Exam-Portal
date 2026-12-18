// Append-only canonical CDC evidence writer. Requires the official IEMIS school ID and uses the V46 record shape;
// does not publish, grade, or mutate legacy observations.
import {validateSchoolId} from './school-paths.mjs';
import {validAssessmentDate2083} from './assessment-date-2083.mjs';
import {sameMarkJson} from './mark-json-equality.mjs';

const idPattern=/^[A-Za-z0-9_-]{1,128}$/;
const text=(v,max=500)=>typeof v==='string'&&v.trim().length>0&&v.length<=max&&!/[\u0000-\u001f\u007f]/.test(v);
const optionalText=(v,max=500)=>v===undefined||typeof v==='string'&&v.length<=max&&!/[\u0000-\u001f\u007f]/.test(v);
const stable=async value=>{
 const bytes=await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value)));
 return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
};

function scope(args){
 const {actor,model,student,auth,assertCurrent}=args;
 const schoolId=validateSchoolId(model?.schoolId);
 if(actor?.schoolId!==schoolId||actor.active!==true||!['teacher','school_admin'].includes(actor.role)||auth?.currentUser?.uid!==actor.uid||
    !idPattern.test(actor.uid??'')||!['1','2','3','4','5'].includes(String(model.grade))||
    !idPattern.test(model.subjectId??'')||!idPattern.test(student?.id??'')||
    student.schoolId!==schoolId||String(student.class)!==String(model.grade)||student.active===false||
    typeof assertCurrent!=='function'||!text(model.subjectName,160))throw Error('Verified CDC assessment scope required');
 const check=()=>{assertCurrent();if(auth?.currentUser?.uid!==actor.uid||actor.schoolId!==schoolId||actor.active!==true||!['teacher','school_admin'].includes(actor.role))throw Error('CDC assessment session changed')};
 check();
 return {schoolId,grade:String(model.grade),check};
}

function observationPayload({schoolId,grade,model,student,actor,record}){
 if(!record||record.kind!=='observation'||!text(record.unit,160)||!text(record.topic,500)||
    !validAssessmentDate2083(record.date)||!Number.isInteger(record.level)||record.level<1||record.level>4||
    record.stage!==undefined&&!['regular','support'].includes(record.stage)||
    !optionalText(record.unitEn,160)||!optionalText(record.topicAlt,500)||
    !optionalText(record.method,200)||!optionalText(record.evidence,500)||!optionalText(record.feedback,500))
   throw Error('Invalid V46 ordinary observation');
 return {
  schoolId,studentId:student.id,className:grade,section:String(student.section??''),subjectId:model.subjectId,
  subject:model.subjectName,academicYear:'2083',unit:record.unit,unitEn:record.unitEn??'',
  topic:record.topic,topicAlt:record.topicAlt??'',date:record.date,level:record.level,
  method:record.method??'',evidence:record.evidence??'',feedback:record.feedback??'',
  ...(record.stage?{stage:record.stage}:{}),createdBy:actor.uid
 };
}
function indicatorPayload({schoolId,grade,model,student,actor,record}){
 if(!record||record.kind!=='indicator'||!['1','2','3'].includes(grade)||!text(record.unit,160)||
    !new RegExp('^cdc2076-g'+grade+'-[1-9][0-9]*$').test(record.outcomeId??'')||
    !['regular','support'].includes(record.stage)||!validAssessmentDate2083(record.date)||
    !Array.isArray(record.indicators)||record.indicators.length!==4||record.indicators.some(v=>typeof v!=='boolean')||
    record.usedTools!==undefined&&(!Array.isArray(record.usedTools)||record.usedTools.length!==4||record.usedTools.some(v=>typeof v!=='string'||v.length>200)))
   throw Error('Invalid V46 four-indicator record');
 return {
  schoolId,studentId:student.id,className:grade,section:String(student.section??''),subjectId:model.subjectId,
  subject:model.subjectName,academicYear:'2083',unit:record.unit,outcomeId:record.outcomeId,
  stage:record.stage,date:record.date,indicators:[...record.indicators],
  ...(record.usedTools?.some(Boolean)?{usedTools:[...record.usedTools]}:{}),createdBy:actor.uid
 };
}

export async function saveCanonicalCdcAssessment(args){
 const {db,api,actor,model,student,records}=args;
 if(!api||!db||!Array.isArray(records)||records.length<1||records.length>500)throw Error('Canonical CDC records required');
 const {schoolId,grade,check}=scope(args),saved=[];
 for(const record of records){
  check();
  const indicator=record?.kind==='indicator';
  const payload=indicator?indicatorPayload({schoolId,grade,model,student,actor,record}):
    observationPayload({schoolId,grade,model,student,actor,record});
  const collectionName=indicator?'cdc_serofero_indicators':'cdc_observations';
  const id=(await stable(payload)).slice(0,40);
  const ref=api.doc(db,'schools',schoolId,collectionName,id);
  const existing=await api.getDocFromServer(ref);check();
  if(existing.exists()){
   const data=existing.data(),comparable={...data};delete comparable.createdAt;
   if(!sameMarkJson(comparable,payload))throw Error('Canonical CDC idempotency conflict');
   saved.push({id,collection:collectionName,alreadySaved:true});continue;
  }
  try{
   await api.setDoc(ref,{...payload,createdAt:api.serverTimestamp()});
  }catch(error){
   const retry=await api.getDocFromServer(ref);check();
   if(!retry.exists())throw error;
   const data=retry.data(),comparable={...data};delete comparable.createdAt;
   if(!sameMarkJson(comparable,payload))throw error;
  }
  check();saved.push({id,collection:collectionName,alreadySaved:false});
 }
 return Object.freeze({saved:Object.freeze(saved),count:saved.length,schoolId,studentId:student.id});
}
