// Exact rollback of the owner-approved Dec 2 maintenance; no data writes,
// deployment of source code, Auth changes, V47 changes or billing changes.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const site='exam-portal-smss-95016',root='projects/'+site,release=root+'/releases/cloud.firestore';
const host='https://firebasehosting.googleapis.com/v1beta1/',rules='https://firebaserules.googleapis.com/v1/';
const originalVersion='sites/'+site+'/versions/fba49c99df0ba347';
const originalRules=root+'/rulesets/0747fc00-47b6-49e6-af71-361834fc707f';
const originalHash='a99c6ff0087b7ed4aab40312777149e3bac68006b7eeed9ceea079a812d94930';
const freezeHash='ed1e7c11f025d9464e80e4c4584711c474a0c9b0e07802618de8d02dddadec87';
const hash=s=>createHash('sha256').update(s).digest('hex');
const ref='refs/heads/smss-v47-multischool-work';
if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REPOSITORY!=='Babu3211/School-Exam-Portal'||process.env.GITHUB_REF!==ref||process.env.GITHUB_WORKFLOW_REF!=='Babu3211/School-Exam-Portal/.github/workflows/v47-v46-reopen.yml@'+ref||process.env.V46_REOPEN_APPROVAL!=='OWNER-APPROVED-2026-12-04'||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Exact owner-approved V46 rollback workflow required');
const key=JSON.parse(readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS,'utf8'));
if(key.type!=='service_account'||key.project_id!==site)throw Error('Wrong V46 project');
const {cert}=createRequire(new URL('../../v47-runtime/package.json',import.meta.url))('firebase-admin/app');
const auth=cert(key);
async function call(url,method='GET',body){
 const {access_token}=await auth.getAccessToken();
 const r=await fetch(url,{method,headers:{Authorization:'Bearer '+access_token,'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(60000),...(body===undefined?{}:{body:JSON.stringify(body)})});
 if(!r.ok)throw Error(method+' Firebase metadata HTTP '+r.status);
 return r.json();
}
const validRule=n=>typeof n==='string'&&n.startsWith(root+'/rulesets/')&&/^[A-Za-z0-9_-]+$/.test(n.split('/').at(-1));
const validVersion=n=>typeof n==='string'&&n.startsWith('sites/'+site+'/versions/')&&/^[A-Za-z0-9_-]+$/.test(n.split('/').at(-1));
async function ruleHash(n){
 if(!validRule(n))throw Error('Wrong ruleset');
 const r=await call(rules+n);
 if(r.source?.files?.length!==1||typeof r.source.files[0].content!=='string')throw Error('Unexpected ruleset source');
 return hash(r.source.files[0].content);
}
async function history(){
 const r=await call(host+'sites/'+site+'/releases?pageSize=10');
 if(!Array.isArray(r.releases)||r.releases.length<1||!validVersion(r.releases[0]?.version?.name))throw Error('Hosting history unavailable');
 return r.releases;
}
async function getPage(route){
 const r=await fetch('https://'+site+'.web.app'+route+'?reopen_verify='+Date.now(),{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(30000)});
 if(!r.ok)throw Error('V46 HTTPS verification HTTP '+r.status);
 return r.text();
}
async function checkWorkingSite(){
 const page=await getPage('/');
 if(page.includes('id="smss-v46-maintenance"')||!/SMSS|Exam Portal|SCHOOL EXAM MANAGEMENT SYSTEM/i.test(page)||!(/loginForm|loginEmail|loginPassword|signInWithEmailAndPassword|type=["']password["']/.test(page)))throw Error('Restored V46 login marker not verified');
 const worker=await getPage('/sw.js');
 if(worker.includes('/maintenance.html')||worker.length<100)throw Error('Restored V46 worker not verified');
}
async function main(){
 const current=await call(rules+release),entries=await history(),oldHost=entries[0].version.name;
 if(oldHost===originalVersion&&current.rulesetName===originalRules&&await ruleHash(originalRules)===originalHash){await checkWorkingSite();console.log('V46 ALREADY REOPENED: exact Hosting and Rules verified; no change');return}
 // Recover only the exact interrupted rollback, not an arbitrary version.
 if(!validRule(current.rulesetName)||await ruleHash(current.rulesetName)!==freezeHash)throw Error('Not in exact frozen state; no mutation');
 const resumed=oldHost===originalVersion;
 if(resumed){
  if(entries.length<3||entries[1].version?.name===originalVersion||!validVersion(entries[1].version?.name)||entries[2].version?.name!==originalVersion)throw Error('Unexpected interrupted rollback history');
 }else if(entries[1]?.version?.name!==originalVersion)throw Error('Original Hosting is not immediately preceding maintenance release');
 if(await ruleHash(originalRules)!==originalHash)throw Error('Original Rules digest differs');
 const original=await call(host+originalVersion);
 if(original.name!==originalVersion||!['FINALIZED','ACTIVE'].includes(original.status))throw Error('Original version unavailable or not finalized');
 if(resumed)await checkWorkingSite();
 else{
  const maintenance=await getPage('/');
  if(!maintenance.includes('id="smss-v46-maintenance"'))throw Error('Live notice not verified');
  const worker=await getPage('/sw.js');
  if(!worker.includes('/maintenance.html'))throw Error('Maintenance worker not verified');
 }
 const meta={site,originalVersion,originalRules,maintenanceVersion:resumed?entries[1].version.name:oldHost,maintenanceRules:current.rulesetName,originalHash,freezeHash,status:'preflight verified',resumed}; 
 const record=()=>writeFileSync(resolve(process.env.RUNNER_TEMP,'v46-reopen-evidence.json'),JSON.stringify(meta,null,2)+'\n',{mode:0o600});record();
 const v47=await fetch('https://smss-exam-portal-v47.web.app/?reopen_verify='+Date.now(),{cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(30000)});
 if(v47.status!==404)throw Error('V47 production is not confirmed unavailable; stop before reopening V46');
 if((await history())[0].version.name!==oldHost||(await call(rules+release)).rulesetName!==current.rulesetName)throw Error('Maintenance state changed');
 if(!resumed){
  const restored=await call(host+'sites/'+site+'/releases?versionName='+encodeURIComponent(originalVersion),'POST',{message:'Owner authorized temporary return to V46 while V47 remains unready (2026-12-04)'});
  if(restored.version?.name!==originalVersion||(await history())[0].version.name!==originalVersion)throw Error('Hosting rollback not confirmed');
 }else console.log('RESUME: original Hosting version already restored; no duplicate Hosting release');
 meta.status='original Hosting release verified; Firestore still frozen';record();
 await checkWorkingSite();
 if((await call(rules+release)).rulesetName!==current.rulesetName||await ruleHash(current.rulesetName)!==freezeHash)throw Error('Current rules changed');
 if(await ruleHash(originalRules)!==originalHash)throw Error('Original rules changed');
 const changed=await call(rules+release,'PATCH',{release:{name:release,rulesetName:originalRules},updateMask:'rulesetName'});
 if(changed.rulesetName!==originalRules)throw Error('Rules rollback not confirmed');
 if((await call(rules+release)).rulesetName!==originalRules||await ruleHash(originalRules)!==originalHash||(await history())[0].version.name!==originalVersion)throw Error('Final rollback verification failed');
 await checkWorkingSite();
 meta.status='V46 prior Hosting and prior Rules restored; HTTPS login and worker verified';meta.verifiedAt=new Date().toISOString();record();
 console.log('V46 REOPENED VERIFIED: previous exact Hosting release and Rules restored; live HTTPS login and worker verified; zero academic writes, V47 untouched. Actual teacher login and Save require normal user acceptance.');
}
await main().catch(e=>{console.error('V46 REOPEN STOPPED: '+String(e.message).slice(0,250));console.error('Inspect current Hosting and Rules before any retry; never restore unknown sources.');process.exitCode=1});
