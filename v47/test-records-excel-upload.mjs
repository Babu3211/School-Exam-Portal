import assert from 'node:assert/strict';
import {rowsByHeading,typedDate,typedNumber,ExcelFileError} from './record-excel-file.mjs';
import {MAX_STUDENT_UPLOAD,planStudentUpload,studentClassFromExcel,studentFileName} from './student-excel-upload.mjs';
import {STUDENT_FILE_HEADERS,studentFileTable} from './v46-student-excel-schema.mjs';
import {planStaffUpload} from './staff-excel-upload.mjs';
import {MAX_CLASS_STUDENTS} from './class-size-limit.mjs';
const schoolId='300160003';
// Headings are found by name, in any order; the row number is the one seen in Excel.
const fields={name:['Student Name'],class:['Class','कक्षा'],phone:['Phone']};
assert.deepEqual(rowsByHeading([['My school'],['कक्षा','Other','student  name'],['5','x',' Asha Rai '],['','',''],['6','','Binod Rai']],fields,['name','class']),
 [{row:3,values:{name:'Asha Rai',class:'5',phone:''}},{row:5,values:{name:'Binod Rai',class:'6',phone:''}}]);
assert.throws(()=>rowsByHeading([['Name only']],fields,['name','class']),ExcelFileError);
assert.throws(()=>rowsByHeading([['Class','Student Name','Class']],fields,['name','class']),/दुई पटक/);
// What Excel does to a typed date or a long number.
assert.equal(typedDate('62098'),'2070-01-05');assert.equal(typedDate('2070-01-05'),'2070-01-05');assert.equal(typedDate('12'),'12');
assert.equal(typedNumber('0098'),'0098');assert.equal(typedNumber('9.8E+9'),'9800000000');assert.throws(()=>typedNumber('8.01E+15'),ExcelFileError);
for(const [typed,cls] of [['Class 05','5'],['१०','10'],['ecd','ECD'],['Nursery','ECD'],['ECD/PPC','ECD'],['ecd / ppc','ECD'],['ECDPPC','ECD'],['PPC','ECD'],['9.0','9'],['13',null],['',null]])assert.equal(studentClassFromExcel(typed),cls,typed);
assert.equal(typedDate('2070-1-5'),'2070-01-05');assert.equal(typedDate('2070/01/5'),'2070-01-05');
// The student list as IEMIS gives it: NaN in empty number cells, double spaces, and its own file name and columns.
assert.deepEqual(rowsByHeading([['Student Name','Class','Phone'],['Asha  Rai','ECD/PPC','NaN']],fields,['name','class'])[0].values,{name:'Asha Rai',class:'ECD/PPC',phone:''});
assert.equal(studentFileName('9','2083'),'Students_2083_9.xlsx');assert.equal(studentFileName('ECD','2083'),'Students_2083_ECDPPC.xlsx');assert.equal(studentFileName('All','2083'),'Students_2083_All.xlsx');
{const plain=studentFileTable([{schoolId:'300160003',class:'ECD',name:'Asha Rai'}],{schoolName:'Test School',year:'2083'});
assert.deepEqual(plain.headers,STUDENT_FILE_HEADERS);assert.equal(plain.headers.length,21);assert.equal(plain.headers.at(-1),'Guardian Contact Number');
assert.deepEqual(['IEMIS Code','School','Class','Year'].map(h=>plain.rows[0][plain.headers.indexOf(h)]),['300160003','Test School','ECD/PPC','2083']);
// A detail outside those columns is never lost.
const more=studentFileTable([{class:'9',name:'Asha Rai',symbolNo:'0123'},{class:'9',name:'Binod Rai',optionalSubject1:'Computer'}]);
assert.deepEqual(more.headers.slice(21),['Symbol Number','Optional Subject I']);assert.deepEqual(more.rows.map(r=>r.slice(21)),[['0123',''],['','Computer']]);}
// Students: only new ones are added.
let n=1;const row=values=>({row:++n,values:Object.fromEntries(['rollNo','iemisCode','studentIemisId','name','studentNameNepali','class','section','fatherName','dob','dobAD','admissionNo','phone','symbolNo','birthRegistrationNo','nebRegNo','optionalSubject1','optionalSubject2'].map(k=>[k,values[k]??'']))});
const existing=[{id:'a',name:'Asha Rai',class:'1',rollNo:'1',studentIemisId:'0000101'},{id:'b',name:'Binod Rai',class:'1',rollNo:'2'}],before=JSON.stringify(existing);
const plan=(rows,extra={})=>planStudentUpload({rows,schoolId,existing,...extra});
const mixed=plan([row({name:'Asha R.',class:'1',studentIemisId:'0000101'}),row({name:'BINOD  RAI',class:'1',rollNo:'2'}),row({name:'Chandra Rai',class:'Class 1',rollNo:'3',phone:'0980'}),
 row({name:'Chandra Rai',class:'1',rollNo:'3'}),row({name:'Dawa Rai',class:'1',rollNo:'2'}),row({name:'Eka Rai',class:'13'}),row({class:'1'}),row({name:'',studentNameNepali:'गीता',class:'1'}),row({name:'Other Rai',class:'1',iemisCode:'999999999'})]);
