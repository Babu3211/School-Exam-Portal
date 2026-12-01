import assert from 'node:assert/strict';
import {financeStoragePaths} from './finance-storage-plan.mjs';
import {previewInventory} from './inventory-preview.mjs';
import {randomBytes} from 'node:crypto';
import {sealInventoryBackup,previewEncryptedInventoryRestore,previewEncryptedBoundedLedgerRestore} from './finance-encrypted-backup-preview.mjs';
import {validateInventoryBackup,makeInventoryBackup,previewInventoryRestore} from './finance-inventory-backup-preview.mjs';
const scope={schoolId:'000000096',fiscalYear:'2083/84'},root=financeStoragePaths(scope.schoolId,scope.fiscalYear).year+'/auxiliary/inventory';
const item={schoolId:scope.schoolId,id:'desk',name:'नमुना डेस्क',unit:'वटा',type:'durable',active:true},person={schoolId:scope.schoolId,id:'room',name:'नमुना कोठा',active:true};
const config={...scope,module:'inventory',mode:'auxiliary-sandbox-v1',asOf:'2083-04-30',items:[item],custodians:[person],revision:0};
const documents=new Map([[root,config]]),events=[];
function record(s,actions=['create','submit','approve']){
 let prior=null;
 for(const action of actions){
  const revision=(prior?.revision??0)+1,actorUid=['return','approve'].includes(action)?'head':'maker';
  const next={...scope,module:'inventory',id:s.id,createdBy:'maker',source:s,status:{create:'draft',edit:'draft',submit:'submitted',return:'returned',approve:'approved'}[action],revision,postingAuthorized:false,paymentAuthorized:false,previewOnly:true};
  documents.set(root+'/audit/'+s.id+'-r'+revision,{...scope,module:'inventory',recordId:s.id,revision,action,actorUid,at:'2026-12-01T00:00:00.000Z',reason:action==='return'?'Synthetic correction':'',before:prior,after:next});prior=next;config.revision++;
 }
 documents.set(root+'/records/'+s.id,prior);if(prior.status==='approved')events.push(s);
}
const s=(id,kind,date,quantity,extra={})=>({...scope,id,kind,date,quantity,itemId:'desk',reference:id,description:'Synthetic',...extra});
record(s('purchase','purchase','2083-04-01',10,{purchasePaisa:500000}));
record(s('issue','issue','2083-04-02',4,{custodianId:'room'}));
record(s('return','return','2083-04-03',1,{custodianId:'room'}));
record(s('pending','dispose','2083-04-04',1,{approvalReference:'Synthetic approval'}),['create','submit','return']);
const {entries,...register}=previewInventory({...scope,items:[item],custodians:[person],asOf:config.asOf,events}).register[0];
documents.set(root+'/registers/desk',{...scope,itemId:'desk',events,register,previewOnly:true,postingAuthorized:false});
const args={...scope,documents},original=structuredClone(documents);
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++},no=f=>{assert.throws(f);n++};
const r=validateInventoryBackup(args);
eq(r.documentCount,18);eq(r.recordCount,4);eq(r.approvedCount,3);eq(r.auditCount,12);eq(r.registerCount,1);eq(register.warehouseQty,7);eq(register.assignedQty,3);eq(r.registersReconciled,true);eq(r.actualRestoreVerified,false);eq(r.actorIdentityVerified,false);eq(r.executionAllowed,false);eq(documents,original);
const corrupt=fn=>{const d=structuredClone(documents);fn(d);return {...scope,documents:d};};
no(()=>validateInventoryBackup(corrupt(d=>d.delete(root+'/audit/purchase-r2'))));
no(()=>validateInventoryBackup(corrupt(d=>d.get(root+'/audit/purchase-r3').actorUid='maker')));
no(()=>validateInventoryBackup(corrupt(d=>d.get(root+'/audit/purchase-r3').before=null)));
no(()=>validateInventoryBackup(corrupt(d=>d.get(root+'/records/issue').revision=2)));
no(()=>validateInventoryBackup(corrupt(d=>d.get(root).revision++)));
no(()=>validateInventoryBackup(corrupt(d=>d.delete(root+'/registers/desk'))));
no(()=>validateInventoryBackup(corrupt(d=>d.get(root+'/registers/desk').register.warehouseQty++)));
no(()=>validateInventoryBackup(corrupt(d=>d.get(root+'/registers/desk').events.pop())));
no(()=>validateInventoryBackup(corrupt(d=>d.get(root+'/registers/desk').events.reverse())));
no(()=>validateInventoryBackup(corrupt(d=>d.set(root+'/extra/hidden',{...scope}))));
no(()=>validateInventoryBackup(corrupt(d=>d.get(root+'/records/pending').schoolId='111111111')));
no(()=>validateInventoryBackup({...args,schoolId:'111111111'}));
console.log('PASS '+n+' synthetic inventory backup audit, stock reconstruction, pending exclusion and scope assertions');

