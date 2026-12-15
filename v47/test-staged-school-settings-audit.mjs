import assert from 'node:assert/strict';
import {summarizeStagedSettings,decodeScopedDocument} from './diagnostics/staged-school-settings-audit.mjs';
const schoolId='12345',school={id:schoolId,active:false},row=(id,fields)=>({id,fields:{schoolId,...fields}});
const subjects=[row('computer',{class:'9',name:'Computer',active:true})],settings=[row('9_computer',{id:'9_computer',classId:'9',subjectId:'computer',active:true,components:[{key:'p',name:'Participation',fullMarks:4},{key:'q',name:'Practical/Project',fullMarks:36},{key:'t',name:'First Term Examination',fullMarks:10}]}),row('legacy',{classGroup:'9-10'})];
const members=[row('admin',{uid:'admin',role:'school_admin',active:true}),row('teacher',{uid:'teacher',role:'teacher',active:true})];
const assignments=[row('12345:teacher:9:computer',{uid:'teacher',classId:'9',subjectId:'computer',active:true})];
const args={schoolId,school,subjects,settings,members,assignments},r=summarizeStagedSettings(args);
assert.equal(r.schoolActive,false);assert.equal(r.matchedClassTermSubjects,4);assert.equal(r.reviewClassTermSubjects,0);assert.equal(r.otherOrLegacySettings,1);assert.equal(r.invalidAssignmentRecords,0);assert.equal(r.activationAuthorized,false);
assert.equal(r.matrix.length,40);assert.equal(JSON.stringify(r).includes('computer'),false);
assert.throws(()=>summarizeStagedSettings({...args,subjects:[row('x',{schoolId:'99999'})]}),/foreign/);
assert.equal(summarizeStagedSettings({...args,members:[members[0]]}).invalidAssignmentRecords,1);
assert.equal(summarizeStagedSettings({...args,settings:[row('bad',{...settings[0].fields})]}).settingsIdentityMismatches,1);
const prefix='projects/p/databases/(default)/documents/schools/12345/subjects/';
assert.deepEqual(decodeScopedDocument({name:prefix+'x',fields:{name:{stringValue:'गणित'},active:{booleanValue:true},n:{integerValue:'4'}}},prefix),{id:'x',fields:{name:'गणित',active:true,n:4}});
assert.throws(()=>decodeScopedDocument({name:prefix+'x/sub/y'},prefix),/path/);
console.log('PASS staged school aggregate audit: four terms, legacy settings, inactive registry, foreign records, assignments, masked REST decode, no identity output');

import {validateTargetCredential} from './diagnostics/staged-school-settings-audit.mjs';
const fixtureCredential={type:'service_account',project_id:'smss-exam-portal-v47',client_email:'fixture@example.invalid',private_key:'synthetic-only'};
assert.equal(validateTargetCredential(fixtureCredential),fixtureCredential);
assert.throws(()=>validateTargetCredential({...fixtureCredential,project_id:'exam-portal-smss-95016'}),/Unexpected target/);
assert.throws(()=>validateTargetCredential(null),/Unexpected target/);

import {summarizeLegacySettings} from './diagnostics/staged-school-settings-audit.mjs';
{
 const legacy=row('legacy-explicit',{classGroup:'9-10',className:'कक्षा ९',subject:'Computer',term:'First',components:[{name:'Participation',fullMarks:4},{name:'Practical/Project',fullMarks:36},{name:'First Term Examination',fullMarks:10}]});
 const result=summarizeLegacySettings({schoolId,subjects,settings:[legacy,{...legacy,id:'legacy-missing-term',fields:{...legacy.fields,term:undefined}},{...legacy,id:'legacy-conflict',fields:{...legacy.fields,examId:'final'}},{...legacy,id:'legacy-wrong',fields:{...legacy.fields,className:'8'}}]});
 assert.equal(result.validatedPreviews,1);assert.equal(result.classification['Exact mapping preview only'],1);assert.equal(result.classification['Explicit term review required'],2);assert.equal(result.classification['Class-specific identity conflict'],1);
 assert.equal(result.writeAuthorized,false);assert.equal(JSON.stringify(result).includes('Computer'),false);
 const inactive=summarizeStagedSettings({...args,members:[members[0],{...members[1],fields:{...members[1].fields,active:false}}]});
 assert.equal(inactive.assignmentReviewReasons['Teacher membership inactive'],1);
}

