// Private review only. No Firestore, network, writes, approval, payroll eligibility or payment.
// Use authoritative schools/{schoolId}/staff document IDs, not name-based matching.
// Do not copy contact, address, Auth identifiers or bank/tax information.
import {v46StaffExcelRow} from '../v46-staff-excel-schema.mjs';
import {resolveStaffAppointment} from '../staff-appointment-types.mjs';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const clean=x=>typeof x==='string'&&x.trim().length>0&&x.trim().length<=160&&!/[\u0000-\u001f\u007f]/.test(x);
const fail=()=>{throw Error('Salary roster review: invalid or incomplete school scope');};
export function reviewSalaryStaffRoster({schoolId,staffDocuments,existingPayrollStaff,completeSnapshot}){
 if(!/^\d{9}$/.test(schoolId)||completeSnapshot!==true||!Array.isArray(staffDocuments)||staffDocuments.length>200||!Array.isArray(existingPayrollStaff)||existingPayrollStaff.length>200)fail();
 const docs=new Map(),employeeIds=new Map(),existing=new Map(),eligible=[],review=[],unchanged=[],missing=[],unlinked=[];
 for(const r of existingPayrollStaff){
  if(!id(r?.id)||r.schoolId!==schoolId||typeof r.active!=='boolean'||!clean(r.name)||existing.has(r.id))fail();
  existing.set(r.id,r);
 }
 for(const doc of staffDocuments){
  if(!id(doc?.id)||docs.has(doc.id)||!doc.data||doc.data.schoolId!==schoolId)fail();
  const r=doc.data,fields=v46StaffExcelRow(r),employee=fields[0],name=fields[2],nepali=fields[1];
  const key=clean(employee)?employee.trim().normalize('NFKC').toUpperCase():null;
  if(key){const ids=employeeIds.get(key)??[];ids.push(doc.id);employeeIds.set(key,ids);}
  docs.set(doc.id,{id:doc.id,key,name,nepali,record:r});
 }
 for(const x of docs.values()){
  const reasons=[],r=x.record,old=existing.get(x.id);
  if(!x.key)reasons.push('missing_employee_id');
  else if(employeeIds.get(x.key).length!==1)reasons.push('duplicate_employee_id');
  if(!clean(x.name))reasons.push('missing_english_name');
  const status=typeof r.status==='string'?r.status.trim().toLowerCase():'';
  const activeStatus=['कार्यरत','active','working'].includes(status);
  // V46 export supplies a display default; absence is not eligibility evidence.
  if(!activeStatus||r.active===false)reasons.push('employment_status_review');
  if(old&&(old.active!==true||old.name!==x.name))reasons.push('existing_payroll_identity_review');
  if(reasons.length){review.push({id:x.id,reasons});continue;}
  const appointment=resolveStaffAppointment(r.appointmentType);const person={id:x.id,schoolId,name:x.name.trim(),active:true,...(appointment?{appointment}:{})};
  eligible.push(person);
  if(old)unchanged.push(x.id);else missing.push(person);
 }
 for(const r of existing.values())if(!docs.has(r.id))unlinked.push(r.id);
 return {format:'smss-salary-staff-roster-review-v1',schoolId,sourceCount:docs.size,existingCount:existing.size,eligible,unchanged,missing,review,unlinked,appointmentReview:eligible.filter(p=>!p.appointment).map(p=>p.id),readyForIndependentReview:review.length===0&&unlinked.length===0,previewOnly:true,approved:false,writeAuthorized:false,postingAuthorized:false,paymentAuthorized:false};
}
