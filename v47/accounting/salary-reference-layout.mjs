// Reference app source: salarymanagement/school-system/index.html, blob a9e0c308510996dc8798657daffa533120d292e1.
// Only labels and formats, never the reference school's real records or credentials.
import {excelWorkbook} from '../excel-workbook.mjs';
import {readV47StudentXlsx} from '../read-v47-student-xlsx.mjs';
export const REFERENCE_MASTER_HEADERS=Object.freeze(["शिक्षक तथा कर्मचारीको नाम थर","NAME IN ENGLISH","योग्यता","दर्जा","पद","लिङ्ग","स्थायी / अस्थायी/करार","अस्थायी नियुक्ति मिति","स्थायी नियुक्ति मिति","सरुवा मिति","संकेत नं.","तलब स्केल","ग्रेड","ग्रेड दर","बिमा","बिमा परिचयपत्र नं.","महंगी भत्ता","प्र.अ. भत्ता","स्थानीय भत्ता","प्रोत्साहन भत्ता","क.सं.कोष नं.","क.सं.कोष कट्टी %","ना.ल.कोष नं.","ना.ल.को. कट्टी %","पान नं.","खाता नं."]);
export const REFERENCE_MASTER_KEYS=Object.freeze(['name','nameEn','qualification','rank','post','gender','appointment','temporaryAppointmentDate','permanentAppointmentDate','transferDate','referenceNumber','scale','gradeCount','gradeRate','insurance','insuranceId','dearness','headship','local','incentive','epfNumber','epfPercent','citNumber','citValue','pan','bankAccount']);
export const REFERENCE_REPORT_HEADERS=Object.freeze({
 salary:Object.freeze(['SN','नाम','दर्जा','तलब स्केल','ग्रेड','ग्रेड रकम','जम्मा','क.सं.को','बिमा','प्रोत्साहन','महंगी','प्र.अ.','स्थानीय','प्रोत्साहन भत्ता','मासिक कुल','क.सं.को','ना.ल.को','बिमा','क.सं.को अवधि','ना.ल.को अवधि','बिमा अवधि','जम्मा कट्टी','चाडपर्व','कर सहित','सा.सु. कर','पेश्की','खुद']),
 epf:Object.freeze(['S.NO','Designation','NAME','PF Number','Total Fund','Employee Part','Employer Part']),
 insurance:Object.freeze(['AC NO','OLD AC NO','EMP SERIAL NO','AMOUNT','CUSTOMER NAME']),
 cit:Object.freeze(['AC NO','OLD AC NO','EMP SERIAL NO','AMOUNT','CUSTOMER NAME']),
 tax:Object.freeze(['Pan','Name','TDate','Date Type','Payment Amount','TDS Amount','TDS Type']),
 bank:Object.freeze(['क्र.सं.','पद','शिक्षक तथा कर्मचारीको नाम थर','खाता नम्बर','खातामा जम्मा हुने रकम','कैफियत'])
});
export const REFERENCE_SCHOOL_FIELDS=Object.freeze(['name','nameEn','code','address','addressEn','province','district','municipality','ward','phone','email','principal','accountOfficer','patraSankhya','chalanNumber','bankName','bankBranch','bankAddress','logoData']);
export function referenceMasterTemplate(){
 return {filename:'Teacher_Master_Template.xlsx',blob:excelWorkbook(REFERENCE_MASTER_HEADERS,[],{sheetName:'Teacher_Master'}),referenceOnly:true};
}
// Preview only. Preserve identifiers as strings, require exact header, and
// keep the three appointment-date columns that the reference importer drops.
// No matching by name, auto-create, replacement, tax activation, or writes.
export async function readReferenceMasterPreview(file){
 if(typeof file?.name!=='string'||!/\.xlsx$/i.test(file.name))throw Error('Excel .xlsx आवश्यक छ।');
 const rows=await readV47StudentXlsx(file,{columns:26,maxDataRows:1500,textColumns:[11,16,21,23,25,26]});
 if(REFERENCE_MASTER_HEADERS.some((v,i)=>rows[0][i]!==v))throw Error('२६ स्तम्भको शीर्षक मिलेन।');
 const data=rows.slice(1).map((cells,i)=>({cells,rowNumber:i+2})).filter(x=>x.cells.some(v=>v!==''));
 if(data.some(({cells})=>!cells[0].trim()&&!cells[1].trim()))throw Error('शिक्षक वा कर्मचारीको नाम आवश्यक छ।');
 return {rows:data.map(({cells,rowNumber})=>({rowNumber,...Object.fromEntries(REFERENCE_MASTER_KEYS.map((k,i)=>[k,cells[i]]))})),previewOnly:true,staffReplacementAllowed:false,postingAuthorized:false,executionAllowed:false};
}
