// Bounded, serial Firestore REST reads: never retry an exhausted quota.
import {safeGoogleReadFailure} from './google-read-failure.mjs';
const root='projects/smss-exam-portal-v47/databases/(default)/documents';
const school=root+'/schools/300160003';
const fields={school:['id','active'],profile:['schoolId'],members:['uid','schoolId','role','active'],roots:['active']};
export async function readLoginInventory({token,fetcher=fetch}){
 let requests=0,stage='registry';
 const fail=(category,extra={})=>Object.assign(new Error('Login audit stopped'),{audit:{stage,requests,category,...extra}});
 async function read(path,mask,params={},allowMissing=false){
  if(requests>=8)throw fail('REQUEST_CAP');
  requests++;
  const url=new URL('https://firestore.googleapis.com/v1/'+path);
  for(const [k,v] of Object.entries(params))url.searchParams.set(k,String(v));
  for(const f of mask)url.searchParams.append('mask.fieldPaths',f);
  let r;try{r=await fetcher(url,{method:'GET',headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(20000)})}catch{throw fail('TRANSPORT_FAILURE')}
  let body;try{body=await r.json()}catch{throw fail('INVALID_RESPONSE')}
  if(!r.ok){
   if(allowMissing&&r.status===404&&body?.error?.status==='NOT_FOUND')return null;
   const safe=safeGoogleReadFailure(r.status,body);
   const category=safe.status==='RESOURCE_EXHAUSTED'||safe.reasons.includes('RESOURCE_EXHAUSTED')?'RATE_OR_QUOTA_LIMIT':safe.category;
   throw fail(category,{http:safe.http,status:safe.status,reasons:safe.reasons});
  }
  return body;
 }
 function doc(row,path){
  if(!row||row.name!==path||typeof row.fields!=='object'||row.fields===null||Array.isArray(row.fields))throw fail('INVALID_DOCUMENT');
  const data={};for(const [k,v] of Object.entries(row.fields))data[k]=v?.stringValue??v?.booleanValue??null;
  return {id:path.split('/').at(-1),data};
 }
 async function one(path,mask){const row=await read(path,mask,{},true);return row===null?null:doc(row,path)}
 async function list(path,mask,cap){
  const out=[],seen=new Set(),tokens=new Set();let pageToken;
  do{
   const body=await read(path,mask,{pageSize:cap+1-out.length,...(pageToken?{pageToken}:{})});
   if(!body||!Array.isArray(body.documents??[]))throw fail('INVALID_RESPONSE');
   for(const row of body.documents??[]){
    const id=row?.name?.slice(path.length+1);
    if(!row?.name?.startsWith(path+'/')||!id||id.includes('/')||seen.has(id))throw fail('INVALID_DOCUMENT');
    seen.add(id);out.push(doc(row,path+'/'+id));if(out.length>cap)throw fail('INVENTORY_CAP');
   }
   pageToken=body.nextPageToken;
   if(pageToken){if(typeof pageToken!=='string'||tokens.has(pageToken))throw fail('INVALID_PAGINATION');tokens.add(pageToken)}
  }while(pageToken);
  return out;
 }
 const registry=await one(school,fields.school);
 if(!registry||registry.data.id!=='300160003'||registry.data.active!==true)throw fail('SCHOOL_REGISTRY_INVALID');
 stage='profile';const profile=await one(school+'/school_settings/profile',fields.profile);
 stage='members';const members=await list(school+'/members',fields.members,100);
 stage='super_admins';const roots=await list(root+'/v47_super_admins',fields.roots,20);
 return {registry,profile,members,roots,requests};
}
