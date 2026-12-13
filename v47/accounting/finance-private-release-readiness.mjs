// Combined private operator preflight. Read-only; no authority to provision or post.
import {requirePrivateIdentityEnvironment} from './finance-private-identity-preflight.mjs';
import {inspectFinanceBootstrap} from './finance-private-bootstrap-readiness.mjs';
import {reviewPrivateCapacityInput} from './finance-private-capacity-preflight.mjs';
const refuse=()=>{throw Error('Combined private finance preflight refused');};
const exact=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===[...k].sort().join(',');
export async function inspectFinanceReleaseReadiness({auth,db,input,env,now}){
 requirePrivateIdentityEnvironment(env);
 if(!exact(input,['identity','capacity'])||!exact(input.identity,['schoolId','fiscalYear','makerToken','approverToken'])||typeof input.identity.schoolId!=='string'||!/^\d{9}$/.test(input.identity.schoolId))refuse();
 const capacity=reviewPrivateCapacityInput(JSON.stringify(input.capacity),now);
 if(!input.capacity.workloads.some(w=>w.schoolId===input.identity.schoolId))refuse();
 // Capacity evidence is validated before any production reads.
 const bootstrap=await inspectFinanceBootstrap({auth,db,input:input.identity,env});
 const blockers=[];
 if(bootstrap.makerGrant!=='matches')blockers.push('maker_grant');
 if(bootstrap.approverGrant!=='matches')blockers.push('approver_grant');
 if(bootstrap.salaryDraftControl!=='open')blockers.push('salary_draft_control');
 if(!capacity.withinPlanningCeiling)blockers.push('capacity_planning_ceiling');
 return {format:'smss-private-finance-release-preflight-v1',projectId:capacity.projectId,bootstrap,capacity,blockers,preflightChecksPassed:blockers.length===0,policyEvidenceVerified:false,backupEvidenceVerified:false,productionRuntimeVerified:false,actualUsageIndependentlyVerified:false,productionReady:false,writeAuthorized:false,postingAuthorized:false,paymentAuthorized:false};
}
