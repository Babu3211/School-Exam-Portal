// Synthetic payroll register core only. No live backup/restore or payment.
// Current configuration must reproduce the stored source and register exactly.
// Reject extra evidence/member/receipt collections rather than drop them.
// Config revision must equal core audit count; evidence edits require a
// future full payroll validator. Do not use for real payroll recovery.
import {isDeepStrictEqual} from 'node:util';
import {financeStoragePaths} from './finance-storage-plan.mjs';
import {resolvePayroll2083} from './nepal-payroll-policy-resolver.mjs';
import {previewPayroll} from './payroll-preview.mjs';
const fail=()=>{throw Error('Payroll core backup reconciliation failed');};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const int=x=>Number.isSafeInteger(x)&&x>=0;
const exact=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===[...k].sort().join(',');
const status={create:'draft',edit:'draft',submit:'submitted',return:'returned',approve:'approved'};
const keys=['schoolId','fiscalYear','module','id','createdBy','source','status','revision','postingAuthorized','paymentAuthorized','previewOnly'];
const auditKeys=['schoolId','fiscalYear','module','recordId','revision','action','actorUid','at','reason','before','after'];
export function validatePayrollCoreBackup({schoolId,fiscalYear,documents}){
 const scope={schoolId,fiscalYear},root=financeStoragePaths(schoolId,fiscalYear).year+'/auxiliary/payroll',scoped=v=>v?.schoolId===schoolId&&v.fiscalYear===fiscalYear;
 if(!(documents instanceof Map)||documents.size>20000)fail();
 const config=documents.get(root),policy=config?.payrollPolicy==='nepal-2083-v1';
 if(!scoped(config)||config.module!=='payroll'||config.mode!=='auxiliary-sandbox-v1'||!int(config.revision??0)||!Array.isArray(config.staff)||config.staff.length>200||new Set(config.staff.map(s=>s.id)).size!==config.staff.length||(!policy&&(config.payrollPolicy!==undefined||!Array.isArray(config.components)||config.components.length>30)))fail();
 const records=new Map(),audits=new Map(),slots=new Map(),registers=new Map();
 for(const [path,v] of documents){
  if(path===root)continue;
  if(typeof path!=='string'||!path.startsWith(root+'/')||!scoped(v))fail();
  const [kind,key,...rest]=path.slice(root.length+1).split('/');
  if(rest.length||typeof key!=='string'||!/^[A-Za-z0-9_-]{1,180}$/.test(key))fail();
  if(kind==='records'){if(!exact(v,keys)||v.id!==key||!id(key)||!id(v.createdBy)||!int(v.revision)||v.revision<1||v.revision>50)fail();records.set(key,v);}
  else if(kind==='audit'){if(!exact(v,auditKeys)||v.module!=='payroll'||!id(v.recordId)||!int(v.revision)||key!==v.recordId+'-r'+v.revision)fail();audits.set(key,v);}
  else if(kind==='slots')slots.set(key,v);
  else if(kind==='registers')registers.set(key,v);
  else fail();
 }
 let count=0,approved=0;
 const expectedSlots=new Map(),expectedRegisters=new Map();
 for(const [key,record] of records){
  let prior=null,lastAt='';
  for(let revision=1;revision<=record.revision;revision++){
   const a=audits.get(key+'-r'+revision),r=a?.after,s=r?.source;
   if(!a||!Object.hasOwn(status,a.action)||!id(a.actorUid)||typeof a.at!=='string'||!Number.isFinite(Date.parse(a.at))||new Date(a.at).toISOString()!==a.at||a.at<lastAt||typeof a.reason!=='string'||a.reason.length>100||a.reason.trim()!==a.reason||!isDeepStrictEqual(a.before,prior))fail();
   if(!exact(r,keys)||!scoped(r)||r.module!=='payroll'||r.id!==key||r.revision!==revision||r.status!==status[a.action]||r.createdBy!==record.createdBy||r.postingAuthorized!==false||r.paymentAuthorized!==false||r.previewOnly!==true||!scoped(s)||!id(s.staffId)||!Array.isArray(s.lines)||s.lines.length>(policy?50:30)||typeof s.reference!=='string'||!s.reference.trim()||s.reference!==s.reference.trim()||s.reference.length>100)fail();
   if(!prior){if(a.action!=='create'||a.actorUid!==r.createdBy)fail();}
   else{
    if(a.action==='create'||s.staffId!==prior.source.staffId||s.month!==prior.source.month)fail();
    if(['edit','submit'].includes(a.action)){if(a.actorUid!==r.createdBy||!['draft','returned'].includes(prior.status))fail();}
    else if(prior.status!=='submitted'||a.actorUid===r.createdBy||a.action==='return'&&!a.reason)fail();
    if(a.action!=='edit'&&!isDeepStrictEqual(s,prior.source))fail();
   }
   // Reject policy changes that cannot reproduce the historical input.
   const resolved=policy?resolvePayroll2083({...scope,config,input:s.policyInput}):null;
   if(policy?!isDeepStrictEqual(resolved.source,s):Object.hasOwn(s,'policyInput'))fail();
   const staff=config.staff.find(x=>x.id===s.staffId);if(!staff)fail();
   const row=previewPayroll({...scope,month:s.month,staff:[staff],components:policy?resolved.components:config.components,entries:[s]}).rows[0];
   if(revision===record.revision){
    const slot=s.month+'_'+s.staffId;if(expectedSlots.has(slot))fail();
    expectedSlots.set(slot,{...scope,recordId:key});
    if(r.status==='approved'){approved++;expectedRegisters.set(slot,{...scope,month:s.month,staffId:s.staffId,row,...(resolved?{profileId:resolved.profileId,profileVersion:resolved.profileVersion,appointment:resolved.appointment,funding:resolved.funding}:{}),postingAuthorized:false,paymentAuthorized:false,statutoryRatesVerified:false});}
   }
   prior=r;lastAt=a.at;count++;
  }
  if(!isDeepStrictEqual(prior,record))fail();
 }
 if(count!==audits.size||count!==(config.revision??0)||expectedSlots.size!==slots.size||expectedRegisters.size!==registers.size||[...expectedSlots].some(([k,v])=>!isDeepStrictEqual(v,slots.get(k)))||[...expectedRegisters].some(([k,v])=>!isDeepStrictEqual(v,registers.get(k))))fail();
 return {format:'smss-payroll-core-backup-review-v1',documentCount:documents.size,recordCount:records.size,auditCount:count,approvedCount:approved,registerCount:registers.size,registersReconciled:true,syntheticOnly:true,bankFundEvidenceIncluded:false,memberIdentifiersIncluded:false,postingReceiptsIncluded:false,historicalConfigVerified:false,actorIdentityVerified:false,fullProductionBackupVerified:false,actualRestoreVerified:false,executionAllowed:false,postingAuthorized:false,paymentAuthorized:false};
}

