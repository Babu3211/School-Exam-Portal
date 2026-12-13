// Bounded document reads against the local demo emulator only.
// The whole-year sandbox and live Firestore rules remain unchanged.
import {financeStoragePaths} from './finance-storage-plan.mjs';
import {subledgerTarget} from './finance-bounded-subledger.mjs';
import {planBoundedOrdinary} from './finance-bounded-ordinary.mjs';
import {verifyFinanceEmulatorToken} from './finance-auth-transaction-emulator.mjs';
import {FINANCE_DEMO_PROJECT} from './finance-transaction-emulator.mjs';
export async function commitBoundedEmulator({db,schoolId,fiscalYear,actorUid,command}){
 if(process.env.GCLOUD_PROJECT!==FINANCE_DEMO_PROJECT||process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8081'||db?.projectId!==FINANCE_DEMO_PROJECT)throw Error('Local accounting emulator required');
 const p=financeStoragePaths(schoolId,fiscalYear);
 if(typeof actorUid!=='string'||! /^[A-Za-z0-9_-]{1,128}$/.test(actorUid)||typeof command?.recordId!=='string'||! /^[A-Za-z0-9_-]{1,128}$/.test(command.recordId))throw Error('Invalid identity or record');
 return db.runTransaction(async tx=>{
  const initial=[p.school,p.grants+'/'+actorUid,p.year,p.records+'/'+command.recordId];
  const snapshots=await tx.getAll(...initial.map(path=>db.doc(path)));
  const [school,grant,year,record]=snapshots.map(s=>s.data());
  let linked=null,linkedReads=0;
  if(year?.mode==='bounded-subledger-sandbox-v1'&&command.action!=='return'){
   const source=['create','edit'].includes(command.action)?command.source:record?.source;
   const target=subledgerTarget(source);
   if(target){linked=(await tx.get(db.doc(p.year+'/subledgers/'+target.key))).data()??null;linkedReads=1;}
  }
  const plan=planBoundedOrdinary({schoolId,fiscalYear,actorUid,school,grant,year,old:record??null,linked,command,serverTime:new Date().toISOString()});
  const audit=plan.changes.find(c=>c.path.startsWith(p.audit+'/'));
  const extra=[...new Set([plan.referencePath,plan.previousReferencePath,audit.path].filter(Boolean))];
  const checked=await tx.getAll(...extra.map(path=>db.doc(path)));
  const byPath=new Map(extra.map((path,i)=>[path,checked[i]]));
  if(plan.previousReferencePath){
   const old=byPath.get(plan.previousReferencePath)?.data();
   if(!old||old.schoolId!==schoolId||old.fiscalYear!==fiscalYear||old.recordId!==record.id||old.reference!==record.source.data.reference)throw Error('Reference ownership mismatch');
  }
  if(plan.previousReferencePath!==plan.referencePath&&byPath.get(plan.referencePath).exists)throw Error('Duplicate reference');
  if(byPath.get(audit.path).exists)throw Error('Audit collision');
  // All reads precede writes; the revision is serialized by the year document.
  for(const change of plan.changes){
   const ref=db.doc(change.path);
   if(change.op==='create')tx.create(ref,change.data);
   else if(change.op==='replace')tx.set(ref,change.data);
   else if(change.op==='delete-reference')tx.delete(ref);
   else throw Error('Unknown operation');
  }
  return {record:plan.record,summary:plan.summary,yearRevision:plan.year.revision,recordCount:plan.year.recordCount,documentReads:initial.length+extra.length+linkedReads,documentWrites:plan.changes.length,emulatorOnly:true,postingAuthorized:false};
 });
}
export async function commitVerifiedBoundedEmulator({auth,db,idToken,request}){
 const user=await verifyFinanceEmulatorToken({auth,db,idToken});
 if(!request||Object.keys(request).sort().join(',')!=='command,fiscalYear,schoolId'||!request.command||Object.keys(request.command).some(k=>!['action','recordId','expectedRevision','expectedYearRevision','source','reason'].includes(k)))throw Error('Invalid request');
 return commitBoundedEmulator({db,schoolId:request.schoolId,fiscalYear:request.fiscalYear,actorUid:user.uid,command:request.command});
}
