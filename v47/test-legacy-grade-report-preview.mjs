import assert from 'node:assert/strict';
import {prepareLegacyGradeReport,legacyGradePreviewExcel} from './legacy-grade-report-preview.mjs';
import {iemisEntrySchema,iemisEntryValues} from './iemis-entry.js';
const schoolId='300160003',classNo='1',term='1st',school={nameEnglish:'Test & <School>',addressEnglish:'Kathmandu'};
const students=[{id:'s1',schoolId,class:classNo,active:true,nameEnglish:'Alpha'},{id:'s2',schoolId,class:classNo,active:true,nameEnglish:'Beta'}];
const subjects=[{id:'english',schoolId,class:classNo,active:true,name:'English',creditHour:4},{id:'nepali',schoolId,class:classNo,active:true,name:'Nepali',creditHour:5}];
const records=students.flatMap(s=>subjects.map(sub=>({...iemisEntryValues(iemisEntrySchema(classNo,'first',sub.name),{values:{count:'10',obtained:'35'},isAbsent:false,incompatible:false}),schoolId,class:classNo,term,examId:term,studentId:s.id,subjectId:sub.id,subject:sub.name})));
const args={schoolId,school,classNo,term,students,subjects,records},r=prepareLegacyGradeReport(args);
assert.equal(r.rosterCount,2);assert.equal(r.previewOnly,true);
assert.equal(r.publicationAllowed,false);assert.equal(r.writeAuthorized,false);
assert.equal(r.summary.complete,true);assert.match(r.ledger.head,/Final GPA/);assert.match(r.ledger.body,/<td>3\.60<\/td><\/tr>/);
assert.deepEqual(r.ledgers.grade,r.ledger,'Existing grade ledger must remain unchanged');
assert.equal(typeof Object.getOwnPropertyDescriptor(r.ledgers,'number').get,'function','Number table must be lazy');
assert.equal(typeof Object.getOwnPropertyDescriptor(r.ledgers,'entry').get,'function','Entry table must be lazy');
assert.strictEqual(r.ledgers.number,r.ledgers.number,'Number table must be cached after rendering');
assert.strictEqual(r.ledgers.entry,r.ledgers.entry,'Entry table must be cached after rendering');
assert.match(r.ledgers.number.head,/School Name/);
assert.match(r.ledgers.entry.head,/IsAbsent/);
assert.match(r.ledgers.entry.body,/Alpha/);
assert.match(r.ledgers.number.body,/Alpha/);
for(const mode of ['number','entry']){
 const bytes=new Uint8Array(await legacyGradePreviewExcel(r,mode).arrayBuffer());
 assert.deepEqual([...bytes.slice(0,2)],[80,75],'Real XLSX ZIP header required: '+mode);
 assert.match(new TextDecoder().decode(bytes),/NOT FOR OFFICIAL USE/,'Excel warning missing: '+mode);
}
assert.throws(()=>legacyGradePreviewExcel(r,'publish'),/mode/);
const legacyStudent={...students[0]};delete legacyStudent.active;
const legacyReport=prepareLegacyGradeReport({...args,students:[legacyStudent,students[1]]});
assert.equal(legacyReport.rosterCount,2,'Legacy V46 students with missing active field remain enrolled');
assert.equal(legacyReport.printFor('s1').ready,true);
assert.throws(()=>prepareLegacyGradeReport({...args,students:[{...students[0],active:false},students[1]]}),/inactive/);
assert.throws(()=>prepareLegacyGradeReport({...args,students:[{...students[0],active:'true'},students[1]]}),/inactive/);
const sheet=r.printFor('s1');assert.equal(sheet.ready,true);assert.match(sheet.html,/background-repeat:repeat/);assert.match(sheet.html,/Test &amp; &lt;School&gt;/);assert.match(sheet.html,/NOT VALID FOR OFFICIAL USE/);
const bytes=new Uint8Array(await legacyGradePreviewExcel(r).arrayBuffer());assert.deepEqual([...bytes.slice(0,2)],[80,75]);assert.match(new TextDecoder().decode(bytes),/NOT FOR OFFICIAL USE/);
for(const [input,pattern] of [
 [{...args,records:records.slice(1)},/Complete/],
 [{...args,records:[records[0],records[0],records[2],records[3]]},/Duplicate/],
 [{...args,records:records.map((v,i)=>i? v:{...v,scores:undefined,theory:35})},/Raw marks/],
 [{...args,records:records.map((v,i)=>i? v:{...v,schoolId:'999999999'})},/outside/],
 [{...args,students:[students[0],{...students[1],schoolId:'999999999'}]},/Foreign/],
 [{...args,subjects:[subjects[0],{...subjects[1],active:false}]},/subject/],
 [{...args,term:'weekly'},/V46 IEMIS/],
 [{...args,classNo:'11'},/V46 IEMIS/]
])assert.throws(()=>prepareLegacyGradeReport(input),pattern);
assert.throws(()=>legacyGradePreviewExcel({}),/read-only/);
console.log('PASS V47 V46-compatible Grade Ledger and watermarked Grade Sheet preview, Excel, no partial/foreign/raw marks');

