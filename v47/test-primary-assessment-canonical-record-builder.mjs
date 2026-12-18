import assert from 'node:assert/strict';
import {buildCanonicalCdcRecords} from './primary-assessment-canonical-record-builder.mjs';

const base={schoolId:'300160001',grade:'4',subjectId:'math',subjectName:'Mathematics',key:'mathematics',
 writeAuthorized:false,officialAssessmentApproved:false,students:[{id:'s1'}],
 themes:[{theme:'Geometry',en:'Geometry',count:2,fullMarks:8,sourceRows:[
  {title:'Measure angles',titleEn:'Measure angles'},
  {title:'Identify shapes',titleEn:'Identify shapes'}
 ]}]};
const ordinary=buildCanonicalCdcRecords({model:base,themeIndex:0,ratings:'3_',date:'2083-08-10',
 rowDates:'2083-08-102083-08-11',stage:'regular',remarks:['Observed','']});
assert.equal(ordinary.length,1);
assert.throws(()=>buildCanonicalCdcRecords({model:base,themeIndex:0,ratings:'3_',date:'2083-08-10',
 rowDates:'2083-08-102083-08-11',stage:'regular',remarks:['Observed',''],
 previousRatings:'3_',previousDate:'2083-08-10',previousRowDates:'2083-08-102083-08-11',previousRemarks:['Observed','']}),/No changed assessment outcomes/);
assert.throws(()=>buildCanonicalCdcRecords({model:base,themeIndex:0,ratings:'_3',date:'2083-08-10',previousRatings:'33',previousDate:'2083-08-10'}),/cannot be erased/);
assert.deepEqual(ordinary[0],{kind:'observation',unit:'Geometry',unitEn:'Geometry',
 topic:'Measure angles',topicAlt:'Measure angles',date:'2083-08-10',level:3,
 method:'',evidence:'',feedback:'Observed',stage:'regular'});
const methodOnly=buildCanonicalCdcRecords({model:base,themeIndex:0,ratings:'3_',date:'2083-08-10',
 rowDates:'2083-08-102083-08-11',stage:'regular',remarks:['Observed',''],previousRatings:'3_',
 previousDate:'2083-08-10',previousRowDates:'2083-08-102083-08-11',previousRemarks:['Observed',''],
 previousMethods:['Old tool',''],methods:['New tool','']});
assert.equal(methodOnly.length,1,'Method-only edits must create a canonical correction');
assert.equal(methodOnly[0].method,'New tool');
const retainedMethod=buildCanonicalCdcRecords({model:base,themeIndex:0,ratings:'4_',date:'2083-08-10',
 rowDates:'2083-08-102083-08-11',stage:'regular',remarks:['Observed',''],previousRatings:'3_',
 previousDate:'2083-08-10',previousRowDates:'2083-08-102083-08-11',previousRemarks:['Observed',''],
 previousMethods:['Saved tool','']});
assert.equal(retainedMethod[0].method,'Saved tool');
assert.throws(()=>buildCanonicalCdcRecords({model:base,themeIndex:0,ratings:'4_',date:'2083-08-10',
 methods:['x'.repeat(181),'']}),/Invalid V46 assessment worksheet values/);

const lower={...base,grade:'2',key:'serophero',themes:[
 {theme:'Family',en:'Family',count:1,scoreBlocks:1,fullMarks:4,sourceRows:[{title:'Family',indicators:['a','b','c','d'],tools:['x','y','z','w']}]},
 {theme:'Community',en:'Community',count:2,scoreBlocks:2,fullMarks:8,sourceRows:[
  {title:'Help',indicators:['a','b','c','d'],tools:['1','2','3','4']},
  {title:'Care',indicators:['a','b','c','d'],tools:['5','6','7','8']}
 ]}
]};
const binary=buildCanonicalCdcRecords({model:lower,themeIndex:1,stage:'support',ratings:'10_1____',date:'2083-08-12',
 rowDates:'2083-08-122083-08-13'});
assert.equal(binary.length,1);
assert.equal(binary[0].outcomeId,'cdc2076-g2-2');
assert.deepEqual(binary[0].indicators,[true,false,false,true]);
assert.equal(binary[0].stage,'support');
assert.throws(()=>buildCanonicalCdcRecords({model:lower,themeIndex:1,stage:'support',ratings:'10_1____',date:'2083-08-12',previousRatings:'1101____',previousDate:'2083-08-12'}),/cannot be erased/);
assert.equal(binary[0].usedTools,undefined,'V46 tool fields remain blank until the teacher enters them');
const editedTools=buildCanonicalCdcRecords({model:lower,themeIndex:1,stage:'support',ratings:'11_1____',date:'2083-08-12',
 rowDates:'2083-08-122083-08-13',usedTools:['custom 1','','custom 3','','','','','']});
assert.deepEqual(editedTools[0].usedTools,['custom 1','','custom 3','']);
const retainedTools=buildCanonicalCdcRecords({model:lower,themeIndex:1,stage:'support',ratings:'11_1____',date:'2083-08-12',
 rowDates:'2083-08-122083-08-13',previousRatings:'10_1____',previousDate:'2083-08-12',
 previousRowDates:'2083-08-122083-08-13',previousUsedTools:['saved 1','','saved 3','','','','','']});
assert.deepEqual(retainedTools[0].usedTools,['saved 1','','saved 3','']);
const toolOnlyChange=buildCanonicalCdcRecords({model:lower,themeIndex:1,stage:'support',ratings:'10_1____',date:'2083-08-12',
 rowDates:'2083-08-122083-08-13',previousRatings:'10_1____',previousDate:'2083-08-12',
 previousRowDates:'2083-08-122083-08-13',previousUsedTools:['saved 1','','saved 3','','','','',''],
 usedTools:['changed tool','','saved 3','','','','','']});
assert.equal(toolOnlyChange.length,1,'Tool-only edits must create a canonical correction');
assert.equal(toolOnlyChange[0].usedTools[0],'changed tool');

assert.throws(()=>buildCanonicalCdcRecords({model:lower,themeIndex:1,stage:'support',ratings:'11_1____',date:'2083-08-12',
 usedTools:['x'.repeat(201),'','','','','','','']}),/Invalid V46 assessment worksheet values/);

assert.throws(()=>buildCanonicalCdcRecords({model:lower,themeIndex:1,stage:undefined,ratings:'10_1____',date:'2083-08-12'}),/Serofero stage required/);
assert.throws(()=>buildCanonicalCdcRecords({model:base,themeIndex:0,ratings:'__',date:'2083-08-10'}),/Invalid V46 assessment worksheet values/);
console.log('PASS canonical CDC record builder: V46 ordinary fields, row dates, remarks, four-indicator mapping and outcome IDs');
