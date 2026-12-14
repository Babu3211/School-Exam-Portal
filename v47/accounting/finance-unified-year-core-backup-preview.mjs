// Unified synthetic year core: ledger, inventory and policy payroll.
// Explicitly excludes posting overlay and private approval receipts. Reject
// unknown supplied documents, do not silently turn a full year into a subset.
// No live backup/restore or authorization.
import {financeStoragePaths} from './finance-storage-plan.mjs';
import {validateBoundedLedgerBackup} from './finance-bounded-backup-preview.mjs';
import {validateInventoryBackup} from './finance-inventory-backup-preview.mjs';
import {validateCombinedPayrollBackup} from './finance-combined-payroll-backup-preview.mjs';
const fail=()=>{throw Error('Unified accounting year core backup mismatch');};
const maxDocs=74000,maxBytes=96000000,format='smss-unified-year-core-sandbox-backup-v1';
const exact=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===[...k].sort().join(',');
export function validateUnifiedYearCoreBackup({schoolId,fiscalYear,documents}){
 const scope={schoolId,fiscalYear},p=financeStoragePaths(schoolId,fiscalYear),inventoryRoot=p.year+'/auxiliary/inventory',payrollRoot=p.year+'/auxiliary/payroll';
 if(fiscalYear!=='2083/84'||!(documents instanceof Map)||documents.size>maxDocs)fail();
 const ledger=new Map(),inventory=new Map(),payroll=new Map();
 for(const [path,v] of documents){
  if(typeof path!=='string'||v?.schoolId!==schoolId||v.fiscalYear!==fiscalYear)fail();
  const target=path===inventoryRoot||path.startsWith(inventoryRoot+'/')?inventory:path===payrollRoot||path.startsWith(payrollRoot+'/')?payroll:path===p.year||[p.records,p.references,p.audit,p.year+'/subledgers'].some(r=>path.startsWith(r+'/'))?ledger:null;
  if(!target)fail();target.set(path,v);
 }
 const reviews={ledger:validateBoundedLedgerBackup({...scope,documents:ledger}),inventory:validateInventoryBackup({...scope,documents:inventory}),payroll:validateCombinedPayrollBackup({...scope,documents:payroll})};
 if(Object.values(reviews).reduce((n,r)=>n+r.documentCount,0)!==documents.size)fail();
 return {format:'smss-unified-year-core-backup-review-v1',documentCount:documents.size,reviews,allSuppliedCoreDocumentsReconciled:true,syntheticOnly:true,postingOverlayIncluded:false,privateReceiptsIncluded:false,schoolGrantsIncluded:false,fullProductionBackupVerified:false,actualRestoreVerified:false,executionAllowed:false,postingAuthorized:false,paymentAuthorized:false,remittanceAuthorized:false};
}
export function makeUnifiedYearCoreBackup(input){
 validateUnifiedYearCoreBackup(input);
 const {schoolId,fiscalYear,documents}=input;
 const s=JSON.stringify({format,schoolId,fiscalYear,syntheticOnly:true,documents:[...documents]});
 if(Buffer.byteLength(s)>maxBytes)fail();return s;
}
export function previewUnifiedYearCoreRestore({schoolId,fiscalYear,backupText,targetDocuments}){
 const p=financeStoragePaths(schoolId,fiscalYear);
 if(!(targetDocuments instanceof Map)||[...targetDocuments.keys()].some(k=>typeof k!=='string'||k===p.year||k.startsWith(p.year+'/'))||typeof backupText!=='string'||Buffer.byteLength(backupText)>maxBytes)fail();
 const b=JSON.parse(backupText);
 if(!exact(b,['format','schoolId','fiscalYear','syntheticOnly','documents'])||b.format!==format||b.schoolId!==schoolId||b.fiscalYear!==fiscalYear||b.syntheticOnly!==true||!Array.isArray(b.documents)||b.documents.length>maxDocs||b.documents.some(r=>!Array.isArray(r)||r.length!==2||typeof r[0]!=='string'))fail();
 const documents=new Map(b.documents);if(documents.size!==b.documents.length)fail();
 return validateUnifiedYearCoreBackup({schoolId,fiscalYear,documents});
}
