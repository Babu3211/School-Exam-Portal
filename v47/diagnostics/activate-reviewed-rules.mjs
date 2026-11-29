// Official Firebase Rules Management API, using existing IAM permissions only.
// This does not change IAM, enable services, touch documents, or deploy Hosting.
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const project='smss-exam-portal-v47',root='projects/'+project;
const releaseName=root+'/releases/cloud.firestore';
// Exact live Rules API GET evidence: workflow 46255741298, Nov 29.
// Unknown previous source cannot be overwritten. New rules blob is the
// same tested source as publication/browser head 7afe880.
const expectedPreviousBlob='174dbb914674c4389695d808a083a2784a251217';
const reviewedTargetBlob='089874e0e441a5555de2d1142e7a180841faf6d7';
// Owner explicitly approved activating this exact candidate on V47, then
// requested GitHub execution because Work Mode and workflow dispatch are unavailable.
// The one-time push option is bound to the reviewed parent and exact workflow;
// ordinary pushes, re-runs, other projects/branches and unknown live rules stop.
const approvedOnceParent='8122b76d8d053bebaf507923da251e8a09f3f3a1';
const approvedOnceWorkflow='.github/workflows/v47-owner-approved-rules-once.yml';
const manualApproval=process.env.GITHUB_EVENT_NAME==='workflow_dispatch';
function approvedOnce(){
 if(process.env.GITHUB_EVENT_NAME!=='push'||process.env.GITHUB_RUN_ATTEMPT!=='1'||process.env.GITHUB_REPOSITORY!=='Babu3211/School-Exam-Portal'||process.env.GITHUB_WORKFLOW_REF!=='Babu3211/School-Exam-Portal/'+approvedOnceWorkflow+'@refs/heads/smss-v47-multischool-work')return false;
 const event=JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'));
 return event.ref==='refs/heads/smss-v47-multischool-work'&&event.before===approvedOnceParent&&event.after===process.env.GITHUB_SHA&&event.created===false&&event.deleted===false&&event.forced===false;
}
if(process.env.GITHUB_ACTIONS!=='true'||(!manualApproval&&!approvedOnce())||process.env.V47_RULES_APPROVAL!=='ACTIVATE REVIEWED V47 RULES'||process.env.V47_EXPECTED_RULES_BLOB!==reviewedTargetBlob)throw Error('Explicit owner-approved V47 Rules workflow required');
const requireAdmin=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
const {cert}=requireAdmin('firebase-admin/app');
if(process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST||process.env.GITHUB_REF!=='refs/heads/smss-v47-multischool-work')throw Error('Isolated V47 branch and real project required');
const key=JSON.parse(readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS,'utf8'));
if(key.type!=='service_account'||key.project_id!==project)throw Error('V47-only service account required');
const credential=cert(key);
const content=readFileSync(new URL('../firestore.rules',import.meta.url),'utf8');
const normalize=x=>String(x??'').replace(/\r\n/g,'\n').trim();
const validRuleset=x=>typeof x==='string'&&x.startsWith(root+'/rulesets/')&&/^[A-Za-z0-9_-]+$/.test(x.slice((root+'/rulesets/').length));
async function call(method,path,body){
 const {access_token}=await credential.getAccessToken();
 const response=await fetch('https://firebaserules.googleapis.com/v1/'+path,{method,headers:{Authorization:'Bearer '+access_token,'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(60000),...(body===undefined?{}:{body:JSON.stringify(body)})});
 if(!response.ok)throw Error(method+' Firebase Rules API returned HTTP '+response.status+'; stopped without changing IAM or retrying a denied request');
 return response.json();
}
async function matches(name){
 if(!validRuleset(name))throw Error('Unexpected V47 ruleset');
 const data=await call('GET',name);
 const files=data.source?.files??[];
 return files.length===1&&normalize(files[0].content)===normalize(content);
}
async function verifyPriorSource(name){
 if(!validRuleset(name))throw Error('Unexpected prior V47 ruleset');
 const data=await call('GET',name),files=data.source?.files??[];
 if(files.length!==1||typeof files[0].content!=='string')throw Error('Unexpected prior rules source');
 const bytes=Buffer.from(files[0].content,'utf8');
 const blob=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
 console.log('Prior V47 rules source blob: '+blob);
 if(blob!==expectedPreviousBlob)throw Error('Unrecognized prior rules source; refuse to overwrite');
}
async function main(){
 const bytes=Buffer.from(content,'utf8');
 if(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')!==reviewedTargetBlob)throw Error('Target rules differ from reviewed source');
 const before=await call('GET',releaseName);
 if(await matches(before.rulesetName)){console.log('Reviewed V47 rules already active; no write required');return}
 await verifyPriorSource(before.rulesetName);
 console.log('Rollback ruleset: '+before.rulesetName);
 // Ruleset creation is validated by the official API, not yet enforced.
 const created=await call('POST',root+'/rulesets',{source:{files:[{name:'firestore.rules',content}]}});
 if(!validRuleset(created.name)||!await matches(created.name))throw Error('Created ruleset differs from reviewed source; release unchanged');
 console.log('Validated V47 ruleset: '+created.name);
 const latest=await call('GET',releaseName);
 if(latest.rulesetName!==before.rulesetName)throw Error('Live release changed during validation; refuse to overwrite');
 await verifyPriorSource(latest.rulesetName);
 const updated=await call('PATCH',releaseName,{release:{name:releaseName,rulesetName:created.name},updateMask:'rulesetName'});
 if(updated.rulesetName!==created.name)throw Error('Release update not confirmed; inspect live state before retry');
 const after=await call('GET',releaseName);
 if(after.rulesetName!==created.name||!await matches(after.rulesetName))throw Error('Live rules verification failed; inspect state before retry');
 console.log('SUCCESS: reviewed V47 Firestore rules active and source verified');
}
await main().catch(e=>{console.error(e.message);process.exitCode=1});