import {prepareCommittedIemisReport} from './committed-iemis-report-preview.mjs';
for(const klass of ['6','7','8','9','10'])for(const exam of ['1st','2nd','final']){
 const roster=students.map(s=>({...s,class:klass}));
 const catalog=[{id:'computer',schoolId,class:klass,active:true,name:'Computer Science',creditHour:4},{id:'math',schoolId,class:klass,active:true,name:'Mathematics',creditHour:5}];
 const iemisTerm=exam==='final'?'annual':exam==='1st'?'first':'second';
 const published=catalog.map(sub=>{
  const components=iemisEntrySchema(klass,iemisTerm,sub.name).map((c,i)=>({key:'field'+i,name:c.name,fullMarks:c.max}));
  const values=Object.fromEntries(components.map(c=>[c.key,c.fullMarks]));
  return {published:true,schoolId,classId:klass,subjectId:sub.id,examId:exam,publicationId:'pub_'+sub.id,digest:'a'.repeat(64),rosterCount:roster.length,components,entries:roster.map(s=>({studentId:s.id,isAbsent:false,values,totalObtained:Object.values(values).reduce((a,b)=>a+b,0)}))};
 });
 const input={schoolId,school,classNo:klass,term:exam,students:roster,subjects:catalog,publications:published};
 const report=prepareCommittedIemisReport(input);
 assert.equal(report.summary.complete,true);assert.equal(report.previewOnly,true);
 assert.equal(report.summary.rows[0].gpa,4);
 assert.match(report.ledger.body,/<td>4\.00<\/td><\/tr>/,'Grade Ledger must display the source GPA');
 const sheet=report.printFor('s1');assert.equal(sheet.ready,true);assert.match(sheet.html,/NOT VALID FOR OFFICIAL USE/);
 const creditForMath=exam==='final'?5:Number(klass)<=8?2.5:1.25;
 const creditForComputer=exam==='final'?4:2;
 const creditInSheet=(name,credit)=>sheet.html.includes('<td>'+name+'</td><td>'+credit+'</td>');
 const compactSheet=klass==='9'&&exam==='1st';
 assert.ok(creditInSheet('Mathematics',compactSheet?creditForMath.toFixed(2):creditForMath),'Print the selected term credit for mathematics');
 assert.ok(creditInSheet('Computer Science',compactSheet?creditForComputer.toFixed(2):creditForComputer),'Print the selected term credit for computer');
 assert.equal(catalog[1].creditHour,5);
 assert.ok(sheet.html.includes((klass==='9'&&exam==='1st'?'Grade Point Average = ':'GPA: ')+report.summary.rows[0].gpa.toFixed(2)));
 assert.ok(sheet.html.includes(exam==='final'?'@page{size:A4 portrait':'@page{size:A5 portrait'));
 if(exam!=='final'){
  const pair=combineTerminalGradeSheets(report.printFor,['s1','s2'],exam);
  assert.equal(pair.ready,true);assert.match(pair.html,/@page\{size:A4 landscape/);
  assert.equal((pair.html.match(/NOT VALID FOR OFFICIAL USE/g)||[]).length,2);
 }
 const alter=fn=>{const copy=structuredClone(input);fn(copy);return copy};
 for(const fn of [
  a=>a.publications.pop(),
  a=>a.publications[0].published=false,
  a=>a.publications[0].schoolId='999999999',
  a=>a.publications[0].components[0].fullMarks++,
  a=>a.publications[0].entries[0].totalObtained++,
  a=>a.publications[0].entries[0].isAbsent=true,
  a=>a.publications[0].entries[1].studentId='s1'
 ])assert.throws(()=>prepareCommittedIemisReport(alter(fn)));
}
assert.throws(()=>prepareCommittedIemisReport({classNo:'11',term:'1st'}),/Classes 1–10/);
console.log('PASS committed-to-IEMIS preview: Classes 6–10, first/second/final, Computer and Mathematics, complete scope and watermark');

for(const klass of ['1','2','3','4','5'])for(const exam of ['1st','2nd','final']){
 const roster=students.map(s=>({...s,class:klass}));
 const catalog=subjects.map(s=>({...s,class:klass}));
 const publications=catalog.map(sub=>({published:true,schoolId,classId:klass,subjectId:sub.id,examId:exam,
  publicationId:'pub_'+sub.id,digest:'b'.repeat(64),rosterCount:2,
  components:[{key:'achievementCount',name:'No. of Learning Achievement',fullMarks:10},
   {key:'achievementScore',name:'Obtained Learning Achievement',fullMarks:40}],
  entries:[{studentId:'s1',isAbsent:false,values:{achievementCount:5,achievementScore:18},totalObtained:23},
   {studentId:'s2',isAbsent:false,values:{achievementCount:10,achievementScore:35},totalObtained:45}]}));
 const input={schoolId,school,classNo:klass,term:exam,students:roster,subjects:catalog,publications};
 const report=prepareCommittedIemisReport(input);
 assert.equal(report.summary.complete,true);
 assert.equal(report.summary.rows[0].subjects[0].summary.full,20);
 assert.equal(report.summary.rows[0].subjects[0].summary.obtained,18,'Count is metadata, not earned marks');
 assert.equal(report.summary.rows[0].gpa,4);
 assert.ok(Math.abs(report.summary.rows[1].gpa-3.6)<1e-9);
 assert.equal(report.previewOnly,true);
 const sheet=report.printFor('s1').html;
 assert.match(sheet,/NOT VALID FOR OFFICIAL USE/);
 assert.ok(sheet.includes('<td>Nepali</td><td>'+(exam==='final'?5:2.5)+'</td>'));
 if(exam!=='final')assert.ok(sheet.includes('<td><b>TOTAL</b></td><td><b>4.50</b></td>'));
 assert.ok(sheet.includes('GRADE POINT AVERAGE (GPA): ')&&sheet.includes('One Credit Hour equals 26 hours'));
 for(const mutate of [
  a=>a.publications[0].components[1].fullMarks=39,
  a=>a.publications[0].components.push({key:'full',name:'Full Marks',fullMarks:40}),
  a=>{const r=a.publications[0].entries[0];r.values.achievementScore=21;r.totalObtained=26},
  a=>{const r=a.publications[0].entries[0];r.values.achievementCount=0;r.values.achievementScore=0;r.totalObtained=0},
  a=>{const r=a.publications[0].entries[0];r.values.achievementCount=5.5;r.totalObtained=23.5},
  a=>{const r=a.publications[0].entries[0];r.values.achievementScore=18.5;r.totalObtained=23.5},
  a=>a.publications[0].entries[0].totalObtained=18,
  a=>a.publications[0].entries[0].isAbsent=true,
  a=>a.publications[0].published=false
 ]){
  const copy=structuredClone(input);mutate(copy);
  assert.throws(()=>prepareCommittedIemisReport(copy));
 }
}
console.log('PASS committed primary learning achievement preview: Classes 1–5, three terms, derived full marks, GPA, watermark and invalid count/score rejection');

 // Unequal subject totals and credits: 2083 grade HTML and Excel summary
 // must use the exact same V46 weighting, not an unweighted mean.
 import {iemisLedger,iemisSummary,iemisGpa} from './iemis-ledger.js';
 for(const klass of ['6','9','10'])for(const exam of ['1st','2nd','final']){
  const roster=[{...students[0],class:klass}];
  const catalog=[{...subjects[0],id:'computer',name:'Computer Science',class:klass,creditHour:4},{...subjects[1],id:'math',name:'Mathematics',class:klass,creditHour:5}];
  const sourceTerm=exam==='final'?'annual':exam==='1st'?'first':'second';
  const records=catalog.map((sub,i)=>{
   const schema=iemisEntrySchema(klass,sourceTerm,sub.name);
   const values=Object.fromEntries(schema.map(c=>[c.key,i===0?c.max:c.max*.6]));
   return {...iemisEntryValues(schema,{values,isAbsent:false,incompatible:false}),schoolId,class:klass,term:exam,examId:exam,studentId:roster[0].id,subjectId:sub.id,subject:sub.name};
  });
  const result=prepareLegacyGradeReport({schoolId,school,classNo:klass,term:exam,students:roster,subjects:catalog,records});
  const annual=exam==='final';
  const expected=iemisLedger({mode:'grade',classNo:Number(klass),annual,academicYear:'2083',term:sourceTerm,subjects:catalog.map(s=>s.name),students:roster,records,examId:exam,schoolName:school.nameEnglish,schoolCode:schoolId,creditFor:name=>catalog.find(s=>s.name===name).creditHour});
  assert.deepEqual(result.ledger,expected);
  const expectedGpa=iemisGpa(records.map((r,i)=>{const summary=iemisSummary(r,{annual});return {summary,creditHour:catalog[i].creditHour*(!annual&&Number(klass)>=9?summary.inFull/100:1)}}),{annual,primary:!annual});
  assert.equal(result.summary.rows[0].gpa,expectedGpa);
  assert.match(result.ledger.body,new RegExp('<td>'+expectedGpa.toFixed(2)+'</td></tr>'));
  const sheet=result.printFor(roster[0].id);assert.equal(sheet.ready,true);
  assert.ok(sheet.html.includes((klass==='9'&&exam==='1st'?'Grade Point Average = ':'GPA: ')+expectedGpa.toFixed(2)),'Grade Sheet must use the identical credit-weighted V46 GPA');
  assert.match(sheet.html,/NOT VALID FOR OFFICIAL USE/);
 }
 console.log('PASS V46 2083 credit-weighted grade ledger and export GPA parity');

for(const classNo of ['6','7','8','9','10'])for(const term of ['1st','2nd','final']){
 const roster=students.map(s=>({...s,class:classNo}));
 const catalog=[{id:'computer',schoolId,class:classNo,active:true,name:'Computer Science',creditHour:4},{id:'math',schoolId,class:classNo,active:true,name:'Mathematics',creditHour:5}];
 const sourceTerm=term==='final'?'annual':term==='1st'?'first':'second';
 const publications=catalog.map(sub=>{
  const components=iemisEntrySchema(classNo,sourceTerm,sub.name).map((c,i)=>({key:'c'+i,name:c.name,fullMarks:c.max}));
  const values=Object.fromEntries(components.map(c=>[c.key,c.fullMarks]));
  return {published:true,schoolId,classId:classNo,subjectId:sub.id,examId:term,publicationId:'pub_'+sub.id,digest:'a'.repeat(64),rosterCount:2,components,entries:roster.map(s=>({studentId:s.id,isAbsent:false,values,totalObtained:Object.values(values).reduce((a,b)=>a+b,0)}))};
 });
 publications[0].entries[0]={studentId:'s1',isAbsent:true,values:null,totalObtained:0};
 const input={schoolId,school,classNo,term,students:roster,subjects:catalog,publications};
 const r=prepareCommittedIemisReport(input);
 assert.equal(r.summary.complete,true);assert.equal(r.summary.rows[0].subjects[0].summary.absent,true);assert.equal(r.summary.rows[0].gpa,null);assert.equal(r.summary.rows[1].gpa,4);
 assert.match(r.ledger.body,/>Abs<\/td>/);assert.match(r.ledgers.number.body,/>Abs<\/td>/);assert.match(r.ledgers.entry.body,/>Yes<\/td>/);
 {const a=r.printFor('s1');assert.equal(a.ready,true);assert.match(a.html,/>Abs</);assert.match(a.html,/Absent in one or more subjects/);}assert.equal(r.printFor('s2').ready,true);
 for(const mode of ['number','grade'])assert.match(new TextDecoder().decode(await legacyGradePreviewExcel(r,mode).arrayBuffer()),/>Abs</);
 for(const mutation of [x=>x.publications[0].entries[0].values={},x=>x.publications[0].entries[0].totalObtained=1,x=>x.publications[0].entries.pop()]){
  const bad=structuredClone(input);mutation(bad);assert.throws(()=>prepareCommittedIemisReport(bad));
 }
}
console.log('PASS 15 secondary class/term absence cases: Abs, no GPA, unaffected classmates, XLSX and malformed absence rejection');

for(const classNo of ['1','2','3','4','5'])for(const term of ['1st','2nd','final']){
 const roster=students.map(s=>({...s,class:classNo})),catalog=subjects.map(s=>({...s,class:classNo}));
 const sourceTerm=term==='final'?'annual':term==='1st'?'first':'second';
 const records=roster.flatMap(s=>catalog.map(sub=>{
  const absent=s.id==='s1'&&sub.id==='english';
  const values=absent?{count:'10',obtained:''}:{count:'10',obtained:'36'};
  return {...iemisEntryValues(iemisEntrySchema(classNo,sourceTerm,sub.name),{values,isAbsent:absent,incompatible:false}),schoolId,class:classNo,term,examId:term,studentId:s.id,subjectId:sub.id,subject:sub.name};
 }));
 const input={schoolId,school,classNo,term,students:roster,subjects:catalog,records};
 const report=prepareLegacyGradeReport(input);
 assert.equal(report.summary.complete,true);assert.equal(report.summary.rows[0].subjects[0].summary.absent,true);
 assert.equal(report.summary.rows[0].gpa,null);assert.equal(report.summary.rows[1].gpa,4);
 assert.match(report.ledger.body,/>Abs<\/td>/);
 {const a=report.printFor('s1');assert.equal(a.ready,true);assert.match(a.html,/>Abs</);assert.match(a.html,/Absent in one or more subjects/);}assert.equal(report.printFor('s2').ready,true);
 const missingCount=structuredClone(input);
 const absent=missingCount.records[0];absent.scores.forEach(s=>s.fullMarks=0);absent.totalFullMarks=0;
 // V46 encodes a blank-count absence as three zero maxima: kept as Abs, no grade, no GPA.
 {const z=prepareLegacyGradeReport(missingCount);assert.equal(z.summary.rows[0].gpa,null);assert.match(z.printFor('s1').html,/>Abs</);}
 const falseAbsent=structuredClone(input);falseAbsent.records[0].scores[2].obtained=0;
 assert.throws(()=>prepareLegacyGradeReport(falseAbsent),/must not contain obtained/);
}
console.log('PASS primary legacy absence: existing positive achievement count retained, no invented count or GPA, 15 class/term cases');

import {resolveScopedReportExam} from './scoped-legacy-report-exam.mjs';
{
 const historical=records.map(r=>({...r,examId:'original-exam-01',academicYear:'2083',termKey:'first'}));
 const exam={schoolId,class:classNo,academicYear:'2083',term:'1st',termKey:'first'};
 let reads=0;
 const opts={schoolId,classNo,term,records:historical,readDocument:async path=>{reads++;assert.equal(path,'schools/'+schoolId+'/exams/original-exam-01');return exam},assertCurrent:()=>{}};
 const examId=await resolveScopedReportExam(opts);
 assert.equal(examId,'original-exam-01');assert.equal(reads,1);
 const report=prepareLegacyGradeReport({...args,records:historical,examId});
 assert.equal(report.examId,examId);assert.deepEqual(report.ledger,r.ledger);
 assert.equal(await resolveScopedReportExam({...opts,records}),term);assert.equal(reads,1);
 await assert.rejects(resolveScopedReportExam({...opts,records:[historical[0],records[1]]}),/Multiple exams/);
 await assert.rejects(resolveScopedReportExam({...opts,records:historical.map(x=>({...x,schoolId:'99999999'}))}),/Foreign/);
 await assert.rejects(resolveScopedReportExam({...opts,readDocument:async()=>({...exam,schoolId:'99999999'})}),/not verified/);
 await assert.rejects(resolveScopedReportExam({...opts,readDocument:async()=>({...exam,academicYear:'2082'})}),/not verified/);
 assert.throws(()=>prepareLegacyGradeReport({...args,records:historical}),/outside/);
}
console.log('PASS scoped historical report identity; canonical terms unchanged; mixed exams and foreign schools rejected');

{
 const {listScopedReportExams}=await import('./scoped-legacy-report-exam.mjs');
 const sid='300160003',member={schoolId:sid,uid:'teacher1',role:'viewer',active:true},root='schools/'+sid;
 let role='viewer',stale=false,foreign=false;
 const doc=(id,data)=>({id,data:()=>data,exists:()=>true});
 const api={doc:(_,...p)=>p.join('/'),collection:(_,...p)=>p.join('/'),query:(path,...filters)=>({path,filters}),where:(...p)=>p,limit:n=>n,
 getDocFromServer:async p=>{if(p===root)return doc(sid,{id:sid,active:true});if(p===root+'/members/teacher1')return doc('teacher1',{uid:'teacher1',schoolId:sid,active:true,role});throw Error('Unexpected read')},
 getDocsFromServer:async q=>{assert.equal(q.path,root+'/exams');assert.deepEqual(q.filters,[['class','==','9'],['term','==','1st'],101]);const e={schoolId:foreign?'99999':sid,class:'9',term:'1st',termKey:'first',academicYear:'2083'};return {docs:[doc('exam1',{...e,name:'First Exam'}),doc('exam2',{...e,name:'Retake'}),doc('old',{...e,academicYear:'2082'})]}}};
 const input={db:{},api,actor:member,schoolId:sid,classNo:'9',term:'1st',assertCurrent:()=>{if(stale)throw Error('Stale selection')}};
 assert.deepEqual((await listScopedReportExams(input)).map(x=>x.id),['exam1','exam2']);
 foreign=true;await assert.rejects(listScopedReportExams(input),/Foreign historical/);foreign=false;
 role='teacher';await assert.rejects(listScopedReportExams(input),/role changed/);role='viewer';
 stale=true;await assert.rejects(listScopedReportExams(input),/Stale selection/);
 console.log('PASS distinct original exam options, 2083 year, tenant and session checks');
}

import {combineTerminalGradeSheets} from './iemis-grade-sheet-print-preview.mjs';

import {prepareIndividualLegacySheetReview} from './legacy-grade-report-preview.mjs';
{
 const partial=records.slice(0,3),review=prepareIndividualLegacySheetReview({...args,records:partial});
 assert.equal(review.individualOnly,true);assert.equal(review.completeRecordCount,1);
 assert.deepEqual(review.printFor('s1'),r.printFor('s1'));
 assert.equal(review.printFor('s2').ready,true);assert.match(review.printFor('s2').html,/Nepali/);assert.match(review.printFor('s2').html,/Missing/);assert.match(review.printFor('s2').html,/GPA\)?: Missing/);
 assert.throws(()=>legacyGradePreviewExcel(review),/read-only/);
 assert.throws(()=>prepareLegacyGradeReport({...args,records:partial}),/Complete/);
 assert.throws(()=>prepareIndividualLegacySheetReview({...args,records:[...partial,partial[0]]}),/Duplicate/);
 assert.throws(()=>prepareIndividualLegacySheetReview({...args,records:[{...partial[0],schoolId:'99999'}]}),/outside/);
 assert.throws(()=>review.printFor('foreign'),/not in selected class/);
 const invalid=prepareIndividualLegacySheetReview({...args,records:[{...partial[0],scores:undefined},partial[1]]});
 assert.throws(()=>invalid.printFor('s1'),/Raw marks/);
}
console.log('PASS independent student sheet review preserves full subject validation and forbids class export');

