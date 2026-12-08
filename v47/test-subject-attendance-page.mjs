import assert from 'node:assert/strict';
import {saveSubjectAttendancePage} from './subject-attendance-page.mjs';
const schoolId='11111001',actor={schoolId,uid:'admin',role:'school_admin',active:true},expected={classId:'1',subjectId:'math',date:'2026-12-08'},entries=['s1','s2'].map(studentId=>({...expected,studentId,status:'leave',remark:'',expectedRevision:0}));
let calls=0,seen=[];
const args={schoolId,actor,expected,entries,assertCurrent:()=>{},verify:async()=>{},save:async({input})=>{calls++;return {...input,revision:1}},onSaved:r=>seen.push(r.studentId)};
assert.deepEqual(await saveSubjectAttendancePage(args),{saved:2,total:2});assert.deepEqual(seen,['s1','s2']);
for(const bad of [[entries[0],entries[0]],[entries[0],{...entries[1],classId:'2'}],[],Array.from({length:26},(_,i)=>({...entries[0],studentId:'s'+i}))]){const n=calls;await assert.rejects(saveSubjectAttendancePage({...args,entries:bad}));assert.equal(calls,n)}
await assert.rejects(saveSubjectAttendancePage({...args,actor:{...actor,role:'viewer'}}),/Verified/);
let attempted=0;
await assert.rejects(saveSubjectAttendancePage({...args,save:async({input})=>{if(++attempted===2)throw Error('stale');return {...input,revision:1}}}),/Confirmed 1\/2/);
assert.equal(attempted,2);
console.log('PASS subject attendance page: exact scope, unique rows, bounded 25, Viewer denial and partial commit disclosure');
