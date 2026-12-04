// In-memory sample salary setup; no Firebase, network, real identity, storage or approval.
import {APPOINTMENT_TYPES,TEACHER_SCALE_2083,PAYROLL_COMPONENTS,makePayroll2083Draft,monthIndex} from './nepal-payroll-2083.mjs';
import {createSalaryScaleRevisionBook} from './salary-scale-revisions.mjs';
export const SAMPLE_SALARY_SCOPE=Object.freeze({schoolId:'000000000',fiscalYear:'2083/84'});
const sampleStaff=Object.entries(APPOINTMENT_TYPES).map(([type,name])=>Object.freeze({id:'sample-'+type,appointment:type,name:'नमुना '+name,schoolId:SAMPLE_SALARY_SCOPE.schoolId,active:true}));
const months=Array.from({length:12},(_,i)=>(i<9?'2083':'2084')+'-'+String((i+3)%12+1).padStart(2,'0'));
const deny=()=>{throw Error('नमुना तलब सेटिङ मिलेन।');};
const scopeMatches=o=>o?.schoolId===SAMPLE_SALARY_SCOPE.schoolId&&o?.fiscalYear===SAMPLE_SALARY_SCOPE.fiscalYear;
export function createSalarySetupSample({registeredStaff=null,backupSchoolId='000000000'}={}){
 if(typeof backupSchoolId!=='string'||!/^\d{9}$/.test(backupSchoolId))deny();
 if(registeredStaff!==null&&(!Array.isArray(registeredStaff)||registeredStaff.length>200||new Set(registeredStaff.map(p=>p?.id)).size!==registeredStaff.length||registeredStaff.some(p=>!p||typeof p.id!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(p.id)||typeof p.name!=='string'||!p.name.trim()||p.name.length>160||!Object.hasOwn(APPOINTMENT_TYPES,p.appointment)||p.active!==true)))deny();
 // Registered identity is a read-only projection. Calculation stays in synthetic scope, memory only.
 const staff=registeredStaff===null?sampleStaff:registeredStaff.map(({id,name,appointment})=>Object.freeze({id,name,appointment,schoolId:SAMPLE_SALARY_SCOPE.schoolId,active:true}));
 let rows=new Map(),scaleBook=createSalaryScaleRevisionBook();
 function request(route,input){
  if(!scopeMatches(input))deny();
  if(route==='payroll/profile/read'){
   if(input.view!=='own'||input.cursor!==null||input.pageSize!==25)deny();
   return structuredClone({format:'smss-payroll-profile-page-v1',...SAMPLE_SALARY_SCOPE,view:'own',role:'accountant',yearStatus:'open',staff,appointments:APPOINTMENT_TYPES,scales:TEACHER_SCALE_2083,scaleRevisions:scaleBook.history(),components:PAYROLL_COMPONENTS,rows:[...rows.values()],nextCursor:null,sampleOnly:true,postingAuthorized:false,paymentAuthorized:false});
  }
  if(route!=='payroll/profile/transaction'||!['create','edit'].includes(input.action)||!/^[-A-Za-z0-9_]{1,128}$/.test(input.recordId))deny();
  const p=input.profile,old=rows.get(input.recordId),person=staff.find(s=>s.id===p?.staffId);
  if(!scopeMatches(p)||p.id!==input.recordId||p.version!==1||!person||p.appointment!==person.appointment||!Array.isArray(p.rules))deny();
  if(input.action==='create'?(old||input.expectedRevision!==0||rows.size>=staff.length):(!old||old.profile.staffId!==p.staffId||old.revision!==input.expectedRevision))deny();
  // One sample profile for each demo person; never infer eligibility.
  if([...rows.values()].some(r=>r.id!==p.id&&r.profile.staffId===p.staffId))deny();
  const start=monthIndex(p.fromMonth),end=monthIndex(p.toMonth);if(start>end)deny();
  if(p.rules.some(r=>r.month!==undefined&&(monthIndex(r.month)<start||monthIndex(r.month)>end)))deny();
  let sampleTotals;const monthlyScalePreview=[];
  for(const month of months.slice(start,end+1)){
   const scale=p.payBasis==='annex7'?scaleBook.forMonth(p.scaleId,month):null;
   const {row}=makePayroll2083Draft({...SAMPLE_SALARY_SCOPE,month,staff:person,profile:p,period:{unit:'month',fullUnits:1,paidUnits:1,reference:'SAMPLE'},reference:'SAMPLE',requireFunding:false,sampleScaleOverride:scale?.revision>0?scale:null});
   monthlyScalePreview.push({month,revision:scale?.revision??null,basicPaisa:row.basicPaisa,grossPaisa:row.grossPaisa,netPaisa:row.netPaisa});
   if(!sampleTotals)sampleTotals=row;
  }
  const record={id:p.id,profile:structuredClone(p),staffName:person.name,status:'draft',own:true,revision:input.expectedRevision+1,sampleTotals,monthlyScalePreview,postingAuthorized:false,paymentAuthorized:false};
  rows.set(record.id,record);return structuredClone({format:'smss-payroll-profile-receipt-v1',record,sampleOnly:true,postingAuthorized:false,paymentAuthorized:false});
 }
 function calculateMonth({staffId,month,period,adjustments=[]}){
  const person=staff.find(p=>p.id===staffId),saved=[...rows.values()].find(r=>r.profile.staffId===staffId);if(!person||!saved)deny();
  const profile=saved.profile,scale=profile.payBasis==='annex7'?scaleBook.forMonth(profile.scaleId,month):null;
  const result=makePayroll2083Draft({...SAMPLE_SALARY_SCOPE,month,staff:person,profile,period,reference:'SAMPLE-MONTHLY',adjustments,requireFunding:false,sampleScaleOverride:scale?.revision>0?scale:null});
  return structuredClone({month,staffId,row:result.row,profileRevision:saved.revision,sampleOnly:true,postingAuthorized:false,paymentAuthorized:false});
 }
 // Reuse the validated single-month calculation; no cross-staff adjustments,
 // no persistence, no approval, and no partially returned period.
 function calculateRange({staffIds,fromMonth,toMonth,reference,oneTimeAllowance=null,staffAdjustments=[]}){
  const from=monthIndex(fromMonth),to=monthIndex(toMonth);
  if(from>to||!Array.isArray(staffIds)||!staffIds.length||staffIds.length>200||new Set(staffIds).size!==staffIds.length||typeof reference!=='string'||!reference.trim()||reference.length>300)deny();
  const selectedMonths=months.slice(from,to+1),totals={basicPaisa:0,allowancePaisa:0,grossPaisa:0,deductionPaisa:0,netPaisa:0,employerContributionPaisa:0,totalEmployerCostPaisa:0};
  if(oneTimeAllowance!==null){
   const a=oneTimeAllowance;
   if(!a||!['festival','dress'].includes(a.componentId)||!selectedMonths.includes(a.month)||typeof a.reference!=='string'||!a.reference.trim()||a.reference.length>300)deny();
   if(a.componentId==='dress'&&(!Number.isSafeInteger(a.amountPaisa)||a.amountPaisa<=0)||a.componentId==='festival'&&a.amountPaisa!==undefined)deny();
  }
  // Each adjustment belongs to exactly one selected staff member and month.
  // No duplicate entries, cross-period deductions, automatic approvals or persistence.
  if(!Array.isArray(staffAdjustments)||staffAdjustments.length>staffIds.length*selectedMonths.length)deny();
  const changes=new Map();
  for(const a of staffAdjustments){
   if(!a||!staffIds.includes(a.staffId)||!selectedMonths.includes(a.month)||typeof a.reference!=='string'||!a.reference.trim()||a.reference.length>300||!Number.isInteger(a.fullDays)||a.fullDays<1||a.fullDays>31||!Number.isInteger(a.paidDays)||a.paidDays<0||a.paidDays>a.fullDays||!Number.isSafeInteger(a.advancePaisa)||a.advancePaisa<0)deny();
   const key=a.staffId+'|'+a.month;if(changes.has(key))deny();changes.set(key,a);
  }
  const add=(target,key,amount)=>{if(!Number.isSafeInteger(amount)||amount<0||!Number.isSafeInteger(target[key]+amount))deny();target[key]+=amount;};
  const result=staffIds.map(id=>{
   const person=staff.find(p=>p.id===id),saved=[...rows.values()].find(r=>r.profile.staffId===id);
   if(!person||!saved||saved.profile.fromMonth>fromMonth||saved.profile.toMonth<toMonth)throw Error('छानिएको कर्मचारीको सम्पूर्ण अवधिको तलब सेटिङ छैन।');
   const sum=Object.fromEntries(Object.keys(totals).map(k=>[k,0]));
   const monthly=selectedMonths.map(month=>{const change=changes.get(id+'|'+month),period=change?{unit:'days',fullUnits:change.fullDays,paidUnits:change.paidDays,reference:change.reference.trim()}:{unit:'month',fullUnits:1,paidUnits:1,reference:reference.trim()};const adjustments=change?.advancePaisa?[{componentId:'loan',method:'fixed',amountPaisa:change.advancePaisa,reference:change.reference.trim(),prorate:false,month}]:[];let calc=calculateMonth({staffId:id,month,period,adjustments});
    if(oneTimeAllowance?.month===month){
     const a=oneTimeAllowance;
     const amountPaisa=a.componentId==='dress'?a.amountPaisa:calc.row.basicPaisa+(calc.row.lines.find(l=>l.componentId==='grade')?.amountPaisa??0);
     if(!Number.isSafeInteger(amountPaisa)||amountPaisa<=0)deny();
     calc=calculateMonth({staffId:id,month,period,adjustments:[...adjustments,{componentId:a.componentId,method:'fixed',amountPaisa,reference:a.reference.trim(),prorate:false,month}]});
    }for(const k of Object.keys(sum))add(sum,k,calc.row[k]);return calc;});
   if(sum.grossPaisa-sum.deductionPaisa!==sum.netPaisa||sum.grossPaisa+sum.employerContributionPaisa!==sum.totalEmployerCostPaisa)deny();
   for(const k of Object.keys(totals))add(totals,k,sum[k]);
   return {staffId:id,staffName:person.name,appointment:person.appointment,monthly,...sum};
  });
  return structuredClone({format:'smss-sample-payroll-period-v1',months:selectedMonths,rows:result,totals,sampleOnly:true,postingAuthorized:false,paymentAuthorized:false});
 }
 // Portable draft-only backup. Rebuild all calculations from validated inputs,
 // never restore cached amounts, staff identities, approval flags or credentials.
 const backupFormat='smss-salary-draft-backup-v1';
 function validatedBackupAdjustments(changes){
  if(!Array.isArray(changes)||changes.length>staff.length*12)deny();
  const seen=new Set(),keys=['staffId','month','fullDays','paidDays','advancePaisa','reference'];
  return changes.map(a=>{
   if(!a||typeof a!=='object'||Array.isArray(a)||Object.keys(a).sort().join(',')!==[...keys].sort().join(','))deny();
   const person=staff.find(p=>p.id===a.staffId),key=a.staffId+'|'+a.month;
   if(!person||seen.has(key))deny();
   // Validate the same rules and exact amounts as the period calculation.
   calculateRange({staffIds:[a.staffId],fromMonth:a.month,toMonth:a.month,reference:a.reference,staffAdjustments:[a]});
   seen.add(key);return {...a,reference:a.reference.trim()};
  });
 }
 function backup(staffAdjustments=[]){const adjustments=validatedBackupAdjustments(staffAdjustments);return JSON.stringify({format:backupFormat,staffAdjustments:adjustments,schoolId:backupSchoolId,fiscalYear:SAMPLE_SALARY_SCOPE.fiscalYear,sampleOnly:true,profiles:[...rows.values()].map(r=>r.profile),scales:scaleBook.history().map(r=>({scaleId:r.id,effectiveMonth:r.effectiveMonth,basePaisa:r.basePaisa,gradePaisa:r.gradePaisa,maxGrades:r.maxGrades,reference:r.reference}))});}
 function restore(text){
  const fail=()=>{throw Error('नमुना तलब सेटिङ Backup मिलेन; पुरानो सेटिङ यथावत् छ।');};
  if(typeof text!=='string'||text.length>4000000)fail();
  let value;try{value=JSON.parse(text);}catch{fail();}
  const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>keys.includes(k));
  if(!exact(value,['format','schoolId','fiscalYear','sampleOnly','profiles','scales','staffAdjustments'])||value.format!==backupFormat||value.schoolId!==backupSchoolId||value.fiscalYear!==SAMPLE_SALARY_SCOPE.fiscalYear||value.sampleOnly!==true||!Array.isArray(value.profiles)||value.profiles.length>staff.length||!Array.isArray(value.scales)||value.scales.length>121)fail();
  let staffAdjustments;const priorRows=rows,priorScales=scaleBook;rows=new Map();scaleBook=createSalaryScaleRevisionBook();
  try{
   for(const r of value.scales){if(!exact(r,['scaleId','effectiveMonth','basePaisa','gradePaisa','maxGrades','reference']))fail();scaleBook.add(r);}
   for(const p of value.profiles){
    if(!exact(p,['schoolId','fiscalYear','id','version','staffId','appointment','fromMonth','toMonth','appointmentReference','payDecisionReference','payBasis','earnedGrades','incentiveEligible','scaleId','scaleEligibilityReference','fixedPaisa','incentiveReference','rules'])||!Array.isArray(p.rules)||p.rules.some(r=>!exact(r,['componentId','method','amountPaisa','basisPoints','basis','prorate','reference','month'])))fail();
    request('payroll/profile/transaction',{...SAMPLE_SALARY_SCOPE,recordId:p.id,action:'create',expectedRevision:0,profile:p});
   }
   staffAdjustments=validatedBackupAdjustments(Object.hasOwn(value,'staffAdjustments')?value.staffAdjustments:[]);
  }catch{rows=priorRows;scaleBook=priorScales;fail();}
  return {profileCount:rows.size,scaleCount:scaleBook.history().length,staffAdjustments,sampleOnly:true,postingAuthorized:false,paymentAuthorized:false};
 }
 return {backup,restore,request,calculateMonth,calculateRange,count:()=>rows.size,staffCount:staff.length,addScaleRevision:(...args)=>scaleBook.add(...args),addScaleRevisions:(...args)=>scaleBook.addBatch(...args),scaleHistory:()=>scaleBook.history(),scaleForMonth:(...args)=>scaleBook.forMonth(...args)};
}
