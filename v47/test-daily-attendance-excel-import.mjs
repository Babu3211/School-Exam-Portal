import assert from 'node:assert/strict';
import {previewDailyAttendanceExcel,saveDailyAttendanceExcelBatch} from './daily-attendance-excel-import.mjs';
import {validateDailyAttendanceExcelSnapshot} from './attendance-excel-import-ui.mjs';

const schoolId='12345678',date='2083-04-01',classId='9',uid='admin_1';
const roster=[{id:'student_1',schoolId,class:classId,active:true},{id:'student_2',schoolId,class:classId,active:true}];
// Expected status is the immutable export snapshot; final status is user-editable.
const rows=[
 ['School ID','Date (AD)','Class','Student ID','Expected Attendance Status','Attendance Status'],
 [schoolId,date,classId,'student_1','Absent','Present'],
 [schoolId,date,classId,'student_2','Absent','Absent']
];
const preview=previewDailyAttendanceExcel({schoolId,classId,date,rows,roster});
assert.equal(preview.count,2);
assert.equal(preview.entries[0].expectedPresent,false);
assert.equal(preview.entries[0].present,true);
assert.equal(preview.entries[1].expectedPresent,false);
assert.equal(preview.entries[1].present,false);
for(const bad of [
 rows.map((r,i)=>i===1?[...r.slice(0,3),'unknown',r[4],r[5]]:r),
 rows.map((r,i)=>i===1?[...r.slice(0,3),'student_1',r[4],r[5]]:r).concat([rows[1]]),
 rows.map((r,i)=>i===1?[...r.slice(0,5),'Leave']:r),
 rows.map((r,i)=>i===1?['87654321',...r.slice(1)]:r),
 rows.map((r,i)=>i===1?[schoolId,'2083-04-02',...r.slice(2)]:r),
 rows.map((r,i)=>i===1?[...r.slice(0,4),'invalid',r[5]]:r)
])assert.throws(()=>previewDailyAttendanceExcel({schoolId,classId,date,rows:bad,roster}));
assert.throws(()=>previewDailyAttendanceExcel({schoolId,classId,date,rows,roster:[{...roster[0],schoolId:'87654321'},roster[1]]}));

function fixture(status='Absent'){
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
assert.equal(good.docs.get('schools/'+schoolId+'/attendance/'+date+'_student_1').present,true);
assert.equal(good.docs.get('schools/'+schoolId+'/attendance/'+date+'_student_2').present,false);

const stale=fixture('Present');
await assert.rejects(()=>saveDailyAttendanceExcelBatch({...args,...stale,entries:preview.entries}),/changed since Excel export/i);
assert.equal(stale.writes.length,0,'stale import must write nothing');

const missing=fixture();
missing.docs.delete('schools/'+schoolId+'/attendance/'+date+'_student_1');
await assert.rejects(()=>saveDailyAttendanceExcelBatch({...args,...missing,entries:preview.entries}),/record is missing/i);
assert.equal(missing.writes.length,0,'missing record must write nothing');

console.log('PASS daily attendance Excel import: immutable expected-status CAS, editable status, strict scope/roster validation, transactional stale/missing rejection and no writes on rejected batch');

const fullRoster=[{id:'student_1'},{id:'student_2'}];
const currentRecords=[{studentId:'student_1',present:true},{studentId:'student_2',present:false}];
const reviewedPreview={count:2,entries:[
 {studentId:'student_1',expectedPresent:true,present:false},
 {studentId:'student_2',expectedPresent:false,present:true}
]};
assert.equal(validateDailyAttendanceExcelSnapshot(reviewedPreview,{roster:fullRoster,records:currentRecords}),true);
assert.throws(()=>validateDailyAttendanceExcelSnapshot({...reviewedPreview,count:1,entries:reviewedPreview.entries.slice(0,1)},{roster:fullRoster,records:currentRecords}),/complete active class roster/i);
assert.throws(()=>validateDailyAttendanceExcelSnapshot({...reviewedPreview,entries:[reviewedPreview.entries[0],{...reviewedPreview.entries[1],expectedPresent:true}]},{roster:fullRoster,records:currentRecords}),/changed since the template/i);
assert.throws(()=>validateDailyAttendanceExcelSnapshot({...reviewedPreview,entries:[reviewedPreview.entries[0],{...reviewedPreview.entries[1],studentId:'unknown'}]},{roster:fullRoster,records:currentRecords}),/unknown or duplicate/i);
assert.throws(()=>validateDailyAttendanceExcelSnapshot(reviewedPreview,{roster:[...fullRoster,{id:'student_3'}],records:currentRecords}),/complete active class roster/i);
console.log('PASS attendance Excel UI gate: full active roster and current expected-status snapshot required');
