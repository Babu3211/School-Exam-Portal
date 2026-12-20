// Existing Salary Setup form -> immutable direct-browser proposal.
// Do not silently discard unsupported allowances, deductions or incentive.
import {monthIndex,TEACHER_SCALE_2083,PAYROLL_COMPONENTS,makePayroll2083Draft} from './nepal-payroll-2083.mjs';
const fail=()=>{throw Error('यो परीक्षणमा भत्ता/कट्टी, संशोधित स्केल वा अन्य असमर्थित विवरण सुरक्षित गर्न मिल्दैन।');};
export function mapSalaryFormProposal(profile,{schoolId,approverUid,proposalId}){
 if(!profile||profile.schoolId!==schoolId||profile.fiscalYear!=='2083/84'||profile.version!==1||!Array.isArray(profile.rules)||profile.rules.length!==0||profile.incentiveEligible!==false||!['fixed','annex7'].includes(profile.payBasis))fail();
 const fromPeriod=monthIndex(profile.fromMonth)+1,toPeriod=monthIndex(profile.toMonth)+1;
 const input={schoolId,proposalId,staffId:profile.staffId,approverUid,fromPeriod,toPeriod,appointmentReference:profile.appointmentReference,decisionReference:profile.payDecisionReference,payBasis:profile.payBasis};
 if(profile.payBasis==='fixed'){if(profile.earnedGrades!==0)fail();return {...input,fixedPaisa:profile.fixedPaisa};}
 if(!TEACHER_SCALE_2083.some(x=>x.id===profile.scaleId))fail();
 return {...input,scaleId:profile.scaleId,earnedGrades:profile.earnedGrades,eligibilityReference:profile.scaleEligibilityReference};
}
export function createSalaryFormProposalSaver({client,schoolId,approverUid}){
 return async(profile,proposalId)=>{
  const input=mapSalaryFormProposal(profile,{schoolId,approverUid,proposalId});
  const receipt=await client.save(input);
  if(receipt?.proposalId!==proposalId||receipt.proposalStored!==true||receipt.postingAuthorized!==false||receipt.paymentAuthorized!==false)fail();
  return receipt;
 };
}

