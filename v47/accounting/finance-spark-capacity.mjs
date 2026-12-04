// Capacity review for the shared V47 Firestore Standard Spark project.
// Official limits: https://firebase.google.com/docs/firestore/quotas
// No live metrics query, reservation, authorization or change to billing.
// A 70% planning ceiling is our conservative policy, not Google's quota.
// Current usage + remaining academic demand + proposed accounting demand
// are project-wide, not per-school. Operator must supply measured estimates.
export const SPARK_STANDARD_LIMITS=Object.freeze({reads:50000,writes:20000,deletes:20000,storageBytes:1073741824});
export const FINANCE_PLANNING_LIMITS=Object.freeze({reads:35000,writes:14000,deletes:14000,storageBytes:751619276});
const projectId='smss-exam-portal-v47';
const fields=Object.keys(SPARK_STANDARD_LIMITS);
const deny=()=>{throw Error('Spark capacity review: invalid or missing usage evidence');};
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===[...keys].sort().join(',');
const integer=x=>Number.isSafeInteger(x)&&x>=0;
const validVector=x=>exact(x,fields)&&fields.every(k=>integer(x[k]));
const ref=x=>typeof x==='string'&&x===x.trim()&&x.length>0&&x.length<=200&&!/[\u0000-\u001f]/.test(x);
const date=x=>{if(typeof x!=='string'||!Number.isFinite(Date.parse(x))||new Date(x).toISOString()!==x)deny();return Date.parse(x);};
const quotaDay=t=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(t));
const add=(...a)=>{const n=a.reduce((s,v)=>s+v,0);if(!integer(n))deny();return n;};
const multiply=(a,b)=>{const n=a*b;if(!integer(n))deny();return n;};
export function reviewSparkFinanceCapacity({usage,academicReserve,workloads,now}){
 if(!exact(usage,['projectId','edition','plan','observedAt','sourceReference','counts'])||usage.projectId!==projectId||usage.edition!=='standard'||usage.plan!=='spark'||!ref(usage.sourceReference)||!validVector(usage.counts)||!validVector(academicReserve)||!Array.isArray(workloads)||!workloads.length||workloads.length>100)deny();
 const t=date(now),observed=date(usage.observedAt);
 // Firestore quotas reset around midnight Pacific; no carryover of evidence
 // across the Pacific date boundary. This is not a guarantee of reset timing.
 if(observed>t||t-observed>1800000||quotaDay(t)!==quotaDay(observed))deny();
 const schools=new Set(),operationIds=new Set(),accounting=Object.fromEntries(fields.map(k=>[k,0]));
 for(const w of workloads){
  if(!exact(w,['schoolId','operationId','count','maxAttempts','unitCost','measurementReference'])||!/^\d{9}$/.test(w.schoolId)||typeof w.operationId!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(w.operationId)||operationIds.has(w.schoolId+'/'+w.operationId)||!Number.isSafeInteger(w.count)||w.count<1||w.count>10000||!Number.isSafeInteger(w.maxAttempts)||w.maxAttempts<1||w.maxAttempts>5||!validVector(w.unitCost)||!ref(w.measurementReference)||!fields.some(k=>w.unitCost[k]>0))deny();
  schools.add(w.schoolId);operationIds.add(w.schoolId+'/'+w.operationId);
  for(const k of fields)accounting[k]=add(accounting[k],multiply(multiply(w.count,w.maxAttempts),w.unitCost[k]));
 }
 if(schools.size>30)deny();
 const projected=Object.fromEntries(fields.map(k=>[k,add(usage.counts[k],academicReserve[k],accounting[k])]));
 const remaining=Object.fromEntries(fields.map(k=>[k,Math.max(0,FINANCE_PLANNING_LIMITS[k]-projected[k])]));
 const blockers=fields.filter(k=>projected[k]>FINANCE_PLANNING_LIMITS[k]);
 return {format:'smss-spark-finance-capacity-review-v1',projectId,quotaDay:quotaDay(t),schoolCount:schools.size,accounting,projected,remaining,blockers,withinPlanningCeiling:blockers.length===0,sourceReference:usage.sourceReference,observedAt:usage.observedAt,actualUsageIndependentlyVerified:false,quotaReserved:false,liveQuotaVerified:false,postingAuthorized:false,executionAllowed:false};
}

