import {matchesReviewedClass5HistoricalLabel} from './reviewed-class5-historical-label.mjs';
import {electiveSlotForSubject,reviewElectiveRosters} from './elective-roster-review.mjs';
import {inspectV46IemisRecord} from './iemis-record-compatibility.mjs';
// V47 read-only V46 IEMIS Grade Ledger/Sheet adapter.
// No fallback from raw theory/practical records, no Firestore write.
import {validateSchoolId} from './school-paths.mjs';
import {isActiveEnrolledStudent} from './student-enrollment-status.mjs';
import {renderAuthorizedV46ClassGradeLedger} from './iemis-authorized-class-ledger.mjs';
import {renderV46TenantLedger} from './iemis-v46-ledger-adapter.mjs';
import {iemisEntrySchema,iemisEntryDraft} from './iemis-entry.js';
import {iemisSubjectKey,iemisComponentKey,iemisSummary} from './iemis-ledger.js';
import {previewIemisGradeLedger} from './iemis-grade-ledger-preview.mjs';
import {createIemisGradeSheetPrinter,renderConfiguredGradeSheetPreview} from './iemis-grade-sheet-print-preview.mjs';
import {excelWorkbook} from './excel-workbook.mjs';
import {legacySettingsSubjectKey} from './preview-v46-mark-settings-migration.mjs';
const termMap=Object.freeze({'1st':'first','2nd':'second','3rd':'third','final':'annual'});
// Historical labels may use either language. Only a matching stable ID and
// known equivalent label allow a render-only copy; no source record is edited.
function reportSubjectLabels(records,subjects,classNo){
 const byId=new Map(subjects.map(s=>[s.id,s]));
 if(byId.size!==subjects.length)throw Error('Duplicate subject ID');
 return records.map(mark=>{
  if(!mark||typeof mark.subjectId!=='string')return mark;
  const sub=byId.get(mark.subjectId);
  if(!sub||typeof mark.subject!=='string'||mark.subject===sub.name)return mark;
  const current=legacySettingsSubjectKey(sub.name,classNo),original=legacySettingsSubjectKey(mark.subject,classNo);
  return (current&&current===original)||matchesReviewedClass5HistoricalLabel(mark,{schoolId:sub.schoolId,classId:classNo,subjectId:sub.id,subjectName:sub.name,term:mark.term})?{...mark,subject:sub.name}:mark;
 });
}
// Distinguish missing verified selections from missing historical records.
 // Counts are aggregate only and never imply that unrecorded marks are zero.
