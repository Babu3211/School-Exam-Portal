import {financeStoragePaths,planFinanceReview} from './finance-storage-plan.mjs';
// In-memory simulation of atomic persistence only. No Firebase SDK, no browser
// storage, no production records, no execution of externally supplied write plans.
export function simulateFinanceCommit({documents,schoolId,fiscalYear,actorUid,command,serverTime}){
 if(!(documents instanceof Map))throw Error('परीक्षण भण्डार आवश्यक छ।');
 const paths=financeStoragePaths(schoolId,fiscalYear);
 if(typeof actorUid!=='string'||! /^[A-Za-z0-9_-]{1,128}$/.test(actorUid))throw Error('प्रयोगकर्ता मिलेन।');
 const read=path=>documents.get(path);
 const year=read(paths.year),school=read(paths.school),grant=read(paths.grants+'/'+actorUid);
 const prefix=paths.records+'/';
 const records=[...documents].filter(([path])=>path.startsWith(prefix)&&!path.slice(prefix.length).includes('/')).map(([path,value])=>{
  if(path!==prefix+value?.id)throw Error('अभिलेखको ID मिलेन।');
  return value;
 });
 // Check existing reference index completeness and exact ownership before any mutation.
 const referencePath=record=>paths.references+'/ref-'+encodeURIComponent(record.source.data.reference);
 const indexed=[...documents].filter(([path])=>path.startsWith(paths.references+'/'));
 if(indexed.length!==records.length)throw Error('प्रमाण नम्बरको सूची मिलेन।');
 for(const r of records){
  const ref=read(referencePath(r));
  if(!ref||ref.schoolId!==schoolId||ref.fiscalYear!==fiscalYear||ref.recordId!==r.id||ref.reference!==r.source.data.reference)throw Error('प्रमाण नम्बरको सूची मिलेन।');
 }
 const plan=planFinanceReview({schoolId,fiscalYear,actorUid,school,grant,year,records,command,serverTime});
 const next=new Map(documents);
 // Every precondition must succeed; never mutate the original map.
 for(const change of plan.changes){
  const old=read(change.path);
  if(change.op==='create'){
   if(documents.has(change.path))throw Error('अभिलेख पहिले नै छ।');
   next.set(change.path,change.data);
  }else if(change.op==='replace'){
   if(old?.revision!==change.expectedRevision)throw Error('कारोबार फेरिएको छ।');
   next.set(change.path,change.data);
  }else if(change.op==='delete-reference'){
   if(old?.recordId!==change.expectedRecordId)throw Error('प्रमाण नम्बरको स्वामित्व मिलेन।');
   next.delete(change.path);
  }else if(change.op==='update-year'){
   if(old?.revision!==change.expectedRevision)throw Error('आर्थिक वर्षको अभिलेख फेरिएको छ।');
   next.set(change.path,{...old,...change.data});
  }else throw Error('अज्ञात परीक्षण कार्य।');
 }
 return {documents:next,record:plan.record,approvedProjection:plan.approvedProjection,previewOnly:true,postingAuthorized:false,executionAllowed:false};
}
