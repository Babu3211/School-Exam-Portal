import {configuredReportEnrollment} from './elective-roster-display.mjs';
// Separate read-only configured-maxima grade projection. The strict migrated
// V46 report remains unchanged. Use existing V46 summary/GPA and layout;
// no fabricated components, no publication, no grading approval.
import {iemisSummary,iemisGpa,iemisSubjectKey,iemisGrade,iemisEscape} from './iemis-ledger.js';
import {renderV46TenantLedger} from './iemis-v46-ledger-adapter.mjs';
import {renderConfiguredGradeSheetPreview} from './iemis-grade-sheet-print-preview.mjs';
import {prepareConfiguredMarksReview} from './configured-marks-review.mjs';
import {iemisEntryValues,iemisEntrySchema} from './iemis-entry.js';
import {iemisComponentKey} from './iemis-ledger.js';
const terms={'1st':'first','2nd':'second','3rd':'third',final:'annual'};
export function prepareConfiguredGradeReview({schoolId,school,classNo,term,students,subjects,registeredSubjects=subjects,bySubject}){
 if(!/^(?:[1-9]|10)$/.test(classNo)||!Object.hasOwn(terms,term))throw Error('Configured grade preview requires Classes 1–10 and IEMIS terms');
 const primary=Number(classNo)<=5;
 if(typeof school?.nameEnglish!=='string'||!school.nameEnglish.trim())throw Error('Verified school name required');
 prepareConfiguredMarksReview({schoolId,classNo,term,students,subjects,registeredSubjects,bySubject});
 const enrollment=configuredReportEnrollment({schoolId,classId:classNo,students,subjects,registeredSubjects});
 const sparse=subjects.some(s=>enrollment.get(s.id).length!==students.length);
 const names=new Set(),schemas=new Map(),records=[],summaries=new Map();
 const customSubjects=new Set();
 const annual=term==='final',termGpa=['1st','2nd'].includes(term);
 // First and Second Term may use the 2083 credit display. Primary credits
 // use the validated achievement count × 4 below. Secondary component maxima
 // must match the reference for every subject before using its term credits.
 let referenceTermCredits=termGpa;
 // Only the verified grading semantics are fixed. No reference maximum,
 // subject-specific scale or compulsory subject list enters this projection.
 const required=primary?['count','obtained']:['participation','practical','term',...(annual?['theory']:[])];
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
   if(!required.includes(key)||mapping.has(key)){customSubjects.add(sub.id);continue;}
   mapping.set(key,c);
  }
  if(mapping.size!==required.length||data.components.length!==required.length)customSubjects.add(sub.id);
  if(customSubjects.has(sub.id)){
   // The school's internal custom assessment uses the existing percentage grading bands.
   // Preserve IEMIS-specific calculations for canonical components; never present custom grades as official IEMIS.
   referenceTermCredits=false;
   for(const row of data.entries){
    const full=data.components.reduce((n,c)=>n+c.fullMarks,0);
    const obtained=row.isAbsent?null:data.components.reduce((n,c)=>n+row.values[c.key],0);
    const grade=row.isAbsent?null:iemisGrade(Math.min(100,obtained/full*100));
    if(!row.isAbsent&&!grade)throw Error('Invalid configured grade');
    summaries.set(JSON.stringify([row.studentId,sub.id]),{absent:row.isAbsent,complete:!row.isAbsent,full,obtained,totalGrade:grade,inFull:full,inObtained:obtained,inGrade:grade,theoryFull:0,theoryObtained:null,theoryGrade:null,customAssessment:true});
   }
   continue;
  }
  const configured=required.map(key=>{const c=mapping.get(key);return {key,name:key==='theory'?'TH (Theory)':c.name,max:c.fullMarks,label:c.name+' ('+c.fullMarks+')'}});
  // Primary per-pupil full marks remain count × 4 (including exact absence).
  // The only maximum used for entry validation is the saved term Settings.
  if(primary&&(!Number.isSafeInteger(configured[0].max)||configured[1].max!==configured[0].max*4))throw Error('Primary count and derived full marks must match Settings');
  if(referenceTermCredits&&!primary){
   const reference=iemisEntrySchema(classNo,terms[term],sub.name);
   referenceTermCredits=reference.length===configured.length&&reference.every((ref,i)=>ref.key===configured[i].key&&ref.max===configured[i].max);
  }
  const schema=primary?[configured[0],{key:'full',name:'Full Marks',label:'Full Marks (derived)',readonly:true},configured[1]]:configured;
  schemas.set(name,schema);
  for(const row of data.entries){
   const values=row.isAbsent?{}:Object.fromEntries(schema.filter(c=>!c.readonly).map(c=>[c.key,row.values[mapping.get(c.key).key]]));
   const record=iemisEntryValues(schema,{values,isAbsent:row.isAbsent,incompatible:false});
   const scoped={...record,schoolId,class:classNo,term,examId:term,studentId:row.studentId,subjectId:sub.id,subject:sub.name};
   records.push(scoped);
   const summary=iemisSummary(scoped,{annual,primary});
   if(!row.isAbsent&&!summary.complete)throw Error('Incomplete configured grade');
   summaries.set(JSON.stringify([row.studentId,sub.id]),summary);
  }
 }
 const rows=students.map(st=>{
  const results=subjects.filter(sub=>enrollment.get(sub.id).includes(st.id)).map(sub=>({subjectId:sub.id,creditHour:sub.creditHour,summary:summaries.get(JSON.stringify([st.id,sub.id]))}));
  const weighted=termGpa&&Number(classNo)>=9?results.map(s=>({...s,creditHour:s.creditHour*s.summary.inFull/100})):results;
  return {studentId:st.id,studentName:String(st.nameEnglish??st.name??''),subjects:results,gpa:customSubjects.size?customGpa(weighted,{annual,primary}):iemisGpa(weighted,{annual,primary:primary||termGpa})};
 });
 const byStudent=new Map(rows.map(row=>[row.studentId,row]));
 const credits=new Map(subjects.map(sub=>[iemisSubjectKey(sub.name),sub.creditHour]));
 const ledger=customSubjects.size?customLedger(subjects,students,rows):renderV46TenantLedger({schoolId,schoolName:school.nameEnglish,schoolCode:schoolId,classNo,term,mode:'grade',subjects:subjects.map(s=>s.name),students,records,examId:term,academicYear:'2083',creditFor:name=>credits.get(iemisSubjectKey(name)),componentsFor:name=>schemas.get(iemisSubjectKey(name)),applicable:(st,name)=>{const sub=subjects.find(s=>iemisSubjectKey(s.name)===iemisSubjectKey(name));return !!sub&&enrollment.get(sub.id).includes(st.id)}});
 const printFor=id=>{
  const row=byStudent.get(id);
  if(!row)throw Error('Student outside verified class');
  if(!Number.isFinite(row.gpa))return {ready:false,reason:'GPA cannot be calculated',html:null};
  return renderConfiguredGradeSheetPreview({school,students,subjects,student:{...row,classNo,term},academicYear:referenceTermCredits?'2083':undefined});
 };
 return Object.freeze({schoolId,school,classNo,term,students,subjects,rosterCount:students.length,subjectCount:subjects.length,ledger,ledgers:Object.freeze({grade:ledger}),electiveRosterPreview:sparse,summary:{complete:true,total:rows.length,rows},printFor,previewOnly:true,configuredGradePreview:true,customAssessment:customSubjects.size>0,writeAuthorized:false,publicationAllowed:false});
}

