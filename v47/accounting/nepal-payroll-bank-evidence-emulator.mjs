// Record evidence of externally reported salary bank deposits, never initiate
// a payment. Synthetic local emulator only. Independent maker/checker review.
import {createHash} from 'node:crypto';
import {verifyFinanceEmulatorToken} from './finance-auth-transaction-emulator.mjs';
import {financeStoragePaths} from './finance-storage-plan.mjs';
import {readMonthlyPayrollInTransaction} from './nepal-payroll-documents-emulator.mjs';
import {monthIndex} from './nepal-payroll-2083.mjs';
const deny=()=>{throw Error('बैंक भुक्तानी प्रमाण वा अनुमति मिलेन।');};
const money=x=>Number.isSafeInteger(x)&&x>=0;
const text=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=200;
const date=x=>typeof x==='string'&&/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[0-2])$/.test(x);
const keys=(x,allowed)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).every(k=>allowed.includes(k));
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
function snapshot(d){
 if(!d.complete||!d.bank||d.bank.totalPaisa<=0||d.bank.totalPaisa!==d.totals.netPaisa)deny();
 const b=d.bank,ordered=[...b.payments].sort((a,b)=>a.staffId.localeCompare(b.staffId));
 const digest=hash([d.schoolId,d.fiscalYear,d.month,b.schoolAccount,ordered,d.totals]);
 return {digest,totalPaisa:b.totalPaisa,count:b.count,staff:ordered.map(p=>({staffId:p.staffId,amountPaisa:p.amountPaisa,accountSuffix:p.accountNumber.slice(-4)}))};
}
export async function commitPayrollBankEvidence({auth,db,idToken,request}){
 const user=await verifyFinanceEmulatorToken({auth,db,idToken});
 if(!keys(request,['schoolId','fiscalYear','month','action','expectedRevision','evidence','reason']))deny();
 const {schoolId,fiscalYear,month,action,expectedRevision}=request,p=financeStoragePaths(schoolId,fiscalYear);
 if(fiscalYear!=='2083/84'||!money(expectedRevision)||expectedRevision>=50)deny();monthIndex(month);
 const roles={create:'accountant',edit:'accountant',submit:'accountant',return:'approver',approve:'approver'};
 if(!Object.hasOwn(roles,action))deny();
 const root=p.year+'/auxiliary/payroll',record=db.doc(root+'/bank_evidence/'+month);
 return db.runTransaction(async tx=>{
  const d=await readMonthlyPayrollInTransaction({tx,db,user,schoolId,fiscalYear,month});
  const [y,c,r]=await tx.getAll(db.doc(p.year),db.doc(root),record);
  const config=c.data(),old=r.data();
  if(y.data()?.status!=='open'||d.role!==roles[action]||!money(config?.revision??0)||!money((config?.revision??0)+1))deny();
  if(action==='create'?old||expectedRevision!==0:!old||old.revision!==expectedRevision||old.schoolId!==schoolId||old.fiscalYear!==fiscalYear||old.month!==month||old.paymentAuthorized!==false)deny();
  if(old&&['edit','submit'].includes(action)&&(old.createdBy!==user.uid||!['draft','returned'].includes(old.status)))deny();
  if(old&&['return','approve'].includes(action)&&(old.createdBy===user.uid||old.status!=='submitted'))deny();
  const fresh=['create','edit'].includes(action),reason=request.reason??'';
  if(typeof reason!=='string'||reason.length>200||action==='return'&&!reason.trim())deny();
  const evidence=fresh?request.evidence:old.evidence;
  if(!keys(evidence,['depositDate','bankReference','statementReference','confirmedPaisa'])||!date(evidence.depositDate)||evidence.depositDate.slice(0,7)<month||!text(evidence.bankReference)||!text(evidence.statementReference)||!money(evidence.confirmedPaisa))deny();
  const current=action==='return'?old.snapshot:snapshot(d);
  if(current.totalPaisa!==evidence.confirmedPaisa||!fresh&&action!=='return'&&current.digest!==old.snapshot.digest)deny();
  const refKey=hash(evidence.bankReference.toLowerCase()),reference=db.doc(root+'/bank_evidence_refs/'+refKey),ref=(await tx.get(reference)).data();
  const oldKey=old?hash(old.evidence.bankReference.toLowerCase()):null,prior=oldKey&&oldKey!==refKey?db.doc(root+'/bank_evidence_refs/'+oldKey):null;
  if(prior&&(await tx.get(prior)).data()?.month!==month)deny();
  if(ref&&(ref.schoolId!==schoolId||ref.fiscalYear!==fiscalYear||ref.month!==month)||old&&oldKey===refKey&&!ref)deny();
  const revision=expectedRevision+1,status={create:'draft',edit:'draft',submit:'submitted',return:'returned',approve:'approved'}[action],audit=db.doc(root+'/bank_evidence_audit/'+month+'-r'+revision);
  if((await tx.get(audit)).exists)deny();
  const next={schoolId,fiscalYear,month,revision,status,createdBy:old?.createdBy??user.uid,evidence,snapshot:current,reason,emulatorOnly:true,postingAuthorized:false,paymentAuthorized:false,externallyReportedOnly:true,approvedBy:action==='approve'?user.uid:null};
  if(prior)tx.delete(prior);
  if(!ref)tx.create(reference,{schoolId,fiscalYear,month});
  if(old)tx.set(record,next);else tx.create(record,next);
  tx.update(db.doc(root),{revision:(config.revision??0)+1});
  tx.create(audit,{schoolId,fiscalYear,month,revision,status,action,actorUid:user.uid,at:new Date().toISOString(),reason,bankReferenceHash:refKey,snapshotDigest:current.digest});
  return {format:'smss-payroll-bank-evidence-v1',record:next,emulatorOnly:true,postingAuthorized:false,paymentAuthorized:false};
 });
}
export async function readPayrollBankEvidence({auth,db,idToken,request}){
 const user=await verifyFinanceEmulatorToken({auth,db,idToken});
 if(!request||Object.keys(request).sort().join(',')!=='fiscalYear,month,schoolId')deny();
 const {schoolId,fiscalYear,month}=request,p=financeStoragePaths(schoolId,fiscalYear);if(fiscalYear!=='2083/84')deny();monthIndex(month);
 return db.runTransaction(async tx=>{
  const d=await readMonthlyPayrollInTransaction({tx,db,user,schoolId,fiscalYear,month,includeBank:true});
  const [y,e]=await tx.getAll(db.doc(p.year),db.doc(p.year+'/auxiliary/payroll/bank_evidence/'+month));const r=e.data();
  if(r&&(r.schoolId!==schoolId||r.fiscalYear!==fiscalYear||r.month!==month||r.paymentAuthorized!==false))deny();
  const visible=r&&(r.status==='approved'||d.role==='approver'&&r.status==='submitted'||d.role==='accountant'&&r.createdBy===user.uid);
  const record=visible?{month:r.month,revision:r.revision,status:r.status,own:r.createdBy===user.uid,reason:r.reason,evidence:{...r.evidence,...(d.role==='auditor'?{bankReference:'गोप्य',statementReference:'गोप्य'}:{})},totalPaisa:r.snapshot.totalPaisa,count:r.snapshot.count,externallyReportedOnly:true}:null;
  return {format:'smss-payroll-bank-evidence-read-v1',schoolId,fiscalYear,month,role:d.role,approvedNetPaisa:d.totals.netPaisa,complete:d.complete,yearStatus:y.data().status,bankReady:!!d.bank,record,emulatorOnly:true,postingAuthorized:false,paymentAuthorized:false};
 },{readOnly:true});
}
