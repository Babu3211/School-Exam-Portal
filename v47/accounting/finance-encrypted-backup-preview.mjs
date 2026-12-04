// Local synthetic backup rehearsal only. No network, live export, restore
// writes, or key persistence. Existing full-projection sandbox validator
// bounded ledger core, inventory and payroll core validators remain authoritative.
// Bank/fund evidence, member/profile histories and private posting receipts
// are NOT supported by the payroll core envelope.
import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
import {makeFinanceBackup,previewFinanceRestore} from './finance-backup-preview.mjs';
import {makeBoundedLedgerBackup,previewBoundedLedgerRestore} from './finance-bounded-backup-preview.mjs';
import {makeInventoryBackup,previewInventoryRestore} from './finance-inventory-backup-preview.mjs';
import {makePayrollCoreBackup,previewPayrollCoreRestore} from './finance-payroll-core-backup-preview.mjs';
import {makeCombinedPayrollBackup,previewCombinedPayrollRestore} from './finance-combined-payroll-backup-preview.mjs';
import {makeUnifiedYearCoreBackup,previewUnifiedYearCoreRestore} from './finance-unified-year-core-backup-preview.mjs';
import {makeYearPostingBackup,previewYearPostingRestore} from './finance-year-posting-backup-preview.mjs';
import {financeStoragePaths} from './finance-storage-plan.mjs';
const sandboxFormat='smss-encrypted-sandbox-backup-v1',boundedFormat='smss-encrypted-bounded-ledger-core-v1',inventoryFormat='smss-encrypted-inventory-sandbox-v1',payrollFormat='smss-encrypted-payroll-core-v1',combinedPayrollFormat='smss-encrypted-combined-payroll-v1',unifiedYearFormat='smss-encrypted-unified-year-core-v1',yearPostingFormat='smss-encrypted-year-with-posting-v1';
const sandboxMax=2000000,boundedMax=16000000,payrollMax=32000000,combinedPayrollMax=64000000,unifiedYearMax=96000000,yearPostingMax=112000000;
const fail=()=>{throw Error('Encrypted finance backup verification failed');};
const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===[...k].sort().join(',');
const keyBytes=k=>{if(typeof k!=='string'||!/^[a-f0-9]{64}$/.test(k)||/^0+$/.test(k))fail();return Buffer.from(k,'hex');};
const decode=(x,max,n)=>{if(typeof x!=='string'||!x.length||x.length>Math.ceil(max/3)*4+4||!/^[A-Za-z0-9+/]+={0,2}$/.test(x))fail();const b=Buffer.from(x,'base64');if(b.toString('base64')!==x||n!==undefined&&b.length!==n)fail();return b;};
const aad=(format,schoolId,fiscalYear)=>Buffer.from(JSON.stringify([format,schoolId,fiscalYear,'synthetic-only','AES-256-GCM']));
function seal({schoolId,fiscalYear,documents,privateKey},format,max,make){
 financeStoragePaths(schoolId,fiscalYear);
 const key=keyBytes(privateKey);let plain;
 try{
  plain=Buffer.from(make({schoolId,fiscalYear,documents}),'utf8');if(plain.length>max)fail();
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(aad(format,schoolId,fiscalYear));
  const ciphertext=Buffer.concat([cipher.update(plain),cipher.final()]);
  return JSON.stringify({format,algorithm:'AES-256-GCM',iv:iv.toString('base64'),tag:cipher.getAuthTag().toString('base64'),ciphertext:ciphertext.toString('base64'),syntheticOnly:true});
 }finally{key.fill(0);plain?.fill(0);}
}
function preview({schoolId,fiscalYear,envelope,privateKey,targetDocuments},format,max,restore){
 financeStoragePaths(schoolId,fiscalYear);
 const key=keyBytes(privateKey);let plain,part,tail;
 try{
  if(typeof envelope!=='string'||envelope.length>Math.ceil(max/3)*4+1024)fail();
  const e=JSON.parse(envelope);
  if(!exact(e,['format','algorithm','iv','tag','ciphertext','syntheticOnly'])||e.format!==format||e.algorithm!=='AES-256-GCM'||e.syntheticOnly!==true)fail();
  const ciphertext=decode(e.ciphertext,max);if(ciphertext.length>max)fail();
  const decipher=createDecipheriv('aes-256-gcm',key,decode(e.iv,max,12));decipher.setAAD(aad(format,schoolId,fiscalYear));decipher.setAuthTag(decode(e.tag,max,16));
  part=decipher.update(ciphertext);tail=decipher.final();plain=Buffer.concat([part,tail]);
  const result=restore({schoolId,fiscalYear,backupText:plain.toString('utf8'),targetDocuments});
  return {...result,encryptedEnvelopeVerified:true,syntheticOnly:true,fullProductionBackupVerified:false,actualRestoreVerified:false,executionAllowed:false,postingAuthorized:false};
 }catch{fail();}finally{key.fill(0);plain?.fill(0);part?.fill(0);tail?.fill(0);}
}

