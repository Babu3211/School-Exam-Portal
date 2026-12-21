// Offline, read-only bridge to the verified V46 IEMIS ledger renderer.
// The caller must provide a roster and records already authorized and scoped to ONE school.
// No Firebase access, writes, or fallback to global V46 collections.
import {iemisLedger,iemisSubjectKey,iemisSummary,iemisComponentKey} from './iemis-ledger.js';
import {iemisEntrySchema} from './iemis-entry.js';
import {inspectV46IemisRecord} from './iemis-record-compatibility.mjs';
export function renderV46TenantLedger({schoolId,schoolName,schoolCode='',classNo,term,mode='number',subjects,students,records,examId,...options}){
 if(typeof schoolId!=='string'||!/^[A-Za-z0-9_-]{1,64}$/.test(schoolId))throw Error('Valid school scope required');
 if(typeof schoolName!=='string'||!schoolName.trim())throw Error('School name required');
 if(!['number','grade','entry'].includes(mode))throw Error('Invalid ledger mode');
 if(!['1st','2nd','3rd','final'].includes(term))throw Error('Unsupported V46 IEMIS term');
 if(!Number.isInteger(Number(classNo))||Number(classNo)<1||Number(classNo)>10)throw Error('Unsupported V46 IEMIS class');
 if(!Array.isArray(subjects)||!Array.isArray(students)||!Array.isArray(records))throw Error('Ledger data arrays required');
 if(typeof examId!=='string'||!examId)throw Error('Exam ID required');
 if(typeof schoolCode!=='string'||schoolCode.length>64)throw Error('Invalid school code');
 if(typeof schoolName!=='string'||schoolName.length>160)throw Error('Invalid school name');
 if(subjects.some(sub=>typeof sub!=='string'&&(!sub||typeof sub!=='object')))throw Error('Invalid subject roster');
 if(!subjects.length||subjects.length>30)throw Error('Subject roster size invalid');
 if(!students.length||students.length>1500)throw Error('Student roster size invalid');
 for(const item of [...students,...records]){
  if(!item||item.schoolId!==schoolId)throw Error('Cross-school or unscoped ledger data');
 }
 if(students.some(st=>typeof st.id!=='string'||!st.id))throw Error('Student ID required');
 const ids=new Set(students.map(st=>st.id));
 if(ids.size!==students.length)throw Error('Duplicate student ID');
 if(records.some(r=>!ids.has(r.studentId)||r.examId!==examId))throw Error('Foreign student or exam record');
 const recordKeys=new Set();
 for(const r of records){
  if(typeof r.subject!=='string'||!r.subject.trim())throw Error('Record subject required');
  const key=JSON.stringify([r.studentId,iemisSubjectKey(r.subject)]);
  if(recordKeys.has(key))throw Error('Duplicate student subject marks');
  recordKeys.add(key);
 }
 if(records.length>students.length*subjects.length)throw Error('Too many mark records for roster');
 const allowed=new Set(['creditFor','label','componentsFor','applicable','academicYear']);
 if(Object.keys(options).some(k=>!allowed.has(k)))throw Error('Unexpected renderer option');
 // Only the explicit academic-year path opts in to V46's source term names.
 // Legacy callers without academicYear preserve their old renderer output.
 const {academicYear}=options;
 if(academicYear!==undefined&&(typeof academicYear!=='string'||!/^[0-9]{4}$/.test(academicYear)))
  throw Error('Valid IEMIS academic year required');
 const sourceTerm=academicYear===undefined?undefined:({'1st':'first','2nd':'second','3rd':'third','final':'annual'}[term]);
 return iemisLedger({mode,classNo:Number(classNo),annual:term==='final',
  subjects,students,records,examId,schoolName,schoolCode,term:sourceTerm,...options});
}

// Official-looking grade output must never be generated from partial class records.
// Call only after authorization and tenant scoping, and before offering print/export.
export function renderCompleteV46TenantGradeLedger(args){
 const {subjects,students,records,examId,term,classNo}=args;
 // Validate tenant boundaries before indexing or rendering; never render partial grades.
 if(!Array.isArray(subjects)||!Array.isArray(students)||!Array.isArray(records))throw Error('Ledger data arrays required');
 if(typeof args.schoolId!=='string'||!/^[A-Za-z0-9_-]{1,64}$/.test(args.schoolId))throw Error('Valid school scope required');
 if([...students,...records].some(item=>!item||item.schoolId!==args.schoolId))throw Error('Cross-school or unscoped ledger data');
 const studentIds=new Set(students.map(student=>student.id));
 if(records.some(record=>record.examId!==examId||!studentIds.has(record.studentId)))throw Error('Foreign student or exam record');
 const names=subjects.map(s=>typeof s==='string'?s:s?.name).map(iemisSubjectKey);
 if(names.some(name=>!name)||new Set(names).size!==names.length)throw Error('Invalid or duplicate subject roster');
 const index=new Map();
 for(const record of records){
  const key=JSON.stringify([record?.studentId,iemisSubjectKey(record?.subject)]);
  if(index.has(key))throw Error('Duplicate student subject marks');
  index.set(key,record);
 }
 for(const student of students)for(const subject of names){
  const record=index.get(JSON.stringify([student.id,subject]));
  if(!record)throw Error('Class marks incomplete; verified grade ledger unavailable');
  if(record.isAbsent===true){
   const check=inspectV46IemisRecord(record,{schoolId:args.schoolId,classNo,term,subject:record.subject,examId,allowZeroPrimaryAbsence:true});
   if(!check.compatible)throw Error('Class marks incomplete; '+check.reason);
  }else if(!iemisSummary(record,{annual:term==='final',primary:Number(classNo)<=5}).complete)throw Error('Class marks incomplete; verified grade ledger unavailable');
  const v46term=term==='final'?'annual':term==='1st'?'first':term==='2nd'?'second':'third';
  const schema=iemisEntrySchema(classNo,v46term,subject);
  const expected=new Map(schema.map(c=>[c.key,c]));
  if(!Array.isArray(record.scores)||record.scores.length!==schema.length)throw Error('IEMIS component schema mismatch');
  const found=new Set();
  for(const score of record.scores){
   const key=iemisComponentKey(score?.name),component=expected.get(key);
   if(!component||found.has(key))throw Error('IEMIS component schema mismatch');
   found.add(key);
   if(key==='obtained'&&Number(classNo)<=5&&Number(score.fullMarks)!==Number(record.scores.find(x=>iemisComponentKey(x.name)==='count')?.fullMarks)*4)throw Error('IEMIS learning achievement full marks mismatch');
   if(!['count','full','obtained'].includes(component.key)&&Number(score.fullMarks)!==component.max)throw Error('IEMIS component full marks mismatch');
  }
 }
 return renderV46TenantLedger({...args,mode:'grade'});
}
