import {validateConfiguredMarkComponents} from './configured-mark-preflight.mjs';
import {iemisSubjectKey} from './iemis-ledger.js';

// All terms share one canonical class/subject Settings document. The selected
// term affects marks only; it never changes the Settings identity.
export function selectConfiguredLegacyReportSubjects({schoolId,classNo,term,registeredSubjects,settingsDocs}){
 if(typeof schoolId!=='string'||!/^[0-9]{5,20}$/.test(schoolId)||
    !/^(?:[1-9]|10)$/.test(String(classNo))||!['1st','2nd','3rd','final'].includes(term)||
    !Array.isArray(registeredSubjects)||registeredSubjects.length<1||registeredSubjects.length>30||
    !Array.isArray(settingsDocs)||settingsDocs.length>120)throw Error('Verified report subject settings inventory required');
 const byId=new Map();
 for(const subject of registeredSubjects){
  if(!subject||typeof subject.id!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(subject.id)||
     subject.schoolId!==schoolId||String(subject.class)!==String(classNo))throw Error('Registered subject scope mismatch');
  if(subject.active!==true)continue;
  const key=iemisSubjectKey(subject.name);
  if(!key||byId.has(subject.id)||typeof subject.name!=='string'||!subject.name.trim())throw Error('Duplicate or invalid active subject');
  byId.set(subject.id,subject);
 }
 const selectedIds=new Set(),selectedKeys=new Set();
 for(const doc of settingsDocs){
  const data=typeof doc?.data==='function'?doc.data():doc?.data??doc;
  const id=doc?.id??data?.id;
  if(!data)throw Error('Malformed Assessment Setting document');
  if(data.active!==true)continue;
  if(data.classId!==String(classNo)||data.schoolId!==schoolId||
     typeof id!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(id)||data.id!==id||
     typeof data.subjectId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(data.subjectId))throw Error('Active Assessment Setting identity mismatch');
  const subject=byId.get(data.subjectId);
  if(!subject)throw Error('Assessment Setting refers to an inactive or missing subject');
  if(id!==String(classNo)+'_'+data.subjectId)throw Error('Noncanonical common Subject Settings ID');
  validateConfiguredMarkComponents(data,{schoolId,classId:String(classNo),subjectId:data.subjectId});
  const key=iemisSubjectKey(subject.name);
  if(selectedIds.has(subject.id)||selectedKeys.has(key))throw Object.assign(Error('Duplicate active subject Assessment Settings'),{code:'smss/duplicate-exam-settings'});
  selectedIds.add(subject.id);selectedKeys.add(key);
 }
 if(!selectedIds.size){
  const error=Error('No active common Subject Settings for this class');
  error.code='smss/report-settings-missing';
  error.missingSubjectCount=Math.max(1,byId.size);
  error.missingSubjectNames=[...byId.values()].map(s=>s.name).slice(0,30);
  throw error;
 }
 return Object.freeze([...byId.values()].filter(subject=>selectedIds.has(subject.id)));
}

// Keep only records belonging to the selected Assessment Settings. A record
// from an unconfigured subject or mismatched subject ID must not enter a sheet.
export function filterLegacyReportMarksToConfiguredSubjects({subjects,records}){
 if(!Array.isArray(subjects)||subjects.length<1||subjects.length>30||!Array.isArray(records)||records.length>30000)throw Error('Invalid configured report marks inventory');
 const byKey=new Map(subjects.map(subject=>[iemisSubjectKey(subject.name),subject]));
 if(byKey.size!==subjects.length||[...byKey.keys()].some(key=>!key))throw Error('Invalid configured report subject identity');
 const included=[],excluded=[];
 for(const record of records){
  const subject=byKey.get(iemisSubjectKey(record?.subject));
  if(!subject||record.subjectId!==undefined&&record.subjectId!==subject.id){excluded.push(record);continue}
  included.push(record);
 }
 return Object.freeze({records:Object.freeze(included),excludedCount:excluded.length});
}

// Aggregate coverage only. Never returns pupil identities or mark values.
export function summarizeLegacyReportSubjectCoverage({students,subjects,records}){
 if(!Array.isArray(students)||students.length<1||students.length>1500||
    !Array.isArray(subjects)||subjects.length<1||subjects.length>30||
    !Array.isArray(records)||records.length>30000)throw Error('Invalid report coverage inventory');
 const roster=new Set(students.map(student=>student?.id));
 if(roster.size!==students.length||students.some(student=>typeof student?.id!=='string'||!student.id))throw Error('Invalid report roster identity');
 const index=new Map(subjects.map(subject=>[iemisSubjectKey(subject.name),{subject,students:new Set()}]));
 if(index.size!==subjects.length||[...index.keys()].some(key=>!key))throw Error('Invalid report subject identity');
 for(const record of records){
  const item=index.get(iemisSubjectKey(record?.subject));
  if(!item||record.subjectId!==undefined&&record.subjectId!==item.subject.id||!roster.has(record.studentId))continue;
  item.students.add(record.studentId);
 }
 return Object.freeze([...index.values()].map(({subject,students:present})=>Object.freeze({
  subject:subject.name,expected:roster.size,recorded:present.size,missing:roster.size-present.size
 })));
}
