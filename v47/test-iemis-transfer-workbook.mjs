import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import '../iemis-importer/vendor/exceljs.min.js';
import {prepareConfiguredMarksReview} from './configured-marks-review.mjs';
import {configuredIemisTransferGrid} from './iemis-transfer-workbook.mjs';
// Keep the V47 experimental transfer implementation isolated from V46.
// Verify the unchanged production importer contract independently.
const T=globalThis.SmssIemisTransfer,ExcelJS=globalThis.ExcelJS;
await import('../iemis-importer/transfer.js');
const stableImporter=globalThis.SmssIemisTransfer;
assert.deepEqual(T.identity,stableImporter.identity);
assert.deepEqual(T.metadata,stableImporter.metadata);
const schoolId='12345';
function fixture(classNo,term='1st'){
 const students=[{id:'s1',schoolId,class:classNo,active:true,nameEnglish:'Synthetic Student',studentIemisId:'000123',symbolNo:'001'},{id:'s2',schoolId,class:classNo,active:true,nameEnglish:'Synthetic Absent',studentIemisId:'000124',symbolNo:'002'}];
 const names=classNo==='9'?['OPT.II COMPUTER SCIENCE (3031)','COMP. NEPALI (1021)']:['English','Nepali'];
 if(classNo==='9')for(const student of students)student.optionalSubject2=names[0];
 const subjects=names.map((name,i)=>({id:'sub'+i,schoolId,class:classNo,active:true,name}));
 const bySubject=new Map(subjects.map(s=>{
  const primary=Number(classNo)<=5,computer=T.subjectKey(s.name)==='computerscience',lower=Number(classNo)<=8||computer;
  const components=primary?[{key:'count',name:'No. of Learning Achievement',fullMarks:5},{key:'got',name:'Obtained Learning Achievement',fullMarks:20}]:[{key:'p',name:'Participation',fullMarks:lower?4:3},{key:'pr',name:'Practical/Project',fullMarks:lower?36:16},{key:'t',name:term==='final'?'Total of Term':({ '1st':'First','2nd':'Second','3rd':'Third'}[term]+' Term Examination'),fullMarks:lower?10:6},...(term==='final'?[{key:'th',name:'TH (Theory)',fullMarks:lower?50:75}]:[])];
  const values=primary?{count:5,got:0}:Object.fromEntries(components.map((c,i)=>[c.key,i===0?0:c.fullMarks]));
  return [s.id,{components,entries:[{studentId:'s1',isAbsent:false,values,totalObtained:Object.values(values).reduce((a,b)=>a+b,0)},{studentId:'s2',isAbsent:true,values:null,totalObtained:0}]}]
 }));
 return {schoolId,classNo,term,students,subjects,bySubject};
}
for(const classNo of ['1','6','9'])for(const term of ['1st','2nd','3rd','final']){
 const input=fixture(classNo,term),report=prepareConfiguredMarksReview(input);
 const blob=report.iemisTransferExcelFor(),data=await T.workbookData(ExcelJS,await blob.arrayBuffer());
 assert.deepEqual(await stableImporter.workbookData(ExcelJS,await blob.arrayBuffer()),data);
 // The saved-report transfer payload is the same data used by the V46 Excel
 // importer, with no duplicated source-mark reader or automatic IEMIS write.
 const direct=report.iemisTransferGridFor();
 assert.deepEqual(direct.context,data.context);
 assert.deepEqual(direct.rows,data.rows);
 assert.deepEqual(direct.columns,data.columns.map(({subject,label})=>({subject,label})));
 assert.equal(data.context.schoolCode,schoolId);
 assert.equal(data.context.year,'2083');assert.equal(T.classKey(data.context.className),classNo);assert.equal(T.termKey(data.context.term),({'1st':'first','2nd':'second','3rd':'third','final':'final'})[term]);assert.equal(data.context.section,'All');
 assert.deepEqual(data.rows[0].slice(0,4),['1','Synthetic Student','000123','001']);
 assert.deepEqual(data.columns.filter(c=>c.label==='IsAbsent').map(c=>T.subjectKey(c.subject)),classNo==='9'?['nepali','computerscience']:['nepali','english']);
 assert.equal(data.rows[0][5],classNo==='1'?'5':'0');
 if(classNo==='1')assert.deepEqual(data.rows[0].slice(4,8),['FALSE','5','20','0']);
 if(classNo==='9')assert.deepEqual(data.columns.filter(c=>T.subjectKey(c.subject)==='computerscience').slice(0,4).map(c=>c.label),['IsAbsent','Participation(4)','Practical/Project(36)',term==='final'?'Total of Term(10)':({'1st':'First','2nd':'Second','3rd':'Third'}[term]+' Term Examination(10)')]);
 const target={...data,cells:data.rows.map(row=>row.map((_,i)=>({value:i>=4&&T.componentKey(data.columns[i-4].label)==='absent'?false:'',readonly:i>=4&&T.componentKey(data.columns[i-4].label)==='full',max:null}))),rows:data.rows.map(row=>row.map((v,i)=>i<4?v:''))};
 const plan=T.makePlan(data,target);
 assert.equal(plan.students,2);assert.ok(plan.changes.some(c=>c.value===0));assert.ok(plan.changes.some(c=>c.value===true));
 assert.throws(()=>T.makePlan({...data,context:{...data.context,schoolCode:'99999'}},target),/मिलेन/);
 const changed=structuredClone(data);changed.columns[1].label=classNo==='1'?'Unknown Component':'Participation(999)';
 assert.throws(()=>T.makePlan(changed,target));
}
const duplicate=fixture('1');duplicate.students[1].studentIemisId=duplicate.students[0].studentIemisId;
assert.throws(()=>prepareConfiguredMarksReview(duplicate).iemisTransferExcelFor(),/दोहोरिएको/);
const missing=fixture('1');delete missing.students[0].studentIemisId;delete missing.students[0].symbolNo;
assert.throws(()=>prepareConfiguredMarksReview(missing).iemisTransferExcelFor(),/खाली/);
const custom=fixture('6');const p=custom.bySubject.get('sub0');p.components[0].name='Custom Component';
assert.throws(()=>prepareConfiguredMarksReview(custom).iemisTransferExcelFor(),/component/);
const ui=readFileSync(new URL('./grade-report-console.mjs',import.meta.url),'utf8');
assert.match(ui,/member\?\.role!=='school_admin'/);assert.match(ui,/fresh\.iemisTransferExcelFor\(\)/);assert.match(ui,/Saved marks or Settings changed/);
assert.doesNotMatch(readFileSync(new URL('./grade-sheet.html',import.meta.url),'utf8'),/id="exportIemisTransfer"/);
console.log('PASS V47 IEMIS workbook roundtrip through existing extension parser and import planner: 12 class/term cases, registration IDs, zero, absence, order, maxima, scope; no writes');

