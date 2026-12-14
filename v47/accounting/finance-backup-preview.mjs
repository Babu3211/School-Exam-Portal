import {financeStoragePaths} from './finance-storage-plan.mjs';
import {approvedSourcePreview} from './review-preview.mjs';
import {buildUnifiedAccountingPreview} from './unified-preview.mjs';

// Sandbox backup only. Not encrypted, not a signed or complete disaster recovery
// backup. Never place real accounting or personal information in this format.
export function validateFinanceSnapshot({schoolId,fiscalYear,documents}){
 const p=financeStoragePaths(schoolId,fiscalYear);
 const fail=()=>{throw Error('नमुना Backup को विद्यालय, वर्ष वा अभिलेख मिलेन।');};
 if(!(documents instanceof Map)||documents.size>2000)fail();
 const year=documents.get(p.year);
 if(!year||year.schoolId!==schoolId||year.fiscalYear!==fiscalYear||year.mode!=='sandbox'||!['open','closed'].includes(year.status)||!Number.isSafeInteger(year.revision)||year.revision<0||!Number.isSafeInteger(year.recordCount)||year.recordCount<0||year.recordCount>200||![year.accounts,year.parties,year.budgets,year.opening].every(Array.isArray))fail();
 const records=[],refs=new Map(),audits=new Map();
 for(const [path,v] of documents){
  if(path===p.year)continue;
  if(typeof path!=='string'||!v||v.schoolId!==schoolId||v.fiscalYear!==fiscalYear)fail();
  const collection=[p.records,p.references,p.audit].find(x=>path.startsWith(x+'/'));
  if(!collection)fail();
  const id=path.slice(collection.length+1);if(!id||id.includes('/'))fail();
  if(collection===p.records){
   if(id!==v.id||! /^[A-Za-z0-9_-]{1,128}$/.test(id)||!Number.isSafeInteger(v.revision)||v.revision<1||!Array.isArray(v.history)||v.history.length!==v.revision||typeof v.source?.data?.reference!=='string'||!v.source.data.reference.trim())fail();
   records.push(v);
  }else if(collection===p.references){if(id!=='ref-'+encodeURIComponent(v.reference)||refs.has(v.recordId))fail();refs.set(v.recordId,v);}
  else {if(id!==v.recordId+'-r'+v.revision||audits.has(id))fail();audits.set(id,v);}
 }
 if(records.length!==year.recordCount||refs.size!==records.length||audits.size!==year.revision)fail();
 let count=0;const revisions=new Set();
 for(const r of records){
  if(refs.get(r.id)?.reference!==r.source.data.reference)fail();
  for(let i=0;i<r.history.length;i++){
   const h=r.history[i],a=audits.get(r.id+'-r'+(i+1));
   if(!a||h.revision!==i+1||a.revision!==h.revision||a.actorUid!==h.actorUid||a.action!==h.action||a.at!==h.at||a.reason!==h.reason||!Number.isSafeInteger(a.yearRevision)||a.yearRevision<1||a.yearRevision>year.revision||revisions.has(a.yearRevision))fail();
   revisions.add(a.yearRevision);count++;
   if(i===r.history.length-1&&(a.nextStatus!==r.status||JSON.stringify(a.nextSource)!==JSON.stringify(r.source)))fail();
  }
 }
 if(count!==audits.size)fail();
 const sources=approvedSourcePreview({schoolId,fiscalYear,records});
 const projection=buildUnifiedAccountingPreview({schoolId,fiscalYear,asOf:year.asOf,accounts:year.accounts,parties:year.parties,budgets:year.budgets,opening:year.opening,...sources});
 return {year,records,projection,documentCount:documents.size};
}
export function makeFinanceBackup({schoolId,fiscalYear,documents}){
 const p=financeStoragePaths(schoolId,fiscalYear);
 if(!(documents instanceof Map))throw Error('परीक्षण भण्डार आवश्यक छ।');
 const selected=new Map([...documents].filter(([path])=>path===p.year||path.startsWith(p.year+'/')));
 validateFinanceSnapshot({schoolId,fiscalYear,documents:selected});
 const text=JSON.stringify({format:'SMSS-accounting-sandbox-v1',schoolId,fiscalYear,previewOnly:true,documents:[...selected]});
 if(text.length>2000000)throw Error('नमुना Backup को सीमा नाघ्यो।');
 return text;
}
export function previewFinanceRestore({schoolId,fiscalYear,backupText,targetDocuments}){
 if(typeof backupText!=='string'||backupText.length>2000000||!(targetDocuments instanceof Map))throw Error('नमुना Backup फाइल मिलेन।');
 const p=financeStoragePaths(schoolId,fiscalYear);
 if([...targetDocuments.keys()].some(path=>path===p.year||path.startsWith(p.year+'/')))throw Error('यस वर्षको अभिलेख पहिले नै छ। प्रतिस्थापन गर्न मिल्दैन।');
 const b=JSON.parse(backupText);
 if(b?.format!=='SMSS-accounting-sandbox-v1'||b.schoolId!==schoolId||b.fiscalYear!==fiscalYear||b.previewOnly!==true||!Array.isArray(b.documents)||b.documents.some(x=>!Array.isArray(x)||x.length!==2||typeof x[0]!=='string'))throw Error('Backup को विद्यालय वा आर्थिक वर्ष मिलेन।');
 const docs=new Map(b.documents);if(docs.size!==b.documents.length)throw Error('Backup मा अभिलेख दोहोरिएको छ।');
 const v=validateFinanceSnapshot({schoolId,fiscalYear,documents:docs});
 return {documentCount:v.documentCount,recordCount:v.records.length,summary:v.projection.summary,trialBalance:v.projection.trialBalance,previewOnly:true,executionAllowed:false,postingAuthorized:false};
}