{
 const malformed=[
  row('odd-class',{classGroup:'constructor',subject:'Computer',components:[]}),
  row('odd-term',{classGroup:'9-10',className:'9',subject:'Computer',term:'constructor',components:[]}),
  row('odd-object',{classGroup:{toString:1},className:{toString:1},subject:'Computer',components:[]})
 ];
 const safe=summarizeLegacySettings({schoolId,subjects,settings:malformed});
 assert.equal(safe.records,3);assert.equal(safe.validatedPreviews,0);
 assert.equal(safe.classification['Unrecognized legacy structure'],2);
 assert.equal(safe.classification['Explicit term review required'],1);
}

import {summarizeLegacySubjectCandidates} from './diagnostics/staged-school-settings-audit.mjs';
{
 const primarySubjects=[row('math',{class:'1',name:'Mathematics',active:true})];
 const primary=row('old',{classGroup:'1-3',className:'1',subject:'गणित',components:[{name:'No. of Learning Achievement',fullMarks:3},{name:'Full Marks',fullMarks:12},{name:'Obtained Learning Achievement',fullMarks:12}]});
 const r=summarizeLegacySubjectCandidates({schoolId,subjects:primarySubjects,settings:[primary]});
 assert.equal(r.classification['Unique existing alias candidate'],1);
 assert.equal(r.componentShapeValid,1);assert.equal(r.termAssigned,false);assert.equal(r.writeAuthorized,false);
 const ambiguous=summarizeLegacySubjectCandidates({schoolId,subjects:[...primarySubjects,row('math2',{class:'1',name:'Math',active:true})],settings:[primary]});
 assert.equal(ambiguous.classification['Ambiguous within class'],1);assert.equal(ambiguous.componentShapeValid,0);
 const wrong=summarizeStagedSettings({...args,assignments:[row('12345:teacher:8:computer',{uid:'teacher',classId:'8',subjectId:'computer',active:true})]});
 assert.equal(wrong.assignmentReviewReasons['Subject registered to different class'],1);
 const missing=summarizeStagedSettings({...args,assignments:[row('12345:teacher:9:unknown',{uid:'teacher',classId:'9',subjectId:'unknown',active:true})]});
 assert.equal(missing.assignmentReviewReasons['Missing subject ID'],1);
}

import {buildLocalReviewWorkbooks} from './diagnostics/staged-school-settings-audit.mjs';
{
 const legacy=row('old-settings',{classGroup:'9-10',className:'9',subject:'Computer',components:[{name:'Participation',fullMarks:4},{name:'Practical/Project',fullMarks:36},{name:'First Term Examination',fullMarks:10}]});
 const legacy2={...legacy,id:'old-settings-two'};
 const missingAssignment=row('12345:teacher:9:missing',{uid:'teacher',classId:'9',subjectId:'missing',subjectName:'Computer',active:false});
 const input={...args,settings:[legacy,legacy2],assignments:[missingAssignment]};
 const result=summarizeStagedSettings(input);
 assert.equal(result.legacySubjectCandidates.componentShapeValid,2);
 assert.equal(result.legacySubjectCandidates.distinctValidatedTargetSubjects,1);
 assert.equal(result.legacySubjectCandidates.conflictingTargetSubjects,1);
 const files=buildLocalReviewWorkbooks(input);
 assert.equal(files.settingsRows,2);assert.equal(files.assignmentRows,1);assert.equal(files.writeAuthorized,false);
 const settingXML=new TextDecoder().decode(await files.settingsBlob.arrayBuffer());
 const assignmentXML=new TextDecoder().decode(await files.assignmentBlob.arrayBuffer());
 assert.match(settingXML,/Conflicting legacy records/);assert.match(settingXML,/Approved term \(operator review only\)/);
 assert.match(assignmentXML,/Missing subject ID/);assert.match(assignmentXML,/Computer/);
 assert.throws(()=>buildLocalReviewWorkbooks({...input,settings:[{...legacy,fields:{...legacy.fields,schoolId:'99999'}}]}),/foreign/);
}