// Fresh real IEMIS 2083 Second Term headers (read-only inspection 2026-12-03).
// Do not auto-convert the owner-approved Computer maxima to the live IEMIS maxima.
const second=await T.workbookData(ExcelJS,await prepareConfiguredMarksReview(fixture('9','2nd')).iemisTransferExcelFor().arrayBuffer());
const liveComputer={...second,columns:second.columns.map(c=>T.subjectKey(c.subject)==='computerscience'?{...c,label:c.label.replace('Participation(4)','Participation(3)').replace('Practical/Project(36)','Practical/Project(41)').replace('Second Term Examination(10)','Second Term Examination(6)')}:c),cells:[]};
assert.throws(()=>T.makePlan(second,liveComputer),/पूर्णाङ्क मिलेन/,'Default strict/reverse import must refuse a different maximum');
const lower=await T.workbookData(ExcelJS,await prepareConfiguredMarksReview(fixture('6','2nd')).iemisTransferExcelFor().arrayBuffer());
assert.deepEqual(lower.columns.filter(c=>T.subjectKey(c.subject)==='nepali').map(c=>c.label),['IsAbsent','Participation(4)','Practical/Project(36)','Second Term Examination(10)']);
console.log('PASS real-observed Second Term headers: Class 6 4/36/10; Class 9 Computer mismatch fails closed');

