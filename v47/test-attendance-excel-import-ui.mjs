import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateDailyAttendanceExcelSnapshot} from './attendance-excel-import-ui.mjs';

const roster=[{id:'student_1'},{id:'student_2'}];
const records=[
 {studentId:'student_1',present:true},
 {studentId:'student_2',present:false}
];
const preview={
 count:2,
 entries:[
  {studentId:'student_1',expectedPresent:true,present:false},
  {studentId:'student_2',expectedPresent:false,present:true}
 ]
};
const snapshot={roster,records};
assert.equal(validateDailyAttendanceExcelSnapshot(preview,snapshot),true);
assert.throws(()=>validateDailyAttendanceExcelSnapshot({...preview,count:1,entries:preview.entries.slice(0,1)},snapshot),/complete active class roster/i);
assert.throws(()=>validateDailyAttendanceExcelSnapshot({...preview,entries:[preview.entries[0],{...preview.entries[1],expectedPresent:true}]},snapshot),/changed since the template/i);
assert.throws(()=>validateDailyAttendanceExcelSnapshot({...preview,entries:[preview.entries[0],{...preview.entries[1],studentId:'unknown'}]},snapshot),/unknown or duplicate/i);
assert.throws(()=>validateDailyAttendanceExcelSnapshot({...preview,entries:[preview.entries[0],preview.entries[0]]},snapshot),/unknown or duplicate/i);
assert.throws(()=>validateDailyAttendanceExcelSnapshot(preview,{roster:[...roster,{id:'student_3'}],records}),/complete active class roster/i);
assert.throws(()=>validateDailyAttendanceExcelSnapshot(preview,{roster,records:[records[0],records[0]]}),/exactly match/i);
assert.throws(()=>validateDailyAttendanceExcelSnapshot(preview,{roster:[roster[0],{id:'student_1'}],records}),/duplicate student IDs/i);
const consoleSource=readFileSync(new URL('./attendance-console.mjs',import.meta.url),'utf8');
const uiSource=readFileSync(new URL('./attendance-excel-import-ui.mjs',import.meta.url),'utf8');
assert.match(consoleSource,/mountDailyAttendanceExcelImport/);
assert.match(consoleSource,/dailyExcelImport=mountDailyAttendanceExcelImport/);
assert.match(consoleSource,/prepareDailyAttendanceExcelSnapshot/);
assert.match(consoleSource,/actor\?\.role==='school_admin'/);
assert.match(consoleSource,/getDocs:api\.getDocsFromServer/);
assert.match(uiSource,/const STATUS_HEADER='Expected Attendance Status'/);
assert.match(uiSource,/readV47StudentXlsx/);
assert.match(uiSource,/previewDailyAttendanceExcel/);
assert.match(uiSource,/saveDailyAttendanceExcelImport/);
assert.match(uiSource,/window\.confirm/);
assert.match(uiSource,/Import बीचमै रोकियो/);
console.log('PASS daily attendance Excel UI snapshot: complete active roster, unique rows and current expected-status CAS preflight');
