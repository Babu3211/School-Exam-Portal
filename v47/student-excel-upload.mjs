// Students from Excel: which rows are new, which are already in the school, which need correcting.
// Only new students are added. Nothing here changes a student who is already registered.
import {SCHOOL_CLASSES} from './class-catalog.mjs';
import {MAX_CLASS_STUDENTS} from './class-size-limit.mjs';
import {STUDENT_FILE_HEADERS,studentFileRow} from './v46-student-excel-schema.mjs';
import {STUDENT_OPTIONAL_FIELDS} from './student-validation.mjs';
import {studentDisplayName} from './student-display-name.mjs';
import {isActiveEnrolledStudent} from './student-enrollment-status.mjs';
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
 if(/^(ECD|NURSERY|ECD\s*\/\s*NURSERY)$/.test(s))return 'ECD';
 const plain=s.replace(/^0+(?=\d)/,'');
 return SCHOOL_CLASSES.includes(plain)?plain:null;
}
export const readStudentFile=file=>readRecordFile(file,FIELDS,['name','class']);
const order=s=>{const i=SCHOOL_CLASSES.indexOf(String(s.class??s.className??''));return i<0?99:i};
export function studentWorkbook(students){
 const roll=s=>Number(s.rollNo??s.roll)||1e9;
 const rows=[...students].sort((a,b)=>order(a)-order(b)||roll(a)-roll(b)||studentDisplayName(a).localeCompare(studentDisplayName(b))).map(studentFileRow);
 return recordWorkbook({sheetName:'Students',headers:STUDENT_FILE_HEADERS,rows});
}
export function studentSample(){
 return recordWorkbook({sheetName:'Students',headers:STUDENT_FILE_HEADERS,choices:{Class:SCHOOL_CLASSES,Gender:['Male','Female','Other']},help:[
  ['कोठा','कसरी भर्ने'],
  ['Student Name','अनिवार्य। विद्यार्थीको नाम English मा, जस्तै: Sita Thapa'],
  ['Class','अनिवार्य। ECD, LKG, UKG, 1 देखि 12 मध्ये एउटा'],
  ['S.N','रोल नम्बर, जस्तै: 1'],
  ['Student IEMIS Id / Admission Number','भएमा भर्नुहोस्। एउटै नम्बर दुई विद्यार्थीमा राख्न मिल्दैन।'],
  ['DOB','वि.सं. मा, जस्तै: 2070-01-05'],
  ['Date of Birth (A.D.)','ई.सं. मा, जस्तै: 2013-04-18'],
  ['IEMIS Code / School','खाली छोड्न मिल्छ।'],
  ['Optional Subject I / II','कक्षा 9 र 10 मा मात्र। Subject Settings मा भएकै नाम लेख्नुहोस्।'],
  ['अरू कोठा','थाहा भए भर्नुहोस्, नभए खाली छोड्नुहोस्। पछि Edit बाट थप्न मिल्छ।'],
  ['ध्यान दिनुहोस्','विवरण पहिलो Sheet (Students) मा भर्नुहोस्। माथिको शीर्षक नमेट्नुहोस्। पहिले नै दर्ता भएका विद्यार्थी दोहोरिँदैनन् र बदलिँदैनन्।']]});
}
const first=(s,...keys)=>{for(const k of keys)if(String(s[k]??'').trim())return String(s[k]).trim();return ''};
const person=s=>({iemis:first(s,'studentIemisId','studentIEMISId','iemisId','studentIemisNo','iemisStudentNo'),admission:first(s,'admissionNo','admissionNumber'),
 names:[s.nameEnglish,s.name,s.nameEn,s.studentName,s.nameNepali].map(sameText).filter(Boolean),class:String(s.class??s.className??''),section:sameText(s.section),
 roll:first(s,'rollNo','roll').replace(/^0+(?=\d)/,''),father:sameText(s.fatherName),dob:first(s,'dob','dobBs'),active:isActiveEnrolledStudent(s),label:studentDisplayName(s)});