import {summarizeTermCompatibility} from './diagnostics/staged-school-settings-audit.mjs';
{
 const termSubject=row('c9',{class:'9',name:'Computer',active:true});
 const termSettings=row('oldc9',{classGroup:'9-10',className:'9',subject:'Computer',components:[{name:'Participation',fullMarks:4},{name:'Practical/Project',fullMarks:36},{name:'First Term Examination',fullMarks:10}]});
 const input={schoolId,subjects:[termSubject],settings:[termSettings]};
 const report=summarizeTermCompatibility(input);
 assert.equal(report.distinctSingleSourceSubjects,1);
 assert.equal(report.byTerm['1st']['Common settings valid']??report.byTerm['1st']['Schema compatible'],1);
 assert.equal(report.byTerm['2nd']['Common settings valid']??report.byTerm['2nd']['Schema compatible'],1);
 assert.equal(report.byTerm.final['Configured settings valid'],1);
 assert.equal(report.termAssigned,false);assert.equal(report.writeAuthorized,false);
 const conflicting=summarizeTermCompatibility({...input,settings:[termSettings,{...termSettings,id:'oldc9b'}]});
 assert.equal(conflicting.conflictingTargets,1);assert.equal(conflicting.distinctSingleSourceSubjects,0);
 const annual={...termSettings,fields:{...termSettings.fields,components:[...termSettings.fields.components,{name:'TH (Theory)',fullMarks:50}]}};
 const ar=summarizeTermCompatibility({...input,settings:[annual]});
 assert.equal(ar.byTerm.final['Schema compatible'],1);assert.equal(ar.byTerm['1st']['Configured settings valid'],1);
 const primarySubject=row('p1',{class:'1',name:'Mathematics',active:true});
 const primarySetting=row('p1old',{classGroup:'1-3',className:'1',subject:'गणित',components:[{name:'No. of Learning Achievement',fullMarks:3},{name:'Full Marks',fullMarks:12},{name:'Obtained Learning Achievement',fullMarks:12}]});
 const pr=summarizeTermCompatibility({schoolId,subjects:[primarySubject],settings:[primarySetting]});
 assert.equal(pr.byTerm.final['Schema compatible'],1);
 assert.equal(pr.byTerm['1st']['Schema compatible'],1);
 const bad={...termSettings,fields:{...termSettings.fields,components:[{name:'Participation',fullMarks:5},{name:'Practical/Project',fullMarks:36},{name:'First Term Examination',fullMarks:10}]}};
 const custom=summarizeTermCompatibility({...input,settings:[bad]});assert.equal(custom.noCompatibleTerm,0);assert.equal(custom.byTerm['1st']['Configured settings valid'],1);
}

{
 const primarySubject=row('p1',{class:'1',name:'Mathematics',active:true});
 const custom=row('p1custom',{classGroup:'1-3',className:'1',subject:'Math',components:[{name:'Assessment',fullMarks:137.5},{name:'Project',fullMarks:62.5}]});
 const report=summarizeTermCompatibility({schoolId,subjects:[primarySubject],settings:[custom]});
 assert.equal(report.distinctSingleSourceSubjects,1);assert.equal(report.byTerm.final['Configured settings valid'],1);
}

import {summarizeRegisteredSubjectCoverage} from './diagnostics/staged-school-settings-audit.mjs';
{
 const customSubjects=[row('math9',{class:'9',name:'Mathematics',active:true}),row('math10',{class:'10',name:'Mathematics',active:true}),row('music9',{class:'9',name:'Music',active:true}),row('art9',{class:'9',name:'Art',active:true})];
 const group=row('group',{classGroup:'9-10',subject:'Mathematics',components:[{name:'Assessment',fullMarks:137.5}]});
 const single=row('single',{classGroup:'9-10',className:'9',subject:'Mathematics',components:[{name:'Assessment',fullMarks:50}]});
 const r=summarizeRegisteredSubjectCoverage({schoolId,subjects:customSubjects,settings:[group,single]});
 assert.equal(r.classification['Overlapping source records'],1);
 assert.equal(r.classification['Group source review required'],1);
 assert.equal(r.classification['No candidate source'],2);
 assert.equal(r.termAssigned,false);assert.equal(r.writeAuthorized,false);
 const missing=(id,label)=>row('12345:teacher:9:'+id,{uid:'teacher',classId:'9',subjectId:id,subjectName:label,active:false});
 const input={...args,subjects:customSubjects,settings:[group,single],assignments:[missing('m1','Music'),missing('m2','Unknown subject'),missing('m3','')]};
 const result=summarizeStagedSettings(input);
 assert.equal(result.orphanAssignmentReview['Unique label candidate'],1);
 assert.equal(result.orphanAssignmentReview['No matching class subject'],1);
 assert.equal(result.orphanAssignmentReview['No stored subject label'],1);
 const files=buildLocalReviewWorkbooks(input);assert.equal(files.assignmentRows,3);
 assert.match(new TextDecoder().decode(await files.assignmentBlob.arrayBuffer()),/No matching class subject/);
}

