// Synthetic salary profile backup subset. Reconcile saved approval history
// against current configuration; seeded profiles without approval metadata
// remain explicitly unverified. No live write or restoration.
import {isDeepStrictEqual} from 'node:util';
import {validateSalaryProfilePayload} from './nepal-payroll-profile-plan.mjs';
import {financeStoragePaths} from './finance-storage-plan.mjs';
import {makePayroll2083Draft,monthIndex} from './nepal-payroll-2083.mjs';
const fail=()=>{throw Error('Salary profile backup reconciliation failed');};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===[...k].sort().join(',');
const states={create:'draft',edit:'draft',submit:'submitted',return:'returned',approve:'approved'};
const months=Array.from({length:12},(_,i)=>(i<9?'2083':'2084')+'-'+String((i+3)%12+1).padStart(2,'0'));
const recordFields=['schoolId','fiscalYear','id','profile','createdBy','revision','status','reason','previewOnly','postingAuthorized'];
export function validateSalaryProfileBackup({schoolId,fiscalYear,config,documents}){
 const scope={schoolId,fiscalYear},root=financeStoragePaths(schoolId,fiscalYear).year+'/auxiliary/payroll',scoped=x=>x?.schoolId===schoolId&&x.fiscalYear===fiscalYear;
 if(fiscalYear!=='2083/84'||!scoped(config)||config.module!=='payroll'||config.mode!=='auxiliary-sandbox-v1'||config.payrollPolicy!=='nepal-2083-v1'||!Number.isSafeInteger(config.revision)||config.revision<0||!Array.isArray(config.staff)||config.staff.length>200||!Array.isArray(config.profiles)||config.profiles.length>500||!(documents instanceof Map)||documents.size>20000)fail();
 function profileCheck(p,strict=false){
  if(!scoped(p)||!id(p.id)||!id(p.staffId)||p.version!==1||!Array.isArray(p.rules))fail();
  const staff=config.staff.filter(s=>s.id===p.staffId&&s.schoolId===schoolId&&s.active===true);
  const start=monthIndex(p.fromMonth),end=monthIndex(p.toMonth);
  if(staff.length!==1||start>end||p.rules.some(r=>r.month!==undefined&&(monthIndex(r.month)<start||monthIndex(r.month)>end)))fail();
  if(strict)validateSalaryProfilePayload(scope,staff[0],p);
  else for(const month of months.slice(start,end+1))makePayroll2083Draft({...scope,month,staff:staff[0],profile:p,period:{unit:'month',fullUnits:1,paidUnits:1,reference:'profile-backup-review-only'},reference:'profile-backup-review-only',requireFunding:false});
  return {start,end};
 }
 const configured=new Map(),periods=new Map();
 for(const p of config.profiles){
  if(configured.has(p.id)||p.active!==true)fail();
  const range=profileCheck(p),old=periods.get(p.staffId)??[];
  if(old.some(x=>x.start<=range.end&&x.end>=range.start))fail();
  periods.set(p.staffId,[...old,range]);configured.set(p.id,p);
 }
 const seen=new Set(),approved=new Set();let recordCount=0,auditCount=0;
 for(const [path,r] of documents){
  if(typeof path!=='string'||!path.startsWith(root+'/')||!scoped(r))fail();
  const [kind,key,...rest]=path.slice(root.length+1).split('/');
  if(rest.length||!key||!['profile_reviews','profile_audit'].includes(kind))fail();
  if(kind!=='profile_reviews')continue;
  if(!exact(r,recordFields)||!id(key)||r.id!==key||!id(r.createdBy)||!Number.isSafeInteger(r.revision)||r.revision<1||r.revision>50)fail();
  let prior=null,last=null,lastAt='';
  for(let revision=1;revision<=r.revision;revision++){
   const ap=root+'/profile_audit/'+key+'-r'+revision,a=documents.get(ap),next=a?.after,p=next?.profile;
   if(!exact(a,['schoolId','fiscalYear','recordId','revision','actorUid','action','at','reason','before','after'])||!scoped(a)||a.recordId!==key||a.revision!==revision||!Object.hasOwn(states,a.action)||!id(a.actorUid)||typeof a.at!=='string'||!Number.isFinite(Date.parse(a.at))||new Date(a.at).toISOString()!==a.at||a.at<lastAt||typeof a.reason!=='string'||a.reason.length>300||!isDeepStrictEqual(a.before,prior))fail();
   if(!exact(next,recordFields)||!scoped(next)||next.id!==key||next.revision!==revision||next.createdBy!==r.createdBy||next.status!==states[a.action]||next.reason!==a.reason||next.previewOnly!==true||next.postingAuthorized!==false||p?.id!==key||Object.hasOwn(p,'active')||Object.hasOwn(p,'approval'))fail();
   profileCheck(p,true);
   if(!prior){if(a.action!=='create'||a.actorUid!==r.createdBy)fail();}
   else{
    if(a.action==='create'||p.staffId!==prior.profile.staffId)fail();
    if(['edit','submit'].includes(a.action)){if(a.actorUid!==r.createdBy||!['draft','returned'].includes(prior.status))fail();}
    else if(prior.status!=='submitted'||a.actorUid===r.createdBy||a.action==='return'&&!a.reason.trim())fail();
    if(a.action!=='edit'&&!isDeepStrictEqual(p,prior.profile))fail();
   }
   prior=next;last=a;lastAt=a.at;seen.add(ap);auditCount++;
  }
  if(!isDeepStrictEqual(prior,r))fail();
  if(r.status==='approved'){
   if(!isDeepStrictEqual(configured.get(key),{...r.profile,active:true,approval:{recordId:key,revision:r.revision,approvedBy:last.actorUid,approvedAt:last.at}}))fail();
   approved.add(key);
  }else if(configured.has(key))fail();
  seen.add(path);recordCount++;
 }
 let seededCount=0;
 for(const [key,p] of configured){if(p.approval){if(!approved.has(key))fail();}else {if(approved.has(key))fail();seededCount++;}}
 if(seen.size!==documents.size||auditCount>config.revision)fail();
 return {format:'smss-salary-profile-backup-review-v1',documentCount:documents.size,recordCount,auditCount,approvedCount:approved.size,seededCount,approvedProfilesReconciled:true,syntheticOnly:true,seededProfileProvenanceVerified:false,statutoryRatesVerified:false,actualRestoreVerified:false,executionAllowed:false,postingAuthorized:false};
}
