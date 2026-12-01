// Local synthetic backup rehearsal only. No network, live export, restore
// writes, or key persistence. Existing full-projection sandbox validator
// is authoritative; bounded/payroll subcollections are NOT supported here.
import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
import {makeFinanceBackup,previewFinanceRestore} from './finance-backup-preview.mjs';
import {financeStoragePaths} from './finance-storage-plan.mjs';
const format='smss-encrypted-sandbox-backup-v1';
const max=2000000;
const fail=()=>{throw Error('Encrypted finance backup verification failed');};
const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===[...k].sort().join(',');
const keyBytes=k=>{if(typeof k!=='string'||!/^[a-f0-9]{64}$/.test(k)||/^0+$/.test(k))fail();return Buffer.from(k,'hex');};
const decode=(x,n)=>{if(typeof x!=='string'||!x.length||x.length>Math.ceil(max/3)*4+4||!/^[A-Za-z0-9+/]+={0,2}$/.test(x))fail();const b=Buffer.from(x,'base64');if(b.toString('base64')!==x||n!==undefined&&b.length!==n)fail();return b;};
const aad=(schoolId,fiscalYear)=>Buffer.from(JSON.stringify([format,schoolId,fiscalYear,'synthetic-only','AES-256-GCM']));
export function sealFinanceSandboxBackup({schoolId,fiscalYear,documents,privateKey}){
 financeStoragePaths(schoolId,fiscalYear);
 const key=keyBytes(privateKey);let plain;
 try{
  plain=Buffer.from(makeFinanceBackup({schoolId,fiscalYear,documents}),'utf8');if(plain.length>max)fail();
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(aad(schoolId,fiscalYear));
  const ciphertext=Buffer.concat([cipher.update(plain),cipher.final()]);
  return JSON.stringify({format,algorithm:'AES-256-GCM',iv:iv.toString('base64'),tag:cipher.getAuthTag().toString('base64'),ciphertext:ciphertext.toString('base64'),syntheticOnly:true});
 }finally{key.fill(0);plain?.fill(0);}
}
export function previewEncryptedFinanceSandboxRestore({schoolId,fiscalYear,envelope,privateKey,targetDocuments}){
 financeStoragePaths(schoolId,fiscalYear);
 const key=keyBytes(privateKey);let plain,part,tail;
 try{
  if(typeof envelope!=='string'||envelope.length>Math.ceil(max/3)*4+1024)fail();
  const e=JSON.parse(envelope);
  if(!exact(e,['format','algorithm','iv','tag','ciphertext','syntheticOnly'])||e.format!==format||e.algorithm!=='AES-256-GCM'||e.syntheticOnly!==true)fail();
  const ciphertext=decode(e.ciphertext);if(ciphertext.length>max)fail();
  const decipher=createDecipheriv('aes-256-gcm',key,decode(e.iv,12));decipher.setAAD(aad(schoolId,fiscalYear));decipher.setAuthTag(decode(e.tag,16));
  part=decipher.update(ciphertext);tail=decipher.final();plain=Buffer.concat([part,tail]);
  const result=previewFinanceRestore({schoolId,fiscalYear,backupText:plain.toString('utf8'),targetDocuments});
  return {...result,encryptedEnvelopeVerified:true,syntheticOnly:true,fullProductionBackupVerified:false,actualRestoreVerified:false,executionAllowed:false,postingAuthorized:false};
 }catch{fail();}finally{key.fill(0);plain?.fill(0);part?.fill(0);tail?.fill(0);}
}
