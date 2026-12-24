// Exact header order from the preserved V46 studentExcelHeaders in root index.html.
export const STUDENT_EXCEL_HEADERS=['S.N','IEMIS Code','School','Student IEMIS Id','Student Name','Student Name in Nepali','Gender','Father Name','Mother Name','Class','Section','Year','Permanent Address','Temporary Address','DOB','Is Transferred','Mother Tongue','Disability Type','Age','Guardian Name','Guardian Contact Number','Admission Number','Date of Birth (A.D.)','Symbol Number','Birth Registration Number','NEB Registration Number'];
export function studentExcelRow(x){
 const value=(...keys)=>{for(const key of keys){if(x[key]!==undefined&&x[key]!==null&&x[key]!=='')return x[key]}return ''};
 return [value('rollNo','roll','sourceSerialNo'),value('iemisCode','schoolId'),value('school','schoolName'),value('studentIemisId','studentIemisNo','iemisStudentNo'),value('studentNameEnglish','nameEnglish','nameEn','studentName','name'),value('studentNameNepali','nameNepali'),value('gender'),value('fatherName'),value('motherName'),value('sourceClass','class','className'),value('section'),value('sourceYear'),value('permanentAddress'),value('temporaryAddress','address'),value('dob','dobBs'),value('isTransferred'),value('motherTongue'),value('disabilityType'),value('age'),value('guardianName','guardian'),value('phone','contact'),value('admissionNo'),value('dobAD'),value('symbolNo','symbolNumber'),value('birthRegistrationNo','birthRegistrationNumber'),value('nebRegNo','nebRegistrationNo')];
}
// The Students page adds the two optional subjects of Classes 9 and 10 after the 26 V46 columns,
// and always shows the class the student is in now.
export const STUDENT_FILE_HEADERS=Object.freeze([...STUDENT_EXCEL_HEADERS,'Optional Subject I','Optional Subject II']);
export function studentFileRow(x){
 const row=studentExcelRow(x),now=x.class??x.className;
 if(now!==undefined&&now!==null&&now!=='')row[STUDENT_EXCEL_HEADERS.indexOf('Class')]=now;
 return [...row,x.optionalSubject1??'',x.optionalSubject2??''];
}
