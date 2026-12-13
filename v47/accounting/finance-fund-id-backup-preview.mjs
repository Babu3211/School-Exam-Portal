// Synthetic fund identifier backup subset only. No real identifier export,
// payment, network or restore. Audit metadata does not preserve old numbers;
// verify current identifier, state chain and unique approved index.
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {financeStoragePaths} from './finance-storage-plan.mjs';
import {reviewFundIdentifier,memberIdentifierKind} from './nepal-payroll-fund-identifiers.mjs';
const fail=()=>{throw Error('Fund identifier backup reconciliation failed');};
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===[...k].sort().join(',');
const status={draft:'draft',edit:'draft',submit:'submitted',return:'returned',approve:'approved'};
export function validateFundIdentifierBackup({schoolId,fiscalYear,config,documents}){
 const scope={schoolId,fiscalYear},root=financeStoragePaths(schoolId,fiscalYear).year+'/auxiliary/payroll',scoped=r=>r?.schoolId===schoolId&&r.fiscalYear===fiscalYear;
 if(fiscalYear!=='2083/84'||!scoped(config)||config.module!=='payroll'||config.mode!=='auxiliary-sandbox-v1'||config.payrollPolicy!=='nepal-2083-v1'||!Array.isArray(config.staff)||config.staff.length>200||!Number.isSafeInteger(config.revision)||config.revision<0||!(documents instanceof Map)||documents.size>20000)fail();
 const seen=new Set();let recordCount=0,approvedCount=0,auditCount=0;
 for(const [path,r] of documents){
  if(typeof path!=='string'||!scoped(r)||!path.startsWith(root+'/'))fail();
  const [kind,key,...rest]=path.slice(root.length+1).split('/');
  if(rest.length||!['fund_identifiers','fund_identifier_refs','fund_identifier_audit'].includes(kind)||!key)fail();
  if(kind!=='fund_identifiers')continue;
  if(!id(r.staffId)||memberIdentifierKind(r.kind)!==r.kind||key!==hash([r.kind,r.staffId])||!id(r.createdBy)||!Number.isSafeInteger(r.revision)||r.revision<1||r.revision>50||r.syntheticOnly!==true||r.postingAuthorized!==false)fail();
  const fields=['schoolId','fiscalYear','staffId','kind','number','evidenceReference','createdBy','status','revision','syntheticOnly','postingAuthorized'];
  if(!exact(r,r.revision===1?fields:[...fields,'approvedBy']))fail();
  reviewFundIdentifier({...scope,staff:config.staff,grant:{schoolId,uid:r.createdBy,role:'accountant',active:true},actorUid:r.createdBy,action:'draft',proposal:{staffId:r.staffId,kind:r.kind,number:r.number,evidenceReference:r.evidenceReference}});
  let prior=null,last=null,lastAt='';
  for(let rev=1;rev<=r.revision;rev++){
   const ap=root+'/fund_identifier_audit/'+key+'-r'+rev,a=documents.get(ap);
   if(!exact(a,['schoolId','fiscalYear','staffId','kind','actorUid','action','status','revision','at'])||!scoped(a)||a.staffId!==r.staffId||a.kind!==r.kind||a.revision!==rev||!Object.hasOwn(status,a.action)||a.status!==status[a.action]||!id(a.actorUid)||typeof a.at!=='string'||!Number.isFinite(Date.parse(a.at))||new Date(a.at).toISOString()!==a.at||a.at<lastAt)fail();
   if(!prior){if(a.action!=='draft'||a.actorUid!==r.createdBy)fail();}
   else if(['edit','submit'].includes(a.action)){if(a.actorUid!==r.createdBy||!['draft','returned'].includes(prior))fail();}
   else if(!['approve','return'].includes(a.action)||prior!=='submitted'||a.actorUid===r.createdBy)fail();
   prior=a.status;last=a;lastAt=a.at;seen.add(ap);auditCount++;
  }
  if(last.status!==r.status||r.revision>1&&r.approvedBy!==(r.status==='approved'?last.actorUid:null))fail();
  if(r.status==='approved'){
   const ip=root+'/fund_identifier_refs/'+hash([r.kind,r.number.toUpperCase()]);
   if(seen.has(ip)||!isDeepStrictEqual(documents.get(ip),{...scope,kind:r.kind,staffId:r.staffId,recordKey:key}))fail();
   seen.add(ip);approvedCount++;
  }
  seen.add(path);recordCount++;
 }
 if(seen.size!==documents.size||auditCount>config.revision)fail();
 return {format:'smss-fund-id-backup-review-v1',documentCount:documents.size,recordCount,approvedCount,auditCount,uniqueApprovedIndexReconciled:true,syntheticOnly:true,historicalIdentifierValuesVerified:false,externalMembershipVerified:false,actualRestoreVerified:false,executionAllowed:false,postingAuthorized:false};
}
