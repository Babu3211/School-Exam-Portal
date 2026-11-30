// Separate read-only configured-maxima grade projection. The strict migrated
// V46 report remains unchanged. Use existing V46 summary/GPA and layout;
// no fabricated components, no publication, no grading approval.
import {iemisSummary,iemisGpa,iemisSubjectKey} from './iemis-ledger.js';
import {renderV46TenantLedger} from './iemis-v46-ledger-adapter.mjs';
import {renderConfiguredGradeSheetPreview} from './iemis-grade-sheet-print-preview.mjs';
import {prepareConfiguredMarksReview} from './configured-marks-review.mjs';
import {iemisEntryValues} from './iemis-entry.js';
import {iemisComponentKey} from './iemis-ledger.js';
const terms={'1st':'first','2nd':'second','3rd':'third',final:'annual'};
export function prepareConfiguredGradeReview({schoolId,school,classNo,term,students,subjects,bySubject}){
 if(!/^(?:[6-9]|10)$/.test(classNo)||!Object.hasOwn(terms,term))throw Error('Configured secondary grade preview requires Classes 6–10 and IEMIS terms');
 if(typeof school?.nameEnglish!=='string'||!school.nameEnglish.trim())throw Error('Verified school name required');
 prepareConfiguredMarksReview({schoolId,classNo,term,students,subjects,bySubject});
 const names=new Set(),schemas=new Map(),records=[],summaries=new Map();
 const annual=term==='final',termGpa=['1st','2nd'].includes(term);
 // Only the verified grading semantics are fixed. No reference maximum,
 // subject-specific scale or compulsory subject list enters this projection.
 const required=['participation','practical','term',...(annual?['theory']:[])];
 for(const sub of subjects){
  const name=iemisSubjectKey(sub.name);
  if(!name||names.has(name)||!Number.isFinite(sub.creditHour)||sub.creditHour<=0||sub.creditHour>20)throw Error('Invalid subject identity or credit');
  names.add(name);
  const data=bySubject.get(sub.id);
  // Require the explicit V46 semantic structure, but do NOT use its maxima.
  // Unknown/duplicate labels or a missing final theory component must stop.
  const mapping=new Map();
  for(const c of data.components){
   const key=iemisComponentKey(c.name);
   if(!required.includes(key)||mapping.has(key))throw Error('Ambiguous or incompatible grade component');
   mapping.set(key,c);
  }
  if(mapping.size!==required.length)throw Error('Complete grade component structure required');
  const schema=required.map(key=>{const c=mapping.get(key);return {key,name:key==='theory'?'TH (Theory)':c.name,max:c.fullMarks,label:c.name+' ('+c.fullMarks+')'}});
  schemas.set(name,schema);
  for(const row of data.entries){
   const values=row.isAbsent?{}:Object.fromEntries(schema.map(c=>[c.key,row.values[mapping.get(c.key).key]]));
   const record=iemisEntryValues(schema,{values,isAbsent:row.isAbsent,incompatible:false});
   const scoped={...record,schoolId,class:classNo,term,examId:term,studentId:row.studentId,subjectId:sub.id,subject:sub.name};
   records.push(scoped);
   const summary=iemisSummary(scoped,{annual,primary:false});
   if(!row.isAbsent&&!summary.complete)throw Error('Incomplete configured grade');
   summaries.set(JSON.stringify([row.studentId,sub.id]),summary);
  }
 }
 const rows=students.map(st=>{
  const results=subjects.map(sub=>({subjectId:sub.id,creditHour:sub.creditHour,summary:summaries.get(JSON.stringify([st.id,sub.id]))}));
  const weighted=termGpa&&Number(classNo)>=9?results.map(s=>({...s,creditHour:s.creditHour*s.summary.inFull/100})):results;
  return {studentId:st.id,studentName:String(st.nameEnglish??st.name??''),subjects:results,gpa:iemisGpa(weighted,{annual,primary:termGpa})};
 });
 const byStudent=new Map(rows.map(row=>[row.studentId,row]));
 const credits=new Map(subjects.map(sub=>[iemisSubjectKey(sub.name),sub.creditHour]));
 const ledger=renderV46TenantLedger({schoolId,schoolName:school.nameEnglish,schoolCode:schoolId,classNo,term,mode:'grade',subjects:subjects.map(s=>s.name),students,records,examId:term,academicYear:'2083',creditFor:name=>credits.get(iemisSubjectKey(name)),componentsFor:name=>schemas.get(iemisSubjectKey(name))});
 const printFor=id=>{
  const row=byStudent.get(id);
  if(!row)throw Error('Student outside verified class');
  if(!Number.isFinite(row.gpa))return {ready:false,reason:'GPA cannot be calculated',html:null};
  return renderConfiguredGradeSheetPreview({school,students,subjects,student:{...row,classNo,term}});
 };
 return Object.freeze({schoolId,school,classNo,term,students,subjects,rosterCount:students.length,subjectCount:subjects.length,ledger,ledgers:Object.freeze({grade:ledger}),summary:{complete:true,total:rows.length,rows},printFor,previewOnly:true,configuredGradePreview:true,writeAuthorized:false,publicationAllowed:false});
}
