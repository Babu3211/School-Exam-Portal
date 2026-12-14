// Synthetic year WITH posting rehearsal, not a production backup.
// Preserve the exact mapping and all supplied year documents. The private
// posting validator replays the overlay and verifies linked receipts but
// cannot independently authenticate original approval MACs or infer missing
// ordinary receipts. School grants, users and external evidence are excluded.
import {financeStoragePaths} from './finance-storage-plan.mjs';
import {validatePrivatePostingBackup} from './finance-private-posting-backup-preview.mjs';
const fail=()=>{throw Error('Accounting year posting backup mismatch');};
const maxDocs=86000,maxBytes=112000000,format='smss-year-with-posting-sandbox-backup-v1';
const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===[...k].sort().join(',');
export function validateYearPostingBackup({schoolId,fiscalYear,documents,mapping}){
 const scope={schoolId,fiscalYear},p=financeStoragePaths(schoolId,fiscalYear);
 if(fiscalYear!=='2083/84'||!(documents instanceof Map)||documents.size>maxDocs)fail();
 const coreDocuments=new Map(),privateDocuments=new Map();
 for(const [path,v] of documents){
  if(typeof path!=='string'||v?.schoolId!==schoolId||v.fiscalYear!==fiscalYear)fail();
  const privatePath=path===p.year+'/payroll_posting_rehearsal/state'||[p.year+'/payroll_posting_receipts',p.year+'/private_operator_receipts'].some(r=>path.startsWith(r+'/'));
  (privatePath?privateDocuments:coreDocuments).set(path,v);
 }
 const result=validatePrivatePostingBackup({...scope,coreDocuments,documents:privateDocuments,mapping});
 if(result.coreDocumentCount+result.documentCount!==documents.size)fail();
 return {format:'smss-year-with-posting-backup-review-v1',documentCount:documents.size,coreDocumentCount:result.coreDocumentCount,privateDocumentCount:result.documentCount,ordinaryReceiptCount:result.ordinaryReceiptCount,payrollReceiptCount:result.payrollReceiptCount,totals:result.totals,overlayReplayed:result.overlayReplayed,allSuppliedYearDocumentsReconciled:true,syntheticOnly:true,schoolGrantsIncluded:false,approvalMacVerified:false,ordinaryReceiptCompletenessVerified:false,officialMappingVerified:false,fullProductionBackupVerified:false,actualRestoreVerified:false,executionAllowed:false,postingAuthorized:false,paymentAuthorized:false,remittanceAuthorized:false};
}
export function makeYearPostingBackup(input){
 validateYearPostingBackup(input);
 const {schoolId,fiscalYear,documents,mapping}=input;
 const s=JSON.stringify({format,schoolId,fiscalYear,syntheticOnly:true,mapping,documents:[...documents]});
 if(Buffer.byteLength(s)>maxBytes)fail();return s;
}
export function previewYearPostingRestore({schoolId,fiscalYear,backupText,targetDocuments}){
 const p=financeStoragePaths(schoolId,fiscalYear);
 if(!(targetDocuments instanceof Map)||[...targetDocuments.keys()].some(k=>typeof k!=='string'||k===p.year||k.startsWith(p.year+'/'))||typeof backupText!=='string'||Buffer.byteLength(backupText)>maxBytes)fail();
 const b=JSON.parse(backupText);
 if(!exact(b,['format','schoolId','fiscalYear','syntheticOnly','documents','mapping'])||b.format!==format||b.schoolId!==schoolId||b.fiscalYear!==fiscalYear||b.syntheticOnly!==true||!Array.isArray(b.documents)||b.documents.length>maxDocs||b.documents.some(r=>!Array.isArray(r)||r.length!==2||typeof r[0]!=='string'))fail();
 const documents=new Map(b.documents);if(documents.size!==b.documents.length)fail();
 return validateYearPostingBackup({schoolId,fiscalYear,documents,mapping:b.mapping});
}
