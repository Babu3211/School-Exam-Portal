// Private offline capacity preflight. No Firebase credentials, network, data writes or posting.
import {readSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {reviewSparkFinanceCapacity,planSparkPayrollDay} from './finance-spark-capacity.mjs';
const fail=()=>{throw Error('Capacity evidence missing, invalid, stale or incomplete');};
const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===[...k].sort().join(',');
const MAX_BYTES=262144;
export function reviewPrivateCapacityInput(raw,now){
 if(typeof raw!=='string'||Buffer.byteLength(raw)>MAX_BYTES)fail();
 let input;try{input=JSON.parse(raw)}catch{fail();}
 if(!exact(input,['usage','academicReserve','workloads']))fail();
 const r=reviewSparkFinanceCapacity({...input,now});
 // Never echo source references, school IDs, workload identifiers or raw evidence.
 return {format:'smss-private-capacity-preflight-v1',projectId:r.projectId,observedAt:r.observedAt,quotaDay:r.quotaDay,schoolCount:r.schoolCount,projected:r.projected,remaining:r.remaining,blockers:r.blockers,withinPlanningCeiling:r.withinPlanningCeiling,actualUsageIndependentlyVerified:false,quotaReserved:false,liveQuotaVerified:false,postingAuthorized:false,executionAllowed:false};
}
// Optional pilot mode: preserves the existing all-or-nothing review.
// Only row positions and counts leave private input, not school IDs.
export function reviewPrivatePayrollPilotInput(raw,now){
 if(typeof raw!=='string'||Buffer.byteLength(raw)>MAX_BYTES)fail();
 let input;try{input=JSON.parse(raw)}catch{fail();}
 if(!exact(input,['usage','academicReserve','workloads'])&&!exact(input,['usage','academicReserve','workloads','pilotSchoolLimit']))fail();
 const r=planSparkPayrollDay({...input,now});
 const planned=new Map(r.scheduled.map(w=>[w.schoolId,w.count]));
 const deferred=new Map(r.deferred.map(w=>[w.schoolId,w.reason]));
 const batches=input.workloads.map((w,i)=>({row:i+1,requestedStaff:w.count,scheduledStaff:planned.get(w.schoolId)??0,deferredStaff:w.count-(planned.get(w.schoolId)??0),reason:deferred.get(w.schoolId)??null}));
 return {format:'smss-private-payroll-pilot-preflight-v1',projectId:r.projectId,observedAt:r.observedAt,quotaDay:r.quotaDay,pilotSchoolLimit:r.pilotSchoolLimit,requestedSchools:r.requestedSchools,scheduledSchools:r.scheduledSchools,scheduledStaff:r.scheduledStaff,deferredStaff:r.deferredStaff,batches,projected:r.projected,remaining:r.remaining,withinPlanningCeiling:r.withinPlanningCeiling,allRequestedWorkFits:r.withinPlanningCeiling&&r.deferredStaff===0,planningOnly:true,actualUsageIndependentlyVerified:false,quotaReserved:false,liveQuotaVerified:false,schoolActivationAuthorized:false,postingAuthorized:false,executionAllowed:false};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  const pilot=process.argv.length===3&&process.argv[2]==='--payroll-pilot';
  if((!pilot&&process.argv.length!==2)||process.stdin.isTTY||process.env.GITHUB_ACTIONS==='true')fail();
  // Read bounded input through stdin, not filenames or command line arguments.
  const buf=Buffer.alloc(MAX_BYTES+1);let total=0;
  while(total<buf.length){const n=readSync(0,buf,total,buf.length-total,null);if(!n)break;total+=n;}
  if(total>MAX_BYTES)fail();
  const result=(pilot?reviewPrivatePayrollPilotInput:reviewPrivateCapacityInput)(buf.subarray(0,total).toString('utf8'),new Date().toISOString());
  console.log(JSON.stringify(result,null,2));
  process.exitCode=(pilot?result.allRequestedWorkFits:result.withinPlanningCeiling)?0:2;
 }catch{console.error('Capacity preflight stopped: missing, stale, invalid or incomplete private evidence; no authorization.');process.exitCode=1;}
}