const target={...liveComputer,rows:second.rows.map(row=>row.map((v,i)=>i<4?v:'')),cells:second.rows.map(row=>row.map((_,i)=>({value:i>=4&&T.componentKey(liveComputer.columns[i-4].label)==='absent'?false:'',readonly:false,max:null,step:'any',min:0})))};
const source=structuredClone(second);
const comp=source.columns.find(c=>T.subjectKey(c.subject)==='computerscience'&&T.componentKey(c.label)==='practical');
source.rows[0][comp.index]='18';
const converted=T.makePlan(source,target,false,{convertMaxima:true});
assert.equal(converted.conversions.find(c=>c.kind==='practical').value,20.5);
assert.equal(converted.conversions.find(c=>c.kind==='term').value,6);
assert.equal(converted.conversions.find(c=>c.kind==='participation').value,0);
assert.equal(source.rows[0][comp.index],'18');
const integerTarget=structuredClone(target);integerTarget.cells[0][comp.index].step='1';
const rounded=T.makePlan(source,integerTarget,false,{convertMaxima:true}).conversions.find(c=>c.kind==='practical');
assert.equal(rounded.value,21);assert.equal(rounded.rounded,true);
const invalid=structuredClone(source);invalid.rows[0][comp.index]='37';
assert.throws(()=>T.makePlan(invalid,target,false,{convertMaxima:true}),/SMSS पूर्णाङ्कभन्दा/);
const arbitrary=fixture('9','2nd'),computer=arbitrary.bySubject.get('sub0');computer.components[0].fullMarks=8;
const exactSource=await T.workbookData(ExcelJS,await prepareConfiguredMarksReview(arbitrary).iemisTransferExcelFor().arrayBuffer());
assert.equal(exactSource.columns.find(c=>T.subjectKey(c.subject)==='computerscience'&&T.componentKey(c.label)==='participation').label,'Participation(8)');
console.log('PASS owner-requested outgoing proportional conversion: live Computer 3/41/6, fractional/integer rounding, zero, bounds and unchanged original Settings');

// Conflicting migrated identifiers must never be silently resolved to a first field.
for(const [key,value] of [['registrationNo','000999'],['symbolNumber','999']]){
 const conflict=fixture('1');conflict.students[0][key]=value;
 assert.throws(()=>prepareConfiguredMarksReview(conflict).iemisTransferExcelFor(),/अभिलेख आपसमा मिलेनन्/);
}
const sameIdentity=fixture('1');sameIdentity.students[0].registrationNo='०००१२३';sameIdentity.students[0].symbolNumber='001';
const sameWorkbook=await T.workbookData(ExcelJS,await prepareConfiguredMarksReview(sameIdentity).iemisTransferExcelFor().arrayBuffer());
assert.deepEqual(sameWorkbook.rows[0].slice(2,4),['000123','001']);
console.log('PASS conflicting registration/symbol identifiers refused; matching normalized aliases accepted');

const {assertSameIemisTransferSnapshot}=await import('./iemis-transfer-workbook.mjs');
const transferReport=input=>({...prepareConfiguredMarksReview(input),unconfiguredSubjectCount:0});
const original=fixture('1');
const initial=transferReport(original);
assert.doesNotThrow(()=>assertSameIemisTransferSnapshot(initial,transferReport(fixture('1'))));
const conflictAfter=fixture('1');conflictAfter.students[0].registrationNo='000999';
const invalidAfter=transferReport(conflictAfter);
assert.deepEqual(initial.ledgerTableFor('entry'),invalidAfter.ledgerTableFor('entry'));
assert.throws(()=>assertSameIemisTransferSnapshot(initial,invalidAfter),/अभिलेख आपसमा मिलेनन्/);
assert.throws(()=>assertSameIemisTransferSnapshot(invalidAfter,initial),/अभिलेख आपसमा मिलेनन्/);
assert.throws(()=>assertSameIemisTransferSnapshot(initial,{...initial,unconfiguredSubjectCount:1}),/Saved marks or Settings changed/);
assert.throws(()=>assertSameIemisTransferSnapshot(initial,{...initial,iemisTransferGridFor:()=>{const data=initial.iemisTransferGridFor();return {...data,context:{...data.context,schoolCode:'99999'}}}}),/Saved marks or Settings changed/);
const changedMarks=fixture('1');const entry=changedMarks.bySubject.get('sub0').entries[0];entry.values.got=1;entry.totalObtained+=1;
assert.throws(()=>assertSameIemisTransferSnapshot(initial,transferReport(changedMarks)),/Saved marks or Settings changed/);
assert.match(ui,/assertSameIemisTransferSnapshot\(snapshot,fresh\)/);
console.log('PASS exact IEMIS transfer snapshot: unchanged accepted, alias conflict, changed scope, missing Settings and changed marks rejected');