export function sealFinanceSandboxBackup(input){return seal(input,sandboxFormat,sandboxMax,makeFinanceBackup);}
export function previewEncryptedFinanceSandboxRestore(input){return preview(input,sandboxFormat,sandboxMax,previewFinanceRestore);}
export function sealBoundedLedgerBackup(input){return seal(input,boundedFormat,boundedMax,makeBoundedLedgerBackup);}
export function previewEncryptedBoundedLedgerRestore(input){return preview(input,boundedFormat,boundedMax,previewBoundedLedgerRestore);}

export function sealInventoryBackup(input){return seal(input,inventoryFormat,boundedMax,makeInventoryBackup);}
export function previewEncryptedInventoryRestore(input){return preview(input,inventoryFormat,boundedMax,previewInventoryRestore);}

export function sealPayrollCoreBackup(input){return seal(input,payrollFormat,payrollMax,makePayrollCoreBackup);}
export function previewEncryptedPayrollCoreRestore(input){return preview(input,payrollFormat,payrollMax,previewPayrollCoreRestore);}

export function sealCombinedPayrollBackup(input){return seal(input,combinedPayrollFormat,combinedPayrollMax,makeCombinedPayrollBackup);}
export function previewEncryptedCombinedPayrollRestore(input){return preview(input,combinedPayrollFormat,combinedPayrollMax,previewCombinedPayrollRestore);}

export function sealUnifiedYearCoreBackup(input){return seal(input,unifiedYearFormat,unifiedYearMax,makeUnifiedYearCoreBackup);}
export function previewEncryptedUnifiedYearCoreRestore(input){return preview(input,unifiedYearFormat,unifiedYearMax,previewUnifiedYearCoreRestore);}

export function sealYearPostingBackup(input){return seal(input,yearPostingFormat,yearPostingMax,scope=>makeYearPostingBackup({...scope,mapping:input.mapping}));}
export function previewEncryptedYearPostingRestore(input){return preview(input,yearPostingFormat,yearPostingMax,previewYearPostingRestore);}

import {makeIntakeLedgerBackup,previewIntakeLedgerRestore} from './finance-intake-backup-preview.mjs';
export function sealIntakeLedgerBackup(input){return seal(input,'smss-encrypted-intake-ledger-v1',32000000,makeIntakeLedgerBackup);}
export function previewEncryptedIntakeLedgerRestore(input){return preview(input,'smss-encrypted-intake-ledger-v1',32000000,previewIntakeLedgerRestore);}

import {makeSalaryIntakeBackup,previewSalaryIntakeRestore} from './finance-salary-intake-backup-preview.mjs';
export function sealSalaryIntakeBackup(input){return seal(input,'smss-encrypted-salary-intake-v1',32000000,makeSalaryIntakeBackup);}
export function previewEncryptedSalaryIntakeRestore(input){return preview(input,'smss-encrypted-salary-intake-v1',32000000,previewSalaryIntakeRestore);}

import {makeActivatedSalaryEvidenceRehearsal,previewActivatedSalaryEvidenceRecovery} from './finance-private-production-salary-evidence-backup.mjs';
export function sealActivatedSalaryEvidenceRehearsal(input){return seal(input,'smss-encrypted-activated-salary-evidence-synthetic-v1',32000000,makeActivatedSalaryEvidenceRehearsal);}
export function previewEncryptedActivatedSalaryEvidenceRecovery(input){return preview(input,'smss-encrypted-activated-salary-evidence-synthetic-v1',32000000,previewActivatedSalaryEvidenceRecovery);}
