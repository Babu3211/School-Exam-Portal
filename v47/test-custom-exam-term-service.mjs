import assert from 'node:assert/strict';
import {createCustomSchoolExamTerm} from './custom-exam-term-service.mjs';
import {normalizeExamTermLabel,validateCustomExamTermDocument} from './custom-exam-term-schema.mjs';
import {requireActiveSchoolExamTerm,validateExamTermId} from './exam-term-identity.mjs';
import {prepareNewSubjectExamSettings,createNewSubjectExamSettings} from './create-subject-exam-settings.mjs';
import {prepareConfiguredGradeReview} from './configured-grade-review.mjs';
const schoolId='12345678',uid='admin_123';
assert.equal(normalizeExamTermLabel('Unit Test'),'unit test');
assert.equal(normalizeExamTermLabel('Unit\nTest'),'unit test');
assert.throws(()=>normalizeExamTermLabel('Unit'+String.fromCharCode(1)+'Test'),/Invalid exam term label/);
const session={schoolId,uid,role:'school_admin',authorization:'firestore-verified-read'};
const school={id:schoolId,active:true};
const member={uid,schoolId,role:'school_admin',active:true};
const timestamp={seconds:123};
let existing=[],termExists=false,labelExists=false,schoolState=school,memberState=member,writes=[];
const api={
 doc:(_db,...parts)=>parts.join('/'),
 collection:(_db,...parts)=>parts.join('/'),
 where:(field,op,value)=>({field,op,value}),
 query:(collection,filter)=>({collection,filter}),
 serverTimestamp:()=>timestamp,
 runTransaction:async(_db,fn)=>fn({
  get:async ref=>{
   if(typeof ref==='object'&&ref.collection){return {docs:existing.map((data,i)=>({id:String(i),data:()=>data}))};}
   const values={['schools/'+schoolId]:schoolState,['schools/'+schoolId+'/members/'+uid]:memberState,['schools/'+schoolId+'/exams/custom_123456789abc']:termExists?{schoolId,term:'custom_123456789abc'}:null,['schools/'+schoolId+'/exam_term_labels/unit test']:labelExists?{schoolId,labelKey:'unit test',normalizedLabel:'unit test',termId:'custom_123456789abc'}:null};
   const data=values[ref]??null;return {exists:()=>data!==null,data:()=>data};
  },
  set:(ref,data)=>writes.push({ref,data})
 })
};
const result=await createCustomSchoolExamTerm({db:{},api,session,termId:'custom_123456789abc',label:'Unit Test',order:5});
assert.deepEqual(result,{id:'custom_123456789abc',schoolId,label:'Unit Test',order:5,active:true,kind:'custom'});
assert.equal(writes.length,2);
assert.equal(writes[0].ref,'schools/'+schoolId+'/exams/custom_123456789abc');
assert.deepEqual(writes[0].data,{schoolId,term:'custom_123456789abc',label:'Unit Test',normalizedLabel:'unit test',labelKey:'unit test',order:5,kind:'custom',active:true,schemaVersion:1,createdAt:timestamp,createdBy:uid,updatedAt:timestamp,updatedBy:uid});
assert.equal(writes[1].ref,'schools/'+schoolId+'/exam_term_labels/unit test');
assert.deepEqual(writes[1].data,{schoolId,labelKey:'unit test',normalizedLabel:'unit test',termId:'custom_123456789abc',createdAt:timestamp,createdBy:uid});
writes=[];existing=[{schoolId,kind:'custom',label:'unit   test'}];
await assert.rejects(()=>createCustomSchoolExamTerm({db:{},api,session,termId:'custom_abcdefghijkl',label:' Unit Test ',order:1}),/Invalid exam term label/);
await assert.rejects(()=>createCustomSchoolExamTerm({db:{},api,session,termId:'custom_abcdefghijkl',label:'UNIT TEST',order:1}),/already exists/i);
assert.equal(writes.length,0);
existing=[];labelExists=true;
await assert.rejects(()=>createCustomSchoolExamTerm({db:{},api,session,termId:'custom_abcdefghijkl',label:'Unit Test',order:1}),/already exists/i);
assert.equal(writes.length,0,'Atomic label index collision must block duplicate term creation');
labelExists=false;termExists=true;
await assert.rejects(()=>createCustomSchoolExamTerm({db:{},api,session,termId:'custom_123456789abc',label:'Different',order:1}),/ID already exists/i);
termExists=false;schoolState={...school,active:false};
await assert.rejects(()=>createCustomSchoolExamTerm({db:{},api,session,termId:'custom_abcdefghijkl',label:'Different',order:1}),/School unavailable/);
schoolState=school;memberState={...member,role:'teacher'};
await assert.rejects(()=>createCustomSchoolExamTerm({db:{},api,session,termId:'custom_abcdefghijkl',label:'Different',order:1}),/membership unavailable/);
memberState=member;
for(const [termId,label,order] of [['1st','Other',1],['custom_short','Other',1],['custom_abcdefghijkl','',1],['custom_abcdefghijkl','Other',-1],['custom_abcdefghijkl','Other',10000]]){
 await assert.rejects(()=>createCustomSchoolExamTerm({db:{},api,session,termId,label,order}));
}
await assert.rejects(()=>createCustomSchoolExamTerm({db:{},api,session:{...session,authorization:'unverified'},termId:'custom_abcdefghijkl',label:'Different',order:1}),/permission/i);
assert.equal(writes.length,0,'Rejected transactions must not write');
console.log('PASS V47 transactional custom exam term creation, school membership, duplicate label and collision guards');

