// Synthetic bank/fund evidence backup subset, read-only. Recompute the
// current evidence snapshots using the supplied saved configuration/registers.
// Historical audits retain hashes, not full historical bank instructions;
// their original external authenticity cannot be proven here. No live restore.
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {financeStoragePaths} from './finance-storage-plan.mjs';
import {monthlyPayrollDocuments} from './nepal-payroll-monthly-documents.mjs';
import {FUND_SCHEDULES} from './nepal-payroll-fund-report.mjs';
import {monthIndex} from './nepal-payroll-2083.mjs';
const fail=()=>{throw Error('Payroll evidence backup reconciliation failed');};
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const money=x=>Number.isSafeInteger(x)&&x>=0;
const text=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=200;
const date=x=>typeof x==='string'&&/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[0-2])$/.test(x);
const exact=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===[...k].sort().join(',');
const statuses={create:'draft',edit:'draft',submit:'submitted',return:'returned',approve:'approved'};
export function validatePayrollEvidenceBackup({schoolId,fiscalYear,config,registers,documents}){
 const scope={schoolId,fiscalYear},root=financeStoragePaths(schoolId,fiscalYear).year+'/auxiliary/payroll',scoped=x=>x?.schoolId===schoolId&&x.fiscalYear===fiscalYear;
 if(fiscalYear!=='2083/84'||!scoped(config)||config.module!=='payroll'||config.mode!=='auxiliary-sandbox-v1'||config.payrollPolicy!=='nepal-2083-v1'||!money(config.revision)||!Array.isArray(registers)||registers.length>2400||registers.some(r=>!scoped(r))||new Set(registers.map(r=>r.month+'_'+r.staffId)).size!==registers.length||!(documents instanceof Map)||documents.size>12000)fail();
 for(const r of registers)monthIndex(r.month);
 const monthly=new Map(),read=month=>{
  if(!monthly.has(month))monthly.set(month,monthlyPayrollDocuments({...scope,month,staff:config.staff,profiles:config.profiles,registers:registers.filter(r=>r.month===month),school:{id:schoolId,active:true},revision:config.revision,role:'approver',paymentDirectory:config.paymentDirectory??null}));
  return monthly.get(month);
 };
 const groups=['bank_evidence','fund_evidence'],seen=new Set();let auditCount=0,approvedCount=0,bankCount=0,fundCount=0;
 for(const [path,r] of documents){
  if(typeof path!=='string'||!path.startsWith(root+'/')||!scoped(r))fail();
  const [kind,key,...rest]=path.slice(root.length+1).split('/');
  if(rest.length||!key||!groups.some(g=>[g,g+'_audit',g+'_refs'].includes(kind)))fail();
  if(!groups.includes(kind))continue;
  const bank=kind==='bank_evidence',month=r.month;monthIndex(month);
  const fund=bank?null:FUND_SCHEDULES.find(f=>f.id===r.fundId);
  if(!bank&&!fund||key!==(bank?month:month+'_'+fund.id)||!id(r.createdBy)||!money(r.revision)||r.revision<1||r.revision>50||r.emulatorOnly!==true||r.postingAuthorized!==false||r.paymentAuthorized!==false||!bank&&r.remittanceAuthorized!==false||r.externallyReportedOnly!==true)fail();
  const common=['schoolId','fiscalYear','month','revision','status','createdBy','evidence','snapshot','reason','emulatorOnly','postingAuthorized','paymentAuthorized','externallyReportedOnly','approvedBy'];
  if(!exact(r,bank?common:[...common,'fundId','remittanceAuthorized']))fail();
  const e=r.evidence,d=read(month);
  if(!d.complete||!exact(e,bank?['depositDate','bankReference','statementReference','confirmedPaisa']:['depositDate','recipient','receiptReference','statementReference','confirmedPaisa'])||!date(e.depositDate)||e.depositDate.slice(0,7)<month||!text(e.statementReference)||!money(e.confirmedPaisa)||e.confirmedPaisa<=0)fail();
  let snapshot,refHash;
  if(bank){
   if(!text(e.bankReference)||!d.bank||d.bank.totalPaisa!==d.totals.netPaisa)fail();
   const ordered=[...d.bank.payments].sort((a,b)=>a.staffId.localeCompare(b.staffId));
   snapshot={digest:hash([schoolId,fiscalYear,month,d.bank.schoolAccount,ordered,d.totals]),totalPaisa:d.bank.totalPaisa,count:d.bank.count,staff:ordered.map(p=>({staffId:p.staffId,amountPaisa:p.amountPaisa,accountSuffix:p.accountNumber.slice(-4)}))};
   refHash=hash(e.bankReference.toLowerCase());bankCount++;
  }else{
   if(!text(e.recipient)||!text(e.receiptReference))fail();
   const t=d.funds.totals.find(t=>t.fundId===fund.id);if(!t||t.totalPaisa<=0)fail();
   const rows=d.funds.rows.filter(f=>f.fundId===fund.id).map(f=>({staffId:f.staffId,employeePaisa:f.employeePaisa,employerPaisa:f.employerPaisa,totalPaisa:f.totalPaisa})).sort((a,b)=>a.staffId.localeCompare(b.staffId));
   snapshot={...t,digest:hash([schoolId,fiscalYear,month,fund.id,rows]),count:rows.length};
   refHash=hash([e.recipient.toLowerCase(),e.receiptReference.toLowerCase()]);fundCount++;
  }
  if(!isDeepStrictEqual(snapshot,r.snapshot)||e.confirmedPaisa!==snapshot.totalPaisa)fail();
  const refPath=root+'/'+kind+'_refs/'+refHash;
  if(seen.has(refPath)||!isDeepStrictEqual(documents.get(refPath),{...scope,...(bank?{month}:{recordId:key})}))fail();
  seen.add(path);seen.add(refPath);
  let prior=null,lastAt='',last=null;
  const hashField=bank?'bankReferenceHash':'receiptHash';
  for(let revision=1;revision<=r.revision;revision++){
   const ap=root+'/'+kind+'_audit/'+key+'-r'+revision,a=documents.get(ap);
   const fields=['schoolId','fiscalYear','month','revision','status','action','actorUid','at','reason',hashField,'snapshotDigest'];
   if(!exact(a,bank?fields:[...fields,'fundId'])||!scoped(a)||a.month!==month||!bank&&a.fundId!==fund.id||a.revision!==revision||!Object.hasOwn(statuses,a.action)||a.status!==statuses[a.action]||!id(a.actorUid)||typeof a.at!=='string'||!Number.isFinite(Date.parse(a.at))||new Date(a.at).toISOString()!==a.at||a.at<lastAt||typeof a.reason!=='string'||a.reason.length>200||!hex(a[hashField])||!hex(a.snapshotDigest))fail();
   if(!prior){if(a.action!=='create'||a.actorUid!==r.createdBy)fail();}
   else{
    if(a.action==='create')fail();
    if(['edit','submit'].includes(a.action)){if(a.actorUid!==r.createdBy||!['draft','returned'].includes(prior))fail();}
    else if(prior!=='submitted'||a.actorUid===r.createdBy||a.action==='return'&&!a.reason.trim())fail();
    if(a.action!=='edit'&&(a[hashField]!==last[hashField]||a.snapshotDigest!==last.snapshotDigest))fail();
   }
   prior=a.status;lastAt=a.at;last=a;seen.add(ap);auditCount++;
  }
  if(last.status!==r.status||last.reason!==r.reason||last[hashField]!==refHash||last.snapshotDigest!==snapshot.digest||r.approvedBy!==(r.status==='approved'?last.actorUid:null))fail();
  if(r.status==='approved')approvedCount++;
 }
 if(seen.size!==documents.size||auditCount>config.revision)fail();
 return {format:'smss-payroll-evidence-backup-review-v1',documentCount:documents.size,auditCount,approvedCount,bankCount,fundCount,currentSnapshotsReconciled:true,syntheticOnly:true,externalDepositVerified:false,historicalEvidenceVerified:false,completePayrollBackupVerified:false,actualRestoreVerified:false,executionAllowed:false,postingAuthorized:false,paymentAuthorized:false,remittanceAuthorized:false};
}
