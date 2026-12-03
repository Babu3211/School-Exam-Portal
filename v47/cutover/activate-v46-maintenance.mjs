// One-time owner-authorized V46 maintenance. Existing production environment required.
// No academic documents, Auth, Storage, billing, or V47 writes.
import {readFileSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {resolve,join} from 'node:path';
import {buildMaintenance,freezeRules,site} from './build-maintenance.mjs';
const root='projects/'+site,release=root+'/releases/cloud.firestore';
const host='https://firebasehosting.googleapis.com/v1beta1/',rules='https://firebaserules.googleapis.com/v1/';
const digest=s=>createHash('sha256').update(s).digest('hex');
const clean=s=>String(s??'').replace(/\r\n/g,'\n').trim();
if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REPOSITORY!=='Babu3211/School-Exam-Portal'||process.env.GITHUB_REF!=='refs/heads/smss-v47-multischool-work'||process.env.GITHUB_WORKFLOW_REF!=='Babu3211/School-Exam-Portal/.github/workflows/v47-v46-maintenance.yml@refs/heads/smss-v47-multischool-work'||process.env.V46_MAINTENANCE_APPROVAL!=='OWNER-APPROVED-2026-12-02'||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Exact owner-approved production maintenance workflow required');
const credential=JSON.parse(readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS,'utf8'));
if(credential.project_id!==site||credential.type!=='service_account')throw Error('Wrong V46 credential');
const {cert}=createRequire(new URL('../../v47-runtime/package.json',import.meta.url))('firebase-admin/app');
const auth=cert(credential);
async function call(url,method='GET',body){
 const {access_token}=await auth.getAccessToken();
 const r=await fetch(url,{method,headers:{Authorization:'Bearer '+access_token,'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(60000),...(body?{body:JSON.stringify(body)}:{})});
 if(!r.ok)throw Error(method+' Firebase metadata HTTP '+r.status);
 return r.json();
}
const validRules=n=>typeof n==='string'&&n.startsWith(root+'/rulesets/')&&/^[A-Za-z0-9_-]+$/.test(n.slice((root+'/rulesets/').length));
const validVersion=n=>typeof n==='string'&&n.startsWith('sites/'+site+'/versions/')&&/^[A-Za-z0-9_-]+$/.test(n.split('/').at(-1));
async function currentHosting(){
 const x=await call(host+'sites/'+site+'/releases?pageSize=1');
 const v=x.releases?.[0]?.version?.name;
 if(!validVersion(v))throw Error('Previous live Hosting version unavailable');
 return v;
}
async function source(n){
 if(!validRules(n))throw Error('Invalid ruleset identity');
 const x=await call(rules+n);
 if(x.source?.files?.length!==1||typeof x.source.files[0].content!=='string')throw Error('Prior Rules source unavailable');
 return x.source.files[0].content;
}
async function verifyNotice(){
 for(const route of ['/','/index.html','/marks-entry.html','/deep/old-route']){
  const r=await fetch('https://'+site+'.web.app'+route+'?maintenance_check='+Date.now(),{cache:'no-store',redirect:'follow',signal:AbortSignal.timeout(30000)});
  if(!r.ok||!((await r.text()).includes('id="smss-v46-maintenance"')))throw Error('Live maintenance page verification failed');
 }
 const r=await fetch('https://'+site+'.web.app/sw.js?maintenance_check='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(30000)});
 if(!r.ok||!((await r.text()).includes('/maintenance.html')))throw Error('Live maintenance worker verification failed');
}
async function main(){
 const originalVersion=await currentHosting(),old=await call(rules+release),previousSource=await source(old.rulesetName);
 if(clean(previousSource)===clean(freezeRules))throw Error('Maintenance already active; no duplicate deployment');
 const oldRoot=await fetch('https://'+site+'.web.app/?preflight='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(30000)});
 if(!oldRoot.ok||(await oldRoot.text()).includes('id="smss-v46-maintenance"'))throw Error('Unexpected current Hosting; inspect before retry');
 const meta={site,originalHostingVersion:originalVersion,originalRuleset:old.rulesetName,originalRulesSHA256:digest(previousSource),maintenanceRulesSHA256:digest(freezeRules),status:'rollback references captured before changes'};
 const metadata=resolve(process.env.RUNNER_TEMP,'v46-maintenance-rollback.json');
 const record=()=>writeFileSync(metadata,JSON.stringify(meta,null,2)+'\n',{mode:0o600});record();
 console.log('ROLLBACK REFERENCES:',JSON.stringify(meta));
 // Create a validated immutable ruleset, without activating it yet.
 const staged=await call(rules+root+'/rulesets','POST',{source:{files:[{name:'firestore.rules',content:freezeRules}]}});
 if(clean(await source(staged.name))!==clean(freezeRules))throw Error('Staged rule verification failed');
 meta.maintenanceRuleset=staged.name;record();
 if(await currentHosting()!==originalVersion||(await call(rules+release)).rulesetName!==old.rulesetName)throw Error('V46 changed during preparation; stop');
 const out=join(process.env.RUNNER_TEMP,'v46-notice-bundle');buildMaintenance(out);
 // Only Hosting on the specified old site. Never deploy repo root or other services.
 execFileSync('npx',['--yes','firebase-tools@14.21.0','deploy','--only','hosting','--project',site,'--config',join(out,'firebase.json'),'--non-interactive'],{stdio:'inherit',cwd:out});
 meta.maintenanceHostingVersion=await currentHosting();if(meta.maintenanceHostingVersion===originalVersion)throw Error('No new Hosting release verified');meta.status='notice deployed; rules not yet frozen';record();
 await verifyNotice();
 const fresh=await call(rules+release);
 if(fresh.rulesetName!==old.rulesetName)throw Error('Rules changed; do not overwrite');
 const changed=await call(rules+release,'PATCH',{release:{name:release,rulesetName:staged.name},updateMask:'rulesetName'});
 if(changed.rulesetName!==staged.name)throw Error('Rule activation not confirmed');
 const actual=await call(rules+release);
 if(actual.rulesetName!==staged.name||clean(await source(actual.rulesetName))!==clean(freezeRules))throw Error('Live freeze verification failed');
 meta.status='maintenance notice and Firestore client freeze verified';record();
 console.log('V46 MAINTENANCE VERIFIED: live notice, old routes, worker, temporary deny-all client rules; no academic writes; V47 untouched.');
}
await main().catch(e=>{console.error('Maintenance stopped: '+String(e.message).slice(0,250));console.error('Inspect live Hosting and Rules before retry. Use captured rollback metadata; never automatically restore writes.');process.exitCode=1});