// Existing strict V46 adapter remains strict. New configured grade projection
// uses explicit component semantics, arbitrary maxima and the same formulas.
{
 const {prepareConfiguredGradeReview}=await import('./configured-grade-review.mjs');
 const klass='9',exam='1st',roster=students.map(s=>({...s,class:klass}));
 const catalog=[{id:'math',schoolId,class:klass,active:true,name:'Mathematics',creditHour:5}];
 const components=[{key:'a',name:'Participation',fullMarks:5},{key:'b',name:'Practical/Project',fullMarks:30},{key:'c',name:'First Term Examination',fullMarks:15}];
 const make=(parts=components,values={a:4,b:24,c:12})=>({schoolId,school,classNo:klass,term:exam,students:roster,subjects:catalog,bySubject:new Map([['math',{components:parts,entries:roster.map(s=>({studentId:s.id,isAbsent:false,values,totalObtained:Object.values(values).reduce((a,b)=>a+b,0)}))}]])});
 const cfg=prepareConfiguredGradeReview(make());
 assert.equal(cfg.summary.rows[0].subjects[0].summary.full,50);
 assert.equal(cfg.summary.rows[0].subjects[0].summary.obtained,40);
 assert.equal(cfg.summary.rows[0].gpa,3.6);
 assert.match(cfg.ledger.body,/<td>3\.60<\/td><\/tr>/);
 assert.match(cfg.printFor('s1').html,/40 \/ 50/);
 assert.match(cfg.printFor('s1').html,/NOT VALID FOR OFFICIAL USE/);
 assert.match(cfg.printFor('s1').html,/@page\{size:A5 portrait/);
 assert.equal(cfg.publicationAllowed,false);
 const custom=prepareConfiguredGradeReview(make([{...components[0],name:'Oral Assessment'},...components.slice(1)]));
 assert.equal(custom.customAssessment,true);assert.equal(custom.summary.rows[0].gpa,3.6);assert.match(custom.printFor('s1').html,/40 \/ 50/);
 assert.throws(()=>prepareConfiguredGradeReview(make(components,{a:6,b:24,c:12})),/Incomplete|invalid/i);
 const annual={...make([...components,{key:'t',name:'TH (Theory)',fullMarks:40}],{a:5,b:30,c:15,t:36}),term:'final'};
 const final=prepareConfiguredGradeReview(annual);
 assert.equal(final.summary.rows[0].subjects[0].summary.full,90);
 assert.equal(final.summary.rows[0].gpa,4);
 assert.match(final.printFor('s1').html,/@page\{size:A4 portrait/);
 const customFinal=prepareConfiguredGradeReview({...make(),term:'final'});
 assert.equal(customFinal.customAssessment,true);assert.equal(customFinal.summary.rows[0].gpa,3.6);assert.equal(customFinal.summary.rows[0].subjects[0].summary.full,50);
 assert.match(customFinal.printFor('s1').html,/NOT VALID FOR OFFICIAL USE/);
 console.log('PASS configurable grade maxima use V46 GPA, same terminal/final layout, custom internal grading and invalid mark refusal');
}

{
 const {prepareIndividualLegacySheetReview}=await import('./legacy-grade-report-preview.mjs');
 const klass='7',exam='1st',student={...students[0],class:klass};
 const sub={id:'health',schoolId,class:klass,active:true,name:'Health, Physical and Creative Arts',creditHour:4};
 const schema=iemisEntrySchema(klass,'first',sub.name);
 const values=Object.fromEntries(schema.map(c=>[c.key,c.max]));
 const original={...iemisEntryValues(schema,{values,isAbsent:false,incompatible:false}),schoolId,class:klass,term:exam,examId:exam,studentId:student.id,subjectId:sub.id,subject:'स्वास्थ्य शारीरिक तथा सिर्जनात्मक कला'};
 const input={schoolId,school,classNo:klass,term:exam,students:[student],subjects:[sub],records:[original]};
 const snapshot=structuredClone(original);
 const result=prepareLegacyGradeReport(input);assert.equal(result.summary.rows[0].gpa,4);
 assert.equal(result.printFor(student.id).ready,true);
 assert.equal(prepareIndividualLegacySheetReview(input).printFor(student.id).ready,true);
 assert.deepEqual(original,snapshot);
 assert.throws(()=>prepareLegacyGradeReport({...input,records:[{...original,subjectId:'other'}]}),/subject/);
 assert.throws(()=>prepareLegacyGradeReport({...input,records:[{...original,subject:'Science'}]}),/subject/);
 console.log('PASS legacy report bilingual labels: stable identity, unchanged source marks, all ledger and sheet previews');
}


 // Bidirectional label changes in Settings must not alter marks, grade or GPA
 // in any ledger, XLSX export or individual print preview.
 for(const klass of ['6','7','8'])for(const [exam,entryTerm] of [['1st','first'],['2nd','second'],['final','annual']]){
  const student={...students[0],class:klass};
  for(const [en,np] of [
   ['Health, Physical and Creative Arts','स्वास्थ्य शारीरिक तथा सिर्जनात्मक कला'],
   ['Social Studies and Human Values Education','सामाजिक अध्ययन तथा मानव मूल्य शिक्षा']
  ])for(const [current,previous] of [[en,np],[np,en]]){
   const sub={id:'bilingual',schoolId,class:klass,active:true,name:current,creditHour:4};
   const schema=iemisEntrySchema(klass,entryTerm,current);
   const values=Object.fromEntries(schema.map(c=>[c.key,c.max]));
   const mark={...iemisEntryValues(schema,{values,isAbsent:false,incompatible:false}),schoolId,class:klass,term:exam,examId:exam,studentId:student.id,subjectId:sub.id,subject:previous};
   const input={schoolId,school,classNo:klass,term:exam,students:[student],subjects:[sub],records:[mark]};
   const before=structuredClone(input);
   const actual=prepareLegacyGradeReport(input);
   const expected=prepareLegacyGradeReport({...input,records:[{...mark,subject:current}]});
   assert.equal(actual.summary.rows[0].gpa,4);
   for(const mode of ['entry','number','grade'])assert.deepEqual(actual.ledgers[mode],expected.ledgers[mode]);
   assert.deepEqual(actual.printFor(student.id),expected.printFor(student.id));
   for(const mode of ['entry','number','grade']){
    const a=new Uint8Array(await legacyGradePreviewExcel(actual,mode).arrayBuffer());
    const b=new Uint8Array(await legacyGradePreviewExcel(expected,mode).arrayBuffer());
    assert.deepEqual(a,b);
   }
   assert.deepEqual(input,before);
   assert.throws(()=>prepareLegacyGradeReport({...input,records:[{...mark,subjectId:'unrelated'}]}),/subject/);
  }
 }
 console.log('PASS bidirectional bilingual Settings labels: Classes 6–8, first/second/final, all three ledgers, XLSX, GPA and grade sheet unchanged');

{
 const klass='10', exam='1st';
 const catalog=[{id:'english',name:'English',creditHour:4},{id:'opt_a',name:'Optional I Economics',creditHour:4},{id:'opt_b',name:'Optional I Mathematics',creditHour:4},{id:'opt_c',name:'Optional II Computer Science',creditHour:4}].map(s=>({...s,schoolId,class:klass,active:true}));
 const roster=[{id:'s1',nameEnglish:'Alpha',optionalSubject1:catalog[1].name,optionalSubject2:catalog[3].name},{id:'s2',nameEnglish:'Beta',optionalSubject1:catalog[2].name,optionalSubject2:catalog[3].name},{id:'s3',nameEnglish:'Held',optionalSubject2:catalog[3].name}].map(s=>({...s,schoolId,class:klass,active:true}));
 const mark=(st,sub)=>{const schema=iemisEntrySchema(klass,'first',sub.name);return {...iemisEntryValues(schema,{values:Object.fromEntries(schema.filter(c=>!c.readonly).map(c=>[c.key,String(c.max)])),isAbsent:false,incompatible:false}),schoolId,class:klass,term:exam,examId:exam,studentId:st.id,subjectId:sub.id,subject:sub.name}};
 const marks=roster.flatMap((st,i)=>[catalog[0],...(i===0?[catalog[1]]:i===1?[catalog[2]]:[]),catalog[3]].map(sub=>mark(st,sub)));
 const input={schoolId,school,classNo:klass,term:exam,students:roster,subjects:catalog,records:marks};
 const review=prepareIndividualLegacySheetReview(input);
 assert.equal(review.completeRecordCount,2);
 const first=review.printFor('s1'),second=review.printFor('s2');
 assert.equal(first.ready,true);assert.match(first.html,/Optional I Economics/);assert.doesNotMatch(first.html,/Optional I Mathematics/);
 assert.equal(second.ready,true);assert.match(second.html,/Optional I Mathematics/);assert.doesNotMatch(second.html,/Optional I Economics/);
 assert.equal(review.printFor('s3').ready,false);assert.match(review.printFor('s3').reason,/छनोट प्रमाणित छैन/);
 const extra=prepareIndividualLegacySheetReview({...input,records:[...marks,mark(roster[0],catalog[2])]});
 assert.equal(extra.completeRecordCount,1);assert.equal(extra.printFor('s1').ready,false);assert.match(extra.printFor('s1').reason,/छनोट नगरेको/);assert.equal(extra.printFor('s2').ready,true);
 const incomplete=prepareIndividualLegacySheetReview({...input,records:marks.filter(r=>!(r.studentId==='s1'&&r.subjectId==='opt_a'))});
 assert.equal(incomplete.printFor('s1').ready,true);assert.match(incomplete.printFor('s1').html,/Optional I Economics/);assert.match(incomplete.printFor('s1').html,/Missing/);assert.match(incomplete.printFor('s1').html,/GPA\)?: Missing/);
 assert.throws(()=>prepareLegacyGradeReport({...input,records:roster.flatMap(st=>catalog.map(sub=>mark(st,sub)))}),{code:'smss/elective-roster-required'});
 assert.throws(()=>legacyGradePreviewExcel(review),/read-only/);

 const completeRoster=roster.slice(0,2),completeMarks=marks.filter(r=>r.studentId!=='s3');
 const completeInput={...input,students:completeRoster,records:completeMarks};
 const full=prepareLegacyGradeReport(completeInput);
 assert.equal(full.electiveRosterPreview,true);assert.equal(full.rosterCount,2);assert.equal(full.summary.complete,true);
 assert.deepEqual(full.summary.rows.map(x=>x.subjects.map(s=>s.subjectId)),[['english','opt_a','opt_c'],['english','opt_b','opt_c']]);
 assert.deepEqual(full.summary.rows.map(x=>x.gpa),[4,4]);
 for(const mode of ['number','entry','grade']){
  assert.equal((full.ledgers[mode].body.match(/>N\/A<\/td>/g)||[]).length,2);
  const workbook=await legacyGradePreviewExcel(full,mode).arrayBuffer();
  assert.ok(workbook.byteLength>0);
 }
 assert.deepEqual(full.printFor('s1'),first);assert.deepEqual(full.printFor('s2'),second);
 assert.throws(()=>prepareLegacyGradeReport({...completeInput,records:completeMarks.slice(1)}),e=>e.code==='smss/elective-roster-required'&&e.electiveCounts.expected===6&&e.electiveCounts.records===5&&e.electiveCounts.missingSelections===0);
 assert.throws(()=>prepareLegacyGradeReport(input),e=>e.code==='smss/elective-roster-required'&&e.electiveCounts.students===3&&e.electiveCounts.missingSelections===1);
 assert.throws(()=>prepareLegacyGradeReport({...completeInput,records:[...completeMarks.slice(1),mark(roster[0],catalog[2])]}),{code:'smss/elective-roster-required'});
 assert.throws(()=>prepareLegacyGradeReport({...completeInput,records:[...completeMarks,mark(roster[0],catalog[2])]}),{code:'smss/elective-roster-required'});
 assert.throws(()=>prepareLegacyGradeReport({...completeInput,records:[{...completeMarks[0],schoolId:'300160004'},...completeMarks.slice(1)]}),/outside/);
 assert.equal(full.publicationAllowed,false);assert.equal(full.writeAuthorized,false);
 console.log('PASS complete elective historical Ledger: exact pairs, N/A cells, aligned XLSX, unchanged GPA and individual sheets');
 console.log('PASS elective-aware individual historical sheets: exact selections, no fabricated marks, unresolved and extra records held, no class export');
}

{
 const {prepareHistoricalMarksInventory}=await import('./legacy-grade-report-preview.mjs');
 const input={schoolId,classNo,term,students,subjects,records:records.slice(0,1)};
 const before=structuredClone(input);
 const result=prepareHistoricalMarksInventory(input);
 assert.equal(result.historicalMarksInventory,true);assert.equal(result.writeAuthorized,false);assert.equal(result.publicationAllowed,false);
 assert.equal(result.missing,3);assert.equal(result.available,1);assert.equal(result.rows[0][2],'Missing');assert.equal(result.rows[1][1],'Missing');
 assert.equal(result.summary,undefined);assert.equal(result.printFor,undefined);
 assert.deepEqual(input,before);
 assert.throws(()=>legacyGradePreviewExcel(result),/read-only/);
 assert.throws(()=>prepareHistoricalMarksInventory({...input,records:[input.records[0],input.records[0]]}),/Duplicate/);
 assert.throws(()=>prepareHistoricalMarksInventory({...input,records:[{...input.records[0],schoolId:'300160004'}]}),/outside/);
 console.log('PASS explicit incomplete historical Mark Ledger review: no fabricated zero, GPA, print, Excel, writes or foreign marks');
}

{
 const {matchesReviewedClass5HistoricalLabel}=await import('./reviewed-class5-historical-label.mjs');
 const {prepareHistoricalMarksInventory}=await import('./legacy-grade-report-preview.mjs');
 const sid='300160003',klass='5',exam='1st',sub={id:'synthetic_subject',schoolId:sid,class:klass,active:true,name:'Hamro Serofero',creditHour:8};
 const roster=['s1','s2'].map(id=>({id,schoolId:sid,class:klass,active:true,nameEnglish:id}));
 const original=roster.map((st,i)=>({...iemisEntryValues(iemisEntrySchema(5,'first',sub.name),{values:i?{count:'',obtained:''}:{count:'10',obtained:'32'},isAbsent:!!i,incompatible:false}),schoolId:sid,class:klass,term:exam,termKey:'first',academicYear:'2083',examId:'synthetic_exam',studentId:st.id,subjectId:sub.id,subject:'Social Studies and Human Values Education'}));
 const opts={schoolId:sid,classId:klass,term:exam,subjectId:sub.id,subjectName:sub.name};
 assert.ok(matchesReviewedClass5HistoricalLabel(original[0],opts));
 for(const change of [{schoolId:'300160004'},{class:'4'},{term:'2nd'},{academicYear:'2082'},{subjectId:'other'},{subject:'Social'},{termKey:'second'}])assert.equal(matchesReviewedClass5HistoricalLabel({...original[0],...change},opts),false);
 assert.equal(matchesReviewedClass5HistoricalLabel(original[0],{...opts,subjectName:'English'}),false);
 const input={schoolId:sid,classNo:klass,term:exam,examId:'synthetic_exam',students:roster,subjects:[sub],records:original};
 const before=structuredClone(input),r=prepareHistoricalMarksInventory(input);
 assert.equal(r.available,2);assert.equal(r.reviewRequired,0);assert.equal(r.rows[0][1],'32 / 40');assert.equal(r.rows[1][1],'Abs');assert.equal(r.writeAuthorized,false);assert.deepEqual(input,before);
 console.log('PASS exact reviewed Class 5 historical rename and absence in read-only ledger; no broad alias or source mutation');
}


{
 const {matchesReviewedClass5HistoricalLabel}=await import('./reviewed-class5-historical-label.mjs');
 const {prepareHistoricalMarksInventory}=await import('./legacy-grade-report-preview.mjs');
 const sid='300160003',klass='5',exam='1st',sub={id:'synthetic_subject',schoolId:sid,class:klass,active:true,name:'Health & Physical',creditHour:4};
 const roster=['s1','s2'].map(id=>({id,schoolId:sid,class:klass,active:true,nameEnglish:id}));
 const original=roster.map((st,i)=>({...iemisEntryValues(iemisEntrySchema(5,'first',sub.name),{values:i?{count:'',obtained:''}:{count:'25',obtained:'80'},isAbsent:!!i,incompatible:false}),schoolId:sid,class:klass,term:exam,termKey:'first',academicYear:'2083',examId:'synthetic_exam',studentId:st.id,subjectId:sub.id,subject:'Health, Physical and Creative Arts'}));
 const opts={schoolId:sid,classId:klass,term:exam,subjectId:sub.id,subjectName:sub.name};
 assert.ok(matchesReviewedClass5HistoricalLabel(original[0],opts));
 for(const change of [{schoolId:'300160004'},{class:'4'},{term:'2nd'},{academicYear:'2082'},{subjectId:'other'},{subject:'Social'},{termKey:'second'}])assert.equal(matchesReviewedClass5HistoricalLabel({...original[0],...change},opts),false);
 assert.equal(matchesReviewedClass5HistoricalLabel(original[0],{...opts,subjectName:'English'}),false);
 const input={schoolId:sid,classNo:klass,term:exam,examId:'synthetic_exam',students:roster,subjects:[sub],records:original};
 const before=structuredClone(input),r=prepareHistoricalMarksInventory(input);
 assert.equal(r.available,2);assert.equal(r.reviewRequired,0);assert.equal(r.rows[0][1],'80 / 100');assert.equal(r.rows[1][1],'Abs');assert.equal(r.writeAuthorized,false);assert.deepEqual(input,before);
 console.log('PASS owner-approved Class 5 Health historical label and absence in read-only ledger; no broad alias or source mutation');
}