// Operator-specific budget: require an exact single-record workload in the
// shared capacity plan, with the full five-attempt transaction allowance.
// All figures remain planning inputs, never independently measured quotas.
export function reviewOrdinaryOperatorCapacity({capacityEvidence,schoolId,recordId,request,now}){
 if(!exact(capacityEvidence,['usage','academicReserve','workloads'])||!/^\d{9}$/.test(schoolId)||typeof recordId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(recordId)||request?.format!=='smss-private-finance-operator-review-v1'||request.syntheticOnly!==true||request.estimatedReads!==30||request.estimatedWrites!==12)deny();
 const capacity=reviewSparkFinanceCapacity({...capacityEvidence,now});
 const target=capacityEvidence.workloads.find(w=>w.schoolId===schoolId&&w.operationId===recordId);
 if(!capacity.withinPlanningCeiling||!target||target.count!==1||target.maxAttempts!==5||target.unitCost.reads<30||target.unitCost.writes<12||target.unitCost.storageBytes<4194304)deny();
 // Storage allowance covers four maximum-size documents per attempt;
 // index overhead and actual production usage still require measurement.
 return {remainingReads:target.unitCost.reads,remainingWrites:target.unitCost.writes,capacityReviewed:true,liveQuotaVerified:false,quotaReserved:false,postingAuthorized:false};
}

// Payroll approval reads up to 200 registers, 200 slots and 200 source
// records, plus scoped configuration, bank/fund proofs and receipts.
// Reserve a conservative maximum for each attempt, including postflight.
// These are document-operation estimates, not billed index-read measures.
export const PAYROLL_REHEARSAL_UNIT_BUDGET=Object.freeze({reads:700,writes:6,deletes:0,storageBytes:2097152});
export function reviewPayrollOperatorCapacity({capacityEvidence,schoolId,month,expectedRevision,now}){
 if(!exact(capacityEvidence,['usage','academicReserve','workloads'])||!/^\d{9}$/.test(schoolId)||!/^2083-(0[4-9]|1[0-2])$|^2084-0[1-3]$/.test(month)||!integer(expectedRevision))deny();
 const operationId='payroll-'+month+'-r'+expectedRevision;
 const capacity=reviewSparkFinanceCapacity({...capacityEvidence,now});
 const target=capacityEvidence.workloads.find(w=>w.schoolId===schoolId&&w.operationId===operationId);
 if(!capacity.withinPlanningCeiling||!target||target.count!==1||target.maxAttempts!==5||fields.some(k=>target.unitCost[k]<PAYROLL_REHEARSAL_UNIT_BUDGET[k]))deny();
 return {capacityReviewed:true,quotaReserved:false,liveQuotaVerified:false,postingAuthorized:false};
}

