import assert from 'node:assert/strict';
import {readCanonicalCdcWorksheet} from './primary-assessment-canonical-reader.mjs';

const docs=new Map([
 ['schools/300160001',{id:'300160001',active:true}],
 ['schools/300160001/members/teacherA',{uid:'teacherA',schoolId:'300160001',role:'teacher',active:true}],
 ['schools/300160001/subjects/math',{schoolId:'300160001',name:'Mathematics',class:'4',active:true}],
 ['schools/300160001/students/s1',{schoolId:'300160001',class:'4',section:'A',active:true}],
 ['schools/300160001/teacher_assignments/300160001:teacherA:4:math',{schoolId:'300160001',uid:'teacherA',classId:'4',subjectId:'math',active:true}],
]);
const results=new Map();
const api={
 doc:(_db,...parts)=>({path:parts.join('/')}),
 getDocFromServer:async ref=>({exists:()=>docs.has(ref.path),data:()=>docs.get(ref.path)}),
 collection:(_db,...parts)=>({path:parts.join('/')}),
 where:(field,op,value)=>({field,op,value}),
 limit:value=>({limit:value}),
 query:(collection,...filters)=>({path:collection.path,filters}),
 getDocsFromServer:async query=>({docs:results.get(query.path)??[]})
};
const args={
 db:{},api,auth:{currentUser:{uid:'teacherA'}},
 actor:{uid:'teacherA',schoolId:'300160001',role:'teacher',active:true},
 model:{schoolId:'300160001',grade:'4',subjectId:'math',subjectName:'Mathematics',key:'mathematics',
  writeAuthorized:false,officialAssessmentApproved:false,students:[{id:'s1'}],
  themes:[{theme:'Geometry',en:'Geometry',count:1,fullMarks:4,sourceRows:[{title:'Measure angles'}]}]},
 studentId:'s1',themeIndex:0,assertCurrent:()=>{}
};
results.set('schools/300160001/cdc_observations',[{id:'obs1',data:()=>({
 schoolId:'300160001',studentId:'s1',className:'4',section:'A',subjectId:'math',subject:'Mathematics',
 academicYear:'2083',unit:'Geometry',topic:'Measure angles',date:'2083-08-10',level:3,method:'Observation tool',feedback:'Observed'
})}]);
const ordinary=await readCanonicalCdcWorksheet(args);
assert.equal(ordinary.ratings,'3');
assert.equal(ordinary.date,'2083-08-10');
assert.equal(ordinary.remarks,'Observed');
assert.deepEqual(ordinary.methods,['Observation tool']);
assert.equal(ordinary.hasCanonicalRecords,true);
assert.equal(api.query({path:'x'}).path,'x');
await assert.rejects(()=>readCanonicalCdcWorksheet({...args,actor:{...args.actor,role:'viewer'}}),/scope required/);

docs.set('schools/300160001/subjects/sero',{schoolId:'300160001',name:'Our Surroundings',class:'2',active:true});
docs.set('schools/300160001/students/s2',{schoolId:'300160001',class:'2',section:'B',active:true});
docs.set('schools/300160001/teacher_assignments/300160001:teacherA:2:sero',{schoolId:'300160001',uid:'teacherA',classId:'2',subjectId:'sero',active:true});
results.set('schools/300160001/cdc_serofero_indicators',[{id:'ind1',data:()=>({
 schoolId:'300160001',studentId:'s2',className:'2',section:'B',subjectId:'sero',subject:'Our Surroundings',
 academicYear:'2083',unit:'Family',outcomeId:'cdc2076-g2-1',stage:'regular',date:'2083-08-11',
 indicators:[true,false,true,false],usedTools:['custom one','','custom three','']
})}]);
const sero=await readCanonicalCdcWorksheet({...args,model:{schoolId:'300160001',grade:'2',subjectId:'sero',subjectName:'Our Surroundings',key:'serophero',writeAuthorized:false,officialAssessmentApproved:false,
 students:[{id:'s2'}],themes:[{theme:'Family',en:'Family',count:1,scoreBlocks:1,fullMarks:4,
 sourceRows:[{title:'Family',indicators:['a','b','c','d'],tools:['source one','source two','source three','source four']}]}]},
 studentId:'s2',themeIndex:0,stage:'regular'});
assert.equal(sero.ratings,'1010');
assert.deepEqual(sero.usedTools,['custom one','','custom three','']);
console.log('PASS canonical CDC reader: verified teacher assignment, V46 observation and editable Serofero tool mapping, and role denial');
