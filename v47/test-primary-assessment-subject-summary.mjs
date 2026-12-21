import assert from 'node:assert/strict';
import {readCanonicalCdcSubjectSummary} from './primary-assessment-canonical-reader.mjs';
import {upperAssessmentGrade} from './primary-assessment-percentage.mjs';
// CDC "Summative Learning Achievement Assessment Record": per unit NLA, NLA×4, obtained, %, grade; after-support overrides regular.
const docs=new Map([
 ['schools/300160001',{id:'300160001',active:true}],
 ['schools/300160001/members/teacherA',{uid:'teacherA',schoolId:'300160001',role:'teacher',active:true}],
 ['schools/300160001/subjects/eng',{schoolId:'300160001',name:'English',class:'4',active:true}],
 ['schools/300160001/students/s1',{schoolId:'300160001',class:'4',section:'',active:true,nameEnglish:'Sita Rai'}],
 ['schools/300160001/teacher_assignments/300160001:teacherA:4:eng',{schoolId:'300160001',uid:'teacherA',classId:'4',subjectId:'eng',active:true}],
]);
let observations=[],queries=0;
const api={doc:(_d,...p)=>({path:p.join('/')}),getDocFromServer:async r=>({exists:()=>docs.has(r.path),data:()=>docs.get(r.path)}),
 collection:(_d,...p)=>({path:p.join('/')}),where:(f,o,v)=>({f,o,v}),limit:v=>({limit:v}),query:(c,...f)=>({path:c.path,f}),
 getDocsFromServer:async q=>{queries++;assert.ok(q.f.some(x=>x.f==='schoolId'));assert.ok(q.f.some(x=>x.f==='studentId'&&x.v==='s1'));return {docs:observations.map((d,i)=>({id:'o'+i,data:()=>d}))}}};
const rows=(n,p)=>Array.from({length:n},(_,i)=>({title:p+i}));
const model={schoolId:'300160001',grade:'4',subjectId:'eng',subjectName:'English',key:'english',writeAuthorized:false,officialAssessmentApproved:false,students:[{id:'s1',name:'Sita Rai'}],
 themes:[{theme:'U1',count:7,fullMarks:28,sourceRows:rows(7,'a')},{theme:'U2',count:5,fullMarks:20,sourceRows:rows(5,'b')}]};
const gradeFor=(sum,n)=>upperAssessmentGrade(sum/(4*n)*100).letter;
const args={db:{},api,auth:{currentUser:{uid:'teacherA'}},actor:{uid:'teacherA',schoolId:'300160001',role:'teacher',active:true},model,studentId:'s1',assertCurrent:()=>{},gradeFor};
const obs=(unit,topic,level,stage,t)=>({unit,topic,level,stage,date:'2083-09-0'+t,createdAt:{seconds:t}});
// Unit 1: CDC sample 3,4,4,3,4,3,4 = 25 → 89.29% A; one row improved after support (regular 2 → support 3).
observations=[...[3,4,4,3,4,3,4].map((l,i)=>obs('U1','a'+i,i===0?2:l,'regular',1)),obs('U1','a0',3,'support',2),obs('U2','b0',4,'regular',1)];
const r=await readCanonicalCdcSubjectSummary(args);
assert.equal(queries,1);
assert.deepEqual([r.units[0].nla,r.units[0].fullMarks,r.units[0].obtained,r.units[0].complete,r.units[0].grade],[7,28,25,true,'A']);
assert.equal(r.units[0].percentage.toFixed(2),'89.29');
assert.deepEqual([r.units[1].obtained,r.units[1].rated,r.units[1].complete,r.units[1].grade],[4,1,false,'']);
assert.deepEqual([r.total.nla,r.total.fullMarks,r.total.obtained,r.total.complete],[12,48,29,false]);
await assert.rejects(()=>readCanonicalCdcSubjectSummary({...args,model:{...model,key:'serophero'}}),/indicator/);
await assert.rejects(()=>readCanonicalCdcSubjectSummary({...args,actor:{...args.actor,role:'viewer'}}),/scope required/);
console.log('V47 CDC subject summary: unit NLA/Full/Obtained/%/Grade, after-support overrides regular, one read');