// Full-profile proposal candidate: a pure preflight, NOT a Firestore writer.
// The existing narrow SDK transport remains unchanged until independent rules
// enforce this schema and verified maker/checker authorization server-side.
export function prepareFullSalaryProfileProposal(profile,{schoolId,staff,makerUid,approverUid,proposalId}={}){
 const refuse=()=>{throw Error('पूर्ण तलब प्रस्तावको विवरण वा सीमा मिलेन।');};
 const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
 const evidence=x=>typeof x==='string'&&x===x.trim()&&x.length>0&&x.length<=300&&!/[\u0000-\u001f\u007f]/.test(x);
 const money=x=>Number.isSafeInteger(x)&&x>=0&&x<=1000000000;
 const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===[...keys].sort().join(',');
 if(typeof schoolId!=='string'||!/^\d{9}$/.test(schoolId)||!id(makerUid)||!id(approverUid)||makerUid===approverUid||typeof proposalId!=='string'||!/^[a-f0-9]{32}$/.test(proposalId))refuse();
 if(!profile||profile.schoolId!==schoolId||profile.fiscalYear!=='2083/84'||profile.version!==1||!id(profile.id)||!id(profile.staffId)||staff?.id!==profile.staffId||staff.schoolId!==schoolId||staff.active!==true||staff.appointment!==profile.appointment||typeof staff.name!=='string'||!staff.name.trim()||staff.name.length>160||!['fixed','annex7'].includes(profile.payBasis)||typeof profile.incentiveEligible!=='boolean'||!evidence(profile.appointmentReference)||!evidence(profile.payDecisionReference))refuse();
 const fixed=profile.payBasis==='fixed';
 const fields=['schoolId','fiscalYear','id','version','staffId','appointment','fromMonth','toMonth','appointmentReference','payDecisionReference','payBasis','earnedGrades','incentiveEligible','rules',...(fixed?['fixedPaisa']:['scaleId','scaleEligibilityReference']),...(profile.incentiveEligible?['incentiveReference']:[])];
 if(!exact(profile,fields)||!Array.isArray(profile.rules)||profile.rules.length>40)refuse();
 if(fixed){if(!money(profile.fixedPaisa)||profile.fixedPaisa===0||profile.earnedGrades!==0||profile.incentiveEligible)refuse();}
 else {const scale=TEACHER_SCALE_2083.find(s=>s.id===profile.scaleId);if(!scale||!Number.isInteger(profile.earnedGrades)||profile.earnedGrades<0||profile.earnedGrades>scale.maxGrades||!evidence(profile.scaleEligibilityReference)||profile.incentiveEligible&&!evidence(profile.incentiveReference))refuse();}
 const from=monthIndex(profile.fromMonth),to=monthIndex(profile.toMonth);if(from>to)refuse();
 const rules=profile.rules.map(r=>{
  if(!r||!PAYROLL_COMPONENTS.some(c=>c.id===r.componentId)||['grade','incentive'].includes(r.componentId)||!['fixed','rate'].includes(r.method)||typeof r.prorate!=='boolean'||!evidence(r.reference))refuse();
  const rate=r.method==='rate',keys=['componentId','method','prorate','reference',...(rate?['basisPoints','basis']:['amountPaisa']),...(Object.hasOwn(r,'month')?['month']:[])];
  if(!exact(r,keys))refuse();
  if(rate){if(r.componentId==='tax'||!Number.isInteger(r.basisPoints)||r.basisPoints<0||r.basisPoints>10000||!['base','basePlusGrade'].includes(r.basis))refuse();}
  else if(!money(r.amountPaisa))refuse();
  if(Object.hasOwn(r,'month')){const m=monthIndex(r.month);if(m<from||m>to)refuse();}
  return {...r};
 });
 const proposedProfile={...profile,rules},monthly=[];
 for(let i=from;i<=to;i++){
  const month=(i<9?'2083':'2084')+'-'+String((i+3)%12+1).padStart(2,'0');
  const {row}=makePayroll2083Draft({schoolId,fiscalYear:'2083/84',month,staff,profile:proposedProfile,period:{unit:'month',fullUnits:1,paidUnits:1,reference:'PROPOSAL PREFLIGHT'},reference:'PROPOSAL PREFLIGHT',requireFunding:false});
  if(![row.basicPaisa,row.grossPaisa,row.deductionPaisa,row.netPaisa,row.employerContributionPaisa,row.totalEmployerCostPaisa,...row.lines.map(l=>l.amountPaisa)].every(money))refuse();
  monthly.push({month,basicPaisa:row.basicPaisa,grossPaisa:row.grossPaisa,deductionPaisa:row.deductionPaisa,netPaisa:row.netPaisa,employerContributionPaisa:row.employerContributionPaisa,totalEmployerCostPaisa:row.totalEmployerCostPaisa});
 }
 return {proposal:{schema:'browser-full-salary-profile-candidate-v1',schoolId,fiscalYear:'2083/84',proposalId,makerUid,approverUid,profile:structuredClone(proposedProfile)},monthly,previewOnly:true,serverAuthorizationVerified:false,proposalStored:false,profileActivated:false,postingAuthorized:false,paymentAuthorized:false};
}

// Optional full-draft form adapter. Staff comes from the scoped roster loader,
// never from editable form fields; the SDK repeats preflight and server readback.
// A draft receipt must not be promoted to an approved proposal.
export function createFullSalaryFormDraftSaver({client,schoolId,approverUid,loadStaff,readOnly=false}){
 const method=readOnly===true?'reconcile':'save';
 if(typeof client?.[method]!=='function'||typeof loadStaff!=='function')fail();
 return async(profile,proposalId)=>{
  if(profile?.schoolId!==schoolId||typeof profile.staffId!=='string')fail();
  const staff=await loadStaff(schoolId,profile.staffId);
  if(staff?.schoolId!==schoolId||staff.id!==profile.staffId||staff.active!==true||staff.appointment!==profile.appointment)fail();
  const r=await client[method](profile,{schoolId,staff,approverUid,proposalId});
  if(r?.proposalId!==proposalId||r.draftStored!==true||r.proposalStored!==false||r.serverFinancialValidation!==false||r.profileActivated!==false||r.postingAuthorized!==false||r.paymentAuthorized!==false)fail();
  return r;
 };
}
