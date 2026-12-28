import {v46LedgerIdentity,v46SubjectColumns,v46StudentIdentity,v46OrderSubjects} from './v46-ledger-layout.mjs';
import {configuredReportEnrollment} from './elective-roster-display.mjs';
// Separate read-only configured-maxima grade projection. The strict migrated
// V46 report remains unchanged. Use existing V46 summary/GPA and layout;
// no fabricated components, no publication, no grading approval.
import {iemisSummary,iemisGpa,iemisSubjectKey,iemisGrade,iemisEscape} from './iemis-ledger.js';
import {renderV46TenantLedger} from './iemis-v46-ledger-adapter.mjs';
import {renderConfiguredGradeSheetPreview} from './iemis-grade-sheet-print-preview.mjs';
import {validateConfiguredMarkComponents,primaryAchievementPair,inspectConfiguredClassMarks} from './configured-mark-preflight.mjs';
import {iemisEntryValues,iemisEntrySchema} from './iemis-entry.js';
import {isUpperClass} from './class-scope.mjs';
import {upperSummary,upperGpa} from './upper-grading.mjs';
import {iemisComponentKey} from './iemis-ledger.js';
const terms={'1st':'first','2nd':'second','3rd':'third',final:'annual'};
export function prepareConfiguredGradeReview({schoolId,school,classNo,term,students,subjects,registeredSubjects=subjects,bySubject,upperRosters=null,openChoices=false}){
 if(!/^(?:[1-9]|1[0-2])$/.test(classNo)||!Object.hasOwn(terms,term))throw Error('Configured grade preview requires Classes 1–12 and IEMIS terms');
 const primary=Number(classNo)<=5,upper=isUpperClass(classNo);
 if(typeof school?.nameEnglish!=='string'||!school.nameEnglish.trim())throw Error('Verified school name required');
 const missingSubjects=new Set();
 const enrollment=configuredReportEnrollment({schoolId,classId:classNo,students,subjects,registeredSubjects,upperRosters,openChoices});
 const sparse=subjects.some(s=>enrollment.get(s.id).length!==students.length);
 const names=new Set(),schemas=new Map(),records=[],summaries=new Map();
 const customSubjects=new Set();
 const annual=term==='final',termGpa=['1st','2nd','3rd'].includes(term);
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
  if(!data){missingSubjects.add(sub.id);continue;}
  if(data.missing===true)missingSubjects.add(sub.id);
  const settings={schoolId,classId:classNo,subjectId:sub.id,examId:term,active:true,components:data.components};
  const parts=validateConfiguredMarkComponents(settings,settings),pair=primaryAchievementPair(parts,classNo);
  let verified=new Map();
  if(data.missing!==true){
   const checked=!enrollment.get(sub.id).length?{ready:[],invalid:[],complete:true}:inspectConfiguredClassMarks({...settings,settings,expectedStudentIds:enrollment.get(sub.id),drafts:data.entries.map(r=>({studentId:r.studentId,isAbsent:r.isAbsent,values:r.isAbsent?undefined:r.values}))});
   if(checked.invalid.length)throw Error('Invalid configured subject Draft');
   verified=new Map(checked.ready.map(r=>[r.studentId,r]));
   for(const r of data.entries){const v=verified.get(r.studentId);if(!v||typeof r.totalObtained!=='number'||!Number.isFinite(r.totalObtained)||Math.abs(r.totalObtained-v.totalObtained)>1e-7||r.isAbsent===true&&r.values!==null)throw Error('Configured Draft total mismatch');}
  }
  if(upper){
   const rowOf=new Map((data.missing===true?[]:data.entries).map(r=>[r.studentId,r]));
   for(const studentId of enrollment.get(sub.id))summaries.set(JSON.stringify([studentId,sub.id]),upperSummary(data.components,rowOf.get(studentId)));
   referenceTermCredits=false;continue;
  }
  // Canonical component semantics retain V46 grading, independent of maxima.
  // Other valid configured assessments use the separate internal percentage scale.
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
   const full=data.components.reduce((n,c)=>n+c.fullMarks,0);
   const seen=new Set();
   for(const row of data.entries){
    seen.add(row.studentId);
    const obtained=row.isAbsent?null:data.components.reduce((n,c)=>n+row.values[c.key],0);
    const grade=row.isAbsent?null:iemisGrade(Math.min(100,obtained/full*100));
    if(!row.isAbsent&&!grade)throw Error('Invalid configured grade');
    summaries.set(JSON.stringify([row.studentId,sub.id]),{absent:row.isAbsent,complete:true,full,obtained,totalGrade:grade,inFull:full,inObtained:obtained,inGrade:grade,theoryFull:0,theoryObtained:null,theoryGrade:null,customAssessment:true});
   }
   for(const studentId of enrollment.get(sub.id))if(!seen.has(studentId))summaries.set(JSON.stringify([studentId,sub.id]),{absent:false,complete:false,full,obtained:null,totalGrade:null,inFull:full,inObtained:null,inGrade:null,theoryFull:0,theoryObtained:null,theoryGrade:null,customAssessment:true,missing:true});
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
  if(data.missing===true){
   const full=primary?configured[0].max*4:configured.reduce((n,c)=>n+c.max,0);
   for(const studentId of enrollment.get(sub.id))summaries.set(JSON.stringify([studentId,sub.id]),{absent:false,complete:false,full,obtained:null,totalGrade:null,inFull:full,inObtained:null,inGrade:null,theoryFull:configured.find(c=>c.key==='theory')?.max??0,theoryObtained:null,theoryGrade:null,internalFull:configured.filter(c=>c.key!=='theory').reduce((n,c)=>n+c.max,0),internalObtained:null,internalGrade:null,missing:true});
   continue;
  }
  const seen=new Set();
  for(const row of data.entries){
   seen.add(row.studentId);
   const values=row.isAbsent?{}:Object.fromEntries(schema.filter(c=>!c.readonly).map(c=>[c.key,row.values[mapping.get(c.key).key]]));
   const record=iemisEntryValues(schema,{values,isAbsent:row.isAbsent,incompatible:false});
   const scoped={...record,schoolId,class:classNo,term,examId:term,studentId:row.studentId,subjectId:sub.id,subject:sub.name};
   records.push(scoped);
   const summary=iemisSummary(scoped,{annual,primary});
   if(!row.isAbsent&&!summary.complete)throw Error('Incomplete configured grade');
   summaries.set(JSON.stringify([row.studentId,sub.id]),summary);
  }
  const full=primary?configured[0].max*4:configured.reduce((n,c)=>n+c.max,0);
  for(const studentId of enrollment.get(sub.id))if(!seen.has(studentId))summaries.set(JSON.stringify([studentId,sub.id]),{absent:false,complete:false,full,obtained:null,totalGrade:null,inFull:full,inObtained:null,inGrade:null,theoryFull:configured.find(c=>c.key==='theory')?.max??0,theoryObtained:null,theoryGrade:null,missing:true});
 }
 const rows=students.map(st=>{
  const results=subjects.filter(sub=>enrollment.get(sub.id).includes(st.id)).map(sub=>({subjectId:sub.id,creditHour:sub.creditHour,summary:summaries.get(JSON.stringify([st.id,sub.id]))??null,missing:missingSubjects.has(sub.id)}));
  const complete=results.every(s=>s.summary?.complete===true);
  const weighted=termGpa&&Number(classNo)>=9?results.map(s=>({...s,creditHour:s.summary?s.creditHour*s.summary.inFull/100:null})):results;
  const gpa=complete?upper?upperGpa(results):(customSubjects.size?customGpa(weighted,{annual,primary}):iemisGpa(weighted,{annual,primary:primary||termGpa})):null;
  return {studentId:st.id,studentName:String(st.nameEnglish??st.name??''),subjects:results,gpa};
 });
 const byStudent=new Map(rows.map(row=>[row.studentId,row]));
 const credits=new Map(subjects.map(sub=>[iemisSubjectKey(sub.name),sub.creditHour]));
 const hasMissingStudentMarks=rows.some(row=>row.subjects.some(subject=>subject.summary?.complete!==true));
 const ledger=upper||customSubjects.size||missingSubjects.size||hasMissingStudentMarks?customLedger(subjects,rows,missingSubjects,{students,school,schoolId,classNo,term}):renderV46TenantLedger({schoolId,schoolName:school.nameEnglish,schoolCode:schoolId,classNo,term,mode:'grade',subjects:subjects.map(s=>s.name),students,records,examId:term,academicYear:'2083',creditFor:name=>credits.get(iemisSubjectKey(name)),componentsFor:name=>schemas.get(iemisSubjectKey(name)),applicable:(st,name)=>{const sub=subjects.find(s=>iemisSubjectKey(s.name)===iemisSubjectKey(name));return !!sub&&enrollment.get(sub.id).includes(st.id)}});
 const printFor=(id,{published=false}={})=>{
  const row=byStudent.get(id);
  if(!row)throw Error('Student outside verified class');
  // Absent subjects print as Abs and leave GPA blank, matching the V46 Grade Sheet.
  return renderConfiguredGradeSheetPreview({school,students,subjects,student:{...row,classNo,term,incomplete:row.subjects.some(subject=>subject.summary?.complete!==true)},academicYear:referenceTermCredits||upper?'2083':undefined,published});
 };
 return Object.freeze({schoolId,school,classNo,term,students,subjects,rosterCount:students.length,subjectCount:subjects.length,ledger,ledgers:Object.freeze({grade:ledger}),electiveRosterPreview:sparse,summary:{complete:rows.every(row=>row.subjects.every(subject=>subject.summary?.complete===true)),total:rows.length,rows},missingSubjectCount:missingSubjects.size,missingSubjectNames:subjects.filter(s=>missingSubjects.has(s.id)).map(s=>s.name),printFor,previewOnly:true,configuredGradePreview:true,customAssessment:customSubjects.size>0,writeAuthorized:false,publicationAllowed:false});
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
// Same V46 IEMIS Gradewise layout as the original renderer (identity columns, IN/TH/Total where
// V46 splits, '—' for marks not yet saved), for school subjects or classes with marks still missing.
function customLedger(subjects,rows,missingSubjects=new Set(),{students=[],school=null,schoolId='',classNo,term}={}){
 subjects=v46OrderSubjects(subjects,'grade',classNo,term);
 const e=iemisEscape,cols=v46SubjectColumns('grade',classNo,term),two=cols.some(Boolean),identity=v46LedgerIdentity();
 const rs=two?' rowspan="2"':'';
 const head='<tr>'+identity.map(x=>'<th'+rs+'>'+e(x)+'</th>').join('')+subjects.map(s=>'<th'+(two?' colspan="'+cols.length+'"':'')+'>'+e(s.name)+'</th>').join('')+'<th'+rs+'>Final GPA</th></tr>'
  +(two?'<tr>'+subjects.map(()=>cols.map(c=>'<th>'+e(c)+'</th>').join('')).join('')+'</tr>':'');
 const byId=new Map(students.map(st=>[st.id,st]));
 const body=rows.map((r,i)=>{
  const st=byId.get(r.studentId)??{nameEnglish:r.studentName};
  const ids=v46StudentIdentity(st,i);
  const cells=subjects.map(sub=>{
   const result=r.subjects.find(x=>x.subjectId===sub.id);
   if(!result)return '<td'+(cols.length>1?' colspan="'+cols.length+'"':'')+'>N/A</td>';
   const s=result.summary;
   if(s?.absent)return '<td'+(cols.length>1?' colspan="'+cols.length+'"':'')+'>Abs</td>';
   const missing=missingSubjects.has(sub.id)||!s||s.missing;
   return cols.map(c=>{const g=missing?null:c==='IN'?s.inGrade?.grade:c==='TH'?s.theoryGrade?.grade:s.totalGrade?.grade;return '<td>'+e(g??'—')+'</td>'}).join('');
  }).join('');
  return '<tr>'+ids.map(v=>'<td>'+e(v)+'</td>').join('')+cells+'<td>'+e(r.gpa===null?'—':r.gpa.toFixed(2))+'</td></tr>';
 }).join('');
 return {head,body,subjects:subjects.map(s=>s.name)};
}
