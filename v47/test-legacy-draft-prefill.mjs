import assert from 'node:assert/strict';
import {prepareLegacyDraftPrefill,legacyDraftPrefillStatus} from './legacy-draft-prefill.mjs';
const scope={schoolId:'300160003',classId:'9',subjectId:'math',examId:'1st'};
const settings={...scope,active:true,components:[{key:'p',name:'Participation',fullMarks:3},{key:'q',name:'Practical/Project',fullMarks:16}]};
const row={studentId:'s1',academicYear:'2083',examId:'old1',isAbsent:false,scores:[{name:'Participation',fullMarks:3,obtained:0},{name:'Practical/Project',fullMarks:16,obtained:15}],totalObtained:15,totalFullMarks:19};
const history={schoolId:scope.schoolId,classId:scope.classId,subjectId:scope.subjectId,term:scope.examId,readOnly:true,publicationAllowed:false,rows:[row]};
const args={history,settings,studentIds:['s1','s2']};
assert.deepEqual(prepareLegacyDraftPrefill(args).entries,[{studentId:'s1',isAbsent:false,values:{p:0,q:15}}]);
const changed=r=>prepareLegacyDraftPrefill({...args,history:{...history,rows:r}});
assert.equal(changed([{...row,totalObtained:16}]).loaded,0);
assert.equal(changed([{...row,academicYear:'2082'}]).loaded,0);
assert.equal(changed([{...row,scores:[{...row.scores[0],fullMarks:4},row.scores[1]]}]).loaded,0);
assert.equal(changed([{...row,studentId:'other'}]).loaded,0);
assert.equal(changed([row,{...row,studentId:'s2',examId:'old2'}]).loaded,0);
assert.throws(()=>changed([row,row]),/Duplicate/);
assert.throws(()=>prepareLegacyDraftPrefill({...args,history:{...history,schoolId:'99999'}}),/scope/);
const restored={entries:[{studentId:'s1',isAbsent:false,values:{p:3,q:16}}]};
assert.equal(prepareLegacyDraftPrefill({...args,restored}).entries,restored.entries);
const primarySettings={...settings,classId:'1',components:[{key:'c',name:'No. of Learning Achievement',fullMarks:10},{key:'g',name:'Obtained Learning Achievement',fullMarks:40}]};
const primaryRow={...row,scores:[{name:'No. of Learning Achievement',fullMarks:5,obtained:5},{name:'Full Marks',fullMarks:20,obtained:null},{name:'Obtained Learning Achievement',fullMarks:20,obtained:0}],totalObtained:0,totalFullMarks:20};
const primaryArgs={...args,settings:primarySettings,history:{...history,classId:'1',rows:[primaryRow]}};
assert.deepEqual(prepareLegacyDraftPrefill(primaryArgs).entries[0].values,{c:5,g:0});
assert.equal(prepareLegacyDraftPrefill({...primaryArgs,history:{...primaryArgs.history,rows:[{...primaryRow,totalFullMarks:40}]}}).loaded,0);
console.log('PASS migrated mark prefill: exact components, primary count, zero, distinct exams, saved-draft priority, tenant and totals');

for(const invalid of [undefined,null,'false','true',0,1]){
 assert.throws(()=>changed([{...row,isAbsent:invalid}]),/Original attendance status not verified/);
}
const absentRow={...row,isAbsent:true,scores:row.scores.map(s=>({...s,obtained:null})),totalObtained:null};
assert.deepEqual(changed([absentRow]).entries,[{studentId:'s1',isAbsent:true,values:{}}]);
assert.equal(changed([{...absentRow,scores:row.scores}]).loaded,0);
console.log('PASS prefill preserves verified absent rows and rejects ambiguous absence indicators without inventing marks');

assert.match(legacyDraftPrefillStatus(changed([row]),2),/1 विद्यार्थीको अङ्क भरियो। कक्षामा कुल 2 विद्यार्थी। 1 विद्यार्थीको अङ्क भर्न बाँकी/);
assert.match(legacyDraftPrefillStatus(changed([]),2),/2 विद्यार्थीको अङ्क भर्न बाँकी.*पुराना अङ्क भेटिएनन्/);
assert.match(legacyDraftPrefillStatus(changed([row,{...row,studentId:'other'}]),2),/1 विद्यार्थीको अङ्क भर्न बाँकी। 1 पुराना अभिलेख/);
assert.match(legacyDraftPrefillStatus(changed([absentRow,{...row,studentId:'s2'}]),2),/0 विद्यार्थीको अङ्क भर्न बाँकी/);
assert.throws(()=>legacyDraftPrefillStatus({loaded:3,skipped:0},2),/Invalid prefill progress/);
console.log('PASS shared Nepali prefill progress distinguishes missing pupils from skipped records without marking them absent');

 // Match the original V46 IEMIS absence encoding without inventing a count
 // or accepting a present, incomplete or contradictory zero-count record.
 {
  const zeroAbsent={...primaryRow,isAbsent:true,scores:primaryRow.scores.map(s=>({...s,fullMarks:0,obtained:null})),totalFullMarks:0,totalObtained:0};
  const prefill=r=>prepareLegacyDraftPrefill({...primaryArgs,history:{...primaryArgs.history,rows:[r]}});
  const before=structuredClone(zeroAbsent);
  assert.deepEqual(prefill(zeroAbsent).entries,[{studentId:'s1',isAbsent:true,values:{}}]);
  assert.deepEqual(zeroAbsent,before);
  assert.equal(prefill({...zeroAbsent,isAbsent:false,scores:zeroAbsent.scores.map((s,i)=>({...s,obtained:i===1?null:0}))}).loaded,0);
  assert.equal(prefill({...zeroAbsent,totalFullMarks:4}).loaded,0);
  assert.equal(prefill({...zeroAbsent,totalObtained:1}).loaded,0);
  assert.equal(prefill({...zeroAbsent,scores:[{...zeroAbsent.scores[0],obtained:0},...zeroAbsent.scores.slice(1)]}).loaded,0);
  assert.equal(prefill({...zeroAbsent,scores:[...zeroAbsent.scores.slice(0,2),{...zeroAbsent.scores[2],obtained:0}]}).loaded,0);
  assert.equal(prefill({...zeroAbsent,scores:[zeroAbsent.scores[0],{...zeroAbsent.scores[1],fullMarks:4},zeroAbsent.scores[2]]}).loaded,0);
  assert.equal(prefill({...zeroAbsent,scores:zeroAbsent.scores.slice(0,2)}).loaded,0);
  assert.equal(prefill({...zeroAbsent,scores:[...zeroAbsent.scores,zeroAbsent.scores[2]]}).loaded,0);
  console.log('PASS verified V46 zero-count absence encoding; present zero count and inconsistent historical values remain review-only');
 }
