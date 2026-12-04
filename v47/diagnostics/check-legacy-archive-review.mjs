// Only read the newly scoped missing archive collections, never the full migration.
import {createRequire} from 'node:module';
import {reviewArchives,selfTest,approvedArchiveWrites,selfTestApprovedArchiveWrites} from './legacy-archive-review.mjs';
import {execFileSync} from 'node:child_process';
if(process.argv[2]==='--self-test'){selfTest();selfTestApprovedArchiveWrites();process.exit(0)}
const repo='Babu3211/School-Exam-Portal',branch='refs/heads/smss-v47-multischool-work',source='exam-portal-smss-95016',target='smss-exam-portal-v47',sid='300160003';
const apply=process.argv[2]==='--apply-approved-two';
const confirmation='9c709155d4612b65242bc121db1e98e13314acdc355d2dd8cc09a86337314d60',approvedParent='7f1f0f20dc2c76d43b512a728e5e4a1377333a51';
const readOnly=process.env.GITHUB_WORKFLOW_REF===repo+'/.github/workflows/v47-legacy-archive-review.yml@'+branch;
const approved=process.env.GITHUB_WORKFLOW_REF===repo+'/.github/workflows/v47-approved-archive-copy-20261204.yml@'+branch&&process.env.GITHUB_EVENT_NAME==='push'&&process.env.GITHUB_RUN_ATTEMPT==='1'&&process.env.ARCHIVE_APPROVAL==='COPY REVIEWED CERTIFICATE AND GALLERY 300160003'&&process.env.ARCHIVE_CONFIRMATION===confirmation&&execFileSync('git',['rev-parse','HEAD^'],{encoding:'utf8'}).trim()===approvedParent&&execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()===process.env.GITHUB_SHA;
if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REPOSITORY!==repo||process.env.GITHUB_REF!==branch||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST||!(apply?approved:readOnly))throw Error('Exact archive workflow context required');
const req=createRequire(new URL('../../v47-runtime/package.json',import.meta.url)),{cert}=req('firebase-admin/app');
async function token(name,project){const raw=process.env[name];delete process.env[name];const key=JSON.parse(raw??'null');if(key?.type!=='service_account'||key.project_id!==project)throw Error('Credential scope');return (await cert(key).getAccessToken()).access_token}
const root=p=>'projects/'+p+'/databases/(default)/documents',base=root(target)+'/schools/'+sid;
const text=v=>v?.stringValue,normalize=v=>typeof v==='string'?v.normalize('NFC').trim().toLowerCase().replace(/\s+/g,' '):'';
const studentNames=f=>['name','nameEnglish','nameEn','studentName','studentNameEnglish','studentNameNepali','nameNepali'].map(k=>normalize(text(f?.[k]))).filter(Boolean);
async function main(){
 const [st,tt]=await Promise.all([token('SOURCE_KEY',source),token('TARGET_KEY',target)]),stamp=new Date(Date.now()-15000).toISOString();
 let requests=0;
 async function get(path,auth,params={},missing=false,readTime=stamp){
  if(++requests>120)throw Error('Request cap');
  const url=new URL('https://firestore.googleapis.com/v1/'+path);url.search=new URLSearchParams({...(readTime?{readTime}:{}),...params});
  const r=await fetch(url,{method:'GET',headers:{Authorization:'Bearer '+auth},redirect:'error',signal:AbortSignal.timeout(25000)});
  if(missing&&r.status===404)return null;
  if(!r.ok)throw Error('HTTP '+r.status);
  return r.json();
 }
 async function doc(path,auth,missing=false,readTime=stamp){const d=await get(path,auth,{},missing,readTime);if(!d)return null;if(d.name!==path||!d.fields)throw Error('Document scope');return d.fields}
 async function list(path,auth,cap,readTime=stamp){
  const rows=[],seen=new Set();let next;
  do{const r=await get(path,auth,{pageSize:String(Math.min(25,cap+1-rows.length)),...(next?{pageToken:next}:{})},false,readTime);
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
 const plan=reviewArchives({schoolId:sid,sourceProfile:matches[0].fields,targetSchool,source:s,target:t,studentLinks},apply);
 const {privateCandidates,...publicPlan}=plan;
 console.log('LEGACY ARCHIVE REVIEW: '+JSON.stringify({...publicPlan,readTime:stamp,requests,studentLinksChecked:studentLinks.length,archiveBackupChecked:false}));
 if(!apply)return;
 const writes=approvedArchiveWrites(plan,confirmation,target);
 const stable=x=>Array.isArray(x)?x.map(stable):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable(x[k])])):x;
 const eq=(a,b)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
 // The untouched V46 documents are the verified, retained recovery source.
 // No independent encrypted archive is claimed or created in this workflow.
 for(const row of privateCandidates){
  const original=s[row.collection].find(x=>x.id===row.id);
  const fresh=await doc(root(source)+'/'+row.collection+'/'+row.id,st,false,null);
  if(!original||!eq(fresh,original.fields))throw Error('Original recovery source changed');
  if(await doc(base+'/'+row.collection+'/'+row.id,tt,true,null)!==null)throw Error('Target no longer empty');
 }
 if(!eq(await doc(base,tt,false,null),targetSchool))throw Error('Target school changed');
 if(execFileSync('git',['ls-remote','origin',branch],{encoding:'utf8'}).trim().split(/\s+/)[0]!==process.env.GITHUB_SHA)throw Error('Branch changed');
 const endpoint='https://firestore.googleapis.com/v1/projects/'+target+'/databases/(default)/documents:';
 // Pin target school and the certificate student in a read-write transaction.
 // No mutation unless BOTH absent archive documents can be created atomically.
 async function post(method,body){
  const r=await fetch(endpoint+method,{method:'POST',headers:{Authorization:'Bearer '+tt,'Content-Type':'application/json'},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(25000)});
  if(!r.ok)throw Error('HTTP '+r.status);
  return r.json();
 }
 const tx=(await post('beginTransaction',{options:{readWrite:{}}})).transaction;
 if(typeof tx!=='string'||!tx)throw Error('Transaction unavailable');
 const names=[base,...ids.map(id=>base+'/students/'+id),...writes.map(w=>w.update.name)];
 const checked=await post('batchGet',{documents:names,transaction:tx});
 if(!Array.isArray(checked)||checked.length!==names.length)throw Error('Transaction read incomplete');
 const found=new Map(checked.filter(x=>x.found).map(x=>[x.found.name,x.found.fields]));
 const missing=new Set(checked.filter(x=>x.missing).map(x=>x.missing));
 if(!eq(found.get(base),targetSchool)||writes.some(w=>!missing.has(w.update.name))||ids.some(id=>{const f=found.get(base+'/students/'+id);return !f||text(f.schoolId)!==sid||!studentLinks.some(x=>x.id===id&&x.verified)}))throw Error('Transaction scope changed');
 for(const id of ids){
  const a=await doc(root(source)+'/students/'+id,st,true,null),b=found.get(base+'/students/'+id);
  if(!a||!studentNames(a).some(n=>studentNames(b).includes(n)))throw Error('Certificate student link changed');
 }
 console.log('RECOVERY SOURCE VERIFIED: original V46 certificate and gallery retained; two empty target paths verified; no independent archive claim');
 let committed;
 try{committed=await post('commit',{transaction:tx,writes})}catch{throw Error('Commit outcome uncertain; inspect exact target, NEVER retry automatically')}
 if(committed.writeResults?.length!==2||typeof committed.commitTime!=='string')throw Error('Commit acknowledgement incomplete; never retry');
 for(const row of privateCandidates){
  const saved=await doc(base+'/'+row.collection+'/'+row.id,tt,false,committed.commitTime);
  if(!eq(saved,row.fields))throw Error('Postcommit content requires private review; never retry');
  const original=await doc(root(source)+'/'+row.collection+'/'+row.id,st,false,null);
  if(!eq(original,s[row.collection].find(x=>x.id===row.id).fields))throw Error('Original source changed; private review required');
 }
 const branding=await list(base+'/school_public_branding',tt,1,committed.commitTime);
 if(!eq(branding,t.school_public_branding))throw Error('Branding changed externally; review required');
 console.log('VERIFIED APPROVED ARCHIVE COPY: '+JSON.stringify({schoolId:sid,certificates:1,schoolGallery:1,schoolBrandingWrites:0,officialMarksWritten:0,sourceRetained:true,independentEncryptedBackupVerified:false,atomic:true,publicationAuthorized:false}));
}
main().catch(e=>{console.error('Read-only archive review blocked: '+(/^HTTP \d{3}$/.test(e.message)?e.message:'scope or inventory guard'));process.exitCode=1});