// Use one computed summary for the ledger, Excel and printed Grade Sheet.
// A canonical annual result retains its unrounded internal/theory weighting.
function customGpa(subjects,{annual,primary}){
 let sum=0,credits=0;
 for(const {summary:s,creditHour:c} of subjects){
  if(!s?.complete||s.totalGrade?.point==null||!Number.isFinite(c)||c<=0)return null;
  const p=annual&&!primary&&!s.customAssessment?s.effectivePoint:s.totalGrade.point;
  if(!Number.isFinite(p))return null;
  sum+=c*p;credits+=c;
 }
 return credits>0?sum/credits:null;
}
function customLedger(subjects,students,rows){
 const e=iemisEscape;
 const head='<tr>'+['S.No.','Student Name',...subjects.map(s=>s.name),'Final GPA'].map(x=>'<th>'+e(x)+'</th>').join('')+'</tr>';
 const body=rows.map((r,i)=>'<tr><td>'+String(i+1)+'</td><td>'+e(r.studentName)+'</td>'+subjects.map(sub=>{
  const s=r.subjects.find(x=>x.subjectId===sub.id)?.summary;
  return '<td>'+e(!s?'N/A':s.absent?'Abs':s.totalGrade?.grade??'—')+'</td>';
 }).join('')+'<td>'+e(r.gpa===null?'—':r.gpa.toFixed(2))+'</td></tr>').join('');
 return {head,body,subjects:subjects.map(s=>s.name)};
}
