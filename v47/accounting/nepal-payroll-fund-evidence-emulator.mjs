// Fund settlement evidence only, local synthetic emulator.
// No remittance initiation, fund balance or automatic statutory certification.
import {createHash} from 'node:crypto';
import {verifyFinanceEmulatorToken} from './finance-auth-transaction-emulator.mjs';
import {financeStoragePaths} from './finance-storage-plan.mjs';
import {readMonthlyPayrollInTransaction} from './nepal-payroll-documents-emulator.mjs';
import {monthIndex} from './nepal-payroll-2083.mjs';
import {FUND_SCHEDULES} from './nepal-payroll-fund-report.mjs';
const deny=()=>{throw Error('कोष दाखिला प्रमाण वा अनुमति मिलेन।');};
const money=x=>Number.isSafeInteger(x)&&x>=0;
const text=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=200;
const date=x=>typeof x==='string'&&/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[0-2])$/.test(x);
const keys=(x,allowed)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).every(k=>allowed.includes(k));
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
function snapshot(d,fundId){
 const t=d.funds.totals.find(t=>t.fundId===fundId);
 if(!d.complete||!t||!money(t.totalPaisa)||t.totalPaisa<=0||t.employeePaisa+t.employerPaisa!==t.totalPaisa)deny();
 const rows=d.funds.rows.filter(r=>r.fundId===fundId).map(r=>({staffId:r.staffId,employeePaisa:r.employeePaisa,employerPaisa:r.employerPaisa,totalPaisa:r.totalPaisa})).sort((a,b)=>a.staffId.localeCompare(b.staffId));
 if(rows.reduce((n,r)=>n+r.totalPaisa,0)!==t.totalPaisa)deny();
 return {...t,digest:hash([d.schoolId,d.fiscalYear,d.month,fundId,rows]),count:rows.length};
}
export async function commitPayrollFundEvidence({auth,db,idToken,request}){
 const user=await verifyFinanceEmulatorToken({auth,db,idToken});
 if(!keys(request,['schoolId','fiscalYear','month','fundId','action','expectedRevision','evidence','reason']))deny();
 const {schoolId,fiscalYear,month,fundId,action,expectedRevision}=request,p=financeStoragePaths(schoolId,fiscalYear);
 if(fiscalYear!=='2083/84'||!money(expectedRevision)||expectedRevision>=50||!FUND_SCHEDULES.some(x=>x.id===fundId))deny();monthIndex(month);
 const roles={create:'accountant',edit:'accountant',submit:'accountant',return:'approver',approve:'approver'};
 if(!Object.hasOwn(roles,action))deny();
 const root=p.year+'/auxiliary/payroll',recordId=month+'_'+fundId,record=db.doc(root+'/fund_evidence/'+recordId);
 return db.runTransaction(async tx=>{
  const d=await readMonthlyPayrollInTransaction({tx,db,user,schoolId,fiscalYear,month,includeBank:false});
  const [y,c,r]=await tx.getAll(db.doc(p.year),db.doc(root),record);
  const config=c.data(),old=r.data();
  if(y.data()?.status!=='open'||d.role!==roles[action]||!money(config?.revision??0)||!money((config?.revision??0)+1))deny();
  if(action==='create'?old||expectedRevision!==0:!old||old.revision!==expectedRevision||old.schoolId!==schoolId||old.fiscalYear!==fiscalYear||old.month!==month||old.fundId!==fundId||old.paymentAuthorized!==false)deny();
  if(old&&['edit','submit'].includes(action)&&(old.createdBy!==user.uid||!['draft','returned'].includes(old.status)))deny();
  if(old&&['return','approve'].includes(action)&&(old.createdBy===user.uid||old.status!=='submitted'))deny();
  const fresh=['create','edit'].includes(action),reason=request.reason??'',e=fresh?request.evidence:old.evidence;
  if(typeof reason!=='string'||reason.length>200||action==='return'&&!reason.trim())deny();
  if(!keys(e,['depositDate','recipient','receiptReference','statementReference','confirmedPaisa'])||!date(e.depositDate)||e.depositDate.slice(0,7)<month||!text(e.recipient)||!text(e.receiptReference)||!text(e.statementReference)||!money(e.confirmedPaisa))deny();
  const current=action==='return'?old.snapshot:snapshot(d,fundId);
  if(current.totalPaisa!==e.confirmedPaisa||!fresh&&action!=='return'&&current.digest!==old.snapshot.digest)deny();
  // One receipt allocation per fund/month. Combined or partial receipts need a
  // separate allocation workflow; never silently count the whole receipt twice.
  const receiptKey=x=>hash([x.recipient.toLowerCase(),x.receiptReference.toLowerCase()]);
  const refKey=receiptKey(e),reference=db.doc(root+'/fund_evidence_refs/'+refKey),ref=(await tx.get(reference)).data();
  const oldKey=old?receiptKey(old.evidence):null,prior=oldKey&&oldKey!==refKey?db.doc(root+'/fund_evidence_refs/'+oldKey):null;
  if(prior&&(await tx.get(prior)).data()?.recordId!==recordId)deny();
  if(ref&&(ref.schoolId!==schoolId||ref.fiscalYear!==fiscalYear||ref.recordId!==recordId)||old&&oldKey===refKey&&!ref)deny();
  const revision=expectedRevision+1,status={create:'draft',edit:'draft',submit:'submitted',return:'returned',approve:'approved'}[action],audit=db.doc(root+'/fund_evidence_audit/'+recordId+'-r'+revision);
  if((await tx.get(audit)).exists)deny();
  const next={schoolId,fiscalYear,month,fundId,revision,status,createdBy:old?.createdBy??user.uid,evidence:e,snapshot:current,reason,emulatorOnly:true,postingAuthorized:false,paymentAuthorized:false,remittanceAuthorized:false,externallyReportedOnly:true,approvedBy:action==='approve'?user.uid:null};
  if(prior)tx.delete(prior);if(!ref)tx.create(reference,{schoolId,fiscalYear,recordId});
  if(old)tx.set(record,next);else tx.create(record,next);
  tx.update(db.doc(root),{revision:(config.revision??0)+1});
  tx.create(audit,{schoolId,fiscalYear,month,fundId,revision,status,action,actorUid:user.uid,at:new Date().toISOString(),reason,receiptHash:refKey,snapshotDigest:current.digest});
  return {format:'smss-payroll-fund-evidence-v1',record:next,emulatorOnly:true,postingAuthorized:false,paymentAuthorized:false,remittanceAuthorized:false};
 });
}
export async function readPayrollFundEvidence({auth,db,idToken,request}){
 const user=await verifyFinanceEmulatorToken({auth,db,idToken});
 if(!request||Object.keys(request).sort().join(',')!=='fiscalYear,month,schoolId')deny();
 const {schoolId,fiscalYear,month}=request,p=financeStoragePaths(schoolId,fiscalYear);if(fiscalYear!=='2083/84')deny();monthIndex(month);
 return db.runTransaction(async tx=>{
  const d=await readMonthlyPayrollInTransaction({tx,db,user,schoolId,fiscalYear,month,includeBank:false});
  const root=p.year+'/auxiliary/payroll',y=await tx.get(db.doc(p.year));
  const snap=await tx.get(db.collection(root+'/fund_evidence').where('month','==',month).limit(FUND_SCHEDULES.length+1));
  if(snap.size>FUND_SCHEDULES.length)deny();
  const records=new Map();
  for(const doc of snap.docs){const r=doc.data();if(r.schoolId!==schoolId||r.fiscalYear!==fiscalYear||r.month!==month||doc.id!==month+'_'+r.fundId||!FUND_SCHEDULES.some(x=>x.id===r.fundId)||r.paymentAuthorized!==false||r.remittanceAuthorized!==false)deny();records.set(r.fundId,r);}
  const rows=FUND_SCHEDULES.filter(f=>d.funds.totals.some(t=>t.fundId===f.id)||records.has(f.id)).map(f=>{
   const t=d.funds.totals.find(t=>t.fundId===f.id)??{fundId:f.id,fundName:f.name,employeePaisa:0,employerPaisa:0,totalPaisa:0},r=records.get(f.id);
   const visible=r&&(r.status==='approved'||d.role==='approver'&&r.status==='submitted'||d.role==='accountant'&&r.createdBy===user.uid);
   const record=visible?{fundId:r.fundId,revision:r.revision,status:r.status,own:r.createdBy===user.uid,reason:r.reason,evidence:{...r.evidence,...(d.role==='auditor'?{receiptReference:'गोप्य',statementReference:'गोप्य'}:{})},totalPaisa:r.snapshot.totalPaisa,externallyReportedOnly:true}:null;
   return {...t,record};
  });
  return {format:'smss-payroll-fund-evidence-read-v1',schoolId,fiscalYear,month,role:d.role,complete:d.complete,yearStatus:y.data().status,rows,emulatorOnly:true,postingAuthorized:false,paymentAuthorized:false,remittanceAuthorized:false};
 },{readOnly:true});
}
