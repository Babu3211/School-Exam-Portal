// Existing Salary Setup form -> immutable direct-browser proposal.
// Do not silently discard unsupported allowances, deductions or incentive.
import {monthIndex,TEACHER_SCALE_2083} from './nepal-payroll-2083.mjs';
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
