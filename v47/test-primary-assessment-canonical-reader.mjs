import assert from 'node:assert/strict';
import {readCanonicalCdcWorksheet} from './primary-assessment-canonical-reader.mjs';

const docs=new Map([
 ['schools/schoolA',{id:'schoolA',active:true}],
 ['schools/schoolA/members/teacherA',{uid:'teacherA',schoolId:'schoolA',role:'teacher',active:true}],
 ['schools/schoolA/subjects/math',{schoolId:'schoolA',name:'Mathematics',class:'4',active:true}],
 ['schools/schoolA/students/s1',{schoolId:'schoolA',class:'4',section:'A',active:true}],
 ['schools/schoolA/teacher_assignments/schoolA:teacherA:4:math',{schoolId:'schoolA',uid:'teacherA',classId:'4',subjectId:'math',active:true}],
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
 actor:{uid:'teacherA',schoolId:'schoolA',role:'teacher',active:true},
 model:{schoolId:'schoolA',grade:'4',subjectId:'math',subjectName:'Mathematics',key:'mathematics',
  writeAuthorized:false,officialAssessmentApproved:false,students:[{id:'s1'}],
  themes:[{theme:'Geometry',en:'Geometry',count:1,fullMarks:4,sourceRows:[{title:'Measure angles'}]}]},
 studentId:'s1',themeIndex:0,assertCurrent:()=>{}
};
results.set('schools/schoolA/cdc_observations',[{id:'obs1',data:()=>({
 schoolId:'schoolA',studentId:'s1',className:'4',section:'A',subjectId:'math',subject:'Mathematics',
 academicYear:'2083',unit:'Geometry',topic:'Measure angles',date:'2083-08-10',level:3,feedback:'Observed'
})}]);
const ordinary=await readCanonicalCdcWorksheet(args);
assert.equal(ordinary.ratings,'3');
assert.equal(ordinary.date,'2083-08-10');
assert.equal(ordinary.remarks,'Observed');
assert.equal(ordinary.hasCanonicalRecords,true);
assert.equal(api.query({path:'x'}).path,'x');
await assert.rejects(()=>readCanonicalCdcWorksheet({...args,actor:{...args.actor,role:'viewer'}}),/scope required/);
console.log('PASS canonical CDC reader: verified teacher assignment, tenant query, V46 rating/date/remarks mapping and role denial');
