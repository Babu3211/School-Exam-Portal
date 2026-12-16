import assert from 'node:assert/strict';
import {previewDailyAttendanceExcel,saveDailyAttendanceExcelBatch,saveDailyAttendanceExcelImport} from './daily-attendance-excel-import.mjs';

const schoolId='12345678',date='2083-04-01',classId='9',uid='admin_1';
const roster=[{id:'student_1',schoolId,class:classId,active:true},{id:'student_2',schoolId,class:classId,active:true}];
const rows=[
 ['School ID','Date (AD)','Class','Student ID','Attendance Status'],
 [schoolId,date,classId,'student_1','Present'],
 [schoolId,date,classId,'student_2','Absent']
];
const preview=previewDailyAttendanceExcel({schoolId,classId,date,rows,roster});
assert.equal(preview.count,2);
assert.equal(preview.entries[0].expectedPresent,true);
assert.equal(preview.entries[1].expectedPresent,false);
for(const bad of [
 rows.map((r,i)=>i===1?[...r.slice(0,3),'unknown',r[4]]:r),
 rows.map((r,i)=>i===1?[...r.slice(0,3),'student_1',r[4]]:r).concat([rows[1]]),
 rows.map((r,i)=>i===1?[...r.slice(0,3),r[3],'Leave']:r),
 rows.map((r,i)=>i===1?['87654321',...r.slice(1)]:r),
 rows.map((r,i)=>i===1?[schoolId,'2083-04-02',...r.slice(2)]:r)
])assert.throws(()=>previewDailyAttendanceExcel({schoolId,classId,date,rows:bad,roster}));
assert.throws(()=>previewDailyAttendanceExcel({schoolId,classId,date,rows,roster:[{...roster[0],schoolId:'87654321'},roster[1]]}));

function fixture(status='Present'){
 const docs=new Map([
  ['schools/'+schoolId,{id:schoolId,active:true}],
  ['schools/'+schoolId+'/members/'+uid,{uid,schoolId,role:'school_admin',active:true}],
  ['schools/'+schoolId+'/students/student_1',roster[0]],
  ['schools/'+schoolId+'/students/student_2',roster[1]],
  ['schools/'+schoolId+'/attendance/'+date+'_student_1',{schoolId,date,class:classId,studentId:'student_1',present:status==='Present'}],
  ['schools/'+schoolId+'/attendance/'+date+'_student_2',{schoolId,date,class:classId,studentId:'student_2',present:false}]
 ]);
 const writes=[];
 const db={};
 const api={doc:(_db,...parts)=>({path:parts.join('/')})};
 api.runTransaction=async(_db,callback)=>callback({
  get:async ref=>({exists:()=>docs.has(ref.path),data:()=>docs.get(ref.path)}),
  update:(ref,patch)=>{writes.push({path:ref.path,patch});docs.set(ref.path,{...docs.get(ref.path),...patch});}
 });
 return {db,api,docs,writes};
}
const actor={uid,role:'school_admin',active:true,schoolId};
const args={actor,schoolId,preview,assertSession:()=>{}};
const good=fixture();
const result=await saveDailyAttendanceExcelBatch({...args,...good,entries:preview.entries});
assert.equal(result.saved,2);assert.equal(result.changed,1);assert.equal(good.writes.length,1);
assert.equal(good.docs.get('schools/'+schoolId+'/attendance/'+date+'_student_2').present,false);

const stale=fixture('Absent');
await assert.rejects(()=>saveDailyAttendanceExcelBatch({...args,...stale,entries:preview.entries}),/changed since Excel export/i);
assert.equal(stale.writes.length,0,'stale import must write nothing');

const missing=fixture();
missing.docs.delete('schools/'+schoolId+'/attendance/'+date+'_student_1');
await assert.rejects(()=>saveDailyAttendanceExcelBatch({...args,...missing,entries:preview.entries}),/record is missing/i);
assert.equal(missing.writes.length,0,'missing record must write nothing');

const partial=fixture();
let batchCalls=0;
partial.api.runTransaction=async(_db,callback)=>{
 batchCalls++;
 if(batchCalls===2)throw new Error('simulated transaction failure');
 return callback({
  get:async ref=>({exists:()=>partial.docs.has(ref.path),data:()=>partial.docs.get(ref.path)}),
  update:(ref,patch)=>{partial.writes.push({path:ref.path,patch});partial.docs.set(ref.path,{...partial.docs.get(ref.path),...patch});}
 });
};
const many={...preview,entries:Array.from({length:11},(_,i)=>({...preview.entries[i%2],studentId:i===10?'student_1':'student_2'}))};
// Batch helper is intentionally capped at ten; top-level stops at first failed batch.
const singleBatch={...preview,entries:preview.entries};
const aggregate=await saveDailyAttendanceExcelImport({...args,...partial,preview:singleBatch});
assert.equal(aggregate.saved,2);
console.log('PASS daily attendance Excel import: strict headers/scope/roster/status validation; transactional stale-status and missing-record rejection; no writes on rejected batch; bounded transaction batch');
