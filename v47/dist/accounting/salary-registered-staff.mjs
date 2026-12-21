// Shared projection for registered staff selection; no I/O or real salary writes.
import {reviewSalaryStaffRoster} from './salary-staff-roster-review.mjs';
export function projectRegisteredSalaryStaff({schoolId,staffDocuments}){
 const result=reviewSalaryStaffRoster({schoolId,staffDocuments,existingPayrollStaff:[],completeSnapshot:true});
 const staff=result.eligible.filter(p=>p.appointment).map(({id,name,appointment})=>({id,name,appointment,active:true}));
 return {sourceCount:result.sourceCount,staff,excludedCount:result.sourceCount-staff.length,previewOnly:true,postingAuthorized:false};
}
