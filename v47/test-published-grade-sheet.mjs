import assert from 'node:assert/strict';
import {finalSheet,publishedVersion} from './published-grade-sheet.mjs';
import {combineTerminalGradeSheets} from './iemis-grade-sheet-print-preview.mjs';
import {prepareConfiguredGradeReview} from './configured-grade-review.mjs';
import {studentStates,classProblem} from './native-online-result-view.mjs';
const schoolId='12345678',components=[{key:'theory',name:'Theory',fullMarks:50}];
const students=[{id:'a',nameEnglish:'Anita Rai',rollNo:1},{id:'b',nameEnglish:'Bimal Karki',rollNo:2},{id:'c',name:'सीता राई',rollNo:3}].map(s=>({...s,schoolId,class:'7',active:true}));
const subjects=[{id:'m',schoolId,class:'7',name:'Mathematics',creditHour:5,active:true}];
let report;
try{report=prepareConfiguredGradeReview({schoolId,school:{nameEnglish:'Test School',nameNepali:'',addressEnglish:'',addressNepali:''},classNo:'7',term:'1st',students,subjects,registeredSubjects:subjects,bySubject:new Map([['m',{components,entries:students.map((s,i)=>({studentId:s.id,isAbsent:false,totalObtained:30+i,values:{theory:30+i}}))}]])})}catch(e){console.log('fixture',e.message)}
assert(report,'configured report');
const draft=report.printFor('a');assert.match(draft.html,/UNAPPROVED PREVIEW/);
const one=finalSheet(report,['a'],()=>report.printFor('a'));
assert.doesNotMatch(one.html,/UNAPPROVED|NOT VALID|Result Code/);assert.match(one.html,/Anita Rai/);assert.match(one.html,/Published by the school\./);
const pair=()=>combineTerminalGradeSheets(id=>report.printFor(id),['a','b'],'1st'),two=finalSheet(report,['a','b'],pair);
assert.doesNotMatch(two.html,/UNAPPROVED|NOT VALID|Result Code/);assert.equal((two.html.match(/<main class="sheet"/g)??[]).length,2);assert.match(two.html,/terminal-pair/);assert.match(two.html,/Anita Rai[\s\S]*Bimal Karki/);
// A student who is not complete keeps the marked draft.
const refusing={printFor:(id,o)=>{if(o?.published)throw Error('Complete marks required');return draft}};
assert.equal(finalSheet(refusing,['a'],()=>draft),draft);
const api=d=>({doc:(...p)=>p.slice(1).join('/'),getDocFromServer:async p=>{assert.equal(p,'schools/'+schoolId+'/released_exam_catalog/current');return {exists:()=>!!d,data:()=>d}}});
const at=d=>publishedVersion({db:{},api:api(d),schoolId,classId:'7',term:'1st'});
assert.equal(await at({schoolId,active:true,versions:{'2083_7_1st':'v2'}}),'v2');assert.equal(await at({schoolId,active:true,versions:{'2083_8_1st':'v1'}}),null);
assert.equal(await at({schoolId:'99999999',active:true,versions:{'2083_7_1st':'v2'}}),null);assert.equal(await at(null),null);
assert.deepEqual(studentStates(report).map(s=>[s.name,s.ready,s.reason]),[['Anita Rai',true,''],['Bimal Karki',true,''],['सीता राई',false,'अङ्ग्रेजी नाम छैन']]);
assert.match(classProblem({code:'smss/report-reviewed-save-missing'}),/Marks Entry/);
console.log('PASS final Grade Sheet only after publication, for one and two students; online result student states');