const targetDocuments=new Map([['schools/111111111/accounting_years/2083-84/auxiliary/inventory',{marker:'untouched'}]]),targetBefore=structuredClone(targetDocuments);
const backupText=makeInventoryBackup(args),restoreArgs={...scope,backupText,targetDocuments};
eq(previewInventoryRestore(restoreArgs),r);
no(()=>previewInventoryRestore({...restoreArgs,targetDocuments:documents}));
no(()=>previewInventoryRestore({...restoreArgs,targetDocuments:new Map([[root+'/records/purchase',{}]])}));
no(()=>previewInventoryRestore({...restoreArgs,schoolId:'111111111'}));
no(()=>previewInventoryRestore({...restoreArgs,backupText:JSON.stringify({...JSON.parse(backupText),documents:[...JSON.parse(backupText).documents,JSON.parse(backupText).documents[0]]})}));
const privateKey=randomBytes(32).toString('hex'),envelope=sealInventoryBackup({...args,privateKey}),second=sealInventoryBackup({...args,privateKey}),encryptedArgs={...scope,envelope,privateKey,targetDocuments};
const verified=previewEncryptedInventoryRestore(encryptedArgs);
eq(verified.registersReconciled,true);eq(verified.documentCount,18);eq(verified.encryptedEnvelopeVerified,true);eq(verified.actualRestoreVerified,false);eq(verified.fullProductionBackupVerified,false);eq(envelope.includes(scope.schoolId),false);eq(envelope.includes('नमुना डेस्क'),false);eq(envelope.includes(privateKey),false);eq(JSON.parse(envelope).iv===JSON.parse(second).iv,false);
eq(previewEncryptedInventoryRestore({...encryptedArgs,envelope:second}),verified);
no(()=>previewEncryptedInventoryRestore({...encryptedArgs,privateKey:randomBytes(32).toString('hex')}));
no(()=>previewEncryptedInventoryRestore({...encryptedArgs,schoolId:'111111111'}));
no(()=>previewEncryptedInventoryRestore({...encryptedArgs,fiscalYear:'2084/85'}));
no(()=>previewEncryptedInventoryRestore({...encryptedArgs,targetDocuments:documents}));
no(()=>previewEncryptedBoundedLedgerRestore(encryptedArgs));
for(const field of ['iv','tag','ciphertext']){const e=JSON.parse(envelope),b=Buffer.from(e[field],'base64');b[0]^=1;e[field]=b.toString('base64');no(()=>previewEncryptedInventoryRestore({...encryptedArgs,envelope:JSON.stringify(e)}));}
no(()=>sealInventoryBackup({...corrupt(d=>d.get(root+'/registers/desk').register.warehouseQty++),privateKey}));
eq(targetDocuments,targetBefore);eq(documents,original);
console.log('PASS '+n+' synthetic inventory backup, encrypted domain and no-overwrite assertions (cumulative)');