// The same child: one name in one class, and nothing recorded on both sides that says otherwise.
const differs=(a,b)=>['iemis','admission','roll','father','dob'].some(k=>a[k]&&b[k]&&a[k]!==b[k]);
const same=(a,b)=>a.class===b.class&&a.names.some(n=>b.names.includes(n))&&!differs(a,b);
const LABEL={name:'Student Name',phone:'Guardian Contact Number'};
// electives: {class: {optionalSubject1:[{name}],optionalSubject2:[…]}} for Classes 9 and 10 in the file.
export function planStudentUpload({rows,schoolId,existing,electives={}}){
 const known=existing.map(person),taken=[],add=[],skip=[],errors=[];
 const size=new Map();for(const s of known)if(s.active)size.set(s.class,(size.get(s.class)??0)+1);
 for(const {row,values} of rows){
  const v={...values},label=v.name||v.studentNameNepali||v.studentIemisId||v.admissionNo;
  if(!label)continue; // only a serial number was filled in
  const out={row,label,detail:v.class?'कक्षा '+v.class+(v.rollNo?' · रोल '+v.rollNo:''):''};
  try{
   const bad=m=>{throw new ExcelFileError(m)};
   for(const k of ['studentIemisId','admissionNo','phone','symbolNo','birthRegistrationNo','nebRegNo','iemisCode','rollNo'])v[k]=typedNumber(v[k]);
   v.dob=typedDate(v.dob);v.dobAD=typedDate(v.dobAD);v.rollNo=v.rollNo.replace(/\.0+$/,'');
   if(v.iemisCode&&v.iemisCode!==schoolId)bad('IEMIS Code अर्को विद्यालयको छ');
   if(!v.name)bad('Student Name (English) लेखिएको छैन');
   if(v.name.length<2||v.name.length>160)bad('नाम २ देखि १६० अक्षरको हुनुपर्छ');
   const cls=studentClassFromExcel(v.class);if(!cls)bad(v.class?'कक्षा "'+v.class+'" मिलेन। ECD, LKG, UKG वा 1–12 लेख्नुहोस्':'Class लेखिएको छैन');
   v.class=cls;out.detail='कक्षा '+cls+(v.rollNo?' · रोल '+v.rollNo:'');
   for(const [k,max] of Object.entries(STUDENT_OPTIONAL_FIELDS))if(v[k]?.length>max)bad((LABEL[k]??FIELDS[k]?.[0]??k)+' धेरै लामो छ');
   const me=person(v),at=(list,f)=>list.find(f);
   const id=at(known,s=>me.iemis&&s.iemis===me.iemis)??at(known,s=>me.admission&&s.admission===me.admission);
   if(id){
    if(!id.names.some(n=>me.names.includes(n))&&id.label)out.note='यही नम्बर "'+id.label+'" (कक्षा '+id.class+') को छ';
    skip.push(out);continue;
   }
   if(at(known,s=>same(s,me))){skip.push(out);continue}
   if(at(taken,s=>me.iemis&&s.iemis===me.iemis||me.admission&&s.admission===me.admission||same(s,me)))bad('Excel मा यो विद्यार्थी दोहोरिएको छ');
   const clash=me.roll&&at([...known.filter(s=>s.active),...taken],s=>s.class===cls&&s.section===me.section&&s.roll===me.roll);
   if(clash)bad('रोल '+v.rollNo+' मा "'+clash.label+'" छ');
   for(const [slot,title] of [['optionalSubject1','Optional Subject I'],['optionalSubject2','Optional Subject II']]){
    if(!v[slot])continue;
    if(!['9','10'].includes(cls))bad(title+' कक्षा 9 र 10 मा मात्र लेख्नुहोस्');
    const list=electives[cls]?.[slot]??[],found=list.find(o=>sameText(o.name)===sameText(v[slot]));
    if(!found)bad(title+' "'+v[slot]+'" मिलेन।'+(list.length?' यीमध्ये लेख्नुहोस्: '+list.map(o=>o.name).join(', '):' यो कक्षाको Subject Settings मा त्यस्तो विषय छैन'));
    v[slot]=found.name;
   }
   if((size.get(cls)??0)>=MAX_CLASS_STUDENTS)bad('कक्षा '+cls+' मा '+MAX_CLASS_STUDENTS+' विद्यार्थी पुगिसक्यो');
   if(add.length>=MAX_STUDENT_UPLOAD)bad('एक पटकमा '+MAX_STUDENT_UPLOAD+' जना मात्र थपिन्छ। बाँकी फेरि upload गर्नुहोस्');
   size.set(cls,(size.get(cls)??0)+1);taken.push({...me,label:v.name});
   const {iemisCode,...student}=v;
   add.push({...out,student:Object.fromEntries(Object.entries(student).filter(([,x])=>x!==''))});
  }catch(e){if(!(e instanceof ExcelFileError))throw e;errors.push({...out,note:e.message})}
 }
 return {add,skip,errors};
}
