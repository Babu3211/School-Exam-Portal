// Synthetic bank directory backup subset. No bank API or live restore.
// Rebuild current directory from approved proposals in directory-version
// order. Earlier edits retain only account suffixes, not full account data.
import {isDeepStrictEqual} from 'node:util';
import {financeStoragePaths} from './finance-storage-plan.mjs';
const fail=()=>{throw Error('Bank directory backup reconciliation failed');};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const text=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=200;
const int=x=>Number.isSafeInteger(x)&&x>=0;
const iso=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===[...k].sort().join(',');
const states={create:'draft',edit:'draft',submit:'submitted',return:'returned',approve:'approved'};
export function validateBankDirectoryBackup({schoolId,fiscalYear,config,documents}){
 const scope={schoolId,fiscalYear},root=financeStoragePaths(schoolId,fiscalYear).year+'/auxiliary/payroll',scoped=x=>x?.schoolId===schoolId&&x.fiscalYear===fiscalYear;
 if(fiscalYear!=='2083/84'||!scoped(config)||config.module!=='payroll'||config.mode!=='auxiliary-sandbox-v1'||config.payrollPolicy!=='nepal-2083-v1'||!int(config.revision)||!Array.isArray(config.staff)||config.staff.length>200||!(documents instanceof Map)||documents.size>20000)fail();
 const seen=new Set(),approved=[];let recordCount=0,auditCount=0;
 const targetOK=t=>t?.kind==='school'?exact(t,['kind']):exact(t,['kind','staffId'])&&t.kind==='staff'&&id(t.staffId)&&config.staff.some(s=>s.id===t.staffId&&s.schoolId===schoolId&&s.active===true);
 for(const [path,r] of documents){
  if(typeof path!=='string'||!path.startsWith(root+'/')||!scoped(r))fail();
  const [kind,key,...rest]=path.slice(root.length+1).split('/');
  if(rest.length||!key||!['bank_reviews','bank_audit'].includes(kind))fail();
  if(kind!=='bank_reviews')continue;
  if(!exact(r,['schoolId','fiscalYear','id','target','account','createdBy','revision','directoryVersion','status','reason','emulatorOnly','postingAuthorized','paymentAuthorized'])||!id(key)||r.id!==key||!id(r.createdBy)||!int(r.revision)||r.revision<1||r.revision>50||!int(r.directoryVersion)||r.emulatorOnly!==true||r.postingAuthorized!==false||r.paymentAuthorized!==false||!targetOK(r.target))fail();
  const account=r.account;
  if(!exact(account,['schoolId','active','accountName','bankName','branch','accountNumber','verificationReference'])||account.schoolId!==schoolId||account.active!==true||!['accountName','bankName','branch','verificationReference'].every(k=>text(account[k]))||typeof account.accountNumber!=='string'||!/^[A-Za-z0-9-]{4,40}$/.test(account.accountNumber))fail();
  let prior=null,last=null,lastAt='',proposalVersion=null;
  for(let revision=1;revision<=r.revision;revision++){
   const ap=root+'/bank_audit/'+key+'-r'+revision,a=documents.get(ap);
   if(!exact(a,['schoolId','fiscalYear','recordId','revision','actorUid','action','target','status','at','reason','directoryVersion','accountSuffix'])||!scoped(a)||a.recordId!==key||a.revision!==revision||!Object.hasOwn(states,a.action)||a.status!==states[a.action]||!isDeepStrictEqual(a.target,r.target)||!id(a.actorUid)||!iso(a.at)||a.at<lastAt||typeof a.reason!=='string'||a.reason.length>200||!int(a.directoryVersion)||typeof a.accountSuffix!=='string'||!/^[A-Za-z0-9-]{4}$/.test(a.accountSuffix))fail();
   if(!prior){if(a.action!=='create'||a.actorUid!==r.createdBy)fail();}
   else{
    if(a.action==='create'||a.directoryVersion<last.directoryVersion)fail();
    if(['edit','submit'].includes(a.action)){if(a.actorUid!==r.createdBy||!['draft','returned'].includes(prior))fail();}
    else if(prior!=='submitted'||a.actorUid===r.createdBy||a.action==='return'&&!a.reason.trim())fail();
    if(a.action!=='edit'&&a.accountSuffix!==last.accountSuffix)fail();
   }
   if(['create','edit'].includes(a.action))proposalVersion=a.directoryVersion;
   else if(a.action!=='return'&&a.directoryVersion!==proposalVersion)fail();
   prior=a.status;last=a;lastAt=a.at;seen.add(ap);auditCount++;
  }
  if(last.status!==r.status||last.reason!==r.reason||last.accountSuffix!==account.accountNumber.slice(-4)||proposalVersion!==r.directoryVersion)fail();
  if(r.status==='approved')approved.push({r,last});
  seen.add(path);recordCount++;
 }
 if(seen.size!==documents.size||auditCount>config.revision)fail();
 // A seeded or partial bank directory is not silently accepted.
 const directory=config.paymentDirectory;
 if(!directory){
  if(approved.length)fail();
 }else{
  if(!exact(directory,['schoolId','fiscalYear','version','schoolAccount','staffAccounts'])||!scoped(directory)||directory.version!==approved.length||!Array.isArray(directory.staffAccounts)||directory.staffAccounts.length>200)fail();
  approved.sort((a,b)=>a.last.directoryVersion-b.last.directoryVersion);
  let schoolAccount=null,staffAccounts=[];
  for(let i=0;i<approved.length;i++){
   const {r,last}=approved[i];
   if(last.directoryVersion!==i)fail();
   const verification={...r.account,approval:{recordId:r.id,revision:r.revision,approvedBy:last.actorUid}};
   // The adapter records approvedAt and audit at in separate clock calls.
   const current=r.target.kind==='school'?directory.schoolAccount:directory.staffAccounts.find(x=>x.staffId===r.target.staffId);
   const storedTime=current?.approval?.recordId===r.id?current.approval.approvedAt:null;
   if(storedTime!==null&&(!iso(storedTime)||storedTime>last.at))fail();
   const entry={...verification,approval:{...verification.approval,approvedAt:storedTime}};
   if(r.target.kind==='school')schoolAccount=entry;
   else{
    if(staffAccounts.some(x=>x.staffId!==r.target.staffId&&x.bankName.toLowerCase()===r.account.bankName.toLowerCase()&&x.accountNumber===r.account.accountNumber))fail();
    staffAccounts=[...staffAccounts.filter(x=>x.staffId!==r.target.staffId),{...entry,staffId:r.target.staffId}];
   }
  }
  if(!isDeepStrictEqual(schoolAccount,directory.schoolAccount)||!isDeepStrictEqual(staffAccounts,directory.staffAccounts))fail();
 }
 return {format:'smss-bank-directory-backup-review-v1',documentCount:documents.size,recordCount,auditCount,approvedCount:approved.length,directoryReconciled:true,syntheticOnly:true,historicalFullAccountValuesVerified:false,externalBankVerified:false,actualRestoreVerified:false,executionAllowed:false,postingAuthorized:false,paymentAuthorized:false};
}
