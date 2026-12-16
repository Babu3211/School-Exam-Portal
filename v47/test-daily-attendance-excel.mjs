import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildDailyAttendanceExcel} from './daily-attendance-excel.mjs';
const records=[
 {id:'2083-04-01_student_2',schoolId:'12345678',date:'2083-04-01',class:'9',studentId:'student_2',present:false},
 {id:'2083-04-01_student_1',schoolId:'12345678',date:'2083-04-01',class:'9',studentId:'student_1',present:true}
];
const result=buildDailyAttendanceExcel({schoolId:'12345678',classId:'9',date:'2083-04-01',records});
assert.equal(result.count,2);assert.equal(result.readOnly,true);
assert.equal(result.filename,'V47-daily-attendance-12345678-2083-04-01.xlsx');
assert.equal(result.blob.type,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
const bytes=new Uint8Array(await result.blob.arrayBuffer());
assert.equal(String.fromCharCode(...bytes.slice(0,4)),'PK\u0003\u0004');
const xml=new TextDecoder().decode(bytes);
assert.match(xml,/Daily Attendance/);assert.match(xml,/Present/);assert.match(xml,/Absent/);
assert.match(xml,/student_1/);assert.match(xml,/student_2/);
assert.ok(xml.indexOf('student_1')<xml.indexOf('student_2'),'Rows must be deterministic by student ID');
for(const bad of [
 {...records[0],schoolId:'87654321'},
 {...records[0],date:'2083-04-02'},
 {...records[0],class:'10'},
 {...records[0],id:'wrong_document_id'},
 {...records[0],present:'false'}
])assert.throws(()=>buildDailyAttendanceExcel({schoolId:'12345678',classId:'9',date:'2083-04-01',records:[bad]}));
assert.throws(()=>buildDailyAttendanceExcel({schoolId:'12345678',classId:'9',date:'2083-04-01',records:[records[0],records[0]]}),/duplicate/i);
assert.throws(()=>buildDailyAttendanceExcel({schoolId:'12345678',classId:'9',date:'2083-04-01',records:[]}),/Complete daily/);
assert.throws(()=>buildDailyAttendanceExcel({schoolId:'12345678',classId:'9',date:'invalid',records}),/Invalid ISO date/);
console.log('PASS V47 daily attendance XLSX: real workbook, deterministic rows, exact school/class/date, duplicate and malformed record rejection; read-only');
const app=readFileSync(new URL('./attendance-console.mjs',import.meta.url),'utf8');
const html=readFileSync(new URL('./attendance.html',import.meta.url),'utf8');
assert.match(app,/buildDailyAttendanceExcel/,'Daily attendance console must use the validated XLSX builder');
assert.match(app,/savedRosterScope\?\.complete/,'Export must stay disabled until every attendance page has loaded');
assert.match(app,/savedRosterScope!==scope/,'School/date/class scope must be rechecked before download');
assert.match(html,/id="exportDaily"[^>]*disabled/,'Excel export control must start disabled');
console.log('PASS daily attendance Excel UI: complete pagination, fresh scope recheck and disabled initial state');