{
 const a=row('math6',{class:'6',name:'Mathematics',active:true});
 const b=row('math7',{class:'7',name:'Mathematics',active:true});
 const group=row('group',{classGroup:'6-8',subject:'Math',components:[{name:'Assessment',fullMarks:137.5},{name:'Project',fullMarks:62.5}]});
 const same=row('same',{...group.fields,className:'6',subject:'Mathematics'});
 const other=row('other',{...group.fields,className:'7',components:[{name:'Assessment',fullMarks:100},{name:'Project',fullMarks:100}]});
 const input={...args,subjects:[a,b],settings:[group,same,other],assignments:[]};
 const r=summarizeRegisteredSubjectCoverage(input);
 assert.equal(r.classification['Overlapping source records'],2);
 assert.equal(r.overlapClassification['Identical validated components'],1);
 assert.equal(r.overlapClassification['Different configured components'],1);
 assert.equal(r.writeAuthorized,false);assert.equal(r.termAssigned,false);
 const files=buildLocalReviewWorkbooks(input);
 assert.equal(files.coverageRows,4);
 const content=new TextDecoder().decode(await files.coverageBlob.arrayBuffer());
 assert.match(content,/Identical validated components/);assert.match(content,/Different configured components/);assert.match(content,/137.5/);
 const swapped={...same,fields:{...same.fields,components:[...same.fields.components].reverse()}};
 assert.equal(summarizeRegisteredSubjectCoverage({...input,settings:[group,swapped,other]}).overlapClassification['Different configured components'],2);
}
console.log('PASS duplicate sources: ordered labels and configured maxima, equal totals with different parts, private review workbook');

{
 const a=row('p1',{class:'1',name:'Mathematics',active:true});
 const make=(id,count,full,obtained,scope={})=>row(id,{classGroup:'1-3',subject:'Math',...scope,components:[{name:'No. of Learning Achievement',fullMarks:count},{name:'Full Marks',fullMarks:full},{name:'Obtained Learning Achievement',fullMarks:obtained}]});
 const input={...args,subjects:[a],settings:[make('group',0,0,0),make('class',3,12,12,{className:'1'})],assignments:[]};
 const r=summarizeRegisteredSubjectCoverage(input);
 assert.equal(r.overlapClassification['Invalid or unverified source components'],1);
 assert.equal(r.unresolvedSourceIssues['Zero achievement placeholder (not an entry setting)'],1);
 const bad=summarizeRegisteredSubjectCoverage({...input,settings:[make('group',3,11,11),input.settings[1]]});
 assert.equal(bad.unresolvedSourceIssues['Primary count and maximum mismatch'],1);
 const file=buildLocalReviewWorkbooks(input);
 assert.match(new TextDecoder().decode(await file.coverageBlob.arrayBuffer()),/Zero achievement placeholder/);
}

{
 const duty=row('12345:teacher:9:attendance',{uid:'teacher',classId:'9',subjectId:'attendance',active:true});
 const r=summarizeStagedSettings({...args,assignments:[duty]});
 assert.equal(r.invalidAssignmentRecords,0);assert.equal(r.assignmentReviewReasons['Structurally valid attendance duty'],1);assert.deepEqual(r.orphanAssignmentReview,{});
 assert.equal(buildLocalReviewWorkbooks({...args,assignments:[duty]}).assignmentRows,0);
 const inactive={...args,members:[members[0],{...members[1],fields:{...members[1].fields,active:false}}],assignments:[duty]};
 assert.equal(summarizeStagedSettings(inactive).invalidAssignmentRecords,1);
}

