// GET-only common-time inventory. Never log private rows, IDs or credentials.
import {createRequire} from 'node:module';
import {compareExactAcademicGap,compareClass3FirstTermSubjects} from './exact-academic-gap.mjs';
const sid='300160003',sp='exam-portal-smss-95016',tp='smss-exam-portal-v47';
const root=p=>'projects/'+p+'/databases/(default)/documents',base=root(tp)+'/schools/'+sid;
const readTime=new Date(Date.now()-15000).toISOString();
let stage='guard',calls=0;
async function main(){
 if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REPOSITORY!=='Babu3211/School-Exam-Portal'||process.env.GITHUB_REF!=='refs/heads/smss-v47-multischool-work'||process.env.GITHUB_EVENT_NAME!=='push'||process.env.GITHUB_WORKFLOW_REF!=='Babu3211/School-Exam-Portal/.github/workflows/v47-exact-academic-gap.yml@refs/heads/smss-v47-multischool-work'||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('scope guard');
 const {cert}=createRequire(new URL('../../v47-runtime/package.json',import.meta.url))('firebase-admin/app');
 async function token(env,project){
  const raw=process.env[env];delete process.env[env];const c=JSON.parse(raw??'null');
  if(c?.type!=='service_account'||c.project_id!==project)throw Error('credential guard');
  return (await cert(c).getAccessToken()).access_token;
 }
 const st=await token('SOURCE_KEY',sp),tt=await token('TARGET_KEY',tp);
 async function get(path,auth,params={}){
  if(++calls>60)throw Error('request cap');
  const url=new URL('https://firestore.googleapis.com/v1/'+path);
  url.search=new URLSearchParams({readTime,...params});
  const r=await fetch(url,{method:'GET',headers:{Authorization:'Bearer '+auth},redirect:'error',signal:AbortSignal.timeout(25000)});
  if(!r.ok)throw Error('HTTP '+r.status);
  return r.json();
 }
 async function list(path,auth,cap){
  const out=new Map(),tokens=new Set();let next;
  do{
   const remaining=cap+1-out.size;if(remaining<=0)throw Error('inventory cap');
   const body=await get(path,auth,{pageSize:String(Math.min(250,remaining)),...(next?{pageToken:next}:{})});
   if(!Array.isArray(body.documents??[]))throw Error('invalid inventory');
   for(const d of body.documents??[]){
    const id=d.name?.slice(path.length+1);
    if(!d.name?.startsWith(path+'/')||!id||id.includes('/')||out.has(id)||!d.fields)throw Error('document identity');
    out.set(id,d.fields);
   }
   if(out.size>cap)throw Error('inventory cap');
   next=body.nextPageToken;if(next&&tokens.has(next))throw Error('pagination');if(next)tokens.add(next);
  }while(next);
  return out;
 }
 stage='school identity';
 const sourceProfile=await list(root(sp)+'/school_settings',st,20);
 if([...sourceProfile.values()].filter(f=>(f.iemisCode?.stringValue??f.iemisCode?.integerValue)===sid).length!==1)throw Error('source identity');
 const school=await get(base,tt);
 if(school.name!==base||school.fields?.id?.stringValue!==sid||school.fields?.active?.booleanValue!==true)throw Error('target identity');
 const completed=[],blocked=[];
 for(const [name,cap] of [['marks',1000],['attendance',100],['classes',250],['school_public_branding',20],['cdc_observations',1000]]){
  stage=name;
  try{
   const source=await list(root(sp)+'/'+name,st,cap),target=await list(base+'/'+name,tt,cap);
   const summary=compareExactAcademicGap({schoolId:sid,name,source,target});
   console.log('EXACT GAP '+name+': '+JSON.stringify(summary));
   if(name==='marks')console.log('CLASS3 V46 V47 FIRST TERM SUBJECT EVIDENCE: '+JSON.stringify(compareClass3FirstTermSubjects({schoolId:sid,source,target})));
   completed.push(name);
  }catch(e){
   blocked.push(name);console.log('GAP BLOCKED '+name+': '+(/^HTTP [0-9]{3}$/.test(e.message)?e.message:'scope or inventory guard'));
   if(/^(HTTP (?:401|403|429)|request cap)$/.test(e.message))break;
  }
 }
 console.log('ACADEMIC GAP AUDIT: '+JSON.stringify({completed,blocked,readTime,requests:calls,writes:0,authChecked:false,backupVerified:false,writeAuthorized:false,publicationAuthorized:false}));
 if(completed.length!==5||blocked.length)process.exitCode=1;
}
main().catch(e=>{console.error('STOP at '+stage+': '+(/^HTTP [0-9]{3}$/.test(e.message)?e.message:'scope or inventory guard'));process.exitCode=1});
