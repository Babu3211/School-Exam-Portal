// Combined synthetic policy payroll backup. Exact accounting of every
// supplied document and every config revision. No filtering of unknown
// collections. The ordinary ledger, posting overlay and school grants are
// outside this payroll subtree; real recovery is not authorized.
import {financeStoragePaths} from './finance-storage-plan.mjs';
import {validatePayrollCoreBackup} from './finance-payroll-core-backup-preview.mjs';
import {validateSalaryProfileBackup} from './finance-salary-profile-backup-preview.mjs';
import {validateBankDirectoryBackup} from './finance-bank-directory-backup-preview.mjs';
import {validatePayrollEvidenceBackup} from './finance-payroll-evidence-backup-preview.mjs';
import {validateFundIdentifierBackup} from './finance-fund-id-backup-preview.mjs';
const fail=()=>{throw Error('Combined payroll backup reconciliation failed');};
const groups={
 core:['records','audit','slots','registers'],
 profiles:['profile_reviews','profile_audit'],
 bank:['bank_reviews','bank_audit'],
 evidence:['bank_evidence','bank_evidence_audit','bank_evidence_refs','fund_evidence','fund_evidence_audit','fund_evidence_refs'],
 members:['fund_identifiers','fund_identifier_audit','fund_identifier_refs']
};
export const PAYROLL_BACKUP_COLLECTIONS=Object.freeze(Object.values(groups).flat());
const maxDocs=50000,maxBytes=64000000,format='smss-combined-payroll-sandbox-backup-v1';
const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===[...k].sort().join(',');
export function validateCombinedPayrollBackup({schoolId,fiscalYear,documents}){
 const scope={schoolId,fiscalYear},root=financeStoragePaths(schoolId,fiscalYear).year+'/auxiliary/payroll';
 if(fiscalYear!=='2083/84'||!(documents instanceof Map)||documents.size>maxDocs)fail();
 const config=documents.get(root);
 if(config?.schoolId!==schoolId||config.fiscalYear!==fiscalYear||config.module!=='payroll'||config.mode!=='auxiliary-sandbox-v1'||config.payrollPolicy!=='nepal-2083-v1'||!Number.isSafeInteger(config.revision)||config.revision<0)fail();
 const subsets=Object.fromEntries(Object.keys(groups).map(k=>[k,new Map()]));
 let coreAudits=0;const registers=[];
 for(const [path,value] of documents){
  if(path===root)continue;
  if(typeof path!=='string'||!path.startsWith(root+'/')||value?.schoolId!==schoolId||value.fiscalYear!==fiscalYear)fail();
  const [collection,key,...rest]=path.slice(root.length+1).split('/');
  const group=Object.keys(groups).find(g=>groups[g].includes(collection));
  if(!group||!key||rest.length)fail();
  subsets[group].set(path,value);
  if(collection==='audit')coreAudits++;
  if(collection==='registers')registers.push(value);
 }
 // Core validation needs only its own audit revision. Never mutate original
 // config or pretend that this derived subset is a complete backup.
 subsets.core.set(root,{...config,revision:coreAudits});
 const reviews={
  core:validatePayrollCoreBackup({...scope,documents:subsets.core}),
  profiles:validateSalaryProfileBackup({...scope,config,documents:subsets.profiles}),
  bank:validateBankDirectoryBackup({...scope,config,documents:subsets.bank}),
  evidence:validatePayrollEvidenceBackup({...scope,config,registers,documents:subsets.evidence}),
  members:validateFundIdentifierBackup({...scope,config,documents:subsets.members})
 };
 const auditCount=Object.values(reviews).reduce((n,r)=>n+r.auditCount,0);
 const documentCount=Object.values(reviews).reduce((n,r)=>n+r.documentCount,0);
 if(auditCount!==config.revision||documentCount!==documents.size)fail();
 return {format:'smss-combined-payroll-backup-review-v1',documentCount,auditCount,revision:config.revision,reviews,allSuppliedDocumentsReconciled:true,syntheticOnly:true,postingOverlayIncluded:false,externalEvidenceVerified:false,fullProductionBackupVerified:false,actualRestoreVerified:false,executionAllowed:false,postingAuthorized:false,paymentAuthorized:false,remittanceAuthorized:false};
}
export function makeCombinedPayrollBackup(input){
 validateCombinedPayrollBackup(input);
 const {schoolId,fiscalYear,documents}=input;
 const serialized=JSON.stringify({format,schoolId,fiscalYear,syntheticOnly:true,documents:[...documents]});
 if(Buffer.byteLength(serialized)>maxBytes)fail();return serialized;
}
export function previewCombinedPayrollRestore({schoolId,fiscalYear,backupText,targetDocuments}){
 const root=financeStoragePaths(schoolId,fiscalYear).year+'/auxiliary/payroll';
 if(!(targetDocuments instanceof Map)||[...targetDocuments.keys()].some(k=>typeof k!=='string'||k===root||k.startsWith(root+'/'))||typeof backupText!=='string'||Buffer.byteLength(backupText)>maxBytes)fail();
 const b=JSON.parse(backupText);
 if(!exact(b,['format','schoolId','fiscalYear','syntheticOnly','documents'])||b.format!==format||b.schoolId!==schoolId||b.fiscalYear!==fiscalYear||b.syntheticOnly!==true||!Array.isArray(b.documents)||b.documents.length>maxDocs||b.documents.some(x=>!Array.isArray(x)||x.length!==2||typeof x[0]!=='string'))fail();
 const documents=new Map(b.documents);if(documents.size!==b.documents.length)fail();
 return validateCombinedPayrollBackup({schoolId,fiscalYear,documents});
}
