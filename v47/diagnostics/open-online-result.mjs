// GitHub-run form of cloud-shell-v47-online-result-switch.mjs: opens Online Result publishing
// for school 300160003 only. Same checks, one field, no class or student result is published.
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {switchOnlineResult} from './cloud-shell-v47-online-result-switch.mjs';
const project='smss-exam-portal-v47',repo='Babu3211/School-Exam-Portal',ref='refs/heads/smss-v47-multischool-work';
const school='projects/'+project+'/databases/(default)/documents/schools/300160003';
export function requireExactRun(env){
 if(env.GITHUB_ACTIONS!=='true'||env.GITHUB_REPOSITORY!==repo||env.GITHUB_REF!==ref||env.GITHUB_EVENT_NAME!=='push'||env.GITHUB_RUN_ATTEMPT!=='1'||env.FIRESTORE_EMULATOR_HOST
  ||env.GITHUB_WORKFLOW_REF!==repo+'/.github/workflows/v47-open-online-result.yml@'+ref)throw Error('Exact one-time workflow run required');
}
// Only the reads the switch needs and one PATCH of the one school document.
export function scopedCall(token,request=fetch){
 let calls=0,patches=0;
 return async(service,p,method='GET',body)=>{
  const read=method==='GET'&&(service==='rules'?/^projects\/smss-exam-portal-v47\/(releases\/cloud\.firestore|rulesets\/[A-Za-z0-9_-]+)$/.test(p):service==='db'&&p===school);
  const write=method==='PATCH'&&service==='db'&&p.startsWith(school+'?updateMask.fieldPaths=onlineResultPublishingEnabled&currentDocument.updateTime=')&&patches++===0;
  if(++calls>5||!(read||write))throw Error('Request outside scope');
  const r=await request((service==='rules'?'https://firebaserules.googleapis.com/v1/':'https://firestore.googleapis.com/v1/')+p,{method,redirect:'error',signal:AbortSignal.timeout(30000),
   headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
  if(!r.ok)throw Error(service+' '+method+' HTTP '+r.status);
  return r.json();
 };
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  requireExactRun(process.env);
  const key=JSON.parse(process.env.V47_CREDENTIAL??'null');delete process.env.V47_CREDENTIAL;
  if(key?.type!=='service_account'||key.project_id!==project)throw Error('Dedicated V47 credential required');
  const {cert}=createRequire(new URL('../../v47-runtime/package.json',import.meta.url))('firebase-admin/app');
  const token=(await cert(key).getAccessToken()).access_token;
  const r=await switchOnlineResult({call:scopedCall(token),enable:true,apply:true});
  console.log('ONLINE RESULT PUBLISHING, school 300160003: '+(r.after?'ON':'OFF')+(r.changed?' (changed and verified)':' (already so, nothing written)'));
 }catch(e){console.error('Online Result switch stopped: '+String(e.message).replace(/[^A-Za-z0-9_ ;:-]/g,'').slice(0,150));process.exitCode=1;}
}