const maxBytes=32000000,backupFormat='smss-payroll-core-sandbox-backup-v1';
export function makePayrollCoreBackup(input){
 validatePayrollCoreBackup(input);
 const {schoolId,fiscalYear,documents}=input;
 const text=JSON.stringify({format:backupFormat,schoolId,fiscalYear,syntheticOnly:true,documents:[...documents]});
 if(Buffer.byteLength(text)>maxBytes)fail();return text;
}
export function previewPayrollCoreRestore({schoolId,fiscalYear,backupText,targetDocuments}){
 const root=financeStoragePaths(schoolId,fiscalYear).year+'/auxiliary/payroll';
 if(!(targetDocuments instanceof Map)||[...targetDocuments.keys()].some(path=>typeof path!=='string'||path===root||path.startsWith(root+'/'))||typeof backupText!=='string'||Buffer.byteLength(backupText)>maxBytes)fail();
 const b=JSON.parse(backupText);
 if(!exact(b,['format','schoolId','fiscalYear','syntheticOnly','documents'])||b.format!==backupFormat||b.schoolId!==schoolId||b.fiscalYear!==fiscalYear||b.syntheticOnly!==true||!Array.isArray(b.documents)||b.documents.some(r=>!Array.isArray(r)||r.length!==2||typeof r[0]!=='string'))fail();
 const documents=new Map(b.documents);if(documents.size!==b.documents.length)fail();
 return validatePayrollCoreBackup({schoolId,fiscalYear,documents});
}
