// Local inventory snapshot review only. No Firebase reads/writes or live restore.
// Validate audit chains, approved record coverage and reconstructed item registers.
// Current configuration is used; historical configuration provenance and actor
// identity are not independently verified. Payroll is deliberately separate.
import {isDeepStrictEqual} from 'node:util';
import {financeStoragePaths} from './finance-storage-plan.mjs';
import {previewInventory} from './inventory-preview.mjs';
const fail=()=>{throw Error('Inventory backup reconciliation failed');};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const int=x=>Number.isSafeInteger(x)&&x>=0;
const exact=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===[...k].sort().join(',');
const status={create:'draft',edit:'draft',submit:'submitted',return:'returned',approve:'approved'};
const scoped=(v,s)=>v?.schoolId===s.schoolId&&v.fiscalYear===s.fiscalYear;
const recordKeys=['schoolId','fiscalYear','module','id','createdBy','source','status','revision','postingAuthorized','paymentAuthorized','previewOnly'];
const auditKeys=['schoolId','fiscalYear','module','recordId','revision','action','actorUid','at','reason','before','after'];
export function validateInventoryBackup({schoolId,fiscalYear,documents}){
 const scope={schoolId,fiscalYear},p=financeStoragePaths(schoolId,fiscalYear),root=p.year+'/auxiliary/inventory';
 if(!(documents instanceof Map)||documents.size>12000)fail();
 const config=documents.get(root);
 if(!scoped(config,scope)||config.module!=='inventory'||config.mode!=='auxiliary-sandbox-v1'||!int(config.revision??0)||!Array.isArray(config.items)||!Array.isArray(config.custodians)||config.items.length>200||config.custodians.length>200)fail();
 const {items,custodians,asOf}=config;
 previewInventory({...scope,items,custodians,asOf});
 const records=new Map(),audits=new Map(),registers=new Map();
 for(const [path,v] of documents){
  if(path===root)continue;
  if(typeof path!=='string'||!scoped(v,scope))fail();
  const key=path.slice(root.length+1).split('/');
  if(!path.startsWith(root+'/')||key.length!==2||!id(key[1]))fail();
  const [kind,k]=key;
  if(kind==='records'){if(!exact(v,recordKeys)||v.id!==k||v.module!=='inventory'||!id(v.createdBy)||v.previewOnly!==true||v.postingAuthorized!==false||v.paymentAuthorized!==false||!int(v.revision)||v.revision<1||v.revision>50)fail();records.set(k,v);}
  else if(kind==='audit'){if(!exact(v,auditKeys)||v.module!=='inventory'||!id(v.recordId)||!int(v.revision)||v.revision<1||k!==v.recordId+'-r'+v.revision||!records.has(v.recordId)&&!documents.has(root+'/records/'+v.recordId))fail();audits.set(k,v);}
  else if(kind==='registers'){if(v.itemId!==k||!Array.isArray(v.events)||!v.events.length||v.events.length>100)fail();registers.set(k,v);}
  else fail();
 }
 let auditCount=0;
 const approved=new Map();
 for(const [key,record] of records){
  let prior=null;
  for(let revision=1;revision<=record.revision;revision++){
   const a=audits.get(key+'-r'+revision);
   if(!a||!Object.hasOwn(status,a.action)||!id(a.actorUid)||typeof a.at!=='string'||!Number.isFinite(Date.parse(a.at))||new Date(a.at).toISOString()!==a.at||typeof a.reason!=='string'||a.reason.length>100||(a.reason!==''&&(!a.reason.trim()||a.reason!==a.reason.trim()))||!isDeepStrictEqual(a.before,prior))fail();
   const r=a.after,s=r?.source;
   if(!exact(r,recordKeys)||!scoped(r,scope)||r.module!=='inventory'||r.id!==key||r.revision!==revision||r.status!==status[a.action]||r.createdBy!==record.createdBy||r.postingAuthorized!==false||r.paymentAuthorized!==false||r.previewOnly!==true||!scoped(s,scope)||s.id!==key||!items.some(item=>item.id===s.itemId))fail();
   if(!prior){if(a.action!=='create'||a.actorUid!==r.createdBy)fail();}
   else{
    if(a.action==='create'||s.itemId!==prior.source.itemId)fail();
    if(['edit','submit'].includes(a.action)){if(a.actorUid!==r.createdBy||!['draft','returned'].includes(prior.status))fail();}
    else if(prior.status!=='submitted'||a.actorUid===r.createdBy||a.action==='return'&&!a.reason)fail();
    if(a.action!=='edit'&&!isDeepStrictEqual(s,prior.source))fail();
   }
   prior=r;auditCount++;
  }
  if(!isDeepStrictEqual(prior,record))fail();
  if(record.status==='approved')approved.set(key,record.source);
 }
 if(auditCount!==audits.size||auditCount!==(config.revision??0))fail();
 const consumed=new Set();
 for(const [itemId,stored] of registers){
  const item=items.find(x=>x.id===itemId);if(!item)fail();
  for(const e of stored.events){if(consumed.has(e.id)||e.itemId!==itemId||!isDeepStrictEqual(approved.get(e.id),e))fail();consumed.add(e.id);}
  for(let i=1;i<stored.events.length;i++)if(stored.events[i].date<stored.events[i-1].date)fail();
  const projection=previewInventory({...scope,asOf,items:[item],custodians,events:stored.events});
  const {entries,...register}=projection.register[0];
  const expected={...scope,itemId,events:stored.events,register,previewOnly:true,postingAuthorized:false};
  if(!isDeepStrictEqual(expected,stored))fail();
 }
 if(consumed.size!==approved.size)fail();
 return {format:'smss-inventory-backup-review-v1',documentCount:documents.size,recordCount:records.size,auditCount,approvedCount:approved.size,registerCount:registers.size,registersReconciled:true,syntheticOnly:true,historicalConfigVerified:false,actorIdentityVerified:false,fullProductionBackupVerified:false,actualRestoreVerified:false,executionAllowed:false,postingAuthorized:false};
}

const maxBytes=16000000;
const backupFormat='smss-inventory-sandbox-backup-v1';
export function makeInventoryBackup(input){
 validateInventoryBackup(input);
 const {schoolId,fiscalYear,documents}=input;
 const text=JSON.stringify({format:backupFormat,schoolId,fiscalYear,syntheticOnly:true,documents:[...documents]});
 if(Buffer.byteLength(text)>maxBytes)fail();
 return text;
}
export function previewInventoryRestore({schoolId,fiscalYear,backupText,targetDocuments}){
 const root=financeStoragePaths(schoolId,fiscalYear).year+'/auxiliary/inventory';
 if(!(targetDocuments instanceof Map)||[...targetDocuments.keys()].some(path=>typeof path!=='string'||path===root||path.startsWith(root+'/'))||typeof backupText!=='string'||Buffer.byteLength(backupText)>maxBytes)fail();
 const b=JSON.parse(backupText);
 if(!exact(b,['format','schoolId','fiscalYear','syntheticOnly','documents'])||b.format!==backupFormat||b.schoolId!==schoolId||b.fiscalYear!==fiscalYear||b.syntheticOnly!==true||!Array.isArray(b.documents)||b.documents.some(r=>!Array.isArray(r)||r.length!==2||typeof r[0]!=='string'))fail();
 const documents=new Map(b.documents);
 if(documents.size!==b.documents.length)fail();
 return validateInventoryBackup({schoolId,fiscalYear,documents});
}
