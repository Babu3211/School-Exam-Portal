import assert from 'node:assert/strict';
import {previewV46MarkSummaries,classReportExamOptions} from './mark-summary-preview.mjs';
const rows={exams:[{id:'e1'},{id:'e2'}],marks:[
 {id:'m1',studentId:'s1',examId:'e1',className:'Class 1',subject:'Math',scores:[{name:'No. of Learning Achievement',obtained:10},{name:'Obtained Learning Achievement',obtained:32}]},
 {id:'m2',studentId:'s2',examId:'e1',className:'Class 1',subject:'Math',scores:[]},
 {id:'m3',studentId:'s3',examId:'e2',className:'Class 1',subject:'Math',scores:[]},
 {id:'m4',studentId:'s4',examId:'e1',className:'Class 2',subject:'Math',scores:[]}
]};
const preview=previewV46MarkSummaries(rows,{classNo:1,examId:'e1'});
assert.equal(preview.records.length,2);
assert.equal(preview.completeCount,1);
assert.equal(preview.records[0].grade,'A');
assert.equal(preview.records[0].full,40);
assert.equal(preview.publicationAllowed,false);
assert.equal(preview.official,false);
assert.ok(Object.isFrozen(preview.records)&&Object.isFrozen(preview.records[0]));
assert.throws(()=>previewV46MarkSummaries(rows,{classNo:13,examId:'e1'}),/Verified class/);
const senior={...rows,marks:[...rows.marks,{id:'m11',studentId:'s11',examId:'e1',class:'Class 11',subject:'Computer',scores:[]},{id:'m12',studentId:'s12',examId:'e1',class:'12',subject:'Computer',scores:[]}]};
assert.equal(previewV46MarkSummaries(senior,{classNo:11,examId:'e1'}).records[0].studentId,'s11');
assert.equal(previewV46MarkSummaries(senior,{classNo:12,examId:'e1'}).records[0].studentId,'s12');
assert.equal(previewV46MarkSummaries(senior,{classNo:11,examId:'e1'}).official,false);
assert.throws(()=>previewV46MarkSummaries(rows,{classNo:1}),/Verified class/);
assert.throws(()=>previewV46MarkSummaries(rows,{classNo:1,examId:'other-school-exam'}),/verified school report snapshot/);
console.log('V47 read-only mark summary preview tests passed');

const historical={exams:[{id:'1st',term:'1st'},{id:'old5a',class:'5',term:'1st',termKey:'first',academicYear:2083,examName:'First'},{id:'old5b',className:'Class 5',term:'1st',academicYear:'2083',examName:'First'},{id:'old6',class:'6',term:'1st',academicYear:2083},{id:'empty5',class:'5',term:'final'}],marks:[
 {id:'a',examId:'old5a',class:'5',studentId:'s1',subject:'Math',scores:[]},
 {id:'b',examId:'old5b',className:'Class 5',studentId:'s1',subject:'Math',scores:[]},
 {id:'c',examId:'old6',class:'6',studentId:'s2',subject:'Math',scores:[]}
]};
const options=classReportExamOptions(historical,5);
assert.deepEqual(options.map(x=>x.id).sort(),['empty5','old5a','old5b']);
assert.equal(options.filter(x=>x.count===1).length,2);
assert.notEqual(options[0].label,options[1].label,'Identical term labels must distinguish original exams');
assert.ok(options[0].label.includes('2083'));
assert.equal(previewV46MarkSummaries(historical,{classNo:5,examId:'old5a'}).records.length,1,'Do not combine historical exams');
assert.equal(classReportExamOptions(historical,6)[0].id,'old6');
assert.deepEqual(classReportExamOptions(historical,0),[]);
assert.deepEqual(classReportExamOptions(historical,7),[]);
const canonical={...historical,marks:[...historical.marks,{id:'d',examId:'1st',class:'5',studentId:'s1',scores:[]}]};
assert.equal(classReportExamOptions(canonical,5).find(x=>x.id==='1st').count,1,'Actual canonical marks remain selectable');
console.log('PASS exact class exam choices, no invented term alias or merged historical marks');

// A recorded absence is not a zero or an inferred grade. Leave invalid input incomplete.
const mixed=previewV46MarkSummaries({...rows,marks:[...rows.marks,
 {...rows.marks[1],id:'m5',studentId:'s5',isAbsent:true},
 {...rows.marks[1],id:'m6',studentId:'s6',isAbsent:'true'},
 {...rows.marks[2],id:'m7',studentId:'s7',isAbsent:true}
]},{classNo:1,examId:'e1'});
assert.deepEqual(mixed.records.map(x=>[x.complete,x.absent]),[[true,false],[false,false],[false,true],[false,false]]);
assert.equal(mixed.absentCount,1);
assert.equal(mixed.completeCount,1);
assert.equal(mixed.records[2].grade,null);
assert.equal(mixed.records[2].obtained,null);
assert.equal(mixed.publicationAllowed,false);
