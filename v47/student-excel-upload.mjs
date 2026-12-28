// Students from Excel: which rows are new, which are already in the school, which need correcting.
// Only new students are added. Nothing here changes a student who is already registered.
import {isNotTaken,NOT_TAKEN} from './elective-roster-review.mjs';
import {SCHOOL_CLASSES} from './class-catalog.mjs';
import {MAX_CLASS_STUDENTS} from './class-size-limit.mjs';
import {STUDENT_FILE_HEADERS,iemisClassName,studentFileTable} from './v46-student-excel-schema.mjs';
import {STUDENT_OPTIONAL_FIELDS} from './student-validation.mjs';
import {studentDisplayName} from './student-display-name.mjs';
import {isActiveEnrolledStudent} from './student-enrollment-status.mjs';
import {byClassList} from './class-roll.mjs';
import {nepaliName} from './nepali-name.mjs';
import {recordWorkbook,readRecordFile,typedDate,typedNumber,sameText,ExcelFileError} from './record-excel-file.mjs';
export const MAX_STUDENT_UPLOAD=500;
const FIELDS={rollNo:['S.N','SN','Roll No','Roll Number','Roll','रोल नं','क्र.सं.'],iemisCode:['IEMIS Code'],studentIemisId:['Student IEMIS Id','Student IEMIS No','Student IEMIS Number'],
 name:['Student Name','Name','Student Name (English)'],studentNameNepali:['Student Name in Nepali','Student Name (Nepali)'],gender:['Gender'],fatherName:['Father Name'],motherName:['Mother Name'],
 class:['Class','कक्षा'],section:['Section'],sourceYear:['Year'],permanentAddress:['Permanent Address'],temporaryAddress:['Temporary Address','Address'],dob:['DOB','Date of Birth (B.S.)'],isTransferred:['Is Transferred'],
 motherTongue:['Mother Tongue'],disabilityType:['Disability Type'],age:['Age'],guardianName:['Guardian Name'],phone:['Guardian Contact Number','Contact Number'],admissionNo:['Admission Number','Admission No'],
 dobAD:['Date of Birth (A.D.)'],symbolNo:['Symbol Number','Symbol No'],birthRegistrationNo:['Birth Registration Number'],nebRegNo:['NEB Registration Number','NEB Reg No'],
 optionalSubject1:['Optional Subject I'],optionalSubject2:['Optional Subject II']};
