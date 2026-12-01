// Owner-local settings-only operation. Uses existing gcloud identity; no private logs.
import {execFileSync} from 'node:child_process';
import {createInterface} from 'node:readline/promises';
import {reviewClass2EquivalentSettings} from './review-class2-equivalent-settings.mjs';
const sid='300160003',sp='exam-portal-smss-95016',tp='smss-exam-portal-v47',expected='473d2c9578cd6ef8f7aad33364d57a4f1d9bafbe90f8c78de207895deff2e025';
const root=p=>'projects/'+p+'/databases/(default)/documents';
const target=root(tp)+'/schools/'+sid;
const fields=['schoolId','classGroup','className','subject','components','totalFullMarks','classId','subjectId','examId','active','id','term','examName'];
const decode=v=>{
 if(!v||typeof v!=='object'||Object.keys(v).length!==1)throw Error('Typed field');
 if('stringValue'in v)return v.stringValue;
 if('integerValue'in v){const n=Number(v.integerValue);if(!Number.isSafeInteger(n))throw Error('Integer');return n}
 if('doubleValue'in v){if(!Number.isFinite(v.doubleValue))throw Error('Number');return v.doubleValue}
 if('booleanValue'in v)return v.booleanValue;
 if('nullValue'in v)return null;
 if('arrayValue'in v)return (v.arrayValue.values??[]).map(decode);
 if('mapValue'in v)return Object.fromEntries(Object.entries(v.mapValue.fields??{}).map(([k,x])=>[k,decode(x)]));
 throw Error('Unsupported type');
};
const encode=v=>typeof v==='string'?{stringValue:v}:typeof v==='boolean'?{booleanValue:v}:Number.isSafeInteger(v)?{integerValue:String(v)}:Array.isArray(v)?{arrayValue:{values:v.map(encode)}}:v&&typeof v==='object'?{mapValue:{fields:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,encode(x)]))}}:(()=>{throw Error('Unsupported setting field')})();
const stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v;
const same=(a,b)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
const view=(f,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(f,k)).map(k=>[k,decode(f[k])]));
let attempted=false,stage='guard';
try{
 if(process.env.CI||process.env.GITHUB_ACTIONS||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST||process.argv.length!==3||!['--review','--apply'].includes(process.argv[2]))throw Error('Owner local only');
 const token=execFileSync('gcloud',['auth','print-access-token'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();
 if(!token)throw Error('No credential');
 let calls=0;
 async function request(project,path,params={},body){
  if(++calls>60)throw Error('Request cap');
  const url=new URL('https://firestore.googleapis.com/v1/'+path);
  url.search=new URLSearchParams(params).toString();
  const res=await fetch(url,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'x-goog-user-project':project,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),redirect:'error',signal:AbortSignal.timeout(30000)});
  if(!res.ok)throw Error('HTTP '+res.status);
  return res.json();
 }
 async function list(project,path,cap,keys,time){
  const out=[],seen=new Set();let pageToken;
  do{
   const p={pageSize:String(Math.min(100,cap+1-out.length)),readTime:time,...(pageToken?{pageToken}:{})};
   const data=await request(project,path,p);
   for(const d of data.documents??[]){
    const id=d.name?.slice(path.length+1);
    if(!d.name?.startsWith(path+'/')||!id||id.includes('/')||seen.has(id)||!d.fields)throw Error('Inventory identity');
    seen.add(id);out.push({id,fields:view(d.fields,keys)});
   }
   if(out.length>cap)throw Error('Inventory cap');
   const next=data.nextPageToken;if(next&&next===pageToken)throw Error('Pagination');pageToken=next;
  }while(pageToken);
  return out;
 }
 async function inventory(time){
  const school=await request(tp,target,{readTime:time});
  if(school.name!==target||school.fields?.id?.stringValue!==sid||school.fields?.active?.booleanValue!==true||school.fields?.rosterManifestMode?.stringValue!=='ready')throw Error('Target school');
  const sourceSchool=await list(sp,root(sp)+'/school_settings',20,['iemisCode'],time);
  if(sourceSchool.filter(x=>String(x.fields.iemisCode)===sid).length!==1)throw Error('Source school');
  return {subjects:await list(tp,target+'/subjects',250,['schoolId','class','name','active'],time),settings:await list(tp,target+'/mark_settings',250,fields,time),sourceSettings:await list(sp,root(sp)+'/mark_settings',150,fields,time)};
 }
 const now=()=>new Date(Date.now()-5000).toISOString();
 stage='read-only review';
 const first=await inventory(now()),review=reviewClass2EquivalentSettings(first);
 if(review.digest!==expected)throw Error('Reviewed digest changed');
 console.log('EXACT CLASS 2 SETTINGS REVIEW: '+JSON.stringify(review.summary));
 if(process.argv[2]==='--apply'){
  const rl=createInterface({input:process.stdin,output:process.stdout});
  const answer=await rl.question('Confirm no concurrent settings edits. Type CREATE CLASS 2 SEROFERO 33 132: ');rl.close();
  if(answer.trim()!=='CREATE CLASS 2 SEROFERO 33 132')throw Error('Owner confirmation missing');
  stage='fresh review';
  const next=await inventory(now()),fresh=reviewClass2EquivalentSettings(next);
  if(fresh.digest!==expected||!same(fresh.prepared,review.prepared))throw Error('Reviewed digest changed');
  const name=target+'/mark_settings/'+fresh.prepared.id,record=encode(fresh.prepared).mapValue.fields;
  stage='create-only';
  attempted=true;
  const result=await request(tp,root(tp)+':commit',{}, {writes:[{update:{name,fields:record},currentDocument:{exists:false}}]});
  if(result.writeResults?.length!==1||!result.commitTime)throw Error('Commit uncertain');
  stage='verify exact created setting';
  const saved=await request(tp,name,{readTime:result.commitTime});
  if(saved.name!==name||!same(view(saved.fields,Object.keys(record)),fresh.prepared))throw Error('Created setting differs');
  console.log('CLASS 2 SETTINGS CREATED: 1; EXACT MATCH: PASS; V46 WRITES: ZERO; MARKS WRITES: ZERO; NO PUBLICATION');
 }else console.log('ZERO LIVE WRITES');
}catch(e){console.error('STOPPED at '+stage+'; '+(/^HTTP [0-9]{3}$/.test(e.message)||['Owner confirmation missing','Reviewed digest changed'].includes(e.message)?e.message:'scope or configuration guard'));if(attempted)console.error('Check target before retrying any attempted commit');process.exitCode=1}