import {summarizeMigratedReportCoverage} from './diagnostics/staged-school-settings-audit.mjs';
import {iemisEntrySchema,iemisEntryValues} from './iemis-entry.js';
{
 const classNo='1',term='1st',examId='historical1';
 const students=[row('s1',{class:classNo,active:true,name:'Private Student'})];
 const subjects=[row('english',{class:classNo,active:true,name:'English',creditHour:4})];
 const exams=[row(examId,{class:classNo,term,termKey:'first',academicYear:'2083',active:true})];
 const marks=[row('m1',{...iemisEntryValues(iemisEntrySchema(classNo,'first','English'),{values:{count:'10',obtained:'35'},isAbsent:false,incompatible:false}),class:classNo,term,termKey:'first',academicYear:'2083',examId,studentId:'s1',subjectId:'english',subject:'English'})];
 const args={schoolId,school:{id:schoolId,active:true},students,subjects,exams,marks};
 const report=await summarizeMigratedReportCoverage(args);assert.equal(report.rows.length,9);assert.equal(report.rows[0].completePreviews,1);assert.equal(report.rows[0].missingFullGridPairs,0);assert.equal(report.liveIemisCompared,false);assert.equal(JSON.stringify(report).includes('Private Student'),false);
 const partial=await summarizeMigratedReportCoverage({...args,marks:[]});assert.equal(partial.rows[0].completePreviews,0);assert.equal(partial.rows[0].missingFullGridPairs,1);
 const duplicate=await summarizeMigratedReportCoverage({...args,marks:[...marks,{...marks[0],id:'m2'}]});assert.equal(duplicate.rows[0].duplicatePairs,1);assert.equal(duplicate.rows[0].blockedExams,1);
 await assert.rejects(summarizeMigratedReportCoverage({...args,marks:[row('x',{schoolId:'99999'})]}),/foreign/);
 console.log('PASS actual-schema report coverage aggregate: complete, missing, duplicate, no student identity output or publication approval');
}

// Aggregate report coverage does not depend on private student names.
{
 const sid='12345',classNo='1',term='1st',examId='historical2';
 const students=[row('anonymous1',{class:classNo,active:true,name:'Diagnostic student 1'})];
 const subjects=[row('math',{class:classNo,active:true,name:'Mathematics',creditHour:4})];
 const exams=[row(examId,{class:classNo,term,termKey:'first',academicYear:'2083',active:true})];
 const marks=[row('m1',{...iemisEntryValues(iemisEntrySchema(classNo,'first','Mathematics'),{values:{count:'10',obtained:'35'},isAbsent:false,incompatible:false}),class:classNo,term,termKey:'first',academicYear:'2083',examId,studentId:'anonymous1',subjectId:'math',subject:'Mathematics'})];
 const r=await summarizeMigratedReportCoverage({schoolId:sid,school:{id:sid,active:true},students,subjects,exams,marks});
 assert.equal(r.rows[0].completePreviews,1);assert.equal(JSON.stringify(r).includes('Diagnostic student'),false);
}

import {readMigratedReportCoverage} from './diagnostics/staged-school-settings-audit.mjs';
// Test the same read-mode orchestration as the real CLI, not just its calculator.
{
 const registryRow={fields:{id:schoolId,active:true},updateTime:'fixture-time'};
 const collections={students:[row('s1',{class:'1',active:true})],exams:[],marks:[],subjects:[row('english',{class:'1',name:'English',active:true,creditHour:4})]};
 const calls=[];
 const list=async(name,fields,cap)=>{calls.push({name,fields,cap});return collections[name]};
 const args={schoolId,before:registryRow,registry:async()=>registryRow,list};
 const result=await readMigratedReportCoverage(args);
 assert.equal(result.schoolId,schoolId);assert.equal(result.rows.length,9);assert.equal(result.rows[0].students,1);
 assert.deepEqual(calls.map(x=>x.name),['students','exams','marks','subjects']);
 assert.deepEqual(calls[0].fields,['schoolId','class','active']);
 await assert.rejects(readMigratedReportCoverage({...args,registry:async()=>({...registryRow,updateTime:'changed'})}),/Registry changed/);
 await assert.rejects(readMigratedReportCoverage({...args,schoolId:'99999'}),/Active school/);
 console.log('PASS real CLI report read-mode scope, masked roster, inventory sequence and registry recheck');
}

import {summarizeClassSectionCoverage} from './diagnostics/staged-school-settings-audit.mjs';
{
 const input={schoolId,school:{id:schoolId,active:true},students:[row('a',{class:'5',section:'A'}),row('b',{class:'5',section:'A',active:true}),row('c',{class:'5',section:'B',active:false}),row('d',{class:'6',section:'B'})]};
 const r=summarizeClassSectionCoverage(input);assert.equal(r.students,3);assert.equal(r.activeStudents,2);assert.equal(r.allActiveStudentsHaveOneExplicitSection,true);assert.deepEqual(r.sectionSizes,[2]);assert.equal(r.activationAuthorized,false);
 const b=summarizeClassSectionCoverage({...input,students:[...input.students,row('e',{class:'5',section:'B'})]});assert.equal(b.distinctRecordedSections,2);assert.equal(b.allActiveStudentsHaveOneExplicitSection,false);
 const c=summarizeClassSectionCoverage({...input,students:[...input.students,row('e',{class:'5',section:''})]});assert.equal(c.unknownSection,1);assert.equal(c.allActiveStudentsHaveOneExplicitSection,false);
 assert.throws(()=>summarizeClassSectionCoverage({...input,students:[row('e',{schoolId:'99999'})]}),/foreign/);
 console.log('PASS Class 5 section coverage: missing, single, multiple, inactive and foreign school; no automatic permission expansion');
}