const {savedReportDirectIemisGrid}=await import('./iemis-transfer-workbook.mjs');
const directGrid=prepareConfiguredMarksReview(fixture('9','2nd')).iemisTransferGridFor();
const requestDirect={mode:'marks',examTerm:'second',context:{...directGrid.context},columns:directGrid.columns.map(c=>({...c,label:c.label.replace('Participation(4)','Participation(3)').replace('Practical/Project(36)','Practical/Project(41)')}))};
const responseDirect=savedReportDirectIemisGrid(requestDirect,directGrid);
assert.deepEqual([responseDirect.format,responseDirect.savedOnly,responseDirect.mode,responseDirect.examTerm],['SMSS-IEMIS-DIRECT-1',true,'marks','second']);
assert.deepEqual(responseDirect.grid.rows,directGrid.rows);
assert.deepEqual(responseDirect.grid.columns,directGrid.columns.map((c,i)=>({...c,index:i+4})));
assert.throws(()=>savedReportDirectIemisGrid({...requestDirect,context:{...requestDirect.context,schoolCode:'99999'}},directGrid),/मिलेन/);
assert.throws(()=>savedReportDirectIemisGrid({...requestDirect,context:{...requestDirect.context,section:'B'}},directGrid),/मिलेन/);
assert.throws(()=>savedReportDirectIemisGrid({...requestDirect,columns:[...requestDirect.columns,requestDirect.columns[0]]},directGrid),/दोहोरियो/);
assert.throws(()=>savedReportDirectIemisGrid({...requestDirect,columns:[{subject:'Computer',label:'Practical/Project(41)'}]},directGrid),/IsAbsent/);
const directPrimary=prepareConfiguredMarksReview(fixture('1')).iemisTransferGridFor();
assert.throws(()=>savedReportDirectIemisGrid({mode:'marks',examTerm:'first',context:directPrimary.context,columns:[{subject:'English',label:'Obtained Learning Achievement'}]},directPrimary),/count column/);
assert.match(ui,/__SMSS_IEMIS_READ_SAVED_V1__/);
assert.match(ui,/assertSameIemisTransferSnapshot\(snapshot,fresh\)/);
assert.match(ui,/delete globalThis\[directKey\]/);
console.log('PASS saved-report Direct Sync protocol, original source maxima, scope and absence guards');

// Exact separate Class 5 Final form in the existing importer, using saved final marks only.
const class5Grid=prepareConfiguredMarksReview(fixture('5','final')).iemisTransferGridFor();
for(const form of ['Class 5 Final','Class 5 Final / Final Term','Class 5 Final / Annual','Class 5 Final / वार्षिक']){
 const req={mode:'class5',examTerm:'final',context:{...class5Grid.context,term:form},columns:class5Grid.columns};
 const result=savedReportDirectIemisGrid(req,class5Grid);
 assert.equal(result.mode,'class5');assert.equal(result.savedOnly,true);assert.equal(result.grid.context.term,form);
 assert.deepEqual(result.grid.rows,class5Grid.rows);assert.deepEqual(result.grid.context,{...class5Grid.context,term:form});
 const target={...result.grid,rows:result.grid.rows.map(r=>r.map((v,i)=>i<4?v:'')),cells:result.grid.rows.map(r=>r.map((_,i)=>({value:i>=4&&T.componentKey(result.grid.columns[i-4].label)==='absent'?false:'',readonly:i>=4&&T.componentKey(result.grid.columns[i-4].label)==='full',max:null})))};
 assert.equal(stableImporter.makePlan(result.grid,target).students,2);
 for(const wrong of [{...req,examTerm:'first'},{...req,context:{...req.context,className:'Class 4'}},{...req,context:{...req.context,schoolCode:'99999'}},{...req,context:{...req.context,section:'B'}},{...req,context:{...req.context,year:'2082'}},{...req,context:{...req.context,term:'Class 5 Final / First Term'}},{...req,mode:'marks'}])assert.throws(()=>savedReportDirectIemisGrid(wrong,class5Grid),/मिलेन/);
 assert.throws(()=>savedReportDirectIemisGrid(req,prepareConfiguredMarksReview(fixture('5','1st')).iemisTransferGridFor()),/मिलेन/);
 assert.throws(()=>savedReportDirectIemisGrid({...req,columns:[{subject:'English',label:'Obtained Learning Achievement'}]},class5Grid),/count column/);
}
console.log('PASS exact Class 5 Final Direct Sync: original importer planner, saved final marks, wrong scope and missing count rejection');
