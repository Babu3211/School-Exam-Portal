import assert from 'node:assert/strict';
import {prepareNebPrivateGradeLedger} from './neb-private-grade-ledger.mjs';
import {inspectNebEnrollment} from './neb-enrollment-review.mjs';
import {renderNebBlankGrade11Design} from './neb-grade-sheet-review.mjs';
for(const schoolId of ['11111001','22222002'])for(const classNo of ['11','12']){
 const students=['s1','s2','s3'].map(id=>({id,schoolId,class:classNo,active:true,nameEnglish:id}));
 const subjects=['math','robotics'].map(id=>({id,schoolId,class:classNo,active:true,name:id,creditHour:5}));
 const assignment=(studentId,subjectId)=>({id:studentId+':'+subjectId,schoolId,class:classNo,studentId,subjectId});
 const inventory=inspectNebEnrollment({schoolId,classId:classNo,students,subjects,assignments:[assignment('s1','math'),assignment('s2','robotics')]});
 const components=[{key:'theory',name:'Theory',fullMarks:75},{key:'internal',name:'Internal',fullMarks:25}];
 const entries=[{studentId:'s1',isAbsent:false,values:{theory:27,internal:10},totalObtained:37},{studentId:'s2',isAbsent:false,values:{theory:75,internal:9},totalObtained:84},{studentId:'s3',isAbsent:true,values:null,totalObtained:0}];
 const bySubject=new Map(subjects.map(s=>[s.id,{components,entries}]));
 const input={schoolId,classNo,term:'final',school:{nameEnglish:'School'},students,subjects,bySubject,inventory};
 const r=prepareNebPrivateGradeLedger(input);
 assert.equal(r.rows.length,3);assert.deepEqual(r.rows[0],['s1','s1','math',27,75,'D',10,25,'C','D/C minimum met']);
 assert.deepEqual(r.rows[1],['s2','s2','robotics',75,75,'A+',9,25,'D','D/C minimum not met']);
 assert.match(r.printFor('s1').html,/PRIVATE REVIEW — NOT OFFICIAL/);assert.match(r.printFor('s1').html,/27 \/ 75/);assert.match(r.printFor('s1').html,/Not certified; not calculated here/);assert.doesNotMatch(r.printFor('s1').html,/>robotics</);assert.throws(()=>r.printFor('foreign'),/outside/);
 const printable=r.printFor('s1');assert.equal(printable.privatePrintAllowed,true);assert.match(printable.html,/@page\{size:A4 portrait/);assert.match(printable.html,/Grading reference — CDC 2083/);assert.match(printable.html,/Below 35/);assert.match(printable.html,/Outstanding/);assert.match(printable.html,/NOT VALID FOR OFFICIAL USE/);
 assert.equal(r.rows[2][2],'No assigned subjects');assert.equal(r.officialGpa,null);assert.equal(r.publicationAllowed,false);
 assert.deepEqual(r.tableFor('number').rows[0],['s1','s1','math',37,100,'D/C minimum met']);
 assert.deepEqual(r.tableFor('entry').rows[0],['s1','s1','math',27,75,10,25,'D/C minimum met']);
 assert.deepEqual(r.tableFor('number').rows[2].slice(3),['—','—','Registration incomplete']);
 assert.throws(()=>r.tableFor('foreign'),/mode/);
 assert.match(await r.reviewExcel('entry').text(),/TH Full Marks/);
 assert.doesNotMatch(await r.reviewExcel('number').text(),/TH Grade/);
 const excel=r.reviewExcel();assert.equal(excel.type,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
 const annualXml=await excel.text();assert.match(annualXml,/PRIVATE NEB REVIEW — NOT OFFICIAL/);assert.match(annualXml,/TH Full Marks/);assert.match(annualXml,/Registration incomplete/);assert.match(annualXml,new RegExp(schoolId));assert.doesNotMatch(annualXml,/Official GPA/);
 const terminalParts=[{key:'participation',name:'Participation',fullMarks:4},{key:'project',name:'Project',fullMarks:16},{key:'exam',name:'Written',fullMarks:30}];
 const terminalEntries=[{studentId:'s1',isAbsent:false,values:{participation:4,project:12,exam:24},totalObtained:40},{studentId:'s2',isAbsent:true,values:null,totalObtained:0},{studentId:'s3',isAbsent:false,values:{participation:4,project:16,exam:30},totalObtained:50}];
 for(const term of ['1st','2nd','3rd']){
  const report=prepareNebPrivateGradeLedger({...input,term,bySubject:new Map(subjects.map(s=>[s.id,{components:terminalParts,entries:terminalEntries}]))});
  assert.deepEqual(report.rows[0],['s1','s1','math','Participation: 4 / 4; Project: 12 / 16; Written: 24 / 30',40,50,80,'A','School term review only']);
  assert.deepEqual(report.rows[1].slice(4),['Abs',50,'—','—','Absent']);
  assert.equal(report.rows[2].at(-1),'Registration incomplete');assert.equal(report.officialGpa,null);
  assert.match(report.printFor('s1').html,/40 \/ 50/);assert.match(report.printFor('s1').html,/annual D\/C certificate thresholds do not apply here/);
  assert.doesNotMatch(report.printFor('s1').html,/D\/C minimum not met/);
  assert.equal(report.publicationAllowed,false);
  assert.deepEqual(report.tableFor('number').rows[0],['s1','s1','math',40,50,'School term review only']);
  assert.deepEqual(report.tableFor('number').rows[1].slice(3),['Abs',50,'Absent']);
  assert.deepEqual(report.tableFor('entry').rows[0].slice(3),['Participation: 4 / 4; Project: 12 / 16; Written: 24 / 30',40,50,'School term review only']);
  const termXml=await report.reviewExcel().text();assert.match(termXml,/Assessment Components/);assert.match(termXml,/Participation: 4 \/ 4/);assert.match(termXml,/PRIVATE NEB REVIEW — NOT OFFICIAL/);assert.match(termXml,/Absent/);
 }
 assert.throws(()=>prepareNebPrivateGradeLedger({...input,term:'weekly'}),/Term/);
 assert.throws(()=>prepareNebPrivateGradeLedger({...input,inventory:{...inventory,schoolId:'99999999'}}),/inventory/);
 assert.throws(()=>prepareNebPrivateGradeLedger({...input,inventory:{...inventory,studentRows:inventory.studentRows.slice(1)}}),/roster/);
 const sparse=new Map([['math',{components,entries:[entries[0]]}],['robotics',{components,entries:[entries[1]]}]]);
 const scoped=prepareNebPrivateGradeLedger({...input,bySubject:sparse});assert.deepEqual(scoped.rows,r.rows);
 assert.throws(()=>prepareNebPrivateGradeLedger({...input,bySubject:new Map([['math',{components,entries:[entries[1]]}],['robotics',{components,entries:[entries[1]]}]])}),/roster mismatch/);
 assert.throws(()=>prepareNebPrivateGradeLedger({...input,bySubject:new Map([['math',{components,entries:[{...entries[0],totalObtained:100}]}],['robotics',{components,entries:[entries[1]]}]])}),/total mismatch/);
 const allMissing=prepareNebPrivateGradeLedger({...input,subjects:[],registeredSubjects:subjects,bySubject:new Map()});assert.equal(allMissing.recordedCount,0);assert.equal(allMissing.rows[0].at(-1),'Settings or Draft requires review');assert.equal(allMissing.officialGpa,null);
 const fullInventory=inspectNebEnrollment({schoolId,classId:classNo,students,subjects,assignments:[assignment('s1','math'),assignment('s2','robotics'),assignment('s3','math')]});
 const annualReview=prepareNebPrivateGradeLedger({...input,inventory:fullInventory});
 const reg=['School ID\tClass\tStudent ID\tSubject ID\tCredit Type',...[[ 's1','math'],['s2','robotics'],['s3','math']].map(([s,id])=>[schoolId,classNo,s,id,'regular'].join('\t'))].join('\n');
 const cred=['School ID\tClass\tSubject ID\tTH Credit\tIN Credit',...[ 'math','robotics'].map(id=>[schoolId,classNo,id,'3.75','1.25'].join('\t'))].join('\n');
 const candidate=annualReview.reviewCredits(reg,cred);assert.equal(candidate.matches,true);assert.equal(candidate.registrationAuthenticated,false);assert.equal(candidate.officialGpa,null);assert.ok(Math.abs(candidate.students[0].candidateGpa-1.7)<1e-9);assert.equal(candidate.students[1].candidateGpa,null);assert.equal(candidate.students[2].candidateGpa,null);
 assert.deepEqual(candidate.detailRows.find(row=>row[0]==='s1'),['s1','math','math',3.75,'D',1.6,1.25,'C',2,5,1.7,'D/C minimum met']);
 assert.equal(candidate.detailRows.find(row=>row[0]==='s2')[10],'—');assert.equal(candidate.detailRows.some(row=>row[0]==='s3'),false);
 const summaryXml=await candidate.reviewExcel().text(),detailsXml=await candidate.detailExcel().text();
 assert.match(summaryXml,/PRIVATE NEB GPA REVIEW — NOT OFFICIAL/);assert.match(summaryXml,/Candidate GPA \(unrounded\)/);assert.match(detailsXml,/TH Credit/);assert.match(detailsXml,/Weighted Point/);assert.match(summaryXml,/Absent or missing marks/);
 const mismatch=annualReview.reviewCredits(reg.replace('s1\tmath','s1\trobotics'),cred);assert.equal(mismatch.matches,false);assert.equal(mismatch.reviewExcel,undefined);

 assert.throws(()=>annualReview.reviewCredits(reg,cred.replace('3.75','4')),/equal saved/);
 assert.throws(()=>annualReview.reviewCredits(reg+'\n'+[schoolId,classNo,'s1','math','regular'].join('\t'),cred),/duplicate/);
 assert.equal(annualReview.reviewCredits(reg.replace('s1\tmath\tregular','s1\tmath\textra'),cred).students[0].candidateGpa,null);
 const missing=prepareNebPrivateGradeLedger({...input,subjects:[subjects[0]],registeredSubjects:subjects,bySubject:new Map([['math',{components,entries}]])});
 assert.equal(missing.rows[1].at(-1),'Settings or Draft requires review');
}
console.log('PASS NEB private Final component ledger: explicit assignments only, D/C minimums, missing registration/settings, tenant scope, no official GPA');

const sample=renderNebBlankGrade11Design();assert.equal(sample.layoutOnly,true);assert.match(sample.html,/0011[\s\S]*2.25[\s\S]*0012[\s\S]*0.75/);assert.match(sample.html,/Extra Credit Subject/);assert.match(sample.html,/NOT VALID FOR OFFICIAL USE/);assert.match(sample.html,/@media print\{body\{display:none!important/);
console.log('PASS NEB blank Grade XI reference and private student component sheet, no official GPA or print');

console.log('PASS Grade 11/12 school-configured 1st/2nd/3rd terminal totals, indicative grades, absence, missing assignments and private sheet');

console.log('PASS NEB incomplete Draft inventory and exact independent Excel registration/credit comparison, candidate GPA only, no official authorization');

console.log('PASS NEB exact assignment-only saved Draft and historical full-class compatibility; foreign roster or wrong totals blocked');
