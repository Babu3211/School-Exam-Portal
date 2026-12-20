// Build a single canonical Staff import row. No writes, credentials or accounts.
import {APPOINTMENT_TYPES} from './staff-appointment-types.mjs';
import {V46_STAFF_EXCEL_HEADERS} from './v46-staff-excel-schema.mjs';
import {previewV46StaffExcelRows} from './staff-excel-preview.mjs';
export function manualStaffImportCells({schoolId,fields}){
 const keys=['employeeId','nameEnglish','nameNepali','appointment','level','date','address','qualification','subject','phone'];
 if(!fields||Object.keys(fields).sort().join(',')!==keys.slice().sort().join(',')||keys.some(k=>typeof fields[k]!=='string'||fields[k].length>300||/[\u0000-\u001f\u007f]/.test(fields[k])))throw Error('कर्मचारीको विवरण मिलेन।');
 const f=Object.fromEntries(keys.map(k=>[k,fields[k].trim()]));
 if(!f.employeeId||f.employeeId.length>80||!f.nameEnglish||f.nameEnglish.length>160||!Object.hasOwn(APPOINTMENT_TYPES,f.appointment))throw Error('Employee ID, English name र नियुक्ति प्रकार आवश्यक छ।');
 const cells=[[...V46_STAFF_EXCEL_HEADERS],[f.employeeId,f.nameNepali,f.nameEnglish,f.address,f.level,f.date,APPOINTMENT_TYPES[f.appointment],f.qualification,f.subject,f.phone,'कार्यरत']];
 const p=previewV46StaffExcelRows({schoolId,cells});
 if(!p.ready||p.warnings.length||p.rows.length!==1)throw Error('कर्मचारी दर्ता विवरण रुजु भएन।');
 return cells;
}
