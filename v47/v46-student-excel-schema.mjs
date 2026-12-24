// Exact header order from the preserved V46 studentExcelHeaders in root index.html.
export const STUDENT_EXCEL_HEADERS=['S.N','IEMIS Code','School','Student IEMIS Id','Student Name','Student Name in Nepali','Gender','Father Name','Mother Name','Class','Section','Year','Permanent Address','Temporary Address','DOB','Is Transferred','Mother Tongue','Disability Type','Age','Guardian Name','Guardian Contact Number','Admission Number','Date of Birth (A.D.)','Symbol Number','Birth Registration Number','NEB Registration Number'];
export function studentExcelRow(x){
 const value=(...keys)=>{for(const key of keys){if(x[key]!==undefined&&x[key]!==null&&x[key]!=='')return x[key]}return ''};
 return [value('rollNo','roll','sourceSerialNo'),value('iemisCode','schoolId'),value('school','schoolName'),value('studentIemisId','studentIemisNo','iemisStudentNo'),value('studentNameEnglish','nameEnglish','nameEn','studentName','name'),value('studentNameNepali','nameNepali'),value('gender'),value('fatherName'),value('motherName'),value('sourceClass','class','className'),value('section'),value('sourceYear'),value('permanentAddress'),value('temporaryAddress','address'),value('dob','dobBs'),value('isTransferred'),value('motherTongue'),value('disabilityType'),value('age'),value('guardianName','guardian'),value('phone','contact'),value('admissionNo'),value('dobAD'),value('symbolNo','symbolNumber'),value('birthRegistrationNo','birthRegistrationNumber'),value('nebRegNo','nebRegistrationNo')];
}
// The Students page writes the student list as IEMIS itself gives it: the first 21 columns. The other details
// follow after them, and only when some student in the file has them, so nothing is lost on export.
export const STUDENT_FILE_HEADERS=Object.freeze(STUDENT_EXCEL_HEADERS.slice(0,21));
export const STUDENT_FILE_EXTRA_HEADERS=Object.freeze([...STUDENT_EXCEL_HEADERS.slice(21),'Optional Subject I','Optional Subject II']);
export const iemisClassName=c=>String(c)==='ECD'?'ECD/PPC':String(c);
export function studentFileTable(students,{schoolName='',year=''}={}){
 const at=h=>STUDENT_EXCEL_HEADERS.indexOf(h);
 const all=students.map(x=>{
  const row=studentExcelRow(x),now=x.class??x.className;
  if(now!==undefined&&now!==null&&now!=='')row[at('Class')]=iemisClassName(now); // the class the student is in now
  row[at('School')]||=schoolName;row[at('Year')]||=year;
  return [...row,x.optionalSubject1??'',x.optionalSubject2??''];
 });
 const keep=[...STUDENT_FILE_HEADERS,...STUDENT_FILE_EXTRA_HEADERS].map((h,i)=>[h,i]).filter(([,i])=>i<STUDENT_FILE_HEADERS.length||all.some(r=>String(r[i]).trim()!==''));
 return {headers:keep.map(([h])=>h),rows:all.map(r=>keep.map(([,i])=>r[i]))};
}
