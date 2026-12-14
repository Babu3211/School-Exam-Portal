// Exact V46-style optional name links; never infer a replacement choice.
// A duplicate normalized name in the same class/slot is ambiguous.
import {electiveSlotForSubject} from './elective-roster-review.mjs';
const norm=v=>typeof v==='string'?v.normalize('NFC').trim().toLowerCase().replace(/\s+/g,' '):'';
export function reviewSubjectElectiveLinks({schoolId,classId,subjectId,records}){
 const root='schools/'+schoolId+'/',target=root+'subjects/'+subjectId;
 const source=records.find(r=>r.path===target)?.data;
 if(!source||source.schoolId!==schoolId||source.class!==classId)throw Error('Verified subject required');
 if(!['9','10'].includes(classId))return [];
 if(!norm(source.name))throw Error('Verified subject name required');
 const slot=electiveSlotForSubject(source.name),name=norm(source.name),links=[];
 for(const r of records){
  if(!r.path.startsWith(root+'students/')||r.data.class!==classId)continue;
  const p=r.path.split('/'),d=r.data;
  if(p.length!==4||d.schoolId!==schoolId)throw Error('Unverified elective student scope');
  for(const field of ['optionalSubject1','optionalSubject2']){
   if(d[field]!==undefined&&typeof d[field]!=='string')throw Error('Unreviewed elective selection');
   const value=norm(d[field]);
   if(!value||(value!==name&&value!==norm(subjectId)))continue;
   if(field!==slot||value!==name)throw Error('Ambiguous elective selection; review required');
   const matches=records.filter(s=>s.path.startsWith(root+'subjects/')&&s.data.schoolId===schoolId&&s.data.class===classId&&electiveSlotForSubject(s.data.name)===slot&&norm(s.data.name)===name);
   if(matches.length!==1||matches[0].path!==target)throw Error('Ambiguous elective subject name');
   links.push({path:r.path,field});
  }
 }
 return links;
}

// The direct browser name-only transaction cannot atomically update name-based
// student selections. Only a normalization-equivalent name or non-elective
// name correction may use it.
export function requiresElectiveNameMigration(classId,oldName,newName){
 return ['9','10'].includes(classId)&&norm(oldName)!==norm(newName)&&!!(electiveSlotForSubject(oldName)||electiveSlotForSubject(newName));
}