assert.deepEqual(mixed.add.map(x=>x.student),[{name:'Chandra Rai',class:'1',phone:'0980',studentNameNepali:'चन्द्र राई'},{name:'Dawa Rai',class:'1',studentNameNepali:'दावा राई'}],'the Nepali name is made; the roll number comes from the class list, not the file');
assert.equal(plan([row({name:'Binod Rai',class:'1',rollNo:'7'})]).skip.length,1,'an old export stays recognised after roll numbers have moved');
assert.equal(mixed.skip.length,2);assert.match(mixed.skip[0].note,/Asha Rai/);
assert.deepEqual(mixed.errors.map(x=>x.note.match(/दोहोरिएको|कक्षा "13"|Student Name|अर्को विद्यालय/)?.[0]),['दोहोरिएको','कक्षा "13"','Student Name','अर्को विद्यालय']);
assert.equal(JSON.stringify(existing),before,'Existing students are never changed');
// A namesake with another father or date of birth is another child.
assert.equal(planStudentUpload({schoolId,existing:[{id:'a',name:'Asha Rai',class:'1',fatherName:'Hari Rai'}],rows:[row({name:'Asha Rai',class:'1',fatherName:'Ram Rai'})]}).add.length,1);
// The same day written in two ways is the same child; a namesake elsewhere is pointed out before saving.
assert.equal(planStudentUpload({schoolId,existing:[{id:'a',name:'Asha Rai',class:'1',dob:'2075-1-5'}],rows:[row({name:'Asha  Rai',class:'1',dob:'2075-01-05'})]}).skip.length,1);
assert.match(planStudentUpload({schoolId,existing:[{id:'a',name:'Asha Rai',class:'LKG'}],rows:[row({name:'Asha Rai',class:'ECD/PPC'})]}).add[0].note,/LKG/);
const electives={9:{optionalSubject1:[{name:'Optional I Mathematics'}],optionalSubject2:[]}};
assert.equal(plan([row({name:'Gopal Rai',class:'9',optionalSubject1:'optional i mathematics'})],{electives}).add[0].student.optionalSubject1,'Optional I Mathematics');
assert.match(plan([row({name:'Gopal Rai',class:'9',optionalSubject1:'Astronomy'})],{electives}).errors[0].note,/Astronomy/);
assert.match(plan([row({name:'Gopal Rai',class:'8',optionalSubject1:'Astronomy'})],{electives}).errors[0].note,/9 र 10/);
const letters=i=>String.fromCharCode(65+Math.floor(i/26)%26,65+i%26);
const full=plan(Array.from({length:MAX_CLASS_STUDENTS},(_,i)=>row({name:'Pupil '+letters(i),class:'2'})).concat(row({name:'One More',class:'2'})));
assert.equal(full.add.length,MAX_CLASS_STUDENTS);assert.equal(full.errors.length,1);assert.ok(MAX_STUDENT_UPLOAD>=MAX_CLASS_STUDENTS);
// Staff: same rule; a blank ID and Nepali name are made, and are the same each time.
const staff=values=>({row:++n,values:Object.fromEntries(['staffId','nameNepali','nameEnglish','permanentAddress','levelCategory','appointmentDateBs','appointmentType','qualification','subject','phone','status'].map(k=>[k,values[k]??'']))});
const known=[{id:'x',staffId:'T-01',nameEnglish:'Gita Magar',nameNepali:'गीता मगर'}];
const first=await planStaffUpload({existing:known,rows:[staff({staffId:'t-01',nameEnglish:'Gita Magar'}),staff({nameEnglish:'gita magar'}),staff({staffId:'T-01',nameEnglish:'Hari Rai'}),staff({nameEnglish:'Ram Bahadur Thapa'}),staff({nameEnglish:'Ram Bahadur Thapa'}),staff({nameEnglish:'राम'}),staff({staffId:'0007',nameEnglish:'Sita Karki',status:'अवकाश'})]});
assert.equal(first.skip.length,2);assert.equal(first.add.length,2);
assert.deepEqual(first.errors.map(x=>x.note.match(/को हो|दोहोरिएको|English अक्षर/)?.[0]),['को हो','दोहोरिएको','English अक्षर']);
const [ram,sita]=first.add.map(x=>x.cells);
assert.match(ram[0],/^STF-[0-9A-F]{8}$/);assert.equal(ram[1],'राम बहादुर थापा');assert.equal(ram[10],'कार्यरत');
assert.equal(sita[0],'0007');assert.equal(sita[10],'अवकाश');
const again=await planStaffUpload({existing:[...known,{id:'y',staffId:ram[0],nameEnglish:ram[2]}],rows:[staff({nameEnglish:'Ram Bahadur Thapa'})]});
assert.equal(again.add.length,0);assert.equal(again.skip.length,1);
console.log('PASS Excel upload of students and staff: new rows only, repeats skipped, mistakes explained, Excel dates and numbers');
