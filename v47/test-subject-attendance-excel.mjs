import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {excelWorkbook} from './excel-workbook.mjs';
import {JSDOM} from 'jsdom';
import {exportSubjectAttendanceWorkbook,prepareSubjectAttendanceExcelImport,readSubjectAttendanceWorkbook,SUBJECT_ATTENDANCE_EXCEL_HEADERS} from './subject-attendance-excel.mjs';

const {window}=new JSDOM('');
globalThis.DOMParser=window.DOMParser;
const scope={schoolId:'300160003',classId:'5',subjectId:'math',date:'2026-12-16'};
const loadedRows=[
 { ...scope,studentId:'s1',name:'Student One',saved:'present',remark:'',revision:2 },
 { ...scope,studentId:'s2',name:'Student Two',saved:'',remark:'',revision:0 }
];
const exported=exportSubjectAttendanceWorkbook({...scope,rows:loadedRows});
assert.equal(exported.count,2);
assert.match(exported.filename,/\.xlsx$/);
const bytes=new Uint8Array(await exported.blob.arrayBuffer());
assert.deepEqual([...bytes.slice(0,2)],[0x50,0x4b],'Export must be a real XLSX ZIP');
const raw=new TextDecoder().decode(bytes);
assert.match(raw,/xl\/worksheets\/sheet1.xml/);
assert.match(raw,/Expected Revision/);
assert.doesNotMatch(raw,/<f>/,'Student text must not become a formula');

const row=(studentId,status,expectedRevision,extra={})=>({
 ...scope,studentId,status,expectedRevision,remark:'checked',...extra
});
const preview=prepareSubjectAttendanceExcelImport({...scope,loadedRows,rows:[row('s1','absent','2'),row('s2','leave','0')]});
const editedWorkbook=excelWorkbook(SUBJECT_ATTENDANCE_EXCEL_HEADERS,[[scope.schoolId,scope.classId,scope.subjectId,scope.date,'s1','Student One','absent','checked',2],[scope.schoolId,scope.classId,scope.subjectId,scope.date,'s2','Student Two','leave','checked',0]],{sheetName:'Subject Attendance'});
const filePreview=await readSubjectAttendanceWorkbook({file:editedWorkbook,...scope,loadedRows});
assert.deepEqual(filePreview.entries.map(x=>[x.studentId,x.status,x.expectedRevision]),[['s1','absent',2],['s2','leave',0]]);
assert.equal(preview.readOnlyPreview,true);
assert.deepEqual(preview.entries.map(x=>[x.studentId,x.status,x.expectedRevision]),[['s1','absent',2],['s2','leave',0]]);
assert.throws(()=>prepareSubjectAttendanceExcelImport({...scope,loadedRows,rows:[row('s1','invalid','2')]}),/Status/);
assert.throws(()=>prepareSubjectAttendanceExcelImport({...scope,loadedRows,rows:[row('s1','present','1')]}),/stale/);
assert.throws(()=>prepareSubjectAttendanceExcelImport({...scope,loadedRows,rows:[row('outside','present','0')]}),/outside the currently loaded page/);
assert.throws(()=>prepareSubjectAttendanceExcelImport({...scope,loadedRows,rows:[row('s1','present','2'),row('s1','absent','2')]}),/duplicate/);
assert.throws(()=>prepareSubjectAttendanceExcelImport({...scope,loadedRows,rows:[row('s1','present','2',{classId:'4'})]}),/different school, class, subject or date/);
assert.throws(()=>prepareSubjectAttendanceExcelImport({...scope,loadedRows,rows:[row('s2','','0')]}),/Save गर्नुपर्ने Status/);
assert.throws(()=>exportSubjectAttendanceWorkbook({...scope,rows:[...loadedRows,{...loadedRows[0]}]}),/duplicate/);
assert.deepEqual(SUBJECT_ATTENDANCE_EXCEL_HEADERS,['School ID','Class','Subject ID','Date (AD)','Student ID','Student Name','Status','Remark','Expected Revision']);

const panel=readFileSync(new URL('./subject-attendance-panel.mjs',import.meta.url),'utf8');
for(const id of ['saExcelFile','saExportExcel','saPreviewExcel','saSaveExcel','saExcelMessage'])assert.match(panel,new RegExp('id="'+id+'"'));
assert.match(panel,/readSubjectAttendanceWorkbook/);
assert.match(panel,/Save Excel Rows थिचेपछि मात्र सुरक्षित हुन्छ/);
assert.match(panel,/exportSubjectAttendanceWorkbook/);

console.log('PASS subject attendance XLSX import/export round-trip, UI wiring, strict scope, roster membership, status and stale-revision preview guards');