import {readRosterManifestAudit} from './diagnostics/staged-school-settings-audit.mjs';
{
 const registryRow={fields:{id:schoolId,active:true},updateTime:'fixture-time'};
 const students=[row('private-id-1',{class:'9'}),row('private-id-2',{class:'9',active:true}),row('private-id-3',{class:'5',active:false})];
 const calls=[];
 const args={schoolId,before:registryRow,registry:async()=>registryRow,list:async(name,fields,cap)=>{
  calls.push({name,fields,cap});return calls.length===1?students:[...students].reverse();
 }};
 const report=await readRosterManifestAudit(args);
 assert.equal(report.totalActive,2);assert.equal(report.totalInactiveOrInvalid,1);
 assert.equal(report.byClass.find(r=>r.classId==='9').candidateWithinBounds,true);
 assert.equal(report.byClass.find(r=>r.classId==='5').candidateWithinBounds,false);
 assert.equal(report.byClass.length,15);assert.equal(report.writeAuthorized,false);
 assert.equal(report.consistentSnapshot,false);assert.equal(report.manifestActivated,false);
 assert.equal(JSON.stringify(report).includes('private-id-'),false);
 assert.deepEqual(calls,[{name:'students',fields:['schoolId','class','active'],cap:2000},{name:'students',fields:['schoolId','class','active'],cap:2000}]);
 let n=0;await assert.rejects(readRosterManifestAudit({...args,list:async()=>++n===1?students:students.slice(1)}),/Roster changed/);
 await assert.rejects(readRosterManifestAudit({...args,list:async()=>[students[0],students[0]]}),/foreign/);
 await assert.rejects(readRosterManifestAudit({...args,list:async()=>[row('x',{class:'9',schoolId:'99999'})]}),/foreign/);
 await assert.rejects(readRosterManifestAudit({...args,registry:async()=>({...registryRow,updateTime:'changed'})}),/Registry changed/);
 const large=Array.from({length:1500},(_,i)=>row('s'+String(i).padStart(4,'0'),{class:'9',active:true}));
 assert.equal((await readRosterManifestAudit({...args,list:async()=>large})).byClass.find(r=>r.classId==='9').candidateWithinBounds,true);
 assert.equal((await readRosterManifestAudit({...args,list:async()=>[...large,row('extra',{class:'9',active:true})]})).byClass.find(r=>r.classId==='9').candidateWithinBounds,false);
 console.log('PASS compact roster audit: stable masked inventory, no IDs in output, changed/foreign/duplicate rows refused, 1500 boundary, no activation');
}

