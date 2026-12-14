// Bounded ordered server reads; no caching, retry or writes.
export async function boundedReadBatch(items,width,load,check){
 if(!Array.isArray(items)||!Number.isSafeInteger(width)||width<1||width>8||typeof load!=='function'||typeof check!=='function')throw TypeError('Invalid read batch');
 const result=[];
 for(let offset=0;offset<items.length;offset+=width){
  check();
  const batch=await Promise.allSettled(items.slice(offset,offset+width).map(async item=>{check();return load(item)}));
  check();
  const failed=batch.find(item=>item.status==='rejected');
  if(failed)throw failed.reason;
  result.push(...batch.map(item=>item.value));
 }
 return result;
}