// Initial rollout target, not a limit on the school registry or a quota guarantee.
// The bounded planner supports up to 30 school requests per review; later
// cohorts can be reviewed separately. Never activate a school from this result.
export const INITIAL_FINANCE_PILOT_SCHOOLS=15;
// Source-derived planning floor for one complete direct monthly proposal,
// review and bank-evidence workflow. Not measured billing; caller must supply
// measured/conservative unit costs including session reads, retry allowance,
// storage and any additional operations. Fund/ledger posting is not included.
export const DIRECT_MONTHLY_PLANNING_FLOOR=Object.freeze({reads:120,writes:10,deletes:0,storageBytes:1});
// Full demo workflow floor: 10 monthly/review/bank writes, 28 writes for
// fourteen fund evidence/review pairs, five multi-component posting writes.
// 600 reads is a deliberately conservative provisional estimate, not telemetry.
// Excludes initial salary settings, corrections, fund settlement posting,
// retries beyond maxAttempts, ordinary accounting and index/storage overhead.
export const DIRECT_FULL_DEMO_PLANNING_FLOOR=Object.freeze({reads:600,writes:43,deletes:0,storageBytes:1});
// Include all fourteen optional full fund settlement batches, five writes each.
// Conservative provisional read estimate, not actual billed usage.
export const DIRECT_SETTLEMENT_DEMO_PLANNING_FLOOR=Object.freeze({reads:1400,writes:113,deletes:0,storageBytes:1});
const pilotFloors=Object.freeze({'monthly-payroll':DIRECT_MONTHLY_PLANNING_FLOOR,'monthly-payroll-full-demo':DIRECT_FULL_DEMO_PLANNING_FLOOR,'monthly-payroll-settlement-demo':DIRECT_SETTLEMENT_DEMO_PLANNING_FLOOR});
export function planSparkPayrollDay({usage,academicReserve,workloads,now,pilotSchoolLimit=INITIAL_FINANCE_PILOT_SCHOOLS}){
 if(!Number.isSafeInteger(pilotSchoolLimit)||pilotSchoolLimit<1||pilotSchoolLimit>30)deny();
 // Validate the complete request including stale evidence, duplicates and overflow.
 const full=reviewSparkFinanceCapacity({usage,academicReserve,workloads,now});
 if(new Set(workloads.map(w=>w.schoolId)).size!==workloads.length||workloads.some(w=>!Object.hasOwn(pilotFloors,w.operationId)||fields.some(k=>w.unitCost[k]<pilotFloors[w.operationId][k])))deny();
 const baseline=Object.fromEntries(fields.map(k=>[k,add(usage.counts[k],academicReserve[k])]));
 const remaining=Object.fromEntries(fields.map(k=>[k,Math.max(0,FINANCE_PLANNING_LIMITS[k]-baseline[k])]));
 const baselineBlocked=fields.some(k=>baseline[k]>FINANCE_PLANNING_LIMITS[k]);
 const scheduled=[],deferred=[],cost=Object.fromEntries(fields.map(k=>[k,0]));
 // Preserve explicit operator priority. Partial school batches are allowed;
 // every deferred employee remains visible, never silently discarded.
 for(let i=0;i<workloads.length;i++){
  const w=workloads[i],per=Object.fromEntries(fields.map(k=>[k,multiply(w.unitCost[k],w.maxAttempts)]));
  const fits=baselineBlocked||i>=pilotSchoolLimit?0:Math.min(w.count,...fields.filter(k=>per[k]>0).map(k=>Math.floor(remaining[k]/per[k])));
  if(fits>0){
   scheduled.push({...w,count:fits});
   for(const k of fields){const delta=multiply(fits,per[k]);remaining[k]-=delta;cost[k]=add(cost[k],delta);}
  }
  if(fits<w.count)deferred.push({schoolId:w.schoolId,count:w.count-fits,reason:i>=pilotSchoolLimit?'pilot-cohort-limit':baselineBlocked?'existing-project-usage':'shared-quota-budget'});
 }
 const projected=Object.fromEntries(fields.map(k=>[k,add(baseline[k],cost[k])]));
 return {format:'smss-spark-payroll-day-plan-v1',projectId,quotaDay:full.quotaDay,pilotSchoolLimit,requestedSchools:full.schoolCount,scheduledSchools:scheduled.length,scheduledStaff:scheduled.reduce((n,w)=>add(n,w.count),0),deferredStaff:deferred.reduce((n,w)=>add(n,w.count),0),scheduled,deferred,accounting:cost,projected,remaining,withinPlanningCeiling:fields.every(k=>projected[k]<=FINANCE_PLANNING_LIMITS[k]),sourceReference:usage.sourceReference,observedAt:usage.observedAt,planningOnly:true,actualUsageIndependentlyVerified:false,quotaReserved:false,liveQuotaVerified:false,schoolActivationAuthorized:false,postingAuthorized:false,executionAllowed:false};
}
