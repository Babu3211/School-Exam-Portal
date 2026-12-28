import {electiveSlotForSubject,isNotTaken,NOT_TAKEN} from './elective-roster-review.mjs';
const slots=['optionalSubject1','optionalSubject2'];
const norm=v=>typeof v==='string'?v.normalize('NFC').trim().toLowerCase().replace(/\s+/g,' '):'';
export function electiveOptionsForClass(classId,rows){
 if(!['9','10'].includes(classId))return Object.fromEntries(slots.map(k=>[k,[]]));
 if(!Array.isArray(rows)||rows.length>100)throw Error('Verified class subjects required');
 const options=Object.fromEntries(slots.map(k=>[k,[]])),ids=new Set();
 for(const r of rows){
  if(r?.active!==true)continue;
  if(typeof r.id!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(r.id)||ids.has(r.id)||!norm(r.name)||r.name.length>160)throw Error('Invalid active subject');
  ids.add(r.id);const slot=electiveSlotForSubject(r.name);if(!slot)continue;
  if(options[slot].some(x=>norm(x.name)===norm(r.name)))throw Error('Duplicate elective subject names; review Subject Settings');
  options[slot].push({id:r.id,name:r.name});
 }
 for(const slot of slots)options[slot].sort((a,b)=>a.name.localeCompare(b.name));
 return options;
}
export function validateElectiveChoices(classId,options,selected){
 const values={};
 for(const slot of slots){
  const value=selected?.[slot]??'';
  if(typeof value!=='string')throw Error('Invalid elective selection');
  if(!value)continue;
  if(isNotTaken(value)&&['9','10'].includes(classId)){values[slot]=NOT_TAKEN;continue}
  if(!['9','10'].includes(classId)||!options[slot]?.some(r=>r.name===value))throw Error('Elective subject changed; reload Subject Settings');
  values[slot]=value;
 }
 return values;
}