// Term identity must normalize real Unicode whitespace, not literal backslash-s.
assert.equal(normalizeExamTermLabel('  Midterm   Assessment  '),'midterm assessment');
assert.equal(normalizeExamTermLabel('Midterm\tAssessment'),'midterm assessment');
assert.equal(normalizeExamTermLabel('Ｍｉｄｔｅｒｍ'),'midterm');
const customId='custom_123456789abc';
assert.equal(validateExamTermId(customId),customId);
assert.throws(()=>validateExamTermId('custom_bad'),/Invalid custom/);
const customDoc={schoolId,term:customId,label:'Midterm Assessment',normalizedLabel:'midterm assessment',labelKey:'midterm assessment',order:3,kind:'custom',active:true,schemaVersion:1,createdAt:new Date(1),createdBy:uid,updatedAt:new Date(1),updatedBy:uid};
assert.equal(validateCustomExamTermDocument({id:customId,data:customDoc,schoolId}).active,true);
let txReads=0,termActive=true;
const termApi={doc:(_db,...parts)=>parts.join('/')};
const termTx={get:async ref=>{txReads++;if(ref==='schools/'+schoolId+'/exams/'+customId)return {exists:()=>termActive,data:()=>customDoc};assert.equal(ref,'schools/'+schoolId+'/exam_term_labels/midterm assessment');return {exists:()=>true,data:()=>({schoolId,labelKey:'midterm assessment',normalizedLabel:'midterm assessment',termId:customId,createdBy:uid})}}};
assert.equal((await requireActiveSchoolExamTerm({tx:termTx,api:termApi,db:{},schoolId,termId:customId})).id,customId);
termActive=false;await assert.rejects(()=>requireActiveSchoolExamTerm({tx:termTx,api:termApi,db:{},schoolId,termId:customId}),/missing or inactive/);
assert.equal(txReads,3,'inactive terms must fail before label-index lookup');

