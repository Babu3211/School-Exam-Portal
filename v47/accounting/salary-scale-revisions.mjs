// Versioned draft scale catalogue for synthetic salary previews only.
import {TEACHER_SCALE_2083,monthIndex} from './nepal-payroll-2083.mjs';
const fail=()=>{throw Error('तलबमान संशोधनको महिना, रकम वा निर्णय प्रमाण मिलेन।');};
const money=x=>Number.isSafeInteger(x)&&x>=0;
export function findSalaryScaleForMonth(history,scaleId,month){
 const base=TEACHER_SCALE_2083.find(s=>s.id===scaleId);if(!base||!Array.isArray(history))fail();
 const i=monthIndex(month);let row={...base,effectiveMonth:'2083-04',revision:0,reference:'Official Annex 7 reference'};
 for(const r of history.filter(r=>r.id===scaleId)){if(monthIndex(r.effectiveMonth)<=i&&r.revision>row.revision)row=r;}
 return structuredClone(row);
}
export function createSalaryScaleRevisionBook(){
 const entries=[];
 function add({scaleId,effectiveMonth,basePaisa,gradePaisa,maxGrades,reference}){
  const base=TEACHER_SCALE_2083.find(s=>s.id===scaleId),i=monthIndex(effectiveMonth);
  if(!base||i===0||!money(basePaisa)||basePaisa<=0||!money(gradePaisa)||!Number.isInteger(maxGrades)||maxGrades<0||maxGrades>30||typeof reference!=='string'||!reference.trim()||reference.length>300||!money(basePaisa+gradePaisa*maxGrades))fail();
  const existing=entries.filter(r=>r.id===scaleId),last=existing.at(-1);
  if(last&&monthIndex(last.effectiveMonth)>=i)fail();
  const record={id:scaleId,name:base.name,effectiveMonth,revision:existing.length+1,basePaisa,gradePaisa,maxGrades,maxPaisa:basePaisa+gradePaisa*maxGrades,reference:reference.trim(),sampleOnly:true,approved:false,postingAuthorized:false};
  entries.push(Object.freeze(record));return structuredClone(record);
 }
 function addBatch(rows){
  if(!Array.isArray(rows)||!rows.length||rows.length>TEACHER_SCALE_2083.length||new Set(rows.map(x=>x?.scaleId)).size!==rows.length)fail();
  const prior=entries.length;
  try{return rows.map(add);}catch(e){entries.splice(prior);throw e;}
 }
 return {add,addBatch,history:()=>structuredClone(entries),forMonth:(id,month)=>findSalaryScaleForMonth(entries,id,month)};
}