function electiveReportError(review,records){
 const s=review.summary;
 const expected=review.rows.reduce((sum,row)=>sum+row.count,0);
 return Object.assign(Error('Elective report requires verified subject-specific roster'),{code:'smss/elective-roster-required',electiveCounts:Object.freeze({students:s.students,missingSelections:s.missingSelections,unresolvedSelections:s.unmatchedSelections+s.ambiguousSelections+s.selectionWithoutSlot,expected,records:records.length})});
}
export function prepareLegacyGradeReport({schoolId,school,classNo,term,examId=term,students,subjects,records}){
 validateSchoolId(schoolId);
 if(!/^(?:[1-9]|10)$/.test(String(classNo))||!Object.hasOwn(termMap,term))throw Error('V46 IEMIS preview limited to Classes 1–10, 1st/2nd/3rd/Final');
 if(typeof examId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(examId))throw Error('Invalid verified exam identity');
 if(!school||typeof school.nameEnglish!=='string'||!school.nameEnglish.trim())throw Error('Verified school name required');
 if(!Array.isArray(students)||students.length<1||students.length>1500||!Array.isArray(subjects)||subjects.length<1||subjects.length>30||!Array.isArray(records)||records.length>30000)throw Error('Complete class and subject marks required');
 const ids=new Set(),subs=new Map(),draftsBySubject=Object.create(null),seen=new Set();
 for(const st of students){
  if(!st||st.schoolId!==schoolId||String(st.class)!==String(classNo)||!isActiveEnrolledStudent(st)||
    typeof st.id!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(st.id)||ids.has(st.id))throw Error('Foreign, inactive or duplicate student');
  ids.add(st.id);
 }
 for(const sub of subjects){
  const key=iemisSubjectKey(sub?.name);
  if(!sub||sub.schoolId!==schoolId||String(sub.class)!==String(classNo)||sub.active!==true||
    typeof sub.id!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(sub.id)||!key||subs.has(key)||
    typeof sub.name!=='string'||!sub.name.trim()||!Number.isFinite(sub.creditHour)||sub.creditHour<=0||sub.creditHour>20)throw Error('Foreign, inactive or duplicate subject');
  subs.set(key,sub);draftsBySubject[sub.id]=Object.create(null);
 }
 // Full-class enrollment is still authoritative. Only verified exact
 // elective membership permits a non-rectangular mark matrix.
 if(['9','10'].includes(String(classNo))&&subjects.some(s=>electiveSlotForSubject(s.name))){
  const review=reviewElectiveRosters({schoolId,classId:String(classNo),students,subjects});
  if(!review.summary.complete)throw electiveReportError(review,records);
  if(review.rows.some(row=>row.count!==students.length))return prepareElectiveLegacyLedger({schoolId,school,classNo,term,examId,students,subjects,records:reportSubjectLabels(records,subjects,classNo),review});
 }
 if(records.length!==students.length*subjects.length)throw Error('Complete class and subject marks required');
 records=reportSubjectLabels(records,subjects,classNo);
 for(const mark of records){
  if(!mark||mark.schoolId!==schoolId||String(mark.class)!==String(classNo)||
     mark.term!==term||mark.examId!==examId||(examId!==term&&String(mark.academicYear)!=='2083')||!ids.has(mark.studentId))throw Error('Mark outside verified school/class/term');
  const sub=subs.get(iemisSubjectKey(mark.subject));
  if(!sub||(mark.subjectId!==undefined&&mark.subjectId!==sub.id))throw Error('Missing or foreign subject in marks');
  const pair=JSON.stringify([mark.studentId,sub.id]);
  if(seen.has(pair))throw Error('Duplicate class subject marks');
  seen.add(pair);
  if(!Array.isArray(mark.scores))throw Error('Raw marks cannot be silently converted to V46 IEMIS grades');
  const draft=iemisEntryDraft(mark,iemisEntrySchema(classNo,termMap[term],sub.name));
  if(draft.incompatible)throw Error('Incompatible V46 IEMIS assessment components');
  draftsBySubject[sub.id][mark.studentId]=draft;
 }
 if(seen.size!==students.length*subjects.length)throw Error('Incomplete class marks');
 const ledger=renderAuthorizedV46ClassGradeLedger({schoolId,schoolName:school.nameEnglish,schoolCode:schoolId,classNo,term,examId,students,subjects:subjects.map(s=>s.name),records,academicYear:'2083',creditFor:name=>subs.get(iemisSubjectKey(name))?.creditHour??0});
 // All extra modes run only after the original complete-class, tenant, and
 // V46 component validation above. Nothing in these modes writes or publishes.
 const completeInput={schoolId,schoolName:school.nameEnglish,schoolCode:schoolId,classNo,
  term:termMap[term],academicYear:'2083',examId,students,
  subjects:subjects.map(s=>s.name),records,
  creditFor:name=>subs.get(iemisSubjectKey(name))?.creditHour??0,
  componentsFor:name=>iemisEntrySchema(classNo,termMap[term],name)};
 // A 1,500-student school must not render three large tables on every
 // preview request. Keep V46 verification eager, render each additional mode
 // only when the corresponding page actually asks for it, then cache it.
 const ledgerCache=new Map([['grade',ledger]]);
 const renderMode=mode=>{
  if(!ledgerCache.has(mode))ledgerCache.set(mode,renderV46TenantLedger({...completeInput,term,mode,academicYear:'2083'}));
  return ledgerCache.get(mode);
 };
 const ledgers=Object.freeze({grade:ledger,
  get number(){return renderMode('number')},
  get entry(){return renderMode('entry')}});

 const recordIndex=new Map(records.map(r=>[JSON.stringify([r.studentId,iemisSubjectKey(r.subject)]),r]));
 const excelFor=mode=>{
  if(!['number','entry'].includes(mode))throw Error('Unsupported ledger Excel mode');
  const cols=subjects.flatMap(sub=>mode==='number'?[sub.name+' Obtained',sub.name+' Full']:
   [sub.name+' IsAbsent',...iemisEntrySchema(classNo,termMap[term],sub.name).map(c=>sub.name+' '+c.label)]);
  const headers=['PREVIEW ONLY — NOT FOR OFFICIAL USE','Class','Term','Student ID','Student Name',...cols];
  const rows=students.map(student=>{
   const values=subjects.flatMap(sub=>{
    const record=recordIndex.get(JSON.stringify([student.id,iemisSubjectKey(sub.name)]));
    if(!record)throw Error('Incomplete verified ledger Excel roster');
    if(mode==='number'){
     const summary=iemisSummary(record,{annual:term==='final',primary:Number(classNo)<=5});
     if(record.isAbsent===true)return ['Abs','—'];
     if(!summary.complete)throw Error('Incomplete number ledger cannot be exported');
     return [summary.obtained??'—',summary.full];
    }
    return [record.isAbsent?'Yes':'No',...iemisEntrySchema(classNo,termMap[term],sub.name).map(component=>{
     const score=record.scores.find(x=>iemisComponentKey(x.name)===component.key);
     if(!score)throw Error('Missing V46 IEMIS ledger component');
     return component.readonly?score.fullMarks:(score.obtained??'—');
    })];
   });
   return [schoolId,String(classNo),term,student.id,student.nameEnglish??student.name??'',...values];
  });
  return excelWorkbook(headers,rows,{sheetName:mode==='number'?'Unapproved Mark Ledger':'Unapproved Entry Ledger'});
 };
 const summary=previewIemisGradeLedger({classNo,term,students,subjects,draftsBySubject,academicYear:'2083',allowAbsent:true});
 if(!summary.complete)throw Error('Incomplete V46 grade preview');
 // The same verified 2083 scope is required by the existing term-GPA
 // projection in both the ledger and the watermarked student sheet.
 const printFor=createIemisGradeSheetPrinter({school,classNo,term,students,subjects,draftsBySubject,academicYear:'2083',allowAbsent:true});
 return Object.freeze({schoolId,school,classNo:String(classNo),term,examId,students,subjects,rosterCount:students.length,subjectCount:subjects.length,ledger,ledgers,excelFor,summary,printFor,previewOnly:true,writeAuthorized:false,publicationAllowed:false});
}
// Use the already verified V46 rectangular report per identical enrollment
// group. Only its fully validated records may enter the combined N/A ledger.
// No new grade formula, absence assumption, or publication path.
function prepareElectiveLegacyLedger({schoolId,school,classNo,term,examId,students,subjects,records,review}){
 const enrolled=new Map(students.map(st=>[st.id,new Set()]));
 for(const row of review.rows)for(const id of row.studentIds)enrolled.get(id).add(row.subjectId);
 const byId=new Map(subjects.map(s=>[s.id,s])),byName=new Map(subjects.map(s=>[iemisSubjectKey(s.name),s]));
 if(byId.size!==subjects.length||byName.size!==subjects.length)throw Error('Duplicate subject identity');
 const expected=review.rows.reduce((sum,row)=>sum+row.count,0);
 const fail=()=>electiveReportError(review,records);
 if(records.length!==expected)throw fail();
 const indexed=new Map(students.map(st=>[st.id,new Map()]));
 for(const mark of records){
  const sub=byName.get(iemisSubjectKey(mark?.subject)),id=mark?.studentId;
  if(!sub||mark.subjectId!==sub.id||!enrolled.get(id)?.has(sub.id)||indexed.get(id).has(sub.id))throw fail();
  indexed.get(id).set(sub.id,mark);
 }
 const groups=new Map();
 for(const st of students){
  const list=subjects.filter(sub=>enrolled.get(st.id).has(sub.id));
  if(!list.length||list.some(sub=>!indexed.get(st.id).has(sub.id)))throw fail();
  const key=JSON.stringify(list.map(sub=>sub.id));
  if(!groups.has(key))groups.set(key,{students:[],subjects:list,records:[]});
  const g=groups.get(key);g.students.push(st);g.records.push(...list.map(sub=>indexed.get(st.id).get(sub.id)));
 }
 const summaries=new Map(),printers=new Map();
 for(const group of groups.values()){
  const result=prepareLegacyGradeReport({schoolId,school,classNo,term,examId,...group});
  for(const row of result.summary.rows)summaries.set(row.studentId,row);
  for(const st of group.students)printers.set(st.id,result.printFor);
 }
 const applicable=(st,name)=>enrolled.get(st.id)?.has(byName.get(iemisSubjectKey(name))?.id)===true;
 const base={schoolId,schoolName:school.nameEnglish,schoolCode:schoolId,classNo,term,examId,academicYear:'2083',students,subjects:subjects.map(s=>s.name),records,creditFor:name=>byName.get(iemisSubjectKey(name))?.creditHour??0,componentsFor:name=>iemisEntrySchema(classNo,termMap[term],name),applicable};
 const cache=new Map(),render=mode=>{if(!cache.has(mode))cache.set(mode,renderV46TenantLedger({...base,mode}));return cache.get(mode)};
 const ledger=render('grade');
 const ledgers=Object.freeze({grade:ledger,get number(){return render('number')},get entry(){return render('entry')}});
 const excelFor=mode=>{
  if(!['number','entry'].includes(mode))throw Error('Unsupported ledger Excel mode');
  const schemas=new Map(subjects.map(s=>[s.id,iemisEntrySchema(classNo,termMap[term],s.name)]));
  const headers=['PREVIEW ONLY — NOT FOR OFFICIAL USE','Class','Term','Student ID','Student Name',...subjects.flatMap(s=>mode==='number'?[s.name+' Obtained',s.name+' Full']:[s.name+' IsAbsent',...schemas.get(s.id).map(c=>s.name+' '+c.label)])];
  const rows=students.map(st=>[schoolId,String(classNo),term,st.id,st.nameEnglish??st.name??'',...subjects.flatMap(sub=>{
   const schema=schemas.get(sub.id),record=indexed.get(st.id).get(sub.id);
   if(!enrolled.get(st.id).has(sub.id))return Array(mode==='number'?2:1+schema.length).fill('N/A');
   if(!record)throw fail();
   if(mode==='number'){
    if(record.isAbsent===true)return ['Abs','—'];
    const summary=iemisSummary(record,{annual:term==='final',primary:false});
    if(!summary.complete)throw fail();
    return [summary.obtained,summary.full];
   }
   return [record.isAbsent?'Yes':'No',...schema.map(c=>{
    const score=record.scores.find(s=>iemisComponentKey(s.name)===c.key);
    if(!score)throw fail();return c.readonly?score.fullMarks:(score.obtained??'—');
   })];
  })]);
  return excelWorkbook(headers,rows,{sheetName:mode==='number'?'Unapproved Mark Ledger':'Unapproved Entry Ledger'});
 };
 const printFor=id=>{if(!printers.has(id))throw Error('Student not in selected class');return printers.get(id)(id)};
 return Object.freeze({schoolId,school,classNo:String(classNo),term,examId,students,subjects,rosterCount:students.length,subjectCount:subjects.length,ledger,ledgers,excelFor,summary:{complete:true,total:students.length,rows:students.map(st=>summaries.get(st.id))},printFor,electiveRosterPreview:true,previewOnly:true,writeAuthorized:false,publicationAllowed:false});
}
// Separate individual, watermarked screen review. Never exports a class ledger
// or relaxes the complete-class gate. Each student must have every subject.
export function prepareIndividualLegacySheetReview({schoolId,school,classNo,term,examId=term,students,subjects,records}){
 validateSchoolId(schoolId);
 if(!/^(?:[1-9]|10)$/.test(String(classNo))||!Object.hasOwn(termMap,term)||typeof examId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(examId))throw Error('Invalid report scope');
 if(!Array.isArray(students)||students.length<1||students.length>1500||!Array.isArray(subjects)||subjects.length<1||subjects.length>30||!Array.isArray(records)||records.length>30000)throw Error('Invalid report inventory');
 const byStudent=new Map(),bySubject=new Map(),subjectIds=new Set();
 for(const st of students){
  if(!st||st.schoolId!==schoolId||String(st.class)!==String(classNo)||!isActiveEnrolledStudent(st)||typeof st.id!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(st.id)||byStudent.has(st.id))throw Error('Foreign, inactive or duplicate student');
  byStudent.set(st.id,{student:st,marks:[],seen:new Set(),expected:null});
 }
 for(const sub of subjects){
  const key=iemisSubjectKey(sub?.name);
  if(!sub||sub.schoolId!==schoolId||String(sub.class)!==String(classNo)||sub.active!==true||!key||bySubject.has(key)||typeof sub.id!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(sub.id)||subjectIds.has(sub.id)||!Number.isFinite(sub.creditHour)||sub.creditHour<=0||sub.creditHour>20)throw Error('Foreign, inactive or duplicate subject');
  bySubject.set(key,sub);subjectIds.add(sub.id);
 }
 // Exact current student selections are available in the migrated records.
 // For this read-only 2083 historical review, do not invent enrollment,
 // suppress extra marks, or infer a selection from mark presence.
 const hasElectives=['9','10'].includes(String(classNo))&&subjects.some(s=>electiveSlotForSubject(s.name));
 for(const entry of byStudent.values()){
  if(!hasElectives){entry.expected=subjects;continue}
  const review=reviewElectiveRosters({schoolId,classId:String(classNo),students:[entry.student],subjects});
  if(!review.summary.complete){entry.hold='ऐच्छिक विषयको छनोट प्रमाणित छैन। विद्यालयको विद्यार्थी विवरण जाँच्नुहोस्।';continue}
  const ids=new Set(review.rows.filter(row=>row.studentIds.includes(entry.student.id)).map(row=>row.subjectId));
  entry.expected=subjects.filter(sub=>ids.has(sub.id));
 }
 records=reportSubjectLabels(records,subjects,classNo);
 for(const mark of records){
  const entry=byStudent.get(mark?.studentId),sub=bySubject.get(iemisSubjectKey(mark?.subject));
  if(!mark||mark.schoolId!==schoolId||String(mark.class)!==String(classNo)||mark.term!==term||mark.examId!==examId||(examId!==term&&String(mark.academicYear)!=='2083')||!entry||!sub||mark.subjectId!==sub.id)throw Error('Mark outside verified school/class/term');
  if(entry.seen.has(sub.id))throw Error('Duplicate class subject marks');
  entry.seen.add(sub.id);entry.marks.push(mark);
 }
 const printFor=id=>{
  const entry=byStudent.get(id);if(!entry)throw Error('Student not in selected class');
  if(entry.hold)return {ready:false,html:null,reason:entry.hold};
  const enrolled=new Set(entry.expected.map(sub=>sub.id));
  if([...entry.seen].some(subjectId=>!enrolled.has(subjectId)))return {ready:false,html:null,reason:'छनोट नगरेको ऐच्छिक विषयको अङ्क अभिलेख भेटियो। मूल अभिलेख र विषय छनोट जाँच्नुहोस्।'};
  const missing=entry.expected.filter(sub=>!entry.seen.has(sub.id));
  const absent=entry.marks.some(mark=>mark.isAbsent===true);
  if(!missing.length&&!absent){
   // Preserve the original V46-compatible formula and print path for a
   // complete, present student.
   return prepareLegacyGradeReport({schoolId,school,classNo,term,examId,students:[entry.student],subjects:entry.expected,records:entry.marks}).printFor(id);
  }
  // An incomplete historical student still gets a read-only Grade Sheet.
  // Only exact, verified historical records contribute marks; absent and
  // unrecorded subjects remain distinct, and GPA is deliberately null.
  const primary=Number(classNo)<=5,annual=term==='final';
  const indexed=new Map(entry.marks.map(mark=>[mark.subjectId,mark]));
  const results=entry.expected.map(sub=>{
   const schema=iemisEntrySchema(classNo,termMap[term],sub.name),mark=indexed.get(sub.id);
   const inFull=primary?(schema.find(c=>/no\.?\s*of learning achievement/i.test(c.name))?.fullMarks??0)*4:
    schema.filter(c=>!/^TH\b|THEORY/i.test(c.name)).reduce((n,c)=>n+c.fullMarks,0);
   const theoryFull=schema.filter(c=>/^TH\b|THEORY/i.test(c.name)).reduce((n,c)=>n+c.fullMarks,0);
   const summary=mark?iemisSummary(mark,{annual,primary}):{
    absent:false,complete:false,full:inFull+(annual?theoryFull:0),obtained:null,totalGrade:null,
    inFull,inObtained:null,inGrade:null,theoryFull,theoryObtained:null,theoryGrade:null
   };
   if(mark){
    const checked=iemisEntryDraft(mark,schema);
    if(checked.incompatible)throw Error('Incompatible V46 IEMIS assessment components');
   }
   return {subjectId:sub.id,creditHour:sub.creditHour,summary};
  });
  const student={studentId:id,studentName:String(entry.student.nameEnglish??entry.student.name??''),classNo:String(classNo),term,subjects:results,gpa:null,incomplete:true};
  return renderConfiguredGradeSheetPreview({school,students:[entry.student],subjects:entry.expected,student,academicYear:'2083'});
 };
 return Object.freeze({individualOnly:true,previewOnly:true,writeAuthorized:false,publicationAllowed:false,students,rosterCount:students.length,subjectCount:subjects.length,completeRecordCount:[...byStudent.values()].filter(x=>!x.hold&&x.expected&&x.seen.size===x.expected.length&&x.expected.every(sub=>x.seen.has(sub.id))).length,printFor});
}
export function legacyGradePreviewExcel(result,mode='grade'){
 if(result?.previewOnly!==true||result.publicationAllowed!==false||result.writeAuthorized!==false||result.summary?.complete!==true)throw Error('Complete read-only grade preview required');
 if(!['grade','number','entry'].includes(mode))throw Error('Unapproved ledger mode required');
 if(mode!=='grade'){if(typeof result.excelFor!=='function')throw Error('Complete ledger export unavailable');return result.excelFor(mode)}
 const headers=['PREVIEW ONLY — NOT FOR OFFICIAL USE','Class','Term ID','Term Label','Student ID','Student Name',...result.subjects.flatMap(s=>[s.name+' Grade',s.name+' Point']),'GPA (Unapproved)'];
 const gradeCells=x=>[x.summary?.absent?'Abs':x.summary?.totalGrade?.grade??'—',x.summary?.totalGrade?.point??'—'];
 const rows=result.summary.rows.map(st=>{
  const cells=result.electiveRosterPreview===true?result.subjects.flatMap(sub=>{const row=st.subjects.find(x=>x.subjectId===sub.id);return row?gradeCells(row):['N/A','N/A']}):st.subjects.flatMap(gradeCells);
  return [result.schoolId,result.classNo,result.term,result.termLabel??result.term,st.studentId,st.studentName,...cells,Number.isFinite(st.gpa)?st.gpa:'—'];
 });
 return excelWorkbook(headers,rows,{sheetName:'Unapproved Grade Ledger'});
}

 // Explicit incomplete historical marks review, never a grade ledger or
 // official/exportable result. Display verified enrolled pairs only.
