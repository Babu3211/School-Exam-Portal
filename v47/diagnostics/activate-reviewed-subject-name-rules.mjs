// Official Firebase Rules Management API, using existing IAM permissions only.
// This does not change IAM, enable services, touch documents, or deploy Hosting.
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const project='smss-exam-portal-v47',root='projects/'+project;
const releaseName=root+'/releases/cloud.firestore';
// Dec 11 live fingerprint: run 48680683655. Exact name-only change; grades 9/10 excluded.
// Existing academic, finance, delete and publication rules preserved.
const expectedPreviousBlob='4f68d55de3f1b0b0310169a725fdca2473b4ef02';
const reviewedTargetBlob='a4a081c0449f79f1304f91777fb532d18dab3e23';
if(expectedPreviousBlob===reviewedTargetBlob)throw Error('Prior and target Rules must differ');
const commit=process.env.GITHUB_SHA??'';
const workflow='Babu3211/School-Exam-Portal/.github/workflows/v47-reviewed-subject-name-rules.yml@refs/heads/smss-v47-multischool-work';
if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REPOSITORY!=='Babu3211/School-Exam-Portal'||![workflow,'Babu3211/School-Exam-Portal/.github/workflows/v47-reviewed-subject-attendance-rules.yml@refs/heads/smss-v47-multischool-work'].includes(process.env.GITHUB_WORKFLOW_REF)||process.env.GITHUB_EVENT_NAME!=='workflow_dispatch'||process.env.GITHUB_RUN_ATTEMPT!=='1'||!/^[a-f0-9]{40}$/.test(commit)||process.env.V47_REVIEWED_COMMIT!==commit||process.env.V47_RULES_APPROVAL!=='ACTIVATE REVIEWED V47 SUBJECT NAME RULES '+commit||process.env.V47_OWNER_EVIDENCE!=='BACKUP QUOTA AND ROLLBACK VERIFIED'||process.env.V47_EXPECTED_RULES_BLOB!==reviewedTargetBlob)throw Error('Explicit owner-approved exact V47 subject name Rules workflow required');
const requireAdmin=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
const {cert}=requireAdmin('firebase-admin/app');
if(process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST||process.env.GITHUB_REF!=='refs/heads/smss-v47-multischool-work')throw Error('Isolated V47 branch and real project required');
const key=JSON.parse(readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS,'utf8'));
if(key.type!=='service_account'||key.project_id!==project)throw Error('V47-only service account required');
const credential=cert(key);
const content=readFileSync(new URL('../firestore.rules',import.meta.url),'utf8');
const blob=x=>{const b=Buffer.from(x,'utf8');return createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')};
const expectedIndexesBlob='1215325722c720586d685b6f1b3197e2d7159a4d';
if(blob(readFileSync(new URL('../firestore.indexes.json',import.meta.url),'utf8'))!==expectedIndexesBlob)throw Error('Indexes changed; stop');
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
 return files.length===1&&typeof files[0].content==='string'&&blob(files[0].content)===reviewedTargetBlob;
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
 if(before.rulesetName!==root+'/rulesets/92f9d141-ed5b-4cb2-886a-da655721bff3')throw Error('Unexpected prior release pointer; stop');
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
