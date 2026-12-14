// Local synthetic emulator only. Never import into Hosting or a live operator.
import {isDeepStrictEqual} from 'node:util';
import {verifyFinanceEmulatorToken} from './finance-auth-transaction-emulator.mjs';
import {financeStoragePaths} from './finance-storage-plan.mjs';
import {planApprovedIntakeRehearsal} from './finance-intake-approval-plan.mjs';
import {reviewSparkFinanceCapacity} from './finance-spark-capacity.mjs';
const deny=()=>{throw Error('Private intake rehearsal refused');};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===[...k].sort().join(',');
const stamp=t=>{
 if(!t||typeof t.toDate!=='function'||!Number.isSafeInteger(t.seconds)||!Number.isInteger(t.nanoseconds)||t.nanoseconds<0||t.nanoseconds>=1e9)deny();
 return t.toDate().toISOString();
};
function checkCapacity(capacityEvidence,schoolId,packetId,now){
 if(!exact(capacityEvidence,['usage','academicReserve','workloads']))deny();
 const capacity=reviewSparkFinanceCapacity({...capacityEvidence,now});
 const target=capacityEvidence.workloads.find(w=>w.schoolId===schoolId&&w.operationId==='intake-'+packetId);
 if(!capacity.withinPlanningCeiling||!target||target.count!==1||target.maxAttempts!==5||target.unitCost.reads<30||target.unitCost.writes<7||target.unitCost.storageBytes<8388608)deny();
}
// Seven atomic writes, including receipt. Budget is a conservative rehearsal
// allowance, not measured billing or a quota reservation.
export async function rehearseApprovedIntakeEmulator({auth,db,idToken,request,capacityEvidence}){
 const user=await verifyFinanceEmulatorToken({auth,db,idToken});
 if(!exact(request,['schoolId','fiscalYear','packetId','expectedYearRevision'])||request.fiscalYear!=='2083/84'||typeof request.packetId!=='string'||!/^[a-f0-9]{32}$/.test(request.packetId)||!Number.isSafeInteger(request.expectedYearRevision)||request.expectedYearRevision<0)deny();
 const {schoolId,fiscalYear,packetId,expectedYearRevision}=request,p=financeStoragePaths(schoolId,fiscalYear);
 checkCapacity(capacityEvidence,schoolId,packetId,new Date().toISOString());
 const packetPath=p.school+'/accounting_intake/'+packetId,decisionPath=p.school+'/accounting_intake_decisions/'+packetId;
 const result=await db.runTransaction(async tx=>{
  const [s,y,i,d]=await tx.getAll(...[p.school,p.year,packetPath,decisionPath].map(x=>db.doc(x)));
  const packet=i.data(),decision=d.data();
  if(!packet||!decision||packet.packetId!==packetId||!id(packet.makerUid)||!id(packet.approverUid)||user.uid!==packet.approverUid)deny();
  const [m,a]=await tx.getAll(db.doc(p.grants+'/'+packet.makerUid),db.doc(p.grants+'/'+user.uid));
  const now=new Date().toISOString();
  checkCapacity(capacityEvidence,schoolId,packetId,now);
  const packetAt=stamp(packet.createdAt),decisionAt=stamp(decision.createdAt);
  if(packet.createdAt.seconds>decision.createdAt.seconds||packet.createdAt.seconds===decision.createdAt.seconds&&packet.createdAt.nanoseconds>decision.createdAt.nanoseconds)deny();
  const plan=planApprovedIntakeRehearsal({schoolId,fiscalYear,school:s.data(),year:y.data(),makerGrant:m.data(),approverGrant:a.data(),packet:{...packet,createdAt:packetAt},decision:{...decision,createdAt:decisionAt},expectedYearRevision,now});
  if(plan.changes.length!==7||plan.requiredAbsentPaths.length!==6||plan.changes.some(c=>!c.path.startsWith(p.year+'/')&&c.path!==p.year))deny();
  const absent=await tx.getAll(...plan.requiredAbsentPaths.map(x=>db.doc(x)));
  if(absent.some(x=>x.exists))deny();
  for(const c of plan.changes){if(c.op==='create')tx.create(db.doc(c.path),c.data);else if(c.op==='replace'&&c.path===p.year)tx.set(db.doc(c.path),c.data);else deny();}
  return {changes:plan.changes,packet,decision,yearRevision:plan.year.revision};
 },{maxAttempts:5});
 await db.runTransaction(async tx=>{
  const paths=[...result.changes.map(c=>c.path),packetPath,decisionPath];
  const values=(await tx.getAll(...paths.map(x=>db.doc(x)))).map(s=>s.data());
  const expected=[...result.changes.map(c=>c.data),result.packet,result.decision];
  if(values.some((v,i)=>!isDeepStrictEqual(v,expected[i])))throw Error('Synthetic intake postflight uncertain; inspect receipt before retry');
 },{readOnly:true});
 return {yearRevision:result.yearRevision,rehearsalCommitted:true,postflightVerified:true,capacityReviewed:true,quotaReserved:false,liveQuotaVerified:false,syntheticOnly:true,emulatorOnly:true,postingAuthorized:false,executionAllowed:false};
}
