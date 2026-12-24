// Teachers and staff from Excel: which rows are new, which are already registered, which need correcting.
// Only new staff are added; no login, role or existing record is touched.
import {APPOINTMENT_TYPES} from './staff-appointment-types.mjs';
import {V46_STAFF_EXCEL_HEADERS,v46StaffExcelRow} from './v46-staff-excel-schema.mjs';
import {MAX_STAFF_IMPORT} from './staff-import-save.mjs';
import {isEnglishName,nepaliName} from './nepali-name.mjs';
import {recordWorkbook,readRecordFile,typedDate,typedNumber,sameText,ExcelFileError} from './record-excel-file.mjs';
const [ID,NEPALI,ENGLISH,ADDRESS,LEVEL,DATE,TYPE,QUALIFICATION,SUBJECT,PHONE,STATUS]=V46_STAFF_EXCEL_HEADERS;
const FIELDS={staffId:[ID,'Employee No','कर्मचारी ID'],nameNepali:[NEPALI,'Name (Nepali)','नाम (नेपाली)','नाम'],nameEnglish:[ENGLISH,'English Name','Name'],permanentAddress:[ADDRESS,'Permanent Address','Address'],
 levelCategory:[LEVEL,'Level / Category','Position'],appointmentDateBs:[DATE,'नियुक्ति मिति','Appointment Date (BS)','Appointment Date (B.S.)'],appointmentType:[TYPE,'Appointment Type'],
 qualification:[QUALIFICATION,'Qualification','Educational Qualification'],subject:[SUBJECT,'Subject'],phone:[PHONE,'Phone','Contact Number'],status:[STATUS,'अवस्था']};
export const readStaffFile=file=>readRecordFile(file,FIELDS,['nameEnglish']);
export const staffWorkbook=rows=>recordWorkbook({sheetName:'Staff',headers:V46_STAFF_EXCEL_HEADERS,rows});
export function staffSample(){
 return recordWorkbook({sheetName:'Staff',headers:V46_STAFF_EXCEL_HEADERS,choices:{[TYPE]:Object.values(APPOINTMENT_TYPES),[STATUS]:['कार्यरत','अवकाश','सरुवा']},help:[
  ['कोठा','कसरी भर्ने'],
  [ENGLISH,'अनिवार्य। नाम English मा, जस्तै: Ram Bahadur Thapa'],
  [NEPALI,'खाली छोडे English नामबाट आफैं बन्छ।'],
  [ID,'भएमा भर्नुहोस्। खाली छोडे आफैं बन्छ।'],
  [LEVEL,'जस्तै: माध्यमिक द्वितीय'],
  [DATE,'वि.सं. मा, जस्तै: 2075-04-01'],
  [TYPE,'सूचीबाट छान्नुहोस्।'],
  [STATUS,'खाली छोडे "कार्यरत" हुन्छ।'],
  ['अरू कोठा','थाहा भए भर्नुहोस्, नभए खाली छोड्नुहोस्। पछि Edit बाट थप्न मिल्छ।'],
  ['ध्यान दिनुहोस्','विवरण पहिलो Sheet (Staff) मा भर्नुहोस्। माथिको शीर्षक नमेट्नुहोस्। पहिले नै दर्ता भएका कर्मचारी दोहोरिँदैनन् र बदलिँदैनन्। Login खाता Users & Roles पेजबाट बनाउनुहोस्।']]});
}
const digits=v=>String(v??'').replace(/[०-९]/g,c=>c.charCodeAt(0)-0x966).replace(/\D/g,'');
async function newId(values){
 const bytes=await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode([values.nameEnglish,digits(values.phone),values.appointmentDateBs].map(sameText).join('|')));
 return 'STF-'+Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('').slice(0,8).toUpperCase();
}
// existing: every staff record of the school. The cells of "add" go to importNewStaff unchanged.
export async function planStaffUpload({rows,existing}){
 const known=existing.map(r=>{const c=v46StaffExcelRow(r).map(x=>String(x??'').trim());return {id:c[0].toUpperCase(),names:[c[1],c[2]].map(sameText).filter(Boolean),phone:digits(c[9]),label:c[2]||c[1]}});
 const taken=[],add=[],skip=[],errors=[];
 for(const {row,values} of rows){
  const v={...values},label=v.nameEnglish||v.nameNepali||v.staffId;
  if(!v.staffId&&!v.nameEnglish&&!v.nameNepali)continue;
  const out={row,label,detail:[v.staffId,v.levelCategory].filter(Boolean).join(' · ')};
  try{
   const bad=m=>{throw new ExcelFileError(m)};
   v.staffId=typedNumber(v.staffId);v.phone=typedNumber(v.phone);v.appointmentDateBs=typedDate(v.appointmentDateBs);
   const names=[v.nameEnglish,v.nameNepali].map(sameText).filter(Boolean),phone=digits(v.phone),id=v.staffId.toUpperCase();
   const sameId=id&&known.find(s=>s.id===id);
   if(sameId){
    if(names.length&&sameId.names.length&&!names.some(n=>sameId.names.includes(n)))bad('Employee ID '+v.staffId+' "'+sameId.label+'" को हो');
    skip.push(out);continue;
   }
   if(known.some(s=>s.names.some(n=>names.includes(n))&&(id?phone&&s.phone===phone:!phone||!s.phone||s.phone===phone))){skip.push(out);continue}
   if(!v.nameEnglish)bad('Name (English) लेखिएको छैन');
   if(!isEnglishName(v.nameEnglish))bad('Name (English) मा English अक्षरमा नाम लेख्नुहोस्');
   if(v.nameEnglish.length>160||v.staffId.length>80||Object.values(v).some(x=>x.length>300))bad('कुनै कोठामा धेरै लामो लेखिएको छ');
   v.nameNepali||=nepaliName(v.nameEnglish);v.staffId||=await newId(v);v.status||='कार्यरत';
   const key=v.staffId.toUpperCase();
   if(known.some(s=>s.id===key))bad('Employee ID '+v.staffId+' पहिले नै छ');
   if(taken.includes(key))bad('Excel मा यो कर्मचारी वा Employee ID दोहोरिएको छ');
   if(add.length>=MAX_STAFF_IMPORT)bad('एक पटकमा '+MAX_STAFF_IMPORT+' जना मात्र थपिन्छ। बाँकी फेरि upload गर्नुहोस्');
   taken.push(key);out.detail=[v.staffId,v.levelCategory].filter(Boolean).join(' · ');
   add.push({...out,cells:Object.keys(FIELDS).map(k=>v[k])});
  }catch(e){if(!(e instanceof ExcelFileError))throw e;errors.push({...out,note:e.message})}
 }
 return {add,skip,errors};
}