// Subject Settings may use a custom term only when the same Firestore transaction verifies its active document.
const customSettings=prepareNewSubjectExamSettings({schoolId,classId:'9',subjectId:'computer',examId:customId,components:[{key:'written',name:'Written',fullMarks:100}]});
assert.equal(customSettings.examId,customId);
let settingsWritten=0,termDocActive=true;
const settingsApi={doc:(_db,...parts)=>parts.join('/'),runTransaction:async(_db,callback)=>callback({
 get:async ref=>{
  if(ref==='schools/'+schoolId+'/subjects/computer')return {exists:()=>true,data:()=>({schoolId,class:'9',active:true})};
  if(ref==='schools/'+schoolId+'/exams/'+customId)return {exists:()=>termDocActive,data:()=>customDoc};
  if(ref==='schools/'+schoolId+'/exam_term_labels/midterm assessment')return {exists:()=>termDocActive,data:()=>({schoolId,labelKey:'midterm assessment',normalizedLabel:'midterm assessment',termId:customId,createdBy:uid})};
  return {exists:()=>false};
 },
 set:()=>{settingsWritten++}
})};
const customActor={uid,role:'school_admin',active:true,schoolId};
await createNewSubjectExamSettings({db:{},api:settingsApi,actor:customActor,settings:customSettings});
assert.equal(settingsWritten,1);
termDocActive=false;
await assert.rejects(()=>createNewSubjectExamSettings({db:{},api:settingsApi,actor:customActor,settings:customSettings}),/missing or inactive/);
assert.equal(settingsWritten,1,'Inactive or missing custom terms must never create Subject Settings');
console.log('PASS custom term identity normalization and transaction-gated Subject Settings integration');

// Custom-term grade review is a separate internal preview and requires the resolver's school-scoped term record.
const gradeSubject={id:'math',name:'Mathematics',creditHour:4,schoolId,class:'9',active:true};
const gradeStudent={id:'s1',nameEnglish:'Sample Student'};
const gradeComponents=[{key:'project',name:'Project',fullMarks:40},{key:'exam',name:'Examination',fullMarks:60}];
const gradeEntries=[{studentId:'s1',isAbsent:false,values:{project:30,exam:50},totalObtained:80}];
const resolvedTerm={id:customId,schoolId,label:'Midterm Assessment',order:3,active:true,kind:'custom'};
const gradeReview=prepareConfiguredGradeReview({schoolId,school:{nameEnglish:'Sample School'},classNo:'9',term:customId,resolvedTerm,students:[gradeStudent],subjects:[gradeSubject],bySubject:new Map([['math',{missing:false,components:gradeComponents,entries:gradeEntries}]])});
assert.equal(gradeReview.customTerm,true);assert.equal(gradeReview.termLabel,'Midterm Assessment');
assert.equal(gradeReview.summary.complete,true);assert.equal(gradeReview.previewOnly,true);
assert.equal(gradeReview.summary.rows[0].gpa,3.6,'Custom-term GPA must use the configured percentage grade point and subject credit');
assert.match(gradeReview.ledger.head,/GPA/);assert.match(gradeReview.ledger.body,/3\\.60/,'Custom-term GPA ledger must display the calculated value');
const printed=gradeReview.printFor('s1');assert.equal(printed.ready,true);assert.match(printed.html,/Midterm Assessment/);
const incompleteReview=prepareConfiguredGradeReview({schoolId,school:{nameEnglish:'Sample School'},classNo:'9',term:customId,resolvedTerm,students:[gradeStudent],subjects:[gradeSubject],bySubject:new Map([['math',{missing:true,components:gradeComponents,entries:[]}]])});
assert.equal(incompleteReview.summary.complete,false);
assert.equal(incompleteReview.summary.rows[0].gpa,null,'Missing subject marks must not produce a synthetic GPA');
assert.match(incompleteReview.ledger.body,/Missing/);
const absentReview=prepareConfiguredGradeReview({schoolId,school:{nameEnglish:'Sample School'},classNo:'9',term:customId,resolvedTerm,students:[gradeStudent],subjects:[gradeSubject],bySubject:new Map([['math',{missing:false,components:gradeComponents,entries:[{studentId:'s1',isAbsent:true,values:null,totalObtained:0}]}]])});
assert.equal(absentReview.summary.rows[0].gpa,null,'An absent student must not receive a synthetic GPA');
assert.equal(absentReview.printFor('s1').ready,false);
assert.throws(()=>prepareConfiguredGradeReview({schoolId,school:{nameEnglish:'Sample School'},classNo:'9',term:customId,students:[gradeStudent],subjects:[gradeSubject],bySubject:new Map()}),/verified exam term/);
console.log('PASS custom term grade ledger, weighted GPA, Missing/Absent handling and Grade Sheet preview remain read-only');
