// Pure trusted-server planning step. No database, network, or live authority.
// All state must originate from one authenticated server-side transaction.
import {makePayroll2083Draft,monthIndex} from './nepal-payroll-2083.mjs';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const rev=x=>Number.isSafeInteger(x)&&x>=0;
const fail=()=>{throw Error('तलब सेटिङ वा स्वीकृति मिलेन।');};
const recordFields=['schoolId','fiscalYear','id','profile','createdBy','revision','status','reason','previewOnly','postingAuthorized'];
const keys=(o,allowed)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>allowed.includes(k));
const months=Array.from({length:12},(_,i)=>(i<9?'2083':'2084')+'-'+String((i+3)%12+1).padStart(2,'0'));
export function validateSalaryProfilePayload(scope,staff,profile){
 if(!keys(profile,['schoolId','fiscalYear','id','version','staffId','appointment','appointmentReference','payDecisionReference','fromMonth','toMonth','payBasis','scaleId','earnedGrades','scaleEligibilityReference','fixedPaisa','incentiveEligible','incentiveReference','rules'])||profile.schoolId!==scope.schoolId||profile.fiscalYear!==scope.fiscalYear||profile.version!==1||!Array.isArray(profile.rules)||profile.rules.some(r=>!keys(r,['componentId','method','amountPaisa','basisPoints','basis','prorate','reference','month'])))fail();
 if(profile.payBasis==='annex7'&&Object.hasOwn(profile,'fixedPaisa')||profile.payBasis==='fixed'&&(Object.hasOwn(profile,'scaleId')||Object.hasOwn(profile,'scaleEligibilityReference')))fail();
 const start=monthIndex(profile.fromMonth),end=monthIndex(profile.toMonth);if(start>end)fail();
 for(const rule of profile.rules)if(rule.month!==undefined&&(monthIndex(rule.month)<start||monthIndex(rule.month)>end))fail();
 for(const month of months.slice(start,end+1))makePayroll2083Draft({...scope,month,staff,profile,period:{unit:'month',fullUnits:1,paidUnits:1,reference:'profile-validation-only'},reference:'profile-validation-only',requireFunding:false});
 return profile;
}

export function planSalaryProfileTransition({actorUid,request,school,grant,year,config,old,now}){
 if(!keys(request,['schoolId','fiscalYear','recordId','action','expectedRevision','profile','reason']))fail();
 const {schoolId,fiscalYear,recordId,action,expectedRevision}=request,scope={schoolId,fiscalYear};
 const roles={create:'accountant',edit:'accountant',submit:'accountant',return:'approver',approve:'approver'};
 if(fiscalYear!=='2083/84'||!id(recordId)||!id(actorUid)||!Object.hasOwn(roles,action)||!rev(expectedRevision)||expectedRevision>=50)fail();

 if(typeof schoolId!=='string'||!/^\d{9}$/.test(schoolId)||typeof now!=='string'||!Number.isFinite(Date.parse(now))||new Date(now).toISOString()!==now)fail();
  if(school?.id!==schoolId||school.active!==true||grant?.uid!==actorUid||grant.schoolId!==schoolId||grant.active!==true||grant.role!==roles[action]||year?.schoolId!==schoolId||year.fiscalYear!==fiscalYear||year.status!=='open'||!['sandbox','bounded-ordinary-sandbox-v1','bounded-subledger-sandbox-v1'].includes(year.mode)||config?.schoolId!==schoolId||config.fiscalYear!==fiscalYear||config.mode!=='auxiliary-sandbox-v1'||config.module!=='payroll'||config.payrollPolicy!=='nepal-2083-v1'||!Array.isArray(config.profiles)||config.profiles.length>500||!Array.isArray(config.staff)||config.staff.length>200)fail();
  const cr=config.revision??0;if(!rev(cr)||!rev(cr+1))fail();
  if(old&&(!keys(old,recordFields)||Object.keys(old).length!==recordFields.length||!id(old.createdBy)||old.previewOnly!==true||!rev(old.revision)||old.revision<1||!old.profile||old.profile.schoolId!==schoolId||old.profile.fiscalYear!==fiscalYear||old.profile.id!==recordId||old.profile.version!==1||!id(old.profile.staffId)||Object.hasOwn(old.profile,'active')||Object.hasOwn(old.profile,'approval')))fail();
  if(!['create','edit'].includes(action)&&Object.hasOwn(request,'profile'))fail();
  if(action==='create'?old||expectedRevision!==0:!old||old.schoolId!==schoolId||old.fiscalYear!==fiscalYear||old.id!==recordId||old.revision!==expectedRevision||old.postingAuthorized!==false)fail();
  if(old&&['edit','submit'].includes(action)&&(old.createdBy!==actorUid||!['draft','returned'].includes(old.status)))fail();
  if(old&&['approve','return'].includes(action)&&(old.createdBy===actorUid||old.status!=='submitted'))fail();
  const reason=request.reason??'';if(typeof reason!=='string'||reason.length>300||action==='return'&&!reason.trim())fail();
  const fresh=['create','edit'].includes(action),profile=fresh?request.profile:old.profile;
  if(!profile||profile.id!==recordId||old&&old.profile.staffId!==profile.staffId||!id(profile.staffId))fail();
  const staff=config.staff.filter(x=>x.id===profile.staffId&&x.schoolId===schoolId&&x.active===true);
  if(action!=='return'){
   if(staff.length!==1)fail();validateSalaryProfilePayload(scope,staff[0],profile);
   const start=monthIndex(profile.fromMonth),end=monthIndex(profile.toMonth);
   if(config.profiles.some(x=>x.id===profile.id||x.staffId===profile.staffId&&x.active===true&&monthIndex(x.fromMonth)<=end&&monthIndex(x.toMonth)>=start))fail();
  }
  const revision=expectedRevision+1,status={create:'draft',edit:'draft',submit:'submitted',return:'returned',approve:'approved'}[action];
  const next={...scope,id:recordId,profile,createdBy:old?.createdBy??actorUid,revision,status,reason,previewOnly:true,postingAuthorized:false};

 if(action==='approve'&&config.profiles.length>=500)fail();
 const configPatch=action==='approve'?{revision:cr+1,profiles:[...config.profiles,{...profile,active:true,approval:{recordId,revision,approvedBy:actorUid,approvedAt:now}}]}:{revision:cr+1};
 const audit={...scope,recordId,revision,actorUid,action,at:now,reason,before:old??null,after:next};
 return {record:next,configPatch,audit,auditId:recordId+'-r'+revision,createRecord:!old,previewOnly:true,postingAuthorized:false,paymentAuthorized:false};
}
