// Candidate private operator contract. No network, persistence, real approval,
// deployment or live posting. Only ordinary submitted vouchers; payroll and
// liabilities require a separate atomic design. Never publish snapshot/key.
import {createHmac,timingSafeEqual} from 'node:crypto';
import {planBoundedOrdinary} from './finance-bounded-ordinary.mjs';
const project='demo-smss-v47-accounting';
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===[...keys].sort().join(',');
const deny=()=>{throw Error('Private finance operator review mismatch');};
const hex=(v,n)=>typeof v==='string'&&new RegExp('^[a-f0-9]{'+n+'}$').test(v);
function canonical(v){
 if(v===null||typeof v==='string'||typeof v==='boolean'||Number.isSafeInteger(v))return v;
 if(Array.isArray(v))return v.map(canonical);
 if(v&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype)return Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]));
 deny();
}
function mac(value,key){if(!hex(key,64)||/^0+$/.test(key))deny();return createHmac('sha256',Buffer.from(key,'hex')).update(JSON.stringify(canonical(value))).digest('hex');}
function same(a,b){return hex(a,64)&&hex(b,64)&&timingSafeEqual(Buffer.from(a,'hex'),Buffer.from(b,'hex'));}
function time(v){if(typeof v!=='string'||!Number.isFinite(Date.parse(v))||new Date(v).toISOString()!==v)deny();return Date.parse(v);}
function plan(snapshot,at){
 if(!exact(snapshot,['school','grant','year','record','reference'])||snapshot.year?.mode!=='bounded-ordinary-sandbox-v1'||snapshot.record?.source?.type!=='transaction'||snapshot.record.status!=='submitted'||snapshot.grant?.role!=='approver')deny();
 const {school,grant,year,record,reference}=snapshot;
 const {schoolId,fiscalYear}=year;
 if(fiscalYear!=='2083/84'||record.schoolId!==schoolId||record.fiscalYear!==fiscalYear||!reference||reference.schoolId!==schoolId||reference.fiscalYear!==fiscalYear||reference.recordId!==record.id||reference.reference!==record.source.data.reference)deny();
 return planBoundedOrdinary({schoolId,fiscalYear,school,grant,actorUid:grant.uid,year,old:record,command:{action:'approve',recordId:record.id,expectedRevision:record.revision,expectedYearRevision:year.revision},serverTime:at});
}
// Deliberately bound to a single exact record + entire ledger snapshot, using
// a private per-request 256-bit key. No identifiers or amounts in public receipt.
export function buildPrivateFinanceReview({snapshot,privateKey,reviewedCommit,issuedAt}){
 if(!hex(reviewedCommit,40))deny();const issued=time(issuedAt);
 const proposed=plan(snapshot,issuedAt);
 const request={format:'smss-private-finance-operator-review-v1',projectId:project,reviewedCommit,issuedAt,expiresAt:new Date(issued+86400000).toISOString(),snapshotMac:mac(snapshot,privateKey),planMac:mac(proposed,privateKey),estimatedReads:30,estimatedWrites:12,syntheticOnly:true};
 return {request,approvalDigest:mac(request,privateKey),ownerApproved:false,executionAllowed:false,postingAuthorized:false,liveQuotaVerified:false};
}
export function verifyPrivateFinanceReview({request,ownerApproval,snapshot,privateKey,expectedCommit,now,remainingReads,remainingWrites}){
 if(!request||!exact(ownerApproval,['phrase','approvalDigest'])||ownerApproval.phrase!=='APPROVE SYNTHETIC FINANCE REVIEW ONLY')deny();
 const expected=buildPrivateFinanceReview({snapshot,privateKey,reviewedCommit:expectedCommit,issuedAt:request.issuedAt});
 if(!same(mac(request,privateKey),expected.approvalDigest)||!same(ownerApproval.approvalDigest,expected.approvalDigest))deny();
 const t=time(now);if(t<time(request.issuedAt)||t>=time(request.expiresAt))deny();
 if(!Number.isSafeInteger(remainingReads)||remainingReads<request.estimatedReads||remainingReads>35000||!Number.isSafeInteger(remainingWrites)||remainingWrites<request.estimatedWrites||remainingWrites>14000)deny();
 // This is a verification result, not a credential, execution plan or approval
 // to write. An eventual private operator must recheck and consume an atomic
 // nonce in the same transaction as posting, then independently reconcile.
 return {verified:true,approvalDigest:expected.approvalDigest,reviewedCommit:expectedCommit,syntheticOnly:true,executionAllowed:false,postingAuthorized:false,liveQuotaVerified:false};
}
