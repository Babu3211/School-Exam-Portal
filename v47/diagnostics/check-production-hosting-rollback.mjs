// Only read the exact V47 live Hosting channel for rollback metadata.
// Never mutate Hosting, Rules, billing, Auth or Firestore documents.
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const project='smss-exam-portal-v47';
const ref='refs/heads/smss-v47-multischool-work';
const workflow=process.env.GITHUB_WORKFLOW_REF;
const manual=workflow==='Babu3211/School-Exam-Portal/.github/workflows/v47-production-hosting.yml@'+ref&&process.env.GITHUB_EVENT_NAME==='workflow_dispatch'&&process.env.GITHUB_RUN_ATTEMPT==='1';
const audit=workflow==='Babu3211/School-Exam-Portal/.github/workflows/v47-preview-hosting-access.yml@'+ref&&['push','workflow_dispatch'].includes(process.env.GITHUB_EVENT_NAME);
if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REPOSITORY!=='Babu3211/School-Exam-Portal'||process.env.GITHUB_REF!==ref||(!manual&&!audit)||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Exact V47 read-only Hosting metadata context required');
const key=JSON.parse(readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS,'utf8'));
if(key.type!=='service_account'||key.project_id!==project)throw Error('Dedicated V47 credential required');
const {GoogleAuth}=createRequire(new URL('../../v47-runtime/package.json',import.meta.url))('google-auth-library');
const auth=new GoogleAuth({credentials:key,scopes:['https://www.googleapis.com/auth/cloud-platform']});
const client=await auth.getClient(),token=await client.getAccessToken();
if(!token.token)throw Error('Credential unavailable');
const base='https://firebasehosting.googleapis.com/v1beta1/';
const channel='sites/'+project+'/channels/live';
async function get(path){
 const r=await fetch(base+path,{method:'GET',headers:{Authorization:'Bearer '+token.token},redirect:'error',signal:AbortSignal.timeout(20000)});
 if(!r.ok)throw Error('Hosting metadata unavailable: HTTP '+r.status);
 return r.json();
}
const site=await get('projects/'+project+'/sites/'+project);
if(typeof site.name!=='string'||!site.name.endsWith('/sites/'+project))throw Error('Wrong Hosting site');
const live=await get(channel);
if(typeof live.name!=='string'||!(live.name===channel||live.name.endsWith('/'+channel)))throw Error('Wrong live channel');
const release=live.release;
const https=await fetch('https://'+project+'.web.app/',{method:'GET',redirect:'error',signal:AbortSignal.timeout(20000)});
const status=https.status;
if(https.body)await https.body.cancel();
let prior=null;
if(release){
 const releaseName=release.name,version=release.version?.name;
 if(typeof releaseName!=='string'||!/^sites\/smss-exam-portal-v47\/(?:channels\/live\/)?releases\/[A-Za-z0-9_-]+$/.test(releaseName)||typeof version!=='string'||!/^sites\/smss-exam-portal-v47\/versions\/[A-Za-z0-9_-]+$/.test(version)||status!==200)throw Error('Prior Hosting rollback identity not verified');
 prior={release:releaseName,version};
}else if(status!==404)throw Error('No recorded release but live endpoint is not 404');
console.log(JSON.stringify({project,channel:'live',prior,previousHttpStatus:status,firstRelease:prior===null}));
