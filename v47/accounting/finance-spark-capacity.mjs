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
