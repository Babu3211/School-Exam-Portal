// Selected month or fiscal year-to-date, explicit synthetic chart mapping, read-only.
// No client-supplied balances or journals; no posting or real mapping approval.
import {verifyFinanceEmulatorToken} from './finance-auth-transaction-emulator.mjs';
import {financeStoragePaths} from './finance-storage-plan.mjs';
import {boundedSummary} from './finance-bounded-ordinary.mjs';
import {readPayrollJournalInTransaction} from './nepal-payroll-journal-emulator.mjs';
import {payrollCashBookDraft} from './nepal-payroll-cashbook-draft.mjs';
import {monthIndex} from './nepal-payroll-2083.mjs';
import {payrollLedgerReports} from './nepal-payroll-ledger-reports.mjs';
const deny=()=>{throw Error('तलब लेखा प्रक्षेपण वा अनुमति मिलेन।');};
const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===[...k].sort().join(',');
const roleType=r=>r==='bank-clearing'?'bank':r.startsWith('deduction-payable:')?'liability':['salary-expense','employer-contribution-expense'].includes(r)?'expense':null;
export async function readPayrollLedgerProjection({auth,db,idToken,request}){
 const user=await verifyFinanceEmulatorToken({auth,db,idToken});
 if(!request||!['read','preview'].includes(request.action))deny();
 const period=request.period??'month',keys=['schoolId','fiscalYear','month','action',...(Object.hasOwn(request,'period')?['period']:[]),...(request.action==='preview'?['baseRevision','payrollRevision','mapping']:[])];
 if(!['month','through'].includes(period)||!exact(request,keys)||Object.hasOwn(request,'period')&&request.period!==period)deny();
 const {schoolId,fiscalYear,month,action}=request,scope={schoolId,fiscalYear},p=financeStoragePaths(schoolId,fiscalYear);
 if(fiscalYear!=='2083/84')deny();const end=monthIndex(month);
 const months=period==='month'?[month]:Array.from({length:end+1},(_,i)=>String(2083+Number(i>=9))+'-'+String((i+3)%12+1).padStart(2,'0'));
 return db.runTransaction(async tx=>{
  const [s,g,y]=await tx.getAll(db.doc(p.school),db.doc(p.grants+'/'+user.uid),db.doc(p.year));
  const school=s.data(),grant=g.data(),year=y.data();
  if(school?.id!==schoolId||school.active!==true||grant?.schoolId!==schoolId||grant.uid!==user.uid||grant.active!==true||!['accountant','approver','auditor'].includes(grant.role)||year?.schoolId!==schoolId||year.fiscalYear!==fiscalYear)deny();
  boundedSummary(year);
  if(month>year.asOf.slice(0,7))deny();
  const journals=[],roles=new Set();
  for(const m of months){
   const journal=await readPayrollJournalInTransaction({tx,db,user,...scope,month:m});
   if(journal.role!==grant.role||!Number.isSafeInteger(journal.revision)||journal.revision<0||journal.month!==m||journals.length&&journal.revision!==journals[0].revision)deny();
   const draft=payrollCashBookDraft(journal);
   if(draft.blocked||draft.vouchers.some(v=>v.date>year.asOf))deny();
   for(const v of draft.vouchers)for(const l of v.lines)roles.add(l.accountRole);
   journals.push(journal);
  }
  const journal=journals.at(-1),required=[...roles].sort();
  const choices=required.map(role=>{const type=roleType(role);if(!type)deny();return {role,type,accounts:year.accounts.filter(a=>a.active===true&&a.type===type&&a.schoolId===schoolId).map(a=>({id:a.id,name:a.name}))};});
  const common={...scope,month,period,sourceMonths:months,monthName:period==='through'?'साउनदेखि '+journal.monthName+' सम्म':journal.monthName,schoolName:journal.schoolName,schoolAddress:journal.schoolAddress,role:grant.role,asOf:year.asOf,baseRevision:year.revision,payrollRevision:journal.revision,complete:true,emulatorOnly:true,postingAuthorized:false,paymentAuthorized:false,officialReport:false,syntheticOnly:true};
  if(action==='read')return {...common,format:'smss-payroll-ledger-input-v1',choices,missingAccountRoles:choices.filter(r=>!r.accounts.length).map(r=>r.role)};
  if(request.baseRevision!==year.revision||request.payrollRevision!==journal.revision||!Array.isArray(request.mapping)||request.mapping.length!==required.length||request.mapping.some(r=>!exact(r,['role','accountId'])||!choices.some(c=>c.role===r.role&&c.accounts.some(a=>a.id===r.accountId)))||new Set(request.mapping.map(r=>r.role)).size!==required.length)deny();
  const projection=payrollLedgerReports({year,journals,mapping:{...scope,syntheticOnly:true,officialMappingVerified:false,rows:request.mapping}});
  // Distinguish the selected salary source period from the ordinary-ledger
  // snapshot date. A subset is never labelled a complete fiscal-year ledger.
  const periodLabel=period==='through'?months[0]+' देखि '+month+' सम्म':month;
  const suffix=period==='through'?'through-'+month:month;
  const coverage=projection.dashboard.missingMonths.length===0;
  for(const report of Object.values(projection.reports)){
   report.filename=report.filename.replace(/\.xlsx$/,'-'+suffix+'.xlsx');
   report.metadata.push('तलब स्रोत अवधि: '+periodLabel,'अन्य लेखा कारोबारको आधार मिति: '+year.asOf,'स्रोत समावेश: '+projection.dashboard.loadedMonths+' / '+projection.dashboard.elapsedMonths+' महिना',coverage?'लेखा मितिसम्म सबै तलब स्रोत समावेश छन्।':'लेखा मितिसम्म केही तलब स्रोत समावेश छैनन्; पूर्ण आर्थिक वर्षको हिसाब होइन।');
  }
  return {...common,format:'smss-payroll-ledger-output-v1',allElapsedPayrollIncluded:coverage,projection};
 },{readOnly:true});
}
