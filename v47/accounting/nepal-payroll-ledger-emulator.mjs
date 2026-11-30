// Single selected payroll month, explicit synthetic chart mapping, read-only.
// No client-supplied balances or journals; no posting or real mapping approval.
import {verifyFinanceEmulatorToken} from './finance-auth-transaction-emulator.mjs';
import {financeStoragePaths} from './finance-storage-plan.mjs';
import {boundedSummary} from './finance-bounded-ordinary.mjs';
import {readPayrollJournalInTransaction} from './nepal-payroll-journal-emulator.mjs';
import {payrollCashBookDraft} from './nepal-payroll-cashbook-draft.mjs';
import {payrollLedgerReports} from './nepal-payroll-ledger-reports.mjs';
const deny=()=>{throw Error('तलब लेखा प्रक्षेपण वा अनुमति मिलेन।');};
const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===[...k].sort().join(',');
const roleType=r=>r==='bank-clearing'?'bank':r.startsWith('deduction-payable:')?'liability':['salary-expense','employer-contribution-expense'].includes(r)?'expense':null;
export async function readPayrollLedgerProjection({auth,db,idToken,request}){
 const user=await verifyFinanceEmulatorToken({auth,db,idToken});
 if(!request||!['read','preview'].includes(request.action)||!exact(request,request.action==='read'?['schoolId','fiscalYear','month','action']:['schoolId','fiscalYear','month','action','baseRevision','payrollRevision','mapping']))deny();
 const {schoolId,fiscalYear,month,action}=request,scope={schoolId,fiscalYear},p=financeStoragePaths(schoolId,fiscalYear);
 if(fiscalYear!=='2083/84')deny();
 return db.runTransaction(async tx=>{
  const [s,g,y]=await tx.getAll(db.doc(p.school),db.doc(p.grants+'/'+user.uid),db.doc(p.year));
  const school=s.data(),grant=g.data(),year=y.data();
  if(school?.id!==schoolId||school.active!==true||grant?.schoolId!==schoolId||grant.uid!==user.uid||grant.active!==true||!['accountant','approver','auditor'].includes(grant.role)||year?.schoolId!==schoolId||year.fiscalYear!==fiscalYear)deny();
  boundedSummary(year);
  const journal=await readPayrollJournalInTransaction({tx,db,user,...scope,month});
  if(journal.role!==grant.role||!Number.isSafeInteger(journal.revision)||journal.revision<0||journal.month!==month)deny();
  const draft=payrollCashBookDraft(journal);
  if(draft.blocked)deny();
  const required=[...new Set(draft.vouchers.flatMap(v=>v.lines.map(l=>l.accountRole)))].sort();
  const choices=required.map(role=>{const type=roleType(role);if(!type)deny();return {role,type,accounts:year.accounts.filter(a=>a.active===true&&a.type===type&&a.schoolId===schoolId).map(a=>({id:a.id,name:a.name}))};});
  const common={...scope,month,monthName:journal.monthName,schoolName:journal.schoolName,schoolAddress:journal.schoolAddress,role:grant.role,asOf:year.asOf,baseRevision:year.revision,payrollRevision:journal.revision,complete:true,emulatorOnly:true,postingAuthorized:false,paymentAuthorized:false,officialReport:false,syntheticOnly:true};
  if(action==='read')return {...common,format:'smss-payroll-ledger-input-v1',choices,missingAccountRoles:choices.filter(r=>!r.accounts.length).map(r=>r.role)};
  if(request.baseRevision!==year.revision||request.payrollRevision!==journal.revision||!Array.isArray(request.mapping)||request.mapping.length!==required.length||request.mapping.some(r=>!exact(r,['role','accountId'])||!choices.some(c=>c.role===r.role&&c.accounts.some(a=>a.id===r.accountId)))||new Set(request.mapping.map(r=>r.role)).size!==required.length)deny();
  const projection=payrollLedgerReports({year,journals:[journal],mapping:{...scope,syntheticOnly:true,officialMappingVerified:false,rows:request.mapping}});
  return {...common,format:'smss-payroll-ledger-output-v1',projection};
 },{readOnly:true});
}
