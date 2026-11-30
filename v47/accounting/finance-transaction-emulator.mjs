// Emulator-only Admin SDK adapter. Not an HTTP endpoint or production executor.
// Trusted test harness supplies actor UID; production token verification is not implemented.
import {financeStoragePaths,planFinanceReview} from './finance-storage-plan.mjs';
export const FINANCE_DEMO_PROJECT='demo-smss-v47-accounting';
function requireDemo(db){
 if(process.env.GCLOUD_PROJECT!==FINANCE_DEMO_PROJECT||process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8081'||db?.projectId!==FINANCE_DEMO_PROJECT)throw Error('Local accounting emulator required');
}
export async function commitFinanceEmulator({db,schoolId,fiscalYear,actorUid,command}){
 requireDemo(db);
 const p=financeStoragePaths(schoolId,fiscalYear);
 if(typeof actorUid!=='string'||! /^[A-Za-z0-9_-]{1,128}$/.test(actorUid))throw Error('प्रयोगकर्ता मिलेन।');
 return db.runTransaction(async tx=>{
  const schoolRef=db.doc(p.school),grantRef=db.doc(p.grants+'/'+actorUid),yearRef=db.doc(p.year);
  const [school,grant,year]=await tx.getAll(schoolRef,grantRef,yearRef);
  if(!school.exists||!grant.exists||!year.exists)throw Error('विद्यालय वा अनुमति उपलब्ध छैन।');
  const recordsSnapshot=await tx.get(db.collection(p.records).limit(201));
  const refSnapshot=await tx.get(db.collection(p.references).limit(201));
  if(recordsSnapshot.size>200||refSnapshot.size!==recordsSnapshot.size)throw Error('परीक्षण अभिलेख सीमा वा प्रमाण सूची मिलेन।');
  const records=recordsSnapshot.docs.map(d=>{const r=d.data();if(d.id!==r.id)throw Error('Record ID mismatch');return r;});
  const refs=new Map(refSnapshot.docs.map(d=>[d.id,d.data()]));
  for(const r of records){
   const reference=r.source?.data?.reference;
   if(typeof reference!=='string')throw Error('Reference missing');
   const ref=refs.get('ref-'+encodeURIComponent(reference));
   if(!ref||ref.schoolId!==schoolId||ref.fiscalYear!==fiscalYear||ref.recordId!==r.id||ref.reference!==reference)throw Error('Reference index mismatch');
  }
  const plan=planFinanceReview({schoolId,fiscalYear,actorUid,school:school.data(),grant:grant.data(),year:year.data(),records,command,serverTime:new Date().toISOString()});
  const targets=plan.changes.map(c=>db.doc(c.path));
  const before=await tx.getAll(...targets);
  for(let i=0;i<plan.changes.length;i++){
   const c=plan.changes[i],s=before[i],old=s.data();
   if(c.op==='create'){if(s.exists)throw Error('अभिलेख पहिले नै छ।');}
   else if(c.op==='replace'||c.op==='update-year'){if(!s.exists||old.revision!==c.expectedRevision)throw Error('अभिलेख फेरिएको छ।');}
   else if(c.op==='delete-reference'){if(!s.exists||old.recordId!==c.expectedRecordId)throw Error('प्रमाण नम्बर मिलेन।');}
   else throw Error('Unknown operation');
  }
  // All reads and preconditions precede writes. Firestore retries conflicts.
  for(let i=0;i<plan.changes.length;i++){
   const c=plan.changes[i],ref=targets[i];
   if(c.op==='create')tx.create(ref,c.data);
   else if(c.op==='replace')tx.set(ref,c.data);
   else if(c.op==='update-year')tx.update(ref,c.data);
   else tx.delete(ref);
  }
  return {record:plan.record,approvedProjection:plan.approvedProjection,emulatorOnly:true,previewOnly:true,postingAuthorized:false};
 });
}