import {buildDisplayRosterCandidate,materializeDisplayRoster} from './display-roster-candidate.mjs';
import {readDisplayRosterAudit} from './diagnostics/staged-school-settings-audit.mjs';
{
 const classId='9',privateName='Synthetic Private Name',students=[{id:'s2',schoolId,class:classId,name:privateName,phone:'private-phone',active:true},{id:'s1',schoolId,class:classId,nameEnglish:' English Name ',name:'Other Name'}];
 const candidate=buildDisplayRosterCandidate({schoolId,classId,students});
 assert.deepEqual(candidate.ids,['s1','s2']);
 assert.deepEqual(candidate.names,{s1:'English Name',s2:privateName});
 assert.equal(JSON.stringify(candidate).includes('private-phone'),false);
 const args={schoolId,classId,manifest:candidate,expectedIds:['s2','s1'],expectedVersion:1};
 const roster=materializeDisplayRoster(args);
 assert.equal(roster.students[1].name,privateName);
 assert.equal(roster.count,2);
 assert.throws(()=>materializeDisplayRoster({...args,expectedVersion:2}),/Invalid/);
 assert.throws(()=>materializeDisplayRoster({...args,manifest:{...candidate,names:{s1:'English Name',ghost:'Ghost'}}}),/identity/);
 assert.throws(()=>buildDisplayRosterCandidate({schoolId,classId,students:[...students,students[0]]}),/Invalid/);
 assert.throws(()=>buildDisplayRosterCandidate({schoolId,classId,students:[{id:'s3',schoolId,class:classId}]}),/verified names/);
 const max=Array.from({length:1500},(_,i)=>({id:'s'+String(i).padStart(4,'0'),schoolId,class:classId,name:'Synthetic Student '+i}));
 assert.equal(buildDisplayRosterCandidate({schoolId,classId,students:max}).ids.length,1500);
 assert.throws(()=>buildDisplayRosterCandidate({schoolId,classId,students:max.map(s=>({...s,name:'क'.repeat(500)}))}),/size bound/);
 const registryRow={fields:{id:schoolId,active:true},updateTime:'fixture-time'};
 const rows=students.map(({id,...fields})=>({id,fields}));
 const auditArgs={schoolId,before:registryRow,registry:async()=>registryRow,list:async()=>rows};
 const report=await readDisplayRosterAudit(auditArgs);
 assert.equal(report.byClass.find(r=>r.classId===classId).candidateWithinBounds,true);
 assert.equal(report.manifestActivated,false);assert.equal(report.consistentSnapshot,false);
 assert.equal(JSON.stringify(report).includes(privateName),false);
 assert.equal(JSON.stringify(report).includes('private-phone'),false);
 let reorderedRead=0;
 const reordered=await readDisplayRosterAudit({...auditArgs,list:async()=>++reorderedRead===1?rows:[...rows].reverse().map(r=>({...r,fields:Object.fromEntries(Object.entries(r.fields).reverse())}))});
 assert.deepEqual(reordered,report,'REST map key order must not imply enrollment/name changes');
 let n=0;await assert.rejects(readDisplayRosterAudit({...auditArgs,list:async()=>++n===1?rows:rows.map(r=>({...r,fields:{...r.fields,nameEnglish:'Changed'}}))}),/Display roster changed/);
 console.log('PASS minimal display roster candidate: exact display names, tenant identity, version and size checks, private fields omitted, name-change audit, no activation');
}

import {prepareNamedRosterBootstrap,bootstrapNamedRostersInEmulator} from './named-roster-bootstrap.mjs';
{
 const pupil={id:'pupil1',fields:{schoolId,class:'9',name:'Synthetic Student',active:true,rollNo:''}};
 const plan=prepareNamedRosterBootstrap({schoolId,students:[pupil]});
 assert.equal(plan.length,15);
 assert.deepEqual(plan.find(x=>x.classId==='9').names,{pupil1:'Synthetic Student'});
 assert.deepEqual(plan.find(x=>x.classId==='ECD').ids,[]);
 assert.deepEqual(plan.find(x=>x.classId==='12').names,{});
 assert.throws(()=>prepareNamedRosterBootstrap({schoolId,students:[pupil,pupil]}),/duplicate/);
 assert.throws(()=>prepareNamedRosterBootstrap({schoolId,students:[{...pupil,fields:{...pupil.fields,active:false}}]}),/inactive/);
 assert.throws(()=>prepareNamedRosterBootstrap({schoolId,students:[{...pupil,fields:{...pupil.fields,nameEnglish:'Alternate'}}]}),/reconciliation/);
 assert.throws(()=>prepareNamedRosterBootstrap({schoolId,students:[{...pupil,fields:{...pupil.fields,rollNo:3}}]}),/reconciliation/);
 await assert.rejects(bootstrapNamedRostersInEmulator({schoolId,projectId:'smss-exam-portal-v47',emulatorHost:'127.0.0.1:8081',firestore:{runTransaction:()=>{throw Error('Must never execute')}}}),/isolated emulator/);
 console.log('PASS named roster bootstrap plan: all 15 classes, empty classes, strict schema and enrollment, production execution refused');
}

