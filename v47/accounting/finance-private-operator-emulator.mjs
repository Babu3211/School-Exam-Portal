// Synthetic operator rehearsal only. No live endpoint or live credentials.
// Exact private snapshot verification, atomic single-use approval and postflight.
// Only bounded ordinary income/expense vouchers; no payroll or real posting.
import {isDeepStrictEqual} from 'node:util';
import {verifyFinanceEmulatorToken} from './finance-auth-transaction-emulator.mjs';
import {financeStoragePaths} from './finance-storage-plan.mjs';
import {planBoundedOrdinary} from './finance-bounded-ordinary.mjs';
import {reviewOrdinaryOperatorCapacity} from './finance-spark-capacity.mjs';
import {buildPrivateFinanceReview,verifyPrivateFinanceReview} from './finance-private-operator-review.mjs';
const deny=()=>{throw Error('Synthetic private finance review refused');};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
async function snapshotFor({tx,db,p,schoolId,fiscalYear,uid,recordId}){
 const [s,g,y,r]=await tx.getAll(...[p.school,p.grants+'/'+uid,p.year,p.records+'/'+recordId].map(x=>db.doc(x)));
 const school=s.data(),grant=g.data(),year=y.data(),record=r.data();
 if(school?.id!==schoolId||school.active!==true||grant?.schoolId!==schoolId||grant.uid!==uid||grant.active!==true||grant.role!=='approver'||year?.schoolId!==schoolId||year.fiscalYear!==fiscalYear||year.status!=='open'||year.mode!=='bounded-ordinary-sandbox-v1'||record?.id!==recordId||record.schoolId!==schoolId||record.fiscalYear!==fiscalYear||record.status!=='submitted'||record.source?.type!=='transaction'||!id(record.createdBy)||record.createdBy===uid||record.submittedBy!==record.createdBy||!Number.isSafeInteger(record.revision)||record.revision<2)deny();
 const ref=record.source.data.reference;
 if(typeof ref!=='string'||!ref.trim()||ref!==ref.trim()||ref.length>100)deny();
 const referencePath=p.references+'/ref-'+encodeURIComponent(ref);
 const [m,q]=await tx.getAll(db.doc(p.grants+'/'+record.createdBy),db.doc(referencePath));
 const maker=m.data(),reference=q.data();
 if(maker?.schoolId!==schoolId||maker.uid!==record.createdBy||maker.active!==true||maker.role!=='accountant'||!reference||reference.schoolId!==schoolId||reference.fiscalYear!==fiscalYear||reference.recordId!==recordId||reference.reference!==ref)deny();
 return {snapshot:{school,grant,year,record,reference},referencePath};
}
export async function preparePrivateFinanceEmulatorReview({auth,db,idToken,schoolId,fiscalYear,recordId,privateKey,reviewedCommit}){
 const user=await verifyFinanceEmulatorToken({auth,db,idToken});
 if(!id(recordId)||fiscalYear!=='2083/84')deny();
 const p=financeStoragePaths(schoolId,fiscalYear);
 return db.runTransaction(async tx=>{
  const {snapshot}=await snapshotFor({tx,db,p,schoolId,fiscalYear,uid:user.uid,recordId});
  return buildPrivateFinanceReview({snapshot,privateKey,reviewedCommit,issuedAt:new Date().toISOString()});
 },{readOnly:true});
}
export async function rehearsePrivateFinanceApproval({auth,db,idToken,schoolId,fiscalYear,recordId,privateKey,request,ownerApproval,expectedCommit,capacityEvidence}){
 const user=await verifyFinanceEmulatorToken({auth,db,idToken});
 if(!id(recordId)||fiscalYear!=='2083/84')deny();
 const p=financeStoragePaths(schoolId,fiscalYear);
 reviewOrdinaryOperatorCapacity({capacityEvidence,schoolId,recordId,request,now:new Date().toISOString()});
 const committed=await db.runTransaction(async tx=>{
  const {snapshot,referencePath}=await snapshotFor({tx,db,p,schoolId,fiscalYear,uid:user.uid,recordId});
  const now=new Date().toISOString();
  const {remainingReads,remainingWrites}=reviewOrdinaryOperatorCapacity({capacityEvidence,schoolId,recordId,request,now});
  const proof=verifyPrivateFinanceReview({request,ownerApproval,snapshot,privateKey,expectedCommit,now,remainingReads,remainingWrites});
  const {school,grant,year,record}=snapshot;
  const next=planBoundedOrdinary({schoolId,fiscalYear,school,grant,actorUid:user.uid,year,old:record,command:{action:'approve',recordId,expectedRevision:record.revision,expectedYearRevision:year.revision},serverTime:now});
  const receiptPath=p.year+'/private_operator_receipts/'+recordId+'-r'+record.revision;
  const audit=next.changes.find(c=>c.path.startsWith(p.audit+'/'));
  if(!audit||next.changes.length!==3||next.changes.some(c=>!['create','replace'].includes(c.op)))deny();
  const [prior,existingAudit]=await tx.getAll(db.doc(receiptPath),db.doc(audit.path));
  if(prior.exists||existingAudit.exists)deny();
  const receipt={schoolId,fiscalYear,recordId,previousRevision:record.revision,recordRevision:next.record.revision,yearRevision:next.year.revision,approvalDigest:proof.approvalDigest,reviewedCommit:expectedCommit,at:now,syntheticOnly:true,postingAuthorized:false};
  // All authoritative reads before writes. Receipt and accounting revision
  // are atomic; competing or stale approvals must not create another expense.
  for(const c of next.changes){if(c.op==='create')tx.create(db.doc(c.path),c.data);else tx.set(db.doc(c.path),c.data);}
  tx.create(db.doc(receiptPath),receipt);
  return {receipt,receiptPath,audit,record:next.record,year:next.year,referencePath,reference:snapshot.reference};
 },{maxAttempts:5});
 // If postflight is uncertain, fail closed; never retry the write blindly.
 await db.runTransaction(async tx=>{
  const paths=[committed.receiptPath,committed.audit.path,p.records+'/'+recordId,p.year,committed.referencePath];
  const values=(await tx.getAll(...paths.map(x=>db.doc(x)))).map(s=>s.data());
  const expected=[committed.receipt,committed.audit.data,committed.record,committed.year,committed.reference];
  if(values.some((v,i)=>!isDeepStrictEqual(v,expected[i])))throw Error('Synthetic commit postflight uncertain; inspect receipt before retry');
 },{readOnly:true});
 return {approvalDigest:committed.receipt.approvalDigest,rehearsalCommitted:true,postflightVerified:true,capacityReviewed:true,quotaReserved:false,syntheticOnly:true,emulatorOnly:true,postingAuthorized:false,executionAllowed:false,liveQuotaVerified:false};
}
