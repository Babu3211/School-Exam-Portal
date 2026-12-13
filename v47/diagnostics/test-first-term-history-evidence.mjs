import assert from 'node:assert/strict';
import {compareFirstTermHistory,prepareExactFirstTermSettingsCreation,verifyInstalledFirstTermSettings} from './first-term-history-evidence.mjs';
const schoolId='12345678';
const subjects=[{id:'s',fields:{schoolId,class:'9',name:'Science',active:true}}];
const settings=[{id:'old',fields:{schoolId,classGroup:'9-10',className:'9',subject:'Science',components:[{name:'Theory',fullMarks:50}],totalFullMarks:50}}];
const manifests=['6','7','8','9','10'].map(classId=>({id:classId,fields:{schoolId,classId,ids:classId==='9'?['p1']:[]}}));
const row={schoolId,class:'9',subject:'Science',subjectId:'s',term:'1st',termKey:'first',academicYear:'2083',examId:'oldExam',studentId:'p1',isAbsent:false,scores:[{name:'Theory',fullMarks:50,obtained:23}],totalObtained:23,totalFullMarks:50};
const exams=[{id:'oldExam',fields:{schoolId,class:'9',term:'1st',termKey:'first',academicYear:'2083',active:true}}];
const args={schoolId,subjects,settings,manifests,marks:[{id:'m1',fields:row}],exams};
const result=await compareFirstTermHistory(args);
assert.equal(result.completeCount,1);assert.equal(result.byClass[3].completeRosterMatch,1);assert.equal(result.writeAuthorized,false);
assert.deepEqual(result.reviewCandidates,[{classId:'9',subject:'Science',components:[{name:'Theory',fullMarks:50}],totalFullMarks:50}]);
assert.doesNotMatch(JSON.stringify(result),/p1|oldExam|old\"|studentId|subjectId|obtained|sourceId/);
assert.match(result.completeDigest,/^[a-f0-9]{64}$/);
const compare=async fields=>(await compareFirstTermHistory({...args,marks:[{id:'m1',fields}]})).byClass[3];
assert.equal((await compare({...row,totalFullMarks:49})).historyConflict,1);
assert.equal((await compare({...row,academicYear:'2082'})).historyConflict,1);
assert.equal((await compare({...row,examId:'missing'})).historyConflict,1);
assert.equal((await compareFirstTermHistory({...args,marks:[]})).byClass[3].noHistory,1);
assert.equal((await compareFirstTermHistory({...args,manifests:manifests.map(r=>r.id==='9'?{...r,fields:{...r.fields,ids:['p1','p2']}}:r)})).byClass[3].partialRosterMatch,1);
await assert.rejects(compareFirstTermHistory({...args,marks:[{id:'m1',fields:{...row,schoolId:'99999999'}}]}),/history inventory/);
console.log('PASS first-term history evidence: exact scope, totals, complete/partial roster, conflicts, no records, safe review candidate metadata, no writes');

const approved={...args,expectedDigest:result.completeDigest,expectedCount:1};
const plan=await prepareExactFirstTermSettingsCreation(approved);
assert.equal(plan.count,1);
assert.deepEqual(plan.createOnly,[{id:'9_s_1st',schoolId,classId:'9',subjectId:'s',examId:'1st',active:true,components:[{key:'component_1',name:'Theory',fullMarks:50}]}]);
assert.equal(plan.writeAuthorized,false);
assert.equal(plan.publicationAuthorized,false);
assert.equal(plan.sourceV46Compared,false);
assert.doesNotMatch(JSON.stringify(plan),/p1|oldExam|studentId|obtained|sourceId/);
await assert.rejects(prepareExactFirstTermSettingsCreation({...approved,expectedDigest:'0'.repeat(64)}),/plan changed/);
await assert.rejects(prepareExactFirstTermSettingsCreation({...approved,expectedCount:2}),/plan changed/);
await assert.rejects(prepareExactFirstTermSettingsCreation({...approved,expectedCount:6}),/bounded/);
await assert.rejects(prepareExactFirstTermSettingsCreation({...approved,marks:[]}),/plan changed/);
await assert.rejects(prepareExactFirstTermSettingsCreation({...approved,settings:[...settings,{id:'9_s_1st',fields:plan.createOnly[0]}]}),/plan changed/);
console.log('PASS exact create-only settings plan, stale or existing targets refused; no write authority');

const installedArgs={...approved,expectedScopes:[{classId:'9',subject:'Science'}],settings:[...settings,{id:plan.createOnly[0].id,fields:plan.createOnly[0]}]};
const installed=await verifyInstalledFirstTermSettings(installedArgs);
assert.equal(installed.verifiedCount,1);assert.deepEqual(installed.rows,[{classId:'9',subject:'Science',rosterCount:1,totalFullMarks:50}]);
assert.equal(installed.writeAuthorized,false);assert.equal(installed.publicationAuthorized,false);
assert.doesNotMatch(JSON.stringify(installed),/p1|studentId|obtained|sourceId|subjectId/);
await assert.rejects(verifyInstalledFirstTermSettings({...installedArgs,settings}),/missing or duplicated/);
await assert.rejects(verifyInstalledFirstTermSettings({...installedArgs,marks:[]}),/plan changed/);
const changed=structuredClone(installedArgs);changed.settings[1].fields.components[0].fullMarks=49;
await assert.rejects(verifyInstalledFirstTermSettings(changed),/differ from reviewed source/);
console.log('PASS installed Settings match original reviewed plan and complete historical roster; missing, altered or incomplete history refused; no writes');

 // Match the same verified aliases as the live historical marks reader.
 // Both directions must work without accepting a different subject or scale.
 for(const [current,previous] of [
  ['Health, Physical and Creative Arts','स्वास्थ्य शारीरिक तथा सिर्जनात्मक कला'],
  ['स्वास्थ्य शारीरिक तथा सिर्जनात्मक कला','Health, Physical and Creative Arts'],
  ['Social Studies and Human Values Education','सामाजिक अध्ययन तथा मानव मूल्य शिक्षा'],
  ['सामाजिक अध्ययन तथा मानव मूल्य शिक्षा','Social Studies and Human Values Education']
 ]){
  const klass='7';
  const input={schoolId,subjects:[{id:'s',fields:{schoolId,class:klass,name:current,active:true}}],
   settings:[{id:'old',fields:{schoolId,classGroup:'6-8',className:klass,subject:current,components:[{name:'Theory',fullMarks:50}],totalFullMarks:50}}],
   manifests:manifests.map(r=>({...r,fields:{...r.fields,ids:r.id===klass?['p1']:[]}})),
   exams:[{id:'oldExam',fields:{...exams[0].fields,class:klass}}],
   marks:[{id:'m1',fields:{...row,class:klass,subject:previous}}]};
  const snapshot=structuredClone(input);
  const actual=await compareFirstTermHistory(input);
  assert.equal(actual.completeCount,1);assert.equal(actual.writeAuthorized,false);
  assert.deepEqual(input,snapshot);
  for(const patch of [{subject:'Mathematics'},{totalFullMarks:49},{academicYear:'2082'}]){
   const mismatch=await compareFirstTermHistory({...input,marks:[{id:'m1',fields:{...input.marks[0].fields,...patch}}]});
   assert.equal(mismatch.completeCount,0);assert.equal(mismatch.byClass[1].historyConflict,1);
  }
 }
 console.log('PASS bilingual history evidence uses the same verified subject identity as the report reader, with unchanged scope and totals');
