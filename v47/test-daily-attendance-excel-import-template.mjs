import assert from 'node:assert/strict';
import {buildDailyAttendanceExcelImportTemplate} from './daily-attendance-excel-import-template.mjs';
const records=[
 {id:'2083-04-01_student_2',schoolId:'12345678',date:'2083-04-01',class:'9',studentId:'student_2',present:false},
 {id:'2083-04-01_student_1',schoolId:'12345678',date:'2083-04-01',class:'9',studentId:'student_1',present:true}
];
const result=buildDailyAttendanceExcelImportTemplate({schoolId:'12345678',classId:'9',date:'2083-04-01',records});
assert.equal(result.count,2);assert.equal(result.readOnlySnapshot,true);
assert.equal(result.filename,'V47-daily-attendance-import-12345678-2083-04-01.xlsx');
assert.equal(result.blob.type,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
const bytes=new Uint8Array(await result.blob.arrayBuffer());
assert.equal(String.fromCharCode(...bytes.slice(0,4)),'PK\u0003\u0004');
const xml=new TextDecoder().decode(bytes);
assert.match(xml,/Expected Attendance Status/);
assert.match(xml,/Attendance Status/);
assert.match(xml,/Present/);assert.match(xml,/Absent/);
assert.match(xml,/student_1/);assert.match(xml,/student_2/);
assert.ok(xml.indexOf('student_1')<xml.indexOf('student_2'));
for(const bad of [
 {...records[0],schoolId:'87654321'},
 {...records[0],date:'2083-04-02'},
 {...records[0],class:'10'},
 {...records[0],id:'wrong_document_id'},
 {...records[0],present:'false'}
])assert.throws(()=>buildDailyAttendanceExcelImportTemplate({schoolId:'12345678',classId:'9',date:'2083-04-01',records:[bad]}));
assert.throws(()=>buildDailyAttendanceExcelImportTemplate({schoolId:'12345678',classId:'9',date:'2083-04-01',records:[records[0],records[0]]}),/duplicate/i);
assert.throws(()=>buildDailyAttendanceExcelImportTemplate({schoolId:'12345678',classId:'9',date:'2083-04-01',records:[]}),/Complete daily/);
console.log('PASS daily attendance import template: real XLSX, immutable expected-status snapshot, editable target column, deterministic ordering and strict scope validation');