export function prepareHistoricalMarksInventory({schoolId,classNo,term,examId=term,students,subjects,records}){
 validateSchoolId(schoolId);
 if(!/^(?:[1-9]|10)$/.test(String(classNo))||!Object.hasOwn(termMap,term)||typeof examId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(examId)||
 !Array.isArray(students)||!students.length||students.length>1500||!Array.isArray(subjects)||!subjects.length||subjects.length>30||!Array.isArray(records)||records.length>30000)throw Error('Invalid historical review inventory');
 const byStudent=new Map(),bySubject=new Map(),keys=new Set();
 for(const st of students){
  if(!st||st.schoolId!==schoolId||String(st.class)!==String(classNo)||!isActiveEnrolledStudent(st)||typeof st.id!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(st.id)||byStudent.has(st.id))throw Error('Foreign, inactive or duplicate student');
  byStudent.set(st.id,st);
 }
 for(const sub of subjects){
  const key=iemisSubjectKey(sub?.name);
  if(!sub||sub.schoolId!==schoolId||String(sub.class)!==String(classNo)||sub.active!==true||!key||keys.has(key)||typeof sub.id!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(sub.id)||bySubject.has(sub.id))throw Error('Foreign, inactive or duplicate subject');
  keys.add(key);bySubject.set(sub.id,sub);
 }
 const index=new Map();
 for(const m of reportSubjectLabels(records,subjects,classNo)){
  if(!m||m.schoolId!==schoolId||String(m.class)!==String(classNo)||m.term!==term||m.examId!==examId||(examId!==term&&String(m.academicYear)!=='2083')||!byStudent.has(m.studentId)||!bySubject.has(m.subjectId))throw Error('Mark outside verified school/class/term');
  const key=JSON.stringify([m.studentId,m.subjectId]);
  if(index.has(key))throw Error('Duplicate class subject marks');
  index.set(key,m);
 }
 const elective=['9','10'].includes(String(classNo))&&subjects.some(s=>electiveSlotForSubject(s.name));
 let available=0,missing=0,reviewRequired=0,notApplicable=0;
 const rows=students.map(st=>{
  const review=elective?reviewElectiveRosters({schoolId,classId:String(classNo),students:[st],subjects}):null;
  const enrolled=new Set(review?.rows.filter(r=>r.studentIds.includes(st.id)).map(r=>r.subjectId)??subjects.map(s=>s.id));
  const cells=subjects.map(sub=>{
   const m=index.get(JSON.stringify([st.id,sub.id]));
   if(elective&&electiveSlotForSubject(sub.name)&&!review.summary.complete){reviewRequired++;return 'Review choice'}
   if(!enrolled.has(sub.id)){
    if(m){reviewRequired++;return 'Review choice'}
    notApplicable++;return 'N/A';
   }
   if(!m){missing++;return 'Missing'}
   if(!inspectV46IemisRecord(m,{schoolId,classNo,term,subject:sub.name,examId,allowZeroPrimaryAbsence:true}).compatible){reviewRequired++;return 'Review marks'}
   if(m.isAbsent===true){available++;return 'Abs'}
   const summary=iemisSummary(m,{annual:term==='final',primary:Number(classNo)<=5});
   if(!summary.complete||!Number.isFinite(summary.obtained)||!Number.isFinite(summary.full)){reviewRequired++;return 'Review marks'}
   available++;return String(summary.obtained)+' / '+String(summary.full);
  });
  return [String(st.nameEnglish??st.name??st.id),...cells];
 });
 return Object.freeze({historicalMarksInventory:true,previewOnly:true,publicationAllowed:false,writeAuthorized:false,rosterCount:students.length,subjectCount:subjects.length,recordCount:records.length,available,missing,reviewRequired,notApplicable,headers:['Student Name',...subjects.map(s=>s.name)],rows});
}
