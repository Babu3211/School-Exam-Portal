// Read-only exact-project access probe. Do not deploy, refresh a channel,
// change IAM, enable APIs, read student records or expose credential details.
// Firebase Management REST and Hosting REST v1beta1.
import {createRequire} from 'node:module';
const projectId='smss-exam-portal-v47',channel='v47-test';
if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REPOSITORY!=='Babu3211/School-Exam-Portal'||process.env.GITHUB_REF!=='refs/heads/smss-v47-multischool-work'||process.env.GITHUB_WORKFLOW_REF!=='Babu3211/School-Exam-Portal/.github/workflows/v47-preview-hosting-access.yml@refs/heads/smss-v47-multischool-work'||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Exact V47 Hosting access probe required');
const raw=process.env.V47_TARGET_AUDIT_CREDENTIAL;delete process.env.V47_TARGET_AUDIT_CREDENTIAL;
const key=JSON.parse(raw??'null');if(key?.type!=='service_account'||key.project_id!==projectId)throw Error('Dedicated V47 credential required');
const requireAdmin=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
const {GoogleAuth}=requireAdmin('google-auth-library');
const endpoints=[
 ['firebaseProject','https://firebase.googleapis.com/v1beta1/projects/'+projectId,b=>b.projectId===projectId],
 ['hostingSite','https://firebasehosting.googleapis.com/v1beta1/projects/'+projectId+'/sites/'+projectId,b=>typeof b.name==='string'&&/^projects\/[A-Za-z0-9-]+\/sites\/smss-exam-portal-v47$/.test(b.name)],
 ['previewChannel','https://firebasehosting.googleapis.com/v1beta1/sites/'+projectId+'/channels/'+channel,b=>b.name==='sites/'+projectId+'/channels/'+channel||typeof b.name==='string'&&b.name.endsWith('/sites/'+projectId+'/channels/'+channel)]
];
const permittedReasons=new Set(['SERVICE_DISABLED','IAM_PERMISSION_DENIED','ACCESS_TOKEN_SCOPE_INSUFFICIENT','CONSUMER_INVALID','BILLING_DISABLED','RATE_LIMIT_EXCEEDED','RESOURCE_NOT_FOUND','PERMISSION_DENIED','UNAUTHENTICATED']);
try{
 // Use the same dedicated credential as Hosting CLI, with an explicit
 // cloud-platform scope for metadata GET requests only.
 const auth=new GoogleAuth({credentials:key,scopes:['https://www.googleapis.com/auth/cloud-platform']});
 const client=await auth.getClient(),token=await client.getAccessToken();
 if(typeof token.token!=='string'||!token.token)throw Error('Token unavailable');
 const results={};
 for(const [name,url,validate] of endpoints){
  try{
   const response=await fetch(url,{method:'GET',headers:{Authorization:'Bearer '+token.token},redirect:'error',signal:AbortSignal.timeout(20000)});
   const body=await response.json().catch(()=>null);
   if(!response.ok){
    const reasons=(body?.error?.details??[]).map(d=>d?.reason).filter(x=>permittedReasons.has(x));
    results[name]={http:response.status,verified:false,reasons:[...new Set(reasons)]};
   }else{
    const verified=!!body&&validate(body);
    results[name]={http:response.status,verified};
    if(name==='previewChannel'&&verified){
     const expiry=Date.parse(body.expireTime);
     results[name].expiresAt=Number.isFinite(expiry)?new Date(expiry).toISOString():null;
     results[name].unexpired=Number.isFinite(expiry)?expiry>Date.now():null;
     // Public Hosting URL is safe to report only for this exact preview
     // site/channel; never echo arbitrary URLs, query strings or credentials.
     try{
      const u=new URL(body.url);
      if(u.protocol==='https:'&&/^smss-exam-portal-v47--v47-test-[a-z0-9-]+\.web\.app$/.test(u.hostname)&&!u.username&&!u.password&&!u.port&&u.pathname==='/'&&!u.search&&!u.hash)results[name].publicPreviewUrl=u.origin;
     }catch{/* No validated public channel URL. */}
     results[name].releasePresent=typeof body.release?.name==='string'&&body.release.name.length>0;
    }
   }
  }catch{results[name]={http:null,verified:false,reasons:['REQUEST_UNAVAILABLE']}}
 }
 console.log('V47 HOSTING ACCESS (READ ONLY): '+JSON.stringify({projectId,channel,results,hostingWritePermissionVerified:false,deploymentAttempted:false,writeAuthorized:false}));
 if(Object.values(results).some(x=>!x.verified))process.exitCode=1;
 console.log('METADATA GET ONLY; NO DEPLOYMENT; NO IAM OR BILLING CHANGES; NO FIRESTORE DOCUMENTS READ OR WRITTEN');
}catch{console.error('Hosting access probe stopped: credential or metadata unavailable');process.exitCode=1}
