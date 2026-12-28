import assert from 'node:assert/strict';
import {compareWithLedger,unplacedRecords} from './earlier-marks-compare.mjs';
const context={schoolId:'300000001',classId:'7',subjectId:'social',examId:'1st'},components=[{key:'p',name:'Participation',fullMarks:3},{key:'w',name:'Practical',fullMarks:16},{key:'t',name:'Terminal',fullMarks:6}];
const rec=(studentId,v,more={})=>({schoolId:'300000001',class:'7',term:'1st',subjectId:'social',subject:'Social Studies',academicYear:'2083',examId:'e1',studentId,isAbsent:!v,scores:components.map((c,i)=>({name:c.name,fullMarks:c.fullMarks,obtained:v?v[i]:null})),totalObtained:v?v.reduce((a,b)=>a+b,0):0,totalFullMarks:25,...more});
const records=[rec('a',[3,12,5]),rec('b',[2,10,4]),rec('c',null),rec('d',[1,8,3]),rec('gone',[3,3,3])],inClass=new Set(['a','b','c','d']);
const entry=(studentId,v)=>({studentId,isAbsent:!v,values:v?{p:v[0],w:v[1],t:v[2]}:{}});
const ledger={components,draft:{entries:[entry('a',[3,12,5]),entry('b',null),entry('c',null)]}};
const r=compareWithLedger({context,records,ledger,inClass});
assert.deepEqual([r.old,r.here,r.same,r.different.map(d=>[d.studentId,d.here]),r.missing.map(x=>x.studentId),r.outside.map(x=>x.studentId)],[5,3,2,[['b','Absent']],['d'],['gone']]);
// Teacher rows are a map; nothing saved here means everything is missing; no old mark is a zero, not an error.
assert.equal(compareWithLedger({context,records,ledger:{components,draft:{entries:{a:entry('a',[3,12,5])}}},inClass}).same,1);
assert.equal(compareWithLedger({context,records,ledger:null,inClass}).missing.length,4);
assert.deepEqual((({old,here,same})=>[old,here,same])(compareWithLedger({context,records:[],ledger,inClass})),[0,3,0]);
assert.deepEqual(unplacedRecords([...records,rec('a',null,{term:undefined,termKey:'odd'}),rec('b',null,{class:'Seven'})],['7'],['1st']),[{classId:'7',subject:'Social Studies',term:'odd',records:1},{classId:'Seven',subject:'Social Studies',term:'1st',records:1}]);
console.log('PASS earlier marks beside the marks here: same, different, missing, students gone, class or term not known');