import {readNamedBootstrapEligibility} from './diagnostics/staged-school-settings-audit.mjs';
{
 const before={fields:{id:schoolId,active:true},updateTime:'fixture'};
 const records=[row('private-id-1',{class:'9',name:'Private Name',active:true}),row('private-id-2',{class:'9',name:'Other Name',nameEnglish:'Other Name',active:true}),row('private-id-3',{class:'1',name:'Inactive Name',active:false})];
 const args={schoolId,before,registry:async()=>before,list:async(name,fields)=>{if(name==='students'){assert.equal(fields,null);return records}return []}};
 const result=await readNamedBootstrapEligibility(args);
 assert.equal(result.students,3);assert.equal(result.compatible,1);assert.equal(result.reconciliationRequired,2);
 assert.equal(result.wholeInventoryCompatible,false);assert.equal(result.registryMode,'legacy');assert.equal(result.existingManifestCount,0);
 assert.equal(result.writeAuthorized,false);assert.equal(result.manifestActivated,false);
 assert.doesNotMatch(JSON.stringify(result),/Private Name|Other Name|private-id/);
 const good=await readNamedBootstrapEligibility({...args,list:async name=>name==='students'?[records[0]]:[row('9',{classId:'9'})]});
 assert.equal(good.wholeInventoryCompatible,true);assert.equal(good.existingManifestCount,1);
 await assert.rejects(readNamedBootstrapEligibility({...args,registry:async()=>({...before,updateTime:'changed'})}),/Registry changed/);
 console.log('PASS named bootstrap eligibility: exact schema, aggregate-only, existing manifest count, registry stability, no activation');
}

{
 const {readFileSync}=await import('node:fs');
 const indexes=JSON.parse(readFileSync(new URL('./firestore.indexes.json',import.meta.url),'utf8'));
 for(const fieldPath of ['ids','names']){
  const match=indexes.fieldOverrides.filter(x=>x.collectionGroup==='class_roster_manifests'&&x.fieldPath===fieldPath);
  assert.equal(match.length,1);assert.deepEqual(match[0].indexes,[]);
  assert.equal(indexes.indexes.some(x=>x.collectionGroup==='class_roster_manifests'&&x.fields.some(f=>f.fieldPath===fieldPath||f.fieldPath.startsWith(fieldPath+'.'))),false);
 }
 console.log('PASS named roster index exemptions: direct document reads only, no student-name/ID array field indexes configured');
}

{
 const {readPrimaryEvidenceAudit}=await import('./diagnostics/staged-school-settings-audit.mjs');
 const before={fields:{id:schoolId,active:true},updateTime:'stable'};
 const students=[row('s1',{class:'1',active:true}),row('s4',{class:'4',active:true}),row('s9',{class:'9',active:true})];
 const obs={studentId:'s1',academicYear:'2083',className:'कक्षा १',subject:'synthetic-subject',unit:'synthetic-theme',topic:'synthetic-outcome',level:3,date:'2083-05-01',stage:'regular'};
 const ind={studentId:'s1',academicYear:'2083',className:'1',subject:'synthetic-subject',unit:'synthetic-theme',outcomeId:'cdc2076-g1-1',stage:'regular',date:'2083-05-01',indicators:[false,false,false,false]};
 const records={students,cdc_observations:[row('o1',obs),row('o2',{...obs,className:'2'}),row('o3',{...obs,academicYear:'2082'}),row('o4',{...obs,studentId:'missing'}),row('o5',{...obs,studentId:'s4',className:'4',level:5}),row('o6',{...obs,studentId:'s9'})],cdc_serofero_indicators:[row('i1',ind)]};
 const args={schoolId,before,list:async name=>records[name],registry:async()=>before};
 const result=await readPrimaryEvidenceAudit(args);
 assert.deepEqual(result.observations,{total:6,current:1,historical:1,otherYear:1,missingYear:0,unmatchedStudent:1,outsideActiveClass:1,reviewRequired:1});
 assert.equal(result.indicators.current,1);assert.equal(result.byClass[0].studentsWithCurrentEvidence,1);assert.equal(result.byClass[3].activeStudents,1);
 assert.equal(result.officialAssessmentApproved,false);assert.equal(result.writeAuthorized,false);assert.equal(result.sourceV46Compared,false);
 assert.doesNotMatch(JSON.stringify(result),/synthetic-|studentId|s1|o1|i1/);
 await assert.rejects(readPrimaryEvidenceAudit({...args,registry:async()=>({...before,updateTime:'changed'})}),/Registry changed/);
 await assert.rejects(readPrimaryEvidenceAudit({...args,list:async name=>name==='cdc_observations'?[row('foreign',{...obs,schoolId:'99999'})]:records[name]}),/foreign/);
 console.log('PASS primary evidence inventory reuses Portfolio validators, counts historical and invalid records without exposing identities or assigning grades');
}
