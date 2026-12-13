import assert from 'node:assert/strict';
import {manualStaffImportCells} from '../manual-staff-registration.mjs';
import {APPOINTMENT_TYPES} from '../staff-appointment-types.mjs';
import {projectRegisteredSalaryStaff} from './salary-registered-staff.mjs';
const schoolId='000000031',fields={employeeId:'SYNTHETIC-ID',nameEnglish:'Synthetic Staff',nameNepali:'नमुना',appointment:'ecd',level:'ECD',date:'2083-04-01',address:'',qualification:'',subject:'',phone:''};
for(const appointment of Object.keys(APPOINTMENT_TYPES)){
 const row=manualStaffImportCells({schoolId,fields:{...fields,appointment}})[1];
 assert.equal(row[6],APPOINTMENT_TYPES[appointment]);assert.equal(row[10],'कार्यरत');
 const p=projectRegisteredSalaryStaff({schoolId,staffDocuments:[{id:'synthetic',data:{schoolId,staffId:row[0],nameEnglish:row[2],nameNepali:row[1],appointmentType:row[6],status:row[10]}}]});
 assert.equal(p.staff[0].appointment,appointment);
}
for(const patch of [{employeeId:''},{nameEnglish:''},{appointment:'unknown'},{employeeId:'bad\nvalue'}])assert.throws(()=>manualStaffImportCells({schoolId,fields:{...fields,...patch}}));
console.log('PASS manual registration canonical 20 appointment types and registered salary roster projection');
