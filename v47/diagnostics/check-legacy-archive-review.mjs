// Only read the newly scoped missing archive collections, never the full migration.
import {createRequire} from 'node:module';
import {reviewArchives,selfTest} from './legacy-archive-review.mjs';
if(process.argv[2]==='--self-test'){selfTest();process.exit(0)}
const repo='Babu3211/School-Exam-Portal',branch='refs/heads/smss-v47-multischool-work',source='exam-portal-smss-95016',target='smss-exam-portal-v47',sid='300160003';
if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REPOSITORY!==repo||process.env.GITHUB_REF!==branch||process.env.GITHUB_WORKFLOW_REF!==repo+'/.github/workflows/v47-legacy-archive-review.yml@'+branch||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Exact read-only context required');
const req=createRequire(new URL('../../v47-runtime/package.json',import.meta.url)),{cert}=req('firebase-admin/app');
async function token(name,project){const raw=process.env[name];delete process.env[name];const key=JSON.parse(raw??'null');if(key?.type!=='service_account'||key.project_id!==project)throw Error('Credential scope');return (await cert(key).getAccessToken()).access_token}
const root=p=>'projects/'+p+'/databases/(default)/documents',base=root(target)+'/schools/'+sid;
const text=v=>v?.stringValue,normalize=v=>typeof v==='string'?v.normalize('NFC').trim().toLowerCase().replace(/\s+/g,' '):'';
const studentNames=f=>['name','nameEnglish','nameEn','studentName','studentNameEnglish','studentNameNepali','nameNepali'].map(k=>normalize(text(f?.[k]))).filter(Boolean);
async function main(){
 const [st,tt]=await Promise.all([token('SOURCE_KEY',source),token('TARGET_KEY',target)]),stamp=new Date(Date.now()-15000).toISOString();
 let requests=0;
 async function get(path,auth,params={},missing=false){
  if(++requests>120)throw Error('Request cap');
  const url=new URL('https://firestore.googleapis.com/v1/'+path);url.search=new URLSearchParams({readTime:stamp,...params});
  const r=await fetch(url,{method:'GET',headers:{Authorization:'Bearer '+auth},redirect:'error',signal:AbortSignal.timeout(25000)});
  if(missing&&r.status===404)return null;
  if(!r.ok)throw Error('HTTP '+r.status);
  return r.json();
 }
 async function doc(path,auth,missing=false){const d=await get(path,auth,{},missing);if(!d)return null;if(d.name!==path||!d.fields)throw Error('Document scope');return d.fields}
 async function list(path,auth,cap){
  const rows=[],seen=new Set();let next;
  do{const r=await get(path,auth,{pageSize:String(Math.min(25,cap+1-rows.length)),...(next?{pageToken:next}:{})});
   for(const d of r.documents??[]){const id=d.name?.slice(path.length+1);if(!d.name?.startsWith(path+'/')||!/^[A-Za-z0-9_-]{1,128}$/.test(id??'')||seen.has(id))throw Error('Document scope');seen.add(id);rows.push({id,fields:d.fields??{}})}
   if(rows.length>cap||next&&r.nextPageToken===next)throw Error('Inventory cap');next=r.nextPageToken;
  }while(next);
  return rows.sort((a,b)=>a.id.localeCompare(b.id));
 }
 const profiles=await list(root(source)+'/school_settings',st,20),matches=profiles.filter(x=>[x.fields.iemisCode?.stringValue,x.fields.iemisCode?.integerValue].includes(sid));
 const targetSchool=await doc(base,tt);if(matches.length!==1||text(targetSchool?.id)!==sid||targetSchool.active?.booleanValue!==true)throw Error('School scope');
 const s={},t={};
 for(const [name,cap] of [['certificates',50],['school_gallery',5],['school_public_branding',1]]){s[name]=await list(root(source)+'/'+name,st,cap);t[name]=await list(base+'/'+name,tt,cap)}
 const ids=[...new Set(s.certificates.map(r=>text(r.fields.studentId)).filter(id=>/^[A-Za-z0-9_-]{1,128}$/.test(id??'')))].sort(),studentLinks=[];
 for(const id of ids){
  const [a,b]=await Promise.all([doc(root(source)+'/students/'+id,st,true),doc(base+'/students/'+id,tt,true)]);
  const verified=!!a&&!!b&&(!a.schoolId||text(a.schoolId)===sid)&&text(b.schoolId)===sid&&studentNames(a).some(n=>studentNames(b).includes(n));
  studentLinks.push({id,verified});
 }
 const plan=reviewArchives({schoolId:sid,sourceProfile:matches[0].fields,targetSchool,source:s,target:t,studentLinks});
 console.log('LEGACY ARCHIVE REVIEW: '+JSON.stringify({...plan,readTime:stamp,requests,studentLinksChecked:studentLinks.length,archiveBackupChecked:false}));
}
main().catch(e=>{console.error('Read-only archive review blocked: '+(/^HTTP \d{3}$/.test(e.message)?e.message:'scope or inventory guard'));process.exitCode=1});
