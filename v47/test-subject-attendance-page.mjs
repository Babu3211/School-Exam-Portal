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

{
 const {boundedReadBatch}=await import('./bounded-read-batch.mjs');
 let running=0,peak=0;const started=[];
 const load=async n=>{started.push(n);running++;peak=Math.max(peak,running);try{await new Promise(r=>setTimeout(r,8-n));return n*2;}finally{running--}};
 assert.deepEqual(await boundedReadBatch([1,2,3,4,5,6,7],4,load,()=>{}),[2,4,6,8,10,12,14]);assert.equal(peak,4);assert.equal(running,0);
 started.length=0;await assert.rejects(boundedReadBatch([1,2,3,4,5],2,async n=>{if(n===1)throw Error('denied');return load(n)},()=>{}),/denied/);assert.deepEqual(started,[2]);assert.equal(running,0);
 let stale=false;started.length=0;await assert.rejects(boundedReadBatch([1,2,3,4],2,async n=>{const value=await load(n);stale=true;return value},()=>{if(stale)throw Error('stale')}),/stale/);assert.deepEqual(started,[1,2]);assert.equal(running,0);
 console.log('PASS ordered bounded parallel reads: cap, cancellation and draining');
}
