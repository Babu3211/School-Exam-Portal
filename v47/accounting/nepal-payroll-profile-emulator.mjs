// Salary setting maker/checker workflow for local synthetic emulators only.
// Never edit an already approved profile or a real staff record.
import {verifyFinanceEmulatorToken} from './finance-auth-transaction-emulator.mjs';
import {financeStoragePaths} from './finance-storage-plan.mjs';
import {makePayroll2083Draft,monthIndex} from './nepal-payroll-2083.mjs';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const rev=x=>Number.isSafeInteger(x)&&x>=0;
const fail=()=>{throw Error('तलब सेटिङ वा स्वीकृति मिलेन।');};
const keys=(o,allowed)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>allowed.includes(k));
const months=Array.from({length:12},(_,i)=>(i<9?'2083':'2084')+'-'+String((i+3)%12+1).padStart(2,'0'));
function validateProfile(scope,staff,profile){
 if(!keys(profile,['schoolId','fiscalYear','id','version','staffId','appointment','appointmentReference','payDecisionReference','fromMonth','toMonth','payBasis','scaleId','earnedGrades','scaleEligibilityReference','fixedPaisa','incentiveEligible','incentiveReference','rules'])||profile.schoolId!==scope.schoolId||profile.fiscalYear!==scope.fiscalYear||profile.version!==1||!Array.isArray(profile.rules)||profile.rules.some(r=>!keys(r,['componentId','method','amountPaisa','basisPoints','basis','prorate','reference','month'])))fail();
 if(profile.payBasis==='annex7'&&Object.hasOwn(profile,'fixedPaisa')||profile.payBasis==='fixed'&&(Object.hasOwn(profile,'scaleId')||Object.hasOwn(profile,'scaleEligibilityReference')))fail();
 const start=monthIndex(profile.fromMonth),end=monthIndex(profile.toMonth);if(start>end)fail();
 for(const rule of profile.rules)if(rule.month!==undefined&&(monthIndex(rule.month)<start||monthIndex(rule.month)>end))fail();
 for(const month of months.slice(start,end+1))makePayroll2083Draft({...scope,month,staff,profile,period:{unit:'month',fullUnits:1,paidUnits:1,reference:'profile-validation-only'},reference:'profile-validation-only',requireFunding:false});
 return profile;
}
export async function commitSalaryProfileEmulator({auth,db,idToken,request}){
 const user=await verifyFinanceEmulatorToken({auth,db,idToken});
 if(!keys(request,['schoolId','fiscalYear','recordId','action','expectedRevision','profile','reason']))fail();
 const {schoolId,fiscalYear,recordId,action,expectedRevision}=request,scope={schoolId,fiscalYear},p=financeStoragePaths(schoolId,fiscalYear);
 const roles={create:'accountant',edit:'accountant',submit:'accountant',return:'approver',approve:'approver'};
 if(fiscalYear!=='2083/84'||!id(recordId)||!id(user.uid)||!Object.hasOwn(roles,action)||!rev(expectedRevision)||expectedRevision>=50)fail();
 const root=p.year+'/auxiliary/payroll',record=db.doc(root+'/profile_reviews/'+recordId);
 return db.runTransaction(async tx=>{
  const [s,g,y,c,r]=await tx.getAll(db.doc(p.school),db.doc(p.grants+'/'+user.uid),db.doc(p.year),db.doc(root),record);
  const school=s.data(),grant=g.data(),year=y.data(),config=c.data(),old=r.data();
  if(school?.id!==schoolId||school.active!==true||grant?.uid!==user.uid||grant.schoolId!==schoolId||grant.active!==true||grant.role!==roles[action]||year?.schoolId!==schoolId||year.fiscalYear!==fiscalYear||year.status!=='open'||!['sandbox','bounded-ordinary-sandbox-v1','bounded-subledger-sandbox-v1'].includes(year.mode)||config?.schoolId!==schoolId||config.fiscalYear!==fiscalYear||config.mode!=='auxiliary-sandbox-v1'||config.module!=='payroll'||config.payrollPolicy!=='nepal-2083-v1'||!Array.isArray(config.profiles)||config.profiles.length>500||!Array.isArray(config.staff)||config.staff.length>200)fail();
  const cr=config.revision??0;if(!rev(cr)||!rev(cr+1))fail();
  if(action==='create'?old||expectedRevision!==0:!old||old.schoolId!==schoolId||old.fiscalYear!==fiscalYear||old.id!==recordId||old.revision!==expectedRevision||old.postingAuthorized!==false)fail();
  if(old&&['edit','submit'].includes(action)&&(old.createdBy!==user.uid||!['draft','returned'].includes(old.status)))fail();
  if(old&&['approve','return'].includes(action)&&(old.createdBy===user.uid||old.status!=='submitted'))fail();
  const reason=request.reason??'';if(typeof reason!=='string'||reason.length>300||action==='return'&&!reason.trim())fail();
  const fresh=['create','edit'].includes(action),profile=fresh?request.profile:old.profile;
  if(!profile||profile.id!==recordId||old&&old.profile.staffId!==profile.staffId||!id(profile.staffId))fail();
  const staff=config.staff.filter(x=>x.id===profile.staffId&&x.schoolId===schoolId&&x.active===true);
  if(action!=='return'){
   if(staff.length!==1)fail();validateProfile(scope,staff[0],profile);
   const start=monthIndex(profile.fromMonth),end=monthIndex(profile.toMonth);
   if(config.profiles.some(x=>x.id===profile.id||x.staffId===profile.staffId&&x.active===true&&monthIndex(x.fromMonth)<=end&&monthIndex(x.toMonth)>=start))fail();
  }
  const revision=expectedRevision+1,status={create:'draft',edit:'draft',submit:'submitted',return:'returned',approve:'approved'}[action],now=new Date().toISOString();
  const next={...scope,id:recordId,profile,createdBy:old?.createdBy??user.uid,revision,status,reason,previewOnly:true,postingAuthorized:false};
  const audit=db.doc(root+'/profile_audit/'+recordId+'-r'+revision);
  if((await tx.get(audit)).exists)fail();
  if(action==='approve'){
   if(config.profiles.length>=500)fail();
   tx.update(db.doc(root),{revision:cr+1,profiles:[...config.profiles,{...profile,active:true,approval:{recordId,revision,approvedBy:user.uid,approvedAt:now}}]});
  }else tx.update(db.doc(root),{revision:cr+1});
  if(old)tx.set(record,next);else tx.create(record,next);
  tx.create(audit,{...scope,recordId,revision,actorUid:user.uid,action,at:now,reason,before:old??null,after:next});
  return {format:'smss-payroll-profile-receipt-v1',record:next,emulatorOnly:true,postingAuthorized:false,paymentAuthorized:false};
 });
}
