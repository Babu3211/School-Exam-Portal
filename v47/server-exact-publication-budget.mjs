// Trusted server-only, single invocation operation budget. A conservative
// document-operation cap is NOT a measurement of billable Spark quota.
// No credentials, direct writes, automatic retry or fallback to V46.
export function createExactPublicationBudget({firestore,schoolId,remainingReadBudget,remainingWriteBudget}){
 if(firestore?.projectId!=='smss-exam-portal-v47'||typeof schoolId!=='string'||!/^\d{5,20}$/.test(schoolId)||
 !Number.isSafeInteger(remainingReadBudget)||remainingReadBudget<1||remainingReadBudget>35000||
 !Number.isSafeInteger(remainingWriteBudget)||remainingWriteBudget<1||remainingWriteBudget>14000)throw Error('Exact V47 operation budget required');
 let reads=0,writes=0,stopped=false;
 const root='schools/'+schoolId,rawRefs=new WeakMap();
 const reject=message=>{stopped=true;throw Error(message)};
 const assertRemaining=({read=0,write=0}={})=>{
  if(!Number.isSafeInteger(read)||read<0||!Number.isSafeInteger(write)||write<0)reject('Invalid publication operation reservation');
  if(stopped||reads+read>remainingReadBudget||writes+write>remainingWriteBudget)reject('Publication operation budget exhausted; inspect before retry');
 };
 const scope=path=>{
  if(typeof path!=='string'||!(path===root||path.startsWith(root+'/'))||path.split('/').some(x=>!x||x==='.'||x==='..'))reject('Foreign publication path');
  return path;
 };
 const segment=id=>{if(typeof id!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(id))reject('Invalid publication path segment');return id};
 const get=async(raw,limit,read)=>{
  assertRemaining({read:limit});reads+=limit;
  try{
   const result=await read(raw);
   if(Array.isArray(result?.docs)){
    if(result.docs.length>limit)reject('Query exceeded publication budget');
    reads-=limit-Math.max(1,result.docs.length);
   }
   return result;
  }catch(error){stopped=true;throw error}
 };
 const wrap=(raw,path,kind,limit)=>{
  const ref={path};
  if(kind==='doc'){
   ref.get=()=>get(raw,1,x=>x.get());
   ref.collection=id=>collection(path+'/'+segment(id));
  }else{
   if(kind==='collection')ref.doc=id=>doc(path+'/'+segment(id));
   ref.where=(field,op,value)=>{
    if(field!=='class'||op!=='=='||typeof value!=='string'||! /^(?:[1-9]|10)$/.test(value))reject('Unbounded publication query');
    return wrap(raw.where(field,op,value),path,'query',null);
   };
   ref.orderBy=field=>{if(field!=='__name__')reject('Unsupported publication query order');return wrap(raw.orderBy(field),path,'query',limit)};
   ref.limit=n=>{if(!Number.isSafeInteger(n)||n<1||n>1501)reject('Unbounded publication query');return wrap(raw.limit(n),path,'query',n)};
   ref.get=()=>{if(!limit)reject('Unbounded publication query');return get(raw,limit,x=>x.get())};
  }
  rawRefs.set(ref,{raw,kind,limit,path});return Object.freeze(ref);
 };
 const doc=path=>wrap(firestore.doc(scope(path)),path,'doc',1);
 const collection=path=>wrap(firestore.collection(scope(path)),path,'collection',null);
 const unwrap=ref=>{const info=rawRefs.get(ref);if(!info)reject('Foreign publication reference');return info};
 const runTransaction=async(handler,options)=>{
  assertRemaining();
  const readOnly=options?.readOnly===true;
  if(options&&Object.keys(options).some(k=>k!=='readOnly'))reject('Unexpected transaction options');
  try{return await firestore.runTransaction(async tx=>{
   let began=false;
   const guarded={
    get:ref=>{const x=unwrap(ref);if(began||!x.limit)reject('Invalid publication transaction read');return get(x.raw,x.limit,raw=>tx.get(raw))},
    set:(ref,value)=>{
     const x=unwrap(ref);if(readOnly||x.kind!=='doc'||!/^\/(?:marks_staging\/[A-Za-z0-9_-]+(?:\/batches\/b\d{4})?|official_marks_publications\/[A-Za-z0-9_-]+|official_marks_pointers\/[A-Za-z0-9_-]+|official_marks_audit\/[A-Za-z0-9_-]+|official_read_views\/[A-Za-z0-9_-]+)$/.test(x.path.slice(root.length)))reject('Unauthorized publication write path');
     assertRemaining({write:1});writes++;began=true;tx.set(x.raw,value);return guarded;
    }
   };
   return handler(guarded);
  },readOnly?{readOnly:true}:{maxAttempts:1})}catch(error){stopped=true;throw error}
 };
 return Object.freeze({firestore:Object.freeze({projectId:firestore.projectId,doc,collection,runTransaction}),assertRemaining,usage:()=>Object.freeze({reads,writes,stopped,billableQuotaVerified:false})});
}
