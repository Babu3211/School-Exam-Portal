// Read-only, authenticated payroll journal preview. Never posts to the ledger.
import {verifyFinanceEmulatorToken} from './finance-auth-transaction-emulator.mjs';
import {financeStoragePaths} from './finance-storage-plan.mjs';
import {readMonthlyPayrollInTransaction} from './nepal-payroll-documents-emulator.mjs';
import {payrollJournalDraft} from './nepal-payroll-journal-draft.mjs';
import {monthIndex} from './nepal-payroll-2083.mjs';
import {FUND_SCHEDULES} from './nepal-payroll-fund-report.mjs';
import {createHash} from 'node:crypto';
const deny=()=>{throw Error('तलब भौचर वा अनुमति मिलेन।');};
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
export async function readPayrollJournalPreview({auth,db,idToken,request}){
 const user=await verifyFinanceEmulatorToken({auth,db,idToken});
 if(!request||Array.isArray(request)||Object.keys(request).sort().join(',')!=='fiscalYear,month,schoolId')deny();
 const {schoolId,fiscalYear,month}=request,p=financeStoragePaths(schoolId,fiscalYear);if(fiscalYear!=='2083/84')deny();monthIndex(month);
 return db.runTransaction(tx=>readPayrollJournalInTransaction({tx,db,user,schoolId,fiscalYear,month}),{readOnly:true});
}
// Internal helper for an already authenticated read-only transaction.
export async function readPayrollJournalInTransaction({tx,db,user,schoolId,fiscalYear,month}){
 const p=financeStoragePaths(schoolId,fiscalYear);if(fiscalYear!=='2083/84')deny();monthIndex(month);
 const root=p.year+'/auxiliary/payroll';
  const d=await readMonthlyPayrollInTransaction({tx,db,user,schoolId,fiscalYear,month,includeBank:false});
  const b=await tx.get(db.doc(root+'/bank_evidence/'+month)),snap=await tx.get(db.collection(root+'/fund_evidence').where('month','==',month).limit(FUND_SCHEDULES.length+1));
  if(snap.size>FUND_SCHEDULES.length)deny();
  const bank=b.data(),funds=snap.docs.map(x=>{const r=x.data();if(x.id!==month+'_'+r.fundId)deny();return r;});
  const scopeOK=r=>r.schoolId===schoolId&&r.fiscalYear===fiscalYear&&r.month===month&&r.emulatorOnly===true&&r.postingAuthorized===false&&r.paymentAuthorized===false&&r.externallyReportedOnly===true;
  for(const r of [...(bank?[bank]:[]),...funds]){
   if(!scopeOK(r)||!['draft','returned','submitted','approved'].includes(r.status))deny();
   if(r.status==='approved'&&(!r.approvedBy||r.approvedBy===r.createdBy||!Number.isSafeInteger(r.revision)||r.revision<3||!r.snapshot?.digest))deny();
  }
  const approvedBank=bank?.status==='approved'?bank:null,approvedFunds=funds.filter(r=>r.status==='approved');
  if(approvedBank){
   const key=hash(approvedBank.evidence.bankReference.toLowerCase());
   const ref=(await tx.get(db.doc(root+'/bank_evidence_refs/'+key))).data();
   if(ref?.schoolId!==schoolId||ref.fiscalYear!==fiscalYear||ref.month!==month)deny();
  }
  for(const r of approvedFunds){
   const rows=d.funds.rows.filter(f=>f.fundId===r.fundId).map(f=>({staffId:f.staffId,employeePaisa:f.employeePaisa,employerPaisa:f.employerPaisa,totalPaisa:f.totalPaisa})).sort((a,b)=>a.staffId.localeCompare(b.staffId));
   if(hash([schoolId,fiscalYear,month,r.fundId,rows])!==r.snapshot.digest)deny();
   const key=hash([r.evidence.recipient.toLowerCase(),r.evidence.receiptReference.toLowerCase()]);
   const ref=(await tx.get(db.doc(root+'/fund_evidence_refs/'+key))).data();
   if(ref?.schoolId!==schoolId||ref.fiscalYear!==fiscalYear||ref.recordId!==month+'_'+r.fundId)deny();
  }
  return {...payrollJournalDraft(d,{bankEvidence:approvedBank,fundEvidence:approvedFunds}),role:d.role,schoolName:d.schoolName,schoolAddress:d.schoolAddress,monthName:d.monthName};
}
