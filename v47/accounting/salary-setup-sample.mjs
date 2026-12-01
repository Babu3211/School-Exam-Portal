// In-memory sample salary setup; no Firebase, network, real identity, storage or approval.
import {APPOINTMENT_TYPES,TEACHER_SCALE_2083,PAYROLL_COMPONENTS,makePayroll2083Draft,monthIndex} from './nepal-payroll-2083.mjs';
export const SAMPLE_SALARY_SCOPE=Object.freeze({schoolId:'000000000',fiscalYear:'2083/84'});
const staff=Object.entries(APPOINTMENT_TYPES).map(([type,name])=>Object.freeze({id:'sample-'+type,appointment:type,name:'नमुना '+name,schoolId:SAMPLE_SALARY_SCOPE.schoolId,active:true}));
const months=Array.from({length:12},(_,i)=>(i<9?'2083':'2084')+'-'+String((i+3)%12+1).padStart(2,'0'));
const deny=()=>{throw Error('नमुना तलब सेटिङ मिलेन।');};
const scopeMatches=o=>o?.schoolId===SAMPLE_SALARY_SCOPE.schoolId&&o?.fiscalYear===SAMPLE_SALARY_SCOPE.fiscalYear;
export function createSalarySetupSample(){
 const rows=new Map();
 function request(route,input){
  if(!scopeMatches(input))deny();
  if(route==='payroll/profile/read'){
   if(input.view!=='own'||input.cursor!==null||input.pageSize!==25)deny();
   return structuredClone({format:'smss-payroll-profile-page-v1',...SAMPLE_SALARY_SCOPE,view:'own',role:'accountant',yearStatus:'open',staff,appointments:APPOINTMENT_TYPES,scales:TEACHER_SCALE_2083,components:PAYROLL_COMPONENTS,rows:[...rows.values()],nextCursor:null,sampleOnly:true,postingAuthorized:false,paymentAuthorized:false});
  }
  if(route!=='payroll/profile/transaction'||!['create','edit'].includes(input.action)||!/^[-A-Za-z0-9_]{1,128}$/.test(input.recordId))deny();
  const p=input.profile,old=rows.get(input.recordId),person=staff.find(s=>s.id===p?.staffId);
  if(!scopeMatches(p)||p.id!==input.recordId||p.version!==1||!person||p.appointment!==person.appointment||!Array.isArray(p.rules))deny();
  if(input.action==='create'?(old||input.expectedRevision!==0||rows.size>=20):(!old||old.profile.staffId!==p.staffId||old.revision!==input.expectedRevision))deny();
  // One sample profile for each demo person; never infer eligibility.
  if([...rows.values()].some(r=>r.id!==p.id&&r.profile.staffId===p.staffId))deny();
  const start=monthIndex(p.fromMonth),end=monthIndex(p.toMonth);if(start>end)deny();
  if(p.rules.some(r=>r.month!==undefined&&(monthIndex(r.month)<start||monthIndex(r.month)>end)))deny();
  let sampleTotals;
  for(const month of months.slice(start,end+1)){
   const {row}=makePayroll2083Draft({...SAMPLE_SALARY_SCOPE,month,staff:person,profile:p,period:{unit:'month',fullUnits:1,paidUnits:1,reference:'SAMPLE'},reference:'SAMPLE',requireFunding:false});
   if(!sampleTotals)sampleTotals=row;
  }
  const record={id:p.id,profile:structuredClone(p),staffName:person.name,status:'draft',own:true,revision:input.expectedRevision+1,sampleTotals,postingAuthorized:false,paymentAuthorized:false};
  rows.set(record.id,record);return structuredClone({format:'smss-payroll-profile-receipt-v1',record,sampleOnly:true,postingAuthorized:false,paymentAuthorized:false});
 }
 return {request,count:()=>rows.size,staffCount:staff.length};
}
