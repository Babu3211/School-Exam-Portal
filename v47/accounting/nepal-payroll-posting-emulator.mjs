// Authenticated local rehearsal; no production endpoint or financial posting.
// State is a separate private overlay. The ordinary ledger is never written.
// Approval is scoped to one authoritative journal, overlay revision and chart.
import {createHmac,timingSafeEqual} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {verifyFinanceEmulatorToken} from './finance-auth-transaction-emulator.mjs';
import {financeStoragePaths} from './finance-storage-plan.mjs';
import {readPayrollJournalInTransaction} from './nepal-payroll-journal-emulator.mjs';
import {planPayrollPostingRehearsal} from './nepal-payroll-posting-rehearsal.mjs';
import {reviewPayrollOperatorCapacity} from './finance-spark-capacity.mjs';
import {monthIndex} from './nepal-payroll-2083.mjs';
const deny=()=>{throw Error('Synthetic payroll approval refused');};
const hex=(s,n)=>typeof s==='string'&&new RegExp('^[a-f0-9]{'+n+'}$').test(s);
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
function mac(v,key){if(!hex(key,64)||/^0+$/.test(key))deny();return createHmac('sha256',Buffer.from(key,'hex')).update(JSON.stringify(canonical(v))).digest('hex');}
const same=(a,b)=>hex(a,64)&&hex(b,64)&&timingSafeEqual(Buffer.from(a,'hex'),Buffer.from(b,'hex'));
const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===[...k].sort().join(',');
const stamp=t=>typeof t==='string'&&Number.isFinite(Date.parse(t))&&new Date(t).toISOString()===t;
async function load({tx,db,user,schoolId,fiscalYear,month,mapping,expectedRevision,role}){
 if(fiscalYear!=='2083/84'||!Number.isSafeInteger(expectedRevision)||expectedRevision<0||!Array.isArray(mapping)||mapping.length>20||mapping.some(m=>!exact(m,['role','accountId'])))deny();
 monthIndex(month);const p=financeStoragePaths(schoolId,fiscalYear),statePath=p.year+'/payroll_posting_rehearsal/state';
 const [s,g,y,o]=await tx.getAll(...[p.school,p.grants+'/'+user.uid,p.year,statePath].map(path=>db.doc(path)));
 const school=s.data(),grant=g.data(),year=y.data(),prior=o.exists?o.data():null;
 if(school?.id!==schoolId||school.active!==true||grant?.uid!==user.uid||grant.schoolId!==schoolId||grant.active!==true||grant.role!==role||year?.schoolId!==schoolId||year.fiscalYear!==fiscalYear||year.status!=='open'||year.mode!=='bounded-ordinary-sandbox-v1')deny();
 const journal=await readPayrollJournalInTransaction({tx,db,user,schoolId,fiscalYear,month});
 if(journal.role!==role||!Number.isSafeInteger(journal.revision)||journal.revision<0)deny();
 const plan=planPayrollPostingRehearsal({year,mapping:{schoolId,fiscalYear,syntheticOnly:true,officialMappingVerified:false,rows:mapping},prior,journal,expectedRevision});
 return {p,statePath,year,journal,plan};
}
const requestFor=({schoolId,fiscalYear,month,expectedRevision,reviewedCommit,makerUid,issuedAt,journal,plan,privateKey})=>{
 if(!hex(reviewedCommit,40)||!stamp(issuedAt))deny();
 const request={format:'smss-synthetic-payroll-approval-v1',schoolId,fiscalYear,month,expectedRevision,reviewedCommit,makerUid,issuedAt,expiresAt:new Date(Date.parse(issuedAt)+86400000).toISOString(),payrollRevision:journal.revision,planMac:mac(plan,privateKey),syntheticOnly:true};
 return {request,approvalDigest:mac(request,privateKey),postingAuthorized:false,paymentAuthorized:false,executionAllowed:false};
};
export async function preparePayrollPostingRehearsal({auth,db,idToken,schoolId,fiscalYear,month,mapping,expectedRevision,reviewedCommit,privateKey}){
 const user=await verifyFinanceEmulatorToken({auth,db,idToken});
 return db.runTransaction(async tx=>{
  const {journal,plan}=await load({tx,db,user,schoolId,fiscalYear,month,mapping,expectedRevision,role:'accountant'});
  return requestFor({schoolId,fiscalYear,month,expectedRevision,reviewedCommit,makerUid:user.uid,issuedAt:new Date().toISOString(),journal,plan,privateKey});
 },{readOnly:true});
}
export async function commitPayrollPostingRehearsal({auth,db,idToken,schoolId,fiscalYear,month,mapping,expectedRevision,reviewedCommit,privateKey,request,ownerApproval,capacityEvidence}){
 const user=await verifyFinanceEmulatorToken({auth,db,idToken});
 if(!request||typeof request.makerUid!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(request.makerUid)||request.makerUid===user.uid||!exact(ownerApproval,['phrase','approvalDigest'])||ownerApproval.phrase!=='APPROVE SYNTHETIC PAYROLL REHEARSAL ONLY')deny();
 reviewPayrollOperatorCapacity({capacityEvidence,schoolId,month,expectedRevision,now:new Date().toISOString()});
 const result=await db.runTransaction(async tx=>{
  const {p,statePath,year,journal,plan}=await load({tx,db,user,schoolId,fiscalYear,month,mapping,expectedRevision,role:'approver'});
  const expected=requestFor({schoolId,fiscalYear,month,expectedRevision,reviewedCommit,makerUid:request.makerUid,issuedAt:request.issuedAt,journal,plan,privateKey});
  const now=new Date().toISOString();
  reviewPayrollOperatorCapacity({capacityEvidence,schoolId,month,expectedRevision,now});
  if(now<request.issuedAt||now>=expected.request.expiresAt||!same(mac(request,privateKey),expected.approvalDigest)||!same(ownerApproval.approvalDigest,expected.approvalDigest))deny();
  const receiptPath=p.year+'/payroll_posting_receipts/r'+plan.state.revision;
  const [m,r]=await tx.getAll(db.doc(p.grants+'/'+request.makerUid),db.doc(receiptPath));
  const maker=m.data();if(maker?.uid!==request.makerUid||maker.schoolId!==schoolId||maker.role!=='accountant'||maker.active!==true||r.exists)deny();
  const receipt={schoolId,fiscalYear,month,revision:plan.state.revision,approvalDigest:expected.approvalDigest,makerUid:request.makerUid,approverUid:user.uid,reviewedCommit,at:now,addedVoucherIds:plan.addedVoucherIds,syntheticOnly:true,postingAuthorized:false};
  if(expectedRevision===0)tx.create(db.doc(statePath),plan.state);else tx.set(db.doc(statePath),plan.state);
  tx.create(db.doc(receiptPath),receipt);
  return {statePath,receiptPath,yearPath:p.year,state:plan.state,year,receipt,expenseDeltaPaisa:plan.expenseDeltaPaisa,bankDeltaPaisa:plan.bankDeltaPaisa,liabilityDeltaPaisa:plan.liabilityDeltaPaisa};
 },{maxAttempts:5});
 await db.runTransaction(async tx=>{
  const snapshots=await tx.getAll(...[result.statePath,result.receiptPath,result.yearPath].map(x=>db.doc(x)));
  if(![result.state,result.receipt,result.year].every((v,i)=>isDeepStrictEqual(v,snapshots[i].data())))throw Error('Synthetic payroll postflight uncertain; inspect before retry');
 },{readOnly:true});
 return {rehearsalCommitted:true,postflightVerified:true,capacityReviewed:true,quotaReserved:false,liveQuotaVerified:false,revision:result.state.revision,expenseDeltaPaisa:result.expenseDeltaPaisa,bankDeltaPaisa:result.bankDeltaPaisa,liabilityDeltaPaisa:result.liabilityDeltaPaisa,syntheticOnly:true,postingAuthorized:false,paymentAuthorized:false,executionAllowed:false};
}