export function studentClassFromExcel(value){
 const s=String(value??'').replace(/[०-९]/g,c=>c.charCodeAt(0)-0x966).trim().replace(/^(class|grade|कक्षा)\s*[-:]?\s*/i,'').replace(/\.0+$/,'').toUpperCase();
 if(/^(ECD|PPC|NURSERY)(\s*[\/-]\s*(ECD|PPC|NURSERY))*$/.test(s.replace(/ECDPPC/,'ECD/PPC')))return 'ECD'; // IEMIS writes ECD/PPC
 const plain=s.replace(/^0+(?=\d)/,'');
 return SCHOOL_CLASSES.includes(plain)?plain:null;
}
export const readStudentFile=file=>readRecordFile(file,FIELDS,['name','class']);
// The same names IEMIS gives its files: Students_2083_9.xlsx with the sheet Student_List_2083_9.
const fileTail=(klass,year)=>[year,iemisClassName(klass).replace(/\W/g,'')].filter(Boolean).join('_');
export const studentFileName=(klass,year)=>'Students_'+fileTail(klass,year)+'.xlsx';
export function studentWorkbook(students,{klass='All',year='',schoolName=''}={}){
 return recordWorkbook({sheetName:'Student_List_'+fileTail(klass,year),...studentFileTable([...students].sort(byClassList),{schoolName,year})});
}
export function studentSample(){
 return recordWorkbook({sheetName:'Student_List',headers:STUDENT_FILE_HEADERS,choices:{Class:SCHOOL_CLASSES.map(iemisClassName),Gender:['Male','Female','Other']},help:[
  ['कोठा','कसरी भर्ने'],
  ['IEMIS को फाइल','IEMIS बाट डाउनलोड गरेको विद्यार्थी सूची (जस्तै Students_2083_9.xlsx) केही नबदली सिधै upload गर्न मिल्छ।'],
  ['Student Name','अनिवार्य। विद्यार्थीको नाम English मा, जस्तै: Sita Thapa'],
  ['Class','अनिवार्य। ECD/PPC, LKG, UKG, 1 देखि 12 मध्ये एउटा'],
  ['S.N','खाली छोड्न मिल्छ। रोल नम्बर नामको A–Z क्रमबाट आफैं बन्छ।'],
  ['Student Name in Nepali','खाली छोड्न मिल्छ। English नामबाट आफैं बन्छ।'],
  ['Student IEMIS Id','भएमा भर्नुहोस्। एउटै नम्बर दुई विद्यार्थीमा राख्न मिल्दैन।'],
  ['DOB','वि.सं. मा, जस्तै: 2070-01-05'],
  ['IEMIS Code / School','खाली छोड्न मिल्छ।'],
  ['थप कोठा','चाहिए अन्तिममा यी शीर्षक थप्न मिल्छ: Admission Number, Date of Birth (A.D.), Symbol Number, Birth Registration Number, NEB Registration Number, Optional Subject I, Optional Subject II (कक्षा 9 र 10 मा मात्र)।'],
  ['अरू कोठा','थाहा भए भर्नुहोस्, नभए खाली छोड्नुहोस्। पछि Edit बाट थप्न मिल्छ।'],
  ['ध्यान दिनुहोस्','विवरण पहिलो Sheet मा भर्नुहोस्। माथिको शीर्षक नमेट्नुहोस्। पहिले नै दर्ता भएका विद्यार्थी दोहोरिँदैनन् र बदलिँदैनन्।']]});
}
const first=(s,...keys)=>{for(const k of keys)if(String(s[k]??'').trim())return String(s[k]).trim();return ''};
const person=s=>({iemis:first(s,'studentIemisId','studentIEMISId','iemisId','studentIemisNo','iemisStudentNo'),admission:first(s,'admissionNo','admissionNumber'),
 names:[s.nameEnglish,s.name,s.nameEn,s.studentName,s.nameNepali].map(sameText).filter(Boolean),class:String(s.class??s.className??''),section:sameText(s.section),
father:sameText(s.fatherName),dob:typedDate(first(s,'dob','dobBs')),active:isActiveEnrolledStudent(s),label:studentDisplayName(s)});
// The same child: one name in one class, and nothing recorded on both sides that says otherwise.
const differs=(a,b)=>['iemis','admission','father','dob'].some(k=>a[k]&&b[k]&&a[k]!==b[k]);
const same=(a,b)=>a.class===b.class&&a.names.some(n=>b.names.includes(n))&&!differs(a,b);
const LABEL={name:'Student Name',phone:'Guardian Contact Number'};
// electives: {class: {optionalSubject1:[{name}],optionalSubject2:[…]}} for Classes 9 and 10 in the file.
export function planStudentUpload({rows,schoolId,existing,electives={}}){
 const known=existing.map(person),taken=[],add=[],skip=[],errors=[];
 const size=new Map();for(const s of known)if(s.active)size.set(s.class,(size.get(s.class)??0)+1);
 for(const {row,values} of rows){
  const v={...values},label=v.name||v.studentNameNepali||v.studentIemisId||v.admissionNo;
  if(!label)continue; // only a serial number was filled in
  const out={row,label,detail:v.class?'कक्षा '+v.class:''};
  try{
   const bad=m=>{throw new ExcelFileError(m)};
   for(const k of ['studentIemisId','admissionNo','phone','symbolNo','birthRegistrationNo','nebRegNo','iemisCode'])v[k]=typedNumber(v[k]);
   v.dob=typedDate(v.dob);v.dobAD=typedDate(v.dobAD);if(!v.studentNameNepali)v.studentNameNepali=nepaliName(v.name);
   if(v.iemisCode&&v.iemisCode!==schoolId)bad('IEMIS Code अर्को विद्यालयको छ');
   if(!v.name)bad('Student Name (English) लेखिएको छैन');
   if(v.name.length<2||v.name.length>160)bad('नाम २ देखि १६० अक्षरको हुनुपर्छ');
   const cls=studentClassFromExcel(v.class);if(!cls)bad(v.class?'कक्षा "'+v.class+'" मिलेन। ECD, LKG, UKG वा 1–12 लेख्नुहोस्':'Class लेखिएको छैन');
   v.class=cls;out.detail='कक्षा '+cls;
   for(const [k,max] of Object.entries(STUDENT_OPTIONAL_FIELDS))if(v[k]?.length>max)bad((LABEL[k]??FIELDS[k]?.[0]??k)+' धेरै लामो छ');
   const me=person(v),at=(list,f)=>list.find(f);
   const id=at(known,s=>me.iemis&&s.iemis===me.iemis)??at(known,s=>me.admission&&s.admission===me.admission);
   if(id){
    if(!id.names.some(n=>me.names.includes(n))&&id.label)out.note='यही नम्बर "'+id.label+'" (कक्षा '+id.class+') को छ';
    skip.push(out);continue;
   }
   if(at(known,s=>same(s,me))){skip.push(out);continue}
   if(at(taken,s=>me.iemis&&s.iemis===me.iemis||me.admission&&s.admission===me.admission||same(s,me)))bad('Excel मा यो विद्यार्थी दोहोरिएको छ');
   for(const [slot,title] of [['optionalSubject1','Optional Subject I'],['optionalSubject2','Optional Subject II']]){
    if(!v[slot])continue;
    if(!['9','10'].includes(cls))bad(title+' कक्षा 9 र 10 मा मात्र लेख्नुहोस्');
    const list=electives[cls]?.[slot]??[],found=isNotTaken(v[slot])?{name:NOT_TAKEN}:list.find(o=>sameText(o.name)===sameText(v[slot]));
    if(!found)bad(title+' "'+v[slot]+'" मिलेन।'+(list.length?' यीमध्ये लेख्नुहोस्: '+list.map(o=>o.name).join(', '):' यो कक्षाको Assessment Settings मा त्यस्तो विषय छैन'));
    v[slot]=found.name;
   }
   const namesake=at(known,s=>s.active&&s.names.some(n=>me.names.includes(n)));
   if(namesake)out.note='ध्यान दिनुहोस्: यही नामको अर्को विद्यार्थी कक्षा '+namesake.class+' मा छ';
   if((size.get(cls)??0)>=MAX_CLASS_STUDENTS)bad('कक्षा '+cls+' मा '+MAX_CLASS_STUDENTS+' विद्यार्थी पुगिसक्यो');
   if(add.length>=MAX_STUDENT_UPLOAD)bad('एक पटकमा '+MAX_STUDENT_UPLOAD+' जना मात्र थपिन्छ। बाँकी फेरि upload गर्नुहोस्');
   size.set(cls,(size.get(cls)??0)+1);taken.push({...me,label:v.name});
   const {iemisCode,rollNo,...student}=v; // the roll number comes from the class list, not from the file
   add.push({...out,student:Object.fromEntries(Object.entries(student).filter(([,x])=>x!==''))});
  }catch(e){if(!(e instanceof ExcelFileError))throw e;errors.push({...out,note:e.message})}
 }
 return {add,skip,errors};
}
